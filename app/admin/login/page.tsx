'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, login, mensajeDeError } from '@/lib/api-admin';
import { DEMO_HABILITADO, loginDemo } from '@/lib/api-admin-demo';

export default function AdminLoginPage() {
  const router = useRouter();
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      await login(email.trim(), contrasena);
      // replace: el login no queda en el historial, así "atrás" no vuelve a él.
      router.replace('/admin');
    } catch (err: any) {
      // 401 es el mismo mensaje para email inexistente, inactivo o clave mal (§4).
      if (err?.status === 401) {
        setErrorMsg('Credenciales incorrectas');
      } else if (err?.status === 429) {
        setErrorMsg('Demasiados intentos, aguarde 15 minutos');
      } else {
        setErrorMsg(mensajeDeError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = () => {
    loginDemo('admin');
    router.replace('/admin');
  };

  return (
    <div className="login-page">
      <div className="login-main">
        <div className="login-card">
          <div className="login-head">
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

          {DEMO_HABILITADO && (
            <>
              <div className="login-divider">
                <span className="login-divider-text">acceso de evaluación</span>
              </div>

              <button type="button" onClick={handleDemo} className="btn-outline btn-block">
                Acceder en modo prototipo →
              </button>
            </>
          )}
        </div>
      </div>

      <footer className="login-footer">
        <span>Municipalidad de Santa Fe · Observatorio Urbano</span>
        <span>Sistema de Gestión de Inmuebles Ociosos</span>
      </footer>
    </div>
  );
}
