import type { BarraZona } from './estadisticas-publicas';
import { escapeHtml } from './html-escape';

/**
 * HTML que el mapa público arma con texto que viene de los datos. Todo valor de los datos se escapa acá,
 * antes de entrar al HTML: una dirección o un nombre con `<` no puede inyectar markup. Sin DOM, para
 * poder probarlo.
 */

/** Un resultado del buscador: número, dirección o nombre, y distrito. El `id` también va escapado (es un atributo). */
export function resultadoBusquedaHtml(r: { id: unknown; nro: unknown; texto: unknown; distrito: unknown }): string {
  const nro = r.nro == null || r.nro === '' ? '—' : r.nro;
  return `
                <div class="search-result-item" data-id="${escapeHtml(r.id)}">
                    <div>
                        <div><strong>#${escapeHtml(nro)}</strong> — ${escapeHtml(r.texto || 'Sin dirección')}</div>
                        <div class="result-district">${escapeHtml(r.distrito)}</div>
                    </div>
                </div>`;
}

/** Separador entre los relevamientos y las direcciones de la ciudad en el buscador. */
export function encabezadoLugaresHtml(): string {
  return `
                <div class="search-results-encabezado">Direcciones</div>`;
}

/**
 * Una dirección cualquiera de la ciudad (Mapbox), para ver qué hay alrededor. El índice apunta a la lista
 * en memoria: la coordenada no viaja en el HTML.
 */
export function resultadoLugarHtml(r: { indice: number; texto: unknown; detalle: unknown }): string {
  return `
                <div class="search-result-item search-result-lugar" data-lugar="${escapeHtml(r.indice)}">
                    <div>
                        <div>${escapeHtml(r.texto || 'Dirección')}</div>
                        <div class="result-district">${escapeHtml(r.detalle)}</div>
                    </div>
                </div>`;
}

/** Casilla del filtro de distrito. El nombre va escapado tanto en el atributo `value` como en el texto. */
export function casillaDistritoHtml(nombre: unknown): string {
  return `
            <label class="layer-option layer-option-compacta">
                <input type="checkbox" value="${escapeHtml(nombre)}" class="dist-check" checked>
                <span class="check-custom"></span>
                ${escapeHtml(nombre)}
            </label>`;
}

/** Fila del gráfico de distribución por distrito. El ancho se asigna después desde `data-ancho` (0–100). */
export function filaDistritoHtml(nombre: unknown, cantidad: number, maximo: number): string {
  const ancho = maximo > 0 ? Math.max(0, Math.min(100, Math.round((cantidad / maximo) * 100))) : 0;
  return `
                <div class="chart-row">
                    <span class="chart-label-name">${escapeHtml(String(nombre ?? '').toLowerCase())}</span>
                    <div class="chart-bar-bg"><div class="chart-bar" data-ancho="${ancho}"></div></div>
                    <span class="chart-count">${escapeHtml(cantidad)}</span>
                </div>`;
}

/** Fila de la barra de zonificación. El ancho no va en el HTML: se pone después desde `data-ancho` (0–100). */
export function filaZonaHtml(barra: BarraZona, maximo: number): string {
  const ancho = maximo > 0 ? Math.max(0, Math.min(100, Math.round((barra.cantidad / maximo) * 100))) : 0;
  const agrupa = barra.zonasAgrupadas != null;
  const titulo = agrupa ? ` title="${escapeHtml(`${barra.zonasAgrupadas} zonas más, con pocos casos cada una`)}"` : '';
  return `
                <div class="chart-row">
                    <span class="chart-label-name chart-label-zona"${titulo}>${escapeHtml(barra.nombre)}</span>
                    <div class="chart-bar-bg"><div class="chart-bar ${agrupa ? 'chart-bar-otras' : 'chart-bar-zona'}" data-ancho="${ancho}"></div></div>
                    <span class="chart-count">${escapeHtml(barra.cantidad)}</span>
                </div>`;
}
