# Flujo de ramas

Este repo usa 3 tipos de rama. La idea es que nada le llegue a producción (`main`) sin haber pasado antes por `staging`.

```
feat/xxx, fix/xxx  →  PR  →  staging  →  (cuando está probado)  →  PR  →  main
```

## Ramas

- **`main`** — Producción real. Solo recibe merges desde `staging`, nunca directo de un `feat/`/`fix/`.
- **`staging`** — Ambiente de pruebas. Acá vive el código "candidato a producción". Todo `feat/`/`fix/` se mergea acá primero.
- **`feat/<nombre>`** — Una funcionalidad nueva. Ej: `feat/edicion-caso`.
- **`fix/<nombre>`** — Una corrección de bug. Ej: `fix/ficha-pendientes-tipos`.

## Flujo de trabajo

1. Actualizá tu `staging` local antes de arrancar algo nuevo:
   ```bash
   git checkout staging
   git pull origin staging
   ```
2. Creá tu rama de trabajo **desde `staging`** (no desde `main`):
   ```bash
   git checkout -b feat/nombre-descriptivo
   ```
3. Trabajá, commiteá, pusheá tu rama:
   ```bash
   git push -u origin feat/nombre-descriptivo
   ```
4. Abrí un Pull Request con **base `staging`** (¡ojo con esto! GitHub a veces propone `main` por defecto — cambiar el base manualmente).
5. Una vez mergeado, `staging` queda actualizado. Probamos ahí (idealmente con un deploy de staging corriendo, ver más abajo).
6. Cuando lo que está en `staging` fue validado y se quiere pasar a producción, se abre un PR con base **`main`** y compare **`staging`**, y se mergea.

## Reglas simples

- Nunca mergear un PR directo a `main`. Siempre pasa por `staging` primero.
- Antes de abrir un PR, revisar que el **base branch** sea el correcto (`staging`, no `main`). Este fue justamente el error que tuvimos con el PR de `feat/edicion-caso`, que se mergeó contra la rama equivocada y no llegó a producción hasta corregirlo a mano.
- `staging` puede tener commits "en preparación" que todavía no están 100% probados — está bien, para eso existe. `main` no.
- Si `staging` tiene código roto, se arregla con un `fix/` normal (PR a `staging`), no se parchea directo.
- Antes de abrir un PR, correr `npm test` (ver `TESTING.md`) además de `tsc`, `lint` y `build`.

## Deploy de staging (recomendado)

Si el proyecto está en Vercel: en el dashboard del proyecto, Settings → Git, se puede asignar un dominio propio (ej. `staging.tudominio.com` o el preview URL automático) a la rama `staging`, así queda un ambiente vivo y compartido para probar antes de pasar a producción, sin depender de correr todo en local.
