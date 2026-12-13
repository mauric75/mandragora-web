# Plan de Migración: Mandrágora Web de Vercel a cPanel

**Fecha:** 2026-12-13
**Proyecto:** Mandrágora Web (sitio estático + serverless)
**Origen:** Vercel (auto-deploy desde GitHub)
**Destino:** Servidor propio con cPanel (hosting compartido o VPS)
**Repositorio:** `C:\Users\HP\Documents\Mandragora\deploy`

---

## Resumen Ejecutivo

| Componente | Estado | Acción |
|------------|--------|--------|
| Frontend estático (20+ HTML, CSS, JS, assets) | ✅ Listo | Copiar a `public_html` |
| Funciones serverless (6 endpoints) | ⚠️ Requiere reescritura | Convertir a PHP |
| Datos JSON (agenda, docentes, obras, noticias) | ✅ En GitHub | Mantener en GitHub (lectura) + archivos locales (escritura) |
| Reservas y comentarios (Supabase) | ✅ Externo | **No tocar** - seguir usando Supabase |
| Pagos (MercadoPago) | ⚠️ Serverless | Reescribir endpoints en PHP |
| Auth admin (JWT cookie) | ⚠️ Serverless | Reescribir en PHP |
| Deploy automático | Vercel | FTP/rsync + Git hooks opcional |

---

## FASE 0 — Preparación y Auditoría (Pre-requisito)

### 0.1 Verificar acceso al servidor cPanel
- [ ] Acceso a cPanel (usuario/contraseña)
- [ ] Acceso SSH (opcional pero recomendado)
- [ ] Versión de PHP disponible (mínimo 8.1)
- [ ] Extensiones PHP: `curl`, `json`, `mbstring`, `openssl`, `pdo`, `pdo_mysql`
- [ ] Límite `post_max_size` y `upload_max_filesize` (≥ 5 MB para uploads de imágenes)

### 0.2 Inventario de variables de entorno
Crear archivo `.env.production` con todas las variables necesarias:

```env
# Admin
ADMIN_PASSWORD=xxxxxxxxxxxx
ADMIN_SESSION_SECRET=xxxxxxxxxxxx
ADMIN_PASSWORD_EDITOR=xxxxxxxxxxxx (opcional)
ADMIN_PASSWORD_CONSULTA=xxxxxxxxxxxx (opcional)

# GitHub (para escritura de JSON)
GITHUB_TOKEN=ghp_xxxxxxxxxxxx
GITHUB_BRANCH=main
GITHUB_OWNER=mauric75
GITHUB_REPO=mandragora-web

# Supabase (NO CAMBIAN - son externos)
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# MercadoPago
MERCADOPAGO_ACCESS_TOKEN=APP_USR-xxxxxxxxxxxx
MERCADOPAGO_WEBHOOK_SECRET=xxxxxxxxxxxx (opcional, para notificaciones)

# Noticias (compatibilidad)
NOTICIAS_ADMIN_SECRET=xxxxxxxxxxxx (opcional)
```

### 0.3 Backup completo
- [ ] Clonar repo completo: `git clone --mirror https://github.com/mauric75/mandragora-web.git backup-mirror`
- [ ] Exportar datos Supabase (reservas, comentarios) a SQL/CSV
- [ ] Backup de variables de entorno actuales de Vercel

---

## FASE 1 — Frontend Estático (Semana 1)

### 1.1 Preparar archivos para producción
```bash
# En C:\Users\HP\Documents\Mandragora\deploy
# Verificar que no hay archivos de desarrollo
# Eliminar: .vercel/, .zcode/, debug.log, nul, *.backup*, *.bak
# Mantener solo: *.html, assets/, api/ (para referencia), netlify/ (referencia), docs/, data/
```

### 1.2 Subir a cPanel
**Opción A: File Manager (cPanel)**
1. Entrar a File Manager → `public_html`
2. Subir todo el contenido de `deploy/` (excepto `api/`, `netlify/`, `.vercel/`, `.zcode/`, `docs/`, `data/`)
3. Verificar que `index.html` queda en la raíz

**Opción B: FTP/rsync (recomendado para iteraciones)**
```bash
# Desde local
rsync -avz --delete \
  --exclude='.vercel/' --exclude='.zcode/' --exclude='api/' --exclude='netlify/' \
  --exclude='docs/' --exclude='data/' --exclude='.git/' --exclude='*.backup*' --exclude='*.bak' \
  --exclude='debug.log' --exclude='nul' \
  C:/Users/HP/Documents/Mandragora/deploy/ \
  usuario@servidor:public_html/
```

