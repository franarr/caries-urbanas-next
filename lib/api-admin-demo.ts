'use client';

/**
 * Modo demo / prototipo del panel. Solo se activa con NEXT_PUBLIC_DEMO=1.
 * Devuelve datos ficticios sin tocar el backend. El cliente real vive en
 * `api-admin.ts`; este módulo existe para que aquel quede limpio.
 */
import type {
  CampoPendiente,
  Catalogos,
  Contacto,
  ContactoDenuncia,
  CrearContactoDto,
  CrearDenunciaDto,
  CrearEditarProyectoDto,
  DatoPendiente,
  DatosPersonaNueva,
  Denuncia,
  DenunciasParams,
  DenunciasResponse,
  EditarContactoDto,
  EditarPersonaDto,
  EditarRelevamientoDto,
  EditarVinculoDto,
  FichaCompleta,
  FuenteTitular,
  ListadoParams,
  ListadoResponse,
  MarcarDatoPendienteDto,
  ModerarDenunciaDto,
  PersonaTitular,
  Proyecto,
  ProyectoCatalogo,
  RelevamientoResumen,
  RolTitular,
  Titular,
  TipoContacto,
  VincularTitularDto,
  VinculoContacto,
} from './api-admin';
import { ErrorApi } from './api-admin';
import { getUser, setToken, setUser } from './sesion';
import { agruparPorFuente, calidadDeGrupo, normalizarNombre, soloDigitos, validarCuit } from './titularidad';

export const DEMO_HABILITADO = process.env.NEXT_PUBLIC_DEMO === '1';
export const DEMO_TOKEN = 'demo-token';

export function loginDemo(rol: 'admin' | 'tecnico' | 'lectura' = 'admin') {
  setToken(DEMO_TOKEN);
  setUser('Observador Técnico', rol);
}

export function catalogosDemo(): Catalogos {
  return {
    tipos_relevamiento: [{ id: 1, nombre: 'carie' }, { id: 2, nombre: 'vacancia' }],
    distritos: [
      { id: 1, nombre: 'CENTRO' },
      { id: 2, nombre: 'ESTE' },
      { id: 3, nombre: 'LA COSTA' },
      { id: 4, nombre: 'NORESTE' },
      { id: 5, nombre: 'NOROESTE' },
      { id: 6, nombre: 'NORTE' },
      { id: 7, nombre: 'OESTE' },
      { id: 8, nombre: 'SUROESTE' },
    ],
    vecinales: [{ id: 1, nombre: 'Barrio Sur' }],
    zonas_inmobiliarias: [{ id: 1, nombre: '1' }, { id: 4, nombre: '4' }],
    rou_codigos: ROU_DEMO,
  };
}

const ROU_DEMO = ['C3', 'R2a', 'R6'];

/** Código ROU ficticio y determinista por caso (la API real lo deriva del pin). */
const rouDemo = (id: number): string => ROU_DEMO[id % ROU_DEMO.length];

/** Nombre de un catálogo por id, para que el PATCH de territorio del demo deje la ficha coherente. */
const nombreDemo = (lista: { id: number; nombre: string }[], id: number | null | undefined): string | null =>
  lista.find((x) => x.id === id)?.nombre ?? null;
const idDemo = (lista: { id: number; nombre: string }[], nombre: string | null): number | null =>
  lista.find((x) => x.nombre.toUpperCase() === (nombre ?? '').toUpperCase())?.id ?? null;

interface FeatureDemo {
  id?: number | string;
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, unknown>;
}

let geojsonCache: { features: FeatureDemo[] } | null = null;

const DATOS_PENDIENTES_FIXTURE: DatoPendiente[] = [
  { campo: 'partida', estado: 'pendiente', nota: null },
  { campo: 'padron', estado: 'pendiente', nota: null },
  { campo: 'titulares', estado: 'no_aplica', nota: 'Blanco parcelario: tierra fiscal sin partida.' },
  { campo: 'direccion', estado: 'pendiente', nota: null },
];

const datosPendientesOverrides = new Map<number, DatoPendiente[]>();

/**
 * Variedad ficticia y determinista por número de caso, para poder probar el panel con
 * vacancias, patrimonio, confirmados y bajas (el geojson de demo solo trae caries en carga).
 * No existe en la API real: es solo del modo demo.
 */
export function varianteDemo(id: number): { tipo: string; patrimonio: boolean; estado_registro: string; motivo_baja: string | null } {
  const baja = id % 17 === 0;
  return {
    tipo: id % 9 === 0 ? 'vacancia' : 'carie',
    patrimonio: id % 10 === 0,
    estado_registro: baja ? 'eliminada' : id % 6 === 0 ? 'confirmada' : id % 5 === 0 ? 'en_revision' : 'carga',
    motivo_baja: baja ? 'duplicada' : null,
  };
}

/** Las bajas no tienen pendientes (§8.12); los múltiplos de 12 están completos; el resto usa el fixture. */
function datosPendientesDe(id: number): DatoPendiente[] {
  if (varianteDemo(id).estado_registro === 'eliminada') return [];
  const marcado = datosPendientesOverrides.get(id);
  if (marcado) return marcado;
  if (id % 12 === 0) return DATOS_PENDIENTES_FIXTURE.map((d) => (d.estado === 'pendiente' ? { ...d, estado: 'no_aplica' as const, nota: 'Dato de demostración.' } : d));
  // Los múltiplos de 7 tienen además los titulares pendientes (el resto los tiene marcados como 'no aplica').
  if (id % 7 === 0) return DATOS_PENDIENTES_FIXTURE.map((d) => (d.campo === 'titulares' ? { campo: d.campo, estado: 'pendiente' as const, nota: null } : d));
  return DATOS_PENDIENTES_FIXTURE;
}

