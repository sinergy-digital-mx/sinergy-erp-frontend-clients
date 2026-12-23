import { formatTime12, parseTimeInput, timeOptions } from './time-input.util';

describe('time-input.util', () => {
  it.each([
    ['10', '10:00'],
    ['10am', '10:00'],
    ['10 AM', '10:00'],
    ['3', '15:00'],
    ['3 am', '03:00'],
    ['12am', '00:00'],
    ['12 pm', '12:00'],
    ['3:30 p.m.', '15:30'],
    ['1430', '14:30'],
    ['07:15', '07:15'],
    ['8', '08:00'],
  ])('entiende «%s»', (raw, expected) => expect(parseTimeInput(raw)).toBe(expected));

  it.each(['', 'x', '25', '10:75', '13pm'])('rechaza «%s»', (raw) => expect(parseTimeInput(raw)).toBeNull());

  it('formatea en 12 horas', () => {
    expect(formatTime12('16:30:00')).toBe('4:30 PM');
    expect(formatTime12('00:05')).toBe('12:05 AM');
    expect(formatTime12(null)).toBe('');
  });

  it('la lista pone primero la hora escrita', () => {
    expect(timeOptions()).toHaveLength(48);
    expect(timeOptions()[0]).toBe('05:00');
    expect(timeOptions('10')).toEqual(['10:00', '10:30', '22:00', '22:30']);
    expect(timeOptions('zzz')).toEqual([]);
  });
});
