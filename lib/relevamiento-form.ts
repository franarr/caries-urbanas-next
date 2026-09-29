import type { EditarRelevamientoDto, FichaCompleta } from './api-admin';

/** Valida y arma la lista con el chip nuevo. `{}` significa "nada que agregar" (draft vacío). */
export function validarChip(draft: string, values: string[], maxLen: number, label: string): { next?: string[]; error?: string } {
  const v = draft.trim();
  if (!v) return {};
  if (v.length > maxLen) return { error: `"${v}" supera los ${maxLen} caracteres permitidos para ${label}.` };
  if (values.includes(v)) return { error: `"${v}" ya está en la lista de ${label}.` };
  if (values.length >= 50) return { error: `Ya llegaste al máximo de 50 valores en ${label}.` };
  return { next: [...values, v] };
}

/** Valores actuales del formulario de alta/edición, ya "cerrados" (chips confirmados incluidos). */
export interface RelevamientoFormValues {
  nombre: string;
  direccion: string;
  descripcion: string;
  manzana: string;
  patrimonio: boolean;
  patrimonioTipo: string;
  superficieTerreno: string;
  supConstruida: string;
  planoAnio: string;
  padronesFinal: string[];
  partidasFinal: string[];
}

const numOrNull = (s: string): number | null => (s.trim() === '' ? null : Number(s.trim()));
const setsIguales = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Arma el DTO de PATCH con solo los campos que cambiaron respecto de
 * `initialData` (o, en alta, los que no quedaron vacíos). No valida
 * coordenada ni arma el mensaje "No cambiaste ningún dato": eso vive en el
 * componente. La coherencia patrimonio/patrimonio_tipo (§8.5 de
 * APICARIES.md: patrimonio_tipo ≠ 'ninguno' exige patrimonio: true) se
 * aplica acá vía `patrimonioTipoEfectivo`, para que quede cubierta por test
 * aunque la UI ya la garantice con el onChange de "Patrimonio".
 */
export function detectarCambiosRelevamiento(
  mode: 'add' | 'edit',
  initialData: FichaCompleta | undefined,
  actual: RelevamientoFormValues,
): EditarRelevamientoDto {
  const limpiar = (v: string) => v.trim();
  const campos: EditarRelevamientoDto = {};
  const inicial = {
    nombre: initialData?.nombre ?? '',
    direccion: initialData?.direccion ?? '',
    descripcion: initialData?.descripcion ?? '',
    manzana: initialData?.manzana ?? '',
  };
  const actualLimpio = {
    nombre: limpiar(actual.nombre),
    direccion: limpiar(actual.direccion),
    descripcion: limpiar(actual.descripcion),
    manzana: limpiar(actual.manzana),
  };
  for (const k of ['nombre', 'direccion', 'descripcion', 'manzana'] as const) {
    if (mode === 'add' ? actualLimpio[k] !== '' : actualLimpio[k] !== inicial[k]) {
      campos[k] = actualLimpio[k] === '' ? null : actualLimpio[k];
    }
  }

  if (mode === 'edit') {
    const patrimonioTipoEfectivo = actual.patrimonio ? actual.patrimonioTipo : 'ninguno';
    if (actual.patrimonio !== (initialData?.patrimonio ?? false)) campos.patrimonio = actual.patrimonio;
    if (patrimonioTipoEfectivo !== (initialData?.patrimonio_tipo ?? 'ninguno')) campos.patrimonio_tipo = patrimonioTipoEfectivo;
    if (numOrNull(actual.superficieTerreno) !== numOrNull(initialData?.superficie_terreno_m2 ?? '')) campos.superficie_terreno_m2 = numOrNull(actual.superficieTerreno);
    if (numOrNull(actual.supConstruida) !== numOrNull(initialData?.sup_construida_m2 ?? '')) campos.sup_construida_m2 = numOrNull(actual.supConstruida);
    if (numOrNull(actual.planoAnio) !== (initialData?.plano_registrado_anio ?? null)) campos.plano_registrado_anio = numOrNull(actual.planoAnio);
    if (!setsIguales(actual.padronesFinal, initialData?.padrones ?? [])) campos.padrones = actual.padronesFinal;
    if (!setsIguales(actual.partidasFinal, initialData?.partidas ?? [])) campos.partidas = actual.partidasFinal;
  }

  return campos;
}
