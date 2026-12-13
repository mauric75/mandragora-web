# Plan de Migración Mandrágora: Vercel → cPanel (versión corregida)

**Fecha:** 2026-12-13
**Reemplaza a:** `docs/PLAN-MIGRACION-CPANEL.md` (borrador original; se conserva como referencia)
**Estado:** listo para ejecutar por etapas, con compuertas de verificación.
**Decisiones de base:** se sale de Vercel; el hosting cPanel ya está contratado; el dominio y el correo ya están en ese servidor; se intenta reutilizar Node.js antes de reescribir en PHP.

---

## 0. Resumen para Mauricio (sin tecnicismos)

- **No hay que mudar el dominio ni el correo.** Ya están en el servidor nuevo. Lo que falta es subir el sitio web.
- **No vamos a reescribir todo de cero.** El servidor tiene Node.js; si la versión es 18 o superior, se puede reutilizar casi todo el código actual, incluido el panel y el chat con IA. Eso reduce el riesgo y el trabajo.
- **Lo más delicado no es copiar las páginas.** Es que el panel siga guardando cambios y que las noticias y obras se actualicen en un solo lugar, sin quedar viejas.
- **Antes de publicar hay que cerrar tres puertas:** las llaves (`.env`), la contraseña que está escrita en el README y el listado de carpetas que hoy muestra el servidor.
- **Los pagos quedan fuera de esta migración** hasta que haya credenciales reales y decidas usarlos. El resto (reservas, comentarios, push, chat, agenda, docentes, obras y noticias) sí se migra.
- **El trabajo realista es de 2 a 3 semanas efectivas**, no 13 días. Si el hosting pone una traba (versión de Node, permisos, tiempo de espera), puede ser más.

---

## 1. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Vercel | Se deja de usar como producción. Se mantiene 30 días como respaldo. |
| Hosting | cPanel de `montevideo.net.uy`, ya contratado. |
| Dominio y correo | Ya apuntan a cPanel. **No tocar DNS, MX ni NS.** |
| Lenguaje | Node.js primero. PHP solo como plan B si el hosting no permite Node 18+. |
| Chat IA | Se conserva. |
| Pagos | Fuera del alcance inicial; fase opcional. |
| Datos | JSON locales en el servidor (fuente única), con copia de seguridad. GitHub queda para el código. |
| Supabase | Se mantiene; no se migra la base. |

---

## 2. Arquitectura objetivo

```text
mandragora.uy (Apache/cPanel)
├── public_html/                 ← sitio estático + data JSON público
│   ├── index.html, escuela.html, ...
│   ├── assets/
│   ├── data/                    ← agenda.json, docentes.json, obras.json, noticias.json (fuente viva)
│   ├── sw.js, manifest.json, robots.txt, sitemap.xml
│   └── .htaccess
├── mandragora-api/              ← app Node.js (fuera de public_html)
│   ├── server.js                ← Express + adaptador de los handlers actuales
│   ├── api/                     ← copia de api/*.js actual
│   ├── lib/storage.js           ← lectura/escritura local con lock y backup
│   ├── package.json
│   └── node_modules/
└── private/                     ← configuración/secretos y backups (nunca público)
    ├── config/
    └── backups/
```

La app Node se monta idealmente en `https://mandragora.uy/api`. Si cPanel solo permite subdominios, se usa `https://api.mandragora.uy` y se ajusta el frontend. **Preferencia: path `/api`**, para no cambiar las URLs del sitio ni las cookies.

---

## 3. Qué se conserva y qué se cambia

| Componente | Acción |
|---|---|
| HTML/CSS/JS público | Copiar, corregir SEO y enlaces; excluir archivos internos. |
| `api/*.js` | Reutilizar con un adaptador Express y cambios puntuales. |
| `api/lib/admin-auth.js` | Reutilizar; leer variables de entorno de cPanel. |
| `api/lib/supabase.js`, `audit.js`, `rate-limit.js` | Reutilizar; revisar IP y límites. |
| `api/ai-admin/chat.js` | Reutilizar; cambiar almacenamiento a local y origen permitido. |
| Lectura/escritura de JSON | Cambiar de GitHub a archivos locales con lock. |
| `pagar.html` + `mercadopago.js` | Fase opcional; hoy no funcionan. |
| `sw.js` | Excluir `/api/` y `/data/` del cache; subir versión. |
| `sitemap.xml`, `robots.txt`, OG | Actualizar a `mandragora.uy`; desactivar GitHub Pages. |
| Docs, presentaciones, PDFs internos | No publicar. |

