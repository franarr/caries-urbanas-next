'use client';

import { useEffect, useRef } from 'react';

/** Client ID de OAuth de Google. Sin él, el botón no se muestra y el login queda solo con email y contraseña. */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

const SCRIPT_GSI = 'https://accounts.google.com/gsi/client';

interface GoogleIdentity {
  accounts: {
    id: {
      initialize: (config: { client_id: string; callback: (r: { credential?: string }) => void }) => void;
      renderButton: (el: HTMLElement, opciones: Record<string, unknown>) => void;
    };
  };
}

function cargarScriptGoogle(): Promise<GoogleIdentity> {
  const existente = (window as unknown as { google?: GoogleIdentity }).google;
  if (existente?.accounts?.id) return Promise.resolve(existente);

  return new Promise((resolve, reject) => {
    const alCargar = () => {
      const g = (window as unknown as { google?: GoogleIdentity }).google;
      if (g?.accounts?.id) resolve(g);
      else reject(new Error('Google no respondió.'));
    };
    const previo = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_GSI}"]`);
    const script = previo ?? Object.assign(document.createElement('script'), { src: SCRIPT_GSI, async: true });
    script.addEventListener('load', alCargar, { once: true });
    script.addEventListener('error', () => reject(new Error('No se pudo cargar Google.')), { once: true });
    if (!previo) document.head.appendChild(script);
  });
}

interface BotonGoogleProps {
  /** Recibe el ID token de Google; el login real lo hace quien lo usa (`loginConGoogle`). */
  onCredencial: (idToken: string) => void;
  /** No se pudo cargar Google Identity Services (bloqueador, sin red). */
  onError: (mensaje: string) => void;
}

/** "Continuar con Google" (Google Identity Services). Se dibuja solo si hay `NEXT_PUBLIC_GOOGLE_CLIENT_ID`. */
export function BotonGoogle({ onCredencial, onError }: BotonGoogleProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  // Callbacks por ref: Google guarda el que recibe en `initialize` y no se vuelve a registrar en cada render.
  const alCredencial = useRef(onCredencial);
  const alError = useRef(onError);
  useEffect(() => {
    alCredencial.current = onCredencial;
    alError.current = onError;
  });

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelado = false;

    cargarScriptGoogle().then(
      (google) => {
        if (cancelado || !contenedor.current) return;
        try {
          google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (r) => {
              if (r.credential) alCredencial.current(r.credential);
            },
          });
          google.accounts.id.renderButton(contenedor.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            locale: 'es',
            width: contenedor.current.clientWidth || 316,
          });
        } catch (err) {
          console.error('[BotonGoogle] Google cargó pero no se pudo iniciar el botón:', err);
          alError.current('No se pudo iniciar el ingreso con Google. Usá tu correo y contraseña.');
        }
      },
      (err) => {
        // El script de accounts.google.com no llegó: bloqueador de anuncios o privacidad, firewall/proxy, DNS o sin red.
        console.error('[BotonGoogle] No se pudo descargar https://accounts.google.com/gsi/client:', err);
        if (!cancelado) alError.current('No se pudo cargar el ingreso con Google (¿bloqueador o red?). Usá tu correo y contraseña.');
      },
    );

    return () => {
      cancelado = true;
    };
  }, []);

  if (!GOOGLE_CLIENT_ID) return null;
  return <div ref={contenedor} className="login-google" />;
}
