import { describe, expect, it } from 'vitest';
import type { DeudaMunicipal, DeudaProvincial, TituloEjecutivo } from './api-admin';
import {
  armarDeudaMunicipal,
  armarDeudaProvincial,
  armarTituloEdicion,
  armarTituloNuevo,
  deudaMunicipalInicial,
  deudaProvincialInicial,
  fechaValida,
  parsearMonto,
  tituloInicial,
  type DeudaMunicipalForm,
} from './deuda-form';

describe('parsearMonto', () => {
  it('vacío es null (no hay monto)', () => {
    expect(parsearMonto('', 'TGI')).toEqual({ valor: null });
    expect(parsearMonto('   ', 'TGI')).toEqual({ valor: null });
  });

  it('acepta punto y coma decimales, y el formato es-AR con miles', () => {
    expect(parsearMonto('15230.5', 'TGI')).toEqual({ valor: 15230.5 });
    expect(parsearMonto('15230,5', 'TGI')).toEqual({ valor: 15230.5 });
    expect(parsearMonto('1.500,50', 'TGI')).toEqual({ valor: 1500.5 });
    expect(parsearMonto('182766', 'TGI')).toEqual({ valor: 182766 });
    expect(parsearMonto('0', 'TGI')).toEqual({ valor: 0 });
  });

  it('rechaza negativos, más de 2 decimales y texto', () => {
    for (const malo of ['-5', '10.123', '10,123', 'abc', '1e3', '$100']) {
      expect(parsearMonto(malo, 'Total TGI')).toEqual({ error: expect.stringContaining('Total TGI') });
    }
  });
});

describe('fechaValida', () => {
  it('acepta fechas reales y rechaza las imposibles o mal formadas', () => {
    expect(fechaValida('2026-02-28')).toBe(true);
    expect(fechaValida('2024-02-29')).toBe(true);
    expect(fechaValida('2026-02-31')).toBe(false);
    expect(fechaValida('2026-13-01')).toBe(false);
    expect(fechaValida('2026-2-1')).toBe(false);
    expect(fechaValida('')).toBe(false);
  });
});

const formMunicipal = (o: Partial<DeudaMunicipalForm> = {}): DeudaMunicipalForm => ({
  padron: '0123456789',
  fecha: '2026-02-01',
  tgiMensual: '',
  totalTgi: '',
  sobretasaBaldio: false,
  multa31bis: '',
  deudaVallas: '',
  exento: false,
  ...o,
});

describe('armarDeudaMunicipal', () => {
  it('alta: manda padrón, fecha y los dos booleanos; los montos vacíos se omiten (no se tocan)', () => {
    expect(armarDeudaMunicipal(formMunicipal())).toEqual({
      dto: { padron: '0123456789', fecha: '2026-02-01', sobretasa_baldio: false, exento: false },
    });
  });

  it('alta: los montos con valor viajan como número', () => {
    const r = armarDeudaMunicipal(formMunicipal({ tgiMensual: '15230,5', totalTgi: '182766', sobretasaBaldio: true }));
    expect(r).toEqual({
      dto: { padron: '0123456789', fecha: '2026-02-01', sobretasa_baldio: true, exento: false, tgi_mensual: 15230.5, total_tgi: 182766 },
    });
  });

  it('el padrón viaja como texto y conserva los ceros a la izquierda', () => {
    const r = armarDeudaMunicipal(formMunicipal({ padron: '00123' }));
    expect(r).toMatchObject({ dto: { padron: '00123' } });
  });

  const anterior: DeudaMunicipal = {
    padron: '0123456789', fecha: '2026-02-01', tgi_mensual: 15230.5, total_tgi: 182766,
    sobretasa_baldio: true, multa_31bis: null, deuda_vallas: null, exento: false,
  };

  it('edición: vaciar un monto que tenía valor manda null (borrarlo)', () => {
    const r = armarDeudaMunicipal(formMunicipal({ ...deudaMunicipalInicial(anterior), tgiMensual: '' }), anterior);
    expect(r).toMatchObject({ dto: { tgi_mensual: null, total_tgi: 182766 } });
  });

  it('edición: un monto que ya era null y sigue vacío no se manda', () => {
    const r = armarDeudaMunicipal(deudaMunicipalInicial(anterior), anterior);
    expect(r).toEqual({ dto: { padron: '0123456789', fecha: '2026-02-01', sobretasa_baldio: true, exento: false, tgi_mensual: 15230.5, total_tgi: 182766 } });
    expect('dto' in r && 'multa_31bis' in r.dto).toBe(false);
  });

  it('errores: sin padrón, fecha imposible o monto inválido', () => {
    expect(armarDeudaMunicipal(formMunicipal({ padron: '' }))).toEqual({ error: 'Elegí el padrón.' });
    expect(armarDeudaMunicipal(formMunicipal({ fecha: '2026-02-31' }))).toEqual({ error: 'Ingresá una fecha válida.' });
    expect(armarDeudaMunicipal(formMunicipal({ multa31bis: '-1' }))).toEqual({ error: expect.stringContaining('Multa 31 bis') });
  });

  it('exento viaja tal cual y no se confunde con deuda 0', () => {
    const r = armarDeudaMunicipal(formMunicipal({ exento: true }));
    expect(r).toMatchObject({ dto: { exento: true } });
    expect('dto' in r && 'total_tgi' in r.dto).toBe(false);
  });
});

