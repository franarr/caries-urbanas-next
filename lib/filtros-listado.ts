import type { RelevamientoResumen } from './api-admin';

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
  /** Código ROU (`R2a`), no un id (§8.1). */
  rou: string;
  soloPendientes: boolean;
  /** Vista aparte: solo las bajas. Sin esto, las bajas no aparecen en el listado. */
  soloBajas: boolean;
  pagina: number;
}

export const FILTROS_INICIALES: Readonly<FiltrosListado> = Object.freeze({
  search: '',
  distrito: 'todos',
  tipo: 'todos',
  patrimonio: 'todos',
  vecinal: 'todos',
  zona: 'todos',
  rou: 'todos',
  soloPendientes: false,
  soloBajas: false,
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

const esBaja = (i: RelevamientoResumen) => i.estado_registro === 'eliminada';

/** El listado trae las bajas (§8.1): este es el conjunto "vivo", sobre el que se cuenta y se filtra. */
export const sinBajas = (items: readonly RelevamientoResumen[]) => items.filter((i) => !esBaja(i));

/**
 * Casos que se muestran según los filtros. Las bajas van en una vista aparte: con `soloBajas`
 * se ve únicamente eso (y los demás filtros siguen valiendo); sin él, nunca se mezclan.
 */
export function filtrarListado(items: readonly RelevamientoResumen[], f: FiltrosListado): RelevamientoResumen[] {
  const q = f.search.trim().toLowerCase();
  return items.filter((item) => {
    if (esBaja(item) !== f.soloBajas) return false;
    if (q) {
      const direccion = (item.direccion || item.nombre || '').toLowerCase();
      if (!direccion.includes(q) && !String(item.nro_relevamiento).includes(q)) return false;
    }
    if (f.distrito !== 'todos' && (item.distrito || '').toLowerCase() !== f.distrito.toLowerCase()) return false;
    if (f.tipo !== 'todos' && (item.tipo || 'carie') !== f.tipo) return false;
    if (f.patrimonio === 'patrimonio' && !item.patrimonio) return false;
    if (f.vecinal !== 'todos' && (item.vecinal || '') !== f.vecinal) return false;
    if (f.zona !== 'todos' && (item.zona_inmobiliaria || '') !== f.zona) return false;
    if (f.rou !== 'todos' && (item.rou || '') !== f.rou) return false;
    if (f.soloPendientes && !(item.pendientes > 0)) return false;
    return true;
  });
}

/** Cuántos filtros hay activos (el indicador del botón "Filtros" en mobile). La búsqueda y la página no cuentan. */
export function contarFiltrosActivos(f: FiltrosListado): number {
  return [
    f.distrito !== 'todos',
    f.vecinal !== 'todos',
    f.zona !== 'todos',
    f.rou !== 'todos',
    f.tipo !== 'todos',
    f.patrimonio !== 'todos',
    f.soloPendientes,
    f.soloBajas,
  ].filter(Boolean).length;
}

/** Totales del encabezado: sobre los relevamientos vivos (sin bajas). */
export function resumenListado(items: readonly RelevamientoResumen[]): { total: number; confirmados: number } {
  const vivos = sinBajas(items);
  return { total: vivos.length, confirmados: vivos.filter((i) => i.estado_registro === 'confirmada').length };
}

/** "385 relevamientos" / "1 relevamiento" y "0 confirmados" / "1 confirmado". */
export function textoResumen({ total, confirmados }: { total: number; confirmados: number }): { total: string; confirmados: string } {
  return {
    total: `${total} ${total === 1 ? 'relevamiento' : 'relevamientos'}`,
    confirmados: `${confirmados} ${confirmados === 1 ? 'confirmado' : 'confirmados'}`,
  };
}
