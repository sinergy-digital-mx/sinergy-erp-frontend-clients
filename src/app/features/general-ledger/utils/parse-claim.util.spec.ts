import { describe, expect, it } from 'vitest';
import { parseClaim } from './parse-claim.util';

describe('parseClaim', () => {
  it('entiende importes escritos a mano', () => {
    expect(parseClaim('$12,500.50')).toBe(12500.5);
    expect(parseClaim(' 0 ')).toBe(0);
    expect(parseClaim('')).toBeNull();
    expect(parseClaim('doce')).toBeNull();
  });
});
