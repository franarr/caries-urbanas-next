import { describe, expect, it } from 'vitest';
import { FILTROS_INICIALES, aplicarFiltros, type FiltrosListado } from './filtros-listado';

const base: FiltrosListado = { ...FILTROS_INICIALES, pagina: 3 };

describe('aplicarFiltros', () => {
  it('cambiar un filtro vuelve a la primera página', () => {
    expect(aplicarFiltros(base, { tipo: 'carie' })).toEqual({ ...base, tipo: 'carie', pagina: 1 });
  });

  it('cambiar la búsqueda o una casilla también vuelve a la primera página', () => {
    expect(aplicarFiltros(base, { search: 'san martin' }).pagina).toBe(1);
    expect(aplicarFiltros(base, { soloPendientes: true }).pagina).toBe(1);
    expect(aplicarFiltros(base, { mostrarBajas: true }).pagina).toBe(1);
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
