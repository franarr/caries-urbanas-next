'use client';

import { useEffect } from 'react';
import { esDemo, getExpiracion, getToken, renovarSesion } from './api-admin';

/** Se renueva cuando falta menos de esto (§4: "cuando falte menos de 1 h"). */
export const MARGEN_RENOVACION_MS = 60 * 60 * 1000;
const REVISION_CADA_MS = 5 * 60 * 1000;

/**
 * ¿Toca renovar? Solo con el token vigente: si ya venció, el backend responde 401 y no hay a qué
 * renovarlo (hay que volver a entrar). Sin fecha de vencimiento conocida no se renueva.
 */
export function debeRenovar(expiraMs: number | null, ahoraMs: number, margenMs = MARGEN_RENOVACION_MS): boolean {
  if (expiraMs == null) return false;
  const falta = expiraMs - ahoraMs;
  return falta > 0 && falta < margenMs;
}

/**
 * Mantiene viva la sesión del panel: revisa al montar, al volver a la pestaña y cada 5 minutos, y
 * renueva el token antes de que venza. Un error se ignora a propósito: si fue un 401 `apiAdmin` ya
 * limpió la sesión y el layout redirige al login; si fue de red, se reintenta en la próxima revisión.
 */
export function useRenovarSesion(activa: boolean) {
  useEffect(() => {
    if (!activa) return;

    const revisar = () => {
      if (!getToken() || esDemo()) return;
      if (debeRenovar(getExpiracion(), Date.now())) void renovarSesion().catch(() => undefined);
    };
    const alVolver = () => {
      if (document.visibilityState === 'visible') revisar();
    };

    revisar();
    const intervalo = setInterval(revisar, REVISION_CADA_MS);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [activa]);
}
