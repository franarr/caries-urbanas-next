# API — guía para el frontend

Documento para quien desarrolla el frontend (Next.js): el mapa público y el
panel `/admin`. Describe **lo que hoy existe y corre**, no lo planificado.
Lo que falta está en §10 para que no diseñes pantallas contra endpoints que
todavía no existen.

Contexto del dominio y reglas del proyecto: [`CLAUDE.md`](CLAUDE.md).
Estado del backend: [`PENDIENTES.md`](PENDIENTES.md).

---

## 1. Conectarse

| | |
|---|---|
| Prefijo global | `/api` — **todas** las rutas lo llevan |
| Local | `http://localhost:3000/api` |
| Producción | `https://<dominio-del-backend>/api` (pedímelo, es el dominio de Railway) |
| Sonda de vida | `GET /api/health` → `ok` en texto plano, no toca la base |

Dos cosas tienen que pasar antes de que tu primer `fetch` funcione:

1. **Tu origen tiene que estar en el CORS del backend.** La variable
   `CORS_ORIGENES` es una lista separada por comas, **sin comodines y sin
   barra final** (`https://caries.santafeciudad.gov.ar,http://localhost:3000`).
   Si tu origen no está, el navegador bloquea hasta el `GET` del mapa.
   Pasame los orígenes que vas a usar (local + preview de Vercel + dominio
   final) y los agrego.
2. **Necesitás un usuario del panel** para todo lo de `/admin`. Los creo yo
   con `pnpm usuario:crear` (el script imprime una contraseña aleatoria una
   sola vez). Decime qué rol querés: `admin`, `tecnico` o `lectura`.

Métodos habilitados por CORS: **GET, POST, PATCH, PUT y DELETE**. PUT y
DELETE existen solo en el panel: marcar datos pendientes (§8.12) y quitar
vínculos o contactos (§8.13–§8.15). Un relevamiento nunca se borra (§8.7). `credentials: false`: el navegador no manda cookies
cross-origin, la sesión viaja siempre en el header `Authorization`.

---

## 2. Las tres reglas que el frontend no puede romper

La base tiene datos personales de titulares (DNI, CUIT, domicilio) bajo la
**Ley 25.326**. El backend está construido en capas para que una filtración
sea imposible aunque alguien se equivoque, pero hay tres cosas que solo
podés cuidar vos:

1. **Nunca mandes el token a un endpoint público, ni al revés.** Son dos
   superficies distintas con dos pools de Postgres distintos. `/api/public/*`
   no devuelve PII ni aunque quisieras (el rol de esa conexión no tiene
   permiso de lectura sobre el schema `restringido`), pero mezclar clientes
   es cómo empiezan los accidentes.
2. **Lo que devuelve `/admin/relevamientos/:id/completo` no se cachea en
   disco ni se loguea.** Titulares y contactos van a la pantalla y mueren
   ahí: nada de `localStorage`, nada de `console.log(ficha)` en producción,
   nada de mandarlo a un servicio de analytics o de error tracking.
3. **Cada llamada a `/completo` escribe una fila de auditoría** en
   `restringido.acceso_log`. Es una obligación legal, no un contador: no
   hagas polling, ni revalidación automática cada X segundos, ni un
   prefetch de la ficha al pasar el mouse por una fila de la grilla. Se
   pide cuando una persona la abre.

---

## 3. Convenciones

**Fechas.** `creado_en` y `actualizado_en` son timestamps ISO 8601. El JSON
del mapa lo arma Postgres (`…+00:00`) y el de las fichas lo arma Node
(`…Z`); `new Date()` parsea los dos igual.

**Ojo con `historial_estados[].fecha`.** En la base es un `DATE` (sin hora)
pero llega como timestamp a medianoche UTC. `new Date(f).toLocaleDateString()`
en un navegador argentino te va a mostrar **el día anterior**. Usá
`f.slice(0, 10)`, o formateá en UTC.

**Los `numeric` viajan como string, a propósito.** El driver de Postgres los
entrega así para no perder precisión y no lo tocamos: en un sistema con
montos de deuda, perder precisión es un problema real. Te llegan como
string: `porcentaje`, `suma_porcentaje`, `superficie_terreno_m2`,
`sup_construida_m2`. Todo lo demás es número de verdad (`lat`, `lng`, `id`,
`nro_relevamiento`, `cantidad`, `peso`).

**Campos ausentes vs `null`.** `null` significa "no hay dato". Un campo
**ausente** del JSON significa "tu rol no lo recibe" — pasa solo con
`titulares`, `contactos` y `titularidad_calidad` en la ficha del panel.
Distinguilos con `'titulares' in ficha`, no con `ficha.titulares?.length`.

**Campos de más = 400.** La validación rechaza cualquier propiedad que no
esté declarada en el DTO. No mandes el objeto entero de vuelta en un PATCH:
mandá solo los campos que cambiaron.

---

## 4. Autenticación del panel

```http
POST /api/admin/auth/login
Content-Type: application/json

{ "email": "vos@santafe.gob.ar", "contrasena": "..." }
```

```json
200 OK
{ "token": "eyJhbGciOi…", "nombre": "Solange", "rol": "admin", "expira_en": "2026-10-08T03:00:00.000Z" }
```

**Continuar con Google** (mismo resultado, mismo token). El frontend obtiene el ID token de
Google (Google Identity Services o Auth.js) y lo manda:

```http
POST /api/admin/auth/google
{ "id_token": "<ID token de Google>" }
```

Solo entran cuentas cuyo email esté en `publico.usuario` y activo; el rol sale de esa tabla.
Cualquier otro caso (token inválido, email sin verificar, cuenta desconocida o inactiva) es `401`
con el mismo mensaje. Si el backend no tiene `GOOGLE_CLIENT_ID`, responde `404`.

**Renovar la sesión** (requiere el token vigente):

```http
POST /api/admin/auth/renovar
Authorization: Bearer eyJhbGciOi…
```

Devuelve el mismo formato que el login, con token nuevo. Llamalo antes de `expira_en`
(por ejemplo, cuando falte menos de 1 h, o al volver a la pestaña). Si el usuario fue
desactivado, responde `401`.

A partir de ahí, en cada request al panel:

```http
Authorization: Bearer eyJhbGciOi…
```

- El token es un **JWT que dura 12 horas**; `POST /admin/auth/renovar` lo
  renueva mientras siga vigente. Si ya venció, el backend responde `401` y hay
  que volver a entrar. Manejá el `401` de forma centralizada en tu cliente HTTP:
  limpiás la sesión y mandás al login.
- Credenciales incorrectas → `401` con el mismo mensaje para email
  inexistente, usuario inactivo y contraseña mal. Es deliberado: no le
  regalamos a nadie la lista de emails válidos del equipo. No lo desagregues
  en la UI.
- **`401` = no sé quién sos** (falta el token, está vencido o es inválido).
  **`403` = sé quién sos y tu rol no puede hacer esto.** La distinción está
  hecha para que puedas depurar sin adivinar; usala en los mensajes de la UI.

> El equipo usa **dos** roles en la práctica: `admin` (lee y edita todo) y `lectura`.
> `tecnico` existe en el enum pero no se asigna. Crear un usuario admin:
> `pnpm usuario:crear` (ver el script) con rol `admin`.

**Los tres roles** (vienen en el `rol` del login, usalo para pintar la UI):

| Rol | Lee el panel | Escribe | Ve titulares y contactos |
|---|---|---|---|
| `admin` | sí | sí | **sí** (auditado) |
| `tecnico` | sí | sí | **sí** (auditado) |
| `lectura` | sí | no (`403`) | **no** — los campos ni siquiera vienen |

**Recomendación fuerte sobre dónde guardar el token.** Este panel muestra
DNI y CUIT de personas. Si podés, no lo guardes en el navegador: usá el
patrón BFF de Next.js — el login lo hace un Route Handler tuyo, guardás el
JWT en una cookie `httpOnly` de tu propio dominio y las llamadas al backend
salen del servidor de Next. Así el token nunca queda al alcance de un XSS.
Si vas a cliente puro, `sessionStorage` antes que `localStorage`: se muere
al cerrar la pestaña.

---

## 5. Errores

Hay dos formas de cuerpo de error, según de dónde venga:

**Validación y errores de negocio** (400, 401, 403, 404) — es el formato de
NestJS más la ruta:

```json
{
  "message": ["lat must not be greater than -31", "tipo should not be empty"],
  "error": "Bad Request",
  "statusCode": 400,
  "ruta": "/api/admin/relevamientos"
}
```

`message` es un **array de strings** cuando falló la validación del DTO, y
un **string** cuando el error lo lanzó el servicio (`"Dar de baja exige un
motivo_baja."`). Contemplá los dos casos en el renderer de errores.

**Rate limit y errores internos** (429, 500):

```json
{ "estado": 500, "mensaje": "Error interno del servidor.", "ruta": "/api/…" }
```

Un `500` **nunca** trae el detalle: el mensaje de Postgres puede citar
nombres de columnas y valores de la fila que falló, y en esta base eso son
datos de personas. Si necesitás el detalle real, pedímelo y lo busco en el
log del servidor.

| Código | Cuándo |
|---|---|
| `400` | DTO inválido, campo de más, o regla de negocio (baja sin motivo, PATCH vacío) |
| `401` | Falta el token, venció, o credenciales incorrectas |
| `403` | Tu rol no puede hacer esa operación |
| `404` | El id no existe (o el relevamiento no es público, en el mapa) |
| `429` | Rate limit — ver §6 |
| `500` | Error del servidor. Avisame |

---

## 6. Rate limiting