### 1.3 Configurar HTTPS y headers
En cPanel → **SSL/TLS** → activar Let's Encrypt (AutoSSL).
Crear `.htaccess` en `public_html/`:

```apache
# HTTPS forzado
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# Headers de seguridad
Header always set X-Content-Type-Options "nosniff"
Header always set X-Frame-Options "SAMEORIGIN"
Header always set Referrer-Policy "strict-origin-when-cross-origin"

# Cache para assets estáticos
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType image/webp "access plus 1 year"
  ExpiresByType image/png "access plus 1 year"
  ExpiresByType image/jpg "access plus 1 year"
  ExpiresByType image/jpeg "access plus 1 year"
  ExpiresByType image/svg+xml "access plus 1 year"
  ExpiresByType text/css "access plus 1 month"
  ExpiresByType application/javascript "access plus 1 month"
  ExpiresByType application/json "access plus 1 day"
</IfModule>

# Compresión
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css application/javascript application/json image/svg+xml
</IfModule>

# SPA fallback (si usas routing cliente)
# RewriteCond %{REQUEST_FILENAME} !-f
# RewriteCond %{REQUEST_FILENAME} !-d
# RewriteRule ^ index.html [L]
```

### 1.4 Verificar funcionamiento
- [ ] `https://mandragora.uy/` carga correctamente
- [ ] Todas las páginas HTML navegan bien
- [ ] Assets (CSS, JS, imágenes, fuentes) cargan sin errores 404
- [ ] Service Worker (`sw.js`) se registra en consola
- [ ] Toggle dark/light persiste en localStorage

---

## FASE 2 — Backend PHP: Estructura Base (Semana 1-2)

### 2.1 Estructura de carpetas en servidor
```
/home/usuario/
├── public_html/           # Document root (archivos estáticos)
│   ├── index.html
│   ├── assets/
│   ├── api/               # Endpoints PHP (protegidos)
│   │   ├── agenda.php
│   │   ├── docentes.php
│   │   ├── mercadopago.php
│   │   ├── reservas.php
│   │   ├── noticias.php
│   │   ├── push.php
│   │   └── auth.php       # Login/logout/admin-check
│   └── .htaccess
├── private/               # Fuera de document root
│   ├── config.php         # Variables de entorno
│   ├── vendor/            # Composer dependencies
│   ├── src/
│   │   ├── Auth.php
│   │   ├── GitHubStorage.php
│   │   ├── SupabaseClient.php
│   │   ├── MercadoPagoClient.php
│   │   └── AuditLog.php
│   └── data/              # Cache local de JSON (opcional)
│       ├── agenda.json
│       ├── docentes.json
│       ├── obras.json
│       └── noticias.json
```

### 2.2 Configuración base (`private/config.php`)
```php
<?php
// private/config.php - NO versionar, crear en servidor
return [
    'admin' => [
        'password' => getenv('ADMIN_PASSWORD') ?: 'xxxx',
        'session_secret' => getenv('ADMIN_SESSION_SECRET') ?: 'xxxx',
        'password_editor' => getenv('ADMIN_PASSWORD_EDITOR') ?: null,
        'password_consulta' => getenv('ADMIN_PASSWORD_CONSULTA') ?: null,
        'session_max_age' => 1800, // 30 min
        'cookie_name' => 'mandragora_admin_session',
    ],
    'github' => [
        'token' => getenv('GITHUB_TOKEN') ?: 'xxxx',
        'owner' => getenv('GITHUB_OWNER') ?: 'mauric75',
        'repo' => getenv('GITHUB_REPO') ?: 'mandragora-web',
        'branch' => getenv('GITHUB_BRANCH') ?: 'main',
    ],
    'supabase' => [
        'url' => getenv('SUPABASE_URL') ?: 'xxxx',
        'service_key' => getenv('SUPABASE_SERVICE_ROLE_KEY') ?: 'xxxx',
    ],
    'mercadopago' => [
        'access_token' => getenv('MERCADOPAGO_ACCESS_TOKEN') ?: 'xxxx',
        'webhook_secret' => getenv('MERCADOPAGO_WEBHOOK_SECRET') ?: null,
    ],
    'noticias' => [
        'admin_secret' => getenv('NOTICIAS_ADMIN_SECRET') ?: null,
    ],
    'paths' => [
        'data_dir' => __DIR__ . '/data',
        'cache_ttl' => 300, // 5 min cache para reads
    ],
];
```

