import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { Info, LucideAngularModule } from 'lucide-angular';

/**
 * «i» que explica un término. Se abre al pasar el mouse o con un toque; se cierra al salir, tocar fuera,
 * desplazarse o con Escape. No va dentro de un <button>: se pone al lado.
 *
 * <app-info-tip term="Activo" text="Lo que tiene la empresa." />
 */
@Component({
  selector: 'app-info-tip',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      [attr.aria-label]="'Qué es ' + term()"
      [attr.aria-expanded]="open()"
      (pointerenter)="hovered.set($event.pointerType === 'mouse')"
      (pointerleave)="hovered.set(false)"
      (click)="toggle($event)"
      (keydown.enter)="$event.stopPropagation()"
      (keydown.space)="$event.stopPropagation()">
      <lucide-icon [img]="Info" [size]="13" aria-hidden="true" />
    </button>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayPush]="true"
      [cdkConnectedOverlayViewportMargin]="10"
      (overlayOutsideClick)="closeFromOutside($event)"
      (detach)="close()">
      <div class="tip" role="status">
        <strong>{{ term() }}</strong>
        <p>{{ text() }}</p>
      </div>
    </ng-template>
  `,
  styleUrl: './info-tip.component.scss',
})
export class InfoTipComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly term = input.required<string>();
  readonly text = input.required<string>();

  readonly Info = Info;
  readonly hovered = signal(false);
  readonly pinned = signal(false);
  readonly open = computed(() => this.hovered() || this.pinned());
  readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6, offsetX: -8 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6, offsetX: -8 },
  ];

  constructor() {
    // Las vistas se desplazan por dentro: el globo no sigue al renglón, así que se cierra.
    effect((onCleanup) => {
      if (!this.open()) return;
      const close = () => this.close();
      document.addEventListener('scroll', close, { capture: true, passive: true });
      onCleanup(() => document.removeEventListener('scroll', close, { capture: true }));
    });
  }

  toggle(event: Event): void {
    event.stopPropagation();
    this.pinned.update((pinned) => !pinned);
  }

  closeFromOutside(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  close(): void {
    this.hovered.set(false);
    this.pinned.set(false);
  }
}
