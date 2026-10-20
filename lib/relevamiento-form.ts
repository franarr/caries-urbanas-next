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
  /** Otros domicilios del caso, tal como están en los campos (pueden tener vacíos: se limpian al armar el DTO). */
  direccionesAdicionales: string[];
  descripcion: string;
  manzana: string;
  patrimonio: boolean;
  patrimonioTipo: string;
  superficieTerreno: string;
  supConstruida: string;
  planoAnio: string;
  padronesFinal: string[];
  partidasFinal: string[];
  /** Territorio (§8.5): el id del catálogo como texto (`''` = sin asignar) y el código ROU (`''` = sin ROU). */
  distritoId: string;
  vecinalId: string;
  zonaId: string;
  rou: string;
  /** Si se pide recalcular desde el pin (§8.6), el territorio manual no se manda: el backend lo vuelve a derivar. */
  recalcularTerritorio: boolean;
}

/** Valores iniciales del territorio, tal como los guarda el formulario. */
export function territorioInicial(ficha: FichaCompleta | undefined): Pick<RelevamientoFormValues, 'distritoId' | 'vecinalId' | 'zonaId' | 'rou'> {
  return {
    distritoId: ficha?.distrito_id != null ? String(ficha.distrito_id) : '',
    vecinalId: ficha?.vecinal_id != null ? String(ficha.vecinal_id) : '',
    zonaId: ficha?.zona_inmobiliaria_id != null ? String(ficha.zona_inmobiliaria_id) : '',
    rou: ficha?.rou_codigo ?? '',
  };
}

/** Máximos del backend para los otros domicilios (§8.4). */
export const MAX_DIRECCIONES_ADICIONALES = 20;
export const MAX_LARGO_DIRECCION = 300;

/** Recorta y saca los vacíos y los repetidos (sin distinguir mayúsculas), conservando el orden. */
export function limpiarDirecciones(direcciones: readonly string[]): string[] {
  const vistas = new Set<string>();
  const salida: string[] = [];
  for (const d of direcciones) {
    const v = d.trim();
    if (!v || vistas.has(v.toLowerCase())) continue;
    vistas.add(v.toLowerCase());
    salida.push(v);
  }
  return salida;
}

/** Error para mostrar si la lista no entra en lo que acepta el backend; `null` si está bien. */
export function validarDirecciones(direcciones: readonly string[]): string | null {
  const limpias = limpiarDirecciones(direcciones);
  if (limpias.length > MAX_DIRECCIONES_ADICIONALES) return `Se pueden cargar hasta ${MAX_DIRECCIONES_ADICIONALES} domicilios adicionales.`;
  const largo = limpias.find((d) => d.length > MAX_LARGO_DIRECCION);
  return largo ? `Un domicilio supera los ${MAX_LARGO_DIRECCION} caracteres: "${largo.slice(0, 40)}…".` : null;
}

const numOrNull = (s: string): number | null => (s.trim() === '' ? null : Number(s.trim()));
const textoOrNull = (s: string): string | null => (s.trim() === '' ? null : s.trim());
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

  // Otros domicilios: viaja la lista completa (reemplaza la anterior). El orden importa: es el que se muestra.
  const direcciones = limpiarDirecciones(actual.direccionesAdicionales);
  const direccionesIniciales = initialData?.direcciones_adicionales ?? [];
  const cambiaronDirecciones =
    direcciones.length !== direccionesIniciales.length || direcciones.some((d, i) => d !== direccionesIniciales[i]);
  if (mode === 'add' ? direcciones.length > 0 : cambiaronDirecciones) campos.direcciones_adicionales = direcciones;

  if (mode === 'edit') {
    const patrimonioTipoEfectivo = actual.patrimonio ? actual.patrimonioTipo : 'ninguno';
    if (actual.patrimonio !== (initialData?.patrimonio ?? false)) campos.patrimonio = actual.patrimonio;
    if (patrimonioTipoEfectivo !== (initialData?.patrimonio_tipo ?? 'ninguno')) campos.patrimonio_tipo = patrimonioTipoEfectivo;
    if (numOrNull(actual.superficieTerreno) !== numOrNull(initialData?.superficie_terreno_m2 ?? '')) campos.superficie_terreno_m2 = numOrNull(actual.superficieTerreno);
    if (numOrNull(actual.supConstruida) !== numOrNull(initialData?.sup_construida_m2 ?? '')) campos.sup_construida_m2 = numOrNull(actual.supConstruida);
    if (numOrNull(actual.planoAnio) !== (initialData?.plano_registrado_anio ?? null)) campos.plano_registrado_anio = numOrNull(actual.planoAnio);
    if (!setsIguales(actual.padronesFinal, initialData?.padrones ?? [])) campos.padrones = actual.padronesFinal;
    if (!setsIguales(actual.partidasFinal, initialData?.partidas ?? [])) campos.partidas = actual.partidasFinal;

    // Territorio: solo lo que el usuario cambió. Cualquiera de los cuatro deja `territorio_manual` en la ficha.
    if (!actual.recalcularTerritorio) {
      const t = territorioInicial(initialData);
      if (actual.distritoId !== t.distritoId) campos.distrito_id = numOrNull(actual.distritoId);
      if (actual.vecinalId !== t.vecinalId) campos.vecinal_id = numOrNull(actual.vecinalId);
      if (actual.zonaId !== t.zonaId) campos.zona_inmobiliaria_id = numOrNull(actual.zonaId);
      if (actual.rou !== t.rou) campos.rou = textoOrNull(actual.rou);
    }
  }

  return campos;
}
