/**
 * Lógica pura de la pestaña Titularidad (§8.14). Sin React ni fetch: es lo que
 * se testea en `titularidad.test.ts`. Los porcentajes viajan como string
 * (§3): acá se parsean para comparar, pero nunca se mandan como string.
 */
import {
  FUENTES,
  formatearPorcentaje,
  type EditarPersonaDto,
  type EditarVinculoDto,
  type EstadoSupervivencia,
  type RolTitular,
  type Titular,
  type TipoTitular,
  type TitularidadCalidad,
  type FuenteTitular,
} from './api-admin';

/** Los porcentajes se comparan con 4 decimales, que es la precisión del backend. */
const ESCALA = 10000;
const redondear = (n: number) => Math.round(n * ESCALA) / ESCALA;

/** Padrón y partida a los que corresponde un grupo de vínculos; `null` = sin asignar. */
export interface UnidadVinculo {
  padron: string | null;
  partida: string | null;
}

export interface GrupoTitularidad extends UnidadVinculo {
  fuente: string;
  titulares: Titular[];
}

/** Clave de orden: los grupos asignados primero (por padrón y partida), el "sin asignar" al final. */
const SIN_ASIGNAR = '￿';
const claveUnidad = (g: UnidadVinculo) =>
  g.padron == null && g.partida == null ? SIN_ASIGNAR : `${g.padron ?? SIN_ASIGNAR}|${g.partida ?? SIN_ASIGNAR}`;

/**
 * Agrupa por fuente y, dentro de cada fuente, por padrón y partida: es como valida el 100% el backend
 * (§8.14), porque en una carie con varios inmuebles cada uno tiene sus titulares. Las fuentes van en el
 * orden de `FUENTES` (provincial primero; una desconocida al final, en orden de llegada) y, dentro de
 * cada una, los grupos asignados primero y los "sin asignar" al final. Solo devuelve grupos con titulares.
 */
export function agruparTitularidad(titulares: Titular[]): GrupoTitularidad[] {
  const conocidas: string[] = FUENTES.map((f) => f.valor);
  const grupos: GrupoTitularidad[] = [];
  for (const t of titulares) {
    const padron = t.padron ?? null;
    const partida = t.partida ?? null;
    const g = grupos.find((x) => x.fuente === t.fuente && x.padron === padron && x.partida === partida);
    if (g) g.titulares.push(t);
    else grupos.push({ fuente: t.fuente, padron, partida, titulares: [t] });
  }
  const posicion = (fuente: string) => {
    const i = conocidas.indexOf(fuente);
    return i === -1 ? conocidas.length : i;
  };
  // sort estable: las fuentes desconocidas conservan el orden de llegada.
  return grupos.sort(
    (a, b) => posicion(a.fuente) - posicion(b.fuente) || claveUnidad(a).localeCompare(claveUnidad(b), undefined, { numeric: true }),
  );
}

/** "Padrón 1234 · Partida 10-11-00-…", solo lo asignado, o "Sin padrón ni partida asignados". */
export function etiquetaUnidad({ padron, partida }: UnidadVinculo): string {
  const partes = [padron ? `Padrón ${padron}` : null, partida ? `Partida ${partida}` : null].filter(Boolean);
  return partes.length ? partes.join(' · ') : 'Sin padrón ni partida asignados';
}

/** El diagnóstico del backend que corresponde a un grupo (misma fuente, padrón y partida). */
export function calidadDelGrupo(calidad: TitularidadCalidad[] | undefined, g: GrupoTitularidad): TitularidadCalidad | undefined {
  return calidad?.find((c) => c.fuente === g.fuente && (c.padron ?? null) === g.padron && (c.partida ?? null) === g.partida);
}

/**
 * Vínculos sin padrón ni partida en una carie que tiene más de uno: no se sabe a qué inmueble corresponde
 * el porcentaje. Misma regla que `requiere_asignacion` del backend.
 */
export function requiereAsignacion(unidad: UnidadVinculo, cantidades: { padrones: number; partidas: number }): boolean {
  return unidad.padron == null && unidad.partida == null && (cantidades.padrones > 1 || cantidades.partidas > 1);
}

