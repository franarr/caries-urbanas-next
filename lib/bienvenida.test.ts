import { describe, expect, it } from 'vitest';
import { debeMostrarBienvenida, idDeVideo, marcarBienvenidaVista, urlEmbed, urlMiniatura } from './bienvenida';

describe('debeMostrarBienvenida', () => {
  it('la primera vez (sin marca) se abre', () => {
    expect(debeMostrarBienvenida(() => null)).toBe(true);
  });

  it('si ya se vio no se abre', () => {
    expect(debeMostrarBienvenida(() => '1')).toBe(false);
    expect(debeMostrarBienvenida(() => '')).toBe(false);
  });

  it('si el almacenamiento falla no se abre (no puede recordarla)', () => {
    expect(debeMostrarBienvenida(() => { throw new Error('SecurityError'); })).toBe(false);
  });

  it('después de marcarla ya no se abre', () => {
    const datos = new Map<string, string>();
    expect(debeMostrarBienvenida(() => datos.get('k') ?? null)).toBe(true);
    marcarBienvenidaVista((v) => datos.set('k', v));
    expect(debeMostrarBienvenida(() => datos.get('k') ?? null)).toBe(false);
  });
});

describe('marcarBienvenidaVista', () => {
  it('si escribir falla no propaga el error', () => {
    expect(() => marcarBienvenidaVista(() => { throw new Error('QuotaExceededError'); })).not.toThrow();
  });
});

describe('video', () => {
  it('acepta IDs de YouTube y rechaza el resto', () => {
    expect(idDeVideo('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(idDeVideo('  a_b-c1234XY ')).toBe('a_b-c1234XY');
    expect(idDeVideo(undefined)).toBeNull();
    expect(idDeVideo('')).toBeNull();
    expect(idDeVideo('corto')).toBeNull();
    expect(idDeVideo('https://youtu.be/dQw4w9WgXcQ')).toBeNull();
  });

  it('arma la miniatura y el embed sin cookies', () => {
    expect(urlMiniatura('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
    expect(urlMiniatura('dQw4w9WgXcQ', 'hqdefault')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(urlEmbed('dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1');
  });
});
