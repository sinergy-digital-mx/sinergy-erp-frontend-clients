import { describe, expect, it } from 'vitest';
import { ACCOUNTING_TAB_IDS } from './accounting-view-query.util';
import { ACCOUNTING_SECTIONS, allowedSections, sectionOfTab } from './accounting-sections.util';

describe('secciones de Cobranza y pagos', () => {
  it('cada pestaña está en una sola sección', () => {
    const tabs = ACCOUNTING_SECTIONS.flatMap((section) => section.tabs);
    expect([...tabs].sort()).toEqual([...ACCOUNTING_TAB_IDS].sort());
    expect(sectionOfTab('credit-notes')).toBe('collections');
  });

  it('solo muestra las permitidas; una sesión vieja las ve todas', () => {
    expect(allowedSections((id) => id === 'payables').map((row) => row.id)).toEqual(['payables']);
    expect(allowedSections(() => false)).toHaveLength(3);
  });
});