function featureDemo(id: number): FeatureDemo | undefined {
  return geojsonCache?.features.find((f) => Number(f.id ?? f.properties?.nro_relevamiento) === id);
}

let proyectosStore: ProyectoCatalogo[] = [
  {
    id: 1,
    numero_expediente: 'CO-0062-02023526-3',
    titulo: 'Demolición y saneamiento de predio (demostración)',
    estado: 'Comisión de Gobierno',
    numero_resolucion: null,
    fecha_presentacion: '2025-04-12',
    enlace_siem: null,
    nota: null,
    relevamientos: [],
    actualizado_en: '2026-09-01T12:00:00.000Z',
  },
  {
    id: 2,
    numero_expediente: 'CM-2025-0412',
    titulo: 'Intimación a propietario (demostración)',
    estado: 'Juzgado de Faltas N°7',
    numero_resolucion: '25344',
    fecha_presentacion: '2025-01-20',
    enlace_siem: null,
    nota: null,
    relevamientos: [],
    actualizado_en: '2026-08-15T09:30:00.000Z',
  },
  {
    id: 3,
    numero_expediente: null,
    titulo: 'Proyecto recién presentado, sin número aún (demostración)',
    estado: 'Mesa de entradas',
    numero_resolucion: null,
    fecha_presentacion: null,
    enlace_siem: null,
    nota: 'Nota interna de demostración.',
    relevamientos: [],
    actualizado_en: '2026-09-20T15:00:00.000Z',
  },
];
let proyectosNextId = 4;

const aEmbebido = (p: ProyectoCatalogo): Proyecto => ({
  id: p.id,
  numero_expediente: p.numero_expediente,
  titulo: p.titulo,
  estado: p.estado,
  numero_resolucion: p.numero_resolucion,
  fecha_presentacion: p.fecha_presentacion,
  enlace_siem: p.enlace_siem,
});

function buscarProyectoDemo(id: number): ProyectoCatalogo {
  const p = proyectosStore.find((x) => x.id === id);
  if (!p) throw new ErrorApi(404, ['El proyecto no existe.']);
  return p;
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);

// ─── Titulares y contactos (§8.14, §8.15): datos FICTICIOS ─────
// Las personas son globales (una persona puede estar en varias caries); los
// vínculos y contactos son por caso y se siembran la primera vez que se abre
// la ficha. Nada de esto se loguea ni se persiste fuera de la memoria.
type PersonaDemo = Omit<PersonaTitular, 'relevamientos'>;

interface VinculoDemo {
  vinculo_id: number;
  titular_id: number;
  porcentaje: number | null;
  porcentaje_valido: boolean;
  rol: RolTitular;
  fuente: FuenteTitular;
}

interface ContactoDemo {
  id: number;
  titular_id: number | null;
  nombre: string | null;
  vinculo: VinculoContacto;
  tipo: TipoContacto;
  valor: string;
  nota: string | null;
}

interface CasoTitularidad {
  vinculos: VinculoDemo[];
  contactos: ContactoDemo[];
}

let personasStore: PersonaDemo[] = [
  { id: 101, nombre: 'GARCÍA MARÍA (DEMO)', tipo: 'fisica', dni: '10000001', cuit: '27100000014', domicilio_fiscal: 'Calle Falsa 100 (demostración)', estado_supervivencia: 'en_vida' },
  { id: 102, nombre: 'RODRÍGUEZ CARLOS (DEMO)', tipo: 'fisica', dni: '10000002', cuit: null, domicilio_fiscal: null, estado_supervivencia: 'fallecido' },
  { id: 103, nombre: 'INMOBILIARIA EJEMPLO S.A. (DEMO)', tipo: 'juridica', dni: null, cuit: '30000000001', domicilio_fiscal: 'Av. Ficticia 200 (demostración)', estado_supervivencia: 'en_vida' },
  { id: 104, nombre: 'LÓPEZ ANA (DEMO)', tipo: 'fisica', dni: '10000004', cuit: null, domicilio_fiscal: null, estado_supervivencia: 'desconocido' },
  // Sin vínculos: sirve para probar "vincular existente" y el 409 al crear un duplicado.
  { id: 105, nombre: 'PÉREZ JUAN (DEMO)', tipo: 'fisica', dni: '10000005', cuit: '20100000059', domicilio_fiscal: null, estado_supervivencia: 'en_vida' },
];
let vinculoNextId = 1000;
let contactoNextId = 1000;

const titularidadPorCaso = new Map<number, CasoTitularidad>();