/**
 * Diagnóstico de un grupo, con la misma forma que `titularidad_calidad` del backend (respaldo para cuando
 * la ficha no lo trae). Como el backend, un único titular sin porcentaje cuenta como 100%.
 */
export function calidadDeGrupo(
  fuente: string,
  titulares: Titular[],
  extra: UnidadVinculo & { requiere_asignacion: boolean } = { padron: null, partida: null, requiere_asignacion: false },
): TitularidadCalidad {
  const unicoSinPorcentaje = titulares.length === 1 && (titulares[0].porcentaje == null || titulares[0].porcentaje === '');
  const suma = unicoSinPorcentaje ? 100 : redondear(titulares.reduce((acc, t) => acc + (Number(t.porcentaje) || 0), 0));
  return {
    fuente,
    ...extra,
    cantidad_titulares: titulares.length,
    suma_porcentaje: suma.toFixed(4),
    suma_valida: Math.abs(suma - 100) <= 0.01,
    porcentajes_validos: titulares.every((t) => t.porcentaje_valido),
  };
}

/** "Sin %" cuando el vínculo no tiene porcentaje; un 0 real se muestra como "0%". */
export function formatearPorcentajeVinculo(valor: string | null | undefined): string {
  if (valor == null || valor === '') return 'Sin %';
  return formatearPorcentaje(valor);
}

/** Un grupo se marca "Revisar" si no suma 100%, tiene porcentajes inválidos o le falta el padrón o la partida. */
export function debeRevisar(
  calidad: Pick<TitularidadCalidad, 'suma_valida' | 'porcentajes_validos'> & { requiere_asignacion?: boolean },
): boolean {
  return !calidad.suma_valida || !calidad.porcentajes_validos || calidad.requiere_asignacion === true;
}

export type ResultadoPorcentaje = { ok: true; valor: number } | { ok: false; error: string };

/** Acepta coma o punto, 0–100 y hasta 4 decimales. */
export function parsePorcentaje(texto: string): ResultadoPorcentaje {
  const limpio = texto.trim().replace(',', '.');
  if (!limpio) return { ok: false, error: 'Ingresá un porcentaje.' };
  if (!/^\d+(\.\d{1,4})?$/.test(limpio)) return { ok: false, error: 'El porcentaje debe ser un número con hasta 4 decimales.' };
  const valor = Number(limpio);
  if (valor < 0 || valor > 100) return { ok: false, error: 'El porcentaje debe estar entre 0 y 100.' };
  return { ok: true, valor };
}

/** CUIT y DNI se guardan solo con dígitos (el backend acepta guiones y puntos). */
export const soloDigitos = (v: string): string => v.replace(/\D/g, '');

/** CUIT vacío es válido (es opcional); si viene, tiene que tener 11 dígitos. */
export function validarCuit(v: string): string | null {
  const d = soloDigitos(v);
  return d === '' || d.length === 11 ? null : 'El CUIT debe tener 11 dígitos.';
}

/** Texto de la pastilla de supervivencia: solo se muestra en los casos que importan. */
export function pastillaSupervivencia(estado: string): string | null {
  if (estado === 'fallecido') return 'Fallecido · sucesión';
  if (estado === 'desconocido') return 'Supervivencia desconocida';
  return null;
}

/** "DNI 123 · CUIT 456", solo el que exista, o "Sin documento". */
export function descripcionDocumento(dni: string | null | undefined, cuit: string | null | undefined): string {
  const partes = [dni ? `DNI ${dni}` : null, cuit ? `CUIT ${cuit}` : null].filter(Boolean);
  return partes.length ? partes.join(' · ') : 'Sin documento';
}

/** Personas distintas de la ficha (una persona puede estar en varias fuentes). */
export function personasDeFicha(titulares: Titular[]): { titular_id: number; nombre: string }[] {
  const vistas = new Map<number, string>();
  for (const t of titulares) if (!vistas.has(t.titular_id)) vistas.set(t.titular_id, t.nombre);
  return [...vistas].map(([titular_id, nombre]) => ({ titular_id, nombre }));
}

// ─── Diff para el PATCH: se manda solo lo que cambió ────
export interface FormVinculo {
  porcentaje: string;
  rol: RolTitular;
  fuente: FuenteTitular;
  /** Código elegido o `''` (sin asignar). Ausente cuando la carie no tiene padrones (o partidas): no se toca. */
  padron?: string;
  partida?: string;
}

