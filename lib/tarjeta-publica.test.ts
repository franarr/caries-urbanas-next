import { describe, expect, it } from 'vitest';
import { arrastreCierra, direccionesAdicionalesDe, esMobile, fotoDeListado, fotosDeFicha, marcarSinFoto, moverFoto, planEncuadre, tarjetaDebeCerrarPorZoom, textoContadorFotos } from './tarjeta-publica';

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

describe('fotoDeListado', () => {
  it('con foto_id arma la portada y reserva el recuadro', () => {
    expect(fotoDeListado(ORIGEN, { foto_id: 9 })).toEqual({ reservar: true, src: `${ORIGEN}/api/public/media/9` });
  });

  it('foto_id null: sin recuadro', () => {
    expect(fotoDeListado(ORIGEN, { foto_id: null })).toEqual({ reservar: false, src: null });
  });

  it('si el listado no informa foto_id se asume que hay foto', () => {
    expect(fotoDeListado(ORIGEN, {})).toEqual({ reservar: true, src: null });
    expect(fotoDeListado(ORIGEN, undefined)).toEqual({ reservar: true, src: null });
  });

  it('un foto_id raro no reserva recuadro', () => {
    expect(fotoDeListado(ORIGEN, { foto_id: 'x' })).toEqual({ reservar: false, src: null });
    expect(fotoDeListado(ORIGEN, { foto_id: 0 })).toEqual({ reservar: false, src: null });
  });
});

describe('planEncuadre', () => {
  const base = { contAlto: 800, top: 110, bottom: 12 };

  it('con espacio de sobra no mueve el mapa y abre debajo del punto', () => {
    expect(planEncuadre({ ...base, alto: 300 })).toEqual({ anchor: 'top', dy: 0 });
  });

  it('si la tarjeta no cabe debajo del centro, sube el punto lo justo', () => {
    // centro 400, la tarjeta de 500 llega a 400+14+500=914 > 788: el punto sube hasta y=274
    expect(planEncuadre({ ...base, alto: 500 })).toEqual({ anchor: 'top', dy: -126 });
  });

  it('elige el lado que menos mueve el mapa', () => {
    // tarjeta alta y punto centrado: arriba exige y>=110+520+14=644 (dy 244); abajo exige y<=800-12-520-14=254 (dy -146)
    expect(planEncuadre({ ...base, alto: 520 })).toEqual({ anchor: 'top', dy: -146 });
  });

  it('nunca deja la tarjeta bajo el buscador', () => {
    for (const alto of [200, 350, 500, 600]) {
      const { anchor, dy } = planEncuadre({ ...base, alto });
      const y = 400 + dy;
      const arriba = anchor === 'top' ? y + 14 : y - 14 - alto;
      expect(arriba).toBeGreaterThanOrEqual(base.top);
      expect(arriba + alto).toBeLessThanOrEqual(base.contAlto - base.bottom);
    }
  });

  it('si no entra por ningún lado, la apoya contra el margen de arriba', () => {
    expect(planEncuadre({ ...base, alto: 760 })).toEqual({ anchor: 'top', dy: 110 - 14 - 400 });
  });
});

describe('marcarSinFoto', () => {
  it('foto_id null pasa a 0 y después se lee como sin foto', () => {
    const features = [{ properties: { foto_id: null } }, { properties: { foto_id: 5 } }, { properties: {} }];
    marcarSinFoto(features);
    expect(features[0].properties.foto_id).toBe(0);
    expect(fotoDeListado(ORIGEN, features[0].properties).reservar).toBe(false);
    expect(features[1].properties.foto_id).toBe(5);
    expect('foto_id' in features[2].properties).toBe(false);
  });

  it('ignora lo que no es una lista', () => {
    expect(() => marcarSinFoto(undefined)).not.toThrow();
  });
});

describe('tarjetaDebeCerrarPorZoom', () => {
  it('se cierra al alejar el mapa más allá del umbral y no al acercarlo', () => {
    expect(tarjetaDebeCerrarPorZoom(16.5)).toBe(false);
    expect(tarjetaDebeCerrarPorZoom(14.5)).toBe(false);
    expect(tarjetaDebeCerrarPorZoom(14.4)).toBe(true);
    expect(tarjetaDebeCerrarPorZoom(12.5)).toBe(true);
  });
});

describe('direccionesAdicionalesDe', () => {
  it('acepta la lista del geojson y la versión en texto JSON de MapLibre', () => {
    expect(direccionesAdicionalesDe(['Belgrano 10', ''])).toEqual(['Belgrano 10']);
    expect(direccionesAdicionalesDe('["Mitre 5"]')).toEqual(['Mitre 5']);
  });

  it('cualquier otra cosa es "sin otros domicilios"', () => {
    expect(direccionesAdicionalesDe(undefined)).toEqual([]);
    expect(direccionesAdicionalesDe('no es json')).toEqual([]);
    expect(direccionesAdicionalesDe([3, null])).toEqual([]);
  });
});
