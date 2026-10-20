import { describe, expect, it } from 'vitest';
import type { RelevamientoResumen } from './api-admin';
import {
  FILTROS_INICIALES,
  aplicarFiltros,
  contarFiltrosActivos,
  filtrarListado,
  nrosParaExport,
  parsearSeleccion,
  resumenListado,
  textoResumen,
  type FiltrosListado,
} from './filtros-listado';

const base: FiltrosListado = { ...FILTROS_INICIALES, pagina: 3 };

describe('aplicarFiltros', () => {
  it('cambiar un filtro vuelve a la primera página', () => {
    expect(aplicarFiltros(base, { tipo: 'carie' })).toEqual({ ...base, tipo: 'carie', pagina: 1 });
  });

  it('cambiar la búsqueda o una casilla también vuelve a la primera página', () => {
    expect(aplicarFiltros(base, { search: 'san martin' }).pagina).toBe(1);
    expect(aplicarFiltros(base, { soloPendientes: true }).pagina).toBe(1);
    expect(aplicarFiltros(base, { soloBajas: true }).pagina).toBe(1);
  });

  it('cambiar varios filtros a la vez (el chip "Todos") vuelve a la primera página', () => {
    const r = aplicarFiltros({ ...base, tipo: 'carie', patrimonio: 'patrimonio', soloPendientes: true }, { tipo: 'todos', patrimonio: 'todos', soloPendientes: false });
    expect(r).toEqual({ ...FILTROS_INICIALES, pagina: 1 });
  });

  it('cambiar solo la página conserva los filtros', () => {
    const conFiltro = { ...base, tipo: 'vacancia' };
    expect(aplicarFiltros(conFiltro, { pagina: 4 })).toEqual({ ...conFiltro, pagina: 4 });
  });

  it('una página explícita junto a un filtro se respeta', () => {
    expect(aplicarFiltros(base, { tipo: 'carie', pagina: 2 }).pagina).toBe(2);
  });

  it('no muta los filtros de entrada ni los iniciales', () => {
    const copia = { ...base };
    aplicarFiltros(base, { tipo: 'carie' });
    expect(base).toEqual(copia);
    expect(FILTROS_INICIALES.tipo).toBe('todos');
    expect(FILTROS_INICIALES.pagina).toBe(1);
  });
});

const caso = (id: number, p: Partial<RelevamientoResumen> = {}): RelevamientoResumen => ({
  id,
  nro_relevamiento: id,
  tipo: 'carie',
  nombre: null,
  direccion: `Calle ${id}`,
  distrito: 'CENTRO',
  vecinal: 'Barrio Sur',
  zona_inmobiliaria: '4',
  rou: 'R2a',
  estado_registro: 'carga',
  patrimonio: false,
  pendientes: 0,
  lat: null,
  lng: null,
  actualizado_en: '2026-09-01T00:00:00.000Z',
  ...p,
});

const items = [
  caso(1),
  caso(2, { estado_registro: 'confirmada', tipo: 'vacancia', distrito: 'ESTE' }),
  caso(3, { estado_registro: 'eliminada', pendientes: 0 }),
  caso(4, { patrimonio: true, pendientes: 2 }),
  caso(5, { estado_registro: 'eliminada', direccion: 'San Martín 1234', distrito: 'ESTE' }),
  caso(6, { rou: 'C3' }),
  caso(7, { rou: null }),
];

describe('filtrarListado: las bajas van en una vista aparte', () => {
  it('por defecto no muestra las bajas', () => {
    expect(filtrarListado(items, FILTROS_INICIALES).map((i) => i.id)).toEqual([1, 2, 4, 6, 7]);
  });

  it('"Ver bajas" muestra solo las bajas, sin mezclarlas con los demás', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, soloBajas: true }).map((i) => i.id)).toEqual([3, 5]);
  });

  it('en la vista de bajas los otros filtros siguen valiendo', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, soloBajas: true, distrito: 'este' }).map((i) => i.id)).toEqual([5]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, soloBajas: true, search: 'san mart' }).map((i) => i.id)).toEqual([5]);
  });

  it('combina tipo, patrimonio, pendientes y búsqueda por número', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, tipo: 'vacancia' }).map((i) => i.id)).toEqual([2]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, patrimonio: 'patrimonio' }).map((i) => i.id)).toEqual([4]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, soloPendientes: true }).map((i) => i.id)).toEqual([4]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, search: '2' }).map((i) => i.id)).toEqual([2]);
  });
});

describe('filtrarListado: zonificación ROU', () => {
  it('filtra por el código exacto', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, rou: 'C3' }).map((i) => i.id)).toEqual([6]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, rou: 'R2a' }).map((i) => i.id)).toEqual([1, 2, 4]);
  });

  it('distingue mayúsculas: el código es un identificador, no un nombre', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, rou: 'r2a' })).toEqual([]);
  });

  it('un código sin casos da vacío, y los casos sin ROU solo aparecen con "todos"', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, rou: 'EE' })).toEqual([]);
    expect(filtrarListado(items, FILTROS_INICIALES).map((i) => i.id)).toContain(7);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, rou: 'C3' }).map((i) => i.id)).not.toContain(7);
  });

  it('se combina con los demás filtros', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, rou: 'R2a', tipo: 'vacancia' }).map((i) => i.id)).toEqual([2]);
  });
});

