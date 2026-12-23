/** Horas escritas a mano: «10», «10am», «3:30 pm», «1430». Devuelve 'HH:mm' o null. */
export function parseTimeInput(raw: string): string | null {
  const text = String(raw ?? '').toLowerCase().replace(/\s|\./g, '');
  const match = /^(\d{1,2})(?::?(\d{2}))?(a|p|am|pm|hrs?|h)?$/.exec(text);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const suffix = match[3]?.[0];
  if (minute > 59) return null;
  if (suffix === 'a' || suffix === 'p') {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (suffix === 'p' ? 12 : 0);
  } else if (!suffix && match[1].length === 1 && hour >= 1 && hour <= 5) {
    // Sin a. m./p. m., de 1 a 5 se entiende de la tarde: nadie entrega a las 3 de la mañana.
    hour += 12;
  }
  return hour > 23 ? null : `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** '16:30' → '4:30 PM'. */
export function formatTime12(value: string | null | undefined): string {
  const match = /^(\d{2}):(\d{2})/.exec(String(value ?? ''));
  if (!match) return '';
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Opciones de la lista: cada media hora desde las 5 AM; con algo escrito, solo las que coinciden. */
export function timeOptions(typed = ''): string[] {
  const all: string[] = [];
  for (let i = 0; i < 48; i++) {
    const total = (5 * 60 + i * 30) % (24 * 60);
    all.push(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`);
  }
  const text = typed.trim();
  if (!text) return all;
  const parsed = parseTimeInput(text);
  const compact = text.toLowerCase().replace(/\s|\./g, '');
  const matches = all.filter((value) => formatTime12(value).toLowerCase().replace(' ', '').startsWith(compact));
  return parsed ? [parsed, ...matches.filter((value) => value !== parsed)] : matches;
}
