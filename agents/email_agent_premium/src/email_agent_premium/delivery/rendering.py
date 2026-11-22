"""Escaped, accessible email markup and recipient-specific preference links."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
from email.utils import getaddresses
from html import escape
from urllib.parse import quote, urlsplit

from ..domain import CampaignContent, Envelope, Snapshot, TenantConfig


class RecipientLinkBuilder:
    """Versioned signed opt-out token containing no raw or encoded contact address.

    The endpoint resolves recipient_key against the tenant's stored contacts. Tokens
    intentionally have no expiry so old email links still permit opting out. Rotate
    this signing secret only with a key-migration plan for existing links.
    """

    def __init__(self, secret: str):
        if len(secret.encode()) < 32:
            raise ValueError("Preference-link signing secret must have at least 32 bytes")
        self._secret = secret.encode()

    def recipient_key(self, recipient: str) -> str:
        return hmac.new(
            self._secret, recipient.strip().casefold().encode(), hashlib.sha256
        ).hexdigest()

    def token(self, tenant_id: str, recipient: str) -> str:
        payload = json.dumps(
            {"v": 1, "tenant": tenant_id, "recipient_key": self.recipient_key(recipient)},
            sort_keys=True,
            separators=(",", ":"),
        ).encode()
        encoded = base64.urlsafe_b64encode(payload).rstrip(b"=").decode()
        signature = hmac.new(self._secret, encoded.encode(), hashlib.sha256).hexdigest()
        return f"{encoded}.{signature}"

    def verify(self, token: str) -> tuple[str, str]:
        try:
            if len(token) > 1024:
                raise ValueError("oversized")
            encoded, signature = token.split(".")
            expected = hmac.new(self._secret, encoded.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(signature, expected):
                raise ValueError("signature")
            payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
            if (
                set(payload) != {"v", "tenant", "recipient_key"}
                or payload["v"] != 1
                or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", payload["tenant"])
                or not re.fullmatch(r"[a-f0-9]{64}", payload["recipient_key"])
            ):
                raise ValueError("shape")
            return payload["tenant"], payload["recipient_key"]
        except (ValueError, TypeError, KeyError, UnicodeDecodeError) as exc:
            raise ValueError("Invalid preference token") from exc

    def build(self, template: str, tenant_id: str, recipient: str) -> str:
        if template.count("{token}") != 1 or re.search(r"[\r\n]", template):
            raise ValueError("Preference URL must contain exactly one {token} placeholder")
        url = template.replace("{token}", quote(self.token(tenant_id, recipient), safe=""))
        return self.https_url(url)

    @staticmethod
    def https_url(url: str) -> str:
        parts = urlsplit(url)
        if (
            parts.scheme != "https"
            or not parts.hostname
            or parts.username
            or parts.password
            or re.search(r"[\r\n\x00-\x20]", url)
        ):
            raise ValueError("A credential-free absolute HTTPS URL is required")
        return url


class BrandedEmailRenderer:
    def __init__(self, link_builder: RecipientLinkBuilder | None = None):
        self.links = link_builder

    def render(
        self, content: CampaignContent, snapshot: Snapshot, config: TenantConfig, recipient: str
    ) -> Envelope:
        if snapshot.tenant_id != config.id:
            raise ValueError("Tenant mismatch")
        self._mailbox(recipient)
        self._mailbox(config.sender)
        if config.reply_to:
            self._mailbox(config.reply_to)
        if not config.postal_address.strip():
            raise ValueError("A verified sender postal address is required")
        if self.links is None:
            raise ValueError("A preference-link signer is required, including for previews")
        unsubscribe = self.links.build(config.unsubscribe_url, config.id, recipient)
        preferences = self.links.build(config.preferences_url, config.id, recipient)
        store_url = self.links.https_url(config.store_url)
        products_by_id = {product.id: product for product in snapshot.products}
        products = []
        for product_id in dict.fromkeys(content.product_ids):
            product = products_by_id.get(product_id)
            if (
                product is None
                or not product.available
                or product.inventory is None
                or product.inventory <= 0
                or product.currency != config.currency
            ):
                raise ValueError("Cannot render a product with unverified purchasability")
            self.links.https_url(product.url)
            products.append(product)
        paragraphs = "".join(
            f'<p style="margin:0 0 18px;line-height:1.6;">{escape(paragraph)}</p>'
            for paragraph in content.paragraphs
        )
        cards = "".join(
            '<tr><td style="padding:18px 0;border-top:1px solid #e5e7eb;">'
            f'<a href="{escape(product.url, quote=True)}" '
            'style="color:#065f46;font-weight:bold;text-decoration:underline;">'
            f'{escape(product.title)}</a><p style="margin:8px 0 0;">'
            f"{escape(product.currency)} {product.price:.2f}</p></td></tr>"
            for product in products
        )
        html = (
            '<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            f"<title>{escape(content.subject)}</title></head>"
            '<body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;'
            'color:#111827;">'
            f'<div style="display:none;max-height:0;overflow:hidden;">{escape(content.preview)}</div>'
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" '
            'style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">'
            '<table role="presentation" width="600" cellspacing="0" cellpadding="0" '
            'style="width:100%;max-width:600px;background:#fff;"><tr>'
            '<td style="padding:32px;">'
            f'<h1 style="margin:0 0 24px;font-size:24px;">{escape(config.name)}</h1>'
            f'{paragraphs}<table role="presentation" width="100%">{cards}</table>'
            f'<p style="margin:24px 0;"><a href="{escape(store_url, quote=True)}" '
            'style="display:inline-block;padding:14px 22px;background:#065f46;color:#fff;'
            'text-decoration:none;border-radius:4px;">'
            f"{escape(content.cta_label)}</a></p>"
            '<hr style="border:0;border-top:1px solid #e5e7eb;">'
            '<p style="font-size:12px;line-height:1.6;color:#4b5563;">'
            f"{escape(config.name)}<br>{escape(config.postal_address)}<br>"
            f'<a href="{escape(unsubscribe, quote=True)}" style="color:#4b5563;">Unsubscribe</a>'
            f' &middot; <a href="{escape(preferences, quote=True)}" '
            'style="color:#4b5563;">Manage preferences</a></p>'
            "</td></tr></table></td></tr></table></body></html>"
        )
        text_parts = [config.name, content.preview, *content.paragraphs]
        text_parts.extend(
            f"{product.title}\n{product.currency} {product.price:.2f}\n{product.url}"
            for product in products
        )
        text_parts.extend(
            [
                f"{content.cta_label}: {store_url}",
                config.postal_address,
                f"Unsubscribe: {unsubscribe}",
                f"Manage preferences: {preferences}",
            ]
        )
        return Envelope(
            tenant_id=config.id,
            recipient=recipient,
            sender=config.sender,
            subject=content.subject,
            html=html,
            text="\n\n".join(text_parts),
            reply_to=config.reply_to,
            headers={
                "List-Unsubscribe": f"<{unsubscribe}>",
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
        )

    @staticmethod
    def _mailbox(value: str) -> None:
        addresses = getaddresses([value])
        if (
            re.search(r"[\r\n]", value)
            or len(addresses) != 1
            or not re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+", addresses[0][1])
        ):
            raise ValueError("One valid email mailbox is required")
