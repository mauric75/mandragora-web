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
| `/api/reservas` | Funciona con guardado local | `private-data/reservas.json` |
| `/api/docentes` (comentarios) | Pendiente de Supabase | Supabase |
| `/api/push` | Pendiente de Supabase y VAPID | Supabase |
| `/api/push-send` | Pendiente de Supabase y VAPID | Supabase |
| `/api/mercadopago` | Devuelve 501 (fuera de alcance) | — |
| `/api/ai-admin/chat` | Devuelve 501 (fuera de alcance) | — |

### 4. Subida de imágenes local

- Ya no usa Supabase Storage.
- Acepta solo imágenes reales (jpg, png, webp, gif, avif) verificando el contenido, no el nombre.
- Máximo 5 MB.
- Devuelve `/assets/images/uploads/<aleatorio>.<ext>`.
- La carpeta se crea sola en la primera subida.

### 5. Reservas sin Supabase (puente)

Mientras no esté la clave de servicio de Supabase:

- El formulario público guarda la reserva en `private-data/reservas.json`.
- El panel la muestra igual que antes.
- Cuando se configure Supabase, la API vuelve a usarlo automáticamente.
- Las reservas guardadas en el puente se pueden importar a Supabase después.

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

## Pendientes

1. **Clave de servicio de Supabase** (`SUPABASE_SERVICE_ROLE_KEY`): sin ella no funcionan comentarios, push ni el listado de reservas en Supabase.
2. **Claves VAPID** (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`): sin ellas no se pueden enviar notificaciones.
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
