'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getToken, SesionVencida, useToken } from '@/lib/api-admin';
import { useRenovarSesion } from '@/lib/sesion-renovacion';
import './admin.css';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/admin/login';
  // null durante el SSR y la hidratación; después, lo que haya en sessionStorage.
  const token = useToken();
  const authorized = isLoginPage || token != null;

  // El token dura 12 h y se renueva solo antes de vencer (§4).
  useRenovarSesion(token != null && !isLoginPage);

  // 401 centralizado: si el token venció (o ya no se puede renovar), cualquier query o
  // mutación que reciba SesionVencida manda al login; ningún componente lo
  // tiene que manejar por su cuenta (§4 y §11 del contrato).
  const [queryClient] = useState(() => {
    const alLogin = (err: unknown) => {
      if (!(err instanceof SesionVencida)) return;
      // Un 401 tardío de la sesión anterior no tiene que sacar a quien ya volvió a ingresar.
      if (getToken() != null) return;
      // Se vacía la caché: si no, las consultas en error de la sesión vencida siguen ahí al reingresar.
      cliente.clear();
      router.replace('/admin/login');
    };
    const cliente: QueryClient = new QueryClient({
      queryCache: new QueryCache({ onError: alLogin }),
      mutationCache: new MutationCache({ onError: alLogin }),
      defaultOptions: {
        queries: {
          refetchOnWindowFocus: false,
          retry: (fallos, err) => !(err instanceof SesionVencida) && fallos < 1,
        },
        mutations: { retry: false },
      },
    });
    return cliente;
  });

  // Se lee el storage real y no el snapshot: durante la hidratación el
  // snapshot es null aunque haya sesión, y eso no puede disparar un redirect.
  useEffect(() => {
    if (!isLoginPage && getToken() == null) router.replace('/admin/login');
  }, [isLoginPage, token, router]);

  if (!authorized) {
    return (
      <div className="admin-verificando">
        <div className="admin-verificando-texto">
          Verificando sesión...
        </div>
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
