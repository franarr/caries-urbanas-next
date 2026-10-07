'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorApi, getToken, login, loginConGoogle, mensajeDeError } from '@/lib/api-admin';
import { BotonGoogle, GOOGLE_CLIENT_ID } from '@/components/admin/BotonGoogle';

export default function AdminLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Con sesión abierta el login no tiene sentido (p. ej. al llegar con "atrás"): se
  // va al panel. Se lee el storage real y no el snapshot, que es null al hidratar.
  // Si el token venció, la primera llamada da 401, se limpia la sesión y vuelve acá sin ciclo.
  useEffect(() => {
    if (getToken() != null) router.replace('/admin');
  }, [router]);

  // El login no pasa por `apiAdmin`: su 401 llega como `ErrorApi` y significa "credenciales incorrectas".
  // Es el mismo mensaje para email inexistente, inactivo o clave mal (§4).
  const mensajeDeLogin = (err: unknown, mensaje401: string): string => {
    if (err instanceof ErrorApi && err.status === 401) return mensaje401;
    if (err instanceof ErrorApi && err.status === 429) return 'Demasiados intentos, aguarde 15 minutos';
    // Sin GOOGLE_CLIENT_ID en el backend, /auth/google responde 404.
    if (err instanceof ErrorApi && err.status === 404) return 'El ingreso con Google no está habilitado.';
    return mensajeDeError(err);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      await login(email.trim(), contrasena);
      // Lo que quedó en caché es de la sesión anterior (puede ser un error de 401).
      queryClient.clear();
      // replace: el login no queda en el historial, así "atrás" no vuelve a él.
      router.replace('/admin');
    } catch (err) {
      setErrorMsg(mensajeDeLogin(err, 'Credenciales incorrectas'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async (idToken: string) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginConGoogle(idToken);
      // Lo que quedó en caché es de la sesión anterior (puede ser un error de 401).
      queryClient.clear();
      router.replace('/admin');
    } catch (err) {
      setErrorMsg(mensajeDeLogin(err, 'Esa cuenta de Google no tiene acceso al panel.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-main">
        <div className="login-card">
          <div className="login-head">
            {/* Ya viene a su tamaño (2x de 240px): se sirve tal cual, sin pasar por el optimizador */}
            <Image src="/brand/logo-login.png" alt="Caries Urbanas" width={240} height={149} unoptimized preload className="login-logo" />
            <h1 className="login-title">Ingreso al Sistema</h1>
            <p className="login-subtitle">Caries Urbanas · Administración de relevamientos</p>
          </div>

          {errorMsg && <div className="form-error login-error">{errorMsg}</div>}

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-field">
              <label className="form-label" htmlFor="login-email">Usuario / Correo</label>
              <input
                id="login-email"
                type="text"
                required
                className="form-input"
                placeholder="usuario@santafe.gob.ar"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="login-contrasena">Contraseña</label>
              <input
                id="login-contrasena"
                type="password"
                required
                className="form-input"
                placeholder="••••••••••••"
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
              />
            </div>

            <button type="submit" disabled={loading} className="btn-main btn-block">
              {loading ? 'Verificando...' : 'Ingresar'}
            </button>
          </form>

          {GOOGLE_CLIENT_ID && (
            <>
              <div className="login-divider">
                <span className="login-divider-text">o</span>
              </div>
              <BotonGoogle onCredencial={handleGoogle} onError={setErrorMsg} />
            </>
          )}
        </div>
      </div>

      <footer className="login-footer">
        <span>Observatorio Data #Encuentro · Conocimiento para transformar la ciudad</span>
      </footer>
    </div>
  );
}