/** SCIT suma 100% (incluye un fallecido); el municipal suma 80% y debe verse como "Revisar". */
function sembrarTitularidad(): CasoTitularidad {
  const v = (titular_id: number, porcentaje: number, rol: RolTitular, fuente: FuenteTitular): VinculoDemo => ({
    vinculo_id: vinculoNextId++, titular_id, porcentaje, porcentaje_valido: true, rol, fuente,
  });
  return {
    vinculos: [
      v(101, 50, 'titular', 'provincial_scit'),
      v(102, 50, 'condomino', 'provincial_scit'),
      v(103, 60, 'titular', 'municipal'),
      v(104, 20, 'condomino', 'municipal'),
    ],
    contactos: [
      { id: contactoNextId++, titular_id: 101, nombre: null, vinculo: 'titular', tipo: 'telefono', valor: '342-555-0101', nota: 'Solo por la tarde (demostración)' },
      { id: contactoNextId++, titular_id: null, nombre: 'Vecina del 1236 (DEMO)', vinculo: 'vecino', tipo: 'telefono', valor: '342-555-0102', nota: null },
    ],
  };
}

function casoTitularidad(relevamientoId: number): CasoTitularidad {
  let caso = titularidadPorCaso.get(relevamientoId);
  if (!caso) {
    caso = sembrarTitularidad();
    titularidadPorCaso.set(relevamientoId, caso);
  }
  return caso;
}

function buscarPersonaDemo(id: number): PersonaDemo {
  const p = personasStore.find((x) => x.id === id);
  if (!p) throw new ErrorApi(404, ['La persona no existe.']);
  return p;
}

const personaConRelevamientos = (p: PersonaDemo): PersonaTitular => ({
  ...p,
  relevamientos: [...titularidadPorCaso].filter(([, c]) => c.vinculos.some((x) => x.titular_id === p.id)).map(([id]) => id),
});

/** Mismo criterio que el backend: CUIT; si no hay CUIT, DNI; si no hay ninguno, nombre normalizado. */
function encontrarDuplicada(datos: { nombre?: string; dni?: string | null; cuit?: string | null }, ignorarId?: number): PersonaDemo | undefined {
  const cuit = soloDigitos(datos.cuit ?? '');
  const dni = soloDigitos(datos.dni ?? '');
  const otras = personasStore.filter((p) => p.id !== ignorarId);
  if (cuit) return otras.find((p) => p.cuit === cuit);
  if (dni) return otras.find((p) => p.dni === dni);
  const nombre = normalizarNombre(datos.nombre ?? '');
  return nombre ? otras.find((p) => normalizarNombre(p.nombre) === nombre) : undefined;
}

const MENSAJE_PERSONA_EXISTE = 'Ya existe un titular con ese CUIT, DNI o nombre. Si es la misma persona, vinculá el existente.';

function validarPorcentajeDemo(p: number | undefined) {
  if (p !== undefined && (typeof p !== 'number' || Number.isNaN(p) || p < 0 || p > 100)) {
    throw new ErrorApi(400, ['porcentaje debe estar entre 0 y 100']);
  }
}

/** Ordena los vínculos por precedencia de fuente, igual que la API real. */
function titularesDeFicha(caso: CasoTitularidad): Titular[] {
  const titulares: Titular[] = caso.vinculos.map((x) => {
    const p = buscarPersonaDemo(x.titular_id);
    return {
      vinculo_id: x.vinculo_id, titular_id: p.id, nombre: p.nombre, tipo: p.tipo, dni: p.dni, cuit: p.cuit,
      domicilio_fiscal: p.domicilio_fiscal, estado_supervivencia: p.estado_supervivencia,
      porcentaje: x.porcentaje == null ? null : x.porcentaje.toFixed(4), porcentaje_valido: x.porcentaje_valido, rol: x.rol, fuente: x.fuente,
    };
  });
  return agruparPorFuente(titulares).flatMap((g) => g.titulares);
}

function contactosDeFicha(caso: CasoTitularidad): Contacto[] {
  return caso.contactos.map((c) => ({
    id: c.id,
    titular_id: c.titular_id,
    nombre: c.titular_id != null ? buscarPersonaDemo(c.titular_id).nombre : (c.nombre ?? ''),
    vinculo: c.vinculo, tipo: c.tipo, valor: c.valor, nota: c.nota,
  }));
}

export async function relevamientosDemo(params: ListadoParams = {}): Promise<ListadoResponse> {
  if (!geojsonCache) {
    try {
      const res = await fetch('/data/caries_puntos.geojson');
      if (res.ok) geojsonCache = await res.json();
    } catch {
      geojsonCache = { features: [] };
    }
  }
  let list: FeatureDemo[] = geojsonCache?.features || [];
  if (params.q) {
    const q = params.q.toLowerCase().trim();
    list = list.filter((f) =>
      (texto(f.properties?.direccion) || '').toLowerCase().includes(q) ||
      (texto(f.properties?.nombre) || '').toLowerCase().includes(q) ||
      String(f.properties?.nro_relevamiento || f.id).includes(q),
    );
  }
  if (params.tipo) list = list.filter((f) => f.properties?.tipo === params.tipo);

  const total = list.length;
  const pagina = params.pagina || 1;
  const tamanio = params.tamanio || 25;
  const items: RelevamientoResumen[] = list.slice((pagina - 1) * tamanio, pagina * tamanio).map((f, i) => {
    const p = f.properties ?? {};
    const nro = typeof p.nro_relevamiento === 'number' ? p.nro_relevamiento : null;
    const id = Number(f.id ?? nro ?? i + 1);
    const v = varianteDemo(id);
    return {
      id,
      nro_relevamiento: nro ?? id, // el geojson de demo no siempre trae número; la API real siempre lo trae
      tipo: v.tipo,
      nombre: texto(p.nombre),
      direccion: texto(p.direccion) ?? texto(p.ubicacion),
      distrito: texto(p.distrito),
      vecinal: texto(p.vecinal),
      zona_inmobiliaria: texto(p.zona_inmobiliaria),
      rou: texto(p.rou) ?? rouDemo(id),
      estado_registro: v.estado_registro,
      patrimonio: v.patrimonio,
      pendientes: datosPendientesDe(id).filter((d) => d.estado === 'pendiente').length,
      lat: f.geometry?.coordinates ? f.geometry.coordinates[1] : null,
      lng: f.geometry?.coordinates ? f.geometry.coordinates[0] : null,
      actualizado_en: texto(p.actualizado_en) || new Date().toISOString(),
    };
  });
  return { total, pagina, tamanio, items };
}

