import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { LedgerContextService } from '../../services/ledger-context.service';
import { movePeriod, periodLabel } from '../../utils/ledger-format.util';

/** Mes o año del reporte y si suma borradores. Se comparte entre las pestañas de Contabilidad. */
@Component({
  selector: 'app-report-period',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lg-step" role="group" [attr.aria-label]="yearly() ? 'Año' : 'Mes'">
      <button type="button" [attr.aria-label]="yearly() ? 'Año anterior' : 'Mes anterior'" (click)="move(-1)"><lucide-icon [img]="icons.ChevronLeft" [size]="15" /></button>
      <span>{{ label() }}</span>
      <button type="button" [attr.aria-label]="yearly() ? 'Año siguiente' : 'Mes siguiente'" (click)="move(1)"><lucide-icon [img]="icons.ChevronRight" [size]="15" /></button>
    </div>
    <ng-content />
    <button type="button" class="lp-chip-toggle" [class.is-on]="context.drafts()" [attr.aria-pressed]="context.drafts()" (click)="context.drafts.set(!context.drafts())">Incluir borradores</button>
    @if (draftCount() && !context.drafts()) {
      <span class="hint">{{ draftCount() }} {{ draftCount() === 1 ? 'borrador no está sumado' : 'borradores no están sumados' }}</span>
    }
  `,
  styleUrl: './report-period.component.scss',
})
export class ReportPeriodComponent {
  readonly context = inject(LedgerContextService);
  readonly yearly = input(false);
  readonly draftCount = input(0);

  readonly icons = { ChevronLeft, ChevronRight };
  readonly label = computed(() =>
    this.yearly() ? this.context.period().slice(0, 4) : periodLabel(this.context.period()),
  );

  move(step: number): void {
    this.context.period.update((period) => movePeriod(period, this.yearly() ? step * 12 : step));
  }
}
