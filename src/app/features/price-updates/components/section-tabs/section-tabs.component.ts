import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';

export type PriceUpdateSection = 'versions' | 'lists' | 'costs' | 'guide';

/** Pestañas del módulo; cada quien ve las que sus permisos le dejan abrir. */
@Component({
  selector: 'app-price-update-tabs',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    /* Celular: las pestañas se deslizan si no caben. */
    @media (max-width: 767px) {
      .list-tabs {
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }

      .list-tabs a {
        flex: none;
      }
    }
  `,
  template: `
    <nav class="list-tabs" aria-label="Secciones">
      @for (tab of tabs; track tab.key) {
        <a
          [routerLink]="tab.link"
          [queryParams]="tab.query"
          [class.is-on]="active() === tab.key"
          [attr.aria-current]="active() === tab.key ? 'page' : null"
          >{{ tab.label }}</a
        >
      }
    </nav>
  `,
})
export class PriceUpdateTabsComponent {
  readonly active = input.required<PriceUpdateSection>();
  private readonly auth = inject(AuthService);

  readonly tabs = this.visibleTabs();

  private visibleTabs() {
    const can = (...permissions: string[]) => permissions.some((permission) => this.auth.hasPermission(permission));
    const { read, viewMenu, send, costs } = PRICE_UPDATE_PERMISSIONS;
    const tabs: Array<{ key: PriceUpdateSection; label: string; link: string; query: Record<string, string>; show: boolean }> = [
      { key: 'versions', label: 'Listas de precio', link: '/price-updates', query: {}, show: can(read, viewMenu) },
      { key: 'lists', label: 'Envío de listas', link: '/price-updates/lists', query: {}, show: can(read, viewMenu, send) },
      { key: 'costs', label: 'Costos de compra', link: '/price-updates/costs', query: {}, show: can(costs) },
      { key: 'guide', label: 'Cómo funciona', link: '/price-updates', query: { tab: 'guide' }, show: can(read, viewMenu) },
    ];
    return tabs.filter((tab) => tab.show);
  }
}
