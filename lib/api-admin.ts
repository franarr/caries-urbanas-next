'use client';

/**
 * Cliente HTTP del panel `/admin`. Contrato: `apicaries/APICARIES.md`.
 *
 * Reglas que este módulo respeta y que no hay que romper desde la UI:
 * - Todo va con `Authorization: Bearer <jwt>`; nunca se mezcla con `/public/*`.
 * - `401` limpia la sesión y lanza `SesionVencida`; el redirect lo hace la UI. La sesión se
 *   renueva antes de vencer con `renovarSesion` (§4).
 * - `/completo` es auditado: se pide cuando una persona abre la ficha. Nada
 *   de prefetch, polling ni cache en disco de lo que devuelve.
 */
import { getToken, clearSession, setExpiracion, setToken, setUser, type RolUsuario } from './sesion';

export { getToken, setToken, clearSession, getUser, setUser, getExpiracion, puedeEscribir, useToken, useUsuarioSesion } from './sesion';
export type { RolUsuario, UsuarioSesion } from './sesion';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://cariesbackend-production.up.railway.app/api';

// ─── Errores tipados ────────────────────────────────────
export class SesionVencida extends Error {
  constructor() { super('Sesión vencida'); this.name = 'SesionVencida'; }
}

export class ErrorApi extends Error {
  status: number;
  detalles: string[];
  /** Solo en el 409 de "esa persona ya existe" (§8.14): el id de la persona existente. */
  titularId?: number;
  constructor(status: number, detalles: string[], titularId?: number) {
    super(detalles.join('. '));
    this.name = 'ErrorApi';
    this.status = status;
    this.detalles = detalles;
    if (titularId !== undefined) this.titularId = titularId;
  }
}

/** Mensaje para mostrar en la UI a partir de cualquier error del cliente. */
export function mensajeDeError(err: unknown): string {
  if (err instanceof SesionVencida) return 'La sesión venció. Volvé a ingresar.';
  if (err instanceof ErrorApi) {
    if (err.status === 403) return 'Tu rol no puede hacer esta operación.';
    if (err.status === 404) return 'El registro no existe.';
    if (err.status === 429) return 'Demasiadas solicitudes. Esperá un momento.';
    // 503 del bucket sin configurar (§8.18): es un estado del entorno y el mensaje del backend lo explica.
    if (err.status === 503 && /almacenamiento/i.test(err.message)) return err.message;
    if (err.status >= 500) return 'Error del servidor. Intentá de nuevo más tarde.';
    return err.detalles.join('. ');
  }
  if (err instanceof TypeError) return 'No se pudo conectar con el servidor.';
  return err instanceof Error ? err.message : 'Error inesperado';
}

// ─── Cliente HTTP genérico ──────────────────────────────
/**
 * Un 401 solo vence la sesión si el token con el que se hizo la petición sigue siendo el de la
 * sesión actual. Si la persona ya volvió a ingresar mientras la petición viajaba, ese 401 es de
 * la sesión anterior y no puede borrar el token nuevo.
 */
export function debeLimpiarSesion(tokenUsado: string | null, tokenActual: string | null): boolean {
  return tokenUsado === tokenActual;
}

/** Arma el `ErrorApi` de una respuesta que no fue ok (el 401 no pasa por acá: lo maneja cada llamador). */
async function errorDeRespuesta(respuesta: Response): Promise<ErrorApi> {
  const cuerpo = await respuesta.json().catch(() => ({}));
  // `message` puede ser string o string[]; `mensaje` aparece en 429 y 500.
  const detalle = cuerpo.message ?? cuerpo.mensaje ?? 'Error inesperado';
  const titularId = typeof cuerpo.titular_id === 'number' ? cuerpo.titular_id : undefined;
  return new ErrorApi(respuesta.status, Array.isArray(detalle) ? detalle : [detalle], titularId);
}

export async function apiAdmin<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const token = getToken();
  const respuesta = await fetch(`${API_URL}${ruta}`, {
    ...opciones,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opciones.headers,
    },
  });

  if (respuesta.status === 401) {
    if (debeLimpiarSesion(token, getToken())) clearSession();
    throw new SesionVencida();
  }

  if (!respuesta.ok) throw await errorDeRespuesta(respuesta);

  if (respuesta.status === 204) return undefined as T;
  return respuesta.json() as Promise<T>;
}

// ─── Valores válidos (§9 del contrato) ──────────────────
export type EstadoRegistro = 'carga' | 'en_revision' | 'confirmada' | 'eliminada';
export type MotivoBaja = 'no_es_carie' | 'en_transformacion' | 'recuperada' | 'duplicada' | 'otro';

/** Los estados se muestran siempre como pastilla gris neutra (`.pill`): el texto alcanza para distinguirlos. */
export const ESTADOS_REGISTRO: { valor: EstadoRegistro; label: string }[] = [
  { valor: 'carga', label: 'En carga' },
  { valor: 'en_revision', label: 'En revisión' },
  { valor: 'confirmada', label: 'Confirmada' },
  { valor: 'eliminada', label: 'Baja' },
];

export const MOTIVOS_BAJA: { valor: MotivoBaja; label: string }[] = [
  { valor: 'no_es_carie', label: 'No es una carie urbana' },
  { valor: 'en_transformacion', label: 'En transformación' },
  { valor: 'recuperada', label: 'Recuperada' },
  { valor: 'duplicada', label: 'Duplicada' },
  { valor: 'otro', label: 'Otro' },
];

export function estadoInfo(estado: string | null | undefined) {
  return ESTADOS_REGISTRO.find((e) => e.valor === estado) ?? ESTADOS_REGISTRO[0];
}

export function motivoBajaLabel(motivo: string | null | undefined): string {
  return MOTIVOS_BAJA.find((m) => m.valor === motivo)?.label ?? (motivo ?? '');
}

// Caja de Santa Fe que valida el backend (§7.4 / §8.4).
export const CAJA_SANTA_FE = { latMin: -32.5, latMax: -31.0, lngMin: -61.5, lngMax: -60.0 };

export function dentroDeSantaFe(lat: number, lng: number): boolean {
  return lat >= CAJA_SANTA_FE.latMin && lat <= CAJA_SANTA_FE.latMax
    && lng >= CAJA_SANTA_FE.lngMin && lng <= CAJA_SANTA_FE.lngMax;
}

// ─── Auth ───────────────────────────────────────────────
export interface LoginResponse {
  token: string;
  nombre: string;
  rol: RolUsuario;
  /** ISO 8601: cuándo vence el JWT (12 h). Se renueva con `renovarSesion` antes de esa hora (§4). */
  expira_en: string;
}

function guardarSesion(data: LoginResponse) {
  setToken(data.token);
  setUser(data.nombre, data.rol);
  setExpiracion(data.expira_en);
}

/**
 * El login (y el de Google) no usan `apiAdmin`: no mandan `Authorization` (un token viejo no tiene que
 * intervenir) y su 401 no es una sesión vencida sino credenciales incorrectas o una cuenta sin acceso (§4).
 */
