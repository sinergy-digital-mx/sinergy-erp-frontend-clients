import { VersionDisplayStatus } from '../models/price-list-version.model';

/** Etiqueta y tono (`.lp-status[data-tone]`) de cada estado de versión. */
export const VERSION_STATUS: Record<VersionDisplayStatus, { label: string; tone: string; hint: string }> = {
  draft: {
    label: 'Borrador',
    tone: 'warn',
    hint: 'Se está preparando. Los precios aún no se usan en ventas.',
  },
  scheduled: {
    label: 'Programada',
    tone: 'info',
    hint: 'Se publica sola a su hora. Mientras tanto ventas sigue con los precios de hoy.',
  },
  active: {
    label: 'Vigente',
    tone: 'good',
    hint: 'Sus precios son los que usan ventas y cotizaciones.',
  },
  expired: {
    label: 'Vigencia vencida',
    tone: 'bad',
    hint: 'Sigue en uso, pero su vigencia ya terminó. Publica una versión nueva.',
  },
  superseded: {
    label: 'Reemplazada',
    tone: 'neutral',
    hint: 'Historial. Una versión más nueva la reemplazó.',
  },
};

/** Ahora en Tijuana, `AAAA-MM-DDTHH:mm`: el servidor usa esa zona aunque la computadora tenga otra. */
export function nowStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function todayIso(): string {
  return nowStamp().slice(0, 10);
}

/** La fecha y hora todavía no llegan. Sin hora, cuenta desde que empieza el día. */
export function isFuture(date: string, time: string): boolean {
  return !!date && `${date}T${time || '00:00'}` > nowStamp();
}

export function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(y, m - 1, d + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

/** "Semana 49 · 2026" (semana ISO de la fecha). */
export function weekName(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `Semana ${week} · ${target.getUTCFullYear()}`;
}

/** Guarda un archivo que llegó como blob, usando el nombre de Content-Disposition. */
export function saveBlob(blob: Blob, contentDisposition: string | null, fallback: string): void {
  let filename = fallback;
  if (contentDisposition) {
    const star = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
    const plain = /filename="?([^";]+)"?/i.exec(contentDisposition);
    if (star) filename = decodeURIComponent(star[1]);
    else if (plain) filename = plain[1];
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
