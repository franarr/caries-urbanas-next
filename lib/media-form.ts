/** Tipos de archivo que acepta el presign del backend (§8.18). No hay SVG ni HEIC. */
export const TIPOS_ARCHIVO_MEDIA = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

/** Tope por defecto del backend (`MEDIA_MAX_MB`=10). Si lo cambian allá, el presign responde 400 igual. */
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

/** Atributo `accept` del selector de archivo. */
export const ACCEPT_MEDIA = TIPOS_ARCHIVO_MEDIA.join(',');

/** Error para mostrar si el archivo no sirve, o `null` si está bien. Se avisa antes de pedir el presign. */
export function validarArchivo(archivo: { type: string; size: number }): string | null {
  if (!(TIPOS_ARCHIVO_MEDIA as readonly string[]).includes(archivo.type)) {
    return 'Solo se pueden subir fotos JPG, PNG o WebP, o documentos PDF.';
  }
  if (archivo.size <= 0) return 'El archivo está vacío.';
  if (archivo.size > MAX_MEDIA_BYTES) return `El archivo pesa más de ${MAX_MEDIA_BYTES / 1024 / 1024} MB.`;
  return null;
}

/** `AAAA-MM-DD` con la fecha local de `d`. */
export function fechaIso(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

/** Fecha de la toma: vacía → `null`; si no, `AAAA-MM-DD` real y que no sea futura. */
export function normalizarFecha(texto: string, hoy: Date = new Date()): { valor: string | null } | { error: string } {
  const t = texto.trim();
  if (!t) return { valor: null };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return { error: 'La fecha tiene que ser AAAA-MM-DD.' };
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) {
    return { error: 'La fecha no existe.' };
  }
  if (t > fechaIso(hoy)) return { error: 'La fecha de la toma no puede ser futura.' };
  return { valor: t };
}

export interface CambiosMedia {
  fecha?: string;
  descripcion?: string | null;
  visita_id?: number | null;
}

/**
 * Solo lo que cambió, para el PATCH (§8.18). `null` borra el epígrafe o la visita; la fecha no se puede
 * borrar desde acá: vacía se ignora.
 */
export function armarCambiosMedia(
  original: { fecha: string | null; descripcion: string | null; visita_id: number | null },
  form: { fecha: string | null; descripcion: string; visitaId: number | null },
): CambiosMedia {
  const cambios: CambiosMedia = {};
  const fechaOriginal = original.fecha?.slice(0, 10) ?? null;
  if (form.fecha && form.fecha !== fechaOriginal) cambios.fecha = form.fecha;
  const descripcion = form.descripcion.trim() || null;
  if (descripcion !== (original.descripcion?.trim() || null)) cambios.descripcion = descripcion;
  if (form.visitaId !== original.visita_id) cambios.visita_id = form.visitaId;
  return cambios;
}

/** `2,4 MB`, `310 KB`. */
export function formatearTamano(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Solo las fotos pueden ser públicas: un PDF no (el backend responde 400). */
export function puedePublicarse(media: { tipo: string }): boolean {
  return media.tipo === 'foto';
}