### 2.3 Autoloader y dependencias
```bash
# En /home/usuario/private/
composer init --name="mandragora/backend" --require="guzzlehttp/guzzle:^7.8" --require="firebase/php-jwt:^6.10" --no-interaction
composer install
```

---

## FASE 3 — Módulo Auth (Semana 2)

### 3.1 `private/src/Auth.php`
```php
<?php
// private/src/Auth.php
namespace Mandragora;

class Auth {
    private $config;
    private $cookieName;
    private $sessionMaxAge;
    private $secret;

    public function __construct(array $config) {
        $this->config = $config['admin'];
        $this->cookieName = $this->config['cookie_name'];
        $this->sessionMaxAge = $this->config['session_max_age'];
        $this->secret = $this->config['session_secret'];
    }

    public function checkPassword(string $password): ?string {
        $passwords = [
            ['pwd' => $this->config['password'], 'role' => 'admin'],
            ['pwd' => $this->config['password_editor'], 'role' => 'editor'],
            ['pwd' => $this->config['password_consulta'], 'role' => 'consulta'],
        ];
        foreach ($passwords as $entry) {
            if ($entry['pwd'] && hash_equals(hash('sha256', $password), hash('sha256', $entry['pwd']))) {
                return $entry['role'];
            }
        }
        return null;
    }

    public function createSessionCookie(string $role): string {
        $issuedAt = time();
        $payload = base64_encode(json_encode([
            'iat' => $issuedAt,
            'nonce' => bin2hex(random_bytes(16)),
            'role' => $role,
        ]));
        $signature = $this->sign($payload);
        $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? '; Secure' : '';
        return "{$this->cookieName}={$payload}.{$signature}; Path=/; HttpOnly; SameSite=Strict; Max-Age={$this->sessionMaxAge}{$secure}";
    }

    public function validateSession(): ?string {
        $cookie = $_COOKIE[$this->cookieName] ?? '';
        if (!$cookie) return null;

        $parts = explode('.', $cookie);
        if (count($parts) !== 2) return null;

        list($payload, $signature) = $parts;
        if (!hash_equals($this->sign($payload), $signature)) return null;

        $data = json_decode(base64_decode($payload), true);
        if (!$data || !isset($data['iat'], $data['role'])) return null;

        $age = time() - $data['iat'];
        if ($age < -60 || $age > $this->sessionMaxAge) return null;

        return $data['role'];
    }

    public function clearSessionCookie(): string {
        $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? '; Secure' : '';
        return "{$this->cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0{$secure}";
    }

    private function sign(string $payload): string {
        return rtrim(strtr(base64_encode(hash_hmac('sha256', $payload, $this->secret, true)), '+/', '-_'), '=');
    }

    public function requireRole(string ...$allowedRoles): string {
        $role = $this->validateSession();
        if (!$role || !in_array($role, $allowedRoles)) {
            http_response_code(401);
            header('Content-Type: application/json');
            echo json_encode(['error' => 'No autorizado']);
            exit;
        }
        return $role;
    }

    public function requireAdmin(): string {
        return $this->requireRole('admin');
    }
}
```

### 3.2 Endpoints de auth (`public_html/api/auth.php`)
```php
<?php
// public_html/api/auth.php
require_once __DIR__ . '/../../private/vendor/autoload.php';
require_once __DIR__ . '/../../private/src/Auth.php';

use Mandragora\Auth;

$config = require __DIR__ . '/../../private/config.php';
$auth = new Auth($config);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true) ?? [];
$action = $input['action'] ?? '';

try {
    switch ($action) {
        case 'login':
            $password = $input['password'] ?? '';
            $role = $auth->checkPassword($password);
            if (!$role) {
                http_response_code(401);
                echo json_encode(['error' => 'Credenciales inválidas']);
                break;
            }
            $cookie = $auth->createSessionCookie($role);
            header("Set-Cookie: $cookie");
            echo json_encode(['ok' => true, 'role' => $role]);
            break;

        case 'logout':
            $cookie = $auth->clearSessionCookie();
            header("Set-Cookie: $cookie");
            echo json_encode(['ok' => true]);
            break;

        case 'check':
            $role = $auth->validateSession();
            echo json_encode(['ok' => true, 'authenticated' => !!$role, 'role' => $role]);
            break;

        default:
            http_response_code(400);
            echo json_encode(['error' => 'Acción inválida']);
    }
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
```

