'use client';

import { useSyncExternalStore } from 'react';

/**
 * Sesión del panel. El JWT vive en sessionStorage (muere al cerrar la
 * pestaña), nunca en localStorage: el panel muestra DNI y CUIT de personas.
 */
export type RolUsuario = 'admin' | 'tecnico' | 'lectura';

export interface UsuarioSesion {
  nombre: string;
  rol: RolUsuario;
}

const CLAVE_TOKEN = 'caries_token';
const CLAVE_USUARIO = 'caries_user';
const CLAVE_EXPIRA = 'caries_expira';

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return storage()?.getItem(CLAVE_TOKEN) ?? null;
}

export function setToken(token: string) {
  storage()?.setItem(CLAVE_TOKEN, token);
  notificar();
}

export function clearSession() {
  const s = storage();
  s?.removeItem(CLAVE_TOKEN);
  s?.removeItem(CLAVE_USUARIO);
  s?.removeItem(CLAVE_EXPIRA);
  notificar();
}

export function getUser(): UsuarioSesion | null {
  const raw = storage()?.getItem(CLAVE_USUARIO);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UsuarioSesion;
  } catch {
    return null;
  }
}

export function setUser(nombre: string, rol: RolUsuario) {
  storage()?.setItem(CLAVE_USUARIO, JSON.stringify({ nombre, rol }));
  notificar();
}

/** Cuándo vence el token (ms desde epoch), o `null` si no se conoce (modo demo, sesión anterior al cambio). */
export function getExpiracion(): number | null {
  const ms = Date.parse(storage()?.getItem(CLAVE_EXPIRA) ?? '');
  return Number.isNaN(ms) ? null : ms;
}

/** `expira_en` del login (ISO 8601), tal cual lo manda el backend. */
export function setExpiracion(expiraEn: string) {
  storage()?.setItem(CLAVE_EXPIRA, expiraEn);
}

/** Los roles que pueden escribir (alta, edición, estado, geo). `lectura` no. */
export function puedeEscribir(rol: string | null | undefined): boolean {
  return rol === 'admin' || rol === 'tecnico';
}

// ─── Hooks (sessionStorage como store externo) ──────────
// useSyncExternalStore evita el setState-en-efecto y el desajuste de
// hidratación: en el servidor no hay sesión (snapshot null) y en el cliente
// se lee sessionStorage después de hidratar.
const oyentes = new Set<() => void>();

function suscribir(cb: () => void) {
  oyentes.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    oyentes.delete(cb);
    window.removeEventListener('storage', cb);
  };
}

function notificar() {
  oyentes.forEach((cb) => cb());
}

let usuarioCacheRaw: string | null = null;
let usuarioCache: UsuarioSesion | null = null;

function snapshotUsuario(): UsuarioSesion | null {
  const raw = storage()?.getItem(CLAVE_USUARIO) ?? null;
  if (raw !== usuarioCacheRaw) {
    usuarioCacheRaw = raw;
    usuarioCache = raw ? (JSON.parse(raw) as UsuarioSesion) : null;
  }
  return usuarioCache;
}

export function useToken(): string | null {
  return useSyncExternalStore(suscribir, getToken, () => null);
}

export function useUsuarioSesion(): UsuarioSesion | null {
  return useSyncExternalStore(suscribir, snapshotUsuario, () => null);
}