| Ámbito | Límite | Por |
|---|---|---|
| `/api/admin/*` — todo el panel menos el login | **exento** | — |
| Mapa público y resto de la API | 300 requests / minuto | IP |
| `POST /api/public/denuncias` | **3 por hora** | IP |
| `POST /api/public/denuncias/fotos/presign` | **15 por hora** (cupo propio, aparte del de denuncias) | IP |
| `POST /api/admin/auth/login` | 10 cada 15 minutos | IP |

**El panel no tiene límite.** Es una decisión de puesta en marcha
(02/09/2026): el contador es por IP y el equipo comparte salida a internet,
así que las seis personas sumaban al mismo cupo y una pantalla con listado +
ficha + mapa lo agotaba sola. Un `429` mientras se cargan datos se lee como
"el sistema no anda". Se va a revisar cuando el panel esté en uso real, así
que **igual conviene no disparar una request por fila**: traé el listado
paginado y pedí el detalle al abrir una ficha. Cuando volvamos a poner un
techo, un panel que ya se porta bien no se entera.

El login **sí** sigue limitado: es la única ruta del panel sin token y la
única donde el límite protege de algo real, la fuerza bruta.

En denuncias, `3 por hora` es muy poco a propósito, y **el mismo contador lo
comparten todos los vecinos detrás de un NAT**. En la UI: deshabilitá el
botón mientras se envía, y si volvés un `429` mostralo como "ya enviaste
varias denuncias, probá más tarde", no como error del sistema.

Los valores son configurables por entorno; estos son los de hoy.

---

## 7. Endpoints públicos — sin autenticación

### 7.1 `GET /api/public/inmuebles.geojson`

Los pines del mapa. Un `FeatureCollection` listo para tirarle a MapLibre.

> **Solo casos `confirmada`** (desde el 07/10/2026). Los casos en `carga`, `en_revision` o
> dados de baja NO son públicos: ni en el mapa, ni en la ficha (`404`), ni en el heatmap.
> El mapa interno los ve por `GET /api/admin/relevamientos/mapa.geojson` (§8.1b).

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": 42,
      "geometry": { "type": "Point", "coordinates": [-60.70241, -31.63822] },
      "properties": {
        "nro_relevamiento": 17,
        "tipo": "carie",
        "nombre": "Ex frigorífico",
        "direccion": "San Martín 1234",
        "distrito": "CENTRO",
        "vecinal": "Barrio Sur",
        "zona_inmobiliaria": "Z12",
        "rou": "0421",
        "patrimonio": false,
        "patrimonio_tipo": "ninguno",
        "estado_registro": "carga",
        "geo_fuente": "tablero",
        "geo_verificado": false,
        "actualizado_en": "2026-09-01T18:22:10.481+00:00",
        "foto_id": 9
      }
    }
  ]
}
```

- **`foto_id`** es el id de la foto de portada del caso (la más reciente de las que
  el equipo marcó como públicas) o `null` si no tiene. Para mostrarla armá
  `/api/public/media/<foto_id>` (§7.5). **No es una URL ni una clave del bucket.**
- **El `id` está a nivel de Feature, no dentro de `properties`.** Es el id
  que necesitás para abrir la ficha. En MapLibre lo leés como `feature.id`.
- Trae **ETag** y `Cache-Control: public, max-age=300`. Si repetís el
  request con `If-None-Match`, contesta `304` sin cuerpo. `fetch` maneja
  esto solo; no lo reimplementes.
- **No incluye ni va a incluir deuda, montos, titulares, ni un conteo de
  titulares.** No es un filtro en el SELECT que se pueda ampliar: no existe
  ninguna ruta desde la conexión pública hacia esas tablas. Si el mapa
  necesita una señal nueva, hay que agregarla a una vista de la base
  deliberadamente. Pedímela, no la deduzcas del lado del cliente.
- Los casos dados de baja (`eliminada`) y los que no tienen coordenada no
  aparecen. Son ~383 features hoy.

### 7.2 `GET /api/public/heatmap`

Agregado por distrito, desde una vista materializada. Geometrías de polígono.

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "MultiPolygon", "coordinates": [] },
      "properties": {
        "distrito": "CENTRO",
        "cantidad": 121,
        "cantidad_carie": 118,
        "cantidad_patrimonio": 14,
        "peso": 1.000
      }
    }
  ]
}
```

`peso` es **densidad de casos normalizada 0–1** (el distrito con más casos
vale 1), calculada en el backend. No tiene ninguna relación con deuda:
mandar montos al navegador sería una fuga. Usalo directo como
`fill-opacity` o para interpolar color; no lo re-normalices.

Ocho features, uno por distrito, siempre los ocho aunque tengan cero casos.
Mismo ETag/304 que el geojson.

> El heatmap se sirve de una matview que **no se actualiza sola**. Después
> de un alta o una baja hay que llamar a
> `POST /api/admin/relevamientos/agregados/refrescar` (§8.8) o el mapa de
> calor muestra el conteo anterior.

### 7.3 `GET /api/public/inmuebles/:id`

Ficha pública de un caso. `404` si no existe o no es público.

```json
{
  "id": 42,
  "nro_relevamiento": 17,
  "tipo": "carie",
  "nombre": "Ex frigorífico",
  "direccion": "San Martín 1234",
  "descripcion": "Predio sin uso desde 2011.",
  "distrito": "CENTRO",
  "vecinal": "Barrio Sur",
  "zona_inmobiliaria": "Z12",
  "rou": "0421",
  "patrimonio": false,
  "patrimonio_tipo": "ninguno",
  "manzana": "0123",
  "estado_registro": "carga",
  "lat": -31.63822,
  "lng": -60.70241,
  "geo_fuente": "tablero",
  "geo_verificado": false,
  "creado_en": "2026-08-28T14:02:00.000Z",
  "actualizado_en": "2026-09-01T18:22:10.481Z",
  "fotos": [
    {
      "id": 9,
      "url": "/api/public/media/9",
      "fecha": "2026-09-20",
      "descripcion": "Frente del predio"
    }
  ]
}
```

`fotos` trae solo las que el equipo marcó como públicas, la más reciente
primero; `[]` si no hay. `url` es una ruta relativa de esta API (§7.5): se usa
tal cual como `src` de un `<img>`, anteponiéndole el dominio del backend.

Tiene cuatro campos que el geojson no trae: `descripcion`, `manzana`,
`creado_en` y `fotos`. Todo lo demás ya está en el pin, así que podés abrir el popup
con lo que tenés y pedir la ficha solo si el usuario expande.

### 7.4 `POST /api/public/denuncias`

El formulario de "reportar un caso" del mapa público.

```json
{
  "tipo": "baldio",
  "descripcion": "Baldío con pasto alto y basura acumulada.",
  "direccion": "Rivadavia al 3400",
  "lat": -31.64,
  "lng": -60.70,
  "contacto": "342-5551234"
}
```

- Obligatorios: `tipo` (`baldio` | `casa_abandonada` | `ambiental`) y
  `descripcion` (entre 10 y 1000 caracteres). Validalos también en el
  formulario: es mejor UX que un 400.
- `lat` y `lng` **viajan juntas o no viajan**. Un punto a medias es un 400.
  Deben caer en la caja de Santa Fe: lat entre -32.5 y -31.0, lng entre
  -61.5 y -60.0. Si el vecino no pone el pin, mandá el objeto sin las dos
  claves.
- `contacto` es opcional (200 caracteres, teléfono o email, texto libre).
- **No aceptes ni mandes `estado`, `origen` ni `relevamiento_id`**: los fija
  el servidor y un campo de más hace fallar toda la request.

```json
202 Accepted
{ "estado": "pendiente", "mensaje": "Denuncia recibida. El equipo la va a revisar." }
```

Si el vecino adjunta fotos, el POST suma un único campo opcional, `token` (ver §7.6).

**Fijate que es `202`, no `201`, y que no devuelve id.** No hay forma de que
el vecino consulte su denuncia después: sería un endpoint público que lee
datos de contacto. La UI tiene que ser "recibimos tu reporte" y nada más;
no prometas número de seguimiento.

### 7.5 `GET /api/public/media/:id` — foto pública

Sirve la imagen de una foto pública. **Responde `302`** a una URL firmada de
vida corta del bucket privado (5 min); el navegador la sigue solo, así que
funciona directo como `<img src="…/api/public/media/9">` o en el popup de
MapLibre. No hace falta `fetch` ni CORS para mostrarla.

- `404` si la foto no existe, no es pública, fue dada de baja o su caso dejó
  de estar `confirmada`. (Mismo `404` para todos los casos: no se puede
  averiguar qué ids existen.)
- `Cache-Control: public, max-age=60`: el redirect se cachea menos de lo que
  dura la URL firmada, así que no vas a ver imágenes vencidas.
- **No guardes la URL a la que redirige**: vence. Guardá el id.

### 7.6 `POST /api/public/denuncias/fotos/presign` — fotos de la denuncia

Permite que el vecino adjunte **hasta 3 fotos** a su denuncia. Es **opcional**: una
denuncia sin fotos sigue funcionando igual, sin tocar nada de esto. Anónimo.

El archivo **no pasa por el backend**: se sube directo al bucket y después la
denuncia se manda con un `token` que la une a esas fotos.

```
1. POST /api/public/denuncias/fotos/presign   (una vez por foto)  → { token, url_subida, … }
2. PUT  <url_subida>                          (directo al bucket) → el archivo
3. POST /api/public/denuncias   { …, "token": "<el del paso 1>" }
```

#### Paso 1 — pedir la URL de subida

```json
{ "orden": 1, "tipo_contenido": "image/jpeg", "tamano_bytes": 2480113 }
```

