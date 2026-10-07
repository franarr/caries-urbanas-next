import { describe, expect, it } from 'vitest';
import { topZonasConOtras } from './estadisticas-publicas';

describe('topZonasConOtras', () => {
  it('sin datos no hay barras', () => {
    expect(topZonasConOtras({})).toEqual([]);
  });

  it('con 5 zonas o menos las muestra todas, de mayor a menor, sin "Otras"', () => {
    const r = topZonasConOtras({ A: 3, B: 9, C: 1 });
    expect(r.map((z) => z.nombre)).toEqual(['B', 'A', 'C']);
  });

  it('con exactamente 5 zonas no agrupa nada', () => {
    const r = topZonasConOtras({ A: 5, B: 4, C: 3, D: 2, E: 1 });
    expect(r).toHaveLength(5);
    expect(r.some((z) => z.zonasAgrupadas)).toBe(false);
  });

  it('con más de 5 deja las 5 con más casos y suma el resto en "Otras"', () => {
    const r = topZonasConOtras({ A: 50, B: 40, C: 30, D: 20, E: 10, F: 4, G: 3, H: 1 });
    expect(r.map((z) => z.nombre)).toEqual(['A', 'B', 'C', 'D', 'E', 'Otras (3)']);
    expect(r[5]).toEqual({ nombre: 'Otras (3)', cantidad: 8, zonasAgrupadas: 3 });
  });

  it('el total se conserva: la suma de las barras es la suma de los casos', () => {
    const conteos = { A: 7, B: 6, C: 5, D: 4, E: 3, F: 2, G: 2, H: 1, I: 1 };
    const total = Object.values(conteos).reduce((s, n) => s + n, 0);
    expect(topZonasConOtras(conteos).reduce((s, z) => s + z.cantidad, 0)).toBe(total);
  });

  it('"Otras" va al final aunque sume más que alguna de las 5', () => {
    const r = topZonasConOtras({ A: 6, B: 5, C: 4, D: 3, E: 2, F: 2, G: 2, H: 2, I: 2 });
    expect(r[r.length - 1].zonasAgrupadas).toBe(4);
    expect(r[r.length - 1].cantidad).toBeGreaterThan(r[4].cantidad);
  });

  it('los empates se ordenan por nombre, así el orden es estable', () => {
    const r = topZonasConOtras({ '0300': 2, '0100': 2, '0200': 2 });
    expect(r.map((z) => z.nombre)).toEqual(['0100', '0200', '0300']);
  });

  it('ignora zonas sin casos', () => {
    expect(topZonasConOtras({ A: 0, B: 2 }).map((z) => z.nombre)).toEqual(['B']);
  });

  it('el máximo es configurable', () => {
    const r = topZonasConOtras({ A: 3, B: 2, C: 1 }, 2);
    expect(r.map((z) => z.nombre)).toEqual(['A', 'B', 'Otras (1)']);
  });
});
