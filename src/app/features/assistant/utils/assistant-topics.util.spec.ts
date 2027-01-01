import { ASSISTANT_TOPICS, askPrompt, chartPrompt, formReady } from './assistant-topics.util';

const topic = (id: string) => ASSISTANT_TOPICS.find((item) => item.id === id)!;

describe('assistant-topics.util', () => {
  it('pone el periodo en la pregunta', () => {
    expect(askPrompt(topic('customers').asks![1], 'quarter')).toContain('de los últimos 3 meses');
    for (const item of ASSISTANT_TOPICS) for (const ask of item.asks ?? []) expect(askPrompt(ask, 'month')).not.toContain('{');
  });

  it('solo usa {periodo} en temas que dejan elegirlo', () => {
    for (const item of ASSISTANT_TOPICS) {
      if (!item.periods) expect((item.asks ?? []).some((ask) => ask.prompt.includes('{periodo}'))).toBe(false);
    }
  });

  it('la gráfica por día se junta en rangos largos', () => {
    expect(chartPrompt('orders', 'day', 'week')).toBe('Hazme una gráfica con el número de órdenes por día, de esta semana');
    expect(chartPrompt('total', 'day', 'year')).toContain('por mes');
    expect(chartPrompt('total', 'branch', 'year')).toContain('por sucursal');
  });

  it('pide el archivo y los campos obligatorios', () => {
    const form = topic('whatsapp').form!;
    expect(formReady(form, { to: 'Ana' }, false)).toBe(false);
    expect(formReady(form, { to: '  ' }, true)).toBe(false);
    expect(formReady(form, { to: 'Ana' }, true)).toBe(true);
    expect(form.prompt({ to: 'Ana' })).toContain('Propón un mensaje');
  });
});