- `orden`: **1, 2 o 3.** Es el casillero de la foto. Repetir un casillero
  **reemplaza** esa foto; no existe un cuarto. Por eso una denuncia nunca puede
  tener más de 3 fotos, por muchas veces que se pida la URL.
- `tipo_contenido`: `image/jpeg` | `image/png` | `image/webp`. **Nada de PDF** ni
  de ningún otro tipo (`400`).
- `tamano_bytes`: el tamaño **exacto** del archivo, `1 … 10 MB`. Va firmado.
- `token`: **omitilo en la primera foto**; el servidor emite uno y lo devuelve.
  En la 2ª y la 3ª mandá **el mismo** que devolvió la primera. Tiene que ser un
  UUID v4 emitido por este endpoint; uno inventado igual "funciona", pero esa
  denuncia quedaría sin fotos.

Respuesta `200`:

```json
{
  "token": "0f8fad5b-d9cb-469f-a165-70867728950e",
  "orden": 1,
  "url_subida": "https://…/denuncias/0f8fad5b-…/foto-1?X-Amz-Signature=…",
  "metodo": "PUT",
  "content_type": "image/jpeg",
  "expira_en": "2026-10-08T15:05:00.000Z",
  "tamano_maximo_bytes": 10485760
}
```

La URL vence a los **5 minutos**: pedila cuando el vecino ya eligió la foto, no
al abrir el formulario.

#### Paso 2 — subir el archivo

```ts
async function subirFoto(archivo: Blob, orden: 1 | 2 | 3, token?: string) {
  const p = await fetch(`${API}/public/denuncias/fotos/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orden, tipo_contenido: archivo.type, tamano_bytes: archivo.size, token }),
  }).then((r) => (r.ok ? r.json() : Promise.reject(r)));

  const subida = await fetch(p.url_subida, {
    method: p.metodo,
    headers: { 'Content-Type': p.content_type }, // EXACTO: va firmado
    body: archivo,                                // el navegador pone el Content-Length solo
  });
  if (!subida.ok) throw new Error('No se pudo subir la foto');
  return p.token; // guardalo para las demás fotos y para el POST de la denuncia
}
```

- Es una llamada **directa al bucket**: sin `Authorization` ni ninguna cabecera
  extra. Mandar otro `Content-Type` u otro tamaño que los pedidos rompe la firma
  y el bucket responde `403`.
- Si `token` viene `undefined`, `JSON.stringify` lo omite: justo lo que hace
  falta en la primera foto.
- **Mostrá el progreso y dejá enviar la denuncia aunque falle la subida** (con un
  aviso). No bloquees un reporte por una foto.

#### Paso 3 — mandar la denuncia

El mismo POST de §7.4 con el `token` como único campo nuevo:

```json
{ "tipo": "baldio", "descripcion": "…", "lat": -31.64, "lng": -60.70, "token": "0f8fad5b-…" }
```

- El servidor **cuenta él mismo** cuántas fotos válidas quedaron en el bucket
  (imagen de un tipo admitido, de hasta 10 MB). No hay campo para "declarar" una
  cantidad: `fotos`, `fotos_adjuntas` o similares dan `400`.
- Un `token` ya usado en otra denuncia → `409` ("Esa denuncia ya fue enviada").
  Si el vecino quiere mandar otra, hay que volver a subir las fotos con un token
  nuevo (omitiendo `token` en la primera).
- Token que no es UUID v4 → `400`.
- La respuesta es la misma `202` de siempre. **No dice cuántas fotos se
  recibieron**: no hay eco.

#### Errores y límites

| Código | Cuándo |
|---|---|
| `400` | Tipo no admitido, tamaño 0 o mayor al máximo, `orden` fuera de 1–3, token mal formado, campo de más |
| `429` | **15 pedidos de URL por hora por IP** (cupo propio: no gasta el de denuncias) |
| `503` | El almacenamiento no está configurado. Mostrá "ahora no podemos recibir fotos, podés enviar la denuncia sin ellas" |

Tratá el `503` como un estado normal del entorno, no como un error del sistema.

#### Dos cosas que tiene que resolver la UI

**1. Metadatos de las fotos (EXIF).** Las fotos del celular traen **la
ubicación exacta de quien las sacó**, la fecha y el modelo del teléfono. El
sistema no las publica nunca (solo las ve el equipo, con rol admin o técnico),
pero **avisalo en el formulario** ("las fotos pueden incluir tu ubicación") y,
mejor, **sacalas antes de subir**: volver a dibujar la imagen en un `<canvas>` y
exportarla (`toBlob('image/jpeg', 0.85)`) descarta todos los metadatos y,
de paso, **achica el archivo** (una foto de 8 MB queda en ~1 MB). El navegador
aplica la rotación del EXIF al dibujarla, así que no sale girada.

**2. Esto no es una vía para publicar.** Nada de lo que sube un vecino aparece en
el mapa ni en ninguna respuesta pública. Las fotos de una denuncia las ve el
panel (`GET /api/admin/denuncias/:id/media`, §8.18) y solo roles admin y técnico.

---

## 8. Panel `/admin` — JWT obligatorio

Todo lo de esta sección exige `Authorization: Bearer <token>`.

### 8.1 `GET /api/admin/relevamientos` — listado

Query params, todos opcionales:

| Param | Tipo | Default | Nota |
|---|---|---|---|
| `pagina` | entero ≥ 1 | `1` | |
| `tamanio` | 1–100 | `25` | más de 100 → 400 |
| `estado` | enum | — | `carga` \| `en_revision` \| `confirmada` \| `eliminada` |
| `tipo` | string | — | nombre del tipo: `carie` \| `vacancia` |
| `distrito_id` | entero | — | id numérico, no el nombre: lo da §8.2 |
| `vecinal_id` | entero | — | id de §8.2 |
| `zona_inmobiliaria_id` | entero | — | id de §8.2 |
| `rou` | string ≤ 20 | — | **código** del distrito ROU (`R2a`, `C3`…), no un id: la lista es `rou_codigos` de §8.2. Un código que no existe → `total: 0`. Cada ítem trae su `rou` (`null` si no se pudo derivar) |
| `con_pendientes` | `true` \| `false` | — | `true`: solo casos con algún dato `pendiente`; `false`: solo los completos |
| `campo_pendiente` | enum | — | solo casos a los que les falta ESE campo: `partida` \| `padron` \| `titulares` \| `direccion` |
| `q` | string ≤ 100 | — | busca en nombre, dirección o nro de relevamiento |

```json
{
  "total": 383,
  "pagina": 1,
  "tamanio": 25,
  "items": [
    {
      "id": 42,
      "nro_relevamiento": 17,
      "tipo": "carie",
      "nombre": "Ex frigorífico",
      "direccion": "San Martín 1234",
      "distrito": "CENTRO",
      "vecinal": "Barrio Sur",
      "zona_inmobiliaria": "Z12",
      "rou": "R2a",
      "estado_registro": "carga",
      "patrimonio": false,
      "pendientes": 1,
      "lat": -31.63822,
      "lng": -60.70241,
      "actualizado_en": "2026-09-01T18:22:10.481Z"
    }
  ]
}
```

Orden fijo: por `nro_relevamiento` (es único y nunca nulo). No es
configurable por ahora; si el equipo necesita ordenar por columna,
avisame y lo agrego con una lista blanca de campos.

**El listado incluye los `eliminada`** — un panel tiene que poder ver las
bajas. Si el equipo prefiere ocultarlas por defecto, filtralo del lado del
cliente por ahora, o pedime el cambio (es una línea).

Trae `lat`/`lng`, así que podés dibujar el mapa del panel con el mismo
listado, sin pedir el geojson público.

`pendientes` es la cantidad de datos en estado `pendiente` (§8.12): ya viene
contada, no hace falta abrir la ficha para pintar el "faltan X". Las marcas
`no_aplica` / `inexistente` no suman.

### 8.1b `GET /api/admin/relevamientos/mapa.geojson` — mapa interno

Cualquier rol autenticado. `FeatureCollection` con **todos** los casos activos con
coordenada, de cualquier estado (`carga`, `en_revision`, `confirmada`, `eliminada`). En
`properties` viene `estado_registro` y `motivo_baja` para pintar cada estado distinto.
Sin titulares ni deuda. Se llama una vez al abrir el mapa interno y se filtra en el cliente.

### 8.2 `GET /api/admin/catalogos` — listas de selección

Cualquier rol autenticado. Los catálogos que necesitan los filtros y el alta
del panel (cuatro listas `{ id, nombre }` y los códigos ROU), en una sola
respuesta.

```json
{
  "tipos_relevamiento": [ { "id": 1, "nombre": "carie" }, { "id": 2, "nombre": "vacancia" } ],
  "distritos":          [ { "id": 7, "nombre": "CENTRO" }, { "id": 3, "nombre": "ESTE" } ],
  "vecinales":          [ { "id": 12, "nombre": "Barrio Sur" } ],
  "zonas_inmobiliarias":[ { "id": 4, "nombre": "Z12" } ],
  "rou_codigos":        [ "C3", "EE", "R2a" ]
}
```

- **Este es el endpoint que te da el `distrito_id`** del filtro del listado.
  No hardcodees ids.
- Los cuatro arrays tienen la misma forma, `{ id, nombre }`, aunque en la
  base la columna de zona se llame `zona`. El `id` llega como **número**, no
  como string: podés usarlo directo en el `value` de un `<select>`.
- Vienen **ordenados por nombre**, listos para pintar. El id de un distrito
  es su orden de carga en la migración, que no le dice nada a nadie.
- Cantidades de hoy: 2 tipos, 8 distritos, 87 vecinales, 43 zonas. Son 140
  filas en total, por eso van juntos en una sola respuesta y no en cuatro
  endpoints.
- Responde con `Cache-Control: private, max-age=300`. Podés pedirlo al montar
  el panel y olvidarte; cambian por migración, no por uso.
- `rou_codigos` es un array de **strings** (los códigos ROU distintos,
  ordenados): es el valor del filtro `rou` del listado. Las 8.606 filas de
  `distrito_rou` no viajan, solo sus códigos.
- **No incluye el catálogo patrimonial (2.223)**: es una capa que el backend
  cruza por geometría. Si alguna vez la necesitás, va paginada y con su
  propio endpoint.

Los enums (`estado_registro`, `motivo_baja`, tipos de denuncia…) **no** están
acá: son valores fijos del schema, no filas de una tabla. Los tenés en §9.

### 8.3 `GET /api/admin/relevamientos/:id/completo` — ficha

**Este es el endpoint auditado.** Cada llamada de un `admin` o `tecnico`
escribe una fila en `restringido.acceso_log`, en la misma transacción que la
lectura. Pedilo cuando una persona abre la ficha, no antes (§2.3).

```json
{
  "id": 42,
  "nro_relevamiento": 17,
  "tipo": "carie",
  "nombre": "Ex frigorífico",
  "direccion": "San Martín 1234",
  "descripcion": "Predio sin uso desde 2011.",
  "distrito": "CENTRO",
  "vecinal": "Barrio Sur",
  "zona_inmobiliaria": "Z12",
  "rou": "0421",
  "patrimonio": false,
  "patrimonio_tipo": "ninguno",
  "manzana": "0123",
  "superficie_terreno_m2": "480.00",
  "sup_construida_m2": "312.50",
  "plano_registrado_anio": 1974,
  "estado_registro": "carga",
  "motivo_baja": null,
  "lat": -31.63822,
  "lng": -60.70241,
  "geo_fuente": "tablero",
  "geo_verificado": false,
  "activo": true,
  "fichaje": false,
  "creado_en": "2026-08-28T14:02:00.000Z",
  "actualizado_en": "2026-09-01T18:22:10.481Z",

  "padrones": ["11588"],
  "partidas": ["1010203040506070"],
  "proyectos": [
    { "id": 3, "numero_expediente": "CM-2025-0412", "titulo": "…", "estado": "Comisión de Gobierno", "numero_resolucion": null, "fecha_presentacion": "2025-04-12", "enlace_siem": "https://siem…/expedientes/CM-2025-0412" }
  ],
  "datos_pendientes": [
    { "campo": "partida", "estado": "no_aplica", "nota": "Blanco parcelario." },
    { "campo": "titulares", "estado": "pendiente", "nota": null }
  ],
  "historial_estados": [
    { "estado": "carga", "fecha": "2026-08-28T00:00:00.000Z", "nota": "Alta desde el panel.", "usuario": "Solange" }
  ],

  "titulares": [
    {
      "vinculo_id": 301,
      "titular_id": 88,
      "nombre": "PÉREZ JUAN",
      "tipo": "fisica",
      "dni": "12345678",
      "cuit": "20123456789",
      "domicilio_fiscal": "…",
      "estado_supervivencia": "en_vida",
      "porcentaje": "50.0000",
      "porcentaje_valido": true,
      "rol": "condomino",
      "fuente": "provincial_scit"
    }
  ],
  "contactos": [
    { "id": 5, "titular_id": null, "nombre": "Vecina del 1236", "vinculo": "vecino", "tipo": "telefono", "valor": "342-…", "nota": null }
  ],
  "titularidad_calidad": [
    { "fuente": "provincial_scit", "cantidad_titulares": 2, "suma_porcentaje": "100.0000", "suma_valida": true, "porcentajes_validos": true }
  ]
}
```

Cosas que hay que entender para mostrarla bien:

- **`titulares`, `contactos` y `titularidad_calidad` no vienen si tu rol es
  `lectura`.** Las claves están ausentes, no en `null`.
- **Los titulares vienen ordenados por precedencia de fuente**:
  `provincial_scit` primero, después `municipal`, después el resto. Esa es
  la regla del equipo: "el registro de titularidad es provincial, siempre el
  mejor dato". Respetá ese orden en la UI y mostrá la `fuente` de cada uno.
- **Un mismo inmueble puede tener versiones distintas de titularidad según
  la fuente, y eso no es un error.** Juan Pérez al 100% en el municipal y
  50/50 en el provincial son dos versiones coexistentes. Agrupá los
  titulares por `fuente`, nunca los mezcles en una sola lista de
  porcentajes que sume raro.
- **`titularidad_calidad` es el diagnóstico, una fila por fuente.**
  `suma_valida: false` o `porcentajes_validos: false` es la señal para
  pintar un aviso de "revisar" en la ficha. Los datos crudos nunca se
  corrigen solos: son 17 casos conocidos con porcentajes fuera de escala.
- **`estado_supervivencia: "fallecido"` es información operativa, no un
  detalle**: son sucesiones y no admiten notificación común. Merece un
  badge visible.
- `datos_pendientes` **se deriva de los datos** (§8.12): lista solo lo que
  hoy falta. `estado` distingue `pendiente` de `no_aplica` e `inexistente`.
  **Solo `pendiente` cuenta** en un contador de "faltan X datos"; los otros
  dos son marcas que puso una persona.
- `vinculo_id` identifica la fila de titularidad (titular + rol + fuente):
  es lo que usás para editar o quitar ese vínculo (§8.14). `titular_id` es
  la persona, que puede estar en varias caries.
- `proyectos` son los proyectos de ordenanza que el panel llama
  "expedientes" (§8.13). `enlace_siem` es el link al expediente en el SIEM
  (`null` si no se cargó): mostralo como enlace que abre en otra pestaña.
- `padrones` es municipal (hasta 10 caracteres), `partidas` es provincial
  (16 dígitos). **Los dos son texto, siempre.** No los conviertas a número
  ni para ordenar: las partidas de 16 dígitos ya rompieron el Excel original
  por eso mismo.
- `superficie_terreno_m2`, `sup_construida_m2` y `porcentaje` son strings
  (§3). Formatealos, no los sumes sin parsear.

### 8.4 `POST /api/admin/relevamientos` — alta

Rol `admin` o `tecnico`. El alta mínima acordada con el equipo es
**coordenada + tipo**; todo lo demás se completa después.

```json
{ "tipo": "carie", "lat": -31.64, "lng": -60.70,
  "nombre": "…", "direccion": "…", "descripcion": "…", "manzana": "…" }
