import { Component, ElementRef, HostListener, OnDestroy, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import {
  LucideAngularModule,
  Check,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  FileSpreadsheet,
  FileText,
  Mic,
  MicOff,
  Paperclip,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AiOrderCustomer, AiOrderLine, AiOrderProduct, AiOrderUnit, AiService } from '../../../../core/services/ai.service';
import { AuthService } from '../../../../core/services/auth.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downscaleImage } from '../../../../core/utils/image-downscale.util';
import { Branch } from '../../../settings/models/branch.model';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { isOtherUnit, resolveOrderUnit } from '../../utils/order-line-unit.util';
import { SalesTabsComponent } from '../../components/sales-tabs/sales-tabs.component';
import { CreateSalesOrderModalComponent } from '../../components/create-sales-order-modal/create-sales-order-modal.component';
import {
  SalesOrderCreationSettings,
  defaultSalesOrderCreationSettings,
  estimatedDateRequired,
  orderRouteRequired,
  showEstimatedDeliveryDate,
  showOrderRoute,
} from '../../models/sales-order-creation-settings.model';
import { SalesOrderSaleScope } from '../../models/sales-order.model';
import { SalesOrderService } from '../../services/sales-order.service';
import {
  AiOrderData,
  ChatFile,
  ChatFileKind,
  ChatMessage,
  SalesOrderAiSessionService,
} from '../../services/sales-order-ai-session.service';
import { TimeFieldComponent } from '../../../../core/components/time-field/time-field.component';
import { OrderWindowService } from '../../services/order-window.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

const MAX_ATTACHMENTS = 6;
const SHEET_RE = /\.(xlsx|xlsm|xls|csv|ods)$/i;

/** Web Speech API (Chrome/Edge: webkitSpeechRecognition). */
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
};

/**
 * Crear orden con IA: chat con texto, voz, fotos, PDF y Excel (la orden de compra del cliente).
 * La IA arma el borrador; cada renglón dice si se encontró en el catálogo, si hay que elegir entre
 * opciones o si no se encontró. Los datos de la orden siguen la configuración de la empresa.
 * Con todo resuelto se abre el alta normal ya llena, en Productos.
 */
@Component({
  selector: 'app-sales-order-ai',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, PageHeaderComponent, SalesTabsComponent, TimeFieldComponent],
  templateUrl: './sales-order-ai.component.html',
  styleUrl: './sales-order-ai.component.scss',
})
export class SalesOrderAiComponent implements OnDestroy {
  readonly Check = Check;
  readonly CircleAlert = CircleAlert;
  readonly CircleHelp = CircleHelp;
  readonly FileSpreadsheet = FileSpreadsheet;
  readonly FileText = FileText;
  readonly Mic = Mic;
  readonly MicOff = MicOff;
  readonly Paperclip = Paperclip;
  readonly Search = Search;
  readonly Send = Send;
  readonly Sparkles = Sparkles;
  readonly Trash2 = Trash2;
  readonly X = X;
  readonly RotateCcw = RotateCcw;
  readonly ChevronRight = ChevronRight;