async function pedirSesion(ruta: string, cuerpo: unknown): Promise<LoginResponse> {
  const respuesta = await fetch(`${API_URL}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!respuesta.ok) throw await errorDeRespuesta(respuesta);
  const data = (await respuesta.json()) as LoginResponse;
  guardarSesion(data);
  return data;
}

export function login(email: string, contrasena: string): Promise<LoginResponse> {
  return pedirSesion('/admin/auth/login', { email, contrasena });
}

/**
 * "Continuar con Google": el ID token lo obtiene el frontend (Google Identity Services) y el backend
 * lo valida. Solo entran cuentas ya cargadas en el panel; cualquier otro caso es 401 (§4). Sin
 * `GOOGLE_CLIENT_ID` en el backend responde 404.
 */
export function loginConGoogle(idToken: string): Promise<LoginResponse> {
  return pedirSesion('/admin/auth/google', { id_token: idToken });
}

let renovacionEnCurso: Promise<LoginResponse> | null = null;

/**
 * Pide un token nuevo mientras el actual siga vigente (§4). Si ya venció es 401 y `apiAdmin` limpia la
 * sesión. Las llamadas simultáneas comparten una sola request.
 */
export function renovarSesion(): Promise<LoginResponse> {
  renovacionEnCurso ??= apiAdmin<LoginResponse>('/admin/auth/renovar', { method: 'POST' })
    .then((data) => {
      guardarSesion(data);
      return data;
    })
    .finally(() => {
      renovacionEnCurso = null;
    });
  return renovacionEnCurso;
}

// ─── Catálogos ──────────────────────────────────────────
export interface CatalogoItem { id: number; nombre: string; }
export interface Catalogos {
  tipos_relevamiento: CatalogoItem[];
  distritos: CatalogoItem[];
  vecinales: CatalogoItem[];
  zonas_inmobiliarias: CatalogoItem[];
  /** Códigos ROU distintos, ordenados (`R2a`, `C3`…): es el valor del filtro `rou` y del campo `rou` del PATCH (§8.2). */
  rou_codigos: string[];
}

export async function fetchCatalogos(): Promise<Catalogos> {
  return apiAdmin<Catalogos>('/admin/catalogos');
}

// ─── Relevamientos: listado ─────────────────────────────
export interface RelevamientoResumen {
  id: number;
  nro_relevamiento: number;
  tipo: string;
  nombre: string | null;
  direccion: string | null;
  /** Otros domicilios del caso (§8.4). Opcional: un backend anterior a la 0018 no lo manda. */
  direcciones_adicionales?: string[];
  distrito: string | null;
  vecinal: string | null;
  zona_inmobiliaria: string | null;
  /** Código ROU (`R2a`); `null` si no se pudo derivar. */
  rou: string | null;
  estado_registro: string;
  patrimonio: boolean;
  pendientes: number;
  lat: number | null;
  lng: number | null;
  actualizado_en: string;
}

export interface ListadoResponse {
  total: number;
  pagina: number;
  tamanio: number;
  items: RelevamientoResumen[];
}

export interface ListadoParams {
  pagina?: number;
  tamanio?: number;
  estado?: string;
  tipo?: string;
  distrito_id?: number | null;
  q?: string;
}

export async function fetchRelevamientos(params: ListadoParams = {}): Promise<ListadoResponse> {

  const query = new URLSearchParams();
  if (params.pagina) query.set('pagina', String(params.pagina));
  if (params.tamanio) query.set('tamanio', String(params.tamanio));
  if (params.estado) query.set('estado', params.estado);
  if (params.tipo) query.set('tipo', params.tipo);
  if (params.distrito_id) query.set('distrito_id', String(params.distrito_id));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return apiAdmin<ListadoResponse>(`/admin/relevamientos${qs ? `?${qs}` : ''}`);
}

// ─── Exportación del listado (§8.1a) ────────────────────
export type FormatoExport = 'xlsx' | 'csv';

/**
 * Descarga la planilla del listado. Lleva el JWT, así que no sirve un `<a href>`: se pide con `fetch`,
 * se arma un Blob y se descarga con un link temporal. `nros` acota a esos casos (máximo 500, §8.1);
 * sin `nros` trae todos, bajas incluidas (la columna Estado las distingue).
 *
 * Sin datos restringidos: ni titulares, ni contactos, ni montos de deuda (decisión del 20/10/2026).
 */
export async function descargarExport(formato: FormatoExport, nros?: readonly number[]): Promise<void> {
  const query = new URLSearchParams({ formato });
  if (nros && nros.length > 0) query.set('nros', nros.join(','));
  const token = getToken();
  const respuesta = await fetch(`${API_URL}/admin/relevamientos/export?${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (respuesta.status === 401) {
    if (debeLimpiarSesion(token, getToken())) clearSession();
    throw new SesionVencida();
  }
  if (!respuesta.ok) throw await errorDeRespuesta(respuesta);

  const blob = await respuesta.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivoExport(respuesta.headers.get('Content-Disposition'), formato);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Se libera después del clic: algunos navegadores todavía están leyendo el Blob en ese momento.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** El nombre que manda el backend (`relevamientos-AAAA-MM-DD.xlsx`) o uno armado con la fecha de hoy. */
export function nombreArchivoExport(contentDisposition: string | null, formato: FormatoExport, hoy = new Date()): string {
  const nombre = /filename="?([^";]+)"?/i.exec(contentDisposition ?? '')?.[1]?.trim();
  if (nombre && /^[\w.-]+$/.test(nombre)) return nombre;
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  return `relevamientos-${fecha}.${formato}`;
}

// ─── Estadísticas internas (§8.1c) ──────────────────────
export interface ConteoEstadistica {
  /** Valor del eje (`carie`, `CENTRO`, `carga`…); una clave nula llega como "sin dato". */
  clave: string;
  cantidad: number;
}

export interface EstadisticasInternas {
  generado_en: string;
  totales: {
    vigentes: number;
    confirmadas: number;
    bajas: number;
    patrimoniales: number;
    pin_verificado: number;
    sin_coordenada: number;
    con_pendientes: number;
    con_expediente: number;
    con_fotos: number;
    titularidad_a_revisar: number;
    altas_ultimos_30_dias: number;
    aportes_sin_revisar: number;
  };
  por_tipo: ConteoEstadistica[];
  por_estado: ConteoEstadistica[];
  por_distrito: ConteoEstadistica[];
  por_vecinal: ConteoEstadistica[];
  por_zona_inmobiliaria: ConteoEstadistica[];
  por_proteccion_patrimonial: ConteoEstadistica[];
  pendientes_por_campo: ConteoEstadistica[];
  bajas_por_motivo: ConteoEstadistica[];
  expedientes_por_categoria: ConteoEstadistica[];
  aportes_por_estado: ConteoEstadistica[];
}

/** Cualquier rol. Solo conteos, sin datos personales; a diferencia del mapa público, mira todos los estados. */
export function fetchEstadisticas(): Promise<EstadisticasInternas> {
  return apiAdmin<EstadisticasInternas>('/admin/estadisticas');
}

/**
 * Trae el listado completo paginando de a 100 (el máximo del backend). El
 * panel dibuja mapa y tabla con esto: trae lat/lng, así que no hace falta
 * el geojson público (§8.1). Con 383 casos son 4 requests.
 */
export async function fetchTodosRelevamientos(): Promise<RelevamientoResumen[]> {
  const TAMANIO = 100;
  const primera = await fetchRelevamientos({ pagina: 1, tamanio: TAMANIO });
  const paginas = Math.ceil(primera.total / TAMANIO);
  if (paginas <= 1) return primera.items;

  const resto = await Promise.all(
    Array.from({ length: paginas - 1 }, (_, i) => fetchRelevamientos({ pagina: i + 2, tamanio: TAMANIO })),
  );
  return [...primera.items, ...resto.flatMap((p) => p.items)];
}

// ─── Ficha completa (auditado) ──────────────────────────
export type TipoTitular = 'fisica' | 'juridica' | 'estatal';
export type EstadoSupervivencia = 'en_vida' | 'fallecido' | 'desconocido';
export type RolTitular = 'titular' | 'condomino' | 'sucesion' | 'otro';
export type FuenteTitular = 'provincial_scit' | 'municipal' | 'relevamiento_propio' | 'vecino' | 'otro';
export type VinculoContacto = 'titular' | 'familiar' | 'vecino' | 'vecinal' | 'otro';
export type TipoContacto = 'telefono' | 'email' | 'domicilio';

/** Orden de precedencia de fuentes (§8.3): el registro provincial siempre es el mejor dato. */
export const FUENTES: { valor: FuenteTitular; label: string }[] = [
  { valor: 'provincial_scit', label: 'Registro provincial (SCIT)' },
  { valor: 'municipal', label: 'Registro municipal' },
  { valor: 'relevamiento_propio', label: 'Relevamiento propio' },
  { valor: 'vecino', label: 'Aporte vecinal' },
  { valor: 'otro', label: 'Otra fuente' },
];
export const ROLES_TITULAR: { valor: RolTitular; label: string }[] = [
  { valor: 'titular', label: 'Titular' },
  { valor: 'condomino', label: 'Condómino' },
  { valor: 'sucesion', label: 'Sucesión' },
  { valor: 'otro', label: 'Otro' },
];
export const TIPOS_TITULAR: { valor: TipoTitular; label: string }[] = [
  { valor: 'fisica', label: 'Persona física' },
  { valor: 'juridica', label: 'Persona jurídica' },
  { valor: 'estatal', label: 'Estatal' },
];
export const SUPERVIVENCIAS: { valor: EstadoSupervivencia; label: string }[] = [
  { valor: 'en_vida', label: 'En vida' },
  { valor: 'fallecido', label: 'Fallecido' },
  { valor: 'desconocido', label: 'Desconocida' },
];
export const VINCULOS_CONTACTO: { valor: VinculoContacto; label: string }[] = [
  { valor: 'titular', label: 'Titular' },
  { valor: 'familiar', label: 'Familiar' },
  { valor: 'vecino', label: 'Vecino' },
  { valor: 'vecinal', label: 'Vecinal' },
  { valor: 'otro', label: 'Otro' },
];
export const TIPOS_CONTACTO: { valor: TipoContacto; label: string }[] = [
  { valor: 'telefono', label: 'Teléfono' },
  { valor: 'email', label: 'Email' },
  { valor: 'domicilio', label: 'Domicilio' },
];

/** Label legible de un valor de enum; sin coincidencia devuelve el valor tal cual. */
export function labelDe(lista: { valor: string; label: string }[], valor: string | null | undefined): string {
  return lista.find((x) => x.valor === valor)?.label ?? (valor ?? '');
}

export interface Titular {
  vinculo_id: number;
  titular_id: number;
  nombre: string;
  tipo: string;
  dni: string | null;
  cuit: string | null;
  domicilio_fiscal: string | null;
  estado_supervivencia: string;
  /** null = el vínculo se cargó sin porcentaje (es opcional al vincular). */
  porcentaje: string | null;
  porcentaje_valido: boolean;
  rol: string;
  fuente: string;
  /** Padrón y partida de la carie a los que corresponde el vínculo: el 100% se valida por cada uno, como las deudas. `null` = sin asignar. */
  padron: string | null;
  partida: string | null;
}

export interface Contacto {
  id: number;
  titular_id: number | null;
  nombre: string;
  vinculo: string;
  tipo: string;
  valor: string;
  nota: string | null;
}

export interface HistorialEstado {
  estado: string;
  fecha: string;
  nota: string | null;
  usuario: string;
}

export type CampoPendiente = 'partida' | 'padron' | 'titulares' | 'direccion';
export type EstadoDatoPendiente = 'pendiente' | 'no_aplica' | 'inexistente';

export interface DatoPendiente {
  campo: CampoPendiente;
  estado: EstadoDatoPendiente;
  nota: string | null;
}

/** Los expedientes migrados son del Concejo; los de construcción/documentación son edilicios (§8.13). */
export type CategoriaExpediente = 'concejo' | 'edilicio';

export const CATEGORIAS_EXPEDIENTE: { valor: CategoriaExpediente; label: string }[] = [
  { valor: 'concejo', label: 'Concejo' },
  { valor: 'edilicio', label: 'Edilicio' },
];

export interface Proyecto {
  id: number;
  numero_expediente: string | null;
  titulo: string;
  estado: string;
  numero_resolucion: string | null;
  fecha_presentacion: string | null;
  /** Link al expediente en el SIEM (`http`/`https`); `null` si no se cargó. Solo del panel (§8.13). */
  enlace_siem: string | null;
  /** Opcional: un backend anterior a la 0018 no lo manda (y entonces todos son del Concejo). */
  categoria?: CategoriaExpediente;
}

/** Forma completa de `GET /admin/proyectos` (§8.13): trae además la nota y todas las caries que cubre. */
export interface ProyectoCatalogo extends Proyecto {
  nota: string | null;
  relevamientos: number[];
  actualizado_en: string;
}

/** Un grupo por fuente, padrón y partida (§8.14): el 100% nunca mezcla fuentes ni inmuebles. */
export interface TitularidadCalidad {
  fuente: string;
  padron: string | null;
  partida: string | null;
  cantidad_titulares: number;
  suma_porcentaje: string | null;
  suma_valida: boolean;
  porcentajes_validos: boolean;
  /** Vínculos sin padrón ni partida en una carie que tiene varios: hay que asignarlos. */
  requiere_asignacion: boolean;
}

export interface FichaCompleta {
  id: number;
  nro_relevamiento: number;
  tipo: string;
  nombre: string | null;
  direccion: string | null;
  /** Otros domicilios del caso, además de `direccion` (§8.4). */
  direcciones_adicionales: string[];
  descripcion: string | null;
  distrito: string | null;
  vecinal: string | null;
  zona_inmobiliaria: string | null;
  rou: string | null;
  /** `true` si distrito/vecinal/zona/ROU se corrigieron a mano: mover el pin ya no los recalcula (§8.5). */
  territorio_manual: boolean;
  /** Ids del catálogo (`/admin/catalogos`) y código ROU, para precargar el formulario de edición. */
  distrito_id: number | null;
  vecinal_id: number | null;
  zona_inmobiliaria_id: number | null;
  rou_codigo: string | null;
  patrimonio: boolean;
  patrimonio_tipo: string;
  manzana: string | null;
  superficie_terreno_m2: string | null;
  sup_construida_m2: string | null;
  plano_registrado_anio: number | null;
  estado_registro: string;
  motivo_baja: string | null;
  lat: number | null;
  lng: number | null;
  geo_fuente: string;
  geo_verificado: boolean;
  activo: boolean;
  fichaje: boolean;
  creado_en: string;
  actualizado_en: string;
  padrones: string[];
  partidas: string[];
  proyectos: Proyecto[];
  datos_pendientes: DatoPendiente[];
  historial_estados: HistorialEstado[];
  // Ausentes (no null) cuando el rol es `lectura`. Distinguir con `'titulares' in ficha`.
  titulares?: Titular[];
  contactos?: Contacto[];
  titularidad_calidad?: TitularidadCalidad[];
}

/** Cada llamada escribe una fila de auditoría. Pedirla solo al abrir la ficha. */
export async function fetchFichaCompleta(id: number): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${id}/completo`);
}

/** Convierte la ficha completa al resumen del listado (para refrescar la tabla sin re-pedir todo). */
export function fichaAResumen(f: FichaCompleta): RelevamientoResumen {
  return {
    id: f.id,
    nro_relevamiento: f.nro_relevamiento,
    tipo: f.tipo,
    nombre: f.nombre,
    direccion: f.direccion,
    direcciones_adicionales: f.direcciones_adicionales,
    distrito: f.distrito,
    vecinal: f.vecinal,
    zona_inmobiliaria: f.zona_inmobiliaria,
    rou: f.rou,
    estado_registro: f.estado_registro,
    patrimonio: f.patrimonio,
    pendientes: f.datos_pendientes.filter((d) => d.estado === 'pendiente').length,
    lat: f.lat,
    lng: f.lng,
    actualizado_en: f.actualizado_en,
  };
}

// ─── Relevamientos: escritura (rol admin o tecnico) ─────
export interface CrearRelevamientoDto {
  tipo: string;
  lat: number;
  lng: number;
  nombre?: string;
  direccion?: string;
  /** Hasta 20, de hasta 300 caracteres cada uno. */
  direcciones_adicionales?: string[];
  descripcion?: string;
  manzana?: string;
}

/** Alta mínima: coordenada + tipo. Responde 201 con la ficha completa (§8.4). */
export function crearRelevamiento(dto: CrearRelevamientoDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>('/admin/relevamientos', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

export interface EditarRelevamientoDto {
  nombre?: string | null;
  direccion?: string | null;
  /** Lista completa: reemplaza la anterior (`[]` las borra). */
  direcciones_adicionales?: string[];
  descripcion?: string | null;
  manzana?: string | null;
  patrimonio?: boolean;
  patrimonio_tipo?: string;
  superficie_terreno_m2?: number | null;
  sup_construida_m2?: number | null;
  plano_registrado_anio?: number | null;
  padrones?: string[];
  partidas?: string[];
  /** Territorio a mano (§8.5): ids de `/admin/catalogos`; `null` lo deja sin asignar. Cualquiera de los cuatro activa `territorio_manual`. */
  distrito_id?: number | null;
  vecinal_id?: number | null;
  zona_inmobiliaria_id?: number | null;
  /** Código ROU (`rou_codigos` de `/admin/catalogos`); `null` lo borra. */
  rou?: string | null;
}

/** Campos del DTO editables; mandar solo lo que cambió (§8.5). Padrones/partidas siempre completos si cambiaron. */
export function editarRelevamiento(id: number, dto: EditarRelevamientoDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

/**
 * Corrige el pin; el backend re-deriva distrito, vecinal, zona y ROU (§8.6), salvo que el territorio
 * esté corregido a mano (`territorio_manual`): `recalcular_territorio` fuerza el recálculo y apaga la marca.
 */
export function corregirGeo(id: number, geo: { lat: number; lng: number; recalcular_territorio?: boolean }): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${id}/geo`, {
    method: 'PATCH',
    body: JSON.stringify(geo),
  });
}

