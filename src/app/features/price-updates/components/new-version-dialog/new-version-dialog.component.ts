import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VersionDetail, VersionListResponse, VersionSummary } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { shortDate, stampText } from '../../utils/price-update-calc';
import { addDaysIso, todayIso, weekName } from '../../utils/version-status';
import { ToastService } from '../../../../core/services/toast.service';

/**
 * Crear borrador: nombre, vigencia y listas que se van a trabajar.
 * Las que ya están en otro borrador se ven, pero no se pueden elegir.
 */
@Component({
  selector: 'app-new-version-dialog',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './new-version-dialog.component.html',
  styleUrl: './new-version-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewVersionDialogComponent implements OnInit {
  readonly lists = input<VersionListResponse['price_lists']>([]);
  readonly drafts = input<VersionSummary[]>([]);
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<VersionDetail>();

  readonly name = signal('');
  readonly validFrom = signal(todayIso());
  readonly time = signal('');
  readonly validTo = signal(addDaysIso(todayIso(), 6));
  readonly notes = signal('');
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly saving = signal(false);
  private nameTouched = false;

  readonly options = computed(() =>
    this.lists().map((list) => ({
      ...list,
      draft: this.drafts().find((row) => row.price_list_ids.includes(list.id)) ?? null,
    })),
  );
  readonly takenCount = computed(() => this.options().filter((list) => list.draft).length);
  readonly selectedCount = computed(() => this.selected().size);
  readonly rangeInvalid = computed(() => !!this.validTo() && this.validTo() < this.validFrom());
  readonly days = computed(() => {
    if (!this.validFrom() || !this.validTo() || this.rangeInvalid()) return null;
    const [y1, m1, d1] = this.validFrom().split('-').map(Number);
    const [y2, m2, d2] = this.validTo().split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
  });

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    this.name.set(weekName(this.validFrom()));
  }

  onFrom(value: string): void {
    this.validFrom.set(value);
    if (value && (!this.validTo() || this.validTo() < value)) this.validTo.set(addDaysIso(value, 6));
    if (!this.nameTouched && value) this.name.set(weekName(value));
  }

  onName(value: string): void {
    this.nameTouched = true;
    this.name.set(value);
  }

  setDuration(days: number): void {
    if (!this.validFrom()) return;
    this.validTo.set(addDaysIso(this.validFrom(), days - 1));
  }

  isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  toggle(id: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  selectAll(on: boolean): void {
    this.selected.set(new Set(on ? this.options().filter((list) => !list.draft).map((list) => list.id) : []));
  }

  readonly stampText = stampText;

  short(value: string): string {
    return shortDate(value);
  }

  submit(): void {
    if (this.saving() || this.rangeInvalid() || !this.selectedCount()) return;
    this.saving.set(true);
    this.api
      .create({
        name: this.name().trim() || undefined,
        valid_from: this.validFrom() || undefined,
        valid_from_time: (this.validFrom() && this.time()) || undefined,
        valid_to: this.validTo() || undefined,
        editable_list_ids: [...this.selected()],
        notes: this.notes().trim() || undefined,
      })
      .subscribe({
        next: (detail) => {
          this.saving.set(false);
          this.created.emit(detail);
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.show(err?.error?.message || 'No se pudo crear el borrador', 'error');
        },
      });
  }
}