---

## FASE 4 — GitHub Storage (Semana 2-3)

### 4.1 `private/src/GitHubStorage.php`
```php
<?php
// private/src/GitHubStorage.php
namespace Mandragora;

class GitHubStorage {
    private $token;
    private $owner;
    private $repo;
    private $branch;
    private $apiBase = 'https://api.github.com/repos';
    private $cacheDir;
    private $cacheTtl;

    public function __construct(array $config) {
        $this->token = $config['github']['token'];
        $this->owner = $config['github']['owner'];
        $this->repo = $config['github']['repo'];
        $this->branch = $config['github']['branch'];
        $this->cacheDir = $config['paths']['data_dir'];
        $this->cacheTtl = $config['paths']['cache_ttl'];
    }

    private function request(string $path, array $options = []): array {
        $url = "{$this->apiBase}/{$this->owner}/{$this->repo}/{$path}";
        $headers = [
            'Authorization: token ' . $this->token,
            'Accept: application/vnd.github+json',
            'Content-Type: application/json',
        ];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CUSTOMREQUEST => $options['method'] ?? 'GET',
            CURLOPT_POSTFIELDS => $options['body'] ?? null,
            CURLOPT_TIMEOUT => 30,
        ]);
        $response = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $data = json_decode($response, true);
        if ($code >= 400) {
            throw new \Exception($data['message'] ?? "GitHub API error ($code)");
        }
        return $data;
    }

    public function read(string $filePath): array {
        $cacheFile = $this->cacheDir . '/' . basename($filePath);
        // Cache válido
        if (file_exists($cacheFile) && (time() - filemtime($cacheFile) < $this->cacheTtl)) {
            return json_decode(file_get_contents($cacheFile), true) ?? [];
        }
        try {
            $data = $this->request("contents/{$filePath}?ref={$this->branch}");
            $content = base64_decode($data['content']);
            $items = json_decode($content, true) ?? [];
            // Guardar cache
            @file_put_contents($cacheFile, json_encode($items));
            return ['items' => $items, 'sha' => $data['sha']];
        } catch (\Exception $e) {
            if (strpos($e->getMessage(), 'Not Found') !== false) {
                return ['items' => [], 'sha' => null];
            }
            // Fallback a cache aunque esté expirado
            if (file_exists($cacheFile)) {
                return ['items' => json_decode(file_get_contents($cacheFile), true) ?? [], 'sha' => null];
            }
            throw $e;
        }
    }

    public function write(string $filePath, array $items, ?string $sha, string $message): array {
        $encoded = base64_encode(json_encode($items, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
        $body = json_encode([
            'message' => $message,
            'content' => $encoded,
            'branch' => $this->branch,
            'sha' => $sha,
        ]);
        $data = $this->request("contents/{$filePath}", [
            'method' => 'PUT',
            'body' => $body,
        ]);
        // Invalidar cache
        $cacheFile = $this->cacheDir . '/' . basename($filePath);
        @file_put_contents($cacheFile, json_encode($items));
        return $data;
    }
}
```

---

## FASE 5 — Endpoints API (Semana 3-4)

### 5.1 Patrón común para todos los endpoints
```php
<?php
// public_html/api/agenda.php (ejemplo base)
require_once __DIR__ . '/../../private/vendor/autoload.php';
require_once __DIR__ . '/../../private/src/Auth.php';
require_once __DIR__ . '/../../private/src/GitHubStorage.php';

use Mandragora\Auth;
use Mandragora\GitHubStorage;

$config = require __DIR__ . '/../../private/config.php';
$auth = new Auth($config);
$storage = new GitHubStorage($config);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['error' => 'Método no permitido']); exit; }

$input = json_decode(file_get_contents('php://input'), true) ?? [];
$action = $input['action'] ?? '';

try {
    // LIST es público
    if ($action === 'list') {
        $result = $storage->read('data/agenda.json');
        echo json_encode(['ok' => true, 'eventos' => $result['items'], 'branch' => $config['github']['branch']]);
        exit;
    }

    // Acciones que requieren auth
    $role = $auth->validateSession();
    if (!$role) { http_response_code(401); echo json_encode(['error' => 'No autorizado']); exit; }

    if ($action === 'save') { /* ... */ }
    elseif ($action === 'delete') { /* ... */ }
    else { http_response_code(400); echo json_encode(['error' => 'Acción inválida']); }

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
```

