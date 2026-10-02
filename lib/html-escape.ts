/**
 * Escapa un texto antes de meterlo en HTML armado a mano (popups de MapLibre). Todo dato que viene
 * de la base —dirección, nombre, distrito— pasa por acá: una dirección con `<` no puede inyectar markup.
 */
export function escapeHtml(valor: unknown): string {
  if (valor == null) return '';
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}