export function fichaDemo(id: number): FichaCompleta {
  // Igual que la API real: el rol `lectura` no recibe las claves (ausentes, no null).
  const veTitulares = getUser()?.rol !== 'lectura';
  const caso = casoTitularidad(id);
  const titulares = titularesDeFicha(caso);
  const v = varianteDemo(id);
  const p = featureDemo(id)?.properties ?? {};
  const coords = featureDemo(id)?.geometry?.coordinates;
  const catalogos = catalogosDemo();
  const distrito = texto(p.distrito) ?? 'CENTRO';
  const vecinal = texto(p.vecinal) ?? 'Barrio Sur';
  return {
    id,
    nro_relevamiento: id,
    tipo: v.tipo,
    nombre: 'Inmueble de prueba',
    direccion: texto(p.direccion) ?? texto(p.ubicacion) ?? 'San Martín 1234',
    descripcion: 'Predio en estado de abandono (dato de demostración).',
    distrito,
    vecinal,
    zona_inmobiliaria: '4',
    rou: texto(p.rou) ?? rouDemo(id),
    territorio_manual: false,
    distrito_id: idDemo(catalogos.distritos, distrito),
    vecinal_id: idDemo(catalogos.vecinales, vecinal),
    zona_inmobiliaria_id: idDemo(catalogos.zonas_inmobiliarias, '4'),
    rou_codigo: texto(p.rou) ?? rouDemo(id),
    patrimonio: v.patrimonio,
    patrimonio_tipo: v.patrimonio ? 'parcial' : 'ninguno',
    manzana: '0123',
    superficie_terreno_m2: '480.00',
    sup_construida_m2: '312.50',
    plano_registrado_anio: 1974,
    estado_registro: v.estado_registro as FichaCompleta['estado_registro'],
    motivo_baja: v.motivo_baja as FichaCompleta['motivo_baja'],
    lat: coords ? coords[1] : -31.63822,
    lng: coords ? coords[0] : -60.70241,
    geo_fuente: 'tablero',
    geo_verificado: false,
    activo: true,
    fichaje: false,
    creado_en: '2026-08-28T14:02:00.000Z',
    actualizado_en: new Date().toISOString(),
    padrones: ['11588'],
    partidas: ['1010203040506070'],
    proyectos: proyectosStore.filter((p) => p.relevamientos.includes(id)).map(aEmbebido),
    datos_pendientes: datosPendientesDe(id),
    historial_estados: [{ estado: 'carga', fecha: '2026-08-28T00:00:00.000Z', nota: 'Alta de demostración.', usuario: 'Demo' }],
    ...(veTitulares && {
      titulares,
      contactos: contactosDeFicha(caso),
      titularidad_calidad: agruparPorFuente(titulares).map((g) => calidadDeGrupo(g.fuente, g.titulares)),
    }),
  };
}

/** Simula el PATCH de edición: fusiona el DTO sobre la ficha demo base y devuelve el resultado. */
export async function editarRelevamientoDemo(id: number, dto: EditarRelevamientoDto): Promise<FichaCompleta> {
  const base = fichaDemo(id);
  const { superficie_terreno_m2, sup_construida_m2, distrito_id, vecinal_id, zona_inmobiliaria_id, rou, ...resto } = dto;
  const catalogos = catalogosDemo();
  const cambiaTerritorio = distrito_id !== undefined || vecinal_id !== undefined || zona_inmobiliaria_id !== undefined || rou !== undefined;
  return {
    ...base,
    ...resto,
    ...(cambiaTerritorio && { territorio_manual: true }),
    ...(distrito_id !== undefined && { distrito_id, distrito: nombreDemo(catalogos.distritos, distrito_id) }),
    ...(vecinal_id !== undefined && { vecinal_id, vecinal: nombreDemo(catalogos.vecinales, vecinal_id) }),
    ...(zona_inmobiliaria_id !== undefined && { zona_inmobiliaria_id, zona_inmobiliaria: nombreDemo(catalogos.zonas_inmobiliarias, zona_inmobiliaria_id) }),
    ...(rou !== undefined && { rou, rou_codigo: rou }),
    ...(superficie_terreno_m2 !== undefined && { superficie_terreno_m2: superficie_terreno_m2 == null ? null : superficie_terreno_m2.toFixed(2) }),
    ...(sup_construida_m2 !== undefined && { sup_construida_m2: sup_construida_m2 == null ? null : sup_construida_m2.toFixed(2) }),
    actualizado_en: new Date().toISOString(),
  };
}

