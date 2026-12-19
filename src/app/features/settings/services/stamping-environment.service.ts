import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { FinkokEnvironment } from '../models/finkok-configuration.model';

/**
 * Ambiente único de timbrado (demo | production) de la organización.
 * Se define en Configuración › Razones sociales › Finkok y aplica a todo:
 * facturas, anticipos, notas de crédito, complementos de pago, carta porte y factura global.
 */
@Injectable({ providedIn: 'root' })
export class StampingEnvironmentService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/billing/finkok-configuration/stamping-environment`;
  private loading: Promise<FinkokEnvironment> | null = null;

  readonly environment = signal<FinkokEnvironment | null>(null);

  /** Carga (una vez) y devuelve el ambiente activo. Si falla, asume demo. */
  load(force = false): Promise<FinkokEnvironment> {
    if (!force && this.loading) {
      return this.loading;
    }
    this.loading = new Promise<FinkokEnvironment>((resolve) => {
      this.http.get<unknown>(this.url).subscribe({
        next: (response) => {
          const body = (response && typeof response === 'object' ? response : {}) as Record<string, unknown>;
          const data = (body['data'] && typeof body['data'] === 'object' ? body['data'] : body) as Record<string, unknown>;
          const env: FinkokEnvironment = data['stamping_environment'] === 'production' ? 'production' : 'demo';
          this.environment.set(env);
          resolve(env);
        },
        error: () => {
          this.loading = null;
          this.environment.set('demo');
          resolve('demo');
        },
      });
    });
    return this.loading;
  }

  /** Se llama cuando cambian el ambiente en Configuración. */
  set(env: FinkokEnvironment): void {
    this.environment.set(env);
    this.loading = Promise.resolve(env);
  }
}
