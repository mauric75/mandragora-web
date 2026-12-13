# Bitácora — API propia en cPanel (13/12/2026)

## Resultado

La API dejó de depender de Vercel y corre como aplicación Node.js en el mismo hosting de `mandragora.uy`.

- **Dirección:** `https://mandragora.uy/api`
- **Aplicación Passenger:** `mandragora-api`
- **Carpeta:** `/home/a397078/api-app`
- **Node:** 22.23.5 (`/opt/cpanel/ea-nodejs22/bin/node`)
- **Datos públicos:** `/home/a397078/public_html/data`
- **Datos privados:** `/home/a397078/private-data`

El sitio estático sigue en `public_html` y no cambió de dirección.

## Qué se armó

### 1. Router compatible con las funciones de Vercel

Archivo `api-app/server.js`:

- Recibe el prefijo `/api` y lo quita antes de buscar la ruta.
- Completa `req.body` para JSON (hasta 1 MB).
- Agrega `res.status()`, `res.json()` y `res.send()` como en Vercel.
- Ignora `/api` en la raíz, responde `/api/health` y devuelve 404 JSON para rutas desconocidas.
- Mantiene el mismo contrato que usaba `admin.html`, por lo que el panel no se tocó.

### 2. Almacenamiento propio (sin GitHub)

Archivo `api-app/lib/storage.js`:

- Lectura y escritura de JSON con archivo temporal + renombre (evita archivos a medias).
- Bloqueo por archivo (`.lock`) con vencimiento a los 30 segundos.
- Los JSON públicos viven en `public_html/data` y se sirven como antes (`/data/*.json`).
- Los datos privados (reservas) viven en `private-data`, fuera de la carpeta pública, con permisos `0600`.

### 3. Endpoints adaptados

| Endpoint | Estado | Dónde guarda |
|---|---|---|
| `/api/admin-auth` | Funciona | Cookie HMAC de 30 minutos |
| `/api/agenda` | Funciona | `public_html/data/agenda.json` |
| `/api/docentes` (docentes y obras) | Funciona | `public_html/data/docentes.json` y `obras.json` |
| `/api/docentes` (upload de imágenes) | Funciona | `public_html/assets/images/uploads/` |
| `/api/noticias-save` | Funciona | `public_html/data/noticias.json` |
| `/api/reservas` | Funciona | Supabase (tabla `reservas`) |
| `/api/docentes` (comentarios) | Funciona | Supabase (tabla `comentarios`) |
| `/api/push` | Suscripción lista; envío pendiente de VAPID | Supabase |
| `/api/push-send` | Pendiente de VAPID | — |
| `/api/mercadopago` | Devuelve 501 (fuera de alcance) | — |
| `/api/ai-admin/chat` | Devuelve 501 (fuera de alcance) | — |

### 4. Subida de imágenes local

- Ya no usa Supabase Storage.
- Acepta solo imágenes reales (jpg, png, webp, gif, avif) verificando el contenido, no el nombre.
- Máximo 5 MB.
- Devuelve `/assets/images/uploads/<aleatorio>.<ext>`.
- La carpeta se crea sola en la primera subida.

### 5. Reservas y comentarios con Supabase

El 13/12/2026 se cargó `SUPABASE_SERVICE_ROLE_KEY` en el `.env` del servidor (clave `service_role` del proyecto `qreponqhjjqfzsqjweza`, verificado que no está vencida). A partir de ahí:

- El formulario público de reservas vuelve a guardar en Supabase (tabla `reservas`).
- El panel muestra las reservas reales que ya existían.
- Los comentarios públicos y del panel funcionan de nuevo contra la tabla `comentarios`.
- El puente local (`private-data/reservas.json`) queda solo como respaldo automático si algún día falta la clave. No se usa mientras Supabase esté configurado.

> La clave no se escribe en ninguna documentación ni en el repositorio. Vive solo en `/home/a397078/api-app/.env` (permisos `0600`).

### 6. Configuración y seguridad

- `.env` de la app en `/home/a397078/api-app/.env`, permisos `0600`.
- Variables cargadas sin dependencias externas.
- El `.env` no es accesible por web (`/api/.env` devuelve 403).
- `private-data` no es accesible por web (404).
- `docs/` no se publicó en cPanel (404), a diferencia de Vercel.

## Cómo operar

### Reiniciar la API

Passenger se reinicia al tocar:

```
/home/a397078/api-app/tmp/restart.txt
```

No hace falta reiniciar Apache ni el servidor.

### Actualizar el código

1. Preparar el ZIP de `api-app` sin `node_modules`, `.env` ni `tmp`.
2. Subirlo a `tmp` y descomprimirlo en `api-app` (se usó un instalador PHP temporal, ya eliminado).
3. Tocar `tmp/restart.txt`.
4. Probar `/api/health`.

### Ver estado

`https://mandragora.uy/api/health` devuelve:

- versión de Node,
- tiempo encendido,
- carpeta de datos,
- si están configurados admin, Supabase y VAPID.

