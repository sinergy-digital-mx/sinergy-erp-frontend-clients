import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { PosCreditOrderDetail } from '../../models/pos-credit-payment.model';
import { formatPosMoney } from '../../models/pos-daily-shift.model';
import { POSService } from '../../services/pos.service';

/** Productos y abonos de una orden, debajo de su renglón. */
@Component({
  selector: 'app-credit-order-detail',
  standalone: true,
  template: `
    @if (detail(); as d) {
      <div class="od">
        <section>
          <h4>Productos ({{ d.lines.length }})</h4>
          <ul>
            @for (line of d.lines; track line.id) {
              <li>
                <span class="od__qty">{{ line.quantity }} {{ line.uom }}</span>
                <span class="od__name">{{ line.name }}</span>
                <span class="od__amount">{{ mxn(line.total_mxn) }}</span>
              </li>
            }
          </ul>
        </section>
        <section>
          <h4>Abonos ({{ d.payments.length }})</h4>
          <ul>
            @for (payment of d.payments; track payment.id) {
              <li>
                <span class="od__qty">{{ date(payment.payment_date) }}</span>
                <span class="od__name">{{ payment.method_label }}{{ payment.reference ? ' · ' + payment.reference : '' }}</span>
                <span class="od__amount">{{ mxn(payment.amount_mxn) }}</span>
              </li>
            } @empty {
              <li class="od__muted">Todavía no abona nada</li>
            }
          </ul>
          <p class="od__muted">Vendió: {{ d.seller_name || '—' }}</p>
          <button type="button" class="od__link" (click)="openOrder.emit(d.id)">Abrir la orden completa</button>
        </section>
      </div>
    } @else {
      <p class="od__muted od__state">{{ error() || 'Cargando productos…' }}</p>
    }
  `,
  styles: `
    .od {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: 12px 32px;
      padding: 10px 12px 12px;
      font-size: 13px;
    }
    h4 {
      margin: 0 0 4px;
      color: #475569;
      font-size: 12px;
      font-weight: 600;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 10px;
      padding: 3px 0;
    }
    .od__qty {
      flex: 0 0 84px;
      color: #475569;
    }
    .od__name {
      flex: 1 1 auto;
      min-width: 0;
    }
    .od__amount {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .od__muted {
      margin: 4px 0;
      color: #64748b;
    }
    .od__state {
      margin: 0;
      padding: 12px;
      font-size: 13px;
    }
    .od__link {
      padding: 0;
      border: 0;
      background: none;
      color: #4338ca;
      font: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
    @media (max-width: 767.98px) {
      .od {
        grid-template-columns: minmax(0, 1fr);
      }
      .od__qty {
        flex-basis: 70px;
      }
    }
  `,
})
export class CreditOrderDetailComponent implements OnInit {
  private readonly pos = inject(POSService);

  readonly orderId = input.required<string>();
  readonly openOrder = output<string>();
  readonly detail = signal<PosCreditOrderDetail | null>(null);
  readonly error = signal('');

  ngOnInit(): void {
    this.pos.getCreditOrderDetail(this.orderId()).subscribe({
      next: (detail) => this.detail.set(detail),
      error: (error) => this.error.set(resolveHttpErrorMessage(error, 'No se pudo leer la orden')),
    });
  }

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  date(value: string): string {
    return formatCompactBusinessDate(value);
  }
}
