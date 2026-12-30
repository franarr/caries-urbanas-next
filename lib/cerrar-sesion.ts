import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clearSession } from './sesion';

/** Cierra la sesión, vacía la caché (tiene datos auditados) y vuelve al ingreso. */
export function useCerrarSesion(): () => void {
  const router = useRouter();
  const queryClient = useQueryClient();
  return () => {
    clearSession();
    queryClient.clear();
    router.push('/admin/login');
  };
}
