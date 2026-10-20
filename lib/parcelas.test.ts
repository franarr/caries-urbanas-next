import { describe, expect, it } from 'vitest';
import { celdasDeLaVista, decodificarCeldaParcelas } from './parcelas';

describe('decodificarCeldaParcelas', () => {
  it('suma los desplazamientos desde la esquina de la celda y cierra el anillo', () => {
    // Celda -12142_-6328: esquina suroeste en (-60.71, -31.64)
    const [f] = decodificarCeldaParcelas('-12142_-6328', { p: [[[[1000, 2000, 100, 0, 0, 100, -100, 0]]]] });
    expect(f.properties).toEqual({});
    expect(f.geometry.coordinates).toEqual([[[
      [-60.709, -31.638],
      [-60.7089, -31.638],
      [-60.7089, -31.6379],
      [-60.709, -31.6379],
      [-60.709, -31.638],
    ]]]);
  });

  it('cada anillo arranca de nuevo desde la esquina; varias parcelas y polígonos', () => {
    const feats = decodificarCeldaParcelas('0_0', {
      p: [
        [[[1, 1, 1, 0, 0, 1], [5, 5, 1, 0, 0, 1]]],
        [[[2, 2, 1, 0, 0, 1]], [[3, 3, 1, 0, 0, 1]]],
      ],
    });
    expect(feats).toHaveLength(2);
    expect(feats[0].geometry.coordinates[0][1][0]).toEqual([0.000005, 0.000005]);
    expect(feats[1].geometry.coordinates).toHaveLength(2);
    expect(feats[1].geometry.coordinates[1][0][0]).toEqual([0.000003, 0.000003]);
  });
});

describe('celdasDeLaVista', () => {
  const existentes = new Set(['-12142_-6328', '-12141_-6328', '-12142_-6327']);

  it('devuelve solo las celdas con parcelas que cubren la vista, con margen', () => {
    const v = { oeste: -60.7095, sur: -31.6395, este: -60.7055, norte: -31.6355 };
    expect(celdasDeLaVista(v, existentes)?.sort()).toEqual(['-12141_-6328', '-12142_-6327', '-12142_-6328']);
  });

  it('el margen alcanza la celda vecina aunque la vista no la toque', () => {
    // Vista dentro de -12142_-6328, a 0.001° del borde este
    const v = { oeste: -60.708, sur: -31.639, este: -60.706, norte: -31.637 };
    expect(celdasDeLaVista(v, existentes)).toContain('-12141_-6328');
  });

  it('vista demasiado amplia: null', () => {
    const v = { oeste: -60.8, sur: -31.7, este: -60.6, norte: -31.5 };
    expect(celdasDeLaVista(v, existentes)).toBeNull();
  });
});
