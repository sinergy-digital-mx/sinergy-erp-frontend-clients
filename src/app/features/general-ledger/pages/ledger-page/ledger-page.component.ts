import { ChangeDetectionStrategy, Component, ElementRef, OnInit, afterRenderEffect, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AgentChatComponent } from '../../../../core/components/agent-chat/agent-chat.component';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { LedgerStartComponent } from '../../components/ledger-start/ledger-start.component';
import { ledgerAgentConfig } from '../../config/agent.config';
import { LedgerContextService } from '../../services/ledger-context.service';

interface LedgerTab {
  label: string;
  pages: { path: string; label: string }[];
}

/** Contabilidad: encabezado con pestañas y razón social. Cada pestaña es una ruta hija. */
@Component({
  selector: 'app-ledger-page',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, PageHeaderComponent, SpinnerComponent, LedgerStartComponent, AgentChatComponent],
  providers: [LedgerContextService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ledger-page.component.html',
  styleUrl: './ledger-page.component.scss',
})
export class LedgerPageComponent implements OnInit {
  readonly context = inject(LedgerContextService);
  private readonly router = inject(Router);
  /** Cada pestaña agrupa una o varias pantallas; las agrupadas salen como botones debajo. */
  readonly tabs: LedgerTab[] = [
    { label: 'Pólizas', pages: [{ path: 'polizas', label: 'Pólizas' }] },
    { label: 'Facturas recibidas', pages: [{ path: 'facturas-recibidas', label: 'Facturas recibidas' }] },
    { label: 'Bancos', pages: [{ path: 'bancos', label: 'Bancos' }] },
    { label: 'Por pagar', pages: [{ path: 'por-pagar', label: 'Por pagar' }] },
    {
      label: 'IVA',
      pages: [
        { path: 'iva', label: 'IVA del mes' },
        { path: 'devolucion-iva', label: 'Devolución de IVA' },
      ],
    },
    {
      label: 'Reportes',
      pages: [
        { path: 'estado-de-resultados', label: 'Estado de resultados' },
        { path: 'balance-general', label: 'Balance general' },
        { path: 'balanza', label: 'Balanza' },
      ],
    },
    { label: 'Cierre del mes', pages: [{ path: 'cierre', label: 'Cierre del mes' }] },
    { label: 'Cuentas', pages: [{ path: 'cuentas', label: 'Cuentas' }] },
    ...(this.context.canConfigure
      ? [{ label: 'Configuración', pages: [{ path: 'configuracion', label: 'Configuración' }] }]
      : []),
    { label: 'Cómo funciona', pages: [{ path: 'guia', label: 'Cómo funciona' }] },
  ];

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly page = computed(() => this.url().split(/[?#]/)[0].split('/').pop() ?? '');
  readonly tab = computed(() => this.tabs.find((tab) => tab.pages.some((page) => page.path === this.page())) ?? null);

  /** Agente de IA: solo con la contabilidad iniciada. */
  readonly agent = computed(() => {
    const fiscal = this.context.fiscal();
    return this.context.state() === 'ready' && fiscal
      ? ledgerAgentConfig(fiscal, this.context.period(), this.context.canCreate)
      : null;
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // En el celular las pestañas se deslizan: la abierta siempre queda a la vista.
    afterRenderEffect(() => {
      if (this.tab()) host.querySelector('.list-tabs .is-on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }

  ngOnInit(): void {
    this.context.load();
  }
}
