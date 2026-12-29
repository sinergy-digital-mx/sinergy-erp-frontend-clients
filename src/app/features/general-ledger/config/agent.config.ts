import type { AgentChatConfig } from '../../../core/components/agent-chat/agent-chat.model';
import type { LedgerFiscal } from '../models/general-ledger.model';
import { periodLabel } from '../utils/ledger-format.util';

/** Agente de IA de Contabilidad para la razón social y el mes abiertos. */
export function ledgerAgentConfig(fiscal: LedgerFiscal, period: string, canCreate: boolean): AgentChatConfig {
  return {
    key: `general-ledger:${fiscal.id}`,
    path: 'tenant/general-ledger/agent',
    title: 'Agente de Contabilidad',
    subtitle: `${fiscal.razon_social} · ${periodLabel(period)}`,
    intro: canCreate
      ? 'Pregunta lo que necesites o pide un cambio. Los cambios te los muestro antes de guardar, y no toco meses cerrados ni ya presentados.'
      : 'Pregunta lo que necesites de tus cuentas, pólizas e impuestos.',
    placeholder: canCreate ? 'Pregunta o pide una póliza…' : 'Pregunta algo…',
    scope: { fiscal_configuration_id: fiscal.id, period },
    groups: [
      {
        title: 'Cómo va el mes',
        icon: 'fi-rr-calendar-check',
        items: [
          { label: '¿Qué me falta para cerrar el mes?' },
          { label: '¿Cuánto voy a pagar de impuestos?' },
          { label: 'Revisa el mes: ¿ves algo raro?' },
        ],
      },
      {
        title: 'Buscar',
        icon: 'fi-rr-search',
        items: [
          { label: 'Movimientos de una cuenta…', prompt: 'Muéstrame los movimientos y el saldo de la cuenta ' },
          { label: 'Todo de un cliente o proveedor…', prompt: 'Dime todo lo que tenemos de ' },
          { label: '¿Por qué cambió la utilidad contra el mes pasado?' },
        ],
      },
      ...(canCreate
        ? [
            {
              title: 'Registrar',
              icon: 'fi-rr-edit',
              items: [
                { label: 'Hacer una póliza…', prompt: 'Haz una póliza de ' },
                { label: 'Cambiar un borrador…', prompt: 'En el borrador de ' },
                { label: 'Arma los borradores del mes' },
                { label: '¿Qué facturas recibidas faltan por registrar?' },
              ],
            },
          ]
        : []),
    ],
  };
}
