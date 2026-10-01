/**
 * Filtros del listado del panel. Viven en `AdminPage` y no en el dashboard,
 * que se desmonta al abrir una ficha: así se conservan al volver.
 */
export interface FiltrosListado {
  search: string;
  distrito: string;
  tipo: string;
  patrimonio: string;
  vecinal: string;
  zona: string;
  soloPendientes: boolean;
  mostrarBajas: boolean;
  pagina: number;
}

export const FILTROS_INICIALES: Readonly<FiltrosListado> = Object.freeze({
  search: '',
  distrito: 'todos',
  tipo: 'todos',
  patrimonio: 'todos',
  vecinal: 'todos',
  zona: 'todos',
  soloPendientes: false,
  mostrarBajas: false,
  pagina: 1,
});

/**
 * Aplica un parche a los filtros. Si el parche cambia un filtro y no trae
 * `pagina`, la paginación vuelve a la primera página; cambiar solo `pagina` la conserva.
 */
export function aplicarFiltros(filtros: FiltrosListado, parche: Partial<FiltrosListado>): FiltrosListado {
  const cambiaFiltro = Object.keys(parche).some((k) => k !== 'pagina');
  return { ...filtros, ...(cambiaFiltro && parche.pagina === undefined && { pagina: 1 }), ...parche };
}
