"""Per-tenant encrypted Pinterest OAuth tokens with refresh before expiry and on 401.

Tokens are encrypted with a per-tenant key derived (HKDF-SHA256) from one server master
key held in an environment variable. Neither the access nor the refresh token is ever
returned by an API: only a token-health summary is. A static ``PINTEREST_ACCESS_TOKEN``
(or the configured environment reference) remains a fallback when no OAuth grant exists.
"""

import base64
import json
import os
import re
import sqlite3
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

PINTEREST_TOKEN_URL = "https://api.pinterest.com/v5/oauth/token"
ENVIRONMENT_REFERENCE = re.compile(r"[A-Z][A-Z0-9_]{1,100}")


def _read_environment(name: str) -> str:
    if not ENVIRONMENT_REFERENCE.fullmatch(name or ""):
        raise ValueError("Invalid secret environment reference")
    return os.environ.get(name, "")


class TenantTokenCipher:
    def __init__(self, master_key: str, tenant_id: str):
        if len(master_key.encode()) < 32:
            raise ValueError("Token encryption key must be at least 32 bytes")
        derived = HKDF(
            algorithm=hashes.SHA256(),
            length=32,
            salt=b"pinterest-agent-oauth-v1",
            info=tenant_id.encode(),
        ).derive(master_key.encode())
        self.fernet = Fernet(base64.urlsafe_b64encode(derived))
        self.tenant_id = tenant_id

    def encrypt(self, values: dict) -> str:
        return self.fernet.encrypt(
            json.dumps({**values, "tenant_id": self.tenant_id}).encode()
        ).decode()

    def decrypt(self, ciphertext: str) -> dict:
        try:
            values = json.loads(self.fernet.decrypt(ciphertext.encode()))
        except (InvalidToken, ValueError):
            raise ValueError("Stored Pinterest token cannot be decrypted") from None
        if values.get("tenant_id") != self.tenant_id:
            raise ValueError("Stored Pinterest token belongs to another tenant")
        return values


class SqlitePinterestTokenStore:
    def __init__(self, database_path: Path):
        self.database_path = database_path
        database_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self.connect()) as connection, connection:
            connection.execute("""CREATE TABLE IF NOT EXISTS oauth_tokens (
                tenant_id TEXT PRIMARY KEY, ciphertext TEXT NOT NULL,
                access_expires_at TEXT, refresh_expires_at TEXT, scope TEXT,
                updated_at TEXT NOT NULL, last_refresh_at TEXT,
                last_refresh_status TEXT, last_error TEXT)""")

    def connect(self):
        connection = sqlite3.connect(self.database_path, timeout=30)
        connection.row_factory = sqlite3.Row
        return connection

    def read(self, connection, tenant_id: str):
        return connection.execute(
            "SELECT * FROM oauth_tokens WHERE tenant_id=?", (tenant_id,)
        ).fetchone()


