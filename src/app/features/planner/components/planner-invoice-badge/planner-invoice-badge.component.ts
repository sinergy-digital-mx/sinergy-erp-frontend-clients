import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, HostListener, computed, input, signal } from '@angular/core';
import { PlannerInvoiceSummary } from '../../models/planner.model';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';

/**
 * Pastilla «F» de orden facturada. Con mouse: detalle al pasar encima.
 * En iPad/celular: un toque abre el detalle y otro (o tocar fuera) lo cierra.
 * El detalle va en `position: fixed` para que no lo corte el scroll de la columna.
 */
@Component({
  selector: 'app-planner-invoice-badge',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <button
      type="button"
      class="inv-badge"
      [attr.aria-label]="'Facturada ' + label()"
      (mouseenter)="onHover(true)"
      (mouseleave)="onHover(false)"
      (pointerdown)="$event.stopPropagation()"
      (click)="toggle($event)"
    >F</button>
    @if (open()) {
      <div class="inv-tip" role="tooltip" [style.left.px]="pos().x" [style.top.px]="pos().y">
        <div class="inv-tip__head">
          <span class="inv-tip__dot">F</span>
          <strong>Factura {{ label() }}</strong>
          @if (invoice().count > 1) {
            <span class="inv-tip__more">+{{ invoice().count - 1 }}</span>
          }
        </div>
        @if (invoice().receptor) {
          <p class="inv-tip__row">{{ invoice().receptor }}</p>
        }
        <p class="inv-tip__row">
          <span>Total</span>
          <strong>{{ invoice().total | number: '1.2-2' }} {{ invoice().currency }}</strong>
        </p>
        @if (stampedLabel()) {
          <p class="inv-tip__row"><span>Timbrada</span><span>{{ stampedLabel() }}</span></p>
        }
        @if (invoice().uuid) {
          <p class="inv-tip__uuid" [title]="invoice().uuid">{{ invoice().uuid }}</p>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        flex: none;
      }
      .inv-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: #059669;
        color: #fff;
        font-size: 10px;
        font-weight: 800;
        line-height: 1;
        cursor: help;
        touch-action: manipulation;
      }
      .inv-tip {
        position: fixed;
        z-index: 1200;
        width: 248px;
        padding: 10px 12px;
        border: 1px solid #d1fae5;
        border-radius: 10px;
        background: #fff;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
        color: #0f172a;
        font-size: 12px;
        pointer-events: none;
      }
      .inv-tip__head {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 6px;
        font-size: 13px;
      }
      .inv-tip__dot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border-radius: 5px;
        background: #059669;
        color: #fff;
        font-size: 11px;
        font-weight: 800;
      }
      .inv-tip__more {
        margin-left: auto;
        padding: 0 6px;
        border-radius: 999px;
        background: #ecfdf5;
        color: #047857;
        font-weight: 700;
      }
      .inv-tip__row {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        margin: 2px 0;
        color: #334155;
      }
      .inv-tip__row span:first-child {
        color: #64748b;
      }
      .inv-tip__uuid {
        margin: 6px 0 0;
        overflow: hidden;
        color: #94a3b8;
        font-family: ui-monospace, monospace;
        font-size: 10px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ],
})
export class PlannerInvoiceBadgeComponent {
  readonly invoice = input.required<PlannerInvoiceSummary>();

  readonly open = signal(false);
  readonly pos = signal({ x: 0, y: 0 });

  readonly label = computed(() => {
    const inv = this.invoice();
    const number = [inv.series, inv.folio].filter(Boolean).join('-');
    return number || 'timbrada';
  });

  readonly stampedLabel = computed(() => {
    const at = this.invoice().stamped_at;
    return at ? formatCompactBusinessDate(at.slice(0, 10)) : '';
  });

  private pinned = false;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  onHover(on: boolean): void {
    if (this.pinned) return;
    if (on) this.place();
    this.open.set(on);
  }

  /** Toque (iPad): fija o quita el detalle. No abre el menú de la tarjeta. */
  toggle(event: Event): void {
    event.stopPropagation();
    this.pinned = !this.pinned || !this.open();
    if (this.pinned) this.place();
    this.open.set(this.pinned);
  }

  @HostListener('document:pointerdown', ['$event'])
  onOutside(event: Event): void {
    if (!this.open()) return;
    if (this.host.nativeElement.contains(event.target as Node)) return;
    this.pinned = false;
    this.open.set(false);
  }

  @HostListener('window:scroll')
  @HostListener('window:resize')
  onViewportChange(): void {
    if (this.open()) {
      this.pinned = false;
      this.open.set(false);
    }
  }

  /** Abajo del botón; si no cabe, arriba. Siempre dentro de la pantalla. */
  private place(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const width = 248;
    const height = 150;
    const pad = 8;
    let x = rect.left - 8;
    if (x + width > window.innerWidth - pad) x = window.innerWidth - width - pad;
    let y = rect.bottom + 6;
    if (y + height > window.innerHeight - pad) y = rect.top - height - 6;
    this.pos.set({ x: Math.max(pad, x), y: Math.max(pad, y) });
  }
}
