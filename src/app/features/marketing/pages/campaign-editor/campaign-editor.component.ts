import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { ArrowLeft, LucideAngularModule, Monitor, PenLine, Smartphone, Sparkles, Trash2, Undo2 } from 'lucide-angular';
import { Observable, Subscription, firstValueFrom, timer } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { AudienceStepComponent } from '../../components/audience-step/audience-step.component';
import { DesignChatComponent, DesignDraft } from '../../components/design-chat/design-chat.component';
import { DesignChange, DesignEditorComponent } from '../../components/design-editor/design-editor.component';
import { EmailPreviewComponent } from '../../components/email-preview/email-preview.component';
import { LaunchDialogComponent, LaunchDialogData } from '../../components/launch-dialog/launch-dialog.component';
import { TestEmailDialogComponent } from '../../components/test-email-dialog/test-email-dialog.component';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';
import type {
  AudienceOptions,
  AudienceSummary,
  CampaignAudience,
  CampaignContent,
  CampaignDesign,
  CampaignDetail,
  CampaignInput,
  DesignAnswer,
  EmailSettings,
  RenderedEmail,
  UploadedImage,
} from '../../models/bulk-email.model';
import { BulkEmailService } from '../../services/bulk-email.service';
import { BLOCK_LABELS, DEFAULT_THEME, blockSummary, designFromSimple, designImages, starterDesign } from '../../utils/design.util';

const EMPTY: CampaignInput = {
  name: '',
  subject: '',
  preheader: '',
  content: { mode: 'design', design: null, html: '' },
  audience: { customers: 'none', customer_groups: [], leads: 'none', lead_groups: [], extra: [] },
};
const SAVE_DELAY = 1200;
const MAX_UNDO = 30;
type Snapshot = Pick<CampaignInput, 'name' | 'subject' | 'preheader'> & { design: CampaignDesign | null };

