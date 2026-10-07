import type { BarraZona } from './estadisticas-publicas';
import { escapeHtml } from './html-escape';

/**
 * HTML que el mapa público arma con texto que viene de los datos. Todo valor de los datos se escapa acá,
 * antes de entrar al HTML: una dirección o un nombre con `<` no puede inyectar markup. Sin DOM, para
 * poder probarlo.
 */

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
