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
