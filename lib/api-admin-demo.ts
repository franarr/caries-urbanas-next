'use client';

/**
 * Modo demo / prototipo del panel. Solo se activa con NEXT_PUBLIC_DEMO=1.
 * Devuelve datos ficticios sin tocar el backend. El cliente real vive en
 * `api-admin.ts`; este módulo existe para que aquel quede limpio.
 */
import type {
  CampoPendiente,
  Catalogos,
  CrearEditarProyectoDto,
  DatoPendiente,
  DenunciasResponse,
  EditarRelevamientoDto,
  FichaCompleta,
  ListadoParams,
  ListadoResponse,
  MarcarDatoPendienteDto,
  Proyecto,
  ProyectoCatalogo,
  RelevamientoResumen,
} from './api-admin';
import { ErrorApi } from './api-admin';
import { setToken, setUser } from './sesion';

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
    zonas_inmobiliarias: [{ id: 1, nombre: '1' }],
  };
}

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

let proyectosStore: ProyectoCatalogo[] = [
  {
    id: 1,
    numero_expediente: 'CO-0062-02023526-3',
    titulo: 'Demolición y saneamiento de predio (demostración)',
    estado: 'Comisión de Gobierno',
    numero_resolucion: null,
    fecha_presentacion: '2025-04-12',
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
});

function buscarProyectoDemo(id: number): ProyectoCatalogo {
  const p = proyectosStore.find((x) => x.id === id);
  if (!p) throw new ErrorApi(404, ['El proyecto no existe.']);
  return p;
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);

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
    return {
      id,
      nro_relevamiento: nro ?? id, // el geojson de demo no siempre trae número; la API real siempre lo trae
      tipo: texto(p.tipo) || 'carie',
      nombre: texto(p.nombre),
      direccion: texto(p.direccion) ?? texto(p.ubicacion),
      distrito: texto(p.distrito),
      vecinal: texto(p.vecinal),
      zona_inmobiliaria: texto(p.zona_inmobiliaria),
      estado_registro: texto(p.estado_registro) || 'carga',
      patrimonio: Boolean(p.patrimonio),
      pendientes: typeof p.pendientes === 'number' ? p.pendientes : 0,
      lat: f.geometry?.coordinates ? f.geometry.coordinates[1] : null,
      lng: f.geometry?.coordinates ? f.geometry.coordinates[0] : null,
      actualizado_en: texto(p.actualizado_en) || new Date().toISOString(),
    };
  });
  return { total, pagina, tamanio, items };
}

export function fichaDemo(id: number): FichaCompleta {
  return {
    id,
    nro_relevamiento: id,
    tipo: 'carie',
    nombre: 'Inmueble de prueba',
    direccion: 'San Martín 1234',
    descripcion: 'Predio en estado de abandono (dato de demostración).',
    distrito: 'CENTRO',
    vecinal: 'Barrio Sur',
    zona_inmobiliaria: '4',
    rou: 'R6',
    patrimonio: false,
    patrimonio_tipo: 'ninguno',
    manzana: '0123',
    superficie_terreno_m2: '480.00',
    sup_construida_m2: '312.50',
    plano_registrado_anio: 1974,
    estado_registro: 'carga',
    motivo_baja: null,
    lat: -31.63822,
    lng: -60.70241,
    geo_fuente: 'tablero',
    geo_verificado: false,
    activo: true,
    fichaje: false,
    creado_en: '2026-08-28T14:02:00.000Z',
    actualizado_en: new Date().toISOString(),
    padrones: ['11588'],
    partidas: ['1010203040506070'],
    proyectos: proyectosStore.filter((p) => p.relevamientos.includes(id)).map(aEmbebido),
    datos_pendientes: datosPendientesOverrides.get(id) ?? DATOS_PENDIENTES_FIXTURE,
    historial_estados: [{ estado: 'carga', fecha: '2026-08-28T00:00:00.000Z', nota: 'Alta de demostración.', usuario: 'Demo' }],
    titulares: [
      {
        vinculo_id: 1, titular_id: 1, nombre: 'TITULAR DE PRUEBA', tipo: 'fisica', dni: '00000000', cuit: null,
        domicilio_fiscal: null, estado_supervivencia: 'en_vida', porcentaje: '100.0000',
        porcentaje_valido: true, rol: 'titular', fuente: 'provincial_scit',
      },
    ],
    contactos: [],
    titularidad_calidad: [
      { fuente: 'provincial_scit', cantidad_titulares: 1, suma_porcentaje: '100.0000', suma_valida: true, porcentajes_validos: true },
    ],
  };
}

/** Simula el PATCH de edición: fusiona el DTO sobre la ficha demo base y devuelve el resultado. */
export async function editarRelevamientoDemo(id: number, dto: EditarRelevamientoDto): Promise<FichaCompleta> {
  const base = fichaDemo(id);
  const { superficie_terreno_m2, sup_construida_m2, ...resto } = dto;
  return {
    ...base,
    ...resto,
    ...(superficie_terreno_m2 !== undefined && { superficie_terreno_m2: superficie_terreno_m2 == null ? null : superficie_terreno_m2.toFixed(2) }),
    ...(sup_construida_m2 !== undefined && { sup_construida_m2: sup_construida_m2 == null ? null : sup_construida_m2.toFixed(2) }),
    actualizado_en: new Date().toISOString(),
  };
}

/** Simula el PUT de marcar/deshacer un dato pendiente: guarda el cambio en un mapa en memoria para que se pueda probar marcar + deshacer en secuencia. */
export async function marcarDatoPendienteDemo(id: number, campo: CampoPendiente, dto: MarcarDatoPendienteDto): Promise<FichaCompleta> {
  const actual = datosPendientesOverrides.get(id) ?? DATOS_PENDIENTES_FIXTURE;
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

export function denunciasDemo(): DenunciasResponse {
  return { total: 0, pagina: 1, tamanio: 25, items: [] };
}