---

## 4. Fase 0 — Descubrimiento del servidor (medio día)

Objetivo: saber exactamente qué permite el hosting antes de tocar código.

### 4.1 Checklist

- [ ] Entrar a cPanel → **Setup Node.js App** y ver qué versiones de Node ofrece. Anotar la más alta (ideal 20.x o 22.x; mínimo 18.x).
- [ ] Ver si la "Application URL" permite `mandragora.uy/api` o solo subdominios.
- [ ] Ver si hay acceso SSH. Si no, se puede usar el administrador de archivos y la app Node igual.
- [ ] Ver si `npm` está disponible en la app Node (cPanel suele tener "Run NPM Install").
- [ ] Confirmar límites: memoria, procesos, tiempo máximo de request, `post_max_size`, `upload_max_filesize`, espacio en disco.
- [ ] Confirmar que el servidor puede salir a internet hacia `api.deepseek.com`, `api.github.com`, `*.supabase.co` y `api.mercadopago.com`.
- [ ] Confirmar que el certificado SSL cubre `mandragora.uy` y `www` (ya verificado: sí).
- [ ] Confirmar que el correo funciona y que no se tocará DNS/MX.
- [ ] Crear `staging.mandragora.uy` (subdominio) con carpeta propia y contraseña de acceso, para probar sin romper producción.
- [ ] Hacer un backup completo del cPanel antes de subir nada.

### 4.2 Prueba técnica mínima

- Subir a staging un endpoint `/api/health` que devuelva:
  - `process.version`
  - si existe `fetch`
  - si puede escribir en una carpeta de prueba
  - hora del servidor
- No devolver valores de variables de entorno, solo booleanos.
- Si `process.version` es menor a 18 o no hay `fetch`, decidir:
  1. pedir al hosting que habilite Node 18/20; o
  2. pasar al plan B en PHP (ver sección 18).

**Compuerta:** no avanzar hasta saber versión de Node, URL de la app y permisos de escritura.

---

## 5. Fase 1 — Backup y llaves (1 día)

### 5.1 Inventario de variables

Exportar todas las variables de Vercel a un gestor de contraseñas. No crear `.env` dentro del repo ni de `public_html`.

| Variable | Uso | ¿Obligatoria? |
|---|---|---|
| `ADMIN_PASSWORD` | Login del panel | Sí |
| `ADMIN_SESSION_SECRET` | Firma de la cookie | Sí |
| `SUPABASE_URL` | Base y storage | Sí |
| `SUPABASE_SERVICE_ROLE_KEY` | Base y storage | Sí |
| `DEEPSEEK_API_KEY` | Chat IA | Sí |
| `VAPID_PUBLIC_KEY` | Push | Solo si se usa push |
| `VAPID_PRIVATE_KEY` | Push | Solo si se usa push |
| `VAPID_SUBJECT` | Push | Solo si se usa push |
| `MERCADOPAGO_ACCESS_TOKEN` | Pagos | Solo fase opcional |
| `NOTICIAS_ADMIN_SECRET` | Compatibilidad vieja | Evaluar y eliminar si no se usa |
| `GITHUB_TOKEN` | Backup/deploy | Solo si queda backup a GitHub |
| `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH` | Deploy/backup | Solo si se usan |
| `SITE_URL` | URLs de retorno de pagos | Sí, si se usan pagos |
| `DATA_DIR` | Ruta a `public_html/data` | Sí |
| `BACKUP_DIR` | Ruta a backups | Sí |
| `NODE_ENV` | `production` | Sí |
| `TZ` | `America/Montevideo` | Recomendada |

### 5.2 Acciones

- [ ] Rotar las claves que estuvieron expuestas o en riesgo: contraseña admin del README, `ADMIN_SESSION_SECRET`, `GITHUB_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY`.
- [ ] Sacar la contraseña de `README.md`; actualizar documentación.
- [ ] Backup de Supabase: exportar `reservas`, `comentarios`, `admin_logs`, `mandragora_push_subscriptions` y el bucket `imagenes`.
- [ ] Backup del repo: `git clone --mirror`.
- [ ] Guardar una copia del backup fuera del servidor y de GitHub.
- [ ] Verificar si existen las tablas `admin_logs` y `mandragora_push_subscriptions`; si falta la segunda, crear la migración SQL.

