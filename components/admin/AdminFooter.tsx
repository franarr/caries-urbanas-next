import { Suspense } from 'react';
import { AdminBarraMovil } from './AdminBarraMovil';

/** Pie del panel, el mismo en todas las secciones: en desktop el texto institucional; en mobile, la barra de navegación. */
export function AdminFooter() {
  return (
    <>
      <footer className="admin-footer">
        <span>Observatorio Data #Encuentro · Conocimiento para transformar la ciudad</span>
      </footer>
      {/* Lee la URL (useSearchParams): necesita su Suspense. */}
      <Suspense fallback={null}>
        <AdminBarraMovil />
      </Suspense>
    </>
  );
}
