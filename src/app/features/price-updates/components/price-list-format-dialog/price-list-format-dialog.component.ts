import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, forkJoin } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { downscaleImage } from '../../../../core/utils/image-downscale.util';
import {
  FileFormat,
  FormatPreview,
  PreviewCell,
  PriceListCard,
  PriceListFormat,
  PriceListLayout,
  PriceListPreview,
  Recipient,
} from '../../models/price-list-file.model';
import { PriceListFileService } from '../../services/price-list-file.service';
import { shortDate } from '../../utils/price-update-calc';
import { saveBlob } from '../../utils/version-status';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  files: string[];
  failed?: boolean;
}

interface PreviewRow {
  title: string | null;
  /** Un bloque, o dos si la lista va en dos tablas lado a lado. */
  cells: Array<PreviewCell[] | null>;
  zebra: boolean;
}

type Sample = { blob: Blob; name: string };
type Confirm = 'close' | 'switch' | 'remove';

const MAX_FILES = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_SIDE = 2000;
const READABLE = /\.(xlsx|xls|xlsm|csv|ods|pdf|jpe?g|png|webp)$/i;

/** Formato con IA de una lista: instrucciones o archivo de ejemplo, vista previa y guardar para todos o para un cliente. */
@Component({
  selector: 'app-price-list-format-dialog',
  imports: [ConfirmDialogComponent],
  templateUrl: './price-list-format-dialog.component.html',
  styleUrl: './price-list-format-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class PriceListFormatDialogComponent {
  private readonly api = inject(PriceListFileService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  readonly list = input.required<PriceListCard>();
  readonly closed = output<void>();
  /** Se guardó o quitó un formato. */
  readonly changed = output<void>();

  readonly ideas = [
    'Ponla en dos bloques para que quepa en menos hojas',
    'Agrega una columna vacía de Pedido para que la llenen',
    'Muestra el precio con impuestos y quita el código',
    'Solo en Excel, por orden alfabético y sin categorías',
  ];

  readonly formats = signal<PriceListFormat[]>([]);
  private readonly assigned = signal<Recipient[]>([]);
  readonly customerId = signal<string | null>(null);
  readonly layout = signal<PriceListLayout | null>(null);
  readonly preview = signal<PriceListPreview | null>(null);
  readonly messages = signal<ChatMessage[]>([]);
  readonly draft = signal('');
  readonly files = signal<File[]>([]);
  readonly dirty = signal(false);
  readonly loading = signal(true);
  readonly sending = signal(false);
  readonly saving = signal(false);
  readonly downloading = signal<FileFormat | null>(null);
  readonly confirm = signal<Confirm | null>(null);
  readonly busy = computed(() => this.loading() || this.sending() || this.saving());
  readonly canSubmit = computed(() => !this.busy() && !!this.layout() && (!!this.draft().trim() || this.files().length > 0));

  readonly general = computed(() => this.formats().find((item) => !item.customer_id) ?? null);
  /** Formato guardado de lo que está elegido. */
  readonly saved = computed(() => this.formats().find((item) => item.customer_id === this.customerId()) ?? null);
  readonly customers = computed(() => {
    const names = new Map(this.assigned().map((item) => [item.customer_id, item.name]));
    const saved = new Set<string>();
    for (const item of this.formats()) {
      if (!item.customer_id) continue;
      saved.add(item.customer_id);
      if (!names.has(item.customer_id)) names.set(item.customer_id, item.customer_name ?? 'Cliente');
    }
    return [...names]
      .map(([id, name]) => ({ id, name, saved: saved.has(id) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });
  readonly statusText = computed(() => {
    if (this.dirty()) return 'Cambios sin guardar';
    const saved = this.saved();
    if (saved) {
      return `Guardado ${shortDate(saved.updated_at)}${saved.updated_by_name ? ` · ${saved.updated_by_name}` : ''}${
        saved.sample_name ? ` · ejemplo: ${saved.sample_name}` : ''
      }`;
    }
    return this.customerId() && this.general() ? 'Usa el formato de la lista' : 'Usa el formato normal';
  });

  readonly blocks = computed(() => (this.preview()?.tables_per_row === 2 ? [0, 1] : [0]));
  readonly span = computed(() => {
    const columns = this.preview()?.columns.length ?? 0;
    return this.blocks().length === 2 ? columns * 2 + 1 : columns;
  });
  readonly rows = computed<PreviewRow[]>(() => {
    const preview = this.preview();
    if (!preview) return [];
    return preview.groups.flatMap((group) => {
      const title: PreviewRow[] = group.title ? [{ title: group.title, cells: [], zebra: false }] : [];
      const half = Math.ceil(group.rows.length / 2);
      const lines =
        preview.tables_per_row === 2
          ? group.rows.slice(0, half).map((row, index) => [row, group.rows[half + index] ?? null])
          : group.rows.map((row) => [row]);
      return [...title, ...lines.map((cells, index) => ({ title: null, cells, zebra: preview.style.zebra && index % 2 === 1 }))];
    });
  });

  private pendingTarget: string | null = null;
  private sample: Sample | null = null;
  private previewRequest?: Subscription;

  constructor() {
    effect(() => {
      const id = this.list().id;
      untracked(() => this.loadList(id));
    });
    // Baja al último mensaje.
    effect(() => {
      this.messages();
      this.sending();
      const element = this.scroller()?.nativeElement;
      if (element) setTimeout(() => element.scrollTo({ top: element.scrollHeight }));
    });
  }

  onEscape(): void {
    if (this.confirm()) this.confirm.set(null);
    else this.ask('close');
  }

  ask(action: 'close' | 'remove'): void {
    if (this.saving()) return;
    if (action === 'close' && !this.dirty() && !this.sending()) {
      this.closed.emit();
      return;
    }
    this.confirm.set(action);
  }

  onTarget(select: HTMLSelectElement): void {
    const next = select.value || null;
    if (next === this.customerId()) return;
    if (this.dirty()) {
      this.pendingTarget = next;
      // El selector se queda en el actual hasta confirmar.
      select.value = this.customerId() ?? '';
      this.confirm.set('switch');
      return;
    }
    this.loadTarget(next);
  }

  runConfirm(action: Confirm): void {
    if (action === 'remove') {
      this.remove();
      return;
    }
    this.confirm.set(null);
    if (action === 'close') this.closed.emit();
    else this.loadTarget(this.pendingTarget);
  }

  removeText(): string {
    if (!this.customerId()) return 'La lista vuelve al formato normal. Los clientes con su propio formato lo conservan.';
    return this.general() ? 'Este cliente recibirá el formato de la lista.' : 'Este cliente recibirá el formato normal.';
  }

  onKey(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    void this.submit();
  }

  pick(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.addFiles([...(target.files ?? [])]);
    target.value = '';
  }

  onPaste(event: ClipboardEvent): void {
    const files = [...(event.clipboardData?.files ?? [])];
    if (!files.length) return;
    event.preventDefault();
    this.addFiles(files);
  }

  removeFile(index: number): void {
    this.files.update((files) => files.filter((_, i) => i !== index));
  }

  async submit(): Promise<void> {
    if (!this.canSubmit()) return;
    const message = this.draft().trim();
    const picked = this.files();
    // Lo que falló no cuenta como conversación.
    const history = this.messages()
      .filter((item) => !item.failed && item.text)
      .map(({ role, text }) => ({ role, text }));
    this.sending.set(true);
    this.draft.set('');
    this.files.set([]);
    this.messages.update((list) => [...list, { role: 'user', text: message, files: picked.map((file) => file.name) }]);

    const fail = (text: string) => {
      this.sending.set(false);
      this.messages.update((list) => [...list, { role: 'assistant', text, files: [], failed: true }]);
      // Se regresa lo escrito para volver a intentar.
      if (!this.draft()) this.draft.set(message);
      if (!this.files().length) this.files.set(picked);
    };
    let files: Sample[];
    try {
      files = await Promise.all(picked.map(toSample));
    } catch {
      return fail('No se pudo leer el archivo adjunto. Prueba con otro.');
    }
    this.api
      .formatTurn(this.list().id, { message, history, layout: this.layout(), customerId: this.customerId(), files })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.sending.set(false);
          this.show(response);
          this.dirty.set(true);
          if (files.length) this.sample = files[files.length - 1];
          this.messages.update((list) => [...list, { role: 'assistant', text: response.reply, files: [] }]);
        },
        error: (error) => fail(resolveHttpErrorMessage(error, 'No se pudo armar el formato. Intenta otra vez.')),
      });
  }

  test(format: FileFormat): void {
    const layout = this.layout();
    if (!layout || this.downloading()) return;
    this.downloading.set(format);
    this.api
      .formatRender(this.list().id, layout, format, this.customerId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.downloading.set(null);
          if (response.body) saveBlob(response.body, response.headers.get('Content-Disposition'), `lista-${this.list().label}.${format}`);
        },
        error: () => {
          this.downloading.set(null);
          this.toast.show('No se pudo generar el archivo', 'error');
        },
      });
  }

  save(): void {
    const layout = this.layout();
    if (!layout || !this.dirty() || this.busy()) return;
    this.saving.set(true);
    const instructions = this.messages()
      .filter((item) => item.role === 'user' && item.text)
      .map((item) => item.text)
      .join('\n');
    this.api
      .saveFormat(this.list().id, { layout, instructions, customerId: this.customerId(), sample: this.sample })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (formats) => {
          this.saving.set(false);
          this.formats.set(formats);
          this.dirty.set(false);
          this.sample = null;
          this.changed.emit();
          this.toast.show('Formato guardado. Se usa en las descargas y en los correos.', 'success');
        },
        error: (error) => {
          this.saving.set(false);
          this.toast.show(resolveHttpErrorMessage(error, 'No se pudo guardar el formato'), 'error');
        },
      });
  }

  private remove(): void {
    this.saving.set(true);
    this.api
      .removeFormat(this.list().id, this.customerId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (formats) => {
          this.saving.set(false);
          this.confirm.set(null);
          this.formats.set(formats);
          this.changed.emit();
          this.loadTarget(this.customerId());
          this.toast.show('Formato quitado', 'success');
        },
        error: (error) => {
          this.saving.set(false);
          this.confirm.set(null);
          this.toast.show(resolveHttpErrorMessage(error, 'No se pudo quitar el formato'), 'error');
        },
      });
  }

  private loadList(listId: string): void {
    forkJoin({ formats: this.api.formats(listId), recipients: this.api.recipients(listId) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ formats, recipients }) => {
          this.formats.set(formats);
          this.assigned.set(recipients.assigned);
          this.loadTarget(null);
        },
        error: () => {
          this.loading.set(false);
          this.toast.show('No se pudo cargar el formato', 'error');
        },
      });
  }

  /** Empieza con lo guardado: el del cliente, si no el de la lista, si no el normal. */
  private loadTarget(customerId: string | null): void {
    this.customerId.set(customerId);
    this.messages.set([]);
    this.files.set([]);
    this.sample = null;
    this.dirty.set(false);
    this.loading.set(true);
    const saved = this.saved() ?? this.general();
    this.previewRequest?.unsubscribe();
    this.previewRequest = this.api
      .formatPreview(this.list().id, saved?.layout ?? null, customerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.loading.set(false);
          this.show(response);
        },
        error: () => {
          this.loading.set(false);
          this.toast.show('No se pudo cargar la vista previa', 'error');
        },
      });
  }

  private show(response: FormatPreview): void {
    this.layout.set(response.layout);
    this.preview.set(response.preview);
  }

  private addFiles(files: File[]): void {
    const valid = files.filter((file) => READABLE.test(file.name) && file.size <= MAX_BYTES);
    if (valid.length < files.length) this.toast.show('Adjunta Excel, PDF o fotos de hasta 10 MB', 'error');
    if (this.files().length + valid.length > MAX_FILES) this.toast.show(`Máximo ${MAX_FILES} archivos por mensaje`, 'error');
    this.files.update((current) => [...current, ...valid].slice(0, MAX_FILES));
  }
}

async function toSample(file: File): Promise<Sample> {
  return { blob: file.type.startsWith('image/') ? await downscaleImage(file, MAX_IMAGE_SIDE) : file, name: file.name };
}
