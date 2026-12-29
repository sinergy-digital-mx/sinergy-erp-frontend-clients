import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { InfoTipComponent } from '../../../../core/components/info-tip/info-tip.component';
import { explain } from '../../config/glossary.config';

/** «i» de un término contable. No pinta nada si no está en el glosario (nombres propios de la empresa). */
@Component({
  selector: 'app-term-info',
  imports: [InfoTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (text(); as text) { <app-info-tip [term]="name()" [text]="text" /> }`,
  styles: ':host { display: inline-flex; flex-shrink: 0; margin-left: 2px; vertical-align: text-bottom; }',
})
export class TermInfoComponent {
  readonly name = input.required<string>();
  readonly text = computed(() => explain(this.name()));
}