  private readonly ai = inject(AiService);
  private readonly auth = inject(AuthService);
  private readonly customers = inject(CustomerService);
  private readonly salesOrders = inject(SalesOrderService);
  private readonly fiscalService = inject(FiscalConfigurationService);
  private readonly branchService = inject(BranchService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  @ViewChild('chatLog') chatLog?: ElementRef<HTMLElement>;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('messageInput') messageInput?: ElementRef<HTMLTextAreaElement>;

  readonly accept = 'image/*,.pdf,application/pdf,.xlsx,.xls,.xlsm,.csv,.ods';

  /** La conversación vive en el servicio: no se pierde al cambiar de vista. */
  private readonly session = inject(SalesOrderAiSessionService);
  readonly messages = this.session.messages;
  readonly lines = this.session.lines;
  readonly draft = this.session.draft;
  readonly attachments = this.session.attachments;
  readonly sending = this.session.sending;
  readonly dragOver = signal(false);
  /** Qué se ve en pantallas angostas (en las demás se ven los dos). */
  readonly view = signal<'chat' | 'draft'>('chat');
  /** Foto abierta en grande. */
  readonly preview = signal<string | null>(null);

  // Cliente
  readonly customer = this.session.customer;
  readonly customerOptions = this.session.customerOptions;
  readonly customerHint = this.session.customerHint;
  readonly customerSearch = signal('');
  readonly customerResults = signal<AiOrderCustomer[]>([]);
  readonly customerActive = signal(0);
  readonly customerPickerOpen = signal(false);

  // Búsqueda manual de producto (un renglón a la vez)
  readonly searchIndex = signal<number | null>(null);
  readonly searchTerm = signal('');
  readonly searchResults = signal<AiOrderProduct[]>([]);
  readonly searchActive = signal(0);
  readonly searching = signal(false);

  // Datos de la orden
  readonly settings = signal<SalesOrderCreationSettings>(defaultSalesOrderCreationSettings());
  readonly fiscalConfigs = signal<any[]>([]);
  readonly branches = signal<Branch[]>([]);
  readonly order = this.session.order;
  /** La organización conserva lo que se queda a medias. */
  private readonly keepDrafts = computed(() => this.settings().rules.keep_drafts);
  private settingsLoaded = false;
  private destroyed = false;
  /** Cantidad 0 = «por pesar» (regla de la organización). */
  readonly zeroQtyAllowed = computed(() => this.settings().rules.allow_zero_quantity);

  // Voz
  readonly speechSupported = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  readonly recording = signal(false);
  private recognition: SpeechRecognitionLike | null = null;
  private speechBase = '';

  private readonly productSearch$ = new Subject<string>();
  private readonly customerSearch$ = new Subject<string>();
  private readonly subs = new Subscription();

  // ---------- Reglas de campos (mismas del alta) ----------
  private readonly fields = computed(() => this.settings().fields);
  readonly showDate = computed(() => showEstimatedDeliveryDate(this.fields(), this.order().for_shipping));
  readonly dateRequired = computed(() => estimatedDateRequired(this.fields(), this.order().for_shipping));
  readonly showBranch = computed(() => !!this.fields().billing_branch_id?.visible && this.branches().length !== 1);
  readonly showScope = computed(() => !!this.fields().sale_scope?.visible);
  readonly showCurrency = computed(() => !!this.fields().currency?.visible);
  readonly showAssembly = computed(
    () => !!this.fields().requires_selection_assembly?.visible && this.order().sale_scope !== 'services',
  );
  readonly showShipping = computed(() => !!this.fields().for_shipping?.visible);
  readonly showRoute = computed(() =>
    showOrderRoute(this.fields(), this.settings().routes_enabled, this.order().for_shipping),
  );
  readonly routeRequired = computed(() =>
    orderRouteRequired(this.fields(), this.settings().routes_enabled, this.order().for_shipping),
  );
  /** También se ven si la IA leyó alguna, aunque el campo esté oculto en la configuración. */
  readonly showNotes = computed(() => !!this.fields().notes?.visible || !!this.order().notes.trim());
  readonly notesRequired = computed(() => !!this.fields().notes?.visible && !!this.fields().notes?.required);

  /** Unidades de los productos del pedido según la lista del cliente. */
  private readonly units = signal<ReadonlyMap<string, AiOrderUnit[]>>(new Map());
  readonly unitsLoading = signal(false);
  private readonly unitsKey = computed(() => {
    const customer = this.customer()?.id;
    const ids = [...new Set(this.lines().flatMap((line) => (line.product ? [line.product.id] : [])))].sort();
    return customer && ids.length ? JSON.stringify([customer, ids]) : '';
  });

  readonly counts = computed(() => {
    const rows = this.lines();
    return {
      found: rows.filter((line) => line.status === 'found').length,
      ambiguous: rows.filter((line) => line.status === 'ambiguous').length,
      missing: rows.filter((line) => line.status === 'not_found').length,
      noQty: rows.filter((line) => !(Number(line.quantity) > 0) && !this.isToWeigh(line)).length,
    };
  });

  /** Renglones que todavía piden algo: elegir, buscar o cantidad. */
  readonly pendingLines = computed(
    () => this.lines().filter((line) => line.status !== 'found' || (!(Number(line.quantity) > 0) && !this.isToWeigh(line))).length,
  );

  /** Qué falta para poder crear la orden (vacío = lista). */
  readonly blockers = computed(() => {
    const out: string[] = [];
    const counts = this.counts();
    const order = this.order();
    if (!this.customer()) out.push('elige el cliente');
    if (!order.fiscal_configuration_id) out.push('elige la razón social');
    if (!order.billing_branch_id) out.push('elige la sucursal');
    if (this.showDate() && this.dateRequired() && !order.expected_delivery_date) out.push('pon la fecha');
    if (this.showRoute() && this.routeRequired() && !order.route_id) out.push('elige la ruta');
    if (this.notesRequired() && !order.notes.trim()) out.push('escribe las notas');
    if (!this.lines().length) out.push('agrega productos');
    if (counts.ambiguous) out.push(`elige ${counts.ambiguous === 1 ? '1 producto' : counts.ambiguous + ' productos'}`);
    if (counts.missing) out.push(`busca ${counts.missing === 1 ? '1 producto' : counts.missing + ' productos'} no encontrados`);
    if (this.unitsLoading()) out.push('espera las unidades de la lista del cliente');
    if (counts.noQty) out.push('pon las cantidades que faltan');
    return out;
  });

  private readonly orderWindow = inject(OrderWindowService);
  /** Se guardó en una ventana aparte. */
  private readonly savedInWindow = this.orderWindow.saved$.pipe(takeUntilDestroyed()).subscribe((result) => {
    if (result.fromAi) this.reset();
  });

  constructor() {
    this.session.attach();
    const resumed = this.session.hasContent();
    if (!resumed && !this.order().expected_delivery_date) this.patchOrder({ expected_delivery_date: todayTijuana() });
    // Copia al equipo lo que se va capturando (solo si la organización conserva borradores).
    effect((onCleanup) => {
      this.messages();
      this.lines();
      this.draft();
      this.customer();
      this.order();
      if (!this.keepDrafts()) return;
      const timer = setTimeout(() => this.session.persist(), 400);
      onCleanup(() => clearTimeout(timer));
    });
    // La unidad sale de la lista del cliente: se consulta al cambiar el cliente o los productos.
    effect((onCleanup) => {
      const key = this.unitsKey();
      if (!key) {
        this.units.set(new Map());
        this.unitsLoading.set(false);
        return;
      }
      const [customerId, ids] = JSON.parse(key) as [string, string[]];
      this.unitsLoading.set(true);
      const request = this.ai.orderUnits(customerId, ids).subscribe({
        next: (rows) => {
          const units = new Map<string, AiOrderUnit[]>();
          for (const row of rows) units.set(row.product_id!, [...(units.get(row.product_id!) ?? []), row]);
          this.units.set(units);
          this.unitsLoading.set(false);
        },
        error: () => {
          this.units.set(new Map());
          this.unitsLoading.set(false);
          this.toast.warning('No se pudo revisar la lista del cliente. Revisa las unidades antes de guardar.');
        },
      });
      onCleanup(() => request.unsubscribe());
    });
    // Pedido que viene del Asistente IA (?prompt=…): queda escrito, el usuario lo envía.
    const prompt = this.route.snapshot.queryParamMap.get('prompt');
    if (prompt) this.draft.set(prompt);
    this.subs.add(
      this.productSearch$
        .pipe(
          debounceTime(250),
          distinctUntilChanged(),
          switchMap((term) => {
            if (term.trim().length < 2) return of([] as AiOrderProduct[]);
            this.searching.set(true);
            return this.ai
              .searchOrderProducts(term.trim(), this.order().billing_branch_id || null)
              .pipe(catchError(() => of([] as AiOrderProduct[])));
          }),
        )
        .subscribe((rows) => {
          this.searching.set(false);
          this.searchResults.set(rows);
          this.searchActive.set(0);
        }),
    );
    this.subs.add(
      this.customerSearch$
        .pipe(
          debounceTime(250),
          distinctUntilChanged(),
          switchMap((term) =>
            term.trim().length < 2
              ? of(null)
              : this.customers.getCustomers({ search: term.trim(), limit: 10 }).pipe(catchError(() => of(null))),
          ),
        )
        .subscribe((response: any) => {
          const rows: any[] = response?.data ?? [];
          this.customerResults.set(rows.map(toCustomerOption));
          this.customerActive.set(0);
        }),
    );
    this.loadOrderSetup(resumed);
    if (resumed) this.scrollChat();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subs.unsubscribe();
    this.stopRecording();
    if (this.keepDrafts()) this.session.persist();
    // Si las reglas no alcanzaron a cargar no se borra nada.
    else if (this.settingsLoaded) this.session.clear();
  }

  @HostListener('document:keydown.escape')
  closePreview(): void {
    if (this.preview()) this.preview.set(null);
  }

  // ---------- Datos de la orden ----------

  /** Carga configuración y razones sociales, y pone los valores iniciales como el alta. */
  private loadOrderSetup(resumed: boolean): void {
    forkJoin([
      this.salesOrders.getCreationSettings().pipe(catchError(() => of(defaultSalesOrderCreationSettings()))),
      this.fiscalService.listFiscalConfigurations({ status: 'active', limit: 100 } as any).pipe(catchError(() => of(null))),
    ]).subscribe(([settings, fiscal]) => {
      this.settings.set(settings);
      this.settingsLoaded = true;
      const configs: any[] = (fiscal as any)?.data ?? [];
      this.fiscalConfigs.set(configs);
      const saved = this.order();
      if (resumed && saved.fiscal_configuration_id && configs.some((row) => row.id === saved.fiscal_configuration_id)) {
        // Se retoma: los datos capturados mandan, solo faltan las sucursales de la lista.
        this.loadBranches(saved.fiscal_configuration_id);
        return;
      }

      const f = settings.fields;
      const scope = f.sale_scope?.default_value;
      const currency = f.currency?.default_value;
      this.patchOrder({
        expected_delivery_date: deliveryDefault(f.expected_delivery_date?.default_value ?? null),
        sale_scope: scope === 'services' || scope === 'combined' ? scope : 'inventory',
        currency: currency === 'USD' ? 'USD' : 'MXN',
        requires_selection_assembly: f.requires_selection_assembly?.default_value === true && scope !== 'services',
        for_shipping: f.for_shipping?.default_value === true,
        notes: typeof f.notes?.default_value === 'string' ? f.notes.default_value : '',
      });

      // Razón social: la del usuario; si no, la predeterminada; si no, la primera.
      const mine = this.auth.getDefaultListFiscalConfigurationId() || this.auth.getFiscalConfigurationId();
      const pick =
        configs.find((row) => row.id === mine) ||
        configs.find((row) => row.is_default === true || row.is_default === 1) ||
        configs[0];
      if (pick?.id) this.onFiscalChange(String(pick.id));
    });
  }

  patchOrder(patch: Partial<AiOrderData>): void {
    this.order.update((current) => ({ ...current, ...patch }));
  }

  onFiscalChange(fiscalId: string): void {
    this.patchOrder({ fiscal_configuration_id: fiscalId, billing_branch_id: '' });
    this.branches.set([]);
    if (!fiscalId) return;
    // Mesa de control y Requiere envío propios de la razón social.
    const row = (this.settings().manual_caja ?? []).find((item) => item.id === fiscalId);
    const f = this.fields();
    const assembly = row?.default_selection_assembly ?? f.requires_selection_assembly?.default_value === true;
    const shipping = row?.default_for_shipping ?? f.for_shipping?.default_value === true;
    this.patchOrder({
      requires_selection_assembly: this.order().sale_scope === 'services' ? false : assembly,
      for_shipping: shipping,
    });
    this.loadBranches(fiscalId);
  }

  private loadBranches(fiscalId: string): void {
    this.branchService
      .getBranches(fiscalId)
      .pipe(catchError(() => of([] as Branch[])))
      .subscribe((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        this.branches.set(list);
        if (list.some((branch) => branch.id === this.order().billing_branch_id)) return;
        const mine = this.auth.getDefaultListBillingBranchId() || this.auth.getBillingBranchId();
        const hidden = !this.fields().billing_branch_id?.visible;
        const pick =
          list.find((branch) => branch.id === mine) ||
          (list.length === 1 || hidden ? list[0] : null);
        if (pick) this.patchOrder({ billing_branch_id: pick.id });
      });
  }

  onScopeChange(scope: SalesOrderSaleScope): void {
    this.patchOrder({ sale_scope: scope, ...(scope === 'services' ? { requires_selection_assembly: false } : {}) });
  }

  onShippingChange(on: boolean): void {
    const clearRoute = !on && this.fields().route_id?.only_when_shipping !== false;
    this.patchOrder({ for_shipping: on, ...(clearRoute ? { route_id: '' } : {}) });
  }

  branchLabel(branch: Branch): string {
    return branch.code?.trim() || branch.display_name?.trim() || branch.name?.trim() || '—';
  }

  // ---------- Chat ----------

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  /** La caja crece con el texto (hasta 160 px). */
  autoGrow(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  send(): void {
    const text = this.draft().trim();
    const files = this.attachments();
    if (this.sending() || (!text && !files.length)) return;
    this.stopRecording();

    const userMessage: ChatMessage = {
      role: 'user',
      text,
      files: files.map(({ name, kind, url }) => ({ name, kind, url })),
    };
    const history = this.messages()
      .filter((message) => !message.error && message.text)
      .map((message) => ({ role: message.role, text: message.text }));
    this.messages.update((list) => [...list, userMessage]);
    this.draft.set('');
    this.attachments.set([]);
    this.sending.set(true);
    if (this.messageInput) this.messageInput.nativeElement.style.height = 'auto';
    this.scrollChat();

    const turn = this.session.turn;
    const sentNotes = this.order().notes;
    void Promise.all(
      files.map(async (item) => ({
        blob: item.kind === 'image' ? await downscaleImage(item.file, 1800, 0.85) : item.file,
        name: item.kind === 'image' ? item.name.replace(/\.[^.]+$/, '') + '.jpg' : item.name,
      })),
    ).then((payload) => {
      this.ai
        .salesOrderTurn({
          message: text,
          files: payload,
          history,
          lines: this.lines().map((line) => ({
            ref: line.ref,
            quantity: line.quantity,
            unit: line.unit,
            note: line.note,
            product_id: line.status === 'found' && line.product ? line.product.id : null,
          })),
          customerId: this.customer()?.id ?? null,
          branchId: this.order().billing_branch_id || null,
          notes: sentNotes,
        })
        .subscribe({
          next: (result) => {
            // Se empezó otra conversación (o se salió sin conservar esta): la respuesta ya no aplica.
            if (turn !== this.session.turn) return;
            this.sending.set(false);
            this.messages.update((list) => [...list, { role: 'assistant', text: result.reply, files: [] }]);
            this.lines.set(result.lines);
            // "Para mañana": la IA pone la fecha que pidió el cliente.
            if (result.delivery_date) this.patchOrder({ expected_delivery_date: result.delivery_date });
            if (result.delivery_time) this.patchOrder({ expected_delivery_time: result.delivery_time });
            // La IA recibe las notas del borrador y las devuelve completas; si se editaron mientras contestaba, se respetan.
            if (result.notes !== undefined && this.order().notes === sentNotes) this.patchOrder({ notes: result.notes ?? '' });
            if (this.destroyed && this.keepDrafts()) this.session.persist();
            if (!this.customer()) {
              this.customer.set(result.customer.selected);
              this.customerOptions.set(result.customer.options ?? []);
              this.customerHint.set(result.customer.hint);
            }
            this.scrollChat();
            this.focusComposer();
          },
          error: (err) => {
            if (turn !== this.session.turn) return;
            this.sending.set(false);
            const message = err?.error?.message;
            this.messages.update((list) => [
              ...list,
              {
                role: 'assistant',
                text: (Array.isArray(message) ? message[0] : message) || 'No pude procesar el mensaje. Intenta otra vez.',
                files: [],
                error: true,
              },
            ]);
            this.scrollChat();
          },
        });
    });
  }

  reset(): void {
    if (this.sending()) return;
    this.view.set('chat');
    // Razón social, sucursal, envío y demás se quedan; el pedido se borra completo.
    const { notes: _notes, expected_delivery_time: _time, route_id: _route, ...setup } = this.order();
    this.session.clear();
    this.patchOrder(setup);
    this.closeSearch();
    this.focusComposer();
  }

  // ---------- Archivos ----------

  openFilePicker(): void {
    this.fileInput?.nativeElement.click();
  }

  onFilesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  /** Ctrl+V de una captura o archivo en el cuadro de texto. */
  onPaste(event: ClipboardEvent): void {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.length) return;
    event.preventDefault();
    this.addFiles(files);
  }

  onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    this.addFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  removeAttachment(index: number): void {
    this.attachments.update((list) => list.filter((_, i) => i !== index));
  }

  /** Abre el archivo: la foto en grande; el PDF en otra pestaña. */
  openFile(file: ChatFile): void {
    if (!file.url) {
      this.toast.info('El archivo ya no está disponible: se recargó la página. Adjúntalo otra vez si lo necesitas.');
      return;
    }
    if (file.kind === 'image') this.preview.set(file.url);
    else if (file.kind === 'pdf') window.open(file.url, '_blank', 'noopener');
  }

  private addFiles(files: File[]): void {
    const accepted = files
      .map((file) => ({ file, kind: fileKind(file) }))
      .filter((item): item is { file: File; kind: ChatFileKind } => item.kind !== null);
    if (accepted.length < files.length) this.toast.warning('Solo se aceptan fotos, PDF y Excel (o CSV).');
    const room = MAX_ATTACHMENTS - this.attachments().length;
    if (accepted.length > room) this.toast.warning(`Máximo ${MAX_ATTACHMENTS} archivos por mensaje.`);
    const added = accepted.slice(0, Math.max(0, room)).map(({ file, kind }) => {
      const url = URL.createObjectURL(file);
      this.session.trackUrl(url);
      return { file, kind, name: file.name || 'archivo', url };
    });
    if (added.length) this.attachments.update((list) => [...list, ...added]);
    this.focusComposer();
  }

  // ---------- Voz ----------

  toggleRecording(): void {
    if (this.recording()) {
      this.stopRecording();
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) {
      this.toast.warning('Este navegador no permite dictar. Usa Chrome o Edge.');
      return;
    }
    const recognition: SpeechRecognitionLike = new Ctor();
    recognition.lang = 'es-MX';
    recognition.continuous = true;
    recognition.interimResults = true;
    this.speechBase = this.draft().trim() ? this.draft().trim() + ' ' : '';
    recognition.onresult = (event: any) => {
      let finalText = '';
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      this.draft.set((this.speechBase + finalText + interim).replace(/\s+/g, ' ').trimStart());
      if (this.messageInput) this.autoGrow(this.messageInput.nativeElement);
    };
    recognition.onerror = (event: any) => {
      if (event?.error === 'not-allowed') this.toast.error('Permite el micrófono en el navegador para dictar.');
      this.recording.set(false);
    };
    recognition.onend = () => this.recording.set(false);
    this.recognition = recognition;
    recognition.start();
    this.recording.set(true);
  }

  private stopRecording(): void {
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      /* ya se detuvo */
    }
    this.recognition = null;
    this.recording.set(false);
  }

