import { describe, expect, it } from 'vitest';
import { filaZonaHtml } from './mapa-publico-html';

describe('filaZonaHtml', () => {
  it('arma la fila con el nombre, la cantidad y el ancho relativo al máximo', () => {
    const html = filaZonaHtml({ nombre: '0421', cantidad: 20 }, 40);
    expect(html).toContain('>0421</span>');
    expect(html).toContain('chart-bar-zona');
    expect(html).toContain('data-ancho="50"');
    expect(html).toContain('<span class="chart-count">20</span>');
  });

  it('la barra "Otras" lleva su clase y explica cuántas zonas junta', () => {
    const html = filaZonaHtml({ nombre: 'Otras (3)', cantidad: 8, zonasAgrupadas: 3 }, 8);
    expect(html).toContain('chart-bar-otras');
    expect(html).toContain('title="3 zonas más');
  });

  it('el ancho queda entre 0 y 100 aunque el máximo sea 0 o menor que la cantidad', () => {
    expect(filaZonaHtml({ nombre: 'A', cantidad: 5 }, 0)).toContain('data-ancho="0"');
    expect(filaZonaHtml({ nombre: 'A', cantidad: 50 }, 10)).toContain('data-ancho="100"');
  });

  it('un nombre con markup se escapa: no puede inyectar HTML', () => {
    const html = filaZonaHtml({ nombre: '"><img src=x onerror=alert(1)>', cantidad: 1 }, 1);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});
