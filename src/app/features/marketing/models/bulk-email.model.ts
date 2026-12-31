export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'paused' | 'sent' | 'cancelled';
export type AudienceScope = 'none' | 'all' | 'groups';

export interface ExtraRecipient {
  email: string;
  name?: string;
}

export interface CampaignAudience {
  customers: AudienceScope;
  customer_groups: string[];
  leads: AudienceScope;
  lead_groups: string[];
  extra: ExtraRecipient[];
}

export interface CampaignContent {
  mode: 'simple' | 'html';
  title?: string;
  body?: string;
  image_id?: string | null;
  button_text?: string;
  button_url?: string;
  html?: string;
}

export interface CampaignInput {
  name: string;
  subject: string;
  preheader: string;
  content: CampaignContent;
  audience: CampaignAudience;
}

export interface CampaignCounts {
  total: number;
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
  unsubscribed: number;
}

interface CampaignDates {
  scheduled_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampaignRow extends CampaignDates {
  id: string;
  name: string;
  subject: string;
  status: CampaignStatus;
  notice: string | null;
  created_by_name: string | null;
  counts: CampaignCounts;
}

export interface CampaignDetail extends CampaignInput, CampaignDates {
  id: string;
  status: CampaignStatus;
  notice: string | null;
  resume_at: string | null;
  content: CampaignContent & { image_url?: string | null };
  counts: CampaignCounts;
  /** La organización ya activó el aviso de entregas. */
  tracking: boolean;
}

export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface CampaignsPage extends Page<CampaignRow> {
  stats: { draft: number; scheduled: number; active: number; sent: number };
  /** Últimos 30 días. */
  recent: CampaignCounts;
}

export interface CampaignRecipient {
  id: string;
  email: string;
  full_name: string;
  source: 'customer' | 'lead' | 'extra';
  source_id: string | null;
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped';
  error: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  bounced_at: string | null;
  complained_at: string | null;
  unsubscribed_at: string | null;
}

export interface AudienceGroup {
  id: string;
  name: string;
  total: number;
  with_email: number;
}

export interface AudienceSource {
  total: number;
  with_email: number;
  groups: AudienceGroup[];
}

export interface AudienceOptions {
  customers: AudienceSource;
  leads: AudienceSource;
}

export interface AudienceSummary {
  total: number;
  customers: number;
  leads: number;
  extra: number;
  without_email: number;
  invalid: number;
  duplicated: number;
  suppressed: number;
  lead_origins: Array<{ origin: string; count: number }>;
}

export interface EmailSettingsInput {
  company_name: string;
  address: string;
  color: string;
  logo_id: string | null;
  daily_limit: number;
}

export interface EmailSettings extends EmailSettingsInput {
  logo_url: string | null;
  tracking: boolean;
  tracking_url: string;
  /** Cuenta de Resend activa; null = falta configurarla. */
  sender: { name: string; email: string; reply_to: string } | null;
}

export interface Suppression {
  id: string;
  email: string;
  reason: 'unsubscribed' | 'bounced' | 'complained' | 'manual';
  campaign_name: string | null;
  created_at: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

export interface UploadedImage {
  id: string;
  url: string;
}

export interface ListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: string;
}
