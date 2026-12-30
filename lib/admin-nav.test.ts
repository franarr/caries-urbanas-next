import { describe, expect, it } from 'vitest';
import { keyFicha, menuDenunciasActivo, parseCasoParam, parseTabParam, parseVistaParam, urlAdmin } from './admin-nav';

describe('parseCasoParam', () => {
  it('un entero positivo es el id del caso', () => {
    expect(parseCasoParam('27')).toBe(27);
    expect(parseCasoParam('1')).toBe(1);
  });

  it('sin parámetro no hay caso', () => {
    expect(parseCasoParam(null)).toBeNull();
    expect(parseCasoParam(undefined)).toBeNull();
    expect(parseCasoParam('')).toBeNull();
  });

  it('texto, cero, negativos y decimales no son un caso', () => {
    expect(parseCasoParam('abc')).toBeNull();
    expect(parseCasoParam('0')).toBeNull();
    expect(parseCasoParam('-3')).toBeNull();
    expect(parseCasoParam('2.5')).toBeNull();
  });

  it('número con texto de más, ceros a la izquierda o notación científica no son un caso', () => {
    expect(parseCasoParam('27abc')).toBeNull();
    expect(parseCasoParam('027')).toBeNull();
    expect(parseCasoParam('1e3')).toBeNull();
    expect(parseCasoParam(' 27')).toBeNull();
  });

  it('un número más grande que un entero seguro no es un caso', () => {
    expect(parseCasoParam('99999999999999999999')).toBeNull();
  });
});

describe('parseTabParam', () => {
  it('reconoce todas las pestañas', () => {
    expect(parseTabParam('datos')).toBe('datos');
    expect(parseTabParam('titularidad')).toBe('titularidad');
    expect(parseTabParam('expedientes')).toBe('expedientes');
    expect(parseTabParam('deudas')).toBe('deudas');
    expect(parseTabParam('visitas')).toBe('visitas');
    expect(parseTabParam('fotos')).toBe('fotos');
  });

  it('una pestaña ausente o desconocida cae en `datos`', () => {
    expect(parseTabParam(null)).toBe('datos');
    expect(parseTabParam(undefined)).toBe('datos');
    expect(parseTabParam('titulares')).toBe('datos');
    expect(parseTabParam('')).toBe('datos');
  });
});

describe('urlAdmin', () => {
  it('sin caso es el listado', () => {
    expect(urlAdmin()).toBe('/admin');
    expect(urlAdmin({ caso: null })).toBe('/admin');
  });

  it('con caso agrega ?caso=', () => {
    expect(urlAdmin({ caso: 27 })).toBe('/admin?caso=27');
  });

  it('la pestaña viaja en &tab= y `datos` se omite', () => {
    expect(urlAdmin({ caso: 27, tab: 'titularidad' })).toBe('/admin?caso=27&tab=titularidad');
    expect(urlAdmin({ caso: 27, tab: 'expedientes' })).toBe('/admin?caso=27&tab=expedientes');
    expect(urlAdmin({ caso: 27, tab: 'datos' })).toBe('/admin?caso=27');
  });

  it('una pestaña sin caso se ignora', () => {
    expect(urlAdmin({ tab: 'titularidad' })).toBe('/admin');
  });

  it('lo que genera urlAdmin se lee igual con los parsers', () => {
    const url = new URL(urlAdmin({ caso: 27, tab: 'titularidad' }), 'http://localhost');
    expect(parseCasoParam(url.searchParams.get('caso'))).toBe(27);
    expect(parseTabParam(url.searchParams.get('tab'))).toBe('titularidad');
  });
});

describe('keyFicha', () => {
  it('es estable por id', () => {
    expect(keyFicha(27)).toEqual(['admin-ficha', 27]);
  });
});

describe('menuDenunciasActivo', () => {
  it('apagado por defecto: sin variable o vacía no se muestra el link', () => {
    expect(menuDenunciasActivo(undefined)).toBe(false);
    expect(menuDenunciasActivo(null)).toBe(false);
    expect(menuDenunciasActivo('')).toBe(false);
  });

  it('solo el valor "1" lo enciende', () => {
    expect(menuDenunciasActivo('1')).toBe(true);
    expect(menuDenunciasActivo('0')).toBe(false);
    expect(menuDenunciasActivo('true')).toBe(false);
  });
});

describe('vista del listado en mobile', () => {
  it('ida y vuelta por la URL', () => {
    for (const vista of ['mapa', 'media', 'lista'] as const) {
      const url = new URL(urlAdmin({ vista }), 'https://x.test');
      expect(parseVistaParam(url.searchParams.get('vista'))).toBe(vista);
    }
  });

  it('el mapa es la vista por defecto y no se escribe', () => {
    expect(urlAdmin({ vista: 'mapa' })).toBe('/admin');
    expect(parseVistaParam('otra')).toBe('mapa');
  });

  it('con un caso abierto la vista no viaja', () => {
    expect(urlAdmin({ caso: 27, vista: 'lista' })).toBe('/admin?caso=27');
  });
});
