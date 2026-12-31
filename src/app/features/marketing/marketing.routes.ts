import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { MARKETING_PERMISSIONS } from './config/permissions.config';

const read = { canActivate: [permissionGuard], data: { permissions: [MARKETING_PERMISSIONS.read] } };

export const MARKETING_ROUTES: Routes = [
  {
    path: '',
    ...read,
    loadComponent: () => import('./pages/bulk-emails/bulk-emails.component').then((m) => m.BulkEmailsComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/campaigns/campaigns.component').then((m) => m.CampaignsComponent) },
      { path: 'bajas', loadComponent: () => import('./pages/suppressions/suppressions.component').then((m) => m.SuppressionsComponent) },
      { path: 'configuracion', loadComponent: () => import('./pages/email-settings/email-settings.component').then((m) => m.EmailSettingsComponent) },
    ],
  },
  { path: 'bulk-emails', redirectTo: '', pathMatch: 'full' },
  {
    path: 'nueva',
    canActivate: [permissionGuard],
    data: { permissions: [MARKETING_PERMISSIONS.create] },
    loadComponent: () => import('./pages/campaign-editor/campaign-editor.component').then((m) => m.CampaignEditorComponent),
  },
  { path: ':id', ...read, loadComponent: () => import('./pages/campaign-page/campaign-page.component').then((m) => m.CampaignPageComponent) },
];