---

## 6. Fase 2 — Sitio estático en staging (1-2 días)

### 6.1 Carpeta de publicación limpia

Crear un script `scripts/build-dist.js` (o PowerShell) que copie solo:

- `*.html` públicos (definir lista; excluir prototipos e internos)
- `assets/` (excepto `assets/docs/`, PDFs internos y videos no usados)
- `data/*.json`
- `sw.js`, `manifest.json`, `robots.txt`, `sitemap.xml`, `404.html`, favicon
- `.htaccess`

Excluir siempre:

- `.env*`, `.vercel/`, `.zcode/`, `.git/`
- `api/` (el JS viejo), `netlify/`, `supabase/`, `docs/`
- `dev-server.js`, `build_reels.py`, `debug.log`, `nul`
- `README.md`, `AGENTS.md`, `CONTEXT.md`, `SESSION.md`, `*.md`
- `presentacion-admin.*`, `*.pptx`, `*.pdf` internos
- `assets/docs/` (incluye el PDF de 40 MB)

### 6.2 `.htaccess` corregido

Debe incluir:

- `Options -Indexes`
- HTTPS forzado con condición compatible con proxy
- bloqueo de dotfiles, con excepción de `.well-known`
- bloqueo de `*.log`, `*.sql`, `*.bak`, `*.md`, `*.env`
- `ErrorDocument 404 /404.html`
- headers de seguridad dentro de `<IfModule>`
- cache: imágenes 1 año; CSS/JS 1 semana; HTML sin cache o 5 minutos; JSON sin cache
- compresión dentro de `<IfModule>`

No usar `Header always set` sin `<IfModule mod_headers.c>`; puede dar error 500.

### 6.3 Subida y verificación

- [ ] Subir `dist/` a `staging.mandragora.uy`.
- [ ] Verificar las 29 páginas, assets, videos, fuentes, modo oscuro, menú, WhatsApp, mailto y 404.
- [ ] Verificar que `https://staging.mandragora.uy/.env.local` dé 403/404.
- [ ] Verificar que no haya listado de carpetas.
- [ ] Verificar SSL y redirección HTTP→HTTPS.
- [ ] No tocar `public_html` de producción todavía.

### 6.4 SEO y enlaces

- [ ] Reemplazar `https://mauric75.github.io/mandragora-web/` por `https://mandragora.uy/` en `sitemap.xml`, `robots.txt` y OG.
- [ ] Agregar `canonical` en las páginas públicas.
- [ ] Actualizar `APP-ANDROID.md` si se usa.
- [ ] Agregar `noindex` a admin, manual, noticias-admin, push-admin, presentacion-admin y prototipos.
- [ ] Desactivar GitHub Pages cuando producción esté validada.
- [ ] Search Console: agregar propiedad y enviar sitemap.

---

## 7. Fase 3 — App Node.js en cPanel (1-2 días)

### 7.1 Estructura

```text
~/mandragora-api/
├── package.json          { "type": "module", "dependencies": { "express", "@supabase/supabase-js", "web-push" } }
├── server.js
├── api/                  copia de api/*.js actual
├── api/lib/
├── lib/storage.js        nuevo
└── .env                  solo para pruebas locales; en producción usar variables de cPanel
```

### 7.2 `server.js` (adaptador)

- Crear Express.
- `app.use(express.json({ limit: '1mb' }))` (no consume multipart).
- Montar cada handler actual en su URL:

```js
app.all('/api/admin-auth', adminAuth);
app.all('/api/agenda', agenda);
app.all('/api/docentes', docentes);
app.all('/api/noticias-save', noticias);
app.all('/api/reservas', reservas);
app.all('/api/mercadopago', mercadopago);
app.all('/api/push', push);
app.all('/api/ai-admin/chat', chat);
app.all('/api/push-send', push); // alias de compatibilidad
```

