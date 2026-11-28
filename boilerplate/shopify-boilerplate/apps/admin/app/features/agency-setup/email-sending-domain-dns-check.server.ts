/** Pass/fail DNS check of a Resend sending domain: SPF (send.<domain> or root), DKIM (resend._domainkey) and DMARC. */
import { resolveTxt } from "node:dns/promises";

export type DnsTxtResolver = (name: string) => Promise<string[][]>;
export type EmailDnsCheckResult = {
  domain: string;
  checkedAt: string;
  records: { name: "SPF" | "DKIM" | "DMARC"; host: string; pass: boolean; detail: string }[];
};

const DOMAIN = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeSendingDomain(input: string): string {
  const value = input.trim().toLowerCase().replace(/^.*@/, "").replace(/\.$/, "");
  if (!DOMAIN.test(value)) throw new Error("Enter the sending domain, for example mail.example.com");
  return value;
}

async function txt(resolver: DnsTxtResolver, host: string): Promise<string[]> {
  try {
    return (await resolver(host)).map((chunks) => chunks.join(""));
  } catch {
    return [];
  }
}

export async function checkEmailSendingDomainDns(
  domainInput: string,
  resolver: DnsTxtResolver = resolveTxt,
): Promise<EmailDnsCheckResult> {
  const domain = normalizeSendingDomain(domainInput);
  const [sendSpf, rootSpf, dkim, dmarc] = await Promise.all([
    txt(resolver, `send.${domain}`),
    txt(resolver, domain),
    txt(resolver, `resend._domainkey.${domain}`),
    txt(resolver, `_dmarc.${domain}`),
  ]);
  const spfRecord = [...sendSpf, ...rootSpf].find((r) => /^v=spf1\b/i.test(r));
  const spfHost = sendSpf.some((r) => /^v=spf1\b/i.test(r)) ? `send.${domain}` : domain;
  const dkimRecord = dkim.find((r) => /\bp=[A-Za-z0-9+/=]{20,}/.test(r));
  const dmarcRecord = dmarc.find((r) => /^v=DMARC1\b/i.test(r));
  const policy = dmarcRecord?.match(/\bp=(none|quarantine|reject)\b/i)?.[1]?.toLowerCase();
  return {
    domain,
    checkedAt: new Date().toISOString(),
    records: [
      {
        name: "SPF",
        host: spfHost,
        pass: !!spfRecord && /amazonses\.com|resend/i.test(spfRecord),
        detail: spfRecord
          ? /amazonses\.com|resend/i.test(spfRecord)
            ? "SPF record found and authorises the provider."
            : "SPF record found, but it does not include the provider (include:amazonses.com)."
          : "No SPF (v=spf1) TXT record on send." + domain + " or " + domain + ".",
      },
      {
        name: "DKIM",
        host: `resend._domainkey.${domain}`,
        pass: !!dkimRecord,
        detail: dkimRecord ? "DKIM public key published." : "Add the DKIM TXT record shown in the Resend dashboard.",
      },
      {
        name: "DMARC",
        host: `_dmarc.${domain}`,
        pass: !!dmarcRecord,
        detail: dmarcRecord
          ? `DMARC policy ${policy || "present"}.`
          : "Add a DMARC TXT record, for example v=DMARC1; p=none; rua=mailto:dmarc@" + domain,
      },
    ],
  };
}
