import { describe, expect, it } from 'vitest';
import { readOwnerMismatch } from './invoice-owner.model';

describe('readOwnerMismatch', () => {
  it('reconoce solo el aviso de factura de otra persona', () => {
    const body = { code: 'INVOICE_OWNER_MISMATCH', message: 'x' };
    expect(readOwnerMismatch({ status: 409, error: body })).toBe(body);
    expect(readOwnerMismatch({ status: 409, error: { message: 'Ya está registrada' } })).toBeNull();
    expect(readOwnerMismatch(new Error('sin red'))).toBeNull();
    expect(readOwnerMismatch(null)).toBeNull();
  });
});
