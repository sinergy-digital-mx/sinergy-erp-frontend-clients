import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { SystemBrandService } from '../../../../core/services/system-brand.service';
import { CreateSalesOrderModalComponent } from '../../components/create-sales-order-modal/create-sales-order-modal.component';
import { OrderWindowData, OrderWindowService } from '../../services/order-window.service';

/** Página de la ventana aparte: solo el alta, a pantalla completa. Al guardar o cancelar se cierra. */
@Component({
  selector: 'app-order-window',
  template: `
    @if (missing()) {
      <div class="ow-empty">
        <p>Esta ventana ya no tiene una orden abierta.</p>
        <button type="button" (click)="closeWindow()">Cerrar ventana</button>
      </div>
    }
  `,
  styles: `
    .ow-empty {
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 12px;
      min-height: 100dvh;
      color: #334155;
      font-size: 14px;
    }
    p { margin: 0; }
    button {
      height: 34px;
      padding: 0 14px;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #fff;
      color: #0f172a;
      cursor: pointer;
    }
  `,
})
export class OrderWindowComponent implements OnInit {
  private readonly dialog = inject(MatDialog);
  private readonly windows = inject(OrderWindowService);
  private readonly title = inject(Title);
  private readonly brand = inject(SystemBrandService);
  private readonly id = inject(ActivatedRoute).snapshot.queryParamMap.get('id') ?? '';
  private data: OrderWindowData | null = null;
  private ref: MatDialogRef<CreateSalesOrderModalComponent> | null = null;

  readonly missing = signal(false);

  ngOnInit(): void {
    this.brand.applyForCurrentTenant();
    this.data = this.id ? this.windows.take(this.id) : null;
    if (!this.data) {
      this.missing.set(true);
      return;
    }
    const quotation = this.data['asQuotation'] === true;
    const editing = !!(this.data['editOrderId'] || this.data['quotationId']);
    this.title.setTitle(
      quotation ? (editing ? 'Editar cotización' : 'Crear cotización') : editing ? 'Modificar orden' : 'Crear orden de venta',
    );
    this.ref = this.dialog.open(CreateSalesOrderModalComponent, {
      width: '100vw',
      maxWidth: '100vw',
      height: '100dvh',
      maxHeight: '100dvh',
      hasBackdrop: false,
      disableClose: true,
      // Sin esto el foco cae en la X y un Enter cerraría la ventana.
      autoFocus: 'dialog',
      panelClass: ['create-purchase-order-modal', 'order-window-panel'],
      data: { ...this.data, inWindow: true },
    });
    this.ref.afterClosed().subscribe((result?: { id?: string }) => {
      this.ref = null;
      this.windows.keep(this.id, null);
      if (result) {
        this.windows.announce({
          windowId: this.id,
          kind: quotation ? 'quotation' : 'sales-order',
          recordId: result.id ?? null,
          fromAi: this.data?.draftId === 'ai' || !!this.data?.['aiOrder'],
        });
      }
      // La confirmación al cliente se abre después de guardar: se espera a que termine.
      if (this.dialog.openDialogs.length) this.dialog.afterAllClosed.subscribe(() => this.closeWindow());
      else this.closeWindow();
    });
  }

  /** Recargar no pierde la captura. */
  @HostListener('window:pagehide')
  keepCapture(): void {
    const modal = this.ref?.componentInstance;
    if (this.data && modal?.captureReady) {
      this.windows.keep(this.id, { ...this.data, draftId: modal.currentDraftId, capture: modal.capture() });
    }
  }

  /** La X del navegador no debe tirar la captura sin preguntar. */
  @HostListener('window:beforeunload', ['$event'])
  confirmLeave(event: BeforeUnloadEvent): void {
    if (this.ref?.componentInstance?.hasUnsavedWork()) event.preventDefault();
  }

  closeWindow(): void {
    window.close();
  }
}