export interface CambiarEstadoDto {
  estado: EstadoRegistro;
  motivo_baja?: MotivoBaja;
  nota?: string;
}

/** Ciclo del dato. `motivo_baja` es obligatorio si `estado === 'eliminada'` (§8.7). */
export function cambiarEstado(id: number, dto: CambiarEstadoDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${id}/estado`, {
    method: 'PATCH',
    body: JSON.stringify(dto),
  });
}

export interface MarcarDatoPendienteDto {
  estado: EstadoDatoPendiente;
  nota?: string;
}

/** Marca (o deshace, con `estado: 'pendiente'`) un dato pendiente puntual (§8.12). */
export function marcarDatoPendiente(id: number, campo: CampoPendiente, dto: MarcarDatoPendienteDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${id}/datos-pendientes/${campo}`, {
    method: 'PUT',
    body: JSON.stringify(dto),
  });
}

/**
 * Refresca la matview del heatmap público. Llamar después de un alta, una
 * baja o una corrección de pin, fuera del camino crítico (§8.8). Los
 * errores se ignoran a propósito: no es algo que el usuario pueda resolver.
 */
export function refrescarAgregados(): void {
  void apiAdmin<{ refrescado: boolean }>('/admin/relevamientos/agregados/refrescar', { method: 'POST' })
    .catch(() => undefined);
}

