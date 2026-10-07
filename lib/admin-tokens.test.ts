import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { colorTipo, TOKENS, tipoVisual } from './admin-tokens';

describe('admin-tokens', () => {
  const css = readFileSync(join(__dirname, '..', 'app', 'admin', 'admin.css'), 'utf8');
  const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));

  it.each(Object.entries(TOKENS))('%s coincide con admin.css', (nombre, valor) => {
    const m = root.match(new RegExp(`${nombre}:\\s*(#[0-9a-fA-F]{6})`));
    expect(m?.[1].toLowerCase()).toBe(valor.toLowerCase());
  });

  it('el tipo visual es carie o vacancia: patrimonio no es un tipo', () => {
    expect(tipoVisual('vacancia')).toBe('vacancia');
    expect(tipoVisual('carie')).toBe('carie');
    expect(tipoVisual(undefined)).toBe('carie');
  });

  it('las bajas tienen un gris propio, distinto de los dos tipos', () => {
    expect(colorTipo('baja')).not.toBe(colorTipo('carie'));
    expect(colorTipo('baja')).not.toBe(colorTipo('vacancia'));
  });

  it('el color de patrimonio sigue disponible para el aro', () => {
    expect(colorTipo('patrimonio')).toBe('#0f766e');
    expect(colorTipo('vacancia')).not.toBe(colorTipo('patrimonio'));
  });
});
