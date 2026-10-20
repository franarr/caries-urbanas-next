import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ErrorApi,
  SesionVencida,
  apiAdmin,
  campoPendienteLabel,
  debeLimpiarSesion,
  fichaAResumen,
  login,
  loginConGoogle,
  mensajeDeError,
  nombreArchivoExport,
  pendientesDetalle,
  pendientesLabel,
  type FichaCompleta,
} from './api-admin';

/** Ficha mínima válida, basada en el ejemplo de §8.3 de apicaries/APICARIES.md. */
function fichaFixture(overrides: Partial<FichaCompleta> = {}): FichaCompleta {
  return {
    id: 42,
    nro_relevamiento: 17,
    tipo: 'carie',
    nombre: 'Ex frigorífico',
    direccion: 'San Martín 1234',
    direcciones_adicionales: [],
    descripcion: 'Predio sin uso desde 2011.',
    distrito: 'CENTRO',
    vecinal: 'Barrio Sur',
    zona_inmobiliaria: 'Z12',
    rou: 'R2a',
    territorio_manual: false,
    distrito_id: 7,
    vecinal_id: 12,
    zona_inmobiliaria_id: 4,
    rou_codigo: 'R2a',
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
    actualizado_en: '2026-09-01T18:22:10.481Z',
    padrones: ['11588'],
    partidas: ['1010203040506070'],
    proyectos: [],
    datos_pendientes: [],
    historial_estados: [],
    ...overrides,
  };
}

describe('fichaAResumen', () => {
  it('cuenta solo los datos pendientes con estado "pendiente"', () => {
    const ficha = fichaFixture({
      datos_pendientes: [
        { campo: 'partida', estado: 'pendiente', nota: null },
        { campo: 'titulares', estado: 'no_aplica', nota: 'Blanco parcelario.' },
        { campo: 'padron', estado: 'inexistente', nota: 'Se buscó y no hay.' },
      ],
    });

    expect(fichaAResumen(ficha).pendientes).toBe(1);
  });

  it('mapea el resto de los campos del resumen 1 a 1 desde la ficha', () => {
    const ficha = fichaFixture({
      datos_pendientes: [{ campo: 'direccion', estado: 'pendiente', nota: null }],
    });

    expect(fichaAResumen(ficha)).toEqual({
      id: ficha.id,
      nro_relevamiento: ficha.nro_relevamiento,
      tipo: ficha.tipo,
      nombre: ficha.nombre,
      direccion: ficha.direccion,
      direcciones_adicionales: ficha.direcciones_adicionales,
      distrito: ficha.distrito,
      vecinal: ficha.vecinal,
      zona_inmobiliaria: ficha.zona_inmobiliaria,
      rou: ficha.rou,
      estado_registro: ficha.estado_registro,
      patrimonio: ficha.patrimonio,
      pendientes: 1,
      lat: ficha.lat,
      lng: ficha.lng,
      actualizado_en: ficha.actualizado_en,
    });
  });
});

describe('pendientesLabel', () => {
  it('sin unidad: singular/plural igual que mapa y dashboard', () => {
    expect(pendientesLabel(1)).toBe('Falta 1');
    expect(pendientesLabel(2)).toBe('Faltan 2');
    expect(pendientesLabel(5)).toBe('Faltan 5');
  });

  it('con unidad: agrega el sustantivo, igual que la ficha', () => {
    expect(pendientesLabel(1, { singular: 'dato', plural: 'datos' })).toBe('Falta 1 dato');
    expect(pendientesLabel(3, { singular: 'dato', plural: 'datos' })).toBe('Faltan 3 datos');
  });

  it('n=0: no se renderiza hoy en ningún lugar (los 3 call sites filtran > 0), pero el string queda correcto', () => {
    expect(pendientesLabel(0)).toBe('Faltan 0');
    expect(pendientesLabel(0, { singular: 'dato', plural: 'datos' })).toBe('Faltan 0 datos');
  });
});

describe('campoPendienteLabel', () => {
  it.each([
    ['partida', 'Partida inmobiliaria'],
    ['padron', 'Padrón municipal'],
    ['titulares', 'Titulares'],
    ['direccion', 'Dirección'],
  ])('%s -> %s', (campo, esperado) => {
    expect(campoPendienteLabel(campo)).toBe(esperado);
  });

  it('campo desconocido: fallback capitalizado con espacios en vez de guiones bajos', () => {
    expect(campoPendienteLabel('estado_civil')).toBe('Estado civil');
  });
});

describe('mensajeDeError', () => {
  it('el 503 del bucket sin configurar muestra el mensaje del backend', () => {
    const msg = 'El almacenamiento de imágenes todavía no está configurado.';
    expect(mensajeDeError(new ErrorApi(503, [msg]))).toBe(msg);
  });

  it('cualquier otro 5xx sigue siendo el mensaje genérico', () => {
    expect(mensajeDeError(new ErrorApi(503, ['Service Unavailable']))).toMatch(/Error del servidor/);
    expect(mensajeDeError(new ErrorApi(500, ['boom']))).toMatch(/Error del servidor/);
  });
});