export interface DiffVinculo {
  dto: EditarVinculoDto;
  error: string | null;
}

type BaseVinculo = Pick<Titular, 'porcentaje' | 'rol' | 'fuente'> & Partial<UnidadVinculo>;

/** Rol, fuente, padrón y partida: lo que cambió (vaciar el padrón o la partida manda `null`). */
function diffClasificacion(base: BaseVinculo, form: FormVinculo, dto: EditarVinculoDto): void {
  if (form.rol !== base.rol) dto.rol = form.rol;
  if (form.fuente !== base.fuente) dto.fuente = form.fuente;
  if (form.padron !== undefined && (form.padron || null) !== (base.padron ?? null)) dto.padron = form.padron || null;
  if (form.partida !== undefined && (form.partida || null) !== (base.partida ?? null)) dto.partida = form.partida || null;
}

/** Un porcentaje ya cargado no se puede vaciar al editar: el contrato no documenta cómo borrarlo. */
export function diffVinculo(base: BaseVinculo, form: FormVinculo): DiffVinculo {
  const dto: EditarVinculoDto = {};
  const sinPorcentajeCargado = base.porcentaje == null || base.porcentaje === '';
  // Un vínculo sin porcentaje puede seguir sin él: dejarlo vacío no es un cambio ni un error.
  if (sinPorcentajeCargado && form.porcentaje.trim() === '') {
    diffClasificacion(base, form, dto);
    return { dto, error: null };
  }
  const pct = parsePorcentaje(form.porcentaje);
  if (!pct.ok) return { dto, error: pct.error };
  if (sinPorcentajeCargado || redondear(pct.valor) !== redondear(Number(base.porcentaje))) dto.porcentaje = pct.valor;
  diffClasificacion(base, form, dto);
  return { dto, error: null };
}

/**
 * Valor inicial del selector de padrón (o partida) al vincular: con un único código, ese (es lo que el
 * backend asignaría solo); con varios, ninguno, para que se elija a qué inmueble corresponde.
 */
export function unidadInicial(codigos: readonly string[]): string {
  return codigos.length === 1 ? codigos[0] : '';
}

export interface FormPersona {
  nombre: string;
  tipo: TipoTitular;
  dni: string;
  cuit: string;
  domicilio_fiscal: string;
  estado_supervivencia: EstadoSupervivencia;
}

export interface DiffPersona {
  dto: EditarPersonaDto;
  /** Campos que la persona quiso vaciar: se rechazan, el contrato no dice si se puede. */
  vaciados: string[];
}

type BasePersona = Pick<Titular, 'nombre' | 'tipo' | 'dni' | 'cuit' | 'domicilio_fiscal' | 'estado_supervivencia'>;

export function diffPersona(base: BasePersona, form: FormPersona): DiffPersona {
  const dto: EditarPersonaDto = {};
  const vaciados: string[] = [];

  const nombre = form.nombre.trim();
  if (!nombre) vaciados.push('nombre');
  else if (nombre !== base.nombre) dto.nombre = nombre;

  if (form.tipo !== base.tipo) dto.tipo = form.tipo;
  if (form.estado_supervivencia !== base.estado_supervivencia) dto.estado_supervivencia = form.estado_supervivencia;

  const dni = soloDigitos(form.dni);
  if (!dni) { if (base.dni) vaciados.push('dni'); }
  else if (dni !== soloDigitos(base.dni ?? '')) dto.dni = dni;

  const cuit = soloDigitos(form.cuit);
  if (!cuit) { if (base.cuit) vaciados.push('cuit'); }
  else if (cuit !== soloDigitos(base.cuit ?? '')) dto.cuit = cuit;

  const domicilio = form.domicilio_fiscal.trim();
  if (!domicilio) { if (base.domicilio_fiscal) vaciados.push('domicilio fiscal'); }
  else if (domicilio !== (base.domicilio_fiscal ?? '')) dto.domicilio_fiscal = domicilio;

  return { dto, vaciados };
}

/** Normalización que usa el backend para detectar duplicados por nombre (sin acentos ni mayúsculas). */
export function normalizarNombre(nombre: string): string {
  return nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}
