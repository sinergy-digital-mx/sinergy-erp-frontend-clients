import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AgentChatComponent } from '../../../../core/components/agent-chat/agent-chat.component';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { LedgerStartComponent } from '../../components/ledger-start/ledger-start.component';
import { ledgerAgentConfig } from '../../config/agent.config';
import { LedgerContextService } from '../../services/ledger-context.service';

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
  readonly tabs = [
    { path: 'polizas', label: 'Pólizas' },
    { path: 'facturas-recibidas', label: 'Facturas recibidas' },
    { path: 'cierre', label: 'Cierre del mes' },
    { path: 'estado-de-resultados', label: 'Estado de resultados' },
    { path: 'balance-general', label: 'Balance general' },
    { path: 'balanza', label: 'Balanza' },
    { path: 'iva', label: 'IVA' },
    { path: 'cuentas', label: 'Cuentas' },
    ...(this.context.canConfigure ? [{ path: 'configuracion', label: 'Configuración' }] : []),
    { path: 'guia', label: 'Cómo funciona' },
  ];

  /** Agente de IA: solo con la contabilidad iniciada. */
  readonly agent = computed(() => {
    const fiscal = this.context.fiscal();
    return this.context.state() === 'ready' && fiscal
      ? ledgerAgentConfig(fiscal, this.context.period(), this.context.canCreate)
      : null;
  });

  ngOnInit(): void {
    this.context.load();
  }
}