// ─── Proyectos de ordenanza / "expedientes" (§8.13) ─────
/** Cualquier rol. Un proyecto puede cubrir varias caries: `relevamientos` trae sus IDs. Trae las dos categorías. */
export function fetchProyectos(): Promise<ProyectoCatalogo[]> {
  return apiAdmin<ProyectoCatalogo[]>('/admin/proyectos');
}

export function categoriaExpedienteLabel(categoria: string | null | undefined): string {
  return labelDe(CATEGORIAS_EXPEDIENTE, categoria ?? 'concejo');
}

export interface CrearEditarProyectoDto {
  numero_expediente?: string;
  titulo?: string;
  estado?: string;
  numero_resolucion?: string;
  fecha_presentacion?: string;
  nota?: string;
  /** URL `http`/`https` de hasta 500 caracteres; `null` la borra. Otro esquema → 400. */
  enlace_siem?: string | null;
  /** Default `concejo` en el alta; `null` → 400. */
  categoria?: CategoriaExpediente;
}

/** Rol admin o tecnico. `numero_expediente` repetido → 409 (ErrorApi). */
export function crearProyecto(dto: CrearEditarProyectoDto): Promise<ProyectoCatalogo> {
  return apiAdmin<ProyectoCatalogo>('/admin/proyectos', { method: 'POST', body: JSON.stringify(dto) });
}

/** Rol admin o tecnico. Edita el proyecto en sí: si cubre varias caries, el cambio se ve en todas. */
export function editarProyecto(id: number, dto: CrearEditarProyectoDto): Promise<ProyectoCatalogo> {
  return apiAdmin<ProyectoCatalogo>(`/admin/proyectos/${id}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

/** Rol admin o tecnico. Vincular un proyecto existente a esta carie. Ya vinculado → 409. */
export function vincularProyecto(relevamientoId: number, proyectoId: number): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/proyectos`, {
    method: 'POST',
    body: JSON.stringify({ proyecto_id: proyectoId }),
  });
}