/** Simula el PUT de marcar/deshacer un dato pendiente: guarda el cambio en un mapa en memoria para que se pueda probar marcar + deshacer en secuencia. */
export async function marcarDatoPendienteDemo(id: number, campo: CampoPendiente, dto: MarcarDatoPendienteDto): Promise<FichaCompleta> {
  const actual = datosPendientesDe(id);
  const notaLimpia = dto.nota?.trim() || null;
  const actualizada = actual.map((d) =>
    d.campo === campo ? { campo, estado: dto.estado, nota: dto.estado === 'pendiente' ? null : notaLimpia } : d,
  );
  datosPendientesOverrides.set(id, actualizada);
  return fichaDemo(id);
}

export async function proyectosDemo(): Promise<ProyectoCatalogo[]> {
  return proyectosStore.map((p) => ({ ...p }));
}

const normalizarExpediente = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

export async function crearProyectoDemo(dto: CrearEditarProyectoDto): Promise<ProyectoCatalogo> {
  const numeroExpediente = normalizarExpediente(dto.numero_expediente);
  if (numeroExpediente && proyectosStore.some((p) => p.numero_expediente?.toLowerCase() === numeroExpediente.toLowerCase())) {
    throw new ErrorApi(409, ['Ya existe un proyecto con ese número de expediente.']);
  }
  const nuevo: ProyectoCatalogo = {
    id: proyectosNextId++,
    numero_expediente: numeroExpediente,
    titulo: dto.titulo?.trim() || '',
    estado: dto.estado?.trim() || '',
    numero_resolucion: dto.numero_resolucion?.trim() || null,
    fecha_presentacion: dto.fecha_presentacion || null,
    enlace_siem: null,
    nota: dto.nota?.trim() || null,
    relevamientos: [],
    actualizado_en: new Date().toISOString(),
  };
  proyectosStore.push(nuevo);
  return { ...nuevo };
}

export async function editarProyectoDemo(id: number, dto: CrearEditarProyectoDto): Promise<ProyectoCatalogo> {
  const actual = buscarProyectoDemo(id);
  const numeroExpediente = dto.numero_expediente !== undefined ? normalizarExpediente(dto.numero_expediente) : actual.numero_expediente;
  if (
    numeroExpediente &&
    proyectosStore.some((p) => p.id !== id && p.numero_expediente?.toLowerCase() === numeroExpediente.toLowerCase())
  ) {
    throw new ErrorApi(409, ['Ya existe un proyecto con ese número de expediente.']);
  }
  const actualizado: ProyectoCatalogo = {
    ...actual,
    numero_expediente: numeroExpediente,
    titulo: dto.titulo !== undefined ? dto.titulo.trim() : actual.titulo,
    estado: dto.estado !== undefined ? dto.estado.trim() : actual.estado,
    numero_resolucion: dto.numero_resolucion !== undefined ? (dto.numero_resolucion.trim() || null) : actual.numero_resolucion,
    fecha_presentacion: dto.fecha_presentacion !== undefined ? dto.fecha_presentacion : actual.fecha_presentacion,
    nota: dto.nota !== undefined ? (dto.nota.trim() || null) : actual.nota,
    actualizado_en: new Date().toISOString(),
  };
  proyectosStore = proyectosStore.map((p) => (p.id === id ? actualizado : p));
  return { ...actualizado };
}

export async function vincularProyectoDemo(relevamientoId: number, proyectoId: number): Promise<FichaCompleta> {
  const p = buscarProyectoDemo(proyectoId);
  if (p.relevamientos.includes(relevamientoId)) throw new ErrorApi(409, ['Ya está vinculado a este caso.']);
  proyectosStore = proyectosStore.map((x) => (x.id === proyectoId ? { ...x, relevamientos: [...x.relevamientos, relevamientoId] } : x));
  return fichaDemo(relevamientoId);
}

export async function desvincularProyectoDemo(relevamientoId: number, proyectoId: number): Promise<FichaCompleta> {
  const p = buscarProyectoDemo(proyectoId);
  if (!p.relevamientos.includes(relevamientoId)) throw new ErrorApi(404, ['Ese proyecto no estaba vinculado a este caso.']);
  proyectosStore = proyectosStore.map((x) => (x.id === proyectoId ? { ...x, relevamientos: x.relevamientos.filter((r) => r !== relevamientoId) } : x));
  return fichaDemo(relevamientoId);
}

// ─── Simuladores de titulares y contactos ───────────────
/** Simula GET /titulares?q=: q de 3 a 100 caracteres; nombre sin acentos ni mayúsculas, o comienzo de CUIT/DNI. Máx. 20. */
export async function buscarTitularesDemo(q: string): Promise<PersonaTitular[]> {
  const termino = q.trim();
  if (termino.length < 3 || termino.length > 100) throw new ErrorApi(400, ['q debe tener entre 3 y 100 caracteres.']);
  const nombre = normalizarNombre(termino);
  const digitos = soloDigitos(termino);
  return personasStore
    .filter((p) => normalizarNombre(p.nombre).includes(nombre) || (digitos.length >= 3 && ((p.dni ?? '').startsWith(digitos) || (p.cuit ?? '').startsWith(digitos))))
    .slice(0, 20)
    .map(personaConRelevamientos);
}

