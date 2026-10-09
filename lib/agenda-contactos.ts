import type { AgendaContactosParams, TipoContacto, VinculoContacto } from './api-admin';

/** Lo que escribe la persona en los filtros de la agenda. `'todos'` en vínculo y tipo = sin filtrar. */
export interface FiltrosAgenda {
  q: string;
  nroRelevamiento: string;
  vinculo: VinculoContacto | 'todos';
  tipo: TipoContacto | 'todos';
}

export const FILTROS_AGENDA_VACIOS: FiltrosAgenda = { q: '', nroRelevamiento: '', vinculo: 'todos', tipo: 'todos' };

/** Mínimo de caracteres de `q` que acepta el backend; con menos responde 400. */
export const MIN_BUSQUEDA_AGENDA = 2;

/**
 * Filtros del formulario → query del backend (§8.15). Lo vacío o `'todos'` no se manda. Un `q` de 1 solo
 * carácter o un número de carie que no sea entero positivo son error: se avisa antes de un 400.
 */
export function armarParametrosAgenda(f: FiltrosAgenda): { params: AgendaContactosParams } | { error: string } {
  const params: AgendaContactosParams = {};

  const q = f.q.trim();
  if (q) {
    if ([...q].length < MIN_BUSQUEDA_AGENDA) return { error: `Escribí al menos ${MIN_BUSQUEDA_AGENDA} caracteres para buscar.` };
    params.q = q;
  }

  const nro = f.nroRelevamiento.trim().replace(/^#/, '');
  if (nro) {
    if (!/^\d+$/.test(nro) || Number(nro) < 1) return { error: 'El número de carie tiene que ser un entero positivo.' };
    params.nro_relevamiento = Number(nro);
  }

  if (f.vinculo !== 'todos') params.vinculo = f.vinculo;
  if (f.tipo !== 'todos') params.tipo = f.tipo;
  return { params };
}

/** "#0001": número de carie con ceros a la izquierda, como se ve en el resto del panel. */
export function nroCarieCorto(nro: number): string {
  return `#${String(nro).padStart(4, '0')}`;
}

/**
 * Enlace para un contacto: `tel:` para teléfonos y `mailto:` para emails. Devuelve `null` si el valor no sirve
 * como enlace (domicilio, o un teléfono/email mal escrito): ahí se muestra solo el texto, sin link.
 */
export function enlaceContacto(tipo: string, valor: string): string | null {
  const v = valor.trim();
  if (tipo === 'telefono') {
    const digitos = v.replace(/[^\d+]/g, '');
    return /^\+?\d{6,}$/.test(digitos) ? `tel:${digitos}` : null;
  }
  if (tipo === 'email') {
    return /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(v) ? `mailto:${v}` : null;
  }
  return null;
}

/** Cuántos caracteres de nota caben en dos líneas antes de ofrecer "Ver más". */
export const NOTA_CORTA_MAX = 90;

export function notaEsLarga(nota: string | null | undefined): boolean {
  if (!nota) return false;
  return nota.length > NOTA_CORTA_MAX || nota.split('\n').length > 2;
}

/** Cuántos de los filtros del panel (N° de carie, vínculo, tipo) están aplicados: es el número del botón "Filtros". */
export function contarFiltrosAgendaActivos(p: { nro_relevamiento?: number; vinculo?: string; tipo?: string }): number {
  return [p.nro_relevamiento, p.vinculo, p.tipo].filter((v) => v !== undefined && v !== '').length;
}

/** Enlace al mapa para un domicilio (se abre en otra pestaña). `null` si el valor está vacío. */
export function enlaceMapaDomicilio(valor: string): string | null {
  const v = valor.trim();
  if (!v) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v}, Santa Fe, Argentina`)}`;
}