## Pruebas realizadas

### Locales

- 14 de 14 pruebas del router y endpoints.
- 6 de 6 pruebas de subida de imágenes (incluye rechazo de PHP disfrazado).
- Prueba de escritura concurrente con bloqueo.

### En producción

- Login real con cookie: 204.
- Sesión verificada: 204.
- Agenda, docentes, obras, noticias: listados con datos reales.
- Panel completo: Reservas, Noticias, Docentes, Agenda, Obras, Push y Comentarios abren sin errores.
- Subida de imagen desde el panel: archivo creado y visible por URL.
- Reserva pública: 201 y visible en el panel.
- Reserva sin sesión en el panel: 401.
- Imagen de prueba eliminada después de verificar.
- Con Supabase conectado (13/12/2026): `health` informa `supabase: true`.
- Reservas reales de Supabase visibles en el panel: 4 (totales y pendientes correctos).
- Reserva pública de prueba: 201 en Supabase y eliminada después por REST.
- Comentarios: listar 5 existentes, crear uno de prueba y borrarlo: 200 en los tres pasos.

## Notificaciones push (13/12/2026)

- Se generó un par nuevo de claves VAPID (la privada anterior no estaba en ningún archivo).
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` quedaron en el `.env` del servidor.
- `assets/js/push.js` tiene la clave pública nueva y renueva solo la suscripción del navegador cuando detecta claves distintas (marca `mandragora-push-v2`).
- `sw.js` subió a `CACHE_VERSION = 'v6'` para que los navegadores no sigan sirviendo la copia vieja.
- `health` informa `vapid: true`.
- **Pendiente:** crear la tabla `mandragora_push_subscriptions` en Supabase (no existía). Hasta entonces, el envío devuelve un error de tabla inexistente.
- **Hecho:** tabla creada por el usuario el 13/12/2026; el envío responde `{"ok":true,"total":0,...}`.
- **Probado de punta a punta (13/12/2026):** dos dispositivos suscriptos (computadora y celular); envío `{"ok":true,"total":2,"sent":2,"failed":0}` y las dos notificaciones llegaron.
- **Hecho:** la pestaña Chat IA del panel quedó oculta (`display:none`) y fuera de `VALID_TABS` hasta que se implemente.

## Copia de respaldo en Vercel (13/12/2026)

- Se actualizaron `ADMIN_PASSWORD` y `ADMIN_SESSION_SECRET` en el entorno Production.
- Se eliminaron `ADMIN_PASSWORD_EDITOR` y `ADMIN_PASSWORD_CONSULTA` (eran credenciales públicas del documento y no se usaban).
- Se publicó main con la documentación limpia: los documentos ya no muestran contraseñas ni secretos.
- El panel de respaldo acepta la contraseña nueva (204) y rechaza la vieja (401).
- El historial de Git sigue conservando los valores viejos, pero ya están rotados.

## Pendientes

1. **Clave de servicio de Supabase** (`SUPABASE_SERVICE_ROLE_KEY`): cargada el 13/12/2026. Comentarios y reservas funcionan.
2. **Claves VAPID** (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`): falta la privada; sin ella no se pueden enviar notificaciones. Hay que decidir si se recupera o se genera un par nuevo (los suscriptos actuales tendrían que volver a suscribirse).
3. **Pagos** (`MERCADOPAGO_ACCESS_TOKEN`): etapa posterior.
4. **Chat IA**: fuera de alcance por decisión del usuario.
5. **Roles editor/consulta**: las contraseñas están vacías; hoy solo se usa admin.
6. **Rotar credenciales**: hecho en cPanel el 13/12/2026 (contraseña de admin y secreto de sesión). Falta actualizar la copia de Vercel cuando se decida desplegarla.

## Alerta de seguridad (13/12/2026)

- El repositorio `mauric75/mandragora-web` es **público**.
- `docs/DOC-TECNICO-IA.md` y `docs/BITACORA-4-AGOSTO-2026.md` tenían contraseñas y un secreto de sesión escritos.
- La copia en Vercel los servía públicamente (`/docs/...`).
- Ya se reemplazaron por marcadores en el repositorio, pero el historial de Git y la copia actual de Vercel los conservan.
- **Acción tomada (13/12/2026):** se cambió la contraseña de admin y se rotó el secreto de sesión en cPanel. La contraseña nueva no está escrita en el repositorio.
- **Pendiente:** actualizar la contraseña en la copia de Vercel (requiere un despliegue nuevo) y no volver a escribir credenciales en documentos.

## Rollback

- El sitio anterior sigue en `https://deploy-phi-wheat.vercel.app`.
- Tag de respaldo: `respaldo-pre-migracion-20261213`.
- ZIP del sitio previo: `C:\Users\HP\Documents\Mandragora\backups\sitio-mandragora-pre-cpanel-2026-12-13.zip`.
- Para volver atrás alcanza con apuntar el dominio a Vercel y restaurar la base de Supabase si hiciera falta.
