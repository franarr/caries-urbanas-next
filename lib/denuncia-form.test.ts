import { describe, expect, it } from 'vitest';
import { armarDenuncia, type DenunciaFormValues } from './denuncia-form';

const casos = [
  { id: 42, nro_relevamiento: 17 },
  { id: 43, nro_relevamiento: 18 },
];

const valores = (o: Partial<DenunciaFormValues> = {}): DenunciaFormValues => ({
  tipo: 'baldio',
  descripcion: 'Baldío con pasto alto y basura acumulada.',
  direccion: 'Rivadavia al 3400',
  pin: null,
  contacto: '',
  nroCaso: '',
  estado: 'pendiente',
  ...o,
});

describe('armarDenuncia', () => {
  it('con lo mínimo arma el DTO sin claves vacías ni origen', () => {
    const r = armarDenuncia(valores(), casos);
    expect(r).toEqual({
      dto: { tipo: 'baldio', descripcion: 'Baldío con pasto alto y basura acumulada.', direccion: 'Rivadavia al 3400', estado: 'pendiente' },
    });
    expect('dto' in r && 'origen' in r.dto).toBe(false);
  });

  it('recorta espacios en descripción, dirección y contacto', () => {
    const r = armarDenuncia(valores({ descripcion: '  Casa abandonada hace años  ', direccion: '  San Martín 1  ', contacto: '  342-555  ' }), casos);
    expect(r).toMatchObject({ dto: { descripcion: 'Casa abandonada hace años', direccion: 'San Martín 1', contacto: '342-555' } });
  });

  it('descripción corta (menos de 10) o larga (más de 1000) es error', () => {
    expect(armarDenuncia(valores({ descripcion: 'corta' }), casos)).toHaveProperty('error');
    expect(armarDenuncia(valores({ descripcion: '   ' + 'a'.repeat(9) + '   ' }), casos)).toHaveProperty('error');
    expect(armarDenuncia(valores({ descripcion: 'a'.repeat(10) }), casos)).toHaveProperty('dto');
    expect(armarDenuncia(valores({ descripcion: 'a'.repeat(1000) }), casos)).toHaveProperty('dto');
    expect(armarDenuncia(valores({ descripcion: 'a'.repeat(1001) }), casos)).toHaveProperty('error');
  });

  it('sin dirección ni pin: error de ubicación', () => {
    expect(armarDenuncia(valores({ direccion: '  ' }), casos)).toEqual({ error: 'Indicá la ubicación: la dirección o un punto en el mapa.' });
  });

  it('solo con pin alcanza, y lat/lng viajan juntas', () => {
    const r = armarDenuncia(valores({ direccion: '', pin: { lat: -31.64, lng: -60.7 } }), casos);
    expect(r).toMatchObject({ dto: { lat: -31.64, lng: -60.7 } });
    expect('dto' in r && 'direccion' in r.dto).toBe(false);
  });

  it('pin fuera de la caja de Santa Fe es error', () => {
    expect(armarDenuncia(valores({ pin: { lat: -34.6, lng: -58.4 } }), casos)).toEqual({ error: 'El punto cae fuera de la ciudad de Santa Fe.' });
  });

  it('contacto de más de 200 caracteres es error', () => {
    expect(armarDenuncia(valores({ contacto: 'x'.repeat(201) }), casos)).toHaveProperty('error');
    expect(armarDenuncia(valores({ contacto: 'x'.repeat(200) }), casos)).toHaveProperty('dto');
  });

  it('el número de caso se traduce al id del relevamiento', () => {
    expect(armarDenuncia(valores({ nroCaso: ' 17 ' }), casos)).toMatchObject({ dto: { relevamiento_id: 42 } });
  });

  it('un número de caso inexistente o inválido es error', () => {
    expect(armarDenuncia(valores({ nroCaso: '999' }), casos)).toEqual({ error: 'No existe el caso N° 999.' });
    expect(armarDenuncia(valores({ nroCaso: '17a' }), casos)).toHaveProperty('error');
    expect(armarDenuncia(valores({ nroCaso: '-1' }), casos)).toHaveProperty('error');
  });

  it('manda el estado elegido', () => {
    expect(armarDenuncia(valores({ estado: 'en_curso' }), casos)).toMatchObject({ dto: { estado: 'en_curso' } });
  });
});
