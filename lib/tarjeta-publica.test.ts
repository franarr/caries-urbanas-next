import { describe, expect, it } from 'vitest';
import { arrastreCierra, esMobile, fotosDeFicha, moverFoto, textoContadorFotos } from './tarjeta-publica';

const ORIGEN = 'https://api.ejemplo.test';

describe('fotosDeFicha', () => {
  it('arma el src con el origen de la API y conserva el epígrafe', () => {
    const r = fotosDeFicha(ORIGEN, [{ id: 9, url: '/api/public/media/9', descripcion: 'Frente' }]);
    expect(r).toEqual([{ src: `${ORIGEN}/api/public/media/9`, desc: 'Frente' }]);
  });

  it('sin fotos o con algo que no es lista devuelve []', () => {
    for (const v of [[], null, undefined, {}, 'x']) expect(fotosDeFicha(ORIGEN, v)).toEqual([]);
  });

  it('descarta rutas ajenas o peligrosas y epígrafes que no son texto', () => {
    const r = fotosDeFicha(ORIGEN, [
      { url: 'javascript:alert(1)' },
      { url: 'https://otro.test/api/public/media/1' },
      { url: '/api/public/media/2', descripcion: null },
      null,
    ]);
    expect(r).toEqual([{ src: `${ORIGEN}/api/public/media/2`, desc: '' }]);
  });
});

describe('moverFoto y contador', () => {
  it('da la vuelta en los dos sentidos', () => {
    expect(moverFoto(0, 3, 1)).toBe(1);
    expect(moverFoto(2, 3, 1)).toBe(0);
    expect(moverFoto(0, 3, -1)).toBe(2);
  });

  it('sin fotos se queda en 0', () => {
    expect(moverFoto(0, 0, 1)).toBe(0);
  });

  it('el contador solo aparece con más de una foto', () => {
    expect(textoContadorFotos(0, 1)).toBe('');
    expect(textoContadorFotos(0, 0)).toBe('');
    expect(textoContadorFotos(0, 3)).toBe('1/3');
    expect(textoContadorFotos(2, 3)).toBe('3/3');
  });
});

describe('gestos y corte mobile', () => {
  it('cierra al arrastrar hacia abajo lo suficiente, no hacia arriba', () => {
    expect(arrastreCierra(100, 200)).toBe(true);
    expect(arrastreCierra(100, 150)).toBe(false);
    expect(arrastreCierra(200, 100)).toBe(false);
  });

  it('menos de 768px es mobile', () => {
    expect(esMobile(412)).toBe(true);
    expect(esMobile(767)).toBe(true);
    expect(esMobile(768)).toBe(false);
  });
});
