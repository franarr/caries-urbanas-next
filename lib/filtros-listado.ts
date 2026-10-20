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
  /** Selección múltiple: números de caso tal como se escriben ("12, 40-45, 431"). Vacío = sin selección. */
  seleccion: string;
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
  seleccion: '',
  pagina: 1,
});

/** Tope de números por selección: es el máximo que acepta el backend en `nros` (§8.1), así la exportación cubre la selección entera. */
export const MAX_SELECCION = 500;

/** Rango más largo que se expande ("1-500"): evita que un typo como "1-99999" arme una lista enorme. */
const MAX_RANGO = MAX_SELECCION;

export type ResultadoSeleccion = { nros: number[]; error: null } | { nros: null; error: string };

/**
 * Lee la selección múltiple: números de caso separados por coma, espacio o punto y coma, y rangos con
 * guion ("40-45"). Acepta el formato con ceros del panel ("#0012"). Devuelve los números sin repetir y
 * ordenados; vacío = sin selección.
 */
export function parsearSeleccion(texto: string): ResultadoSeleccion {
  const partes = texto.split(/[\s,;]+/).map((p) => p.replace(/#/g, '')).filter(Boolean);
  const nros = new Set<number>();
  for (const parte of partes) {
    const rango = /^(\d+)-(\d+)$/.exec(parte);
    if (rango) {
      const desde = Number(rango[1]);
      const hasta = Number(rango[2]);
      if (desde < 1 || hasta < desde) return { nros: null, error: `El rango "${parte}" no es válido.` };
      if (hasta - desde + 1 > MAX_RANGO) return { nros: null, error: `El rango "${parte}" es demasiado largo.` };
      for (let n = desde; n <= hasta; n++) nros.add(n);
    } else if (/^\d+$/.test(parte) && Number(parte) >= 1) {
      nros.add(Number(parte));
    } else {
      return { nros: null, error: `"${parte}" no es un número de caso.` };
    }
    if (nros.size > MAX_SELECCION) return { nros: null, error: `La selección admite hasta ${MAX_SELECCION} casos.` };
  }
  return { nros: [...nros].sort((a, b) => a - b), error: null };
}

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
  // Una selección con un error de tipeo no filtra (el campo muestra el error) en lugar de vaciar la lista.
  const seleccion = parsearSeleccion(f.seleccion).nros;
  const elegidos = seleccion && seleccion.length > 0 ? new Set(seleccion) : null;
  return items.filter((item) => {
    if (esBaja(item) !== f.soloBajas) return false;
    if (elegidos && !elegidos.has(item.nro_relevamiento)) return false;
    if (q) {
      // También los otros domicilios del caso (§8.4): una carie puede ocupar varios números de la cuadra.
      const direcciones = [item.direccion || item.nombre || '', ...(item.direcciones_adicionales ?? [])].join('\n').toLowerCase();
      if (!direcciones.includes(q) && !String(item.nro_relevamiento).includes(q)) return false;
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
    f.seleccion.trim() !== '',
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

/**
 * Qué casos pide la exportación (§8.1a): el listado se filtra en el navegador, así que se mandan los números
 * de lo que se está viendo y la planilla coincide exactamente con la pantalla. Más de `MAX_SELECCION` no
 * entran en `nros`: `null` = exportar todo (bajas incluidas; la columna Estado las distingue).
 */
export function nrosParaExport(visibles: readonly RelevamientoResumen[]): number[] | null {
  if (visibles.length > MAX_SELECCION) return null;
  return visibles.map((i) => i.nro_relevamiento).sort((a, b) => a - b);
}
