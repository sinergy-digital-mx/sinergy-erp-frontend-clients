import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { GENERAL_LEDGER_PERMISSIONS } from './config/permissions.config';

export const GENERAL_LEDGER_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    data: { permissions: [GENERAL_LEDGER_PERMISSIONS.read] },
    loadComponent: () => import('./pages/ledger-page/ledger-page.component').then((m) => m.LedgerPageComponent),
    children: [
      { path: '', redirectTo: 'polizas', pathMatch: 'full' },
      {
        path: 'polizas',
        loadComponent: () => import('./pages/entries/entries.component').then((m) => m.EntriesComponent),
        data: { title: 'Pólizas' },
      },
      {
        path: 'estado-de-resultados',
        loadComponent: () =>
          import('./pages/income-statement/income-statement.component').then((m) => m.IncomeStatementComponent),
        data: { title: 'Estado de resultados' },
      },
      {
        path: 'cuentas',
        loadComponent: () => import('./pages/accounts/accounts.component').then((m) => m.AccountsComponent),
        data: { title: 'Catálogo de cuentas' },
      },
      {
        path: 'configuracion',
        loadComponent: () =>
          import('./pages/ledger-settings/ledger-settings.component').then((m) => m.LedgerSettingsComponent),
        data: { title: 'Configuración contable' },
      },
    ],
  },
];
