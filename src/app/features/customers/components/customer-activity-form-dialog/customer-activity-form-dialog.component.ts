import { Component, Inject, OnDestroy, signal, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Check, LucideAngularModule, X } from 'lucide-angular';
import { Observable, Subject, catchError, debounceTime, of, switchMap, takeUntil } from 'rxjs';
import { CustomerService } from '../../../../core/services/customer.service';
import { InputComponent } from '../../../../core/components/input/input.component';
import {
  ActivityOutcome,
  ActivityStatus,
  ActivityType,
  CreateActivityRequest,
  CustomerActivity,
  UpdateActivityRequest,
} from '../../models/customer-group.model';
import { CustomerActivityService } from '../../services/customer-activity.service';
import {
  getActivityOutcomeLabel,
  getActivityStatusLabel,
  getActivityTypeLabel,
} from '../../utils/activity-label.util';

export interface CustomerActivityFormDialogData {
  /** null = nota sin cliente (solo desde CRM). */
  customerId: number | null;
  activity?: CustomerActivity | null;
  /** Desde CRM se puede elegir o quitar el cliente y se guarda con su propio servicio. */
  crm?: {
    customerName?: string | null;
    save: (
      payload: Partial<CreateActivityRequest> & { customer_id?: number | null },
      activityId?: string,
    ) => Observable<unknown>;
  };
}

interface CustomerOption {
  id: number;
  name: string;
  detail: string;
}

function customerOptions(response: any): CustomerOption[] {
  const rows: any[] = Array.isArray(response) ? response : response?.data ?? response?.customers ?? [];
  return rows.map((row) => {
    const person = [row.name, row.lastname].filter(Boolean).join(' ').trim();
    const company = String(row.company_name ?? '').trim();
    return { id: Number(row.id), name: company || person || `#${row.id}`, detail: company && person !== company ? person : '' };
  });
}

