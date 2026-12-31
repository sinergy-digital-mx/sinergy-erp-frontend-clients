import type { DesignBlockType } from '../models/bulk-email.model';
import { BLOCK_LABELS, blockSummary, designFromSimple, designImages, emptyCard, moveItem, newBlock } from './design.util';

describe('designFromSimple', () => {
  it('pasa el formulario anterior a bloques, en el mismo orden', () => {
    const design = designFromSimple({ mode: 'simple', title: 'Avance', body: 'Hola', image_id: 'a', button_text: 'Ver', button_url: 'https://a.mx' }, '#112233');
    expect(design?.blocks.map((block) => block.type)).toEqual(['image', 'heading', 'text', 'button']);
    expect(design?.theme.accent).toBe('#112233');
    expect(designFromSimple({ mode: 'simple', title: ' ', body: '' }, '#112233')).toBeNull();
  });
});

describe('bloques', () => {
  it('cada tipo se puede crear y resumir', () => {
    for (const type of Object.keys(BLOCK_LABELS) as DesignBlockType[]) {
      expect(newBlock(type).type).toBe(type);
      expect(typeof blockSummary(newBlock(type))).toBe('string');
    }
    expect(blockSummary({ type: 'text', text: '**Hola**\n\nmundo', align: 'left' })).toBe('Hola mundo');
  });

  it('junta las fotos sin repetir', () => {
    const cards = { type: 'cards' as const, columns: 2 as const, items: [{ ...emptyCard(), image_id: 'a' }, { ...emptyCard(), image_id: 'b' }, emptyCard()] };
    expect(designImages({ theme: {} as never, blocks: [{ ...newBlock('banner'), image_id: 'a' } as never, cards] })).toEqual(['a', 'b']);
  });

  it('mueve sin salirse de la lista', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});
