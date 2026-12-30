/** Tarjeta con un cambio propuesto por un agente de IA. Se guarda solo al confirmarla. */
export interface AgentConfirmCard {
  type: 'confirm';
  kind: string;
  title: string;
  subtitle?: string;
  table?: {
    columns: Array<{ label: string; align?: 'right' }>;
    rows: string[][];
    total?: string[];
  };
  notes?: string[];
  confirm_label: string;
  danger?: boolean;
  payload: Record<string, unknown>;
}

export interface AgentLink {
  type: 'navigate';
  label: string;
  url: string;
}

export interface AgentTurnResponse {
  reply: string;
  actions: Array<AgentConfirmCard | AgentLink>;
}

export interface AgentConfirmResponse {
  message: string;
  link?: AgentLink;
}

export interface AgentSuggestion {
  label: string;
  /** Lo que se manda; sin él se usa `label`. Si termina en espacio, queda en la caja para completarlo. */
  prompt?: string;
}

export interface AgentSuggestionGroup {
  title: string;
  icon: string;
  items: AgentSuggestion[];
}

/** Agente que además pide su propia sesión (contraseña y tiempo límite). */
export interface AgentChatSession {
  /** true = se muestra el bloqueo ([agentLock]) en lugar de la conversación. */
  locked: () => boolean;
  onResponse: (response: unknown) => void;
  /** true = la sesión terminó: el mensaje regresa a la caja y no se pinta como error. */
  onError: (error: unknown) => boolean;
}

/** Lo que cambia entre un agente y otro. */
export interface AgentChatConfig {
  /** Identifica la conversación; una por agente y por razón social, si aplica. */
  key: string;
  /** Ruta base: `{path}/turn` y `{path}/confirm`. */
  path: string;
  title: string;
  /** Qué está viendo: «Central de Verduras · Diciembre 2026». */
  subtitle?: string;
  intro: string;
  placeholder: string;
  groups: AgentSuggestionGroup[];
  /** Datos de la pantalla que acompañan cada mensaje (razón social, mes). */
  scope?: Record<string, string>;
  /** Texto del botón; sin él, «Preguntar a la IA». */
  launcher?: string;
  /** Panel más ancho, para tarjetas con tablas de texto. */
  wide?: boolean;
  session?: AgentChatSession;
}

export interface AgentCardState {
  card: AgentConfirmCard;
  status: 'open' | 'saving' | 'done' | 'dismissed';
  error: string | null;
  result: AgentConfirmResponse | null;
}

export interface AgentMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  html?: string;
  files: string[];
  cards: AgentCardState[];
  links: AgentLink[];
  /** El mensaje no se pudo contestar: se puede reintentar. */
  failed?: boolean;
}

export interface AgentHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * Historial en texto para la IA. Lo que pasó con cada tarjeta va con el siguiente mensaje del usuario,
 * para que «ahora contabilízala» sepa si la anterior se guardó.
 */
export function toAgentHistory(messages: AgentMessage[], next: string): { history: AgentHistoryItem[]; message: string } {
  const history: AgentHistoryItem[] = [];
  let notes: string[] = [];
  const withNotes = (text: string): string => {
    const prefix = notes.length ? `(En pantalla: ${notes.join('; ')})\n` : '';
    notes = [];
    return prefix + text;
  };
  for (const message of messages) {
    if (message.failed) continue;
    if (message.role === 'user') {
      history.push({ role: 'user', text: withNotes(message.text || 'Adjunté un archivo.') });
      continue;
    }
    history.push({ role: 'assistant', text: message.text || 'Preparé una tarjeta para confirmar.' });
    notes = message.cards.map((state) => `«${state.card.title}» ${outcome(state)}`);
  }
  return { history: history.slice(-20), message: withNotes(next) };
}

function outcome(state: AgentCardState): string {
  if (state.status === 'done') return `confirmada: ${state.result?.message ?? 'guardada'}`;
  if (state.status === 'dismissed') return 'descartada por el usuario';
  return state.error ? `falló: ${state.error}` : 'sin confirmar';
}
