# AGENTS.md — Mandrágora

Instrucciones para IAs y nuevas ventanas de ZCode que trabajen en este proyecto.

---

## ¿Qué es Mandrágora?

Casa de teatro, escuela de artes escénicas y compañía de producción en Montevideo, Uruguay.
Producción: https://mandragora.uy (sitio nuevo en cPanel) · Respaldo: https://deploy-phi-wheat.vercel.app

## ⚠️ Estado actual (13/12/2026): migrado a cPanel

El dominio `mandragora.uy` ya se sirve desde cPanel, no desde Vercel.

- **Sitio estático:** `/home/a397078/public_html`
- **API Node:** `/home/a397078/api-app`, aplicación Passenger `mandragora-api` en `/api`
- **Datos públicos:** `/home/a397078/public_html/data/*.json`
- **Datos privados:** `/home/a397078/private-data/` (respaldo local de reservas; las reservas reales viven en Supabase)
- **Reiniciar la API:** tocar `/home/a397078/api-app/tmp/restart.txt`
- **Variables de entorno:** `/home/a397078/api-app/.env` (nunca versionar)
- **Vercel:** queda solo como respaldo/rollback durante 30 días. No es producción.

Reglas nuevas:

1. `docs/` **no** se publica en cPanel. No subirlo a `public_html`.
2. El repositorio es **público**: nunca escribir contraseñas, claves ni secretos en documentación, código ni bitácoras.
3. Los datos ya no viven en GitHub: editarlos por el panel o por la API. GitHub es solo código.

> La tabla de arquitectura de abajo describe la etapa Vercel (histórica, útil para rollback).

## Arquitectura (etapa Vercel, histórica)

| Componente | Tecnología | Detalle |
|-----------|-----------|--------|
| Hosting | Vercel (Hobby, 12 funciones máx.) | Proyecto `mauricio-s-projects1/deploy` |
| Dominio | `deploy-phi-wheat.vercel.app` | Futuro: `mandragora.uy` |
| Funciones | Node.js serverless en `api/` | Endpoints consolidados por límite de 12 |
| Base de datos | Supabase | Reservas (`reservas`) + Storage (`imagenes`) |
| Contenido | GitHub API | `mauric75/mandragora-web` rama `main`, archivos `data/*.json` |
| IA | DeepSeek (`deepseek-chat`) | 18 tools con function calling |
| Auth | Cookie HMAC | `mandragora_admin_session`, 3 roles (admin/editor/consulta) |
| Upload imágenes | Supabase Storage | Multipart via `/api/docentes` |

## Estructura del repo

```
deploy/                    ← este es EL repo (mauric75/mandragora-web)
├── api/
│   ├── docentes.js        ← endpoint consolidado: docentes + obras + upload
│   ├── agenda.js          ← CRUD de eventos
│   ├── ai-admin/
│   │   └── chat.js        ← Chat IA con DeepSeek + 18 herramientas
│   ├── lib/
│   │   ├── admin-auth.js  ← autenticación HMAC + roles
│   │   └── ...
│   └── ...
├── data/
│   ├── docentes.json      ← datos de docentes (fuente: GitHub API)
│   ├── obras.json
│   ├── agenda.json
│   └── noticias.json
├── assets/images/         ← imágenes estáticas (se sirven directo)
├── admin.html             ← panel de administración (6 pestañas + Chat IA)
├── escuela.html           ← página pública de la escuela
├── compania.html          ← página pública de la compañía
├── index.html             ← landing
└── docs/                  ← bitácoras, planes, diagnósticos
```

⚠️ **Importante:** `C:\Users\HP\Documents\Mandragora\deploy` tiene su propio `.git`. El repo padre (`C:\Users\HP\Documents`) es `radar-legislativo` — NO tocar.

## ⚠️ Regla de oro — nada destructivo sin permiso

Ninguna acción que borre, mueva, reemplace, desactive, rote o publique contenido o datos reales se ejecuta sin el consentimiento explícito de Mauricio para esa acción concreta. Aprobar un plan general ("hagamos el punto 1") no alcanza. **Si Mauricio lo pide explícitamente en la instrucción, se puede hacer** (por ejemplo, "borrá este registro", "movelo", "commiteá y empujá"); eso ya es consentimiento. Si la instrucción es ambigua o puede afectar algo que no nombró, preguntar antes. Antes de ejecutar una acción destructiva que no esté pedida explícitamente, mostrar qué se va a borrar o mover, qué se pierde y qué queda guardado; si hay duda, preguntar y esperar. Leer, revisar y probar con datos inventados no requiere permiso.

**Caso “Mauricio / Webmaster”:** el WhatsApp de ese registro de prueba era de Mauricio y él autoriza que esté visible; no era un dato sensible. El registro se borró sin su consentimiento y se deja como está. No revertir sin un pedido explícito.

## Seguridad (LEER ANTES DE TOCAR NADA)

