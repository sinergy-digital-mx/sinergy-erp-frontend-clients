import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { explain, withInfo } from './glossary.config';

const root = 'src/app/features/general-ledger';
const templates = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.component.html'))
  .map((file) => readFileSync(join(root, file), 'utf8'))
  .join('\n');

describe('glosario de Contabilidad', () => {
  it('explica todos los términos fijos que usan las pantallas', () => {
    const names = [...templates.matchAll(/<app-term-info name="([^"]+)"/g)].map((match) => match[1]);
    expect(names.length).toBeGreaterThan(30);
    expect(names.filter((name) => !explain(name))).toEqual([]);
  });

  it('no explica los nombres propios de la empresa', () => {
    expect(explain('Abarrotes La Palma')).toBeNull();
    expect(explain(' caja ')).toContain('efectivo');
  });

  it('agrega la explicación a los números de arriba', () => {
    const [known, unknown] = withInfo([{ key: 'a', label: 'Activo' }, { key: 'b', label: 'Otro dato' }]);
    expect(known.info).toBeTruthy();
    expect(unknown.info).toBeNull();
  });
});
