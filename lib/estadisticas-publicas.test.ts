import { describe, expect, it } from 'vitest';
import { contarPatrimoniales, contarVacancias, textoActualizado, topZonasConOtras, ultimaActualizacion } from './estadisticas-publicas';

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

describe('textoActualizado', () => {
  const caso = (actualizado_en: string | null | undefined) => ({ properties: { actualizado_en } });

  it('toma la fecha más reciente de todos los casos y la escribe como "mes año"', () => {
    const casos = [caso('2026-06-10T12:00:00.000+00:00'), caso('2026-09-01T18:22:10.481+00:00'), caso('2026-08-20T09:00:00Z')];
    expect(textoActualizado(casos)).toBe('Actualizado: septiembre 2026');
  });

  it('el mes se cuenta en hora argentina: la 01:00 UTC del 1° de octubre aún es septiembre', () => {
    expect(textoActualizado([caso('2026-10-01T01:00:00Z')])).toBe('Actualizado: septiembre 2026');
    expect(textoActualizado([caso('2026-10-01T04:00:00Z')])).toBe('Actualizado: octubre 2026');
  });

  it('ignora los casos sin fecha o con una fecha ilegible', () => {
    const casos = [caso(null), caso(undefined), caso('no es una fecha'), { properties: null }, {}, caso('2026-03-15T10:00:00Z')];
    expect(textoActualizado(casos)).toBe('Actualizado: marzo 2026');
  });

  it('si los datos no traen ninguna fecha, no hay texto', () => {
    expect(textoActualizado([])).toBeNull();
    expect(textoActualizado([caso(null), caso('basura')])).toBeNull();
  });
});

describe('ultimaActualizacion', () => {
  it('devuelve la fecha más reciente como Date', () => {
    const f = ultimaActualizacion([{ properties: { actualizado_en: '2026-01-01T00:00:00Z' } }, { properties: { actualizado_en: '2026-02-01T00:00:00Z' } }]);
    expect(f?.toISOString()).toBe('2026-02-01T00:00:00.000Z');
  });
});

describe('contarVacancias y contarPatrimoniales', () => {
  const casos = [
    { properties: { tipo: 'carie', patrimonio: false } },
    { properties: { tipo: 'vacancia', patrimonio: false } },
    { properties: { tipo: 'vacancia', patrimonio: true } },
    { properties: { tipo: 'carie', patrimonio: true } },
    { properties: { tipo: 'carie' } },
    { properties: null },
    {},
  ];

  it('cuenta las vacancias', () => {
    expect(contarVacancias(casos)).toBe(2);
  });

  it('cuenta los patrimoniales, sea cual sea su tipo', () => {
    expect(contarPatrimoniales(casos)).toBe(2);
  });

  it('una vacancia patrimonial cuenta en las dos tarjetas', () => {
    const uno = [{ properties: { tipo: 'vacancia', patrimonio: true } }];
    expect(contarVacancias(uno)).toBe(1);
    expect(contarPatrimoniales(uno)).toBe(1);
  });

  it('sin casos o sin esos datos, cero', () => {
    expect(contarVacancias([])).toBe(0);
    expect(contarPatrimoniales([{ properties: {} }, {}])).toBe(0);
  });
});
