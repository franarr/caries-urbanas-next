# Tests

Vitest, para lógica pura de `lib/`. Nada de componentes (no hay jsdom ni React Testing Library) ni E2E.

## Correr los tests

```bash
npm test          # una corrida, la que se usa antes de un PR
npm run test:watch  # modo watch mientras desarrollás
```

## Qué cubren y por qué

Reglas de negocio del panel admin (Caries Urbanas): el conteo y las etiquetas de "datos pendientes", la validación de padrones/partidas, qué campos manda el PATCH de edición de un caso (incluida la coherencia patrimonio/patrimonio_tipo). Son reglas fáciles de romper sin querer en un refactor y caras de volver a probar a mano en las 3 superficies que las usan (mapa, dashboard, ficha).

Titularidad y contactos (`lib/titularidad.ts`): el orden y la suma por fuente ("Revisar" si no suma 100%), el parseo de porcentajes, y el diff que arma el PATCH con solo lo que cambió.

Navegación del panel (`lib/admin-nav.ts`, `lib/filtros-listado.ts`): cómo se leen `?caso=` y `?tab=` de la URL (qué valores son válidos y qué cae en el listado o en la pestaña `datos`), cómo se arma la URL, y que cambiar un filtro del listado vuelve a la primera página mientras que cambiar solo la página no.

Explícitamente afuera: componentes (se prueban a mano en el navegador), el cliente HTTP contra el backend real (solo se prueba con `fetch` simulado), y E2E.

El panel trabaja siempre con datos reales y no existe modo demo: en el navegador solo se mira. Los flujos que modifican datos (alta, edición, estado, visitas, titulares) se verifican con tests, nunca agregando ni borrando datos a mano.

## Cómo agregar un test

- Un archivo `*.test.ts` al lado del archivo que testea, dentro de `lib/` (ej. `lib/api-admin.ts` → `lib/api-admin.test.ts`).
- Importar `describe`/`it`/`expect` explícitamente desde `'vitest'` (no hay globals configurados).
- Un foco de assert por `it()`; nombres de test en español, describiendo el comportamiento esperado.
- Si el módulo tiene estado a nivel de módulo, restaurarlo entre tests (o usar un id distinto por test) para no pisar el estado de otro.
