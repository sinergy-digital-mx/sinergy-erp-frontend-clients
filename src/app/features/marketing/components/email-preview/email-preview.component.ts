import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { LucideAngularModule, Monitor, Smartphone } from 'lucide-angular';
import type { RenderedEmail } from '../../models/bulk-email.model';

/** Cómo se ve el correo al recibirlo. El marco no ejecuta código ni abre ligas (sandbox vacío). */
@Component({
  selector: 'app-email-preview',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="top">
      <div class="who">
        <strong>{{ email()?.subject || 'Sin asunto' }}</strong>
        <span>{{ sender() || 'Sin remitente' }}</span>
      </div>
      <div class="size" role="group" aria-label="Tamaño de la vista previa">
        <button type="button" aria-label="Computadora" [class.is-on]="!phone()" [attr.aria-pressed]="!phone()" (click)="phone.set(false)"><lucide-icon [img]="icons.Monitor" [size]="16" /></button>
        <button type="button" aria-label="Celular" [class.is-on]="phone()" [attr.aria-pressed]="phone()" (click)="phone.set(true)"><lucide-icon [img]="icons.Smartphone" [size]="16" /></button>
      </div>
    </div>
    <div class="stage" [class.is-phone]="phone()">
      @if (html(); as html) {
        <iframe title="Vista previa del correo" sandbox="" [srcdoc]="html"></iframe>
      }
    </div>
  `,
  styleUrl: './email-preview.component.scss',
})
export class EmailPreviewComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly email = input.required<RenderedEmail | null>();
  readonly sender = input('');
  readonly icons = { Monitor, Smartphone };
  readonly phone = signal(false);
  readonly html = computed(() => {
    const html = this.email()?.html;
    return html ? this.sanitizer.bypassSecurityTrustHtml(html) : null;
  });
}