/** Diseñar el correo (con la IA o a mano) y elegir a quién va. Se guarda sola. */
@Component({
  selector: 'app-campaign-editor',
  imports: [AudienceStepComponent, DesignChatComponent, DesignEditorComponent, EmailPreviewComponent, LucideAngularModule, RouterLink],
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

  readonly icons = { ArrowLeft, Monitor, PenLine, Smartphone, Sparkles, Trash2, Undo2 };
  readonly canEdit = this.auth.hasPermission(MARKETING_PERMISSIONS.create);
  readonly canSend = this.auth.hasPermission(MARKETING_PERMISSIONS.send);

  readonly form = signal<CampaignInput>(EMPTY);
  readonly id = signal<string | null>(null);
  readonly saveState = signal<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');
  readonly options = signal<AudienceOptions | null>(null);
  readonly settings = signal<EmailSettings | null>(null);
  readonly summary = signal<AudienceSummary | null>(null);
  readonly counting = signal(false);
  readonly preview = signal<RenderedEmail | null>(null);
  readonly busy = signal(false);

  readonly step = signal<'design' | 'audience'>('design');
  /** Panel de la izquierda; en celular `email` muestra el correo. */
  readonly panel = signal<'ai' | 'manual' | 'email'>('ai');
  readonly phone = signal(false);
  /** Bloque tocado en el correo o abierto en el panel. */
  readonly selected = signal<number | null>(null);
  readonly working = signal(false);
  readonly imageUrls = signal<Record<string, string>>({});
  readonly past = signal<Snapshot[]>([]);
  /** Lo que se escribió en la lista de campañas. */
  readonly prompt = signal(String(this.location.getState() ? ((this.location.getState() as { prompt?: string }).prompt ?? '') : ''));

  readonly sender = computed(() => {
    const sender = this.settings()?.sender;
    return sender ? [sender.name, sender.email].filter(Boolean).join(' · ') : '';
  });
  readonly design = computed(() => this.form().content.design ?? null);
  readonly isHtml = computed(() => this.form().content.mode === 'html');
  readonly hasContent = computed(() => (this.isHtml() ? !!this.form().content.html?.trim() : !!this.design()?.blocks.length));
  readonly accent = computed(() => this.settings()?.color ?? DEFAULT_THEME.accent);
  readonly initial = computed(() => (this.settings()?.sender?.name || this.settings()?.company_name || 'E').trim().charAt(0).toUpperCase());
  readonly aiReady = computed(() => this.settings()?.ai ?? null);
  readonly chatDraft = computed<DesignDraft>(() => {
    const { name, subject, preheader } = this.form();
    const design = this.isHtml() ? null : this.design();
    return { name, subject, preheader, design, images: [...new Set([...designImages(design), ...Object.keys(this.imageUrls())])] };
  });
  readonly target = computed(() => {
    const index = this.selected();
    const block = index === null ? undefined : this.design()?.blocks[index];
    if (!block) return null;
    const summary = blockSummary(block).slice(0, 40);
    return { index: index!, label: BLOCK_LABELS[block.type].toLowerCase() + (summary ? ` «${summary}»` : '') };
  });
  readonly saveLabel = computed(
    () => ({ idle: '', pending: 'Guardando…', saving: 'Guardando…', saved: 'Guardado', error: 'Sin guardar' })[this.saveState()],
  );
  /** Lo primero que falta para poder enviar. */
  readonly missing = computed(() => {
    const { subject, content } = this.form();
    if (!this.hasContent()) return 'Falta el correo';
    if (!subject.trim()) return 'Falta el asunto';
    return content.mode === 'design' ? (this.preview()?.gap ?? '') : '';
  });
  readonly missingAudience = computed(() => (this.summary()?.total ? '' : 'Elige a quién va'));

  private saveTimer?: Subscription;
  private saving?: Promise<boolean>;
  private countRequest?: Subscription;
  private previewRequest?: Subscription;
  private destroyed = false;

  constructor() {
    this.api.audience().subscribe({ next: (options) => this.options.set(options), error: (error) => this.showError(error, 'No se pudieron cargar los grupos') });
    this.api.settings().subscribe({
      next: (settings) => {
        this.settings.set(settings);
        if (!settings.ai && this.panel() === 'ai' && this.hasContent()) this.panel.set('manual');
      },
      error: () => undefined,
    });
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

  setAudience(change: Partial<CampaignAudience>): void {
    this.form.update((form) => ({ ...form, audience: { ...form.audience, ...change } }));
    this.queueSave();
  }

  /** Lo que regresó la IA entra directo al correo; «Deshacer» lo quita. */
  applyAnswer(answer: DesignAnswer): void {
    if (!answer.design) return;
    this.remember();
    this.selected.set(null);
    this.form.update((form) => ({
      ...form,
      name: answer.name,
      subject: answer.subject,
      preheader: answer.preheader,
      content: { ...form.content, mode: 'design', design: answer.design },
    }));
    this.queueSave();
  }

  applyChange(change: DesignChange): void {
    if (change.structural) this.remember();
    this.setContent({ design: change.design });
  }

  startByHand(): void {
    this.remember();
    this.setContent({ mode: 'design', design: starterDesign(this.accent()) });
    this.panel.set('manual');
  }

  useHtml(): void {
    this.setContent({ mode: 'html' });
    this.selected.set(null);
  }

  undo(): void {
    const last = this.past().at(-1);
    if (!last) return;
    const { design, ...texts } = last;
    this.past.update((list) => list.slice(0, -1));
    this.selected.set(null);
    this.form.update((form) => ({ ...form, ...texts, content: { ...form.content, design } }));
    this.queueSave();
  }

  addImage(image: UploadedImage): void {
    this.imageUrls.update((urls) => ({ ...urls, [image.id]: image.url }));
  }

  /** Tocar el correo elige esa parte: para pedirle un cambio a la IA o para editarla. */
  pick(index: number): void {
    this.selected.set(index);
    if (this.panel() === 'email') this.panel.set(this.aiReady() ? 'ai' : 'manual');
  }

  private remember(): void {
    const { name, subject, preheader, content } = this.form();
    this.past.update((list) => [...list, { name, subject, preheader, design: content.design ?? null }].slice(-MAX_UNDO));
  }

  // ── Acciones ───────────────────────────────────────────────────────────

  async sendTest(): Promise<void> {
    if (this.missing()) return this.warn(this.missing(), 'design');
    if (!(await this.saveNow())) return;
    this.dialog.open(TestEmailDialogComponent, { width: '440px', maxWidth: '95vw', data: { id: this.id() } });
  }

  async launch(): Promise<void> {
    if (this.busy()) return;
    if (this.missing()) return this.warn(this.missing(), 'design');
    this.busy.set(true);
    try {
      if (!(await this.saveNow())) return;
      // Se cuenta y se leen los datos de la empresa otra vez: es la lista que se va a confirmar.
      const [summary, settings] = await Promise.all([firstValueFrom(this.api.countAudience(this.form().audience)), firstValueFrom(this.api.settings())]);
      this.summary.set(summary);
      this.settings.set(settings);
      if (!summary.total) return this.warn(this.missingAudience(), 'audience');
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
    const { image_url, image_urls, ...saved } = campaign.content;
    const content: CampaignContent =
      saved.mode === 'simple' ? { mode: 'design', design: designFromSimple(saved, this.accent()), html: '' } : saved;
    this.id.set(campaign.id);
    this.imageUrls.set({ ...image_urls, ...(saved.image_id && image_url ? { [saved.image_id]: image_url } : {}) });
    if (content.design && this.aiReady() === false) this.panel.set('manual');
    this.form.set({
      name: campaign.name,
      subject: campaign.subject,
      preheader: campaign.preheader,
      content: { ...EMPTY.content, ...content },
      audience: { ...EMPTY.audience, ...campaign.audience },
    });
    this.saveState.set('idle');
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

  /** Dice qué falta y lleva a donde se arregla. */
  private warn(message: string, step: 'design' | 'audience'): void {
    this.step.set(step);
    this.toast.warning(message);
  }

  private showError(error: unknown, fallback: string): void {
    this.toast.error(resolveHttpErrorMessage(error, fallback));
  }
}