- Si cPanel monta la app con prefijo `/api`, probar también rutas sin prefijo o normalizar `req.url`.
- `app.set('trust proxy', true)` solo si Passenger lo justifica; para rate limit usar `req.socket.remoteAddress` o un helper.
- `server.requestTimeout = 120000; server.headersTimeout = 65000;` para el chat.
- `app.get('/api/health', ...)` temporal: versión, `typeof fetch`, escritura, sin secretos.
- `app.listen(process.env.PORT || 3000)`.
- Manejo de errores global: log interno y respuesta genérica.

### 7.3 Configuración en cPanel

- [ ] Setup Node.js App → crear app:
  - Application root: `mandragora-api`
  - Application URL: `mandragora.uy/api` (preferido)
  - Startup file: `server.js`
  - Node version: la más alta disponible (20/22; mínimo 18)
- [ ] Verificar que no exista una carpeta `public_html/api/` física que tape la app Node; si existe, renombrarla o borrarla.
- [ ] Agregar todas las variables de entorno en la sección "Environment variables".
- [ ] Run NPM Install.
- [ ] Restart.
- [ ] Ver logs.
- [ ] Probar `GET /api/health`.
- [ ] Probar `GET /api/admin-auth` → 401 sin sesión (correcto).
- [ ] Probar login con curl y cookie.
- [ ] Verificar que el sitio estático siga siendo servido por Apache.

**Compuerta:** login, health y una llamada a Supabase funcionando antes de seguir.

---

## 8. Fase 4 — Datos locales (3-5 días)

### 8.1 Módulo `lib/storage.js`

Funciones:

- `readJson(name)`: lee `DATA_DIR/name.json`; si no existe, devuelve `[]`.
- `writeJson(name, data)`: escribe con lock y archivo temporal + `rename`.
- `updateJson(name, mutator)`: lock exclusivo, lee, aplica, valida, escribe, libera.
- `backupJson(name)`: copia a `BACKUP_DIR` con timestamp; conservar las últimas 50.
- Validación de JSON y tamaño máximo.

Reglas:

- Un lock por archivo (lockfile con `wx` y stale timeout).
- Nunca escribir directo sobre el archivo final.
- Si falla la escritura, no dejar el archivo a medias.
- Permisos: `public_html/data` escribible por el usuario de la app; archivos 644, carpeta 755 (ajustar según el hosting).

### 8.2 Refactor de endpoints

- `agenda.js`: leer/escribir local.
- `docentes.js`: docentes, obras, comentarios (comentarios siguen en Supabase), upload (Supabase Storage).
- `noticias-save.js`: leer/escribir local.
- `ai-admin/chat.js`: reemplazar los helpers de GitHub por `storage` para agenda, docentes, obras y noticias. Mantener Supabase para reservas.
- Eliminar la dependencia de `GITHUB_TOKEN` en runtime. GitHub queda solo para código/backup opcional.

### 8.3 Semilla y verificación

- [ ] Copiar los cuatro JSON actuales a `public_html/data/`.
- [ ] Verificar que las páginas que los leen directo (`compania.html`, `index.html`, `noticias.html`) los vean.
- [ ] Verificar que el panel guarde y que el cambio se vea sin redeploy.
- [ ] Verificar que el chat cree/edite/borre y que el cambio se vea.
- [ ] Verificar backup antes de cada escritura.

### 8.4 Migración de datos existente

- [ ] Comparar GitHub vs `public_html/data` antes de cortar; usar GitHub como fuente inicial.
- [ ] Congelar ediciones durante el corte (o avisar que no se edite en Vercel).
- [ ] Después del corte, la fuente es el servidor.

---

## 9. Fase 5 — Endpoints: contratos y correcciones (3-4 días)

Mantener exactamente las URLs y respuestas que espera el frontend.

