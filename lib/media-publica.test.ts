import { describe, expect, it } from 'vitest';
import { origenDeApi, urlFotoPublica } from './media-publica';

describe('origenDeApi', () => {
  it('saca el dominio sin el prefijo /api', () => {
    expect(origenDeApi('https://cariesbackend-production.up.railway.app/api')).toBe('https://cariesbackend-production.up.railway.app');
    expect(origenDeApi('http://localhost:3000/api')).toBe('http://localhost:3000');
  });

  it('una URL inválida es null', () => {
    expect(origenDeApi('no es una url')).toBeNull();
  });
});

describe('urlFotoPublica', () => {
  const origen = 'https://api.example.com';

  it('antepone el dominio a la ruta de la foto', () => {
    expect(urlFotoPublica(origen, '/api/public/media/9')).toBe('https://api.example.com/api/public/media/9');
  });

  it('descarta rutas que no son de media pública', () => {
    for (const mala of ['/api/admin/media/9', '/api/public/media/9/../x', '/api/public/media/abc', 'https://evil.example/api/public/media/9', 'javascript:alert(1)', '', null, undefined, 9]) {
      expect(urlFotoPublica(origen, mala)).toBeNull();
    }
  });

  it('sin origen no arma nada', () => {
    expect(urlFotoPublica(null, '/api/public/media/9')).toBeNull();
  });
});