function crearPersonaDemo(datos: DatosPersonaNueva): PersonaDemo {
  const nombre = datos.nombre?.trim();
  if (!nombre) throw new ErrorApi(400, ['nombre should not be empty']);
  const errorCuit = datos.cuit ? validarCuit(datos.cuit) : null;
  if (errorCuit) throw new ErrorApi(400, [errorCuit]);
  const dni = soloDigitos(datos.dni ?? '');
  const cuit = soloDigitos(datos.cuit ?? '');
  const existente = encontrarDuplicada({ nombre, dni, cuit });
  if (existente) throw new ErrorApi(409, [MENSAJE_PERSONA_EXISTE], existente.id);
  const nueva: PersonaDemo = {
    id: Math.max(...personasStore.map((p) => p.id)) + 1,
    nombre,
    tipo: datos.tipo,
    dni: dni || null,
    cuit: cuit || null,
    domicilio_fiscal: datos.domicilio_fiscal?.trim() || null,
    estado_supervivencia: datos.estado_supervivencia ?? 'en_vida',
  };
  personasStore = [...personasStore, nueva];
  return nueva;
}

/** Simula el POST de vincular: exactamente uno de titular_id / titular, y 409 por persona duplicada o vínculo repetido. */
export async function vincularTitularDemo(relevamientoId: number, dto: VincularTitularDto): Promise<FichaCompleta> {
  if ((dto.titular_id === undefined) === (dto.titular === undefined)) {
    throw new ErrorApi(400, ['Mandá titular_id o titular, pero no los dos ni ninguno.']);
  }
  if (!dto.fuente) throw new ErrorApi(400, ['fuente should not be empty']);
  validarPorcentajeDemo(dto.porcentaje);

  const persona = dto.titular_id !== undefined ? buscarPersonaDemo(dto.titular_id) : crearPersonaDemo(dto.titular!);
  const rol = dto.rol ?? 'titular';
  const caso = casoTitularidad(relevamientoId);
  if (caso.vinculos.some((x) => x.titular_id === persona.id && x.rol === rol && x.fuente === dto.fuente)) {
    throw new ErrorApi(409, ['Esa persona ya está vinculada con ese rol y esa fuente.']);
  }
  caso.vinculos.push({
    vinculo_id: vinculoNextId++, titular_id: persona.id, porcentaje: dto.porcentaje ?? null,
    porcentaje_valido: dto.porcentaje !== undefined, rol, fuente: dto.fuente,
  });
  return fichaDemo(relevamientoId);
}

function buscarVinculoDemo(caso: CasoTitularidad, vinculoId: number): VinculoDemo {
  const v = caso.vinculos.find((x) => x.vinculo_id === vinculoId);
  if (!v) throw new ErrorApi(404, ['El vínculo no existe.']);
  return v;
}

/** Simula el PATCH de vínculo: cargar un porcentaje lo marca válido (así se corrigen los porcentajes fuera de escala). */
export async function editarVinculoDemo(relevamientoId: number, vinculoId: number, dto: EditarVinculoDto): Promise<FichaCompleta> {
  const caso = casoTitularidad(relevamientoId);
  const actual = buscarVinculoDemo(caso, vinculoId);
  if (dto.porcentaje === undefined && dto.rol === undefined && dto.fuente === undefined) {
    throw new ErrorApi(400, ['Mandá al menos un campo para editar el vínculo.']);
  }
  validarPorcentajeDemo(dto.porcentaje);
  const nuevo: VinculoDemo = {
    ...actual,
    ...(dto.rol !== undefined && { rol: dto.rol }),
    ...(dto.fuente !== undefined && { fuente: dto.fuente }),
    ...(dto.porcentaje !== undefined && { porcentaje: dto.porcentaje, porcentaje_valido: true }),
  };
  if (caso.vinculos.some((x) => x.vinculo_id !== vinculoId && x.titular_id === nuevo.titular_id && x.rol === nuevo.rol && x.fuente === nuevo.fuente)) {
    throw new ErrorApi(409, ['Esa persona ya está vinculada con ese rol y esa fuente.']);
  }
  caso.vinculos = caso.vinculos.map((x) => (x.vinculo_id === vinculoId ? nuevo : x));
  return fichaDemo(relevamientoId);
}

/** Simula el DELETE de vínculo: la persona y sus contactos en esta carie quedan. */
export async function quitarVinculoDemo(relevamientoId: number, vinculoId: number): Promise<FichaCompleta> {
  const caso = casoTitularidad(relevamientoId);
  buscarVinculoDemo(caso, vinculoId);
  caso.vinculos = caso.vinculos.filter((x) => x.vinculo_id !== vinculoId);
  return fichaDemo(relevamientoId);
}

