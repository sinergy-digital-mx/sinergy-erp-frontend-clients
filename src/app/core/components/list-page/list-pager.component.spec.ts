import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { LocalPager } from './list-pager.component';

describe('LocalPager', () => {
  it('reparte la lista y no se queda en una página que ya no existe', () => {
    const source = signal(Array.from({ length: 120 }, (_, index) => index));
    const pager = new LocalPager(source);
    expect(pager.rows()).toHaveLength(50);
    pager.go({ page: 3, limit: 50 });
    expect(pager.rows()).toEqual(source().slice(100));
    source.set([1, 2, 3]);
    expect(pager.page()).toBe(1);
    expect(pager.rows()).toEqual([1, 2, 3]);
  });
});
