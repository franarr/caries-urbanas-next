# Tests

Vitest, para lógica pura de `lib/`. Nada de componentes (no hay jsdom ni React Testing Library) ni E2E.

## Correr los tests

```bash
npm test          # una corrida, la que se usa antes de un PR
npm run test:watch  # modo watch mientras desarrollás
```

## Qué cubren y por qué

Reglas de negocio de un panel admin-demo (Caries Urbanas): el conteo y las etiquetas de "datos pendientes", la validación de padrones/partidas, qué campos manda el PATCH de edición de un caso (incluida la coherencia patrimonio/patrimonio_tipo), y los simuladores del modo demo (editar, marcar/deshacer un dato pendiente). Son reglas fáciles de romper sin querer en un refactor y caras de volver a probar a mano en las 3 superficies que las usan (mapa, dashboard, ficha).

Titularidad y contactos (`lib/titularidad.ts`): el orden y la suma por fuente ("Revisar" si no suma 100%), el parseo de porcentajes, y el diff que arma el PATCH con solo lo que cambió. Los simuladores demo de titulares y contactos (`lib/api-admin-demo-titularidad.test.ts`) prueban las reglas del contrato: 409 por persona duplicada (con `titularId`) o vínculo repetido, 404, 400, y que el rol `lectura` no recibe las claves.

Navegación del panel (`lib/admin-nav.ts`, `lib/filtros-listado.ts`): cómo se leen `?caso=` y `?tab=` de la URL (qué valores son válidos y qué cae en el listado o en la pestaña `datos`), cómo se arma la URL, y que cambiar un filtro del listado vuelve a la primera página mientras que cambiar solo la página no.

Explícitamente afuera: componentes (se prueban a mano en el navegador), el cliente HTTP real (`apiAdmin`/`fetch` y las ramas no-demo), y E2E.

**Gap conocido:** los simuladores demo de proyectos/expedientes (`ProyectoCatalogo`, `crearProyecto`, `vincularProyecto`, `desvincularProyecto`, el 409 por número de expediente repetido) todavía no tienen tests: ese código vive solo en la rama `feat/expedientes`, sin mergear a `staging`. Agregar esos tests cuando se mergee.

## Cómo agregar un test

- Un archivo `*.test.ts` al lado del archivo que testea, dentro de `lib/` (ej. `lib/api-admin.ts` → `lib/api-admin.test.ts`).
- Importar `describe`/`it`/`expect` explícitamente desde `'vitest'` (no hay globals configurados).
- Un foco de assert por `it()`; nombres de test en español, describiendo el comportamiento esperado.
- Si el módulo tiene estado a nivel de módulo (como `datosPendientesOverrides` en `api-admin-demo.ts`), usar un id distinto por test para no pisar el estado de otro.
