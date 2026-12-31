import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { Bold, ImagePlus, LucideAngularModule, Trash2, TriangleAlert, X } from 'lucide-angular';
import { Observable, Subscription, firstValueFrom, timer } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { EmailPreviewComponent } from '../../components/email-preview/email-preview.component';
import { LaunchDialogComponent, LaunchDialogData } from '../../components/launch-dialog/launch-dialog.component';
import { TestEmailDialogComponent } from '../../components/test-email-dialog/test-email-dialog.component';
import { IMAGE_TYPES, MAX_EXTRA, MAX_IMAGE_BYTES } from '../../config/bulk-email.config';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';
import type {
  AudienceOptions,
  AudienceScope,
  AudienceSummary,
  CampaignAudience,
  CampaignContent,
  CampaignDetail,
  CampaignInput,
  EmailSettings,
  RenderedEmail,
} from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { count, formatExtra, leftOut, parseExtra, people } from '../../utils/bulk-email-format.util';

const EMPTY: CampaignInput = {
  name: '',
  subject: '',
  preheader: '',
  content: { mode: 'simple', title: '', body: '', image_id: null, button_text: '', button_url: '', html: '' },
  audience: { customers: 'none', customer_groups: [], leads: 'none', lead_groups: [], extra: [] },
};
const SAVE_DELAY = 1200;
type SourceKey = 'customers' | 'leads';

