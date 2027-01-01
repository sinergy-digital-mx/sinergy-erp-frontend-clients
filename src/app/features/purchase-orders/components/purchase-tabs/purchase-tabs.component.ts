import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { PURCHASE_ORDER_PERMISSIONS } from '../../config/permissions.config';

/**
 * Pestañas de Órdenes de compra: la lista y «Crear orden con IA». Sin el permiso de IA no se dibujan.
 * Uso: <app-page-header ...><app-purchase-tabs pageTabs /></app-page-header>
 */
@Component({
  selector: 'app-purchase-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'navigation', 'aria-label': 'Secciones de Órdenes de compra', '[class.list-tabs]': 'visible()' },
  template: `
    @if (visible()) {
      <a routerLink="/purchase-orders" routerLinkActive="is-on" [routerLinkActiveOptions]="{ exact: true }">Órdenes</a>
      <a routerLink="/purchase-orders/ai" routerLinkActive="is-on">Crear orden con IA</a>
    }
  `,
  styles: `
    :host {
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    :host::-webkit-scrollbar {
      display: none;
    }
  `,
})
export class PurchaseTabsComponent {
  private readonly auth = inject(AuthService);
  private readonly permissionsTick = toSignal(this.auth.permissions$, { initialValue: null });

  readonly visible = computed(() => {
    this.permissionsTick();
    return this.auth.hasPermission(PURCHASE_ORDER_PERMISSIONS.create) && this.auth.hasPermission(PURCHASE_ORDER_PERMISSIONS.createWithAi);
  });
}