describe('filtrarListado: patrimonio es una marca que se combina con el tipo', () => {
  const marcados = [
    caso(10, { tipo: 'carie', patrimonio: true }),
    caso(11, { tipo: 'vacancia', patrimonio: true }),
    caso(12, { tipo: 'vacancia', patrimonio: false }),
  ];

  it('una vacancia patrimonial sigue siendo vacancia (y aparece también bajo "Patrimonio")', () => {
    expect(filtrarListado(marcados, { ...FILTROS_INICIALES, tipo: 'vacancia' }).map((i) => i.id)).toEqual([11, 12]);
    expect(filtrarListado(marcados, { ...FILTROS_INICIALES, patrimonio: 'patrimonio' }).map((i) => i.id)).toEqual([10, 11]);
  });

  it('tipo y patrimonio combinados: solo las vacancias patrimoniales', () => {
    expect(filtrarListado(marcados, { ...FILTROS_INICIALES, tipo: 'vacancia', patrimonio: 'patrimonio' }).map((i) => i.id)).toEqual([11]);
  });
});

describe('contarFiltrosActivos', () => {
  it('sin filtros es 0, y la búsqueda y la página no cuentan', () => {
    expect(contarFiltrosActivos(FILTROS_INICIALES)).toBe(0);
    expect(contarFiltrosActivos({ ...FILTROS_INICIALES, search: 'abc', pagina: 5 })).toBe(0);
  });

  it('cuenta cada filtro activo una vez', () => {
    expect(contarFiltrosActivos({ ...FILTROS_INICIALES, distrito: 'ESTE', vecinal: 'Barrio Sur', soloPendientes: true })).toBe(3);
    expect(contarFiltrosActivos({ ...FILTROS_INICIALES, tipo: 'vacancia', patrimonio: 'patrimonio', zona: '4', soloBajas: true })).toBe(4);
  });

  it('el ROU cuenta como un filtro más', () => {
    expect(contarFiltrosActivos({ ...FILTROS_INICIALES, rou: 'C3' })).toBe(1);
  });
});

describe('resumen del encabezado', () => {
  it('cuenta sin las bajas y aparte los confirmados', () => {
    expect(resumenListado(items)).toEqual({ total: 5, confirmados: 1 });
    expect(resumenListado([])).toEqual({ total: 0, confirmados: 0 });
  });

  it('una baja confirmada no suma a ninguno', () => {
    expect(resumenListado([caso(9, { estado_registro: 'eliminada' })])).toEqual({ total: 0, confirmados: 0 });
  });

  it('pluraliza: 385 relevamientos · 0 confirmados / 1 relevamiento · 1 confirmado', () => {
    expect(textoResumen({ total: 385, confirmados: 0 })).toEqual({ total: '385 relevamientos', confirmados: '0 confirmados' });
    expect(textoResumen({ total: 1, confirmados: 1 })).toEqual({ total: '1 relevamiento', confirmados: '1 confirmado' });
  });
});

describe('selección múltiple de casos', () => {
  it('lee números, rangos y el formato con ceros, sin repetir y ordenados', () => {
    expect(parsearSeleccion('12, 40-42; #0007 12')).toEqual({ nros: [7, 12, 40, 41, 42], error: null });
    expect(parsearSeleccion('   ')).toEqual({ nros: [], error: null });
  });

  it('avisa lo que no es un número de caso o un rango al revés', () => {
    expect(parsearSeleccion('12, abc').error).toContain('"abc"');
    expect(parsearSeleccion('45-40').error).not.toBeNull();
    expect(parsearSeleccion('0').error).not.toBeNull();
    expect(parsearSeleccion('1-100000').error).not.toBeNull();
  });

  it('muestra solo los elegidos, y con un error de tipeo no filtra', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, seleccion: '1, 4-6' }).map((i) => i.id)).toEqual([1, 4, 6]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, seleccion: '1, x' })).toHaveLength(5);
  });

  it('las bajas elegidas siguen en su vista aparte', () => {
    expect(filtrarListado(items, { ...FILTROS_INICIALES, seleccion: '3, 5' })).toEqual([]);
    expect(filtrarListado(items, { ...FILTROS_INICIALES, seleccion: '3', soloBajas: true }).map((i) => i.id)).toEqual([3]);
  });

  it('cuenta como un filtro activo', () => {
    expect(contarFiltrosActivos({ ...FILTROS_INICIALES, seleccion: '12' })).toBe(1);
  });
});

describe('búsqueda en los otros domicilios', () => {
  it('encuentra el caso por un domicilio adicional', () => {
    const conOtros = [caso(1, { direcciones_adicionales: ['Belgrano 3300'] }), caso(2)];
    expect(filtrarListado(conOtros, { ...FILTROS_INICIALES, search: 'belgrano' }).map((i) => i.id)).toEqual([1]);
  });
});

describe('nrosParaExport', () => {
  it('manda los números de lo que se ve, ordenados', () => {
    expect(nrosParaExport([caso(9), caso(2), caso(5)])).toEqual([2, 5, 9]);
  });

  it('más de 500 casos no entran en `nros`: se exporta todo', () => {
    expect(nrosParaExport(Array.from({ length: 501 }, (_, i) => caso(i + 1)))).toBeNull();
  });
});