describe('sesión: 401', () => {
  /** sessionStorage mínimo para que `lib/sesion.ts` funcione en el entorno node de vitest. */
  function instalarEntorno(tokenInicial: string | null) {
    const almacen = new Map<string, string>(tokenInicial ? [['caries_token', tokenInicial]] : []);
    const sessionStorage = {
      getItem: (k: string) => almacen.get(k) ?? null,
      setItem: (k: string, v: string) => void almacen.set(k, v),
      removeItem: (k: string) => void almacen.delete(k),
    };
    vi.stubGlobal('window', { sessionStorage, addEventListener: () => {}, removeEventListener: () => {} });
    return almacen;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('debeLimpiarSesion: solo si el token usado sigue siendo el actual', () => {
    expect(debeLimpiarSesion('viejo', 'viejo')).toBe(true);
    expect(debeLimpiarSesion('viejo', 'nuevo')).toBe(false);
    expect(debeLimpiarSesion('viejo', null)).toBe(false); // otra petición ya la limpió
    expect(debeLimpiarSesion(null, null)).toBe(true);
    expect(debeLimpiarSesion(null, 'nuevo')).toBe(false);
  });

  it('un 401 con el token vigente limpia la sesión y lanza SesionVencida', async () => {
    const almacen = instalarEntorno('vigente');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 401, ok: false, json: async () => ({}) }));
    await expect(apiAdmin('/admin/catalogos')).rejects.toBeInstanceOf(SesionVencida);
    expect(almacen.has('caries_token')).toBe(false);
  });

  it('un 401 tardío de una petición hecha con el token viejo no borra el token nuevo', async () => {
    const almacen = instalarEntorno('viejo');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => {
        // Mientras la petición viaja, la persona vuelve a ingresar.
        almacen.set('caries_token', 'nuevo');
        return { status: 401, ok: false, json: async () => ({}) };
      }),
    );
    await expect(apiAdmin('/admin/catalogos')).rejects.toBeInstanceOf(SesionVencida);
    expect(almacen.get('caries_token')).toBe('nuevo');
  });

  it('el 401 del login son credenciales incorrectas: ErrorApi 401, no SesionVencida', async () => {
    instalarEntorno(null);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ status: 401, ok: false, json: async () => ({ message: 'Credenciales incorrectas' }) }),
    );
    const error = await login('a@b.c', 'mala').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).status).toBe(401);
  });

  it('el login no manda Authorization aunque haya un token viejo guardado', async () => {
    const almacen = instalarEntorno('viejo');
    const fetchMock = vi.fn().mockResolvedValue({
      status: 201,
      ok: true,
      json: async () => ({ token: 'nuevo', nombre: 'Ana', rol: 'tecnico', expira_en: '2026-10-08T00:00:00.000Z' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    await login('a@b.c', 'buena');
    const cabeceras = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(cabeceras.Authorization).toBeUndefined();
    expect(almacen.get('caries_token')).toBe('nuevo');
    expect(almacen.get('caries_expira')).toBe('2026-10-08T00:00:00.000Z');
  });

  it('el 401 del login con Google es una cuenta sin acceso: ErrorApi 401, no SesionVencida, y no toca la sesión', async () => {
    const almacen = instalarEntorno('vigente');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 401, ok: false, json: async () => ({}) }));
    const error = await loginConGoogle('id-token').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).status).toBe(401);
    expect(almacen.get('caries_token')).toBe('vigente');
  });
});

describe('pendientesDetalle', () => {
  it('uno: "Falta: ..." con la etiqueta legible', () => {
    expect(pendientesDetalle(['partida'])).toEqual({ texto: 'Falta: partida inmobiliaria', tooltip: null });
  });

  it('dos y tres: "Faltan: a y b" / "a, b y c"', () => {
    expect(pendientesDetalle(['padron', 'titulares']).texto).toBe('Faltan: padrón municipal y titulares');
    expect(pendientesDetalle(['partida', 'padron', 'direccion']).texto).toBe('Faltan: partida inmobiliaria, padrón municipal y dirección');
  });

  it('más de tres: solo la cantidad y la lista completa en el tooltip', () => {
    const r = pendientesDetalle(['partida', 'padron', 'titulares', 'direccion']);
    expect(r.texto).toBe('Faltan 4 datos');
    expect(r.tooltip).toBe('Faltan: partida inmobiliaria, padrón municipal, titulares y dirección');
  });

  it('sin pendientes no hay texto', () => {
    expect(pendientesDetalle([])).toEqual({ texto: '', tooltip: null });
  });
});

describe('nombreArchivoExport', () => {
  it('usa el nombre que manda el backend', () => {
    expect(nombreArchivoExport('attachment; filename="relevamientos-2026-10-20.xlsx"', 'xlsx')).toBe('relevamientos-2026-10-20.xlsx');
  });

  it('sin cabecera (o con un nombre raro) arma uno con la fecha de hoy', () => {
    const hoy = new Date(2026, 9, 5);
    expect(nombreArchivoExport(null, 'csv', hoy)).toBe('relevamientos-2026-10-05.csv');
    expect(nombreArchivoExport('attachment; filename="../../etc/passwd"', 'xlsx', hoy)).toBe('relevamientos-2026-10-05.xlsx');
  });
});
