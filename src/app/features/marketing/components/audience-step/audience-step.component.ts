import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { LucideAngularModule, TriangleAlert } from 'lucide-angular';
import { MAX_EXTRA } from '../../config/bulk-email.config';
import type { AudienceOptions, AudienceScope, AudienceSummary, CampaignAudience } from '../../models/bulk-email.model';
import { count, formatExtra, leftOut, parseExtra } from '../../utils/bulk-email-format.util';

type SourceKey = 'customers' | 'leads';
type GroupsKey = 'customer_groups' | 'lead_groups';

/** A quién va la campaña y cuántos lo recibirán. */
@Component({
  selector: 'app-audience-step',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './audience-step.component.html',
  styleUrl: './audience-step.component.scss',
})
export class AudienceStepComponent {
  readonly audience = input.required<CampaignAudience>();
  readonly options = input<AudienceOptions | null>(null);
  readonly summary = input<AudienceSummary | null>(null);
  readonly counting = input(false);
  readonly changed = output<Partial<CampaignAudience>>();

  readonly icons = { TriangleAlert };
  readonly count = count;
  readonly maxExtra = MAX_EXTRA;
  readonly sources: Array<{ key: SourceKey; groups: GroupsKey; label: string; empty: string }> = [
    { key: 'customers', groups: 'customer_groups', label: 'Clientes', empty: 'Ningún cliente tiene correo todavía.' },
    { key: 'leads', groups: 'lead_groups', label: 'Prospectos', empty: 'Ningún prospecto tiene correo todavía.' },
  ];

  /** Se escribe libre; lo que se guarda es la lista ya leída. */
  readonly text = linkedSignal<CampaignAudience['extra'], string>({
    source: () => this.audience().extra,
    computation: (extra, previous) => (previous && sameList(parseExtra(previous.value).list, extra) ? previous.value : formatExtra(extra)),
  });
  readonly extra = computed(() => parseExtra(this.text()));
  readonly out = computed(() => {
    const summary = this.summary();
    return summary ? leftOut(summary) : '';
  });
  readonly parts = computed(() => {
    const summary = this.summary();
    if (!summary) return [];
    return [
      { label: 'Clientes', value: summary.customers },
      { label: 'Prospectos', value: summary.leads },
      { label: 'Otros correos', value: summary.extra },
    ].filter((part) => part.value);
  });
  readonly imported = computed(() => this.summary()?.lead_origins.filter((item) => /import/i.test(item.origin)) ?? []);

  scopes(key: SourceKey): Array<{ value: AudienceScope; label: string; disabled: boolean }> {
    const option = this.options()?.[key];
    return [
      { value: 'none', label: 'Nadie', disabled: false },
      { value: 'all', label: 'Todos', disabled: !option?.with_email },
      ...(option?.groups.length ? [{ value: 'groups' as const, label: 'Por grupo', disabled: !option.with_email }] : []),
    ];
  }

  setScope(key: SourceKey, scope: AudienceScope): void {
    this.changed.emit({ [key]: scope });
  }

  toggleGroup(key: GroupsKey, id: string): void {
    const current = this.audience()[key];
    this.changed.emit({ [key]: current.includes(id) ? current.filter((item) => item !== id) : [...current, id] });
  }

  setExtra(text: string): void {
    this.text.set(text);
    const { list } = parseExtra(text);
    if (list.length <= MAX_EXTRA) this.changed.emit({ extra: list });
  }
}

const sameList = (a: CampaignAudience['extra'], b: CampaignAudience['extra']): boolean => JSON.stringify(a) === JSON.stringify(b);
