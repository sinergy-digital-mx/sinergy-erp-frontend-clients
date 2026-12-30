import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  computed,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvailableList, ListChange, PriceListOption, VersionList } from '../../models/price-list-version.model';

/** done(true) cierra el formulario; done(false) lo deja abierto para corregir. */
export interface ListSaveEvent {
  id: string;
  changes: ListChange;
  done: (ok: boolean) => void;
}

export interface ListAddEvent {
  body: { price_list_id?: string; name?: string; margin_percent?: number | null };
  done: (ok: boolean) => void;
}

/**
 * Engrane "Listas": el ojo muestra u oculta cada lista en la hoja (preferencia local).
 * En borrador también se cambia nombre y margen, se quitan listas y se agregan otras.
 */
@Component({
  selector: 'app-list-picker',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './list-picker.component.html',
  styleUrl: './list-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListPickerComponent {
  @Input({ required: true }) set lists(value: VersionList[]) {
    this.listsSig.set(value);
  }
  @Input({ required: true }) set visible(value: ReadonlySet<string>) {
    this.visibleSig.set(value);
  }
  /** Si es false (versión publicada) solo se elige qué ver. */
  @Input() canEditLists = false;
  @Input() saving = false;
  @Output() visibleChange = new EventEmitter<ReadonlySet<string>>();
  @Output() listRemove = new EventEmitter<VersionList>();
  @Input() set available(value: AvailableList[]) {
    this.availableSig.set(value ?? []);
  }
  @Output() listSave = new EventEmitter<ListSaveEvent>();
  @Output() listAdd = new EventEmitter<ListAddEvent>();

  readonly availableSig = signal<AvailableList[]>([]);
  readonly freeLists = computed(() => this.availableSig().filter((list) => !list.draft));
  /** Listas que ya están en otro borrador: se dice en cuál. */
  readonly takenLists = computed(() => this.availableSig().filter((list) => list.draft));
  /** Lista abierta en edición (nombre y margen). */
  readonly editingId = signal<string | null>(null);
  readonly editName = signal('');
  readonly editMargin = signal('');
  /** Formulario "Agregar lista". */
  readonly adding = signal(false);
  readonly newName = signal('');
  readonly newMargin = signal('');
  readonly formBusy = signal(false);
  readonly formError = signal<string | null>(null);

  readonly open = signal(false);
  readonly query = signal('');
  readonly listsSig = signal<VersionList[]>([]);
  readonly visibleSig = signal<ReadonlySet<string>>(new Set());

  readonly filtered = computed(() => {
    const term = normalize(this.query());
    if (!term) return this.listsSig();
    return this.listsSig().filter((list) => normalize(`${list.label} ${list.name}`).includes(term));
  });
  readonly visibleCount = computed(() => this.listsSig().filter((list) => this.visibleSig().has(list.id)).length);

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  @HostListener('document:mousedown', ['$event'])
  onDocument(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.editingId() || this.adding()) {
      this.cancelForms();
      return;
    }
    this.open.set(false);
  }

  toggleOpen(): void {
    this.open.update((value) => !value);
  }

  isVisible(id: string): boolean {
    return this.visibleSig().has(id);
  }

  toggleVisible(id: string): void {
    const next = new Set(this.visibleSig());
    if (next.has(id)) {
      if (next.size === 1) return; // Siempre queda al menos una lista a la vista.
      next.delete(id);
    } else {
      next.add(id);
    }
    this.visibleChange.emit(next);
  }

  remove(list: VersionList): void {
    if (this.canEditLists && !this.saving && this.listsSig().length > 1) this.listRemove.emit(list);
  }

  showAll(): void {
    this.visibleChange.emit(new Set(this.listsSig().map((list) => list.id)));
  }

  // ---- Nombre y margen ----

  startEdit(list: VersionList): void {
    if (!this.canEditLists) return;
    this.adding.set(false);
    this.formError.set(null);
    this.editingId.set(list.id);
    this.editName.set(list.name);
    this.editMargin.set(list.margin_percent == null ? '' : String(Number(list.margin_percent)));
  }

  saveEdit(list: VersionList): void {
    if (this.formBusy()) return;
    const name = this.editName().trim();
    if (!name) return this.formError.set('Escribe el nombre de la lista.');
    const margin = parseMargin(this.editMargin());
    if (margin === undefined) return this.formError.set('El margen debe ser un número entre -100 y 999.99.');

    const changes: ListChange = {};
    if (name !== list.name) changes.name = name;
    const currentMargin = list.margin_percent == null ? null : Number(list.margin_percent);
    if (margin !== currentMargin) changes.margin_percent = margin;
    if (!Object.keys(changes).length) return this.cancelForms();

    this.formBusy.set(true);
    this.formError.set(null);
    this.listSave.emit({
      id: list.id,
      changes,
      done: (ok) => {
        this.formBusy.set(false);
        if (ok) this.cancelForms();
      },
    });
  }

  // ---- Agregar lista ----

  startAdd(): void {
    if (!this.canEditLists) return;
    this.editingId.set(null);
    this.formError.set(null);
    this.newName.set('');
    this.newMargin.set('');
    this.adding.set(true);
  }

  addExisting(option: PriceListOption): void {
    if (this.formBusy()) return;
    this.emitAdd({ price_list_id: option.id });
  }

  addNew(): void {
    if (this.formBusy()) return;
    const name = this.newName().trim();
    if (!name) return this.formError.set('Escribe el nombre de la lista.');
    const margin = parseMargin(this.newMargin());
    if (margin === undefined) return this.formError.set('El margen debe ser un número entre -100 y 999.99.');
    this.emitAdd({ name, margin_percent: margin });
  }

  cancelForms(): void {
    this.editingId.set(null);
    this.adding.set(false);
    this.formError.set(null);
  }

  private emitAdd(body: ListAddEvent['body']): void {
    this.formBusy.set(true);
    this.formError.set(null);
    this.listAdd.emit({
      body,
      done: (ok) => {
        this.formBusy.set(false);
        if (ok) this.cancelForms();
      },
    });
  }

  marginText(list: VersionList): string {
    return list.margin_percent == null ? 'Sin margen' : `Margen ${Number(list.margin_percent)}%`;
  }
}

/** '' = sin margen (null); undefined = valor inválido. */
function parseMargin(raw: string): number | null | undefined {
  const text = raw.trim().replace('%', '').replace(',', '.');
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < -100 || value > 999.99) return undefined;
  return Math.round(value * 100) / 100;
}

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}
