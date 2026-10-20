import { describe, expect, it } from 'vitest';
import { casillaDistritoHtml, encabezadoLugaresHtml, filaDistritoHtml, filaZonaHtml, resultadoBusquedaHtml, resultadoLugarHtml } from './mapa-publico-html';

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
});

// ─── Seguridad ───────────────────────────────────────────────────────────────
// Todo texto que viene de los datos (dirección, nombre, distrito, id) se escapa antes de entrar al HTML.

const PAYLOADS = [
  '<script>alert(1)</script>',
  '"><img src=x onerror=alert(1)>',
  "' onmouseover='alert(1)",
  '<svg/onload=alert(1)>',
  '" autofocus onfocus="alert(1)',
];

/**
 * Las etiquetas del fragmento, con el contenido de los atributos en blanco. Si un dato logra abrir una
 * etiqueta nueva o agregar un atributo, la firma cambia respecto de la de un texto normal.
 */
function firmaDeEtiquetas(html: string): string {
  return (html.match(/<[^>]*>/g) ?? []).map((t) => t.replace(/"[^"]*"/g, '""')).join('');
}

/** El HTML armado con un payload tiene exactamente las mismas etiquetas y atributos que con un texto normal. */
function noInyectaMarkup(armar: (valor: string) => string, payload: string) {
  const html = armar(payload);
  expect(firmaDeEtiquetas(html)).toBe(firmaDeEtiquetas(armar('texto normal')));
  // y el payload no aparece crudo: los caracteres que abren etiquetas o cierran atributos van como entidades
  expect(html).not.toContain(payload);
}

describe('resultadoBusquedaHtml', () => {
  it('arma el resultado con número, dirección y distrito', () => {
    const html = resultadoBusquedaHtml({ id: 42, nro: 17, texto: 'San Martín 1234', distrito: 'CENTRO' });
    expect(html).toContain('data-id="42"');
    expect(html).toContain('<strong>#17</strong>');
    expect(html).toContain('San Martín 1234');
    expect(html).toContain('>CENTRO</div>');
  });

  it('sin número ni dirección usa los textos de respaldo', () => {
    const html = resultadoBusquedaHtml({ id: 1, nro: null, texto: '', distrito: null });
    expect(html).toContain('#—');
    expect(html).toContain('Sin dirección');
  });

  it.each(PAYLOADS)('escapa %s en la dirección', (payload) => {
    noInyectaMarkup((v) => resultadoBusquedaHtml({ id: 1, nro: 1, texto: v, distrito: 'CENTRO' }), payload);
  });

  it.each(PAYLOADS)('escapa %s en el distrito', (payload) => {
    noInyectaMarkup((v) => resultadoBusquedaHtml({ id: 1, nro: 1, texto: 'x', distrito: v }), payload);
  });

  it.each(PAYLOADS)('escapa %s en el número', (payload) => {
    noInyectaMarkup((v) => resultadoBusquedaHtml({ id: 1, nro: v, texto: 'x', distrito: 'CENTRO' }), payload);
  });

  it.each(PAYLOADS)('escapa %s en el id, que va dentro de un atributo', (payload) => {
    noInyectaMarkup((v) => resultadoBusquedaHtml({ id: v, nro: 1, texto: 'x', distrito: 'CENTRO' }), payload);
  });
});

describe('casillaDistritoHtml', () => {
  it('pone el nombre en el value y en el texto', () => {
    const html = casillaDistritoHtml('LA COSTA');
    expect(html).toContain('value="LA COSTA"');
    expect(html).toMatch(/LA COSTA\s*<\/label>/);
  });

  it.each(PAYLOADS)('escapa %s: no puede cerrar el atributo value ni abrir etiquetas', (payload) => {
    noInyectaMarkup((v) => casillaDistritoHtml(v), payload);
    // dentro del value solo quedan entidades: ni comillas ni ángulos
    const value = casillaDistritoHtml(payload).match(/value="([^"]*)"/)?.[1] ?? '';
    expect(value).not.toMatch(/["'<>]/);
  });
});

describe('filaDistritoHtml', () => {
  it('muestra el nombre en minúsculas, la cantidad y el ancho relativo', () => {
    const html = filaDistritoHtml('CENTRO', 50, 100);
    expect(html).toContain('>centro</span>');
    expect(html).toContain('data-ancho="50"');
    expect(html).toContain('<span class="chart-count">50</span>');
  });

  it.each(PAYLOADS)('escapa %s en el nombre del distrito', (payload) => {
    // el nombre se pasa a minúsculas para mostrarlo: se compara contra esa forma
    const html = filaDistritoHtml(payload, 1, 1);
    expect(firmaDeEtiquetas(html)).toBe(firmaDeEtiquetas(filaDistritoHtml('texto normal', 1, 1)));
    expect(html).not.toContain(payload.toLowerCase());
  });
});

describe('filaZonaHtml: seguridad', () => {
  it.each(PAYLOADS)('escapa %s en el nombre de la zona', (payload) => {
    noInyectaMarkup((v) => filaZonaHtml({ nombre: v, cantidad: 1 }, 1), payload);
  });
});

describe('resultadoLugarHtml', () => {
  it('escapa la dirección y el detalle, y no lleva la coordenada en el HTML', () => {
    const html = resultadoLugarHtml({ indice: 2, texto: 'San Martín <b>1234</b>', detalle: 'Santa Fe & Co' });
    expect(html).toContain('data-lugar="2"');
    expect(html).toContain('San Martín &lt;b&gt;1234&lt;/b&gt;');
    expect(html).toContain('Santa Fe &amp; Co');
    expect(html).not.toContain('-31.');
  });

  it('el encabezado de direcciones es texto fijo', () => {
    expect(encabezadoLugaresHtml()).toContain('Direcciones');
  });
});