  // ---------- Cliente ----------

  pickCustomer(customer: AiOrderCustomer): void {
    this.customer.set(customer);
    this.customerOptions.set([]);
    this.customerPickerOpen.set(false);
    this.customerSearch.set('');
    this.customerResults.set([]);
    if (customer.default_route_id && !this.order().route_id) this.patchOrder({ route_id: customer.default_route_id });
  }

  changeCustomer(): void {
    this.customerPickerOpen.set(true);
    this.customerSearch.set('');
    this.customerResults.set([]);
    setTimeout(() => (document.getElementById('ai-customer-search') as HTMLInputElement | null)?.focus(), 0);
  }

  onCustomerSearch(value: string): void {
    this.customerSearch.set(value);
    this.customerSearch$.next(value);
  }

  /** Flechas para moverse en la lista de clientes; Enter elige; Esc cierra. */
  onCustomerKeydown(event: KeyboardEvent): void {
    const rows = this.customerResults();
    if (event.key === 'Escape') {
      this.customerResults.set([]);
      if (this.customer()) this.customerPickerOpen.set(false);
      return;
    }
    if (!rows.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.customerActive.set((this.customerActive() + step + rows.length) % rows.length);
      scrollActiveIntoView('.sai-results--customer');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = rows[this.customerActive()];
      if (row) this.pickCustomer(row);
    }
  }

