'use client';

import { useSyncExternalStore } from 'react';

const CONSULTA = '(max-width: 768px)';

function suscribir(avisar: () => void): () => void {
  const mq = window.matchMedia(CONSULTA);
  mq.addEventListener('change', avisar);
  return () => mq.removeEventListener('change', avisar);
}

/** `true` hasta 768px, el mismo corte que el CSS del resto del panel. En el servidor y en la primera pintura es `false` (escritorio). */
export function useEsMobile(): boolean {
  return useSyncExternalStore(suscribir, () => window.matchMedia(CONSULTA).matches, () => false);
}
