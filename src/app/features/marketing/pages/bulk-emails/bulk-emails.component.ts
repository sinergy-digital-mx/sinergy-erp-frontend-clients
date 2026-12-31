import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideAngularModule, Plus } from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { MARKETING_PERMISSIONS } from '../../config/permissions.config';

/** Marco de Correos masivos: encabezado y pestañas. */
@Component({
  selector: 'app-bulk-emails',
  imports: [LucideAngularModule, PageHeaderComponent, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="list-page">
      <app-page-header title="Correos masivos">
        <nav pageTabs class="list-tabs" aria-label="Secciones de Correos masivos">
          @for (tab of tabs; track tab.path) {
            <a [routerLink]="tab.path" routerLinkActive="is-on" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">{{ tab.label }}</a>
          }
        </nav>
        @if (canCreate) {
          <a pageActions class="lp-btn lp-btn--primary" routerLink="/marketing/nueva"><lucide-icon [img]="Plus" [size]="14" />Nueva<span class="wide">&nbsp;campaña</span></a>
        }
      </app-page-header>
      <router-outlet />
    </div>
  `,
  styleUrl: './bulk-emails.component.scss',
})
export class BulkEmailsComponent {
  readonly Plus = Plus;
  readonly canCreate = inject(AuthService).hasPermission(MARKETING_PERMISSIONS.create);
  readonly tabs = [
    { path: '/marketing', label: 'Campañas' },
    { path: '/marketing/bajas', label: 'Bajas' },
    { path: '/marketing/configuracion', label: 'Configuración' },
  ];
}
