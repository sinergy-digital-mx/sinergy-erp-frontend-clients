import { Component, ElementRef, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import {
  ASSISTANT_TOPICS,
  AssistantTopic,
  CHART_GROUPS,
  CHART_MEASURES,
  GroupId,
  MeasureId,
  PERIODS,
  PeriodId,
  TopicAsk,
  askPrompt,
  chartPrompt,
  formReady,
} from '../../utils/assistant-topics.util';

export interface AssistantStartRequest {
  text: string;
  file: File | null;
}

/** Inicio del Asistente IA: cuadritos por tema. Al tocar uno se abren sus preguntas o su formulario. */
@Component({
  selector: 'app-assistant-start',
  standalone: true,
  templateUrl: './assistant-start.component.html',
  styleUrls: ['./assistant-start.component.scss'],
})
export class AssistantStartComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly busy = input(false);
  readonly ask = output<AssistantStartRequest>();

  readonly topics = ASSISTANT_TOPICS.filter((topic) => this.auth.hasPermission(topic.permission));
  readonly periods = PERIODS;
  readonly measures = CHART_MEASURES;
  readonly groups = CHART_GROUPS;

  readonly active = signal<AssistantTopic | null>(null);
  readonly period = signal<PeriodId>('month');
  readonly measure = signal<MeasureId>('orders');
  readonly group = signal<GroupId>('day');
  readonly values = signal<Record<string, string>>({});
  readonly file = signal<{ file: File; preview: string | null } | null>(null);
  readonly fileError = signal<string | null>(null);

  readonly ready = computed(() => {
    const form = this.active()?.form;
    return !!form && !this.busy() && formReady(form, this.values(), !!this.file());
  });

  ngOnDestroy(): void {
    this.clearFile();
  }

  open(topic: AssistantTopic): void {
    this.active.set(topic);
    this.values.set({});
    this.clearFile();
    this.focus('.st-panel button, .st-panel input');
  }

  back(): void {
    const id = this.active()?.id;
    this.active.set(null);
    this.clearFile();
    this.focus(`[data-topic="${id}"]`);
  }

  setValue(key: string, value: string): void {
    this.values.update((current) => ({ ...current, [key]: value }));
  }

  pick(event: Event): void {
    const target = event.target as HTMLInputElement;
    const picked = target.files?.[0];
    target.value = '';
    if (picked) this.setFile(picked);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) this.setFile(dropped);
  }

  sendAsk(ask: TopicAsk): void {
    if (!this.busy()) this.ask.emit({ text: askPrompt(ask, this.period()), file: null });
  }

  sendChart(): void {
    if (!this.busy()) this.ask.emit({ text: chartPrompt(this.measure(), this.group(), this.period()), file: null });
  }

  sendForm(event: Event): void {
    event.preventDefault();
    const form = this.active()?.form;
    if (!form || !this.ready()) return;
    const values = Object.fromEntries(Object.entries(this.values()).map(([key, value]) => [key, value.trim()]));
    this.ask.emit({ text: form.prompt(values), file: this.file()?.file ?? null });
  }

  clearFile(): void {
    const preview = this.file()?.preview;
    if (preview) URL.revokeObjectURL(preview);
    this.file.set(null);
    this.fileError.set(null);
  }

  private setFile(file: File): void {
    const accept = this.active()?.form?.file?.accept.split(',') ?? [];
    if (!accept.includes(file.type)) {
      this.fileError.set(accept.includes('application/pdf') ? 'Usa una foto JPG, PNG o WEBP, o un PDF.' : 'Usa una foto JPG, PNG o WEBP.');
      return;
    }
    this.clearFile();
    this.file.set({ file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null });
  }

  private focus(selector: string): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
  }
}
