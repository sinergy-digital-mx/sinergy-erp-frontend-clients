import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { isVerduleria } from '../../core/config/organizations.constants';
import { permissionGuard } from '../../core/guards/permission.guard';
import { AuthService } from '../../core/services/auth.service';
import { PRICE_UPDATE_PERMISSIONS } from './config/permissions.config';

/** El módulo solo está prendido para la verdulería. */
export const verduleriaPriceUpdateGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (isVerduleria(auth.user_info?.tenant_id)) {
    return true;
  }
  const fallback = auth.getFirstAccessibleRoute();
  return router.createUrlTree([fallback || '/customers']);
};

const READ_DATA = {
  permissions: [PRICE_UPDATE_PERMISSIONS.read, PRICE_UPDATE_PERMISSIONS.viewMenu],
  permissionMode: 'any',
};

export const PRICE_UPDATE_ROUTES: Routes = [
  {
    path: '',
    canActivate: [verduleriaPriceUpdateGuard, permissionGuard],
    loadComponent: () =>
      import('./pages/price-list-versions-page/price-list-versions-page.component').then(
        (m) => m.PriceListVersionsPageComponent,
      ),
    data: { ...READ_DATA, title: 'Listas de precio' },
  },
  {
    path: 'costs',
    canActivate: [verduleriaPriceUpdateGuard, permissionGuard],
    loadComponent: () =>
      import('./pages/purchase-costs-page/purchase-costs-page.component').then((m) => m.PurchaseCostsPageComponent),
    data: { permissions: [PRICE_UPDATE_PERMISSIONS.costs], title: 'Costos de compra' },
  },
  {
    path: 'lists',
    canActivate: [verduleriaPriceUpdateGuard, permissionGuard],
    loadComponent: () =>
      import('./pages/price-lists-page/price-lists-page.component').then((m) => m.PriceListsPageComponent),
    data: {
      permissions: [PRICE_UPDATE_PERMISSIONS.read, PRICE_UPDATE_PERMISSIONS.viewMenu, PRICE_UPDATE_PERMISSIONS.send],
      permissionMode: 'any',
      title: 'Envío de listas',
    },
  },
  {
    path: ':id',
    canActivate: [verduleriaPriceUpdateGuard, permissionGuard],
    loadComponent: () =>
      import('./pages/price-list-version-page/price-list-version-page.component').then(
        (m) => m.PriceListVersionPageComponent,
      ),
    data: { ...READ_DATA, title: 'Versión de precios' },
  },
];
