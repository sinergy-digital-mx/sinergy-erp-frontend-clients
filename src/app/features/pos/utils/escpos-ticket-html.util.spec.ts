import { describe, expect, it } from 'vitest';
import { buildEscPosTicketHtml } from './escpos-ticket-html.util';
import { dropInvoiceUrlLines, EscPosPreviewLine } from './escpos-preview.util';

const line = (text: string, extra: Partial<EscPosPreviewLine> = {}) => ({ kind: 'text', text, ...extra }) as EscPosPreviewLine;

describe('buildEscPosTicketHtml', () => {
  it('PassPRNT: el renglón de importe va en columnas (el precio no se parte)', () => {
    const html = buildEscPosTicketHtml([line(`EXTRA 1/2 SHOT${' '.repeat(28)}$25.00`)], { target: 'passprnt' });
    expect(html).toContain('<span class="k">EXTRA 1/2 SHOT</span><span class="v" style="min-width:34ch">$25.00</span>');
  });

  it('QZ (Windows): renglón de producto en 4 columnas alineadas', () => {
    const text = 'TRIPLAY BIRCH 1/2         55  $458.89 $25,238.95';
    const html = buildEscPosTicketHtml([line(text)], { target: 'qz' });
    expect(html).toContain('<span class="k">TRIPLAY BIRCH 1/2</span>');
    expect(html).toContain('<span class="v" style="min-width:11ch">55</span>');
    expect(html).toContain('<span class="v" style="min-width:9ch">$458.89</span>');
    // Renglón «Renglones: 2        Cantidad: 110»: dos columnas de texto.
    expect(buildEscPosTicketHtml([line('Renglones: 2        Cantidad: 110')])).toContain('<span class="k">Renglones: 2</span>');
    expect(html).toContain('<span class="v" style="min-width:11ch">$25,238.95</span>');
  });

  it('renglones centrados y de una sola columna se quedan como texto', () => {
    expect(buildEscPosTicketHtml([line('No. Caja: 1')], { target: 'qz' })).not.toContain('class="k"');
    expect(buildEscPosTicketHtml([line('15 dic 2026,  4:06 pm', { align: 'center' })], { target: 'passprnt' })).not.toContain(
      'class="k"',
    );
  });
});

describe('dropInvoiceUrlLines', () => {
  it('quita el link escrito y deja el folio', () => {
    const out = dropInvoiceUrlLines([
      line('Escanea el QR o entra a:'),
      line('https://facturacion.sinergydigital.mx/facturar/M'),
      line('ZN-CTR-INV-001081?email=psic.x%40gmail'),
      line('.com'),
      { kind: 'qr', text: '', align: 'center', bold: false, qrSrc: 'data:' },
      line('Folio: MZN-CTR-INV-001081'),
    ]);
    expect(out.map((row) => row.text)).toEqual(['Escanea el QR para facturar', '', 'Folio: MZN-CTR-INV-001081']);
  });
});