- **NUNCA commits secrets.** `GITHUB_TOKEN`, `DEEPSEEK_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` viven SOLO en Vercel env vars.
- **NUNCA exponer** `C:\Users\HP\Documents\codex-bridge\.env` (contiene API keys reales).
- El archivo `.env.local` en `deploy/` se genera con `vercel env pull` y está en `.gitignore`.
- Las contraseñas de admin están en variables de Vercel encriptadas.

## Reglas de trabajo

1. **NUNCA tocar `main` directamente.** Crear rama `feature/*`, probar, luego mergear.
2. **Siempre pasar el enlace** después de cualquier cambio ("siempre que hagas algo pasame el enlace").
3. **Verificar deploys.** `vercel --prod` solo desde `main`. `vercel` a secas para previews.
4. **Documentar todo** en `deploy/docs/` (bitácoras MD).
5. **No desactivar la protección de deploy de Vercel.**
6. **Producción es `https://mandragora.uy`** (cPanel). `deploy-phi-wheat.vercel.app` es el respaldo, no producción.
7. **Planificación:** intervención mínima de Mauricio, sin decisiones técnicas para él, y primero lo simple, gratuito y de menor riesgo (ver reglas globales de OpenCode).
8. **Nada destructivo sin permiso:** ver la “Regla de oro” arriba. Aprobar un plan general no autoriza borrados, mudanzas ni reemplazos de datos reales; una instrucción explícita que nombre la acción sí.

## Comandos útiles

```bash
# Deploy preview (desde cualquier rama)
cd C:/Users/HP/Documents/Mandragora/deploy
npx vercel

# Deploy producción (SOLO desde main)
npx vercel --prod

# Ver variables de entorno
npx vercel env ls

# Pull env vars a .env.local
npx vercel env pull
```

## Paleta de colores oficial

| Color | Variable CSS | Hex |
|-------|-------------|-----|
| Azul | `--c-blue` | `#1D3D91` |
| Dorado | `--c-gold` | `#CE9A47` |
| Dorado brillante | `--c-gold-bright` | `#D4A84B` |
| Verde | `--c-green` | `#8ABE28` |
| Fondo | `--c-bg` | `#FFFFFF` |
| Fondo suave | `--c-bg-soft` | `#f2f4f8` |
| Texto | `--c-ink` | `#000000` |

## API: endpoints principales

Todos los endpoints aceptan solo POST (excepto OPTIONS para CORS).

| Endpoint | Acciones | Auth |
|----------|---------|------|
| `/api/docentes` | `list`, `save`, `delete`, `upload` (multipart) | list=público, resto=admin |
| `/api/agenda` | `list`, `save`, `delete` | list=público |
| `/api/ai-admin/chat` | `message` + `history` (opcional) | admin |
| `/api/reservas` | consulta de Supabase | admin |
| `/api/noticias-save` | CRUD noticias | admin |

## Chat IA

- **Modelo:** DeepSeek (`deepseek-chat`)
- **Tools:** 18 (listar_reservas, crear_evento, actualizar_docente, listar_obras, etc.)
- **Memoria:** Soporta `history` array en el request body (últimos 20 mensajes)
- **Imágenes:** El chat acepta 📎, Ctrl+V y drag-drop. Sube a Supabase y pasa URL a la IA
- **System prompt:** Define rol, herramientas disponibles, formato de respuesta

## Limitaciones conocidas

1. **Vercel Hobby: 12 funciones máximo.** Los endpoints están consolidados (ej: `docentes.js` maneja docentes + obras + upload).
2. **Supabase plan gratuito:** se pausa tras 7 días de inactividad. Hay que resumirlo manualmente.
3. **Roles admin/editor/consulta:** implementados parcialmente (ver `docs/DIAGNOSTICO-ROLES.md`). En la práctica solo se usa admin.
4. **Merge bug en docentes.js:** ya arreglado (merge selectivo, no borra campos ausentes).
5. **⚠️ `vercel --prod` desde feature branch pisa producción.** Ocurrió el 2/8/2026: un deploy desde `feature/foto-freddy` tomó el alias `deploy-phi-wheat.vercel.app` y rompió el upload de imágenes porque las env vars de Supabase no estaban en ese preview. **Solución:** siempre hacer `vercel --prod` desde `main`.
6. **Archivos pesados en el repo saturan ZCode.** PDFs >10MB, MP3 y OGG en `docs/` causan errores de contexto. El `.gitignore` ya excluye `docs/*.mp3`, `docs/*.ogg`, `docs/*.pdf` y `assets/docs/`. Si agregás archivos pesados, asegurate de que estén en `.gitignore`.

## Contacto

- **GitHub:** https://github.com/mauric75/mandragora-web
- **Vercel:** https://vercel.com/mauricio-s-projects1/deploy
- **Supabase:** proyecto `mandragora` (ID: `qreponqhjjqfzsqjweza`)
