import { describe, expect, it } from 'vitest';
import type { Denuncia, HistorialEstado, Proyecto, Visita } from './api-admin';
import { armarCronologia, resumirTexto } from './cronologia';

const estado = (fecha: string, e = 'confirmada', extra: Partial<HistorialEstado> = {}): HistorialEstado => ({
  estado: e,
  fecha,
  nota: null,
  usuario: 'Solange',
  ...extra,
});

const visita = (id: number, extra: Partial<Visita> = {}): Visita => ({
  id,
  relevamiento_id: 42,
  tipo: 'realizada',
  fecha: '2026-09-30',
  notas: null,
  usuario: 'Solange',
  creado_en: '2026-10-01T12:00:00.000Z',
  ...extra,
});

const proyecto = (id: number, extra: Partial<Proyecto> = {}): Proyecto => ({
  id,
  numero_expediente: '1234/26',
  titulo: 'Demolición y saneamiento',
  estado: 'presentado',
  numero_resolucion: null,
  fecha_presentacion: '2026-08-15',
  enlace_siem: null,
  ...extra,
});

const denuncia = (id: number, extra: Partial<Denuncia> = {}): Denuncia => ({
  id,
  origen: 'web',
  tipo: 'baldio',
  estado: 'pendiente',
  direccion: null,
  descripcion: 'Texto de la denuncia que no va a la cronología',
  lat: null,
  lng: null,
  relevamiento_id: 42,
  tiene_contacto: true,
  creado_en: '2026-09-10T15:00:00.000Z',
  cantidad_imagenes: 0,
  ...extra,
});

describe('armarCronologia', () => {
  it('sin nada que mostrar devuelve una lista vacía', () => {
    expect(armarCronologia({ historial: [] })).toEqual([]);
  });

  it('mezcla estados, visitas, expedientes y denuncias, con lo más reciente primero', () => {
    const r = armarCronologia({
      historial: [estado('2026-07-01T00:00:00.000Z', 'carga'), estado('2026-09-01T00:00:00.000Z', 'confirmada')],
      visitas: [visita(5)],
      proyectos: [proyecto(9)],
      denuncias: [denuncia(3)],
    });
    expect(r.map((e) => e.clave)).toEqual(['visita-5', 'denuncia-3', 'estado-1', 'expediente-9', 'estado-0']);
  });

  it('el estado muestra su etiqueta, la nota en una línea y quién lo hizo', () => {
    const [e] = armarCronologia({ historial: [estado('2026-09-01', 'en_revision', { nota: 'Se pidió\n  informe', usuario: 'Ana' })] });
    expect(e).toMatchObject({ tipo: 'estado', titulo: 'Estado: En revisión', detalle: 'Se pidió informe', usuario: 'Ana', fechaTexto: '01/09/2026' });
  });

  it('la visita muestra tipo, fecha y un resumen de las notas', () => {
    const [e] = armarCronologia({ historial: [], visitas: [visita(1, { tipo: 'no_realizada', notas: 'Nadie atendió.' })] });
    expect(e).toMatchObject({ tipo: 'visita', titulo: 'Visita no realizada', detalle: 'Nadie atendió.', fechaTexto: '30/09/2026', usuario: 'Solange' });
  });

  it('una visita sin fecha se ubica por el momento en que se registró', () => {
    const r = armarCronologia({
      historial: [estado('2026-09-01')],
      visitas: [visita(1, { fecha: null, creado_en: '2026-09-20T12:00:00.000Z' })],
    });
    expect(r.map((e) => e.clave)).toEqual(['visita-1', 'estado-0']);
  });

  it('un expediente sin fecha de presentación no entra', () => {
    const r = armarCronologia({ historial: [], proyectos: [proyecto(1, { fecha_presentacion: null }), proyecto(2)] });
    expect(r.map((e) => e.clave)).toEqual(['expediente-2']);
    expect(r[0].detalle).toBe('Exp. 1234/26 · Demolición y saneamiento');
  });

  it('de la denuncia solo se muestra el tipo y el origen: ni el texto ni el contacto', () => {
    const [e] = armarCronologia({ historial: [], denuncias: [denuncia(1)] });
    expect(e).toMatchObject({ tipo: 'denuncia', titulo: 'Reporte de un vecino asociado', detalle: 'Baldío · Formulario web' });
    expect(JSON.stringify(e)).not.toContain('Texto de la denuncia');
  });

  it('el mismo día, el estado va antes que la visita; un empate exacto conserva el orden de llegada', () => {
    const r = armarCronologia({
      historial: [estado('2026-09-30')],
      visitas: [visita(1, { fecha: '2026-09-30' }), visita(2, { fecha: '2026-09-30' })],
    });
    expect(r.map((e) => e.clave)).toEqual(['estado-0', 'visita-1', 'visita-2']);
  });

  it('una fecha ilegible se descarta en vez de romper el orden', () => {
    const r = armarCronologia({ historial: [estado('no es una fecha'), estado('2026-09-01')] });
    expect(r.map((e) => e.clave)).toEqual(['estado-1']);
  });
});

describe('resumirTexto', () => {
  it('junta espacios y saltos de línea', () => {
    expect(resumirTexto('  uno\n\n dos   tres ')).toBe('uno dos tres');
  });

  it('corta lo largo con "…"', () => {
    const r = resumirTexto('a'.repeat(300), 20);
    expect(r).toHaveLength(20);
    expect(r?.endsWith('…')).toBe(true);
  });

  it('vacío o nulo es null', () => {
    expect(resumirTexto(null)).toBeNull();
    expect(resumirTexto('   ')).toBeNull();
  });
});