/** Simula el PATCH de persona: cambia en todas las caries; CUIT/DNI de otra persona → 409 con su titular_id. */
export async function editarPersonaDemo(titularId: number, dto: EditarPersonaDto): Promise<PersonaTitular> {
  const actual = buscarPersonaDemo(titularId);
  if (Object.keys(dto).length === 0) throw new ErrorApi(400, ['Mandá al menos un campo para editar la persona.']);
  if (dto.nombre !== undefined && !dto.nombre.trim()) throw new ErrorApi(400, ['nombre should not be empty']);
  const errorCuit = dto.cuit ? validarCuit(dto.cuit) : null;
  if (errorCuit) throw new ErrorApi(400, [errorCuit]);

  const dni = dto.dni !== undefined ? soloDigitos(dto.dni) : undefined;
  const cuit = dto.cuit !== undefined ? soloDigitos(dto.cuit) : undefined;
  const choqueCuit = cuit ? personasStore.find((p) => p.id !== titularId && p.cuit === cuit) : undefined;
  const choqueDni = dni ? personasStore.find((p) => p.id !== titularId && p.dni === dni) : undefined;
  const choque = choqueCuit ?? choqueDni;
  if (choque) throw new ErrorApi(409, ['Ese CUIT o DNI ya pertenece a otra persona.'], choque.id);

  const nueva: PersonaDemo = {
    ...actual,
    ...(dto.nombre !== undefined && { nombre: dto.nombre.trim() }),
    ...(dto.tipo !== undefined && { tipo: dto.tipo }),
    ...(dni !== undefined && { dni: dni || null }),
    ...(cuit !== undefined && { cuit: cuit || null }),
    ...(dto.domicilio_fiscal !== undefined && { domicilio_fiscal: dto.domicilio_fiscal.trim() || null }),
    ...(dto.estado_supervivencia !== undefined && { estado_supervivencia: dto.estado_supervivencia }),
  };
  personasStore = personasStore.map((p) => (p.id === titularId ? nueva : p));
  return personaConRelevamientos(nueva);
}

/** Simula el POST de contacto: o titular_id (vinculado a ESTA carie) o nombre. */
export async function crearContactoDemo(relevamientoId: number, dto: CrearContactoDto): Promise<FichaCompleta> {
  const caso = casoTitularidad(relevamientoId);
  const nombre = dto.nombre?.trim();
  if (dto.titular_id === undefined && !nombre) throw new ErrorApi(400, ['Mandá titular_id o nombre.']);
  if (dto.titular_id !== undefined && !caso.vinculos.some((x) => x.titular_id === dto.titular_id)) {
    throw new ErrorApi(400, ['El titular no está vinculado a este inmueble.']);
  }
  const valor = dto.valor?.trim();
  if (!dto.tipo) throw new ErrorApi(400, ['tipo should not be empty']);
  if (!valor) throw new ErrorApi(400, ['valor should not be empty']);
  caso.contactos.push({
    id: contactoNextId++,
    titular_id: dto.titular_id ?? null,
    nombre: dto.titular_id !== undefined ? null : nombre!,
    vinculo: dto.vinculo ?? 'otro',
    tipo: dto.tipo,
    valor,
    nota: dto.nota?.trim() || null,
  });
  return fichaDemo(relevamientoId);
}

function buscarContactoDemo(caso: CasoTitularidad, contactoId: number): ContactoDemo {
  const c = caso.contactos.find((x) => x.id === contactoId);
  if (!c) throw new ErrorApi(404, ['El contacto no existe en este inmueble.']);
  return c;
}

/** Simula el PATCH de contacto: `nota: null` borra; vaciar el nombre de un contacto sin titular → 400. */
export async function editarContactoDemo(relevamientoId: number, contactoId: number, dto: EditarContactoDto): Promise<FichaCompleta> {
  const caso = casoTitularidad(relevamientoId);
  const actual = buscarContactoDemo(caso, contactoId);
  if (Object.keys(dto).length === 0) throw new ErrorApi(400, ['Mandá al menos un campo para editar el contacto.']);
  if (dto.nombre !== undefined && actual.titular_id == null && !dto.nombre.trim()) {
    throw new ErrorApi(400, ['Un contacto sin titular necesita un nombre.']);
  }
  if (dto.valor !== undefined && !dto.valor.trim()) throw new ErrorApi(400, ['valor should not be empty']);
  const nuevo: ContactoDemo = {
    ...actual,
    ...(dto.nombre !== undefined && actual.titular_id == null && { nombre: dto.nombre.trim() }),
    ...(dto.vinculo !== undefined && { vinculo: dto.vinculo }),
    ...(dto.tipo !== undefined && { tipo: dto.tipo }),
    ...(dto.valor !== undefined && { valor: dto.valor.trim() }),
    ...(dto.nota !== undefined && { nota: dto.nota?.trim() || null }),
  };
  caso.contactos = caso.contactos.map((x) => (x.id === contactoId ? nuevo : x));
  return fichaDemo(relevamientoId);
}

/** Simula el DELETE de contacto: lo borra de verdad. */
export async function borrarContactoDemo(relevamientoId: number, contactoId: number): Promise<FichaCompleta> {
  const caso = casoTitularidad(relevamientoId);
  buscarContactoDemo(caso, contactoId);
  caso.contactos = caso.contactos.filter((x) => x.id !== contactoId);
  return fichaDemo(relevamientoId);
}

