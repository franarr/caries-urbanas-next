/**
 * Navegación del panel `/admin` derivada de la URL:
 *   /admin                                  → listado (en mobile, el mapa)
 *   /admin?vista=lista                      → en mobile, la lista a pantalla completa (`media`: mitad y mitad)
 *   /admin?caso=27                          → ficha del caso 27 (pestaña "datos")
 *   /admin?caso=27&tab=titularidad          → ficha, pestaña Titularidad
 * Sin React ni fetch: es lo que se testea en `admin-nav.test.ts`.
 */

/** `expedientes`: expedientes del Concejo y edilicios (§8.13). */
export type TabFicha = 'datos' | 'titularidad' | 'deudas' | 'expedientes' | 'visitas' | 'fotos';

export const TABS_FICHA: readonly TabFicha[] = ['datos', 'titularidad', 'deudas', 'expedientes', 'visitas', 'fotos'];

/**
 * Interruptor del link "Denuncias" del menú: solo se muestra si `NEXT_PUBLIC_MENU_DENUNCIAS` vale "1".
 * La página `/admin/denuncias` existe siempre; esto solo decide si el menú la ofrece.
 */
export function menuDenunciasActivo(valor: string | null | undefined): boolean {
  return valor === '1';
}

export const MENU_DENUNCIAS = menuDenunciasActivo(process.env.NEXT_PUBLIC_MENU_DENUNCIAS);

/** Clave del cache de la ficha completa (lectura auditada, §2.3 del contrato). */
export const keyFicha = (id: number) => ['admin-ficha', id] as const;

/** Visitas y denuncias de una carie: las comparten sus paneles y la cronología, así se piden una sola vez. */
export const keyVisitasCarie = (id: number) => ['admin-ficha-visitas', id] as const;
export const keyDenunciasCarie = (id: number) => ['admin-ficha-denuncias', id] as const;

/** `?caso=` válido: entero positivo, sin signo ni decimales ni texto de más. Cualquier otra cosa es "sin caso". */
export function parseCasoParam(valor: string | null | undefined): number | null {
  if (!valor || !/^[1-9]\d*$/.test(valor)) return null;
  const id = Number(valor);
  return Number.isSafeInteger(id) ? id : null;
}

/** `?tab=` conocido, o `datos` si falta o no se reconoce. */
export function parseTabParam(valor: string | null | undefined): TabFicha {
  return TABS_FICHA.find((t) => t === valor) ?? 'datos';
}

/** Clave de los conteos internos: los comparten Estadísticas y el aviso de la barra de mobile. */
export const KEY_ESTADISTICAS = ['admin-estadisticas'] as const;

/** Cuánto se ve de la lista sobre el mapa, en mobile. En desktop no cambia nada: están lado a lado. */
export type VistaListado = 'mapa' | 'media' | 'lista';

export function parseVistaParam(valor: string | null | undefined): VistaListado {
  return valor === 'lista' || valor === 'media' ? valor : 'mapa';
}

/** URL del panel. La pestaña solo viaja con un caso, y `datos` (la de por defecto) no se escribe. */
export function urlAdmin({ caso, tab, vista }: { caso?: number | null; tab?: TabFicha; vista?: VistaListado } = {}): string {
  if (caso == null) return vista && vista !== 'mapa' ? `/admin?vista=${vista}` : '/admin';
  return tab && tab !== 'datos' ? `/admin?caso=${caso}&tab=${tab}` : `/admin?caso=${caso}`;
}