  // ---------- Renglones ----------

  chooseProduct(index: number, product: AiOrderProduct): void {
    this.lines.update((rows) =>
      rows.map((line, i) => (i === index ? { ...line, status: 'found', source: 'user', product, options: line.options } : line)),
    );
    if (this.searchIndex() === index) this.closeSearch();
  }

  /** Vuelve a mostrar las opciones (para cambiar un producto ya elegido). */
  reopenLine(index: number): void {
    const line = this.lines()[index];
    if (!line) return;
    if (line.options.length) {
      const options = line.product && !line.options.some((o) => o.id === line.product!.id) ? [line.product, ...line.options] : line.options;
      this.lines.update((rows) => rows.map((row, i) => (i === index ? { ...row, status: 'ambiguous', product: null, options } : row)));
    } else {
      this.openSearch(index);
    }
  }

  /** 0 escrito a propósito; vacío sigue siendo «falta la cantidad». */
  isToWeigh(line: AiOrderLine): boolean {
    return this.zeroQtyAllowed() && line.quantity === 0;
  }

  setQuantity(index: number, value: string | number | null): void {
    const quantity = value === null || value === '' ? NaN : Number(value);
    const min = this.zeroQtyAllowed() ? 0 : Number.MIN_VALUE;
    this.lines.update((rows) =>
      rows.map((line, i) => (i === index ? { ...line, quantity: Number.isFinite(quantity) && quantity >= min ? quantity : null } : line)),
    );
  }

