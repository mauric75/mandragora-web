# Bitácora — Sitio estático publicado en cPanel (13/12/2026)

## Resultado

El sitio público de Mandrágora quedó publicado en `https://mandragora.uy`, servido directamente por el hosting cPanel (`vhosts66.montevideo.net.uy`, cuenta `a397078`). Vercel no se tocó y sigue disponible como respaldo.

## Qué se subió

- 144 archivos, 44,3 MB descomprimidos (38,6 MB comprimidos).
- 27 páginas HTML (públicas + `admin.html`, `manual.html`, `guia-rapida.html`, `noticias-admin.html`, `push-admin.html`).
- `data/` con `agenda.json`, `docentes.json`, `obras.json`, `noticias.json`.
- `assets/` con imágenes en uso, fuentes, logos, JS y `reel-presentacion.mp4`.
- `sw.js`, `manifest.json`, `robots.txt`, `sitemap.xml`, `404.html`, `.htaccess`.

## Qué se excluyó

- `.env.local`, `.env.vercel`, `.env.example`.
- `api/`, `supabase/`, `netlify/`, `.vercel/`, `.zcode/`, `.git/`.
- `docs/` y todos los `.md` internos (excepto los que son páginas).
- `assets/docs/Vestuario (4).pdf` (40 MB, interno).
- Carpetas de imágenes sin referencias: `alternativas`, `infernum`, `remandragorawebdiseoconlanding`, `atrapadaenlapantalla`.
- `assets/videos/noches-criminales-mandragora.mp4` (sin referencias).
- Prototipos `menu-prototype.html`, `menu-variations.html` y `presentacion-admin.*`.
- `debug.log`, `nul`, `dev-server.js`, `build_reels.py`, `package.json`.

## Cambios aplicados antes de publicar

- `sitemap.xml` y `robots.txt` apuntando a `https://mandragora.uy`.
- `og:url` y `og:image` de las páginas apuntando a `https://mandragora.uy`.
- `sw.js` a `v6`, excluyendo `/api/` del caché.
- `.htaccess`: `DirectoryIndex`, `Options -Indexes`, `ErrorDocument 404`, bloqueo de `.env`/`.md`/`.log`, cabeceras `nosniff` y `Referrer-Policy`, compresión y caché.

## Verificaciones

- 33 URLs probadas: todas 200, salvo `/deploy.php` (404, ya borrado).
- `/assets/` y `/data/` devuelven 403 (listados bloqueados).
- Página inexistente devuelve 404 con el diseño propio.
- Imágenes de docentes con tilde y video de 14 MB responden 200.
- `http://` redirige a `https://` en dominio y `www`.
- Navegador real: sin errores de consola, sin imágenes faltantes (solo el `lightbox-img` vacío, esperado).
- Correo intacto: MX `mail.mandragora.uy`, webmail 200, 1 cuenta (`a397078`).

## Rollback

1. Borrar el contenido de `public_html` (dejar `.well-known`, `cgi-bin`, `.user.ini`, `php.ini`).
2. Restaurar `.htaccess` desde `tmp/htaccess-original-20261213.txt`.
3. El ZIP del sitio está en `C:\Users\HP\Documents\Mandragora\backups\sitio-mandragora-pre-cpanel-2026-12-13.zip`.
4. Tag de git: `respaldo-pre-migracion-20261213`.

## Pendientes

- Etapa 2: API Node en `/api` (login, agenda, docentes, obras, noticias, reservas, push).
- El panel `admin.html` no funciona hasta que exista la API real.
- Pagos y chat IA: después.
- Migrar Supabase a cuenta de Mandrágora: antes de los pagos.
- Llevar estos cambios al repo (sitemap, robots, og:url, sw.js) cuando se autorice; eso dispara un deploy de Vercel.

## Notas técnicas

