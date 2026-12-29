import { AgentCardState, AgentMessage, toAgentHistory } from './agent-chat.model';

const card = (changes: Partial<AgentCardState>): AgentCardState => ({
  card: { type: 'confirm', kind: 'save_entry', title: 'Nueva póliza', confirm_label: 'Guardar', payload: {} },
  status: 'open',
  error: null,
  result: null,
  ...changes,
});
const message = (changes: Partial<AgentMessage>): AgentMessage => ({
  id: 1,
  role: 'user',
  text: '',
  files: [],
  cards: [],
  links: [],
  ...changes,
});

describe('toAgentHistory', () => {
  it('cuenta en el siguiente mensaje qué pasó con la tarjeta', () => {
    const list = [
      message({ text: 'registra la renta' }),
      message({ role: 'assistant', cards: [card({ status: 'done', result: { message: 'Póliza guardada' } })] }),
    ];
    const { history, message: next } = toAgentHistory(list, 'contabilízala');
    expect(history).toEqual([
      { role: 'user', text: 'registra la renta' },
      { role: 'assistant', text: 'Preparé una tarjeta para confirmar.' },
    ]);
    expect(next).toBe('(En pantalla: «Nueva póliza» confirmada: Póliza guardada)\ncontabilízala');
  });

  it('distingue descartada, fallida y sin confirmar', () => {
    const next = (state: Partial<AgentCardState>) =>
      toAgentHistory([message({ role: 'assistant', cards: [card(state)] })], 'x').message;
    expect(next({ status: 'dismissed' })).toContain('descartada');
    expect(next({ error: 'mes cerrado' })).toContain('falló: mes cerrado');
    expect(next({})).toContain('sin confirmar');
  });

  it('omite las respuestas fallidas', () => {
    expect(toAgentHistory([message({ role: 'assistant', text: 'error', failed: true })], 'hola')).toEqual({
      history: [],
      message: 'hola',
    });
  });
});