### 5.2 Checklist de endpoints a implementar

| Endpoint | Archivo | Recurso | Auth | Complejidad |
|----------|---------|---------|------|-------------|
| Agenda CRUD | `api/agenda.php` | `data/agenda.json` | save/delete: admin/editor | Media |
| Docentes CRUD | `api/docentes.php` | `data/docentes.json` | save/delete: admin/editor | Media |
| Obras CRUD | `api/docentes.php?resource=obra` | `data/obras.json` | save/delete: admin/editor | Media |
| Comentarios | `api/docentes.php?resource=comentario` | Supabase | save: público (rate limit), delete: admin | Alta |
| Upload imágenes | `api/docentes.php` (multipart) | Supabase Storage | admin/editor | Alta |
| MercadoPago preferencia | `api/mercadopago.php` | MP API | público | Media |
| MercadoPago suscripción | `api/mercadopago.php` | MP API | público | Media |
| Reservas | `api/reservas.php` | Supabase | crear: público, listar: admin | Media |
| Noticias | `api/noticias.php` | `data/noticias.json` | save/delete: admin/editor | Media |
| Push notifications | `api/push.php` | Web Push API | admin | Baja |

### 5.3 Detalles específicos por endpoint

#### `api/docentes.php` (comentarios + upload)
- Usar `Firebase\JWT\JWT` para validar Supabase JWT si se migra auth de comentarios a Supabase
- Para upload multipart: parsear `$_FILES` o `php://input` con boundary
- Rate limit en comentarios: almacenar en archivos `private/data/ratelimit/` o Redis si está disponible

#### `api/mercadopago.php`
```php
// Requiere guzzlehttp/guzzle
$client = new \GuzzleHttp\Client(['base_uri' => 'https://api.mercadopago.com/', 'headers' => ['Authorization' => 'Bearer ' . $config['mercadopago']['access_token']]]);
$response = $client->post('checkout/preferences', ['json' => $payload]);
```

#### `api/reservas.php`
- GET: listar (admin) - requiere auth
- POST: crear (público) - validación estricta + rate limit por IP
- Validar: servicio en lista permitida, fecha YYYY-MM-DD futura, whatsapp numérico, email válido

#### `api/push.php`
- Guardar suscripciones en `data/push-subscriptions.json` (GitHub) o Supabase
- Enviar con `web-push` library (requiere VAPID keys)

---

## FASE 6 — Supabase (Sin cambios, solo verificación)

### 6.1 Tablas que usan Supabase
```sql
-- Verificar que existen y tienen RLS correcto
reservas (id, servicio, detalle, fecha, nombre, whatsapp, email, mensaje, estado, creado, actualizado)
comentarios (id, obra_id, nombre, texto, estrellas, fuente, destacado, creado)
```

### 6.2 Acceso desde PHP
```php
// private/src/SupabaseClient.php
use Supabase\Client; // o usar REST API directo con Guzzle
```

---

## FASE 7 — DNS y Cutover (Semana 4-5)

### 7.1 Preparar DNS
| Registro | Valor actual (Vercel) | Valor nuevo (cPanel) |
|----------|----------------------|---------------------|
| A @ | 76.76.21.21 (Vercel) | IP del servidor cPanel |
| CNAME www | cname.vercel-dns.com | mandragora.uy (o @) |
| TXT _vercel | vercel-verification | (eliminar) |

**Estrategia:** Bajar TTL a 300 (5 min) 24h antes del cambio.

### 7.2 Checklist de cutover
- [ ] Sitio funcionando en `https://IP-servidor/` (acceso directo por IP + hosts file)
- [ ] Todos los endpoints API responden correctamente
- [ ] Admin panel login/logout funciona
- [ ] Pagos MercadoPago: probar flujo completo (sandbox → producción)
- [ ] Reservas: crear, listar, confirmar
- [ ] Comentarios: crear, listar, toggle destacado, borrar
- [ ] Imágenes: upload funciona, URLs públicas accesibles
- [ ] Service Worker se registra
- [ ] Analytics (si hay) sigue funcionando
- [ ] Cambiar DNS A record
- [ ] Verificar propagación: `dig mandragora.uy A`
- [ ] SSL activo en cPanel (AutoSSL)
- [ ] Monitorear logs 24h post-cutover

---

## FASE 8 — Post-Migración y Limpieza (Semana 5+)