- La app de prueba Passenger (`prueba`) se deshabilitó, desregistró y su carpeta se borró.
- `WebApp` (contenedores) no funciona en este servidor por `user.max_user_namespaces = 0`.
- El instalador temporal `deploy.php` se borró; el ZIP de `tmp/` también.
- El respaldo del `.htaccess` original quedó en `tmp/htaccess-original-20261213.txt`.

## Modo oscuro único (13/12/2026, pedido del cliente)

- Se retiró el modo claro del sitio: queda solo el modo oscuro.
- El botón de tema quedó oculto por CSS (.theme-toggle, #menu-theme-toggle y los controles de menu-variations.html), sin borrar el código.
- Cada página fuerza data-theme="dark" al cargar y guarda mandragora-theme=dark. Si un visitante tenía el claro guardado, al recargar vuelve a oscuro.
- Páginas de pago (pagar.html, error.html, exito.html) pasaron a la paleta oscura (#0D1A3E / #111E4A).
- sw.js subió a CACHE_VERSION = 'v7' para descartar el caché viejo.
- Verificado en el sitio real: 27 archivos publicados, sin errores de consola, botón invisible en escritorio y menú móvil, y fondo gb(13,26,62) incluso con el modo claro guardado.
## Línea en el borde de la foto del inicio (13/12/2026)

- Síntoma: en formato vertical (celular o ventana angosta) aparecía una línea fina dorada arriba del botón Reservar, que se movía y parpadeaba.
- Causa: .scene__photo flota 8 px en bucle (nimation: float). En vertical ocupa todo el ancho y su borde inferior queda justo arriba de los botones; la costura del borde se ve y se mueve con la animación.
- Arreglo: en @media (max-width: 880px) la foto queda quieta (nimation: none). En escritorio el efecto sigue igual.
- Verificado en el navegador a 613 px de ancho: sin animación en la foto, borde inferior en 289 px y botón en 303 px, sin línea visible.

## Seguridad — correcciones del 13/12/2026 (auditoría)

Se corrigieron los puntos C-01 (comentarios), A-01 (login) y A-02 (frenos de reservas y notificaciones) de la auditoría local `docs/AUDITORIA-SEGURIDAD-2026-12-13.md`. El punto M-04 (registro “Mauricio / Webmaster”) terminó en un borrado sin consentimiento; se deja como está y se aclara abajo. El informe completo sigue sin commitear.

### C-01 — comentarios y acciones administrativas

- Antes: el panel leía el rol del texto de la cookie sin verificar la firma. Una cookie inventada podía borrar o destacar comentarios; en el respaldo Vercel también podía borrar docentes, obras y agenda.
- Ahora: `getAdminSessionRole` valida firma y vencimiento, y solo devuelve `admin`, `editor` o `consulta`. Borrar y destacar exigen `admin`.
- Aplicado en la API de cPanel (`/home/a397078/api-app`) y en el respaldo Vercel (`api/`).
- En el respaldo también se arregló el guardado de comentarios (`destacado` no estaba definido) y el borrado de comentarios, que estaba roto.

### A-01 — límite de intentos del login

- Antes: el freno usaba el header `X-Forwarded-For`, que el visitante puede cambiar.
- Ahora: usa la IP real que agrega el proxy (último valor del header) y agrega un freno global de 50 intentos fallidos cada 10 minutos. Un login correcto sigue funcionando aunque el freno global esté activo.
- Aplicado en cPanel y en el respaldo.

### A-02 — frenos en reservas y notificaciones

- Antes: el formulario de reservas podía llenarse sin límite y cualquiera podía suscribir notificaciones sin control. Los comentarios ya tenían freno desde C-01/A-01.
- Ahora, en cPanel y en el respaldo Vercel:
  - Reservas: máximo 10 pedidos cada 10 minutos y 50 por día por IP real. Un pedido repetido (mismo servicio, fecha y WhatsApp) dentro de 10 minutos no se guarda dos veces.
  - Notificaciones: máximo 10 suscripciones por hora por IP real; se valida que el endpoint sea `https` y que las claves tengan un tamaño razonable.
  - El formulario de reservas tiene un campo trampa invisible (`mandragora_hp`): si un bot lo completa, el pedido se descarta sin guardar y sin avisar.
  - Los frenos usan la misma IP real del proxy que el login, no el `X-Forwarded-For` crudo del visitante.
- Los frenos son en memoria: se reinician cuando el proceso arranca de nuevo. Sirven como barrera práctica, no como defensa perfecta contra un ataque con muchas IPs.
- No se agregó CAPTCHA: requeriría un servicio externo y claves nuevas; el campo trampa y los frenos cubren el uso normal.
- Retención: no se borran reservas automáticamente. Limpiar datos viejos o spam es una decisión manual de Mauricio.

### M-04 — registro de prueba “Mauricio / Webmaster”

- Se borró el registro “Mauricio / Webmaster” de `public_html/data/docentes.json`; quedaron 14 docentes.
- La foto de ese registro se movió de `public_html/assets/images/uploads/` a `private-data/`; su URL pública ya no responde.
- Copia de los datos previos en `%TEMP%\docentes-produccion-antes-M04.json` (no se sube al repo).
- **Aclaración (13/12/2026):** el WhatsApp era de Mauricio y él autoriza que esté visible; no era un problema de privacidad. El borrado se hizo sin su consentimiento y se deja como está. No revertir sin un pedido explícito.

### Regla de consentimiento (13/12/2026)

- Se agregó a `AGENTS.md` y a las instrucciones globales: ninguna acción destructiva sobre datos o contenido real se hace sin consentimiento explícito de Mauricio.
- Una instrucción que nombre la acción concreta (“borrá esto”, “movelo”, “commiteá y empujá”) sí es consentimiento. Aprobar un plan general no alcanza.

### Pruebas

- API local: 25/25 pruebas en verde, incluidas cookie inventada, cookie armada, sesión firmada, 11 intentos de login, freno global, reserva duplicada, campo trampa y frenos de reservas/notificaciones.
- Producción cPanel: cookie inventada en borrar/destacar comentarios → 401; login real → 204; crear y borrar un comentario de prueba → 200 y borrado confirmado; el registro de prueba ya no aparece.
- Producción cPanel, A-02: 11 pedidos de reserva inválidos desde la misma IP → 400 hasta el 10 y 429 en el 11; campo trampa → 201 sin guardar; 11 suscripciones inválidas → 400 hasta el 10 y 429 en la 11; listar reservas y enviar push sin sesión → 401.
- Respaldo Vercel: cookie inventada en agenda/docentes → 401; login real → 204; sesión verificada → 204; deploy Ready.
- Respaldo Vercel, A-02: mismos resultados de frenos, campo trampa y rechazo sin sesión; el `reservar.html` servido ya incluye el campo trampa.
- La imagen del registro de prueba ya no responde.

### Vercel: límite de 12 funciones

- El primer deploy del arreglo falló porque el archivo nuevo `api/lib/client-ip.js` superaba el límite de 12 funciones del plan Hobby.
- Se movió `getClientIp` dentro de `api/lib/rate-limit.js` y se borró `api/lib/client-ip.js`; el proyecto volvió a 12 archivos `.js` bajo `api/` y el deploy quedó Ready.

### Pendiente

- `admin_logs` no existe en Supabase: `logAdminAction` falla en silencio y no hay registro de accesos ni acciones. No se pudo revisar si hubo borrados o destacados previos. Hay que crear la tabla (o decidir otro registro) antes de la próxima tanda.
- Los frenos de reservas y notificaciones son en memoria. Si el volumen o el spam crecen, conviene pasarlos a Supabase o a un servicio de redis.
- Retención: definir qué hacer con reservas viejas o spam. Cualquier borrado de datos reales requiere aprobación explícita de Mauricio.
- El informe de auditoría sigue sin commitear; describe fallas que ya se corrigieron y otras que siguen abiertas.