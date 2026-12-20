import { describe, expect, it } from 'vitest';
import { decodeTicketText } from './escpos-preview.util';

describe('decodeTicketText', () => {
  it('lee ¡ ¿ ñ Ñ de la página PC850 del ticket', () => {
    expect(decodeTicketText(new Uint8Array([0xad, 0x48, 0x4f, 0x4c, 0x41, 0x21, 0xa8, 0xa4, 0xa5]))).toBe('¡HOLA!¿ñÑ');
  });

  it('respeta UTF-8 válido', () => {
    expect(decodeTicketText(new TextEncoder().encode('Año ¡sí!'))).toBe('Año ¡sí!');
  });
});
