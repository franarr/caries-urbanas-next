import { describe, expect, it } from 'vitest';
import { barrasDe, cantidadSobre } from './estadisticas-internas';

describe('barrasDe', () => {
  it('pone nombres legibles y deja "sin dato" al final', () => {
    const barras = barrasDe('por_estado', [
      { clave: 'sin dato', cantidad: 5 },
      { clave: 'carga', cantidad: 20 },
      { clave: 'confirmada', cantidad: 10 },
    ]);
    expect(barras.map((b) => b.etiqueta)).toEqual(['En carga', 'Confirmada', 'Sin dato']);
  });

  it('el ancho es relativo a la barra más larga y el porcentaje, al total', () => {
    const [a, b] = barrasDe('por_tipo', [
      { clave: 'carie', cantidad: 30 },
      { clave: 'vacancia', cantidad: 10 },
    ]);
    expect(a).toMatchObject({ etiqueta: 'Carie urbana', ancho: 100, porcentaje: '75%' });
    expect(b).toMatchObject({ etiqueta: 'Vacancia', ancho: 33, porcentaje: '25%' });
  });

  it('con un máximo, junta el resto en "Otras (N)"', () => {
    const barras = barrasDe(
      'por_vecinal',
      [
        { clave: 'BARRIO SUR', cantidad: 9 },
        { clave: 'CANDIOTI', cantidad: 5 },
        { clave: 'GUADALUPE', cantidad: 3 },
        { clave: 'SAN MARTIN', cantidad: 2 },
      ],
      2,
    );
    expect(barras.map((b) => [b.etiqueta, b.cantidad])).toEqual([
      ['Barrio Sur', 9],
      ['Candioti', 5],
      ['Otras (2)', 5],
    ]);
  });

  it('nombra estados de aportes, categorías de expedientes y campos pendientes', () => {
    expect(barrasDe('aportes_por_estado', [{ clave: 'desestimada', cantidad: 1 }])[0].etiqueta).toBe('Desestimado');
    expect(barrasDe('expedientes_por_categoria', [{ clave: 'edilicio', cantidad: 1 }])[0].etiqueta).toBe('Edilicio');
    expect(barrasDe('pendientes_por_campo', [{ clave: 'padron', cantidad: 1 }])[0].etiqueta).toBe('Padrón municipal');
  });

  it('sin conteos (o todos en cero) no hay barras', () => {
    expect(barrasDe('por_tipo', [])).toEqual([]);
    expect(barrasDe('por_tipo', [{ clave: 'carie', cantidad: 0 }])).toEqual([]);
  });
});

describe('cantidadSobre', () => {
  it('muestra la cantidad y el porcentaje sobre el total', () => {
    expect(cantidadSobre(37, 370)).toBe('37 (10%)');
    expect(cantidadSobre(3, 0)).toBe('3');
  });
});
