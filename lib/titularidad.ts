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

export interface GrupoFuente {
  fuente: string;
  titulares: Titular[];
}

/**
 * Agrupa por fuente en el orden de `FUENTES` (provincial primero). Solo
 * devuelve grupos con titulares; una fuente desconocida va al final, en orden de llegada.
 */
export function agruparPorFuente(titulares: Titular[]): GrupoFuente[] {
  const conocidas: string[] = FUENTES.map((f) => f.valor);
  const grupos: GrupoFuente[] = [];
  for (const t of titulares) {
    const g = grupos.find((x) => x.fuente === t.fuente);
    if (g) g.titulares.push(t);
    else grupos.push({ fuente: t.fuente, titulares: [t] });
  }
  const posicion = (fuente: string) => {
    const i = conocidas.indexOf(fuente);
    return i === -1 ? conocidas.length : i;
  };
  // sort estable: las fuentes desconocidas conservan el orden de llegada.
  return grupos.sort((a, b) => posicion(a.fuente) - posicion(b.fuente));
}

/** Diagnóstico de un grupo, con la misma forma que `titularidad_calidad` del backend. */
export function calidadDeGrupo(fuente: string, titulares: Titular[]): TitularidadCalidad {
  const suma = redondear(titulares.reduce((acc, t) => acc + (Number(t.porcentaje) || 0), 0));
  return {
    fuente,
    cantidad_titulares: titulares.length,
    suma_porcentaje: suma.toFixed(4),
    suma_valida: suma === 100,
    porcentajes_validos: titulares.every((t) => t.porcentaje_valido),
  };
}

/** "Sin %" cuando el vínculo no tiene porcentaje; un 0 real se muestra como "0%". */
export function formatearPorcentajeVinculo(valor: string | null | undefined): string {
  if (valor == null || valor === '') return 'Sin %';
  return formatearPorcentaje(valor);
}

/** Un grupo se marca "Revisar" si no suma 100% o tiene porcentajes inválidos. */
export function debeRevisar(calidad: Pick<TitularidadCalidad, 'suma_valida' | 'porcentajes_validos'>): boolean {
  return !calidad.suma_valida || !calidad.porcentajes_validos;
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
}

export interface DiffVinculo {
  dto: EditarVinculoDto;
  error: string | null;
}

/** Un porcentaje ya cargado no se puede vaciar al editar: el contrato no documenta cómo borrarlo. */
export function diffVinculo(base: Pick<Titular, 'porcentaje' | 'rol' | 'fuente'>, form: FormVinculo): DiffVinculo {
  const dto: EditarVinculoDto = {};
  const sinPorcentajeCargado = base.porcentaje == null || base.porcentaje === '';
  // Un vínculo sin porcentaje puede seguir sin él: dejarlo vacío no es un cambio ni un error.
  if (sinPorcentajeCargado && form.porcentaje.trim() === '') {
    if (form.rol !== base.rol) dto.rol = form.rol;
    if (form.fuente !== base.fuente) dto.fuente = form.fuente;
    return { dto, error: null };
  }
  const pct = parsePorcentaje(form.porcentaje);
  if (!pct.ok) return { dto, error: pct.error };
  if (sinPorcentajeCargado || redondear(pct.valor) !== redondear(Number(base.porcentaje))) dto.porcentaje = pct.valor;
  if (form.rol !== base.rol) dto.rol = form.rol;
  if (form.fuente !== base.fuente) dto.fuente = form.fuente;
  return { dto, error: null };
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
