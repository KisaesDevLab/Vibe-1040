import type { FastifyRequest, FastifyServerOptions } from 'fastify';

/**
 * The request log keeps the path and drops the query string. Fastify's default request
 * serializer writes the full URL, and `/auth/oidc/callback?code=…&state=…` carries the OIDC
 * authorization code. No route here puts a secret in the path; headers (Cookie) and response
 * headers (Set-Cookie, Location) are not in the default serializers at all.
 */
export function scrubUrl(url: string): string {
  return url.replace(/[?#].*$/s, (m) => `${m[0]}[redacted]`);
}

export function loggerOptions(level: string): Exclude<FastifyServerOptions['logger'], boolean | undefined> {
  return {
    level,
    serializers: {
      // Fastify's default request serializer, with the URL scrubbed.
      req: (req: FastifyRequest) => ({
        method: req.method,
        url: scrubUrl(req.url),
        host: req.host,
        remoteAddress: req.ip,
        remotePort: req.socket.remotePort ?? 0,
      }),
    },
  };
}
