import httpx
import pytest

from email_agent_premium.connectors import SenderDomainAuditor
from email_agent_premium.connectors.http import SourceError

DOMAIN_ID = "d91cd9bd-1176-453e-8fc1-35364d380206"


def response(**updates):
    return {
        "id": DOMAIN_ID,
        "name": "example.test",
        "status": "verified",
        "capabilities": {"sending": "enabled", "receiving": "disabled"},
        "open_tracking": True,
        "click_tracking": False,
        "records": [
            {"record": "SPF", "type": "MX", "status": "verified"},
            {"record": "SPF", "type": "TXT", "status": "verified"},
            {"record": "DKIM", "type": "TXT", "status": "verified"},
        ],
        **updates,
    }


def test_domain_audit_is_read_only_and_dmarc_remains_unknown(monkeypatch):
    monkeypatch.setenv("TEST_RESEND_KEY", "secret-key")
    calls = []

    def handler(request):
        calls.append(request)
        assert request.method == "GET"
        assert str(request.url) == f"https://api.resend.com/domains/{DOMAIN_ID}"
        assert request.headers["authorization"] == "Bearer secret-key"
        return httpx.Response(200, json=response())

    auditor = SenderDomainAuditor(
        DOMAIN_ID,
        "TEST_RESEND_KEY",
        httpx.Client(transport=httpx.MockTransport(handler)),
        expected_domain="EXAMPLE.TEST",
    )
    result = auditor.audit("tenant-a")
    assert result.tenant_id == "tenant-a"
    assert result.provider_status == "verified"
    assert result.spf == result.dkim == "verified"
    assert result.dmarc == "unknown"
    assert result.sending_capability == "enabled"
    assert result.open_tracking is True and result.click_tracking is False
    assert [f.code for f in result.findings] == ["sender.dmarc.unknown"]
    assert len(calls) == 1
    assert "secret-key" not in result.model_dump_json()


def test_domain_level_verified_does_not_invent_record_verification(monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "secret")
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                200,
                json=response(records=[]),
            )
        )
    )
    result = SenderDomainAuditor(DOMAIN_ID, client=client).audit("tenant-a")
    assert result.provider_status == "verified"
    assert result.spf == result.dkim == result.dmarc == "unknown"


def test_mixed_records_and_unknown_flags_report_conservatively(monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "secret")
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                200,
                json=response(
                    status="partially_failed",
                    capabilities={},
                    open_tracking="true",
                    click_tracking=None,
                    records=[
                        {"record": "SPF", "type": "CNAME", "status": "verified"},
                        {"record": "SPF", "type": "MX", "status": "pending"},
                        {"record": "DKIM", "type": "TXT", "status": "temporary_failure"},
                    ],
                ),
            )
        )
    )
    result = SenderDomainAuditor(DOMAIN_ID, client=client).audit("tenant-a")
    assert result.spf == "pending"
    assert result.dkim == "failed"
    assert result.sending_capability == "unknown"
    assert result.open_tracking is None
    assert any(f.code == "sender.dkim.failed" and f.severity == "critical" for f in result.findings)


@pytest.mark.parametrize(
    "updates",
    [
        {"id": "a-different-id"},
        {"name": "another.test"},
        {"name": "https://bad.test?secret=hidden"},
        {"records": "malformed"},
    ],
)
def test_domain_mismatch_and_malformed_responses_are_rejected(monkeypatch, updates):
    monkeypatch.setenv("RESEND_API_KEY", "secret")
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                200,
                json=response(**updates),
            )
        )
    )
    with pytest.raises(SourceError):
        SenderDomainAuditor(DOMAIN_ID, client=client, expected_domain="example.test").audit(
            "tenant-a"
        )


def test_permission_error_does_not_echo_credentials(monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "private-secret")
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                403,
                text="private-secret private@example.test",
            )
        )
    )
    with pytest.raises(SourceError) as error:
        SenderDomainAuditor(DOMAIN_ID, client=client).audit("tenant-a")
    assert "private-secret" not in str(error.value)
    assert "private@example.test" not in str(error.value)


def test_domain_id_cannot_change_request_path():
    with pytest.raises(SourceError, match="UUID"):
        SenderDomainAuditor("../emails")
