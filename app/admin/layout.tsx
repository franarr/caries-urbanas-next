'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getToken, SesionVencida, useToken } from '@/lib/api-admin';
import './admin.css';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/admin/login';
  // null durante el SSR y la hidratación; después, lo que haya en sessionStorage.
  const token = useToken();
  const authorized = isLoginPage || token != null;

  // 401 centralizado: el token dura 8 h y no hay refresh. Cualquier query o
  // mutación que reciba SesionVencida manda al login; ningún componente lo
  // tiene que manejar por su cuenta (§4 y §11 del contrato).
  const [queryClient] = useState(() => {
    const alLogin = (err: unknown) => {
      if (err instanceof SesionVencida) router.replace('/admin/login');
    };
    return new QueryClient({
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
  });

  // Se lee el storage real y no el snapshot: durante la hidratación el
  // snapshot es null aunque haya sesión, y eso no puede disparar un redirect.
  useEffect(() => {
    if (!isLoginPage && getToken() == null) router.replace('/admin/login');
  }, [isLoginPage, token, router]);

  if (!authorized) {
    return (
      <div style={{ height: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
        <div style={{ fontFamily: 'var(--font-heading)', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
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
