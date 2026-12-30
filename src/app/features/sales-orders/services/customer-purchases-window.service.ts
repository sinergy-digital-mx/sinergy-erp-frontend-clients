import { ApplicationRef, ComponentRef, EnvironmentInjector, Injectable, createComponent, inject } from '@angular/core';
import {
  CustomerPurchasesTarget,
  CustomerPurchasesWindowComponent,
} from '../components/customer-purchases-window/customer-purchases-window.component';

interface PictureInPictureApi {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

/**
 * Abre las compras del cliente en una ventanita aparte, siempre encima y con su propia X (Chrome y Edge de
 * escritorio). Donde no existe, flota dentro de la página. Solo hay una: otro producto cambia su contenido.
 */
@Injectable({ providedIn: 'root' })
export class CustomerPurchasesWindowService {
  private readonly app = inject(ApplicationRef);
  private readonly injector = inject(EnvironmentInjector);
  private view: ComponentRef<CustomerPurchasesWindowComponent> | null = null;
  private popup: Window | null = null;
  private opening = false;

  async open(target: CustomerPurchasesTarget): Promise<void> {
    if (this.view) {
      this.view.setInput('target', target);
      return;
    }
    if (this.opening) return;
    this.opening = true;
    try {
      this.popup = await this.requestWindow();
    } finally {
      this.opening = false;
    }
    const view = createComponent(CustomerPurchasesWindowComponent, { environmentInjector: this.injector });
    view.setInput('target', target);
    view.setInput('floating', !this.popup);
    view.instance.closed.subscribe(() => this.close());
    this.app.attachView(view.hostView);
    this.view = view;
    const page = this.popup?.document ?? document;
    if (this.popup) {
      page.title = 'Compras del cliente';
      page.documentElement.style.height = '100%';
      page.body.style.cssText = 'margin:0;height:100%';
      this.popup.addEventListener('pagehide', () => this.close(), { once: true });
    }
    page.body.appendChild(view.location.nativeElement);
  }

  close(): void {
    const { view, popup } = this;
    this.view = null;
    this.popup = null;
    view?.destroy();
    popup?.close();
  }

  private async requestWindow(): Promise<Window | null> {
    const api = (window as Window & { documentPictureInPicture?: PictureInPictureApi }).documentPictureInPicture;
    try {
      return (await api?.requestWindow({ width: 300, height: 390 })) ?? null;
    } catch {
      return null;
    }
  }
}