| Endpoint | Método/acción | Respuesta esperada |
|---|---|---|
| `/api/admin-auth` | GET | 204 si sesión; 401 si no |
| `/api/admin-auth?action=login` | POST `{password}` | 204 + cookie |
| `/api/admin-auth?action=logout` | POST | 204 + cookie borrada |
| `/api/agenda` | POST `{action:"list"}` | `{ok:true,eventos,branch}` |
| `/api/agenda` | POST `{action:"save",evento}` | `{ok:true,id}` |
| `/api/agenda` | POST `{action:"delete",id}` | `{ok:true}` (solo admin) |
| `/api/docentes` | POST `{action:"list"}` | `{ok:true,docentes,branch}` |
| `/api/docentes` | POST `{resource:"obra",action:"list"}` | `{ok:true,obras,branch}` |
| `/api/docentes` | POST `{resource:"comentario",action:"list"}` | `{ok:true,comentarios}` |
| `/api/docentes` | multipart `file` | `{ok:true,url,path}` |
| `/api/noticias-save` | POST `{action:"list"}` | `{ok:true,noticias,branch}` |
| `/api/reservas` | POST | 201 `{ok:true,id}` |
| `/api/reservas` | GET (admin) | `{data:[...]}` |
| `/api/push` | POST `{action:"subscribe"}` | `{ok:true}` |
| `/api/push` | POST `{action:"send"}` | `{ok:true,total,sent,failed}` |
| `/api/ai-admin/chat` | POST `{message,history}` | `{reply}` |
| `/api/mercadopago` | POST `{action,title,price,email}` | JSON de MP (solo fase opcional) |

Correcciones obligatorias:

- [ ] `admin-auth`: aceptar GET y `?action=login/logout`; no cambiar el contrato.
- [ ] `docentes`: `resource` se lee del body, no de la query.
- [ ] Comentarios: borrar solo admin, usando `getAdminSessionRole`, no `hasValidAdminSession`.
- [ ] Noticias: borrar solo admin; agregar validación de rol.
- [ ] Reservas: rate limit por IP en POST público.
- [ ] Push: corregir `/api/push-send` en `admin.html`, `noticias-admin.html` y `push-admin.html`; o dejar alias.
- [ ] Chat: actualizar `isAllowedOrigin` a `mandragora.uy`, `www.mandragora.uy` y `staging.mandragora.uy`; o eliminar CORS al ser same-origin.
- [ ] Upload: no romper multipart; `express.json()` no debe consumirlo.
- [ ] Errores: no devolver `error.message` crudo al cliente; log interno y mensaje genérico.
- [ ] CORS: no usar `*` en endpoints con cookie; same-origin alcanza.
- [ ] Rate limit: usar `REMOTE_ADDR`/`req.socket.remoteAddress`; no confiar en `X-Forwarded-For` sin proxy.
- [ ] Opcional pero recomendado: migrar la comparación de contraseñas a `scrypt`/`bcrypt` y guardar solo el hash; no bloquea la migración.

### 9.1 Decisión sobre push

- Si las claves `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` existen en Vercel, exportarlas y mantenerlas: las suscripciones actuales siguen funcionando.
- Si no existen, hay que elegir:
  - generar claves nuevas (las suscripciones viejas se pierden y hay que volver a suscribirse), o
  - desactivar la pestaña Push y el endpoint hasta más adelante.
- Verificar que la tabla `mandragora_push_subscriptions` exista en Supabase.

---

## 10. Fase 6 — Frontend y service worker (1-2 días)

- [ ] Si la app Node queda en `/api`, no cambiar URLs.
- [ ] Si queda en subdominio, cambiar todas las llamadas a `/api/...` por `https://api.mandragora.uy/...` y configurar cookies/CORS (evitar si se puede).
- [ ] `sw.js`: subir `CACHE_VERSION` a `v6`.
- [ ] `sw.js`: si la URL empieza con `/api/` o `/data/`, network-first o bypass; nunca cachear `/api/admin-auth`.
- [ ] `pagar.html`: ocultar del menú o marcar "próximamente" hasta la fase opcional.
- [ ] `push-admin.html` y `noticias-admin.html`: corregir endpoint o redirigir al admin unificado.
- [ ] `admin.html`: verificar que las 8 pestañas funcionen.
- [ ] Agregar `noindex` a páginas internas.
- [ ] Actualizar sitemap/robots/OG/canonical.
- [ ] Desactivar GitHub Pages.

---

## 11. Fase 7 — Publicación automática y backups (1-2 días)

### 11.1 Código

Elegir una:

- **GitHub Actions → FTPS** a `public_html` (solo `dist/`, sin `data/`) y a `mandragora-api` (sin `node_modules`), con restart de Passenger.
- **Git de cPanel**: repositorio en el servidor, `git pull` por cron o botón; `npm install` y restart.
- **Manual SFTP** al principio, automatizar después.

Regla: **nunca sobrescribir `public_html/data/` con el deploy de código**. Los datos viven ahí y se backup aparte.

