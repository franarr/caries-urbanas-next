/**
 * Lógica del modal de bienvenida del mapa público: si abrirlo solo (primera visita) y las URLs del
 * video de YouTube. Sin React ni `window`, para poder probarla.
 */

export const CLAVE_BIENVENIDA = 'caries_bienvenida_vista';

/** Eventos de `window` con los que lib/mapLogic.ts abre la bienvenida: al terminar de cargar el mapa y desde el modal Info. */
export const EVENTO_MAPA_LISTO = 'caries:mapa-listo';
export const EVENTO_ABRIR_BIENVENIDA = 'caries:abrir-bienvenida';

/**
 * Se abre sola solo si nunca se marcó como vista. Si el almacenamiento no se puede leer (modo
 * privado, cookies bloqueadas) no se abre: no hay forma de recordarla y se abriría en cada visita.
 */
export function debeMostrarBienvenida(leer: () => string | null): boolean {
  try {
    return leer() === null;
  } catch {
    return false;
  }
}

/** Marca la bienvenida como vista. Si el almacenamiento falla no pasa nada. */
export function marcarBienvenidaVista(escribir: (valor: string) => void): void {
  try {
    escribir('1');
  } catch {
    // Sin almacenamiento: tampoco se va a abrir sola (ver debeMostrarBienvenida).
  }
}

/** ID de video de YouTube válido (11 caracteres) o null. */
export function idDeVideo(valor: string | null | undefined): string | null {
  const v = valor?.trim();
  return v && /^[\w-]{11}$/.test(v) ? v : null;
}

/** Miniatura del video. `maxresdefault` no existe para todos los videos: si falla se usa `hqdefault`. */
export function urlMiniatura(id: string, calidad: 'maxresdefault' | 'hqdefault' = 'maxresdefault'): string {
  return `https://i.ytimg.com/vi/${id}/${calidad}.jpg`;
}

/** Embed sin cookies; se carga recién al tocar play, por eso arranca con autoplay. */
export function urlEmbed(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
}

/** Lo que el mapa le pasa a la bienvenida con EVENTO_MAPA_LISTO: el total real de relevamientos y algunas fotos. */
export interface DatosBienvenida {
  total: number;
  fotos: string[];
}

/** Cuántas fotos de relevamientos lleva el mosaico de la bienvenida. */
export const FOTOS_MOSAICO = 6;

/** Hasta `n` elementos distintos al azar (Fisher-Yates parcial). No modifica la lista. */
export function elegirAlAzar<T>(lista: readonly T[], n: number, azar: () => number = Math.random): T[] {
  const copia = [...lista];
  const cantidad = Math.max(0, Math.min(n, copia.length));
  for (let i = 0; i < cantidad; i++) {
    const j = i + Math.floor(azar() * (copia.length - i));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia.slice(0, cantidad);
}

/**
 * Datos de la bienvenida a partir de los puntos que cargó el mapa. El total es el mismo que muestra el panel
 * de estadísticas sin filtros; las fotos salen de los puntos con `foto_id` válido (`urlDeFoto` devuelve null si no hay).
 */
export function datosBienvenida(
  features: readonly { properties?: Record<string, unknown> | null }[],
  urlDeFoto: (props: Record<string, unknown> | null | undefined) => string | null,
  n: number = FOTOS_MOSAICO,
  azar: () => number = Math.random,
): DatosBienvenida {
  const conFoto = features.map((f) => urlDeFoto(f.properties)).filter((src): src is string => !!src);
  return { total: features.length, fotos: elegirAlAzar([...new Set(conFoto)], n, azar) };
}

// Las variables NEXT_PUBLIC_* se reemplazan al compilar solo si se leen por su nombre completo.
/** Video de la bienvenida. Sin la variable (o con un ID inválido) el modal se muestra sin video. */
export const VIDEO_BIENVENIDA = idDeVideo(process.env.NEXT_PUBLIC_VIDEO_BIENVENIDA);