@Component({
  selector: 'app-customer-activity-form-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    InputComponent,
    LucideAngularModule,
  ],
  templateUrl: './customer-activity-form-dialog.component.html',
  styleUrl: './customer-activity-form-dialog.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class CustomerActivityFormDialogComponent implements OnDestroy {
  readonly X = X;
  readonly Check = Check;

  form: FormGroup;
  saving = signal(false);
  submitError = signal<string | null>(null);
  readonly isEdit: boolean;

  readonly activityStatuses = Object.values(ActivityStatus);
  readonly activityOutcomes = Object.values(ActivityOutcome);

  private readonly destroy$ = new Subject<void>();

  // ---------- Cliente opcional (solo CRM) ----------
  readonly customer = signal<CustomerOption | null>(null);
  readonly customerTerm = signal('');
  readonly customerOptions = signal<CustomerOption[]>([]);
  readonly customerSearched = signal(false);
  private readonly customerTerm$ = new Subject<string>();

  constructor(
    private fb: FormBuilder,
    private activityService: CustomerActivityService,
    private customerService: CustomerService,
    private dialogRef: MatDialogRef<CustomerActivityFormDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: CustomerActivityFormDialogData
  ) {
    this.isEdit = !!data.activity;
    if (data.crm && data.customerId) {
      this.customer.set({ id: data.customerId, name: data.crm.customerName || 'Cliente', detail: '' });
    }
    this.customerTerm$
      .pipe(
        debounceTime(300),
        switchMap((term) =>
          term.length < 2
            ? of(null)
            : this.customerService.getCustomers({ search: term, limit: 12 }).pipe(catchError(() => of({ data: [] }))),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe((response) => {
        this.customerOptions.set(response ? customerOptions(response) : []);
        this.customerSearched.set(!!response);
      });
    this.form = this.fb.group({
      type: [ActivityType.NOTE, Validators.required],
      title: ['', Validators.required],
      description: [''],
      status: [ActivityStatus.COMPLETED, Validators.required],
      duration_minutes: [null],
      outcome: [null],
      follow_up_date: [null],
      notes: [''],
    });

    if (data.activity) {
      this.patchActivity(data.activity);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  searchCustomer(term: string): void {
    this.customerTerm.set(term);
    this.customerSearched.set(false);
    this.customerTerm$.next(term.trim());
  }

  pickCustomer(option: CustomerOption | null): void {
    this.customer.set(option);
    this.customerTerm.set('');
    this.customerOptions.set([]);
    this.customerSearched.set(false);
  }

  getTypeLabel = getActivityTypeLabel;
  getStatusLabel = getActivityStatusLabel;
  getOutcomeLabel = getActivityOutcomeLabel;

  /** Tarea queda fuera del alta. Se conserva solo al editar una tarea ya guardada. */
  get activityTypes(): ActivityType[] {
    const types = Object.values(ActivityType);
    if (this.data.activity?.type === ActivityType.TASK) {
      return types;
    }
    return types.filter((type) => type !== ActivityType.TASK);
  }

  /** Misma acción que la palomita de CRM: solo en actividades abiertas. */
  get canMarkCompleted(): boolean {
    const status = this.data.activity?.status;
    return (
      this.isEdit &&
      status !== ActivityStatus.COMPLETED &&
      status !== ActivityStatus.CANCELLED
    );
  }

  close(): void {
    if (!this.saving()) {
      this.dialogRef.close(false);
    }
  }

  markCompleted(): void {
    const activity = this.data.activity;
    if (!this.canMarkCompleted || this.saving() || !activity) {
      return;
    }

    this.saving.set(true);
    this.submitError.set(null);

    this.persist({ status: ActivityStatus.COMPLETED }, activity.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.dialogRef.close(result ?? true);
        },
        error: (error) => {
          this.saving.set(false);
          this.submitError.set(error?.message || 'No se pudo completar la actividad');
        },
      });
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.submitError.set(null);

    const payload = this.buildPayload();
    const request = this.data.crm ? { ...payload, customer_id: this.customer()?.id ?? null } : payload;

    this.persist(request, this.data.activity?.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.dialogRef.close(result);
      },
      error: (error) => {
        this.saving.set(false);
        this.submitError.set(error?.message || 'No se pudo guardar la actividad');
      },
    });
  }

  private persist(
    payload: Partial<CreateActivityRequest> & { customer_id?: number | null },
    activityId?: string,
  ): Observable<unknown> {
    if (this.data.crm) return this.data.crm.save(payload, activityId);
    const customerId = this.data.customerId!;
    return activityId
      ? this.activityService.updateActivity(customerId, activityId, payload as UpdateActivityRequest)
      : this.activityService.createActivity(customerId, payload as CreateActivityRequest);
  }

  private patchActivity(activity: CustomerActivity): void {
    this.form.patchValue({
      type: activity.type,
      title: activity.title,
      description: activity.description || '',
      status: activity.status,
      duration_minutes: activity.duration_minutes ?? null,
      outcome: activity.outcome ?? null,
      follow_up_date: activity.follow_up_date ? activity.follow_up_date.slice(0, 10) : null,
      notes: activity.notes || '',
    });
  }

  private buildPayload(): CreateActivityRequest | UpdateActivityRequest {
    const raw = this.form.getRawValue();
    const payload: CreateActivityRequest = {
      type: raw.type,
      status: raw.status,
      title: String(raw.title ?? '').trim(),
      description: String(raw.description ?? '').trim() || undefined,
      notes: String(raw.notes ?? '').trim() || undefined,
    };

    if (raw.duration_minutes != null && raw.duration_minutes !== '') {
      payload.duration_minutes = Number(raw.duration_minutes);
    }
    if (raw.outcome) {
      payload.outcome = raw.outcome;
    }
    if (raw.follow_up_date) {
      payload.follow_up_date = raw.follow_up_date;
    }

    return payload;
  }
}