### 8.1 Automatizaciones
```bash
# Cron en cPanel para limpiar cache GitHub cada hora
0 * * * * /usr/local/bin/php /home/usuario/private/scripts/clear-github-cache.php

# Opcional: deploy automático vía Git hook
# En repo GitHub → Settings → Webhooks → push a /home/usuario/scripts/deploy.php
```

### 8.2 Monitoreo
- [ ] Logs PHP: `/home/usuario/logs/php-error.log`
- [ ] Logs acceso: `/home/usuario/logs/access.log`
- [ ] Uptime monitor (UptimeRobot, Pingdom)
- [ ] Alertas en errores 500

### 8.3 Desactivar Vercel
- [ ] En Vercel: Project → Settings → General → Delete Project (o solo quitar dominio)
- [ ] Eliminar variables de entorno de Vercel
- [ ] Confirmar que no hay tráfico residual en Vercel Analytics

---

## Estimación de Esfuerzo

| Fase | Días estimados | Riesgo |
|------|----------------|--------|
| 0 - Preparación | 1 | Bajo |
| 1 - Frontend estático | 1 | Bajo |
| 2 - Estructura PHP base | 2 | Medio |
| 3 - Auth | 1 | Medio |
| 4 - GitHub Storage | 1 | Medio |
| 5 - Endpoints API (6) | 5-7 | Alto |
| 6 - Supabase verificación | 0.5 | Bajo |
| 7 - DNS Cutover | 1 | Medio |
| 8 - Post-migración | 1 | Bajo |
| **Total** | **13-15 días** | |

---

## Riesgos y Mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|------------|
| GitHub API rate limit (5000/h) | Media | Alto | Cache local de 5 min + ETag/If-None-Match |
| Supabase connection desde IP nueva | Baja | Medio | Agregar IP servidor a allowed IPs en Supabase |
| MercadoPago webhook IP change | Baja | Alto | Configurar webhook en MP apuntando a nueva URL |
| Service Worker cache viejo | Media | Medio | Cambiar `sw.js` version o `cacheName` |
| DNS propagation delays | Media | Bajo | Bajar TTL 24h antes, probar con hosts file |
| PHP version incompatible | Baja | Alto | Verificar PHP 8.1+ en cPanel antes de empezar |
| Permisos archivos en shared hosting | Media | Medio | Probar escritura en `private/data/` temprano |

---

## Archivos de Referencia para la IA Implementadora

```
C:\Users\HP\Documents\Mandragora\deploy\
├── api/
│   ├── agenda.js          → referencia para api/agenda.php
│   ├── docentes.js        → referencia para api/docentes.php
│   ├── mercadopago.js     → referencia para api/mercadopago.php
│   ├── reservas.js        → referencia para api/reservas.php
│   ├── noticias-save.js   → referencia para api/noticias.php
│   ├── push.js            → referencia para api/push.php
│   └── lib/
│       ├── admin-auth.js  → referencia para private/src/Auth.php
│       ├── audit.js       → referencia para logging
│       ├── rate-limit.js  → referencia para rate limiting
│       └── supabase.js    → referencia para Supabase client
├── data/
│   ├── agenda.json        → estructura de datos
│   ├── docentes.json      → estructura de datos
│   ├── obras.json         → estructura de datos
│   └── noticias.json      → estructura de datos
├── admin.html             → panel admin (probar login)
├── reservar.html          → testear reservas
├── pagar.html             → testear pagos
└── docs/PLAN-MIGRACION-CPANEL.md  ← ESTE ARCHIVO
```

---

## Comandos Útiles para la IA Implementadora

```bash
# Testear endpoint localmente
curl -X POST https://mandragora.uy/api/agenda.php \
  -H "Content-Type: application/json" \
  -d '{"action":"list"}'

# Testear login
curl -X POST https://mandragora.uy/api/auth.php \
  -H "Content-Type: application/json" \
  -d '{"action":"login","password":"tu-password"}' \
  -c cookies.txt

# Usar cookie en requests autenticados
curl -X POST https://mandragora.uy/api/agenda.php \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"action":"save","evento":{"titulo":"Test","fecha":"2026-12-20"}}'

# Ver logs PHP en tiempo real
tail -f /home/usuario/logs/php-error.log

# Limpiar cache GitHub
rm -f /home/usuario/private/data/*.json
```

---

**Fin del plan.** Cada fase es independiente y comprobable. La IA implementadora debe marcar cada checklist como completado antes de pasar a la siguiente fase.