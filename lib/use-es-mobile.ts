'use client';

import { useSyncExternalStore } from 'react';

const CONSULTA = '(max-width: 767px)';

function suscribir(avisar: () => void): () => void {
  const mq = window.matchMedia(CONSULTA);
  mq.addEventListener('change', avisar);
  return () => mq.removeEventListener('change', avisar);
}

/** `true` en pantallas de menos de 768px. En el servidor y en la primera pintura es `false` (escritorio). */
export function useEsMobile(): boolean {
  return useSyncExternalStore(suscribir, () => window.matchMedia(CONSULTA).matches, () => false);
}
