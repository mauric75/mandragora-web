// Devuelve la IP del visitante sin confiar en lo que el cliente pueda inventar.
// El proxy (Apache/Passenger o Vercel) agrega la IP real al final de
// X-Forwarded-For; el primer valor lo puede escribir cualquiera. El freno
// global de login cubre el caso de un proxy que no agregue nada.
export function getClientIp(req) {
  const header = req.headers?.['x-forwarded-for'];
  if (typeof header === 'string' && header.trim()) {
    const parts = header.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.socket?.remoteAddress || 'unknown';
}
