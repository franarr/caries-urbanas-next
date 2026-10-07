import { describe, expect, it } from 'vitest';
import { aSugerencia, direccionCorta, textoAyudaUbicacion, urlBusqueda, urlInversa, type FeatureMapbox } from './geocodificacion';

const CALLE: FeatureMapbox = {
  id: 'address.1',
  place_name: 'San Martín 1234, Santa Fe, Santa Fe, Argentina',
  place_type: ['address'],
  text: 'San Martín',
  address: '1234',
  center: [-60.7051, -31.6489],
};

describe('direccionCorta', () => {
  it('en una dirección arma "calle altura", sin ciudad ni país', () => {
    expect(direccionCorta(CALLE)).toBe('San Martín 1234');
  });

  it('una calle sin altura queda solo con el nombre', () => {
    expect(direccionCorta({ ...CALLE, address: undefined })).toBe('San Martín');
  });

  it('un lugar (poi) usa su nombre aunque traiga otros datos', () => {
    expect(direccionCorta({ ...CALLE, place_type: ['poi'], text: 'Estación Belgrano', address: '1234' })).toBe('Estación Belgrano');
  });
});

describe('aSugerencia', () => {
  it('invierte el center de Mapbox ([lng, lat]) a lat/lng', () => {
    expect(aSugerencia(CALLE)).toEqual({
      id: 'address.1',
      direccion: 'San Martín 1234',
      detalle: 'San Martín 1234, Santa Fe, Santa Fe, Argentina',
      lat: -31.6489,
      lng: -60.7051,
    });
  });
});

describe('urlBusqueda', () => {
  const url = new URL(urlBusqueda('  San Martín 12 ', 'tok'));

  it('codifica el texto recortado en la ruta', () => {
    expect(url.pathname).toBe('/geocoding/v5/mapbox.places/San%20Mart%C3%ADn%2012.json');
  });

  it('acota a la caja de Santa Fe (lngMin,latMin,lngMax,latMax) y al país', () => {
    expect(url.searchParams.get('bbox')).toBe('-61.5,-32.5,-60,-31');
    expect(url.searchParams.get('country')).toBe('ar');
    expect(url.searchParams.get('access_token')).toBe('tok');
  });
});

describe('urlInversa', () => {
  it('va con lng,lat en ese orden y pide solo direcciones', () => {
    const url = new URL(urlInversa(-31.6489, -60.7051, 'tok'));
    expect(url.pathname).toBe('/geocoding/v5/mapbox.places/-60.705100,-31.648900.json');
    expect(url.searchParams.get('types')).toBe('address');
    expect(url.searchParams.get('limit')).toBe('1');
  });
});

describe('textoAyudaUbicacion', () => {
  it('con buscador de direcciones invita a hacer clic o buscar', () => {
    expect(textoAyudaUbicacion(true)).toBe('Hacé clic en el mapa o buscá la dirección más abajo.');
  });

  it('sin buscador pide la ubicación en el mapa y la dirección escrita a mano', () => {
    expect(textoAyudaUbicacion(false)).toBe('Hacé clic en el mapa para indicar la ubicación y agregá la dirección más abajo.');
  });
});