/** Rol admin o tecnico. Quita el vínculo; el proyecto sigue existiendo. No vinculado → 404. */
export function desvincularProyecto(relevamientoId: number, proyectoId: number): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/proyectos/${proyectoId}`, { method: 'DELETE' });
}

// ─── Titulares y contactos (§8.14, §8.15) ───────────────
// Todo esto es dato personal: solo admin/tecnico y cada llamada queda en acceso_log.

/** Persona tal como la devuelven la búsqueda y el PATCH de persona. */
export interface PersonaTitular {
  id: number;
  nombre: string;
  tipo: TipoTitular;
  dni: string | null;
  cuit: string | null;
  domicilio_fiscal: string | null;
  estado_supervivencia: EstadoSupervivencia;
  relevamientos: number[];
}

export interface DatosPersonaNueva {
  nombre: string;
  tipo: TipoTitular;
  dni?: string;
  cuit?: string;
  domicilio_fiscal?: string;
  estado_supervivencia?: EstadoSupervivencia;
}

/**
 * Exactamente uno de `titular_id` / `titular`. `fuente` es obligatoria; `rol` default `titular`.
 * `padron` / `partida`: un código de ESTA carie (otro → 400). Ausente, si la carie tiene uno solo se
 * asigna ese; `null` lo deja sin asignar.
 */
export interface VincularTitularDto {
  titular_id?: number;
  titular?: DatosPersonaNueva;
  porcentaje?: number;
  rol?: RolTitular;
  fuente: FuenteTitular;
  padron?: string | null;
  partida?: string | null;
}

/** Al editar no hay asignación automática: `null` quita el padrón o la partida. */
export interface EditarVinculoDto {
  porcentaje?: number;
  rol?: RolTitular;
  fuente?: FuenteTitular;
  padron?: string | null;
  partida?: string | null;
}

export interface EditarPersonaDto {
  nombre?: string;
  tipo?: TipoTitular;
  dni?: string;
  cuit?: string;
  domicilio_fiscal?: string;
  estado_supervivencia?: EstadoSupervivencia;
}

/** O `titular_id` (vinculado a ESTA carie) o `nombre`. En PATCH, `null` borra (salvo `vinculo`). */
export interface CrearContactoDto {
  titular_id?: number;
  nombre?: string;
  vinculo?: VinculoContacto;
  tipo: TipoContacto;
  valor: string;
  nota?: string | null;
}

export interface EditarContactoDto {
  nombre?: string;
  vinculo?: VinculoContacto;
  tipo?: TipoContacto;
  valor?: string;
  nota?: string | null;
}

/**
 * Busca personas ya cargadas (3–100 caracteres). AUDITADO: cada persona devuelta
 * deja una fila en acceso_log. Llamar solo al enviar la búsqueda, nunca por tecla.
 */
export function buscarTitulares(q: string): Promise<PersonaTitular[]> {
  return apiAdmin<PersonaTitular[]>(`/admin/titulares?q=${encodeURIComponent(q)}`);
}

/** 409 con `titularId` = la persona nueva ya existe; 409 sin `titularId` = ya vinculado con ese rol, fuente, padrón y partida. */
export function vincularTitular(relevamientoId: number, dto: VincularTitularDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/titulares`, { method: 'POST', body: JSON.stringify(dto) });
}