  setNote(index: number, value: string): void {
    const note = String(value ?? '');
    this.lines.update((rows) => rows.map((line, i) => (i === index ? { ...line, note: note || null } : line)));
  }

  /** Unidad de venta según la lista del cliente; `line.unit` guarda la que venía en el documento. */
  lineUnit(line: AiOrderLine): string | null {
    return resolveOrderUnit(line.unit, line.product ? this.units().get(line.product.id) : undefined);
  }

  /** «Pidió pieza» cuando el documento usa otra unidad: la cantidad no se convierte. */
  requestedUnit(line: AiOrderLine): string | null {
    return isOtherUnit(line.unit, this.lineUnit(line)) ? line.unit : null;
  }

  /** Unidad abreviada a la derecha de la cantidad ("kilos" → "kg", "cajas" → "cja"). */
  unitShort(unit: string | null | undefined): string {
    const raw = String(unit ?? '').trim().toLowerCase();
    if (!raw) return '';
    const key = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\.$/, '');
    const map: Record<string, string> = {
      kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogramo: 'kg', kilogramos: 'kg',
      g: 'g', gr: 'g', gramo: 'g', gramos: 'g',
      caja: 'cja', cajas: 'cja', cja: 'cja',
      pieza: 'pza', piezas: 'pza', pza: 'pza', pzas: 'pza', pz: 'pza',
      manojo: 'mjo', manojos: 'mjo',
      litro: 'L', litros: 'L', lt: 'L', l: 'L',
      bolsa: 'bol', bolsas: 'bol', paquete: 'paq', paquetes: 'paq',
      docena: 'doc', docenas: 'doc', costal: 'cos', costales: 'cos',
      arpilla: 'arp', arpillas: 'arp', rollo: 'rol', rollos: 'rol',
    };
    return map[key] ?? (raw.length > 4 ? raw.slice(0, 3) : raw);
  }

  removeLine(index: number): void {
    this.lines.update((rows) => rows.filter((_, i) => i !== index));
    if (this.searchIndex() === index) this.closeSearch();
  }

  openSearch(index: number): void {
    this.searchIndex.set(index);
    const term = this.lines()[index]?.ref ?? '';
    this.searchTerm.set(term);
    this.searchResults.set([]);
    this.productSearch$.next(term);
    setTimeout(() => (document.getElementById('ai-line-search') as HTMLInputElement | null)?.select(), 0);
  }

  onSearchTerm(value: string): void {
    this.searchTerm.set(value);
    this.productSearch$.next(value);
  }

  /** Flechas en los resultados del producto; Enter elige; Esc cierra. */
  onProductSearchKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Escape') {
      this.closeSearch();
      return;
    }
    const rows = this.searchResults();
    if (!rows.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.searchActive.set((this.searchActive() + step + rows.length) % rows.length);
      scrollActiveIntoView('.sai-results--product');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = rows[this.searchActive()];
      if (row) this.chooseProduct(index, row);
    }
  }

  closeSearch(): void {
    this.searchIndex.set(null);
    this.searchTerm.set('');
    this.searchResults.set([]);
  }

  /** Nombre del producto en formato título ("MANZANA VERDE" → "Manzana Verde"). */
  pname(name: string | null | undefined): string {
    return titleCase(name);
  }

  /** "Stock 659 kilo" / "Sin stock". */
  stockLabel(product: AiOrderProduct | null | undefined): string {
    const qty = Number(product?.stock ?? 0);
    if (!(qty > 0)) return 'Sin stock';
    const formatted = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(qty);
    return `Stock ${formatted}${product?.stock_uom ? ' ' + product.stock_uom.toLowerCase() : ''}`;
  }

  sourceLabel(line: AiOrderLine): string {
    switch (line.source) {
      case 'learned':
        return 'Aprendido de pedidos anteriores';
      case 'user':
        return 'Elegido por ti';
      case 'ai':
        return 'Sugerido por la IA';
      case 'catalog':
        return 'Coincide con el catálogo';
      default:
        return '';
    }
  }

  // ---------- Crear ----------

  createOrder(): void {
    const customer = this.customer();
    if (!customer || this.blockers().length) return;
    const lines = this.lines();
    // Se recuerda por cliente qué producto es cada referencia (la próxima vez sale solo).
    this.ai
      .learnOrderAliases(
        customer.id,
        lines.filter((line) => line.product).map((line) => ({ ref: line.ref, product_id: line.product!.id })),
      )
      .subscribe({ error: () => undefined });

    const order = this.order();
    this.dialog
      .open(CreateSalesOrderModalComponent, {
        width: '1200px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'create-purchase-order-modal',
        data: {
          customerId: customer.id,
          customerName: customer.name,
          aiOrder: {
            ...order,
            expected_delivery_date: this.showDate() ? order.expected_delivery_date : '',
            expected_delivery_time: this.showDate() ? order.expected_delivery_time : '',
            route_id: this.showRoute() ? order.route_id : '',
          },
          aiLines: lines.map((line) => ({
            product_id: line.product!.id,
            sku: line.product!.sku,
            name: line.product!.name,
            quantity: Number(line.quantity),
            unit: this.lineUnit(line),
            note: (line.note || '').trim() || null,
          })),
        },
      })
      .afterClosed()
      .subscribe((created) => {
        if (!created) return;
        this.toast.success('Orden creada desde el chat de IA.');
        this.reset();
        void this.router.navigate(['/sales-orders']);
      });
  }

  showView(view: 'chat' | 'draft'): void {
    this.view.set(view);
    if (view === 'chat') this.scrollChat();
  }

  private scrollChat(): void {
    setTimeout(() => {
      const el = this.chatLog?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 30);
  }

  private focusComposer(): void {
    setTimeout(() => this.messageInput?.nativeElement.focus(), 0);
  }
}