class PinterestOAuthTokenProvider:
    REFRESH_MARGIN = timedelta(minutes=10)
    REFRESH_EXPIRY_WARNING = timedelta(days=7)

    def __init__(
        self,
        tenant_id: str,
        store: SqlitePinterestTokenStore,
        client_id_environment: str,
        client_secret_environment: str,
        encryption_key_environment: str,
        static_token_environment: str,
        http_client: httpx.Client | None = None,
        clock=lambda: datetime.now(UTC),
    ):
        self.tenant_id = tenant_id
        self.store = store
        self.client_id_environment = client_id_environment
        self.client_secret_environment = client_secret_environment
        self.encryption_key_environment = encryption_key_environment
        self.static_token_environment = static_token_environment
        self.http_client = http_client
        self.clock = clock

    def _cipher(self) -> TenantTokenCipher:
        return TenantTokenCipher(_read_environment(self.encryption_key_environment), self.tenant_id)

    def _client_credentials(self) -> tuple[str, str]:
        client_id = _read_environment(self.client_id_environment)
        secret = _read_environment(self.client_secret_environment)
        if not client_id or not secret:
            raise ValueError("Pinterest app ID and secret are required for OAuth")
        return client_id, secret

    # Reading ----------------------------------------------------------------------------

    def read_access_token(self, force_refresh: bool = False) -> str | None:
        with closing(self.store.connect()) as connection:
            row = self.store.read(connection, self.tenant_id)
        if row is None:
            return _read_environment(self.static_token_environment) or None
        now = self.clock()
        expires = row["access_expires_at"]
        if force_refresh or (
            expires and datetime.fromisoformat(expires) - self.REFRESH_MARGIN <= now
        ):
            self.refresh_access_token(force=force_refresh)
            with closing(self.store.connect()) as connection:
                row = self.store.read(connection, self.tenant_id)
            access_expiry = row["access_expires_at"]
            if access_expiry and datetime.fromisoformat(access_expiry) <= now:
                return None
        return self._cipher().decrypt(row["ciphertext"]).get("access_token")

    # Grants -----------------------------------------------------------------------------

    def install_tokens(
        self,
        access_token: str,
        refresh_token: str | None,
        expires_in: int | None,
        refresh_token_expires_in: int | None = None,
        scope: str | None = None,
    ) -> dict:
        if (
            not access_token
            or len(access_token) > 4096
            or (refresh_token is not None and len(refresh_token) > 4096)
        ):
            raise ValueError("Provide a bounded Pinterest access token")
        now = self.clock()
        values = {"access_token": access_token, "refresh_token": refresh_token}
        with closing(self.store.connect()) as connection, connection:
            connection.execute(
                "INSERT INTO oauth_tokens (tenant_id,ciphertext,access_expires_at,"
                "refresh_expires_at,scope,updated_at,last_refresh_status) VALUES (?,?,?,?,?,?,?) "
                "ON CONFLICT(tenant_id) DO UPDATE SET ciphertext=excluded.ciphertext,"
                "access_expires_at=excluded.access_expires_at,"
                "refresh_expires_at=excluded.refresh_expires_at,scope=excluded.scope,"
                "updated_at=excluded.updated_at,last_refresh_status=excluded.last_refresh_status,"
                "last_error=NULL",
                (
                    self.tenant_id,
                    self._cipher().encrypt(values),
                    (now + timedelta(seconds=expires_in)).isoformat() if expires_in else None,
                    (now + timedelta(seconds=refresh_token_expires_in)).isoformat()
                    if refresh_token_expires_in
                    else None,
                    (scope or "")[:500],
                    now.isoformat(),
                    "installed",
                ),
            )
        return self.read_token_health()

    def exchange_authorization_code(self, code: str, redirect_uri: str) -> dict:
        if not re.fullmatch(r"[A-Za-z0-9._~-]{8,512}", code or ""):
            raise ValueError("Invalid authorization code")
        if not str(redirect_uri).startswith("https://"):
            raise ValueError("Redirect URI must be HTTPS")
        body = self._post_token_request(
            {"grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri}
        )
        return self.install_tokens(
            body["access_token"],
            body.get("refresh_token"),
            body.get("expires_in"),
            body.get("refresh_token_expires_in"),
            body.get("scope"),
        )

    def refresh_access_token(self, force: bool = False) -> bool:
        """Refresh under a write lock so two processes never race a rotating refresh token."""
        with closing(self.store.connect()) as connection:
            connection.execute("BEGIN IMMEDIATE")
            row = self.store.read(connection, self.tenant_id)
            if row is None:
                return False
            now = self.clock()
            expires = row["access_expires_at"]
            if (
                not force
                and expires
                and datetime.fromisoformat(expires) - self.REFRESH_MARGIN > now
            ):
                return True  # Another worker already refreshed.
            values = self._cipher().decrypt(row["ciphertext"])
            if not values.get("refresh_token"):
                self._record_refresh(connection, now, "no_refresh_token", "No refresh token")
                connection.commit()
                return False
            try:
                body = self._post_token_request(
                    {"grant_type": "refresh_token", "refresh_token": values["refresh_token"]}
                )
            except ValueError as error:
                self._record_refresh(connection, now, "refresh_failed", str(error)[:300])
                connection.commit()
                return False
            values = {
                "access_token": body["access_token"],
                "refresh_token": body.get("refresh_token") or values["refresh_token"],
            }
            connection.execute(
                "UPDATE oauth_tokens SET ciphertext=?,access_expires_at=?,"
                "refresh_expires_at=COALESCE(?,refresh_expires_at),scope=COALESCE(?,scope),"
                "updated_at=?,last_refresh_at=?,last_refresh_status='refreshed',last_error=NULL "
                "WHERE tenant_id=?",
                (
                    self._cipher().encrypt(values),
                    (now + timedelta(seconds=int(body["expires_in"]))).isoformat()
                    if body.get("expires_in")
                    else None,
                    (now + timedelta(seconds=int(body["refresh_token_expires_in"]))).isoformat()
                    if body.get("refresh_token_expires_in")
                    else None,
                    body.get("scope"),
                    now.isoformat(),
                    now.isoformat(),
                    self.tenant_id,
                ),
            )
            connection.commit()
            return True

    def _record_refresh(self, connection, now, status, error):
        connection.execute(
            "UPDATE oauth_tokens SET last_refresh_at=?,last_refresh_status=?,last_error=? "
            "WHERE tenant_id=?",
            (now.isoformat(), status, error, self.tenant_id),
        )

    def _post_token_request(self, form: dict) -> dict:
        client_id, secret = self._client_credentials()
        basic = base64.b64encode(f"{client_id}:{secret}".encode()).decode()
        client = self.http_client or httpx.Client(timeout=15, follow_redirects=False)
        try:
            response = client.post(
                PINTEREST_TOKEN_URL,
                headers={
                    "Authorization": f"Basic {basic}",
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                data=form,
            )
        except httpx.HTTPError:
            raise ValueError("Pinterest token endpoint unavailable") from None
        finally:
            if self.http_client is None:
                client.close()
        if response.status_code != 200:
            raise ValueError(f"Pinterest token request rejected (HTTP {response.status_code})")
        try:
            body = response.json()
            if not isinstance(body.get("access_token"), str):
                raise ValueError
        except ValueError:
            raise ValueError("Pinterest token response is invalid") from None
        return body

    # Health -----------------------------------------------------------------------------

    def read_token_health(self) -> dict:
        now = self.clock()
        with closing(self.store.connect()) as connection:
            row = self.store.read(connection, self.tenant_id)
        if row is None:
            try:
                static = bool(_read_environment(self.static_token_environment))
            except ValueError:
                static = False
            return {
                "source": "static_environment" if static else "missing",
                "status": "static_token" if static else "missing",
                "access_expires_at": None,
                "refresh_expires_at": None,
                "last_refresh_at": None,
                "last_refresh_status": None,
                "message": "Static token without expiry information; connect OAuth to refresh."
                if static
                else "No Pinterest token configured.",
            }
        access, refresh = (
            datetime.fromisoformat(row[name]) if row[name] else None
            for name in ("access_expires_at", "refresh_expires_at")
        )
        if refresh and refresh <= now:
            status = "expired"
        elif row["last_refresh_status"] in ("refresh_failed", "no_refresh_token"):
            status = "refresh_failed" if access is None or access > now else "expired"
        elif access and access <= now:
            status = "expired"
        elif refresh and refresh - now < self.REFRESH_EXPIRY_WARNING:
            status = "expiring_soon"
        else:
            status = "healthy"
        return {
            "source": "oauth",
            "status": status,
            "access_expires_at": row["access_expires_at"],
            "refresh_expires_at": row["refresh_expires_at"],
            "last_refresh_at": row["last_refresh_at"],
            "last_refresh_status": row["last_refresh_status"],
            "scope": row["scope"],
            "message": row["last_error"] or "",
        }


class StaticEnvironmentTokenProvider:
    """Backwards-compatible provider used when no OAuth store is configured."""

    def __init__(self, token_environment: str):
        self.token_environment = token_environment

    def read_access_token(self, force_refresh: bool = False) -> str | None:
        return os.environ.get(self.token_environment) or None

    def read_token_health(self) -> dict:
        present = bool(os.environ.get(self.token_environment))
        return {"source": "static_environment", "status": "static_token" if present else "missing"}