```

Responde **`201`** con la ficha completa (§8.3), ya con las FK
territoriales derivadas: distrito, vecinal, zona y ROU salen de intersectar
el punto con los catálogos oficiales en el mismo INSERT. Si el punto cae
fuera de todos, esos campos vienen en `null` y no es un error.

Un pin puesto por una persona nace con `geo_fuente: "manual"` y
`geo_verificado: true`: el ETL no lo va a pisar nunca.

**`nro_relevamiento` lo asigna el backend**: continúa el correlativo del
equipo (`MAX + 1`, nunca rellena huecos — los huecos son bajas históricas).
Viene en la respuesta del `201`, así que el caso nuevo ya tiene su número
para mostrar. **El campo es `number`, nunca `null`** (columna `NOT NULL`
desde la migración 0008): el fallback al `id` que tenía la UI puede
eliminarse.

Tipo desconocido → `400`. Coordenada fuera de la caja de Santa Fe → `400`.

### 8.5 `PATCH /api/admin/relevamientos/:id` — editar

Rol `admin` o `tecnico`. Todos los campos son opcionales; mandá solo los
que cambian. Devuelve la ficha completa.

```json
{
  "nombre": "…", "direccion": "…", "descripcion": "…", "manzana": "…",
  "patrimonio": true, "patrimonio_tipo": "cautelar",
  "superficie_terreno_m2": 480, "sup_construida_m2": 312.5,
  "plano_registrado_anio": 1974,
  "padrones": ["11588"],
  "partidas": ["1010203040506070"],
  "distrito_id": 3, "vecinal_id": 12, "zona_inmobiliaria_id": 7, "rou": "R2a"
}
```

| Campo | Regla |
|---|---|
| `distrito_id`, `vecinal_id`, `zona_inmobiliaria_id` | id del catálogo (`/admin/catalogos`); `null` lo deja sin asignar; id inexistente → `400` |
| `rou` | **código** ROU (`rou_codigos` de `/admin/catalogos`); `null` lo borra; inexistente → `400` |
| `nombre`, `direccion`, `descripcion`, `manzana` | texto; `null` lo borra |
| `patrimonio` | booleano, **no admite `null`** |
| `patrimonio_tipo` | enum (§9), no admite `null` (`ninguno` es "sin protección") |
| `superficie_terreno_m2`, `sup_construida_m2` | **número** ≥ 0, hasta 2 decimales; `null` lo borra. En la respuesta vuelven como string (§3) |
| `plano_registrado_anio` | entero 1850–2100; `null` = sin plano registrado |
| `padrones` | array de strings (1–10 caracteres), sin repetidos, máx. 50 |
| `partidas` | array de strings (1–16 caracteres), sin repetidos, máx. 50 |

- **`padrones` y `partidas` REEMPLAZAN el conjunto entero.** Para agregar
  uno, mandá los que ya tenía más el nuevo; `[]` lo deja sin ninguno. Si no
  querés tocarlos, no mandes la clave. Van como **texto** (se recortan
  espacios, se respetan ceros a la izquierda); un código que no existía se
  crea, uno que sale del conjunto solo se desvincula (sus deudas quedan).
- **Patrimonio coherente**: un `patrimonio_tipo` distinto de `ninguno` exige
  `patrimonio: true`. Se valida contra el valor resultante: mandar solo
  `patrimonio: false` en un caso `cautelar` → `400`. Al revés
  (`patrimonio: true` + `ninguno`) se permite: son los casos "SI sin tipo"
  que el equipo tiene que completar.
- **Territorio editable.** Distrito, vecinal, zona y ROU se derivan solos del pin,
  pero se pueden corregir a mano. Mandar cualquiera de esos cuatro campos deja
  `territorio_manual: true` en la ficha (también vienen `distrito_id`, `vecinal_id`,
  `zona_inmobiliaria_id` y `rou_codigo` para precargar el formulario). Mientras la marca
  esté activa, mover el pin **no** los recalcula.
- Todo el PATCH es una transacción: si algo falla, no se aplica nada.

Lo geográfico y el estado tienen endpoints propios a propósito: un PATCH
genérico termina con el frontend pisando el estado sin querer.

Body vacío → `400 "No se envió ningún campo para modificar."`

### 8.6 `PATCH /api/admin/relevamientos/:id/geo` — corregir el pin

Rol `admin` o `tecnico`. `{ "lat": -31.64, "lng": -60.70 }`.

Es el endpoint del pin arrastrable. Marca `geo_verificado: true` y re-deriva
distrito, vecinal, zona y ROU: si el pin cambió de distrito, la ficha lo
acompaña — **salvo** que el territorio se haya corregido a mano
(`territorio_manual: true`): ahí se respeta. Para forzar el recálculo y apagar
la marca, mandá `"recalcular_territorio": true` junto con `lat` y `lng`. Devuelve la ficha completa, así que podés repintar todo con la
respuesta.

Esa marca es lo que hace seguro re-correr el ETL: un punto verificado a mano
no se vuelve a tocar.

### 8.7 `PATCH /api/admin/relevamientos/:id/estado` — ciclo del dato

Rol `admin` o `tecnico`.

```json
{ "estado": "eliminada", "motivo_baja": "duplicada", "nota": "Mismo caso que el 118." }
```

- `estado`: `carga` → `en_revision` → `confirmada` / `eliminada`. Es el
  ciclo del **dato**, no el procedimiento legal (ese depende de una
  ordenanza que todavía no se aprobó y no está implementado).
- **`motivo_baja` es obligatorio si `estado` es `eliminada`**
  (`no_es_carie` | `en_transformacion` | `recuperada` | `duplicada` |
  `otro`). Sin él: `400`. Hacé que la UI pida el motivo en el mismo diálogo.
- `nota` es opcional, entre 3 y 1000 caracteres, y queda en el historial.
- Cada cambio escribe una fila en `historial_estados` con el usuario. Un
  estado sin su fila de historial es un cambio que después nadie puede
  explicar.

**Un relevamiento no se borra nunca.** Dar de baja es esto. No es una
convención: la conexión del panel no tiene DELETE sobre las entidades
(relevamiento, titular, padrón, partida, proyecto), así que el borrado
accidental es imposible, no improbable. Los únicos `DELETE` de la API
quitan **vínculos** (un padrón de una carie, un titular de una carie, un
proyecto de una carie) o un contacto (§8.13–§8.15).

### 8.8 `POST /api/admin/relevamientos/agregados/refrescar`

Rol `admin` o `tecnico`. Sin body. Responde `201 { "refrescado": true }`.

Refresca la matview del heatmap público. **Llamalo después de un alta o una
baja**, si no el mapa de calor sigue mostrando el conteo anterior. Una
edición de nombre o dirección no lo necesita. Tarda, así que no lo pongas
en el camino crítico del guardado: disparalo después de responder al
usuario.

### 8.9 `GET /api/admin/denuncias` — moderación

Params: `pagina`, `tamanio`, `estado` (`pendiente` | `en_curso` |
`resuelta`) y `relevamiento_id` (solo las denuncias asociadas a esa carie;
sirve para la pestaña de antecedentes de la ficha, se combina con `estado`).
Cualquier rol autenticado.

```json
{
  "total": 12, "pagina": 1, "tamanio": 25,
  "items": [{
    "id": 7,
    "origen": "web",
    "tipo": "baldio",
    "estado": "pendiente",
    "direccion": "Rivadavia al 3400",
    "descripcion": "Baldío con pasto alto…",
    "lat": -31.64, "lng": -60.70,
    "relevamiento_id": null,
    "tiene_contacto": true,
    "cantidad_imagenes": 0,
    "creado_en": "2026-09-01T10:00:00.000Z"
  }]
}
```

`tiene_contacto` es un booleano, no el contacto. El dato del vecino **no
viaja en el listado**: mostrá "dejó contacto" y un botón "ver contacto" que
llame a §8.11 cuando una persona lo pida.

Ordenadas por fecha descendente. `origen` es `web` en todas las denuncias
nuevas (el 0800 no existe; el valor `linea_0800` queda en el enum por las
cargas históricas).

#### `POST /api/admin/denuncias` — alta desde el panel

Rol `admin` o `tecnico` (`lectura` → `403`). Devuelve la denuncia (`201`, misma
forma que el listado).

```json
{
  "tipo": "baldio",
  "descripcion": "Baldío con pasto alto y basura",
  "direccion": "Rivadavia al 3400",
  "lat": -31.64, "lng": -60.70,
  "contacto": "342-555-1234",
  "relevamiento_id": 42,
  "estado": "pendiente"
}
```

- Obligatorios: `tipo` y `descripcion` (10–1000). Hace falta además una
  ubicación: `lat` + `lng` (juntas, dentro de la caja de Santa Fe) o
  `direccion`; sin ninguna → `400`.
- `relevamiento_id` (opcional) asocia la denuncia a una carie existente;
  inexistente → `400`. `estado` (opcional) es `pendiente` por defecto.
- **`origen` no se manda**: el servidor lo fija en `web`. Mandarlo → `400`.
- `contacto` se guarda pero **nunca vuelve en la respuesta** (solo
  `tiene_contacto`), igual que en el listado.
- La imagen se registra aparte, con §8.11 bis.

> **Idea a futuro (no existe hoy):** tramitar una denuncia → crear el
> relevamiento a partir de ella (coordenada, dirección, tipo y descripción
> heredados; FK territoriales por intersección; alta en el historial; copia
> de las imágenes a `media`). Hoy solo se puede **vincular** a una carie que
> ya existe (§8.10). Se retoma cuando el equipo termine lo que tiene en curso.

### 8.10 `PATCH /api/admin/denuncias/:id` — moderar

Rol `admin` o `tecnico`. `{ "estado": "en_curso", "relevamiento_id": 42 }` —
los dos opcionales, pero al menos uno (body vacío → `400`). Devuelve la
denuncia actualizada.

Asociar una denuncia a un relevamiento existente es el trabajo de
moderación. Un `relevamiento_id` inexistente viola una FK y hoy sale como
`500`: validá contra el listado antes de mandar.

### 8.11 `GET /api/admin/denuncias/:id/contacto` — contacto del vecino

Rol `admin` o `tecnico` (`lectura` → `403`). **Auditado**: cada llamada deja
una fila en `acceso_log` con la denuncia, igual que abrir una ficha.

```json
{ "denuncia_id": 7, "contacto_reportante": "342-555-1234 / vecino@correo.com" }
```

- Pedilo **solo cuando la persona hace clic** en "ver contacto", nunca al
  cargar la grilla (§2.3).
- Denuncia sin contacto → `404 "Esa denuncia no dejó contacto."` (usá
  `tiene_contacto` del listado para no mostrar el botón en ese caso).
- No lo guardes en estado global ni en `localStorage`.

#### 8.11 bis `POST /api/admin/denuncias/:id/media` — registrar una imagen

Rol `admin` o `tecnico`. Registra la **clave de un objeto que ya está en el
bucket**; no sube nada. Para subir el archivo usá `POST /api/admin/media/presign`
con `denuncia_id` (§8.18) y después registrá acá la `clave` que devolvió. (Las fotos que sube el
vecino desde el formulario público, §7.6, NO se registran a mano: se registran solas al abrir la
denuncia con `GET /api/admin/denuncias/:id/media`.) Para
verlas: `GET /api/admin/denuncias/:id/media` (§8.18).

```json
{ "clave": "denuncias/<token>/foto-1.jpg", "tipo": "foto", "fecha": "2026-09-01" }
```

- `tipo`: `foto` (default) | `documento`. `fecha` `AAAA-MM-DD`, opcional.
- La clave tiene que empezar con `denuncias/<token de la denuncia>/`: así una
  denuncia no puede apuntar a un objeto de otra denuncia ni de una carie.
  Prefijo ajeno → `400`; clave repetida → `409`; denuncia inexistente → `404`.
- Devuelve `{ id, denuncia_id, tipo, clave, fecha, creado_en }` (`201`).
- En el listado (§8.9) cada denuncia trae `cantidad_imagenes`; las claves no
  viajan ahí. Las imágenes son siempre privadas.

### 8.12 Datos pendientes

Lo que le falta a cada carie **se calcula solo** a partir de los datos. No
hay que cargarlo ni cerrarlo a mano: cuando el dato se carga (un padrón en
el PATCH, un titular en §8.14), el campo deja de aparecer.

Campos que se derivan (lista cerrada):

| `campo` | Falta cuando… |
|---|---|
| `partida` | la carie no tiene ninguna partida |
| `padron` | no tiene ningún padrón |
| `titulares` | no tiene ningún titular vinculado (de ninguna fuente) |
| `direccion` | la dirección está vacía |

Las caries dadas de baja (`eliminada`) no tienen pendientes.

#### `PUT /api/admin/relevamientos/:id/datos-pendientes/:campo`

Rol `admin` o `tecnico`. Es para decir "esto falta pero **no se va a
conseguir**", que es distinto de "falta":

```json
{ "estado": "no_aplica", "nota": "Blanco parcelario: tierra fiscal sin partida." }
```

- `no_aplica`: no existe para este caso (ej. los ~17 blancos parcelarios
  sin partida). `inexistente`: se buscó y no hay. Los dos **salen del
  contador**.
- `pendiente`: quita la marca (vuelve a contar).
- `campo` fuera de la lista → `400`. Devuelve la ficha completa.
- La marca queda guardada aunque el dato después se cargue; solo se ve
  mientras el campo falte.

### 8.13 Proyectos de ordenanza ("expedientes")

Lo que el panel llama "expedientes" son los **proyectos de ordenanza**
(ej. `CO-0062-02023526-3`). Un proyecto puede cubrir varias caries (hay uno
con 8), así que se crean una vez y se **vinculan** a cada carie.

#### `GET /api/admin/proyectos`

Cualquier rol. Todos los proyectos (son ~18), con los nros de carie que
cubren:

```json
[{
  "id": 3,
  "numero_expediente": "CO-0062-02023526-3",
  "titulo": "…",
  "estado": "Juzgado de Faltas N°7",
  "numero_resolucion": "25344",
  "fecha_presentacion": "2025-04-12",
  "nota": null,
  "enlace_siem": "https://siem…/expedientes/CO-0062",
  "relevamientos": [27, 37, 54, 55, 56, 57, 58, 59],
  "actualizado_en": "2026-09-22T18:00:00.000Z"
}]
```

#### `POST /api/admin/proyectos` · `PATCH /api/admin/proyectos/:id`

Rol `admin` o `tecnico`. Mismos campos en los dos, todos opcionales:
`numero_expediente`, `titulo`, `estado` (radicación actual, texto libre),
`numero_resolucion`, `fecha_presentacion` (`AAAA-MM-DD`), `nota`,
`enlace_siem` (link al expediente en el SIEM). Devuelven el proyecto.

- `enlace_siem`: URL `http`/`https` de hasta 500 caracteres; `null` lo borra.
  Cualquier otro esquema (`javascript:`, `ftp:`) o texto suelto → `400`. También
  viene en cada elemento de `proyectos` de la ficha de la carie (`null` si no
  tiene). Solo del panel: no aparece en ningún endpoint público.
- `numero_expediente` repetido → `409`.
- Fecha imposible (`2026-02-31`) → `400`.
- Un proyecto no se borra.

#### `POST /api/admin/relevamientos/:id/proyectos` · `DELETE /api/admin/relevamientos/:id/proyectos/:proyectoId`

Rol `admin` o `tecnico`. Vincular: `{ "proyecto_id": 3 }` → `201` con la
ficha. Ya vinculado → `409`. Desvincular → `200` con la ficha; si no
estaba vinculado → `404`. El proyecto sigue existiendo.

### 8.14 Titulares

**Todo esto es dato personal.** Solo `admin` y `tecnico` (`lectura` → `403`
en todas estas rutas), y **cada lectura o escritura queda en `acceso_log`**.
Los endpoints que tocan una carie devuelven su ficha completa.

La titularidad tiene dos niveles: la **persona** (`titular_id`: nombre, DNI,
CUIT…) y el **vínculo** con la carie (`vinculo_id`: porcentaje, rol,
fuente). Una persona puede estar en varias caries y, en la misma carie, en
varias fuentes.

#### `GET /api/admin/titulares?q=…`

Busca personas ya cargadas para **vincular la existente en vez de crear un
duplicado**. `q` de 3 a 100 caracteres: nombre (sin importar acentos ni
mayúsculas), o el comienzo de un CUIT/DNI. Hasta 20 resultados.

```json
[{ "id": 88, "nombre": "PÉREZ JUAN", "tipo": "fisica", "dni": "12345678",
   "cuit": "20123456789", "domicilio_fiscal": "…", "estado_supervivencia": "en_vida",
   "relevamientos": [17, 203] }]
