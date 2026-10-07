import { describe, expect, it } from 'vitest';
import { ErrorApi, campoPendienteLabel, fichaAResumen, mensajeDeError, pendientesLabel, type FichaCompleta } from './api-admin';

/** Ficha mínima válida, basada en el ejemplo de §8.3 de apicaries/APICARIES.md. */
function fichaFixture(overrides: Partial<FichaCompleta> = {}): FichaCompleta {
  return {
    id: 42,
    nro_relevamiento: 17,
    tipo: 'carie',
    nombre: 'Ex frigorífico',
    direccion: 'San Martín 1234',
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