### 11.2 Backups

- [ ] Backup completo de cPanel antes del cutover.
- [ ] Cron diario: tar de `public_html/data`, `mandragora-api` (sin `node_modules`) y `private/config` → fuera del servidor.
- [ ] Cron semanal: export de Supabase (o script Node que baje las tablas a JSON/SQL).
- [ ] Retención: 30 días.
- [ ] Probar una restauración en staging.

### 11.3 Monitoreo

- [ ] UptimeRobot o similar para `mandragora.uy` y `/api/health`.
- [ ] Revisar logs de Passenger/Node y de Apache.
- [ ] Alerta de errores 500.
- [ ] Revisar espacio en disco y cuota.

---

## 12. Fase 8 — Pruebas y aceptación (2-3 días)

Matriz mínima:

- [ ] 29 páginas públicas cargan sin 404 de assets.
- [ ] Login/logout/check de sesión.
- [ ] Agenda: listar, crear, editar, borrar; roles.
- [ ] Docentes: listar, crear, editar, borrar, foto, precio.
- [ ] Obras: listar, crear, editar, borrar, imágenes.
- [ ] Noticias: listar, crear, editar, borrar; público ve el cambio.
- [ ] Comentarios: listar, crear público, destacar, borrar admin.
- [ ] Upload: imagen menor a 5 MB; URL pública; error si supera 5 MB.
- [ ] Reservas: alta pública, listado admin, validaciones.
- [ ] Push: suscribir, enviar, recibir; borrar suscripción inválida.
- [ ] Chat: 19 herramientas, roles, historial, imágenes.
- [ ] Pagos: solo si se habilita la fase opcional.
- [ ] Service worker: no cachea API; versión nueva; offline básico.
- [ ] Modo oscuro, menú, WhatsApp, mailto, 404.
- [ ] Móvil y escritorio.
- [ ] SEO: sitemap, robots, OG, canonical.
- [ ] Seguridad: `.env` inaccesible, sin listado, headers, HTTPS.
- [ ] Rendimiento: primera carga, imágenes, videos.

Criterio de aceptación: **todo lo que hoy funciona en Vercel funciona igual en cPanel**, salvo pagos (fuera de alcance) y con las correcciones de seguridad.

---

## 13. Fase 9 — Cutover sin DNS (1 día)

- [ ] Congelar ediciones en Vercel.
- [ ] Backup final de datos.
- [ ] Copiar `public_html/data` actualizado al servidor.
- [ ] Publicar `dist/` en `public_html` (producción).
- [ ] Verificar SSL, redirección y páginas.
- [ ] Probar login y una operación de escritura real.
- [ ] Verificar que el correo siga funcionando.
- [ ] No tocar MX/NS.
- [ ] Mantener Vercel 30 días; no borrar el proyecto ni las variables todavía.
- [ ] Redirect 301 de `deploy-phi-wheat.vercel.app` a `mandragora.uy` (opcional, al final).
- [ ] Desactivar GitHub Pages.
- [ ] Search Console: enviar sitemap nuevo.

### Rollback

Si algo falla:

1. Restaurar `public_html` desde el backup.
2. Si hace falta, volver a apuntar el registro A a Vercel (solo el A; el MX no se toca).
3. Tener el procedimiento escrito y probado antes del cutover.

---

## 14. Fase 10 — Post-migración (1 semana de observación)

- [ ] Revisar logs diarios.
- [ ] Verificar backups.
- [ ] Verificar que Supabase no se pause.
- [ ] Actualizar README, AGENTS, CONTEXT, MANUAL y docs.
- [ ] Sacar `health` o protegerlo.
- [ ] Sacar páginas y prototipos internos.
- [ ] Revisar rendimiento e imágenes pesadas.
- [ ] Rotar claves una vez más si hubo exposición.
- [ ] Recién a los 30 días, eliminar Vercel.

---

## 15. Fase opcional — Pagos

No incluir en la migración base. Si se quiere:

- [ ] Credenciales reales de MercadoPago (access token y public key).
- [ ] Corregir `pagar.html`: enviar `{action:"preferencia"|"suscripcion", ...}`.
- [ ] Usar `SITE_URL` para `back_urls`, no `Origin`.
- [ ] Webhook firmado y registro de pagos.
- [ ] Pruebas sandbox y producción.
- [ ] Política de reembolsos y soporte.

