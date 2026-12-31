import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal } from '@angular/core';
import {
  AlignLeft, ArrowDown, ArrowUp, ChevronDown, Copy, Heading, Image, LayoutGrid, ListChecks, LucideAngularModule, MessageSquareQuote, Minus, MousePointerClick,
  Plus, RectangleHorizontal, Table2, Trash2,
} from 'lucide-angular';
import type { CampaignDesign, DesignBlock, DesignBlockType, DesignTheme, UploadedImage } from '../../models/bulk-email.model';
import { BLOCK_LABELS, PALETTES, blockSummary, emptyCard, moveItem, newBlock } from '../../utils/design.util';
import { ImageFieldComponent } from '../image-field/image-field.component';

const ICONS: Record<DesignBlockType, typeof Plus> = {
  banner: RectangleHorizontal,
  heading: Heading,
  text: AlignLeft,
  image: Image,
  button: MousePointerClick,
  cards: LayoutGrid,
  list: ListChecks,
  highlight: MessageSquareQuote,
  details: Table2,
  divider: Minus,
};
/** Cambios de estructura: se pueden deshacer de un paso. */
export interface DesignChange {
  design: CampaignDesign;
  structural: boolean;
}

/** Edición a mano: estilo del correo y sus bloques. */
@Component({
  selector: 'app-design-editor',
  imports: [ImageFieldComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './design-editor.component.html',
  styleUrl: './design-editor.component.scss',
})
export class DesignEditorComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly design = input.required<CampaignDesign>();
  readonly selected = input<number | null>(null);
  readonly imageUrls = input<Record<string, string>>({});
  readonly changed = output<DesignChange>();
  readonly selectedChange = output<number | null>();
  readonly uploaded = output<UploadedImage>();

  readonly icons = { ArrowDown, ArrowUp, ChevronDown, Copy, Plus, Trash2 };
  readonly blockIcons = ICONS;
  readonly labels = BLOCK_LABELS;
  readonly types = Object.keys(BLOCK_LABELS) as DesignBlockType[];
  readonly palettes = PALETTES;
  readonly summary = blockSummary;
  readonly adding = signal(false);
  readonly styling = signal(false);
  readonly theme = computed(() => this.design().theme);
  readonly colors: Array<{ key: 'accent' | 'surface' | 'background' | 'header_background' | 'text'; label: string }> = [
    { key: 'accent', label: 'Botones' },
    { key: 'text', label: 'Texto' },
    { key: 'surface', label: 'Hoja' },
    { key: 'background', label: 'Alrededor' },
    { key: 'header_background', label: 'Encabezado' },
  ];

  constructor() {
    effect(() => {
      const selected = this.selected();
      if (selected === null) return;
      setTimeout(() => this.host.nativeElement.querySelector(`[data-row="${selected}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    });
  }

  toggle(index: number): void {
    this.selectedChange.emit(this.selected() === index ? null : index);
  }

  setTheme(change: Partial<DesignTheme>): void {
    this.changed.emit({ design: { ...this.design(), theme: { ...this.theme(), ...change } }, structural: false });
  }

  setColor(key: keyof DesignTheme, color: string): void {
    this.setTheme({ [key]: color });
  }

  isPalette(palette: (typeof PALETTES)[number]): boolean {
    const theme = this.theme();
    return theme.accent === palette.theme.accent && theme.surface === palette.theme.surface && theme.background === palette.theme.background;
  }

  /** Cambia campos de un bloque. */
  patch(index: number, change: object): void {
    this.setBlocks(this.design().blocks.map((block, at) => (at === index ? ({ ...block, ...change } as DesignBlock) : block)));
  }

  patchItem(index: number, item: number, change: object): void {
    this.patch(index, { items: this.itemsOf(index).map((value, at) => (at === item ? { ...value, ...change } : value)) });
  }

  addItem(index: number): void {
    const block = this.design().blocks[index];
    const item = block.type === 'cards' ? emptyCard() : block.type === 'list' ? { title: '', text: '' } : { label: '', value: '' };
    this.patch(index, { items: [...this.itemsOf(index), item] });
  }

  removeItem(index: number, item: number): void {
    this.setBlocks(
      this.design().blocks.map((block, at) => (at === index ? ({ ...block, items: this.itemsOf(index).filter((_, i) => i !== item) } as DesignBlock) : block)),
      true,
    );
  }

  add(type: DesignBlockType): void {
    const blocks = [...this.design().blocks];
    // Debajo del que está abierto, o al final.
    const at = this.selected() === null ? blocks.length : this.selected()! + 1;
    blocks.splice(at, 0, newBlock(type));
    this.adding.set(false);
    this.setBlocks(blocks, true);
    this.selectedChange.emit(at);
  }

  move(index: number, to: number): void {
    this.setBlocks(moveItem(this.design().blocks, index, to), true);
    this.selectedChange.emit(to);
  }

  duplicate(index: number): void {
    const blocks = [...this.design().blocks];
    blocks.splice(index + 1, 0, structuredClone(blocks[index]));
    this.setBlocks(blocks, true);
    this.selectedChange.emit(index + 1);
  }

  remove(index: number): void {
    this.setBlocks(this.design().blocks.filter((_, at) => at !== index), true);
    this.selectedChange.emit(null);
  }

  /** Mete el nombre de la persona donde está el cursor. */
  insertName(index: number, area: HTMLTextAreaElement): void {
    const at = area.selectionStart;
    this.patch(index, { text: `${area.value.slice(0, at)}{{nombre}}${area.value.slice(area.selectionEnd)}` });
    setTimeout(() => {
      area.focus();
      area.setSelectionRange(at + 10, at + 10);
    });
  }

  private itemsOf(index: number): object[] {
    return (this.design().blocks[index] as { items?: object[] }).items ?? [];
  }

  private setBlocks(blocks: DesignBlock[], structural = false): void {
    this.changed.emit({ design: { ...this.design(), blocks }, structural });
  }
}
