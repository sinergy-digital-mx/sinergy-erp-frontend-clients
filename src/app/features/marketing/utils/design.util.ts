import type { CampaignContent, CampaignDesign, DesignBlock, DesignBlockType, DesignCard, DesignTheme } from '../models/bulk-email.model';

export const DEFAULT_THEME: DesignTheme = {
  background: '#f3f4f6',
  surface: '#ffffff',
  text: '#374151',
  accent: '#1f2937',
  font: 'sans',
  corners: 'soft',
  header: 'logo',
  header_background: '#ffffff',
};

/** En el orden del menú «Agregar». */
export const BLOCK_LABELS: Record<DesignBlockType, string> = {
  banner: 'Portada',
  heading: 'Título',
  text: 'Texto',
  image: 'Foto',
  button: 'Botón',
  cards: 'Tarjetas',
  list: 'Lista',
  highlight: 'Recuadro',
  details: 'Datos',
  divider: 'Separación',
};

export const PALETTES: Array<{ name: string; theme: Pick<DesignTheme, 'background' | 'surface' | 'text' | 'accent' | 'header_background'> }> = [
  { name: 'Azul', theme: { background: '#eef2f8', surface: '#ffffff', text: '#334155', accent: '#1d4ed8', header_background: '#ffffff' } },
  { name: 'Bosque', theme: { background: '#edf2ec', surface: '#ffffff', text: '#37433a', accent: '#1f6b45', header_background: '#ffffff' } },
  { name: 'Vino', theme: { background: '#f5eeef', surface: '#ffffff', text: '#4a3a3d', accent: '#8f1d3f', header_background: '#ffffff' } },
  { name: 'Mandarina', theme: { background: '#fbf1e8', surface: '#ffffff', text: '#4a3b2f', accent: '#c2410c', header_background: '#ffffff' } },
  { name: 'Noche', theme: { background: '#0b1220', surface: '#141d2f', text: '#d6deeb', accent: '#5eead4', header_background: '#141d2f' } },
  { name: 'Grafito', theme: { background: '#e9eaec', surface: '#ffffff', text: '#3f3f46', accent: '#18181b', header_background: '#18181b' } },
];

export const emptyCard = (): DesignCard => ({ image_id: null, title: '', text: '', price: '', button_text: '', button_url: '' });

export function newBlock(type: DesignBlockType): DesignBlock {
  switch (type) {
    case 'banner':
      return { type, eyebrow: '', title: 'Tu título aquí', text: '', button_text: '', button_url: '', image_id: null, background: '', align: 'center' };
    case 'heading':
      return { type, text: 'Título', size: 'medium', align: 'left' };
    case 'text':
      return { type, text: 'Escribe aquí tu mensaje.', align: 'left' };
    case 'image':
      return { type, image_id: null, alt: '', url: '', width: 'inset' };
    case 'button':
      return { type, text: 'Ver más', url: '', style: 'solid', align: 'center' };
    case 'cards':
      return { type, columns: 2, items: [{ ...emptyCard(), title: 'Primera' }, { ...emptyCard(), title: 'Segunda' }] };
    case 'list':
      return { type, marker: 'check', items: [{ title: 'Primer punto', text: '' }, { title: 'Segundo punto', text: '' }] };
    case 'highlight':
      return { type, title: 'Importante', text: '', background: '', align: 'left' };
    case 'details':
      return { type, items: [{ label: 'Fecha', value: '' }, { label: 'Lugar', value: '' }] };
    case 'divider':
      return { type, style: 'line' };
  }
}

/** Base para quien empieza a mano. */
export const starterDesign = (accent: string): CampaignDesign => ({
  theme: { ...DEFAULT_THEME, accent },
  blocks: [newBlock('banner'), { type: 'text', text: 'Hola {{nombre}},\n\nEscribe aquí tu mensaje.', align: 'left' }],
});

/** Una línea para reconocer el bloque sin abrirlo. */
export function blockSummary(block: DesignBlock): string {
  switch (block.type) {
    case 'banner':
    case 'highlight':
      return clean(block.title || block.text);
    case 'heading':
    case 'text':
    case 'button':
      return clean(block.text);
    case 'image':
      return block.image_id ? clean(block.alt) : 'Falta la foto';
    case 'cards':
    case 'list':
      return clean(block.items.map((item) => item.title).filter(Boolean).join(', '));
    case 'details':
      return clean(block.items.map((item) => item.label).filter(Boolean).join(', '));
    case 'divider':
      return block.style === 'line' ? 'Línea' : 'Espacio';
  }
}
const clean = (text: string): string => text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);

/** Fotos que usa el correo. */
export function designImages(design: CampaignDesign | null | undefined): string[] {
  const ids = (design?.blocks ?? []).flatMap((block) => {
    if (block.type === 'cards') return block.items.map((item) => item.image_id);
    return block.type === 'banner' || block.type === 'image' ? [block.image_id] : [];
  });
  return [...new Set(ids.filter((id): id is string => !!id))];
}

/** Borrador del formulario anterior, en bloques. */
export function designFromSimple(content: CampaignContent, accent: string): CampaignDesign | null {
  const blocks: DesignBlock[] = [];
  if (content.image_id) blocks.push({ type: 'image', image_id: content.image_id, alt: '', url: '', width: 'full' });
  if (content.title?.trim()) blocks.push({ type: 'heading', text: content.title.trim(), size: 'large', align: 'left' });
  if (content.body?.trim()) blocks.push({ type: 'text', text: content.body, align: 'left' });
  if (content.button_text?.trim()) {
    blocks.push({ type: 'button', text: content.button_text.trim(), url: content.button_url?.trim() ?? '', style: 'solid', align: 'left' });
  }
  return blocks.length ? { theme: { ...DEFAULT_THEME, accent }, blocks } : null;
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  if (to < 0 || to >= copy.length) return copy;
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}