Estimación: 2-3 días adicionales.

---

## 16. Riesgos actualizados

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Node menor a 18 o sin `fetch` | Media | Alto | Pedir Node 20; si no, plan B PHP. |
| cPanel no permite app en `/api` | Media | Medio | Usar subdominio `api.` y ajustar frontend, o proxy. |
| Timeout en chat IA | Media | Alto | Probar; subir timeout; reducir rondas; streaming si hace falta. |
| Escritura de JSON sin permisos | Media | Alto | Probar temprano en staging; ajustar permisos. |
| Pérdida de datos al deployar | Media | Alto | Excluir `data/` del deploy; backup antes de cada escritura. |
| Service worker viejo | Alta | Medio | Subir versión y excluir API. |
| SEO roto | Alta | Medio | Actualizar sitemap/robots/OG; Search Console. |
| Correo roto por tocar DNS | Baja | Muy alto | No tocar MX/NS; solo A si hay rollback. |
| Secretos expuestos | Media | Muy alto | `.env` fuera de public_html; bloquear dotfiles; rotar. |
| Sin backups | Media | Muy alto | Cron diario + prueba de restauración. |
| Pagos mal portados | Alta | Medio | Fuera de alcance hasta decidir. |

---

## 17. Estimación

| Bloque | Días |
|---|---|
| Fase 0-1: descubrimiento, backup, llaves | 1-2 |
| Fase 2: estático + SEO + staging | 1-2 |
| Fase 3: app Node + health + login | 1-2 |
| Fase 4: datos locales + refactor | 3-5 |
| Fase 5: endpoints + correcciones | 3-4 |
| Fase 6: frontend + SW | 1-2 |
| Fase 7: deploy + backups | 1-2 |
| Fase 8-9: pruebas + cutover | 2-3 |
| **Total** | **13-22 días** |

Si se acepta mantener GitHub como almacenamiento y agregar auto-deploy, se pueden restar 2-3 días, pero se suman piezas y latencia. No recomendado para este caso.

---

## 18. Plan B — PHP (solo si Node no es viable)

Si el hosting no permite Node 18+:

- Mantener las URLs reales (`/api/admin-auth` con GET y `?action`).
- Leer `resource` del body, no de la query.
- Usar `$_FILES` para upload.
- Usar Supabase REST/PostgREST; no existe `Supabase\Client` oficial en PHP.
- Para push: `minishlink/web-push` + extensión `gmp` o `bcmath`.
- Configuración fail-closed: nunca `getenv('...') ?: 'xxxx'`.
- Cache de GitHub con `items` y `sha` correctos; no cachear para escrituras.
- Rate limit con `flock` y `REMOTE_ADDR`.
- Evaluar si el chat IA se puede dejar en un servicio Node aparte o si se elimina; portarlo a PHP es la parte más cara.

Estimación: +5-10 días respecto de Node.

---

## 19. Definition of Done

- [ ] `https://mandragora.uy` sirve el sitio nuevo con SSL.
- [ ] `https://mandragora.uy/admin.html` permite login/logout.
- [ ] Las 8 pestañas funcionan.
- [ ] El chat responde y ejecuta las 19 herramientas.
- [ ] Los cambios de contenido se ven sin redeploy.
- [ ] Reservas, comentarios, upload y push funcionan.
- [ ] No hay secretos ni documentos internos accesibles.
- [ ] No hay listado de carpetas.
- [ ] Backups diarios probados.
- [ ] Vercel sigue disponible como rollback por 30 días.
- [ ] Documentación actualizada.

---

## Apéndice A — Ejemplo de `.htaccess`

```apache
Options -Indexes

RewriteEngine On

# HTTPS (compatible con proxy)
RewriteCond %{HTTPS} off
RewriteCond %{HTTP:X-Forwarded-Proto} !https
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# Bloquear dotfiles, excepto .well-known (AutoSSL)
RewriteRule (^|/)\.(?!well-known) - [F]

# Bloquear archivos internos
<FilesMatch "\.(log|sql|bak|env|ini|md)$">
  Require all denied
</FilesMatch>

ErrorDocument 404 /404.html

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>

<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType image/jpeg "access plus 1 year"
  ExpiresByType image/png "access plus 1 year"
  ExpiresByType image/webp "access plus 1 year"
  ExpiresByType image/svg+xml "access plus 1 year"
  ExpiresByType text/css "access plus 1 week"
  ExpiresByType application/javascript "access plus 1 week"
  ExpiresByType application/json "access plus 0 seconds"
  ExpiresByType text/html "access plus 0 seconds"
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css application/javascript application/json image/svg+xml
</IfModule>
```