export function editarVinculo(relevamientoId: number, vinculoId: number, dto: EditarVinculoDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/titulares/${vinculoId}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

/** Quita el vínculo; la persona y sus contactos quedan. */
export function quitarVinculo(relevamientoId: number, vinculoId: number): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/titulares/${vinculoId}`, { method: 'DELETE' });
}

/** Cambia la persona en TODAS las caries donde figura. Devuelve la persona, no la ficha. */
export function editarPersona(titularId: number, dto: EditarPersonaDto): Promise<PersonaTitular> {
  return apiAdmin<PersonaTitular>(`/admin/titulares/${titularId}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

export function crearContacto(relevamientoId: number, dto: CrearContactoDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/contactos`, { method: 'POST', body: JSON.stringify(dto) });
}

export function editarContacto(relevamientoId: number, contactoId: number, dto: EditarContactoDto): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/contactos/${contactoId}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

/** Borra de verdad; queda registrado en acceso_log. */
export function borrarContacto(relevamientoId: number, contactoId: number): Promise<FichaCompleta> {
  return apiAdmin<FichaCompleta>(`/admin/relevamientos/${relevamientoId}/contactos/${contactoId}`, { method: 'DELETE' });
}

// ─── Denuncias (§8.9-8.11) ───────────────────────────────
// En la interfaz se llaman "aportes" (pedido del equipo, 14/10/2026); la API y el código siguen diciendo denuncias.
export type EstadoDenuncia = 'pendiente' | 'en_curso' | 'resuelta' | 'desestimada';
export type TipoDenuncia = 'baldio' | 'casa_abandonada' | 'ambiental';
export type OrigenDenuncia = 'web' | 'linea_0800';

export interface Denuncia {
  id: number;
  origen: OrigenDenuncia;
  tipo: TipoDenuncia;
  estado: EstadoDenuncia;
  direccion: string | null;
  descripcion: string;
  lat: number | null;
  lng: number | null;
  relevamiento_id: number | null;
  tiene_contacto: boolean;
  /** Cantidad de imágenes registradas; las claves no viajan en el listado (§8.9). */
  cantidad_imagenes: number;
  creado_en: string;
}

export interface DenunciasResponse {
  total: number;
  pagina: number;
  tamanio: number;
  items: Denuncia[];
}

export interface DenunciasParams {
  pagina?: number;
  tamanio?: number;
  estado?: EstadoDenuncia;
  /** Solo las denuncias asociadas a esa carie (pestaña de antecedentes, §8.9). */
  relevamiento_id?: number;
}

/** Las denuncias asociadas a una carie (§8.9 con `relevamiento_id`). */
export function fetchDenunciasDeCarie(relevamientoId: number): Promise<DenunciasResponse> {
  return fetchDenuncias({ relevamiento_id: relevamientoId, tamanio: 100 });
}

/** Cualquier rol autenticado. Ordenadas por fecha descendente (§8.9). */
export async function fetchDenuncias(params: DenunciasParams = {}): Promise<DenunciasResponse> {

  const query = new URLSearchParams();
  if (params.pagina) query.set('pagina', String(params.pagina));
  if (params.tamanio) query.set('tamanio', String(params.tamanio));
  if (params.estado) query.set('estado', params.estado);
  if (params.relevamiento_id) query.set('relevamiento_id', String(params.relevamiento_id));
  const qs = query.toString();
  return apiAdmin<DenunciasResponse>(`/admin/denuncias${qs ? `?${qs}` : ''}`);
}

/**
 * Los labels van en masculino porque en la interfaz es "el aporte". `ayuda` es lo que significa cada estado
 * (el equipo pidió que la lógica quede explicada en la pantalla).
 */
export const ESTADOS_DENUNCIA: { valor: EstadoDenuncia; label: string; ayuda: string }[] = [
  { valor: 'pendiente', label: 'Pendiente', ayuda: 'llegó y nadie lo revisó todavía' },
  { valor: 'en_curso', label: 'En curso', ayuda: 'el equipo lo está verificando' },
  { valor: 'resuelta', label: 'Resuelto', ayuda: 'ya se revisó y se cargó o asoció lo que correspondía' },
  { valor: 'desestimada', label: 'Desestimado', ayuda: 'no corresponde o el contenido es indebido' },
];

export function estadoDenunciaLabel(estado: string): string {
  return ESTADOS_DENUNCIA.find((e) => e.valor === estado)?.label ?? estado;
}

const TIPO_DENUNCIA_LABEL: Record<string, string> = {
  baldio: 'Baldío',
  casa_abandonada: 'Casa abandonada',
  ambiental: 'Ambiental',
};

export function tipoDenunciaLabel(tipo: string): string {
  return TIPO_DENUNCIA_LABEL[tipo] ?? tipo;
}

export const ORIGEN_DENUNCIA_LABEL: Record<string, string> = {
  web: 'Formulario web',
  linea_0800: 'Línea 0800',
};

export interface ModerarDenunciaDto {
  estado?: EstadoDenuncia;
  relevamiento_id?: number;
}

/**
 * Rol admin o tecnico. Asociar una carie a una denuncia es moderación
 * (§8.10). Un `relevamiento_id` inexistente viola una FK y sale `500`:
 * validar contra el listado ya cargado antes de mandar.
 */
export function moderarDenuncia(id: number, dto: ModerarDenunciaDto): Promise<Denuncia> {
  return apiAdmin<Denuncia>(`/admin/denuncias/${id}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

export interface CrearDenunciaDto {
  tipo: TipoDenuncia;
  /** 10–1000 caracteres. */
  descripcion: string;
  direccion?: string;
  /** `lat` y `lng` viajan juntas, dentro de la caja de Santa Fe. Hace falta ubicación: coordenada o dirección. */
  lat?: number;
  lng?: number;
  /** Se guarda pero nunca vuelve en la respuesta (solo `tiene_contacto`). */
  contacto?: string;
  relevamiento_id?: number;
  estado?: EstadoDenuncia;
}

/**
 * Rol admin o tecnico. Alta de una denuncia desde el panel (§8.9). `origen` no se manda: el servidor
 * lo fija en `web`.
 */
export function crearDenuncia(dto: CrearDenunciaDto): Promise<Denuncia> {
  return apiAdmin<Denuncia>('/admin/denuncias', { method: 'POST', body: JSON.stringify(dto) });
}

export interface ContactoDenuncia {
  denuncia_id: number;
  contacto_reportante: string;
}

/**
 * Rol admin o tecnico (`lectura` → 403). Auditado: pedir solo al hacer clic
 * en "ver contacto", nunca al cargar la grilla. No guardar el resultado en
 * estado global ni en localStorage (§8.11).
 */
export function fetchContactoDenuncia(id: number): Promise<ContactoDenuncia> {
  return apiAdmin<ContactoDenuncia>(`/admin/denuncias/${id}/contacto`);
}

// ─── Agenda global de contactos (§8.15) ──────────────────
export interface ContactoAgenda {
  id: number;
  /** Id interno de la carie: sirve para abrir su ficha y para editar o borrar el contacto con las rutas de la carie. */
  relevamiento_id: number;
  nro_relevamiento: number;
  direccion: string | null;
  titular_id: number | null;
  nombre: string;
  vinculo: string;
  tipo: string;
  valor: string;
  nota: string | null;
  actualizado_en: string;
}

export interface AgendaContactosResponse {
  total: number;
  pagina: number;
  tamanio: number;
  items: ContactoAgenda[];
}

export interface AgendaContactosParams {
  /** Número de carie (no el id interno). */
  nro_relevamiento?: number;
  /** Mínimo 2 caracteres: nombre, titular, teléfono, email o nota. */
  q?: string;
  vinculo?: VinculoContacto;
  tipo?: TipoContacto;
  pagina?: number;
  /** Máximo 100 (default 25). */
  tamanio?: number;
}

/**
 * Rol admin o tecnico (`lectura` → 403). **Auditado**: cada respuesta con resultados deja una fila en
 * `acceso_log` por cada par (carie, titular) entregado. Pedir solo cuando la persona busca, nunca en
 * un prefetch ni con polling, y no guardar el resultado fuera de memoria.
 */
export function fetchAgendaContactos(params: AgendaContactosParams = {}): Promise<AgendaContactosResponse> {
  const query = new URLSearchParams();
  if (params.nro_relevamiento) query.set('nro_relevamiento', String(params.nro_relevamiento));
  if (params.q) query.set('q', params.q);
  if (params.vinculo) query.set('vinculo', params.vinculo);
  if (params.tipo) query.set('tipo', params.tipo);
  if (params.pagina) query.set('pagina', String(params.pagina));
  if (params.tamanio) query.set('tamanio', String(params.tamanio));
  const qs = query.toString();
  return apiAdmin<AgendaContactosResponse>(`/admin/contactos${qs ? `?${qs}` : ''}`);
}

// ─── Deudas de una carie (§8.16) ─────────────────────────
export interface DeudaMunicipal {
  padron: string;
  fecha: string | null;
  tgi_mensual: number | null;
  total_tgi: number | null;
  sobretasa_baldio: boolean;
  multa_31bis: number | null;
  deuda_vallas: number | null;
  exento: boolean;
}

export interface TituloEjecutivo {
  /** Es lo que se manda al editar el título (§8.16). */
  id: number;
  padron: string;
  numero: string;
  anio: number | null;
  referencia: string | null;
}

export interface DeudaProvincial {
  partida: string;
  fecha: string | null;
  deuda_api: number | null;
  valuacion: number | null;
  exento: boolean;
}

export interface DeudasCarie {
  municipal: DeudaMunicipal[];
  titulos_ejecutivos: TituloEjecutivo[];
  provincial: DeudaProvincial[];
}

/**
 * Rol admin o tecnico (`lectura` → 403). Auditado: pedir solo al abrir la
 * pestaña de deudas, no al cargar la ficha; no guardar en localStorage.
 */
export function fetchDeudasCarie(relevamientoId: number): Promise<DeudasCarie> {
  return apiAdmin<DeudasCarie>(`/admin/relevamientos/${relevamientoId}/deudas`);
}

/**
 * Escritura de deudas (§8.16): rol admin o tecnico, solo alta y edición (no hay borrado), auditado.
 * El padrón o la partida tienen que estar vinculados a la carie (si no, 400). Todas devuelven el
 * mismo objeto del GET, ya actualizado.
 *
 * En el upsert un campo ausente no se toca y `null` borra ese monto; `exento` no admite `null`.
 */
export interface DeudaMunicipalDto {
  padron: string;
  /** `AAAA-MM-DD`, estricta. */
  fecha: string;
  tgi_mensual?: number | null;
  total_tgi?: number | null;
  sobretasa_baldio?: boolean;
  multa_31bis?: number | null;
  deuda_vallas?: number | null;
  exento?: boolean;
}

export interface DeudaProvincialDto {
  partida: string;
  fecha: string;
  deuda_api?: number | null;
  valuacion?: number | null;
  exento?: boolean;
}

export interface CrearTituloEjecutivoDto {
  padron: string;
  numero?: string;
  anio?: number;
  referencia?: string;
}

export interface EditarTituloEjecutivoDto {
  numero?: string | null;
  anio?: number | null;
  referencia?: string | null;
}

/** Upsert del mes por (padrón, fecha): crea el mes si no existe y lo actualiza si existe. */
export function guardarDeudaMunicipal(relevamientoId: number, dto: DeudaMunicipalDto): Promise<DeudasCarie> {
  return apiAdmin<DeudasCarie>(`/admin/relevamientos/${relevamientoId}/deudas/municipal`, { method: 'PUT', body: JSON.stringify(dto) });
}

/** Upsert del mes por (partida, fecha). */
export function guardarDeudaProvincial(relevamientoId: number, dto: DeudaProvincialDto): Promise<DeudasCarie> {
  return apiAdmin<DeudasCarie>(`/admin/relevamientos/${relevamientoId}/deudas/provincial`, { method: 'PUT', body: JSON.stringify(dto) });
}

export function crearTituloEjecutivo(relevamientoId: number, dto: CrearTituloEjecutivoDto): Promise<DeudasCarie> {
  return apiAdmin<DeudasCarie>(`/admin/relevamientos/${relevamientoId}/deudas/titulos-ejecutivos`, { method: 'POST', body: JSON.stringify(dto) });
}

/** Body vacío → 400; un título que no es de esta carie → 404. */
export function editarTituloEjecutivo(relevamientoId: number, tituloId: number, dto: EditarTituloEjecutivoDto): Promise<DeudasCarie> {
  return apiAdmin<DeudasCarie>(`/admin/relevamientos/${relevamientoId}/deudas/titulos-ejecutivos/${tituloId}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

/** Montos como número (pueden ser `null`); `—` si falta. */
export function formatearMonto(valor: number | null | undefined): string {
  if (valor == null) return '—';
  return valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
}

// ─── Visitas (§8.17) ─────────────────────────────────────
export type TipoVisita = 'coordinada' | 'realizada' | 'no_realizada';

export const TIPOS_VISITA: { valor: TipoVisita; label: string }[] = [
  { valor: 'coordinada', label: 'Coordinada' },
  { valor: 'realizada', label: 'Realizada' },
  { valor: 'no_realizada', label: 'No realizada' },
];

export function tipoVisitaLabel(tipo: string): string {
  return TIPOS_VISITA.find((t) => t.valor === tipo)?.label ?? tipo;
}

export interface Visita {
  id: number;
  relevamiento_id: number;
  tipo: TipoVisita;
  /** DATE `AAAA-MM-DD`; formatear con `formatearFechaDate`. */
  fecha: string | null;
  notas: string | null;
  usuario: string | null;
  creado_en: string;
}

export interface CrearEditarVisitaDto {
  tipo?: TipoVisita;
  fecha?: string | null;
  notas?: string | null;
}

/** Cualquier rol. Más reciente primero; las dadas de baja no aparecen. */
export function fetchVisitasCarie(relevamientoId: number): Promise<Visita[]> {
  return apiAdmin<Visita[]>(`/admin/relevamientos/${relevamientoId}/visitas`);
}

/** Rol admin o tecnico. Solo `tipo` es obligatorio. */
export function crearVisita(relevamientoId: number, dto: CrearEditarVisitaDto & { tipo: TipoVisita }): Promise<Visita> {
  return apiAdmin<Visita>(`/admin/relevamientos/${relevamientoId}/visitas`, { method: 'POST', body: JSON.stringify(dto) });
}

/** Rol admin o tecnico. Campos opcionales; body vacío → 400. */
export function editarVisita(id: number, dto: CrearEditarVisitaDto): Promise<Visita> {
  return apiAdmin<Visita>(`/admin/visitas/${id}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

/** Baja lógica (204 sin cuerpo). */
export function borrarVisita(id: number): Promise<void> {
  return apiAdmin<void>(`/admin/visitas/${id}`, { method: 'DELETE' });
}

// ─── Fotos y documentos (§8.18) ──────────────────────────
export interface MediaCarie {
  id: number;
  relevamiento_id: number;
  visita_id: number | null;
  tipo: 'foto' | 'documento';
  tipo_contenido: string;
  tamano_bytes: number;
  /** DATE `AAAA-MM-DD` de la toma; formatear con `formatearFechaDate`. */
  fecha: string | null;
  descripcion: string | null;
  publica: boolean;
  subida_por: string | null;
  creado_en: string;
  /** URL prefirmada que vence a los 5 minutos: para el `<img src>`, nunca se guarda. */
  url: string;
  url_expira_en: string;
}

export interface PresignRespuesta {
  clave: string;
  url_subida: string;
  metodo: string;
  content_type: string;
  expira_en: string;
  tamano_maximo_bytes: number;
}

export interface RegistrarMediaDto {
  clave: string;
  fecha?: string;
  descripcion?: string;
  visita_id?: number;
  publica?: boolean;
}

export interface EditarMediaDto {
  fecha?: string;
  descripcion?: string | null;
  visita_id?: number | null;
  publica?: boolean;
}

/** Cualquier rol (no hay datos personales). Más reciente primero. Sin bucket configurado devuelve `[]`. */
export function fetchMediaCarie(relevamientoId: number): Promise<MediaCarie[]> {
  return apiAdmin<MediaCarie[]>(`/admin/relevamientos/${relevamientoId}/media`);
}

/** Rol admin o tecnico. Paso 1: URL para subir UN archivo directo al bucket. Destino: una carie **o** una denuncia, solo uno. */
export function pedirPresign(dto: { relevamiento_id?: number; denuncia_id?: number; tipo_contenido: string; tamano_bytes: number }): Promise<PresignRespuesta> {
  return apiAdmin<PresignRespuesta>('/admin/media/presign', { method: 'POST', body: JSON.stringify(dto) });
}

/**
 * Paso 2: `PUT` directo al bucket. No es la API: **no lleva `Authorization`** (rompería la firma) y el
 * `Content-Type` tiene que ser exactamente el del presign.
 */
export async function subirABucket(presign: PresignRespuesta, archivo: Blob): Promise<void> {
  let respuesta: Response;
  try {
    respuesta = await fetch(presign.url_subida, {
      method: presign.metodo,
      headers: { 'Content-Type': presign.content_type },
      body: archivo,
    });
  } catch {
    // El navegador no distingue un bloqueo por CORS de una caída de red: los dos llegan como TypeError.
    throw new Error('No se pudo subir el archivo. Revisá la conexión; si sigue pasando, puede faltar la configuración (CORS) del bucket.');
  }
  if (!respuesta.ok) throw new Error(`No se pudo subir el archivo (el almacenamiento respondió ${respuesta.status}).`);
}

/** Paso 3: el backend verifica el archivo en el bucket y registra la foto. */
export function registrarMedia(relevamientoId: number, dto: RegistrarMediaDto): Promise<MediaCarie> {
  return apiAdmin<MediaCarie>(`/admin/relevamientos/${relevamientoId}/media`, { method: 'POST', body: JSON.stringify(dto) });
}

/** Rol admin o tecnico. Campos opcionales; body vacío → 400. `publica: true` solo en fotos. */
export function editarMedia(id: number, dto: EditarMediaDto): Promise<MediaCarie> {
  return apiAdmin<MediaCarie>(`/admin/media/${id}`, { method: 'PATCH', body: JSON.stringify(dto) });
}

/** Baja lógica (204): sale de la galería y del mapa público; el archivo se conserva en el bucket. */
export function borrarMedia(id: number): Promise<void> {
  return apiAdmin<void>(`/admin/media/${id}`, { method: 'DELETE' });
}

/** Presign → PUT al bucket → registro. La foto nace privada (`publica` queda en `false`). */
export async function subirArchivoCarie(
  relevamientoId: number,
  archivo: File,
  datos: { fecha: string | null; descripcion: string | null; visitaId: number | null },
  onPaso?: (paso: 'subiendo' | 'registrando') => void,
): Promise<MediaCarie> {
  const presign = await pedirPresign({ relevamiento_id: relevamientoId, tipo_contenido: archivo.type, tamano_bytes: archivo.size });
  onPaso?.('subiendo');
  await subirABucket(presign, archivo);
  onPaso?.('registrando');
  return registrarMedia(relevamientoId, {
    clave: presign.clave,
    ...(datos.fecha ? { fecha: datos.fecha } : {}),
    ...(datos.descripcion ? { descripcion: datos.descripcion } : {}),
    ...(datos.visitaId != null ? { visita_id: datos.visitaId } : {}),
  });
}

// ─── Imágenes de una denuncia (§8.11 bis, §8.18) ─────────
export interface MediaDenuncia {
  id: number;
  denuncia_id: number;
  tipo: 'foto' | 'documento';
  /** DATE `AAAA-MM-DD`, si se cargó. */
  fecha: string | null;
  creado_en: string;
  /** URL prefirmada que vence a los 5 minutos: para mostrar, nunca se guarda. */
  url: string;
  url_expira_en: string;
}

/**
 * Rol admin o tecnico (es contenido de un vecino; `lectura` → 403). Incluye las fotos que subió el vecino
 * desde el mapa (§7.6): al abrir la denuncia el backend las registra solo. No guardar el resultado.
 */
export function fetchMediaDenuncia(denunciaId: number): Promise<MediaDenuncia[]> {
  return apiAdmin<MediaDenuncia[]>(`/admin/denuncias/${denunciaId}/media`);
}

/** Registra la clave de un objeto que ya está en el bucket (§8.11 bis). Las fotos del vecino NO se registran a mano. */
export function registrarMediaDenuncia(denunciaId: number, dto: { clave: string; tipo: 'foto' | 'documento'; fecha?: string }): Promise<unknown> {
  return apiAdmin<unknown>(`/admin/denuncias/${denunciaId}/media`, { method: 'POST', body: JSON.stringify(dto) });
}

/** Presign (con `denuncia_id`) → PUT al bucket → registro de la clave. */
export async function subirArchivoDenuncia(
  denunciaId: number,
  archivo: File,
  fecha: string | null,
  onPaso?: (paso: 'subiendo' | 'registrando') => void,
): Promise<void> {
  const presign = await pedirPresign({ denuncia_id: denunciaId, tipo_contenido: archivo.type, tamano_bytes: archivo.size });
  onPaso?.('subiendo');
  await subirABucket(presign, archivo);
  onPaso?.('registrando');
  await registrarMediaDenuncia(denunciaId, {
    clave: presign.clave,
    tipo: archivo.type === 'application/pdf' ? 'documento' : 'foto',
    ...(fecha ? { fecha } : {}),
  });
}

// ─── Utilidades de presentación ─────────────────────────
/**
 * `historial_estados[].fecha` es un DATE que llega a medianoche UTC:
 * `new Date(f).toLocaleDateString()` en Argentina muestra el día anterior.
 * Se formatea desde el string (§3).
 */
export function formatearFechaDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return a && m && d ? `${d}/${m}/${a}` : iso;
}

/** Timestamps completos (creado_en, actualizado_en): acá sí se puede usar Date. */
export function formatearFechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return iso;
  return f.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Los `numeric` viajan como string; se formatean, no se suman. */
export function formatearM2(valor: string | null | undefined): string {
  if (valor == null || valor === '') return '—';
  const n = Number(valor);
  if (Number.isNaN(n)) return valor;
  return `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} m²`;
}

export function formatearPorcentaje(valor: string | null | undefined): string {
  if (valor == null || valor === '') return '—';
  const n = Number(valor);
  if (Number.isNaN(n)) return valor;
  return `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%`;
}

/**
 * Texto "Falta 1" / "Faltan N" para un contador de pendientes. Sin `unidad`
 * reproduce el formato de mapa/dashboard; con `unidad` agrega el sustantivo
 * (formato de la ficha, ej. "Falta 1 dato" / "Faltan 3 datos").
 */
export function pendientesLabel(n: number, unidad?: { singular: string; plural: string }): string {
  if (unidad) return n === 1 ? `Falta 1 ${unidad.singular}` : `Faltan ${n} ${unidad.plural}`;
  return n === 1 ? 'Falta 1' : `Faltan ${n}`;
}

const CAMPO_PENDIENTE_LABEL: Record<string, string> = {
  partida: 'Partida inmobiliaria',
  padron: 'Padrón municipal',
  titulares: 'Titulares',
  direccion: 'Dirección',
};

/** Label legible de un campo pendiente; sin entrada conocida, capitaliza y cambia `_` por espacios. */
export function campoPendienteLabel(campo: string): string {
  if (CAMPO_PENDIENTE_LABEL[campo]) return CAMPO_PENDIENTE_LABEL[campo];
  const legible = campo.replace(/_/g, ' ');
  return legible.charAt(0).toUpperCase() + legible.slice(1);
}

/** Hasta cuántos datos faltantes se nombran en la pastilla de la ficha; con más se muestra la cantidad. */
export const MAX_PENDIENTES_NOMBRADOS = 3;

/**
 * Texto de la pastilla de pendientes de la ficha: "Falta: partida inmobiliaria", "Faltan: padrón municipal y
 * titulares". Con más de tres, "Faltan 4 datos" y la lista completa en `tooltip`. Usa las mismas etiquetas
 * legibles que el resto del panel (`campoPendienteLabel`), en minúscula para que lean dentro de la frase.
 */
export function pendientesDetalle(campos: string[]): { texto: string; tooltip: string | null } {
  const nombres = campos.map((c) => campoPendienteLabel(c).toLowerCase());
  if (nombres.length === 0) return { texto: '', tooltip: null };
  if (nombres.length > MAX_PENDIENTES_NOMBRADOS) {
    return { texto: pendientesLabel(nombres.length, { singular: 'dato', plural: 'datos' }), tooltip: `Faltan: ${listaConY(nombres)}` };
  }
  return { texto: `${nombres.length === 1 ? 'Falta' : 'Faltan'}: ${listaConY(nombres)}`, tooltip: null };
}

function listaConY(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}