function fileKind(file: File): ChatFileKind | null {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (SHEET_RE.test(file.name) || /spreadsheet|excel|csv/i.test(file.type)) return 'sheet';
  return null;
}

/** Cliente de la búsqueda: su nombre primero; la empresa como detalle. */
function toCustomerOption(row: any): AiOrderCustomer {
  const fullName = [row?.name, row?.lastname].map((part) => String(part ?? '').trim()).filter(Boolean).join(' ');
  const company = String(row?.company_name ?? '').trim() || String(row?.fiscal_razon_social ?? '').trim();
  const name = fullName || company || 'Cliente';
  return {
    id: String(row.id),
    name,
    detail: company && company.toLowerCase() !== name.toLowerCase() ? company : null,
    default_route_id: row?.default_route_id ?? null,
  };
}

/** "MANZANA VERDE #1" → "Manzana Verde #1"; conectores en minúscula. */
function titleCase(value: string | null | undefined): string {
  const small = new Set(['de', 'del', 'la', 'el', 'y', 'en', 'con', 'sin', 'para', 'por', 'a', 'al', 'los', 'las']);
  return String(value ?? '')
    .toLowerCase()
    .split(/(\s+)/)
    .map((word, index) => {
      if (!word.trim() || (index > 0 && small.has(word))) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join('');
}

function todayTijuana(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Igual que el alta: fecha fija de la configuración o, si no, hoy. */
function deliveryDefault(value: string | boolean | null): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return todayTijuana();
}

function scrollActiveIntoView(listSelector: string): void {
  setTimeout(() => document.querySelector(`${listSelector} .is-active`)?.scrollIntoView({ block: 'nearest' }), 0);
}
