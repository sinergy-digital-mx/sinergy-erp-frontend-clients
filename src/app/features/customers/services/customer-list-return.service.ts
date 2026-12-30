import { Injectable } from '@angular/core';
import type { Params } from '@angular/router';

const KEY = 'customers_list_query';

/** Filtros, búsqueda y página con que se dejó la lista, para volver a ella desde el detalle. */
@Injectable({ providedIn: 'root' })
export class CustomerListReturnService {
  save(query: Params): void {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(query));
    } catch {
      // Sin almacenamiento, «volver» abre la lista completa.
    }
  }

  read(): Params {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {};
    } catch {
      return {};
    }
  }
}
