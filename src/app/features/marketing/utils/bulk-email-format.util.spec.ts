import { describe, expect, it } from 'vitest';
import type { CampaignRecipient } from '../models/bulk-email.model';
import { formatExtra, leftOut, parseExtra, percent, recipientState } from './bulk-email-format.util';

describe('parseExtra', () => {
  it('entiende renglones con nombre, Excel y varios correos juntos', () => {
    const { list, ignored } = parseExtra('Ana López, Ana@correo.com\nBeto\tbeto@correo.mx\n"Caro" <caro@x.com>\n\nd@x.com; e@x.com\nsin correo\nana@correo.com');
    expect(list).toEqual([
      { email: 'ana@correo.com', name: 'Ana López' },
      { email: 'beto@correo.mx', name: 'Beto' },
      { email: 'caro@x.com', name: 'Caro' },
      { email: 'd@x.com' },
      { email: 'e@x.com' },
    ]);
    expect(ignored).toBe(1);
    expect(parseExtra(formatExtra(list)).list).toEqual(list);
  });
});

describe('textos', () => {
  it('porcentajes', () => {
    expect([percent(0, 0), percent(1, 300), percent(1, 2), percent(5, 100)]).toEqual(['0%', '0.3%', '50%', '5%']);
  });

  it('dice quién queda fuera y calla lo que está en cero', () => {
    const base = { total: 1, customers: 1, leads: 0, extra: 0, without_email: 0, invalid: 0, duplicated: 1, suppressed: 2, lead_origins: [] };
    expect(leftOut(base)).toBe('1 repetido · 2 en la lista de bajas');
  });

  it('la queja pesa más que haberlo abierto', () => {
    const row = { status: 'sent', opened_at: '2026-01-01 10:00:00', complained_at: '2026-01-01 11:00:00' } as CampaignRecipient;
    expect(recipientState(row).tone).toBe('bad');
    expect(recipientState({ ...row, complained_at: null }).label).toBe('Abierto');
  });
});
