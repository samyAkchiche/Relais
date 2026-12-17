let sharedState = { index: 0, revision: 0 };

async function readSession(sessionId, request) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!sessionId) return null;
  try {
    if (url && token) {
      const response = await fetch(`${url}/get/paris8-relais-session-${encodeURIComponent(sessionId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        const session = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
        if (session && session.id === sessionId) return session;
      }
    }

    if (request) {
      const protocol = request.headers['x-forwarded-proto'] || 'https';
      const host = request.headers.host;
      if (host) {
        const response = await fetch(`${protocol}://${host}/api/session?session=${encodeURIComponent(sessionId)}`, {
          cache: 'no-store'
        });
        if (response.ok) return await response.json();
      }
    }
    return null;
  } catch {
    return null;
  }
}

function isValidState(value) {
  return value &&
    Number.isInteger(value.index) &&
    value.index >= 0 &&
    value.index <= 4 &&
    Number.isInteger(value.revision) &&
    value.revision >= 0;
}

async function readFromRedis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const response = await fetch(`${url}/get/paris8-relais-state`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) return null;
    const data = await response.json();
    const state = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
    return isValidState(state) ? state : null;
  } catch {
    return null;
  }
}

async function writeToRedis(state) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const response = await fetch(`${url}/set/paris8-relais-state/${encodeURIComponent(JSON.stringify(state))}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    if (!response.ok) return false;
    return true;
  } catch {
    return false;
  }
}

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method === 'GET') {
    const requestUrl = new URL(request.url, `https://${request.headers.host || 'localhost'}`);
    const sessionId = requestUrl.searchParams.get('session');
    if (sessionId) {
      const session = await readSession(sessionId, request);
      if (!session || session.id !== sessionId || session.expiresAt <= Date.now()) {
        return response.status(410).json({ error: 'Session expired' });
      }
    }
    let state = await readFromRedis();
    if (state === null) state = sharedState;
    return response.status(200).json(state);
  }

  if (request.method === 'POST') {
    try {
      const body = typeof request.body === 'string'
        ? JSON.parse(request.body)
        : request.body;

      if (!Number.isInteger(body.index) || body.index < 0 || body.index > 4) {
        return response.status(400).json({ error: 'Invalid slide index' });
      }

      if (!Number.isInteger(body.revision) || body.revision < 0) {
        return response.status(400).json({ error: 'Invalid state revision' });
      }

      if (typeof body.sessionId !== 'string') {
        return response.status(401).json({ error: 'Session required' });
      }
      const session = await readSession(body.sessionId, request);
      if (!session || session.id !== body.sessionId || session.expiresAt <= Date.now()) {
        return response.status(410).json({ error: 'Session expired' });
      }

      const storedState = await readFromRedis();
      const previousState = storedState || sharedState;

      if (body.revision < previousState.revision) {
        return response.status(409).json(previousState);
      }

      const nextState = body.revision === previousState.revision
        ? previousState
        : { index: body.index, revision: body.revision };

      sharedState = nextState;
      const redisWritten = await writeToRedis(nextState);
      if (redisWritten === false) {
        return response.status(502).json({ error: 'Unable to persist slide state' });
      }
      return response.status(200).json(nextState);
    } catch {
      return response.status(400).json({ error: 'Invalid JSON' });
    }
  }

  return response.status(405).json({ error: 'Method not allowed' });
};
