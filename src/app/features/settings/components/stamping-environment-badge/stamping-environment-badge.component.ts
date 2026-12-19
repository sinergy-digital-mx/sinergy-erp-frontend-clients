import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { StampingEnvironmentService } from '../../services/stamping-environment.service';

/** Aviso de solo lectura con el ambiente de timbrado activo. Se cambia en Configuración. */
@Component({
  selector: 'app-stamping-environment-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (env(); as current) {
      <div class="seb" [class.seb--demo]="current === 'demo'">
        <strong>{{ current === 'demo' ? 'Timbrado en demo' : 'Timbrado en producción' }}</strong>
        <span>{{ current === 'demo' ? 'Prueba sin validez fiscal.' : 'CFDI real ante el SAT.' }} Se cambia en Configuración › Razones sociales.</span>
      </div>
    }
  `,
  styles: [`
    .seb { display:flex; flex-wrap:wrap; gap:4px 8px; align-items:baseline; padding:6px 10px; border-radius:6px;
      font-size:12px; line-height:1.35; background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; }
    .seb--demo { background:#fffbeb; color:#92400e; border-color:#fde68a; }
    .seb strong { font-weight:600; }
  `],
})
export class StampingEnvironmentBadgeComponent implements OnInit {
  private readonly service = inject(StampingEnvironmentService);
  readonly env = computed(() => this.service.environment());

  ngOnInit(): void {
    void this.service.load();
  }
}