let denunciasStore: Denuncia[] = [
  {
    id: 1,
    origen: 'web',
    tipo: 'baldio',
    estado: 'pendiente',
    direccion: 'Rivadavia al 3400',
    descripcion: 'Baldío con pasto alto y acumulación de basura (demostración).',
    lat: -31.64,
    lng: -60.70,
    relevamiento_id: null,
    tiene_contacto: true,
    cantidad_imagenes: 0,
    creado_en: '2026-09-20T09:15:00.000Z',
  },
  {
    id: 2,
    origen: 'linea_0800',
    tipo: 'casa_abandonada',
    estado: 'en_curso',
    direccion: 'Necochea 2150',
    descripcion: 'Casa abandonada, riesgo de derrumbe sobre la vereda (demostración).',
    lat: -31.63,
    lng: -60.71,
    relevamiento_id: 1,
    tiene_contacto: false,
    cantidad_imagenes: 0,
    creado_en: '2026-09-18T14:40:00.000Z',
  },
  {
    id: 3,
    origen: 'web',
    tipo: 'ambiental',
    estado: 'pendiente',
    direccion: null,
    descripcion: 'Quema de basura a cielo abierto, se ve humo todas las tardes (demostración).',
    lat: -31.65,
    lng: -60.69,
    relevamiento_id: null,
    tiene_contacto: true,
    cantidad_imagenes: 0,
    creado_en: '2026-09-15T11:05:00.000Z',
  },
  {
    id: 4,
    origen: 'web',
    tipo: 'baldio',
    estado: 'resuelta',
    direccion: 'San Jerónimo 3800',
    descripcion: 'Terreno baldío con roedores (demostración).',
    lat: -31.62,
    lng: -60.72,
    relevamiento_id: 2,
    tiene_contacto: false,
    cantidad_imagenes: 0,
    creado_en: '2026-09-10T08:30:00.000Z',
  },
  {
    id: 5,
    origen: 'linea_0800',
    tipo: 'casa_abandonada',
    estado: 'pendiente',
    direccion: 'Bulevar Gálvez 1200',
    descripcion: 'Casa tomada, entran y salen personas de noche (demostración).',
    lat: -31.66,
    lng: -60.68,
    relevamiento_id: null,
    tiene_contacto: true,
    cantidad_imagenes: 0,
    creado_en: '2026-09-24T17:50:00.000Z',
  },
];

/** Solo para simular §8.11: nunca se expone junto al listado, igual que la API real. */
const DEMO_CONTACTOS: Record<number, string> = {
  1: '342-555-1234 / vecino@correo.com',
  3: 'vecina.zona@correo.com',
  5: '342-444-9876',
};

export async function denunciasDemo(params: DenunciasParams = {}): Promise<DenunciasResponse> {
  let lista = [...denunciasStore].sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  if (params.estado) lista = lista.filter((d) => d.estado === params.estado);
  if (params.relevamiento_id) lista = lista.filter((d) => d.relevamiento_id === params.relevamiento_id);

  const total = lista.length;
  const pagina = params.pagina || 1;
  const tamanio = params.tamanio || 25;
  const items = lista.slice((pagina - 1) * tamanio, pagina * tamanio);
  return { total, pagina, tamanio, items };
}

/** Simula el alta desde el panel (§8.9): valida lo mismo que el backend y guarda el contacto aparte, sin devolverlo. */
export async function crearDenunciaDemo(dto: CrearDenunciaDto): Promise<Denuncia> {
  const descripcion = dto.descripcion.trim();
  if (descripcion.length < 10 || descripcion.length > 1000) throw new ErrorApi(400, ['descripcion debe tener entre 10 y 1000 caracteres']);
  if ((dto.lat == null) !== (dto.lng == null)) throw new ErrorApi(400, ['lat y lng viajan juntas o no viajan']);
  if (dto.lat == null && !dto.direccion?.trim()) throw new ErrorApi(400, ['Hace falta una ubicación: coordenada o dirección.']);
  const id = Math.max(0, ...denunciasStore.map((d) => d.id)) + 1;
  const contacto = dto.contacto?.trim();
  if (contacto) DEMO_CONTACTOS[id] = contacto;
  const nueva: Denuncia = {
    id,
    origen: 'web',
    tipo: dto.tipo,
    estado: dto.estado ?? 'pendiente',
    direccion: dto.direccion?.trim() || null,
    descripcion,
    lat: dto.lat ?? null,
    lng: dto.lng ?? null,
    relevamiento_id: dto.relevamiento_id ?? null,
    tiene_contacto: Boolean(contacto),
    cantidad_imagenes: 0,
    creado_en: new Date().toISOString(),
  };
  denunciasStore = [nueva, ...denunciasStore];
  return { ...nueva };
}

/** Simula el PATCH de moderación: al menos un campo, igual que la API real (§8.10). */
export async function moderarDenunciaDemo(id: number, dto: ModerarDenunciaDto): Promise<Denuncia> {
  const actual = denunciasStore.find((d) => d.id === id);
  if (!actual) throw new ErrorApi(404, ['La denuncia no existe.']);
  if (dto.estado === undefined && dto.relevamiento_id === undefined) {
    throw new ErrorApi(400, ['Mandá al menos un campo para moderar.']);
  }
  const actualizada: Denuncia = {
    ...actual,
    ...(dto.estado !== undefined && { estado: dto.estado }),
    ...(dto.relevamiento_id !== undefined && { relevamiento_id: dto.relevamiento_id }),
  };
  denunciasStore = denunciasStore.map((d) => (d.id === id ? actualizada : d));
  return { ...actualizada };
}

/** Simula el GET de contacto (§8.11): 404 si la denuncia no dejó contacto, igual que la API real. */
export async function contactoDenunciaDemo(id: number): Promise<ContactoDenuncia> {
  const contacto = DEMO_CONTACTOS[id];
  if (!contacto) throw new ErrorApi(404, ['Esa denuncia no dejó contacto.']);
  return { denuncia_id: id, contacto_reportante: contacto };
}
