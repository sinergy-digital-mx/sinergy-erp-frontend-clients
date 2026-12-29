import type { AgentChatConfig, AgentSuggestionGroup } from '../../../core/components/agent-chat/agent-chat.model';
import type { AuthService } from '../../../core/services/auth.service';
import { PRICE_UPDATE_PERMISSIONS } from './permissions.config';

/** Agente de IA de precios: la misma conversación en listas, borrador y costos. */
export function priceAgentConfig(auth: AuthService): AgentChatConfig {
  const canUpdate = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.update);
  const canCosts = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.costs);
  const canRead = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.read) || auth.hasPermission(PRICE_UPDATE_PERMISSIONS.viewMenu);
  const groups: AgentSuggestionGroup[] = [];
  if (canRead) {
    groups.push({
      title: 'Un producto',
      icon: 'fi-rr-carrot',
      items: [
        { label: '¿Cómo está el precio de…?', prompt: '¿Cómo está el precio, sus últimas compras y su costo de ' },
        { label: '¿Qué precio me recomiendas para…?', prompt: '¿Qué precio me recomiendas para ' },
      ],
    });
  }
  groups.push({
    title: 'Qué revisar',
    icon: 'fi-rr-chart-line-up',
    items: [
      { label: '¿Qué costos van al alza?' },
      ...(canRead
        ? [
            { label: '¿Qué precios debería cambiar hoy?' },
            { label: '¿Qué vendo al costo o con poca ganancia?' },
            { label: '¿Qué productos no tienen precio?' },
          ]
        : []),
    ],
  });
  const changes = [
    ...(canUpdate ? [{ label: 'Cambiar un precio…', prompt: 'Cambia el precio de ' }] : []),
    ...(canUpdate ? [{ label: 'Poner el precio recomendado a…', prompt: 'Ponle el precio recomendado a ' }] : []),
    ...(canCosts ? [{ label: 'Guardar un costo de Compras…', prompt: 'El costo de compra subió a ' }] : []),
  ];
  if (changes.length) groups.push({ title: 'Actualizar', icon: 'fi-rr-edit', items: changes });
  return {
    key: 'price-updates',
    path: 'tenant/price-updates/agent',
    title: 'Agente de precios',
    subtitle: 'Precios, costos y compras',
    intro: canUpdate
      ? 'Pregunta por un producto o pide un cambio. Te lo muestro antes de guardarlo y entra al borrador; ventas lo usa hasta que publiques.'
      : 'Pregunta por un producto, su costo o sus compras.',
    placeholder: 'Pregunta o pide un cambio…',
    groups,
  };
}
