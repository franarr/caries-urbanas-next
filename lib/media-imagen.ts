/** Lado máximo de una foto subida: alcanza de sobra para ver el lote y evita mandar los 10 MB del celular. */
export const MAX_LADO_FOTO = 2200;
/** Por debajo de este peso y de ese lado, la foto se sube tal cual. */
export const UMBRAL_REDUCIR_BYTES = 2 * 1024 * 1024;

/** Tamaño de destino manteniendo la proporción; `cambia` es falso si ya entra en `max`. */
export function calcularTamano(ancho: number, alto: number, max: number = MAX_LADO_FOTO): { ancho: number; alto: number; cambia: boolean } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= max) return { ancho, alto, cambia: false };
  const factor = max / mayor;
  return { ancho: Math.max(1, Math.round(ancho * factor)), alto: Math.max(1, Math.round(alto * factor)), cambia: true };
}

/** Si hay que recomprimir: la foto pesa de más o es más grande que el lado máximo. */
export function debeReducir(bytes: number, ancho: number, alto: number): boolean {
  return bytes > UMBRAL_REDUCIR_BYTES || calcularTamano(ancho, alto).cambia;
}

/**
 * Reduce una foto grande a JPEG (el backend recomienda comprimir en el cliente, §8.18). Al pasar por el
 * canvas se pierde el EXIF, incluida la ubicación GPS. Los PDF, las fotos chicas y cualquier falla del
 * navegador devuelven el archivo original.
 */
export async function reducirImagen(archivo: File): Promise<File> {
  if (!archivo.type.startsWith('image/') || typeof createImageBitmap !== 'function') return archivo;
  try {
    const bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    try {
      if (!debeReducir(archivo.size, bitmap.width, bitmap.height)) return archivo;
      const { ancho, alto } = calcularTamano(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = ancho;
      canvas.height = alto;
      const ctx = canvas.getContext('2d');
      if (!ctx) return archivo;
      ctx.fillStyle = '#fff'; // un PNG con transparencia no puede quedar sobre negro al pasar a JPEG
      ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(bitmap, 0, 0, ancho, alto);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (!blob || blob.size >= archivo.size) return archivo;
      return new File([blob], archivo.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: archivo.lastModified });
    } finally {
      bitmap.close();
    }
  } catch {
    return archivo;
  }
}

/**
 * Para las fotos de un vecino (§7.6): **siempre** redibuja la imagen en un canvas y la exporta a JPEG, lo
 * que descarta todos los metadatos (ubicación exacta de quien la sacó, fecha, modelo del teléfono) y de paso
 * la achica. Si el navegador no puede decodificarla devuelve `null`: la original no se manda nunca, porque
 * todavía tendría el EXIF.
 */
export async function limpiarImagen(archivo: File): Promise<File | null> {
  if (!archivo.type.startsWith('image/') || typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    try {
      const { ancho, alto } = calcularTamano(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = ancho;
      canvas.height = alto;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(bitmap, 0, 0, ancho, alto);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (!blob || blob.size === 0) return null;
      return new File([blob], archivo.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}
