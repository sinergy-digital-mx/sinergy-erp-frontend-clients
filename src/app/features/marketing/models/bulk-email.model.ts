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
  /** `simple` son los borradores viejos: el editor los pasa a `design` al abrirlos. */
  mode: 'design' | 'simple' | 'html';
  design?: CampaignDesign | null;
  title?: string;
  body?: string;
  image_id?: string | null;
  button_text?: string;
  button_url?: string;
  html?: string;
}

export type DesignAlign = 'left' | 'center';

export interface DesignTheme {
  background: string;
  surface: string;
  text: string;
  accent: string;
  font: 'sans' | 'modern' | 'serif' | 'editorial';
  corners: 'square' | 'soft' | 'round';
  header: 'logo' | 'none';
  header_background: string;
}

export interface DesignCard {
  image_id: string | null;
  title: string;
  text: string;
  price: string;
  button_text: string;
  button_url: string;
}

/** Bloques del correo; los mismos de `campaign-design.types.ts` en la API. */
export type DesignBlock =
  | {
      type: 'banner';
      eyebrow: string;
      title: string;
      text: string;
      button_text: string;
      button_url: string;
      image_id: string | null;
      background: string;
      align: DesignAlign;
    }
  | { type: 'heading'; text: string; size: 'large' | 'medium'; align: DesignAlign }
  | { type: 'text'; text: string; align: DesignAlign }
  | { type: 'image'; image_id: string | null; alt: string; url: string; width: 'full' | 'inset' }
  | { type: 'button'; text: string; url: string; style: 'solid' | 'outline'; align: DesignAlign }
  | { type: 'cards'; columns: 1 | 2 | 3; items: DesignCard[] }
  | { type: 'list'; marker: 'check' | 'number' | 'dot'; items: Array<{ title: string; text: string }> }
  | { type: 'highlight'; title: string; text: string; background: string; align: DesignAlign }
  | { type: 'details'; items: Array<{ label: string; value: string }> }
  | { type: 'divider'; style: 'line' | 'space' };

export type DesignBlockType = DesignBlock['type'];

export interface CampaignDesign {
  theme: DesignTheme;
  blocks: DesignBlock[];
}

export interface DesignTurn {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  name: string;
  subject: string;
  preheader: string;
  design: CampaignDesign | null;
  /** Fotos ya subidas en la campaña. */
  images: string[];
  /** Las de este mensaje. */
  attached: string[];
}

export interface DesignAnswer {
  reply: string;
  name: string;
  subject: string;
  preheader: string;
  /** null = solo contestó, no cambió nada. */
  design: CampaignDesign | null;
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
  content: CampaignContent & { image_url?: string | null; image_urls?: Record<string, string> };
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
  /** La organización tiene llave de IA. */
  ai: boolean;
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
  /** Lo primero que falta en el diseño para poder enviarlo. */
  gap?: string;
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