/** Escribir la campaña y elegir a quién va. Se guarda sola. */
@Component({
  selector: 'app-campaign-editor',
  imports: [EmailPreviewComponent, LucideAngularModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign-editor.component.html',
  styleUrl: './campaign-editor.component.scss',
})
export class CampaignEditorComponent {
  private readonly api = inject(BulkEmailService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Vacío en «Nueva campaña». */
  readonly campaign = input<CampaignDetail | null>(null);
  readonly launched = output<CampaignDetail>();

  readonly icons = { Bold, ImagePlus, Trash2, TriangleAlert, X };
  /** Datos de cada persona que se pueden meter en el texto. */
  readonly tokens = [
    { value: '{{nombre}}', label: 'Nombre' },
    { value: '{{nombre_completo}}', label: 'Nombre completo' },
    { value: '{{empresa}}', label: 'Empresa' },
  ];
  readonly imageTypes = IMAGE_TYPES;
  readonly maxExtra = MAX_EXTRA;
  readonly count = count;
  readonly people = people;
  readonly canEdit = this.auth.hasPermission(MARKETING_PERMISSIONS.create);
  readonly canSend = this.auth.hasPermission(MARKETING_PERMISSIONS.send);

  readonly form = signal<CampaignInput>(EMPTY);
  readonly id = signal<string | null>(null);
  readonly saveState = signal<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');
  readonly imageUrl = signal<string | null>(null);
  readonly extraText = signal('');
  readonly options = signal<AudienceOptions | null>(null);
  readonly settings = signal<EmailSettings | null>(null);
  readonly summary = signal<AudienceSummary | null>(null);
  readonly counting = signal(false);
  readonly preview = signal<RenderedEmail | null>(null);
  readonly busy = signal(false);

  readonly sources: Array<{ key: SourceKey; groups: 'customer_groups' | 'lead_groups'; label: string }> = [
    { key: 'customers', groups: 'customer_groups', label: 'Clientes' },
    { key: 'leads', groups: 'lead_groups', label: 'Prospectos' },
  ];
  readonly sender = computed(() => {
    const sender = this.settings()?.sender;
    return sender ? [sender.name, sender.email].filter(Boolean).join(' · ') : '';
  });
  readonly extra = computed(() => parseExtra(this.extraText()));
  readonly out = computed(() => {
    const summary = this.summary();
    return summary ? leftOut(summary) : '';
  });
  readonly importedLeads = computed(() => this.summary()?.lead_origins.filter((item) => /import/i.test(item.origin)) ?? []);
  readonly saveLabel = computed(
    () => ({ idle: '', pending: 'Guardando…', saving: 'Guardando…', saved: 'Guardado', error: 'Sin guardar' })[this.saveState()],
  );
  /** Lo primero que falta para poder enviar. */
  readonly missing = computed(() => {
    const { subject, content } = this.form();
    if (!subject.trim()) return 'Falta el asunto';
    if (content.mode === 'html' ? !content.html?.trim() : !content.body?.trim()) return 'Falta el mensaje';
    if (content.mode === 'simple' && !!content.button_text?.trim() !== !!content.button_url?.trim()) return 'El botón necesita texto y liga';
    return '';
  });
  readonly missingAudience = computed(() => (this.summary()?.total ? '' : 'Elige a quién va'));

  private saveTimer?: Subscription;
  private saving?: Promise<boolean>;
  private countRequest?: Subscription;
  private previewRequest?: Subscription;
  private destroyed = false;

  constructor() {
    this.api.audience().subscribe({ next: (options) => this.options.set(options), error: (error) => this.showError(error, 'No se pudieron cargar los grupos') });
    this.api.settings().subscribe({ next: (settings) => this.settings.set(settings), error: () => undefined });
    effect(() => {
      const campaign = this.campaign();
      if (campaign) untracked(() => this.fill(campaign));
    });
    effect(() => {
      const { subject, preheader, content } = this.form();
      untracked(() => this.renderPreview({ subject, preheader, content }));
    });
    effect(() => {
      const { audience } = this.form();
      untracked(() => this.countPeople(audience));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.countRequest?.unsubscribe();
      this.previewRequest?.unsubscribe();
      // Al salir se guarda lo último que se escribió.
      if (this.saveState() === 'pending') void this.saveNow();
    });
  }

  // ── Cambios ────────────────────────────────────────────────────────────

  set<K extends 'name' | 'subject' | 'preheader'>(field: K, value: string): void {
    this.form.update((form) => ({ ...form, [field]: value }));
    this.queueSave();
  }

  setContent(change: Partial<CampaignContent>): void {
    this.form.update((form) => ({ ...form, content: { ...form.content, ...change } }));
    this.queueSave();
  }

  setScope(key: SourceKey, scope: string): void {
    this.setAudience({ [key]: scope as AudienceScope });
  }

  toggleGroup(key: 'customer_groups' | 'lead_groups', id: string): void {
    const current = this.form().audience[key];
    this.setAudience({ [key]: current.includes(id) ? current.filter((item) => item !== id) : [...current, id] });
  }

  setExtra(text: string): void {
    this.extraText.set(text);
    const { list } = parseExtra(text);
    if (list.length <= MAX_EXTRA) this.setAudience({ extra: list });
  }

  /** Mete texto donde está el cursor. Con `wrap` rodea lo seleccionado. */
  insert(area: HTMLTextAreaElement, text: string, wrap = false): void {
    const [start, end] = [area.selectionStart, area.selectionEnd];
    const selected = area.value.slice(start, end);
    const piece = wrap ? `${text}${selected || 'texto'}${text}` : text;
    const value = area.value.slice(0, start) + piece + area.value.slice(end);
    this.setContent({ body: value });
    area.value = value;
    area.focus();
    area.setSelectionRange(start + piece.length, start + piece.length);
  }

  uploadImage(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      this.toast.warning('La imagen debe pesar menos de 2 MB');
      return;
    }
    this.run(this.api.uploadImage(file), 'No se pudo subir la imagen', (image) => {
      this.imageUrl.set(image.url);
      this.setContent({ image_id: image.id });
    });
  }

  removeImage(): void {
    this.imageUrl.set(null);
    this.setContent({ image_id: null });
  }

  // ── Acciones ───────────────────────────────────────────────────────────

  async sendTest(): Promise<void> {
    if (this.missing()) return this.warn(this.missing());
    if (!(await this.saveNow())) return;
    this.dialog.open(TestEmailDialogComponent, { width: '440px', maxWidth: '95vw', data: { id: this.id() } });
  }

  async launch(): Promise<void> {
    if (this.busy()) return;
    if (this.missing()) return this.warn(this.missing());
    this.busy.set(true);
    try {
      if (!(await this.saveNow())) return;
      // Se cuenta y se leen los datos de la empresa otra vez: es la lista que se va a confirmar.
      const [summary, settings] = await Promise.all([firstValueFrom(this.api.countAudience(this.form().audience)), firstValueFrom(this.api.settings())]);
      this.summary.set(summary);
      this.settings.set(settings);
      if (!summary.total) return this.warn(this.missingAudience());
      const data: LaunchDialogData = { id: this.id()!, subject: this.preview()?.subject || this.form().subject, summary, settings };
      this.dialog
        .open<LaunchDialogComponent, LaunchDialogData, CampaignDetail>(LaunchDialogComponent, { width: '500px', maxWidth: '95vw', autoFocus: false, data })
        .afterClosed()
        .subscribe((campaign) => {
          if (!campaign) return;
          if (this.campaign()) this.launched.emit(campaign);
          else void this.router.navigate(['/marketing', campaign.id], { replaceUrl: true });
        });
    } catch (error) {
      this.showError(error, 'No se pudo preparar el envío');
    } finally {
      this.busy.set(false);
    }
  }

  remove(): void {
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: { type: 'danger', title: 'Eliminar borrador', message: 'Se borra para siempre.', text_accept: 'Eliminar', text_cancel: 'Volver' },
      })
      .afterClosed()
      .subscribe(async (accepted) => {
        if (!accepted) return;
        this.saveTimer?.unsubscribe();
        await this.saving;
        this.saveState.set('idle');
        const id = this.id();
        if (!id) return void this.router.navigate(['/marketing']);
        this.run(this.api.remove(id), 'No se pudo eliminar', () => void this.router.navigate(['/marketing']));
      });
  }

  // ── Guardado automático ────────────────────────────────────────────────

  private queueSave(): void {
    if (!this.canEdit) return;
    this.saveState.set('pending');
    this.saveTimer?.unsubscribe();
    this.saveTimer = timer(SAVE_DELAY).subscribe(() => void this.saveNow());
  }

  /** true si lo que se ve ya está guardado. Un guardado a la vez: el primero crea el borrador. */
  private async saveNow(): Promise<boolean> {
    this.saveTimer?.unsubscribe();
    if (this.saving) {
      await this.saving;
      return this.saveState() === 'saved' || this.saveNow();
    }
    if (this.id() && this.saveState() !== 'pending' && this.saveState() !== 'error') return true;
    this.saving = this.persist();
    const saved = await this.saving;
    this.saving = undefined;
    // Se siguió escribiendo mientras guardaba.
    return saved && this.saveState() === 'pending' ? this.saveNow() : saved;
  }

  private async persist(): Promise<boolean> {
    const form = this.form();
    this.saveState.set('saving');
    try {
      const saved = await firstValueFrom(this.api.save({ ...form, name: form.name.trim() || form.subject.trim() || 'Campaña sin nombre' }, this.id()));
      if (!this.id()) {
        this.id.set(saved.id);
        // Recargar abre el borrador, sin volver a montar la pantalla.
        if (!this.destroyed) this.location.replaceState(`/marketing/${saved.id}`);
      }
      if (this.saveState() === 'saving') this.saveState.set('saved');
      return true;
    } catch (error) {
      this.saveState.set('error');
      this.showError(error, 'No se pudo guardar el borrador');
      return false;
    }
  }

  // ── Datos ──────────────────────────────────────────────────────────────

  private fill(campaign: CampaignDetail): void {
    if (this.id() === campaign.id) return;
    const { image_url, ...content } = campaign.content;
    this.id.set(campaign.id);
    this.imageUrl.set(image_url ?? null);
    this.extraText.set(formatExtra(campaign.audience.extra));
    this.form.set({
      name: campaign.name,
      subject: campaign.subject,
      preheader: campaign.preheader,
      content: { ...EMPTY.content, ...content },
      audience: { ...EMPTY.audience, ...campaign.audience },
    });
    this.saveState.set('idle');
  }

  private setAudience(change: Partial<CampaignAudience>): void {
    this.form.update((form) => ({ ...form, audience: { ...form.audience, ...change } }));
    this.queueSave();
  }

  private lastPreview = '';
  private renderPreview(input: Pick<CampaignInput, 'subject' | 'preheader' | 'content'>): void {
    const key = JSON.stringify(input);
    if (key === this.lastPreview) return;
    this.lastPreview = key;
    this.previewRequest?.unsubscribe();
    this.previewRequest = timer(this.preview() ? 400 : 0).subscribe(() => {
      this.previewRequest = this.api.preview(input).subscribe({ next: (email) => this.preview.set(email), error: () => (this.lastPreview = '') });
    });
  }

  private lastAudience: CampaignAudience | null = null;
  private countPeople(audience: CampaignAudience): void {
    if (audience === this.lastAudience) return;
    this.lastAudience = audience;
    this.countRequest?.unsubscribe();
    this.counting.set(true);
    this.countRequest = timer(300).subscribe(() => {
      this.countRequest = this.api.countAudience(audience).subscribe({
        next: (summary) => {
          this.summary.set(summary);
          this.counting.set(false);
        },
        error: (error) => {
          this.counting.set(false);
          this.showError(error, 'No se pudo contar la lista');
        },
      });
    });
  }

  private run<T>(request: Observable<T>, fallback: string, done: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
      },
      error: (error) => {
        this.busy.set(false);
        this.showError(error, fallback);
      },
    });
  }

  private warn(message: string): void {
    this.toast.warning(message);
  }

  private showError(error: unknown, fallback: string): void {
    this.toast.error(resolveHttpErrorMessage(error, fallback));
  }
}
