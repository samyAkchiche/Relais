const SESSION_TTL_MS = 15 * 60 * 1000;
let sharedSession = null;

function randomId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function readSession(sessionId) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    try {
      const response = await fetch(`${url}/get/paris8-relais-session-${encodeURIComponent(sessionId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) return null;
      const data = await response.json();
      return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
    } catch {
      return null;
    }
  }
  return sharedSession;
}

async function writeSession(session) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    sharedSession = session;
    return true;
  }

  try {
    const expires = Math.ceil(SESSION_TTL_MS / 1000);
    const value = encodeURIComponent(JSON.stringify(session));
    const setResponse = await fetch(`${url}/set/paris8-relais-session-${encodeURIComponent(session.id)}/${value}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!setResponse.ok) return false;
    await fetch(`${url}/expire/paris8-relais-session-${encodeURIComponent(session.id)}/${expires}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return true;
  } catch {
    return false;
  }
}

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method === 'POST') {
    const body = typeof request.body === 'string'
      ? (request.body ? JSON.parse(request.body) : {})
      : (request.body || {});
    const now = Date.now();
    const session = body.sessionId
      ? await readSession(body.sessionId)
      : null;

    if (session && session.id === body.sessionId && session.expiresAt > now) {
      session.expiresAt = now + SESSION_TTL_MS;
      await writeSession(session);
      return response.status(200).json({ id: session.id, expiresAt: session.expiresAt });
    }

    const next = { id: randomId(), expiresAt: now + SESSION_TTL_MS };
    await writeSession(next);
    return response.status(200).json({ id: next.id, expiresAt: next.expiresAt });
  }

  if (request.method === 'GET') {
    const requestUrl = new URL(request.url, `https://${request.headers.host || 'localhost'}`);
    const sessionId = requestUrl.searchParams.get('session');
    if (!sessionId) return response.status(400).json({ valid: false, error: 'Missing session' });
    const session = await readSession(sessionId);
    const valid = Boolean(session && session.id === sessionId && session.expiresAt > Date.now());
    return response.status(valid ? 200 : 410).json(valid
      ? { valid: true, id: session.id, expiresAt: session.expiresAt }
      : { valid: false });
  }

  return response.status(405).json({ error: 'Method not allowed' });
};
