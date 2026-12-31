import { parseApiDateTime } from '../../../core/utils/api-datetime.util';
import type { AudienceSummary, CampaignRecipient, CampaignStatus, ExtraRecipient, Suppression } from '../models/bulk-email.model';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

export const CAMPAIGN_STATUSES: Record<CampaignStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Borrador', tone: 'neutral' },
  scheduled: { label: 'Programada', tone: 'info' },
  sending: { label: 'Enviándose', tone: 'info' },
  paused: { label: 'Detenida', tone: 'warn' },
  sent: { label: 'Enviada', tone: 'good' },
  cancelled: { label: 'Cancelada', tone: 'bad' },
};

export const SUPPRESSION_REASONS: Record<Suppression['reason'], { label: string; tone: Tone }> = {
  unsubscribed: { label: 'Se dio de baja', tone: 'neutral' },
  bounced: { label: 'Su correo no existe', tone: 'warn' },
  complained: { label: 'Lo marcó como no deseado', tone: 'bad' },
  manual: { label: 'Agregado a mano', tone: 'info' },
};

export const count = (value: number): string => value.toLocaleString('es-MX');
export const people = (value: number): string => `${count(value)} ${value === 1 ? 'persona' : 'personas'}`;

export function percent(part: number, total: number): string {
  if (!total) return '0%';
  const value = (part / total) * 100;
  return `${value > 0 && value < 10 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)}%`;
}

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/** «Aug 3 26, 4:05 PM». */
export function stamp(value: string | null | undefined): string {
  const date = parseApiDateTime(value);
  return date ? `${DAY.format(date).replace(',', '')}, ${TIME.format(date)}` : '';
}

/** Lo último que pasó con un correo, de lo más grave a lo más simple. */
export function recipientState(row: CampaignRecipient): { label: string; tone: Tone; at: string | null } {
  if (row.complained_at) return { label: 'Lo marcó como no deseado', tone: 'bad', at: row.complained_at };
  if (row.unsubscribed_at) return { label: 'Se dio de baja', tone: 'warn', at: row.unsubscribed_at };
  if (row.bounced_at) return { label: 'El correo no existe', tone: 'bad', at: row.bounced_at };
  if (row.status === 'failed') return { label: 'No se envió', tone: 'bad', at: null };
  if (row.status === 'skipped') return { label: 'Omitido', tone: 'neutral', at: null };
  if (row.clicked_at) return { label: 'Dio clic', tone: 'good', at: row.clicked_at };
  if (row.opened_at) return { label: 'Abierto', tone: 'good', at: row.opened_at };
  if (row.delivered_at) return { label: 'Entregado', tone: 'good', at: row.delivered_at };
  if (row.status === 'sent') return { label: 'Enviado', tone: 'info', at: row.sent_at };
  return { label: 'Por enviar', tone: 'neutral', at: null };
}

/** «3 repetidos · 1 sin correo · 2 dados de baja». */
export function leftOut(summary: AudienceSummary): string {
  const parts: Array<[number, string, string]> = [
    [summary.without_email, 'sin correo', 'sin correo'],
    [summary.duplicated, 'repetido', 'repetidos'],
    [summary.invalid, 'mal escrito', 'mal escritos'],
    [summary.suppressed, 'en la lista de bajas', 'en la lista de bajas'],
  ];
  return parts
    .filter(([total]) => total)
    .map(([total, one, many]) => `${count(total)} ${total === 1 ? one : many}`)
    .join(' · ');
}

const EMAIL = /[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i;

/** Un correo por renglón, con o sin nombre: «Ana López, ana@correo.com», «Ana <ana@correo.com>» o dos columnas de Excel. */
export function parseExtra(text: string): { list: ExtraRecipient[]; ignored: number } {
  const found = new Map<string, ExtraRecipient>();
  let ignored = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const emails = line.match(new RegExp(EMAIL.source, 'gi')) ?? [];
    if (!emails.length) {
      ignored++;
      continue;
    }
    const name = emails.length === 1 ? line.replace(emails[0], ' ').replace(/[<>",;\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    for (const email of emails) {
      const key = email.toLowerCase();
      if (!found.has(key)) found.set(key, name ? { email: key, name } : { email: key });
    }
  }
  return { list: [...found.values()], ignored };
}

export const formatExtra = (list: readonly ExtraRecipient[]): string =>
  list.map(({ email, name }) => (name ? `${name}, ${email}` : email)).join('\n');
