import { Writable } from 'node:stream';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { loggerOptions, scrubUrl } from '../src/lib/logger.ts';

const SECRETS = {
  cookie: 'session-cookie-secret',
  setCookie: 'set-cookie-session-secret',
  bearer: 'bearer-secret-token',
  code: 'oidc-authorization-code-secret',
  state: 'oidc-state-secret',
};

/** One sign-in callback through a Fastify app built with the server's logger options. */
async function logCallback(): Promise<string> {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      lines.push(String(chunk));
      cb();
    },
  });
  const app = Fastify({ logger: { ...loggerOptions('info'), stream } });
  app.get('/auth/oidc/callback', async (_req, reply) => {
    reply.header('set-cookie', `sid=${SECRETS.setCookie}; HttpOnly`);
    return reply.redirect('/', 302);
  });
  await app.ready();
  try {
    const res = await app.inject({
      url: `/auth/oidc/callback?code=${SECRETS.code}&state=${SECRETS.state}`,
      headers: { cookie: `sid=${SECRETS.cookie}`, authorization: `Bearer ${SECRETS.bearer}` },
    });
    // The sanity of the test: the secrets really were on the wire.
    expect(res.statusCode).toBe(302);
    expect(String(res.headers['set-cookie'])).toContain(SECRETS.setCookie);
  } finally {
    await app.close();
  }
  return lines.join('');
}

describe('request log', () => {
  it('keeps the auth code, state and cookies out of the log', async () => {
    const out = await logCallback();
    expect(out).toContain('request completed');
    for (const [name, secret] of Object.entries(SECRETS)) {
      expect.soft(out, `${name} leaked into the log`).not.toContain(secret);
    }
    expect(out).toContain('/auth/oidc/callback?[redacted]');
  });

  it.each([
    ['/api/bundles/1', '/api/bundles/1'],
    ['/auth/oidc/callback?code=a&state=b', '/auth/oidc/callback?[redacted]'],
    ['/x#frag', '/x#[redacted]'],
  ])('scrubUrl(%s) is %s', (input, expected) => {
    expect(scrubUrl(input)).toBe(expected);
  });
});
