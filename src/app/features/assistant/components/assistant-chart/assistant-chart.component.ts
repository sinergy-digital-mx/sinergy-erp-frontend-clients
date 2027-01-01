import { Component, computed, input, signal } from '@angular/core';
import { AiAssistantAction } from '../../../../core/services/ai.service';
import { chartBars, formatChartValue } from '../../utils/assistant-chart-view.util';

/** Gráfica de una sola serie dentro del chat: columnas (tiempo) o barras (comparación), con su tabla. */
@Component({
  selector: 'app-assistant-chart',
  standalone: true,
  templateUrl: './assistant-chart.component.html',
  styleUrls: ['./assistant-chart.component.scss'],
})
export class AssistantChartComponent {
  readonly chart = input.required<Extract<AiAssistantAction, { type: 'chart' }>>();
  readonly showTable = signal(false);
  readonly hovered = signal<number | null>(null);

  readonly bars = computed(() => chartBars(this.chart()));
  readonly maxLabel = computed(() => this.format(Math.max(...this.chart().points.map((point) => point.value), 0), true));
  /** Detalle de la columna señalada; sin señalar, la más alta. */
  readonly detail = computed(() => {
    const bars = this.bars();
    const index = this.hovered() ?? bars.findIndex((bar) => bar.isMax);
    const bar = bars[index];
    return bar ? { ...bar, prefix: this.hovered() === null ? 'Más alto: ' : '' } : null;
  });

  format(value: number, compact = false): string {
    return formatChartValue(value, this.chart().format, compact);
  }
}