---

## Apéndice B — Ejemplo de `server.js`

```js
import express from 'express';
import adminAuth from './api/admin-auth.js';
import agenda from './api/agenda.js';
import docentes from './api/docentes.js';
import noticias from './api/noticias-save.js';
import reservas from './api/reservas.js';
import mercadopago from './api/mercadopago.js';
import push from './api/push.js';
import chat from './api/ai-admin/chat.js';

const app = express();
// Ajustar según el hosting; ver la nota de IPs debajo del ejemplo.
// app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    node: process.version,
    fetch: typeof fetch === 'function',
    now: new Date().toISOString(),
  });
});

app.all('/api/admin-auth', adminAuth);
app.all('/api/agenda', agenda);
app.all('/api/docentes', docentes);
app.all('/api/noticias-save', noticias);
app.all('/api/reservas', reservas);
app.all('/api/mercadopago', mercadopago);
app.all('/api/push', push);
app.all('/api/push-send', push);
app.all('/api/ai-admin/chat', chat);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno' });
});

const server = app.listen(process.env.PORT || 3000);
server.requestTimeout = 120000;
server.headersTimeout = 65000;
```

> Nota 1: si cPanel monta la app con el prefijo `/api`, probar las rutas sin prefijo o normalizar `req.url`. Hacerlo en staging antes de producción.

> Nota 2 (IPs y rate limit): en Passenger, `req.socket.remoteAddress` puede ser `127.0.0.1` porque Apache hace de intermediario. Probar en staging qué valor llega. Si es la IP real, usarla. Si es `127.0.0.1`, usar `req.ip` con `app.set('trust proxy', ...)` configurado solo para el proxy de cPanel. No confiar en `X-Forwarded-For` si la app Node fuera accesible directamente desde internet.

---

## Apéndice C — Ejemplo de `lib/storage.js`

```js
import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR;
const BACKUP_DIR = process.env.BACKUP_DIR;

async function withLock(name, fn) {
  const lock = path.join(DATA_DIR, `${name}.lock`);
  let handle;
  for (let i = 0; i < 50; i++) {
    try {
      handle = await fs.open(lock, 'wx');
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  if (!handle) throw new Error('No se pudo obtener el lock');
  try {
    return await fn();
  } finally {
    await handle.close();
    await fs.unlink(lock).catch(() => {});
  }
}

export async function readJson(name) {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, `${name}.json`), 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

export async function updateJson(name, mutator) {
  return withLock(name, async () => {
    const current = await readJson(name);
    const next = await mutator(structuredClone(current));
    const file = path.join(DATA_DIR, `${name}.json`);
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
    await fs.rename(tmp, file);
    return next;
  });
}
```

> El backup antes de escribir y la validación de esquema se agregan en la implementación real. Este snippet es una guía, no código final.

---

## Apéndice D — Comandos de prueba

```bash
# Health
curl -s https://mandragora.uy/api/health

# Login (guardar cookie)
curl -i -X POST 'https://mandragora.uy/api/admin-auth?action=login' \
  -H 'Content-Type: application/json' \
  -d '{"password":"..."}' -c cookies.txt

# Verificar sesión
curl -i https://mandragora.uy/api/admin-auth -b cookies.txt

# Listar agenda
curl -s -X POST https://mandragora.uy/api/agenda \
  -H 'Content-Type: application/json' \
  -d '{"action":"list"}'

# Guardar evento
curl -s -X POST https://mandragora.uy/api/agenda \
  -H 'Content-Type: application/json' \
  -b cookies.txt \
  -d '{"action":"save","evento":{"titulo":"Prueba","fecha":"2026-12-20"}}'

# Chat
curl -s -X POST https://mandragora.uy/api/ai-admin/chat \
  -H 'Content-Type: application/json' \
  -b cookies.txt \
  -d '{"message":"¿Cuántas reservas hay?"}'
```

---

**Fin del plan corregido.**
