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

  it('resuelve el tipo visual: patrimonio gana, vacancia, y carie por defecto', () => {
    expect(tipoVisual('vacancia', true)).toBe('patrimonio');
    expect(tipoVisual('vacancia', false)).toBe('vacancia');
    expect(tipoVisual(undefined, undefined)).toBe('carie');
    expect(colorTipo('patrimonio')).toBe('#0f766e');
  });
});
