import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  OrderConfirmationCompose,
  OrderConfirmationDocument,
  OrderConfirmationPayload,
  OrderConfirmationResult,
} from '../../models/order-confirmation.model';
import { SalesOrderService } from '../../services/sales-order.service';

export interface OrderConfirmationDialogData {
  orderId: string;
  folio: string;
  /** Recién creada: el título lo pregunta y se puede omitir. */
  justCreated?: boolean;
}

export function openOrderConfirmation(dialog: MatDialog, data: OrderConfirmationDialogData): void {
  dialog.open(OrderConfirmationDialogComponent, { width: '480px', maxWidth: '95vw', autoFocus: false, data });
}

/** Confirmación al cliente: foto con el folio y su documento, por WhatsApp, correo o ambos. */
@Component({
  selector: 'app-order-confirmation-dialog',
  standalone: true,
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-confirmation-dialog.component.html',
  styleUrl: './order-confirmation-dialog.component.scss',
})
export class OrderConfirmationDialogComponent {
  readonly data = inject<OrderConfirmationDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OrderConfirmationDialogComponent, boolean>);
  private readonly salesOrders = inject(SalesOrderService);
  private readonly toast = inject(ToastService);

  readonly compose = signal<OrderConfirmationCompose | null>(null);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);

  readonly whatsapp = signal(true);
  readonly destination = signal<'phone' | 'group'>('phone');
  readonly phone = signal('');
  readonly groupId = signal('');
  readonly groups = signal<{ id: string; name: string }[]>([]);
  readonly groupsState = signal<'idle' | 'loading' | 'ready' | string>('idle');
  readonly email = signal(false);
  readonly emailTo = signal('');
  readonly document = signal<OrderConfirmationDocument>('order');
  readonly remember = signal(true);

  readonly canSend = computed(() => {
    if (!this.compose() || this.sending() || (!this.whatsapp() && !this.email())) return false;
    if (this.whatsapp()) {
      const ready = this.destination() === 'group' ? !!this.groupId() : this.phone().replace(/\D/g, '').length >= 10;
      if (!ready) return false;
    }
    return !this.email() || /^\S+@\S+\.\S+$/.test(this.emailTo().trim());
  });

  readonly sendLabel = computed(() => {
    if (this.sending()) return 'Enviando…';
    if (this.whatsapp() && this.email()) return 'Enviar por ambos';
    return this.email() ? 'Enviar por correo' : 'Enviar por WhatsApp';
  });

  constructor() {
    this.salesOrders.getConfirmation(this.data.orderId).subscribe({
      next: (compose) => {
        this.whatsapp.set(compose.whatsapp);
        this.phone.set(compose.phone);
        this.email.set(compose.send_email);
        this.emailTo.set(compose.email);
        this.document.set(compose.documents[0]?.key ?? 'order');
        if (compose.group) {
          this.groups.set([compose.group]);
          this.groupId.set(compose.group.id);
          this.setDestination('group');
        }
        this.compose.set(compose);
      },
      error: (error) => this.error.set(resolveHttpErrorMessage(error, 'No se pudo preparar la confirmación')),
    });
  }

  setDestination(destination: 'phone' | 'group'): void {
    this.destination.set(destination);
    if (destination !== 'group' || this.groupsState() === 'loading' || this.groupsState() === 'ready') return;
    this.groupsState.set('loading');
    this.salesOrders.getConfirmationGroups().subscribe({
      next: (page) => {
        this.groups.set(page.data ?? []);
        if (!this.groups().some((group) => group.id === this.groupId())) this.groupId.set('');
        this.groupsState.set('ready');
      },
      error: (error) => this.groupsState.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los grupos')),
    });
  }

  groupsError(): string | null {
    const state = this.groupsState();
    return state === 'idle' || state === 'loading' || state === 'ready' ? null : state;
  }

  send(): void {
    if (!this.canSend()) return;
    const group = this.groups().find((row) => row.id === this.groupId());
    const payload: OrderConfirmationPayload = { document: this.document(), remember: this.remember() };
    if (this.whatsapp()) {
      payload.whatsapp =
        this.destination() === 'group'
          ? { group_id: this.groupId(), group_name: group?.name }
          : { phone: this.phone().trim() };
    }
    if (this.email()) payload.email = { to: this.emailTo().trim() };
    this.error.set(null);
    this.sending.set(true);
    this.salesOrders.sendConfirmation(this.data.orderId, payload).subscribe({
      next: (result) => this.finish(result),
      error: (error) => {
        this.sending.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo enviar la confirmación'));
      },
    });
  }

  close(): void {
    if (!this.sending()) this.ref.close(false);
  }

  /** Si un canal falla se queda abierta solo con ese, para no repetir el que ya salió. */
  private finish(result: OrderConfirmationResult): void {
    this.sending.set(false);
    const sent: string[] = [];
    const failed: string[] = [];
    if (result.whatsapp) (result.whatsapp.sent ? sent : failed).push('WhatsApp');
    if (result.email) (result.email.sent ? sent : failed).push('correo');
    if (sent.length) this.toast.success(`Confirmación enviada por ${sent.join(' y ')}`);
    if (!failed.length) {
      this.ref.close(true);
      return;
    }
    if (result.whatsapp?.sent) this.whatsapp.set(false);
    if (result.email?.sent) this.email.set(false);
    const reason = (result.whatsapp?.sent === false && result.whatsapp.message) || result.email?.message || '';
    this.error.set(`No salió por ${failed.join(' ni por ')}. ${reason}`.trim());
  }
}