```

Cada persona devuelta deja una fila en `acceso_log`: buscá con un término
concreto, no dispares la búsqueda en cada tecla.

#### `POST /api/admin/relevamientos/:id/titulares` — vincular

Una persona **existente**:

```json
{ "titular_id": 88, "porcentaje": 50, "rol": "condomino", "fuente": "municipal" }
```

o una **nueva**:

```json
{
  "titular": {
    "nombre": "Pérez Juan", "tipo": "fisica", "dni": "12.345.678",
    "cuit": "20-12345678-9", "domicilio_fiscal": "…", "estado_supervivencia": "en_vida"
  },
  "porcentaje": 50, "rol": "condomino", "fuente": "relevamiento_propio"
}
```

- Exactamente uno de `titular_id` / `titular`; los dos o ninguno → `400`.
- `fuente` es **obligatoria** (la titularidad se valida por fuente).
  `rol` default `titular`. `porcentaje` opcional, 0–100, hasta 4 decimales.
- CUIT y DNI se guardan **solo con dígitos** (podés mandarlos con guiones o
  puntos). Un CUIT que no tenga 11 dígitos → `400`. Un CUIT de solo ceros
  se trata como vacío.
- **Si la persona ya existe** (mismo CUIT; si no hay CUIT, mismo DNI; si no
  hay ninguno, mismo nombre normalizado) → **`409` con el `titular_id` de la
  existente**:

  ```json
  { "estado": 409, "mensaje": "Ya existe un titular con ese CUIT, DNI o nombre. Si es la misma persona, vinculá el existente.", "titular_id": 88 }
  ```

  Mostrale a la persona la ficha existente y, si confirma que es la misma,
  reintentá con `titular_id`. **El backend nunca fusiona solo**: la
  unificación de titulares la confirma una persona.
- Mismo titular + rol + fuente ya vinculado → `409`.

#### `PATCH /api/admin/relevamientos/:id/titulares/:vinculoId`

`{ "porcentaje": 33.33, "rol": "condomino", "fuente": "provincial_scit" }`,
todos opcionales. Cargar un porcentaje acá lo marca `porcentaje_valido:
true`: es la forma de corregir a mano los 17 porcentajes inválidos que
trajo el Excel. Chocar con otro vínculo igual → `409`.

#### `DELETE /api/admin/relevamientos/:id/titulares/:vinculoId`

Quita el vínculo. **La persona no se borra** (puede estar en otras caries)
y sus contactos en esta carie quedan. Vínculo inexistente → `404`.

#### `PATCH /api/admin/titulares/:titularId` — ficha de la persona

`nombre`, `tipo`, `dni`, `cuit`, `domicilio_fiscal`,
`estado_supervivencia`, todos opcionales. Devuelve la persona (como en la
búsqueda). Cambia en **todas** las caries donde figura: dejalo claro en la
UI. Si el nuevo CUIT/DNI ya es de otra persona → `409` con su
`titular_id`.

### 8.15 Contactos

Mismas reglas que §8.14: `admin`/`tecnico`, auditado, devuelven la ficha.
La agenda global (todos los contactos de todas las caries) está al final de
esta sección: `GET /api/admin/contactos`.

#### `POST /api/admin/relevamientos/:id/contactos`

```json
{ "titular_id": 88, "vinculo": "titular", "tipo": "telefono", "valor": "342-…", "nota": null }
{ "nombre": "Vecina del 1236", "vinculo": "vecino", "tipo": "telefono", "valor": "342-…" }
```

- **O `titular_id` o `nombre`**: sin ninguno → `400`. El `titular_id` tiene
  que estar vinculado a **esta** carie (si no → `400`).
- `vinculo` default `otro`. `tipo`: `telefono` | `email` | `domicilio`.

#### `PATCH /api/admin/relevamientos/:id/contactos/:contactoId` · `DELETE …/contactos/:contactoId`

PATCH con los mismos campos, opcionales (`null` borra, salvo `vinculo`).
Vaciar el `nombre` de un contacto sin titular → `400`. DELETE lo borra de
verdad (queda registrado en `acceso_log`). Contacto de otra carie o
inexistente → `404`.

#### `GET /api/admin/contactos` — agenda global

Rol `admin` o `tecnico` (`lectura` → `403`). Todos los contactos de todas las
caries activas, para buscar por persona o por carie sin abrir ficha por ficha.
**Auditado**: cada respuesta con resultados deja en `acceso_log`
(`accion = 'agenda_contactos'`) una fila por cada par (carie, titular)
entregado; una respuesta vacía no deja nada.

Query (todos opcionales): `nro_relevamiento` (número de carie, no el id
interno), `q` (mín. 2 caracteres: nombre del contacto o del titular, teléfono,
email o nota; sin distinguir mayúsculas ni acentos; si `q` parece un teléfono
también compara solo por dígitos), `vinculo`, `tipo`, `pagina` (1) y `tamanio`
(25, máx. 100). Orden: nro de carie, nombre.

```json
{
  "total": 2, "pagina": 1, "tamanio": 25,
  "items": [{
    "id": 14, "relevamiento_id": 1180, "nro_relevamiento": 435,
    "direccion": "San Martín 1236", "titular_id": null,
    "nombre": "Vecina del 1236", "vinculo": "vecino", "tipo": "telefono",
    "valor": "342 456-7890", "nota": null,
    "actualizado_en": "2026-10-07T06:00:26.620Z"
  }]
}
```

Para editar o borrar un contacto se usan las rutas de la carie (`relevamiento_id`
viene en cada fila).

### 8.16 Deudas de una carie

#### `GET /api/admin/relevamientos/:id/deudas`

Rol `admin` o `tecnico` (`lectura` → `403`). **Auditado**: cada llamada deja
una fila en `acceso_log` (`accion = 'deudas'`). Pedilo cuando se abre la
sección de deudas, no al cargar la ficha. Relevamiento inexistente → `404`.

```json
{
  "municipal": [{
    "padron": "0123456789", "fecha": "2026-02-01",
    "tgi_mensual": 15230.5, "total_tgi": 182766, "sobretasa_baldio": true,
    "multa_31bis": null, "deuda_vallas": null, "exento": false
  }],
  "titulos_ejecutivos": [
    { "padron": "0123456789", "numero": "4521", "anio": 2024, "referencia": null }
  ],
  "provincial": [{
    "partida": "0825000000000001", "fecha": "2026-02-01",
    "deuda_api": 98000, "valuacion": null, "exento": false
  }]
}
```

- Municipal y títulos cuelgan de los **padrones** de la carie; provincial de
  sus **partidas**. No hay relación entre ambos mundos (decisión del equipo).
- Montos como número (pueden ser `null`). `exento: true` no es "deuda 0":
  mostralo como "Exento".
- Listas vacías = no hay dato cargado (el histórico fiscal es ralo).
- Estos datos **no existen en ningún endpoint público** y no hay que
  guardarlos en `localStorage`.
- Cada título trae su `id` (lo que se manda al editarlo).

#### Escritura de deudas

Rol `admin` o `tecnico` (`lectura` → `403`). **Solo alta y edición: no hay
borrado.** Todas devuelven el mismo objeto del `GET` (ya actualizado) y
dejan una fila en `acceso_log` con `accion = 'deudas_escritura'`.
Relevamiento inexistente → `404`.

El padrón (o la partida) **tiene que estar vinculado a esa carie**; si no →
`400`. Se mandan como **texto**, igual que en el PATCH del relevamiento.

| Endpoint | Body | Qué hace |
|---|---|---|
| `PUT /api/admin/relevamientos/:id/deudas/municipal` | `padron`, `fecha`, y opcionales `tgi_mensual`, `total_tgi`, `sobretasa_baldio`, `multa_31bis`, `deuda_vallas`, `exento` | Upsert del mes por (padrón, fecha) |
| `PUT /api/admin/relevamientos/:id/deudas/provincial` | `partida`, `fecha`, y opcionales `deuda_api`, `valuacion`, `exento` | Upsert del mes por (partida, fecha) |
| `POST /api/admin/relevamientos/:id/deudas/titulos-ejecutivos` | `padron` y opcionales `numero`, `anio`, `referencia` | Alta (`201`) |
| `PATCH /api/admin/relevamientos/:id/deudas/titulos-ejecutivos/:tituloId` | `numero`, `anio`, `referencia`, todos opcionales (body vacío → `400`) | Edita; un título que no es de esta carie → `404` |

- `fecha` es `AAAA-MM-DD` (estricta: `2026-02-31` → `400`). El upsert crea el
  mes si no existe y lo actualiza si existe: **no duplica**.
- En el upsert, un campo **ausente no se toca**; `null` **borra** ese monto.
  `exento` no admite `null`.
- Montos ≥ 0 con hasta 2 decimales. Más de 2 decimales o negativos → `400`.
- `exento: true` no es "deuda 0": no mandes `0` para decir "exento".

### 8.17 Visitas

Leer: cualquier rol. Escribir: `admin` o `tecnico`. Las `notas` son internas
(nunca salen por `/api/public/*`).

#### `GET /api/admin/relevamientos/:id/visitas`

Array, más reciente primero. Las dadas de baja no aparecen.

```json
[{
  "id": 5, "relevamiento_id": 42, "tipo": "realizada",
  "fecha": "2026-09-30", "notas": "Pasto alto.",
  "usuario": "Solange", "creado_en": "2026-10-01T12:00:00.000Z"
}]
```

#### `POST /api/admin/relevamientos/:id/visitas`

`{ "tipo": "realizada", "fecha": "2026-09-30", "notas": "…" }`. Solo `tipo` es
obligatorio (`coordinada` | `realizada` | `no_realizada`); `fecha` formato
`AAAA-MM-DD`. El autor es el usuario del token. Devuelve la visita (`201`).

#### `PATCH /api/admin/visitas/:id`

Mismos campos, opcionales; body vacío → `400`. Devuelve la visita.

#### `DELETE /api/admin/visitas/:id`

**Baja lógica**: `204` sin cuerpo; la visita desaparece del listado pero la
fila se conserva (puede tener fotos o eventos asociados). Una visita ya dada
de baja o inexistente → `404`.

### 8.18 Fotos y documentos (S3 privado)

El bucket es **siempre privado**. El archivo **nunca pasa por el backend**: el
navegador lo sube directo al bucket con una URL prefirmada, y el backend
después verifica que quedó bien. Son tres pasos:

```
1. POST /api/admin/media/presign          → { clave, url_subida, content_type, … }
2. PUT  <url_subida>  (directo al bucket)  → el archivo
3. POST /api/admin/relevamientos/:id/media → registra la foto (el backend hace un HEAD al bucket)
```

> Si el bucket no está configurado (faltan las variables `S3_*`), los
> endpoints de escritura responden **`503`** con
> `"El almacenamiento de imágenes todavía no está configurado."` y la galería
> sale vacía. Es un estado normal del entorno, no un error del cliente.

#### `POST /api/admin/media/presign`

Rol `admin` o `tecnico`. Pide una URL para subir **un** archivo.

```json
{ "relevamiento_id": 42, "tipo_contenido": "image/jpeg", "tamano_bytes": 2480113 }
```

- Destino: `relevamiento_id` (una carie) **o** `denuncia_id` (una denuncia),
  exactamente uno de los dos; si no, `400`. Inexistente → `404`.
- `tipo_contenido`: `image/jpeg` | `image/png` | `image/webp` |
  `application/pdf`. Cualquier otro → `400` (no hay SVG ni HEIC).
- `tamano_bytes`: el tamaño **exacto** del archivo, `1 … 10 MB` (configurable
  con `MEDIA_MAX_MB`). Va firmado en la URL.

Respuesta `200`:

```json
{
  "clave": "relevamientos/42/0f8fad5b-d9cb-469f-a165-70867728950e.jpg",
  "url_subida": "https://…/relevamientos/42/0f8fad5b-….jpg?X-Amz-Signature=…",
  "metodo": "PUT",
  "content_type": "image/jpeg",
  "expira_en": "2026-10-08T15:05:00.000Z",
  "tamano_maximo_bytes": 10485760
}
```

La URL vence a los **5 minutos** (`MEDIA_SUBIDA_SEGUNDOS`). Guardá la `clave`:
la necesitás en el paso 3.

#### Paso 2 — subir el archivo

```ts
const archivo: File = input.files[0];
const p = await api('/admin/media/presign', {
  method: 'POST',
  body: JSON.stringify({
    relevamiento_id: id,
    tipo_contenido: archivo.type,
    tamano_bytes: archivo.size,
  }),
});
const subida = await fetch(p.url_subida, {
  method: p.metodo,
  headers: { 'Content-Type': p.content_type }, // EXACTO: va firmado
  body: archivo,                                // el navegador pone el Content-Length solo
});
if (!subida.ok) throw new Error('No se pudo subir la imagen');
```

- Es una llamada **directa al bucket**, no a la API: **no lleva** el
  `Authorization: Bearer`. Mandarlo rompe la firma.
- `Content-Type` y tamaño tienen que ser los del presign; si no, el bucket
  rechaza la subida (`403`).
- **Requiere CORS en el bucket** (`PUT` desde el dominio del panel). Si el
  navegador bloquea el PUT con un error de CORS, es configuración del bucket,
  no de la API: ver `DESPLIEGUE.md` §3b.
- Comprimí/redimensioná la foto del celular en el cliente si podés: 10 MB es
  el tope, no el objetivo.

#### `POST /api/admin/relevamientos/:id/media` — registrar

Rol `admin` o `tecnico`.

```json
{
  "clave": "relevamientos/42/0f8fad5b-….jpg",
  "fecha": "2026-10-01",
  "descripcion": "Frente, vereda con pasto alto",
  "visita_id": 5,
  "publica": false
}
```

Solo `clave` es obligatoria. `fecha` (`AAAA-MM-DD`) es la de la **toma**: sin
fecha cierta una foto no es evidencia. `visita_id` tiene que ser una visita de
**esta** carie. `publica` es `false` por defecto (ver abajo).

El backend verifica contra el bucket antes de crear nada:

| Falla | Código |
|---|---|
| La clave no es de esta carie, no tiene la forma que genera el presign, o trae `../` | `400` |
| El archivo todavía no está en el bucket (¿terminó el PUT?) | `400` |
| El tipo real no es de los admitidos, o no coincide con la extensión | `400` |
| Pesa 0 bytes o más de `MEDIA_MAX_MB` | `400` |
| `publica: true` sobre un PDF | `400` |
| Visita ajena o inexistente | `400` |
| La misma clave ya está registrada | `409` |
| Carie inexistente | `404` |

Devuelve `201` con la foto (`MediaDto`, ver abajo).

#### `GET /api/admin/relevamientos/:id/media` — galería

**Cualquier rol** (no hay datos personales; las notas de visita ya las ve
`lectura`). Array, la toma más reciente primero; las dadas de baja no salen.

```json
[{
  "id": 9,
  "relevamiento_id": 42,
  "visita_id": 5,
  "tipo": "foto",
  "tipo_contenido": "image/jpeg",
  "tamano_bytes": 2480113,
  "fecha": "2026-10-01",
  "descripcion": "Frente, vereda con pasto alto",
  "publica": false,
  "subida_por": "Solange",
  "creado_en": "2026-10-02T12:00:00.000Z",
  "url": "https://…/relevamientos/42/….jpg?X-Amz-Signature=…",
  "url_expira_en": "2026-10-02T12:05:00.000Z"
}]
```

- **`url` es una URL prefirmada que vence a los 5 minutos**
  (`MEDIA_LECTURA_SEGUNDOS`). Usala para el `<img src>` y **no la guardes**:
  si la pantalla queda abierta, volvé a pedir la galería. Un `403` al cargar
  una imagen casi siempre es una URL vencida.
- `tipo`: `foto` | `documento` (PDF). Para un documento mostrá un ícono y un
  enlace, no un `<img>`.
- La clave del objeto en el bucket **no se devuelve** en ninguna respuesta.

#### `PATCH /api/admin/media/:id` — editar y publicar

Rol `admin` o `tecnico`. Campos opcionales: `fecha`, `descripcion`,
`visita_id`, `publica`. Body vacío → `400`. Devuelve la foto.

#### `DELETE /api/admin/media/:id`

Rol `admin` o `tecnico`. **Baja lógica**: `204`; la foto sale de la galería y
del mapa público, la fila y el archivo del bucket se conservan. Ya dada de
baja → `404`.

#### Qué se ve en el mapa público (`publica`)

**Una foto NO es pública por defecto.** Puede mostrar personas, patentes o el
interior de una vivienda; alguien del equipo la revisa y la marca con
`publica: true`. Reglas:

- Solo las **fotos** (no los PDF) pueden ser públicas.
- Aunque esté marcada, solo se ve si el caso está **`confirmada`**: al sacar
  el caso de ese estado sus fotos dejan de ser públicas solas.
- Despublicar o dar de baja corta el acceso al instante (una URL ya firmada
  vive hasta que vence, ≤ 5 min).
- El **epígrafe (`descripcion`) también es público** en esas fotos: no cargar
  datos personales ahí.
- Pensalo en la UI: un interruptor "Mostrar en el mapa público" por foto,
  apagado de entrada, con una advertencia al encenderlo.

Cómo la consume el mapa público: §7.1 (`foto_id`), §7.3 (`fotos`) y §7.5.

#### `GET /api/admin/denuncias/:id/media` — imágenes de una denuncia

Rol `admin` o `tecnico` (es contenido de un vecino). Array
`[{ id, denuncia_id, tipo, fecha, creado_en, url, url_expira_en }]`, con la
misma URL prefirmada de 5 minutos.

**Incluye las fotos que subió el vecino** (§7.6): al abrir la denuncia, el backend revisa los 3
casilleros del bucket y registra las imágenes válidas que todavía no estaban (una foto que no es
imagen o pesa de más se ignora y nunca se firma). Es idempotente. En el listado de denuncias
(§8.9), `cantidad_imagenes` ya cuenta las fotos que avisó el POST del vecino aunque nadie haya
abierto la denuncia todavía, así que sirve para mostrar el ícono de "trae fotos". Para subir una imagen a una denuncia: el
mismo presign con `denuncia_id` y después §8.11 bis para registrar la clave.

---

## 9. Valores válidos

Los enums vienen del schema; mandar otra cosa es `400`.

```
tipo (relevamiento)      carie | vacancia            (catálogo extensible)
estado_registro          carga | en_revision | confirmada | eliminada
motivo_baja              no_es_carie | en_transformacion | recuperada | duplicada | otro
patrimonio_tipo          ninguno | parcial | cautelar | integral | monumento
geo_fuente               tablero | manual | direccion
rol_usuario              admin | tecnico | lectura

titular.tipo             fisica | juridica | estatal
estado_supervivencia     en_vida | fallecido | desconocido
titular.rol              titular | condomino | sucesion | otro
fuente (titularidad)     provincial_scit | municipal | relevamiento_propio | vecino | otro
contacto.vinculo         titular | familiar | vecino | vecinal | otro
contacto.tipo            telefono | email | domicilio

denuncia.tipo            baldio | casa_abandonada | ambiental
denuncia.origen          linea_0800 | web
denuncia.estado          pendiente | en_curso | resuelta

dato_pendiente.estado    pendiente | no_aplica | inexistente
dato_pendiente.campo     partida | padron | titulares | direccion
```

**Los 8 distritos**: `NORTE`, `NOROESTE`, `ESTE`, `NORESTE`, `SUROESTE`,
`OESTE`, `CENTRO`, `LA COSTA`. Están acá como referencia, pero **los ids los
pedís a `GET /api/admin/catalogos`** (§8.2) — no los hardcodees, igual que
las vecinales y las zonas.

---

## 10. Lo que todavía NO existe

No diseñes contra esto sin avisarme; cuando haga falta lo priorizamos.

| Falta | Estado |
|---|---|
| Migrar las fotos que ya existen (Google My Maps / Drive) al bucket | Pendiente: es un proceso aparte (script), no un endpoint. Hasta entonces las caries arrancan sin fotos |
| Tramitar una denuncia → crear el relevamiento | **Idea a futuro, no se desarrolla ahora.** Hoy solo se puede *vincular* a una carie existente (§8.10). Se retoma cuando el equipo termine lo que tiene en curso |
| Borrar deudas y títulos ejecutivos | Decisión: solo alta y edición (§8.16); un dato mal cargado se corrige editándolo |
| Ficha PDF (`GET /admin/relevamientos/:id/ficha.pdf`) | Pendiente. Hay un ejemplo del formato esperado |
| Street View (`GET /admin/streetview/check`) | Falta la API key de Google |
| CRUD de eventos | La tabla existe, los endpoints no. (Los "expedientes" del panel son los proyectos de ordenanza, §8.13) |
| Ordenar el listado por columna | Hoy el orden es fijo |
| Refresh token | No hay. El JWT vence a las 8 h y se vuelve a loguear |
| Módulo del procedimiento legal (notificaciones, plazos, sanciones) | **Diseñado, no implementado**: depende de que se apruebe la ordenanza |

También conviene saber: **los 383 casos migrados están todos en
`estado_registro: "carga"`**. Todavía no se decidió si pasan en bloque a
`confirmada`. Si el panel muestra un semáforo por estado, hoy va a estar
todo del mismo color.

---

## 11. Recetas

### Cliente HTTP mínimo

```ts
const BASE = process.env.NEXT_PUBLIC_API_URL!; // https://…/api

export async function api<T>(ruta: string, opciones: RequestInit = {}, token?: string): Promise<T> {
  const respuesta = await fetch(`${BASE}${ruta}`, {
    ...opciones,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opciones.headers,
    },
  });

  if (respuesta.status === 401) throw new SesionVencida();
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => ({}));
    // `message` puede ser string o string[]; `mensaje` aparece en 429 y 500.
    const detalle = cuerpo.message ?? cuerpo.mensaje ?? 'Error inesperado';
    throw new ErrorApi(respuesta.status, Array.isArray(detalle) ? detalle : [detalle]);
  }
  return respuesta.json() as Promise<T>;
}
```

### El mapa con MapLibre

```ts
map.addSource('caries', { type: 'geojson', data: `${BASE}/public/inmuebles.geojson` });
map.addLayer({ id: 'pines', type: 'circle', source: 'caries', paint: { 'circle-radius': 5 } });

map.on('click', 'pines', (e) => {
  const f = e.features![0];
  abrirFicha(f.id);                    // ojo: el id está acá, no en properties
  mostrarPopup(f.properties);          // ya tenés nombre, dirección, distrito…
});
```

Para el heatmap por distrito, `fill` con `['get', 'peso']` interpolado — el
peso ya viene 0–1, no lo escales de nuevo.

### Corregir el pin (el flujo completo)

```ts
const ficha = await api(`/admin/relevamientos/${id}/geo`, {
  method: 'PATCH',
  body: JSON.stringify({ lat, lng }),
}, token);

repintar(ficha);            // vuelve la ficha completa, con el distrito ya re-derivado
void api('/admin/relevamientos/agregados/refrescar', { method: 'POST' }, token);
```

### Sesión vencida

El 401 llega en cualquier momento (el token dura 12 h). Un interceptor que
limpia la sesión y redirige al login evita que el usuario vea ocho errores
distintos. Para que no pase mientras se trabaja, renová con
`POST /admin/auth/renovar` antes de `expira_en` (§4).

---

## 12. Levantar el backend en local

Si querés desarrollar sin depender del backend desplegado:

```bash
pnpm install
cp .env.example .env           # completar contraseñas, DENUNCIA_IP_SALT y JWT_SECRET

pnpm db:up                     # Postgres + PostGIS en Docker (puerto 5433)
pnpm migrar:dev                # migraciones SQL versionadas
pnpm db:roles                  # crea los 3 roles de Postgres

python etl/importar_catalogos.py            # catálogos geográficos
python etl/importar_planilla.py --aplicar   # 383 relevamientos con coordenadas

pnpm usuario:crear -- --email vos@santafe.gob.ar --nombre "Tu Nombre" --rol admin
pnpm start:dev                 # http://localhost:3000/api
```

Acordate de agregar tu origen (`http://localhost:3000` si Next corre ahí) a
`CORS_ORIGENES` en tu `.env`.

**El template "Postgres" de Docker/Railway no trae PostGIS** y la primera
migración empieza con `CREATE EXTENSION postgis`. El `docker-compose.yml`
del repo ya usa la imagen correcta.

Prueba rápida de que anda todo:

```bash
curl localhost:3000/api/health
curl localhost:3000/api/public/heatmap | head -c 300

TOKEN=$(curl -s -X POST localhost:3000/api/admin/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"vos@santafe.gob.ar","contrasena":"..."}' | jq -r .token)

curl -H "Authorization: Bearer $TOKEN" 'localhost:3000/api/admin/relevamientos?tamanio=5'
```
