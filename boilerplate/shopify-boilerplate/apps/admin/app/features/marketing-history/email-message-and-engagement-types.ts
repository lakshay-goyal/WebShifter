/** Define the recorded email snapshot and normalized provider event shapes. */
export type RecordedEmailMessage = {
  origin?: "email_agent_premium";
  id: string;
  customerId: string;
  workflowId: string;
  stepId: string;
  templateId: string;
  revision: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  createdAt: number;
  sentAt: number | null;
  providerId: string | null;
  tracking: "enabled" | "disabled" | "unknown";
  status: string;
  deliveredAt: number | null;
  firstOpenedAt: number | null;
  lastOpenedAt: number | null;
  lastClickedAt: number | null;
  opens: number;
  clicks: number;
  bounced: boolean;
  complained: boolean;
};
export type EmailEngagementProviderEvent = {
  id: string;
  providerId: string;
  type: string;
  at: number;
  receivedAt: number;
  link: string;
  messageId: string;
};
