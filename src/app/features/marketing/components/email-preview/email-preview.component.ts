import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { CampaignContent, RenderedEmail } from '../../models/bulk-email.model';

const EDIT_STYLES = `
  [data-block]{cursor:pointer}
  [data-block]:hover{outline:2px solid #93c5fd;outline-offset:-2px}
  [data-block].is-picked{outline:2px solid #2563eb;outline-offset:-2px}`;

/**
 * Cómo se ve el correo al recibirlo. Ninguno de los dos marcos ejecuta código (sandbox sin `allow-scripts`).
 * El de bloques comparte origen para medir su alto y saber qué bloque se tocó; su HTML lo arma la API ya codificado.
 * El HTML pegado por la persona va en un marco cerrado del todo.
 */
@Component({
  selector: 'app-email-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'html') {
      @if (ownHtml(); as html) {
        <iframe class="own" title="Vista previa del correo" sandbox="" [srcdoc]="html"></iframe>
      }
    } @else {
      <iframe
        #frame
        title="Vista previa del correo"
        sandbox="allow-same-origin"
        srcdoc="<!DOCTYPE html><html><head></head><body></body></html>"
        [style.height.px]="height()"
        (load)="document.set(frame.contentDocument)"></iframe>
    }
  `,
  styleUrl: './email-preview.component.scss',
  host: { '[class.is-phone]': 'phone()' },
})
export class EmailPreviewComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly email = input.required<RenderedEmail | null>();
  readonly mode = input<CampaignContent['mode']>('design');
  readonly phone = input(false);
  /** En el editor, los bloques se pueden tocar. */
  readonly selectable = input(false);
  readonly selected = input<number | null>(null);
  /** Se tocó un bloque. */
  readonly pick = output<number>();

  /** Cambia cada vez que el marco se vuelve a crear (al ir y venir del HTML propio). */
  readonly document = signal<Document | null>(null);
  readonly height = signal(480);
  readonly ownHtml = computed(() => {
    const html = this.email()?.html;
    return html ? this.sanitizer.bypassSecurityTrustHtml(html) : null;
  });
  private pending: number | null = null;
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  constructor() {
    const observer = new ResizeObserver(() => this.measure());
    inject(DestroyRef).onDestroy(() => observer.disconnect());
    effect(() => {
      const document = this.document();
      if (!document) return;
      document.addEventListener('click', (event) => {
        event.preventDefault();
        const block = (event.target as Element).closest?.('[data-block]');
        if (block) this.pick.emit(Number(block.getAttribute('data-block')));
      });
    });
    // Se cambia el contenido sin recargar el marco: así no parpadea.
    effect((onCleanup) => {
      const html = this.email()?.html;
      const document = this.document();
      if (!html || !document) return;
      const next = new DOMParser().parseFromString(html, 'text/html');
      const style = next.createElement('style');
      style.textContent = 'html,body{overflow:hidden}' + (this.selectable() ? EDIT_STYLES : '');
      next.head.append(style);
      document.head.innerHTML = next.head.innerHTML;
      document.body.setAttribute('style', next.body.getAttribute('style') ?? '');
      document.body.innerHTML = next.body.innerHTML;
      for (const image of Array.from(document.images)) image.addEventListener('load', () => this.measure());
      this.measure();
      observer.observe(this.frame()!.nativeElement);
      onCleanup(() => observer.disconnect());
    });
    effect(() => {
      this.email();
      const selected = this.selected();
      const document = this.document();
      if (!document) return;
      for (const block of Array.from(document.querySelectorAll('[data-block]'))) {
        block.classList.toggle('is-picked', Number(block.getAttribute('data-block')) === selected);
      }
      if (this.pending !== null) this.reveal(this.pending);
    });
  }

  /** Pone a la vista el bloque elegido en el panel. Si acaba de agregarse, espera a que se dibuje. */
  reveal(index: number): void {
    const block = this.document()?.querySelector(`[data-block="${index}"]`);
    this.pending = block ? null : index;
    if (block) setTimeout(() => block.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  private measure(): void {
    const body = this.frame()?.nativeElement.contentDocument?.body;
    if (body) this.height.set(Math.max(240, body.scrollHeight));
  }
}