describe('armarDeudaProvincial', () => {
  const anterior: DeudaProvincial = { partida: '0825000000000001', fecha: '2026-02-01', deuda_api: 98000, valuacion: null, exento: false };

  it('alta con deuda y sin valuación', () => {
    const r = armarDeudaProvincial({ partida: '0825000000000001', fecha: '2026-02-01', deudaApi: '98000', valuacion: '', exento: false });
    expect(r).toEqual({ dto: { partida: '0825000000000001', fecha: '2026-02-01', exento: false, deuda_api: 98000 } });
  });

  it('edición: borrar la deuda manda null', () => {
    const r = armarDeudaProvincial({ ...deudaProvincialInicial(anterior), deudaApi: '' }, anterior);
    expect(r).toMatchObject({ dto: { deuda_api: null } });
  });

  it('errores: sin partida o fecha inválida', () => {
    expect(armarDeudaProvincial({ partida: '', fecha: '2026-02-01', deudaApi: '', valuacion: '', exento: false })).toEqual({ error: 'Elegí la partida.' });
    expect(armarDeudaProvincial({ partida: 'x', fecha: 'mañana', deudaApi: '', valuacion: '', exento: false })).toEqual({ error: 'Ingresá una fecha válida.' });
  });
});

describe('títulos ejecutivos', () => {
  const titulo: TituloEjecutivo = { id: 9, padron: '0123456789', numero: '4521', anio: 2024, referencia: null };

  it('alta: solo el padrón es obligatorio y lo vacío no se manda', () => {
    expect(armarTituloNuevo({ padron: '0123456789', numero: '', anio: '', referencia: '' })).toEqual({ dto: { padron: '0123456789' } });
    expect(armarTituloNuevo({ padron: '0123456789', numero: ' 4521 ', anio: '2024', referencia: 'Juicio' }))
      .toEqual({ dto: { padron: '0123456789', numero: '4521', anio: 2024, referencia: 'Juicio' } });
  });

  it('alta: sin padrón o con año mal escrito es error', () => {
    expect(armarTituloNuevo({ padron: '', numero: '1', anio: '', referencia: '' })).toEqual({ error: 'Elegí el padrón.' });
    expect(armarTituloNuevo({ padron: 'p', numero: '1', anio: '24', referencia: '' })).toHaveProperty('error');
  });

  it('edición: manda solo lo que cambió', () => {
    expect(armarTituloEdicion({ ...tituloInicial(titulo), referencia: 'Juicio' }, titulo)).toEqual({ dto: { referencia: 'Juicio' } });
    expect(armarTituloEdicion({ ...tituloInicial(titulo), numero: '4522', anio: '2025' }, titulo)).toEqual({ dto: { numero: '4522', anio: 2025 } });
  });

  it('edición: vaciar un campo manda null', () => {
    expect(armarTituloEdicion({ ...tituloInicial(titulo), anio: '' }, titulo)).toEqual({ dto: { anio: null } });
  });

  it('edición sin cambios es error (un body vacío sería 400)', () => {
    expect(armarTituloEdicion(tituloInicial(titulo), titulo)).toEqual({ error: 'No cambiaste ningún dato.' });
  });
});
