import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, signal } from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { VersionDetail } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { stampText } from '../../utils/price-update-calc';
import { addDaysIso, isFuture, todayIso } from '../../utils/version-status';

/** Publicar ahora o programar fecha y hora, con el resumen de lo que cambia. */
@Component({
  selector: 'app-publish-dialog',
  standalone: true,
  templateUrl: './publish-dialog.component.html',
  styleUrl: './publish-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublishDialogComponent implements OnInit {
  @Input({ required: true }) detail!: VersionDetail;
  @Output() closed = new EventEmitter<void>();
  @Output() published = new EventEmitter<VersionDetail>();

  readonly mode = signal<'now' | 'later'>('now');
  readonly validFrom = signal(todayIso());
  readonly time = signal('');
  readonly validTo = signal('');
  readonly saving = signal(false);
  readonly today = todayIso();
  readonly start = computed(() => (this.mode() === 'now' ? this.today : this.validFrom()));
  readonly rangeInvalid = computed(() => !!this.validTo() && this.validTo() < this.start());
  readonly past = computed(() => this.mode() === 'later' && !!this.validFrom() && !isFuture(this.validFrom(), this.time()));
  readonly startText = computed(() => stampText(`${this.validFrom()}T${this.time() || '00:00'}`));
  readonly invalid = computed(() => !this.start() || this.rangeInvalid() || this.past());

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    const version = this.detail.version;
    const planned = version.valid_from ?? '';
    const time = version.valid_from_time ?? '';
    if (isFuture(planned, time)) {
      this.mode.set('later');
      this.validFrom.set(planned);
      this.time.set(time);
    }
    this.validTo.set(version.valid_to || addDaysIso(this.validFrom(), 6));
  }

  changedLists() {
    return this.detail.lists.filter((list) => list.changed_count > 0);
  }

  setMode(mode: 'now' | 'later'): void {
    this.mode.set(mode);
    // Al programar se propone mañana temprano, antes de abrir.
    if (mode === 'later' && !isFuture(this.validFrom(), this.time())) {
      this.setFrom(addDaysIso(this.today, 1));
      this.time.set('06:00');
    }
  }

  setFrom(value: string): void {
    this.validFrom.set(value);
    if (value && this.validTo() && this.validTo() < value) this.validTo.set(addDaysIso(value, 6));
  }

  submit(): void {
    if (this.saving() || this.invalid()) return;
    this.saving.set(true);
    this.api
      .publish(this.detail.version.id, {
        valid_from: this.start(),
        valid_from_time: (this.mode() === 'later' && this.time()) || null,
        valid_to: this.validTo() || null,
      })
      .subscribe({
        next: (detail) => {
          this.saving.set(false);
          this.published.emit(detail);
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.show(err?.error?.message || this.mode() === 'now' ? 'No se pudo publicar' : 'No se pudo programar', 'error');
        },
      });
  }
}
