import { describe, expect, it } from 'vitest';
import { colorDePuntos } from './mapa-publico-capas';

describe('colorDePuntos', () => {
  it('usa el color de la variable CSS, sin espacios', () => {
    expect(colorDePuntos('  #B31C20 ')).toBe('#B31C20');
  });

  it('sin variable definida cae en un color con nombre, nunca vacío', () => {
    for (const vacio of [null, undefined, '', '   ']) expect(colorDePuntos(vacio)).toBe('crimson');
  });
});
