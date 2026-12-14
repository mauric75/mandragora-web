import { checkAdminPassword, createSessionCookie, isAdminConfigured, hasValidAdminSession, clearSessionCookie } from './lib/admin-auth.js';
import { logAdminAction } from './lib/audit.js';
import { checkRateLimit } from './lib/rate-limit.js';
import { getClientIp } from './lib/client-ip.js';

// Ruta unificada: /api/admin-auth
// POST con ?action=login → login
// POST con ?action=logout → logout
// GET → verificar sesión

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // GET = check session
  if (req.method === 'GET') {
    if (!isAdminConfigured()) return res.status(503).json({ error: 'No configurado' });
    if (hasValidAdminSession(req)) return res.status(204).end();
    return res.status(401).json({ error: 'Sin sesión' });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const url = new URL(req.url, `http://${req.headers.host}`);
  const action = url.searchParams.get('action') || 'login';

  // LOGOUT
  if (action === 'logout') {
    res.setHeader('Set-Cookie', clearSessionCookie(req));
    return res.status(204).end();
  }

  // LOGIN
  if (!isAdminConfigured()) return res.status(503).json({ error: 'No configurado' });

  const ip = getClientIp(req);
  if (!checkRateLimit(`login:${ip}`)) {
    return res.status(429).json({ error: 'Demasiados intentos. Esperá un minuto.' });
  }
  // Freno global: aunque se cambie la IP declarada, no se puede probar sin límite.
  // Un login correcto sigue funcionando aunque el contador global esté agotado.
  const globalAllowed = checkRateLimit('login:global', 50, 10 * 60_000);

  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Solicitud inválida' }); }
  }

  const role = checkAdminPassword(body.password);
  if (!role) {
    if (!globalAllowed) return res.status(429).json({ error: 'Demasiados intentos. Esperá unos minutos.' });
    return res.status(401).json({ error: 'Credenciales incorrectas' });
  }

  res.setHeader('Set-Cookie', createSessionCookie(req, role));
  logAdminAction(role, 'login', 'admin', null, req);
  return res.status(204).end();
}
