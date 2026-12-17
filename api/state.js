let sharedSlide = 0;

async function readFromRedis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const response = await fetch(`${url}/get/paris8-relais-slide`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) return null;
  const data = await response.json();
  const index = Number(data.result);
  return Number.isInteger(index) && index >= 0 && index <= 4 ? index : null;
}

async function writeToRedis(index) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return;

  await fetch(`${url}/set/paris8-relais-slide/${index}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
}

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method === 'GET') {
    let index = await readFromRedis();
    if (index === null) index = sharedSlide;
    return response.status(200).json({ index });
  }

  if (request.method === 'POST') {
    try {
      const body = typeof request.body === 'string'
        ? JSON.parse(request.body)
        : request.body;

      if (!Number.isInteger(body.index) || body.index < 0 || body.index > 4) {
        return response.status(400).json({ error: 'Invalid slide index' });
      }

      sharedSlide = body.index;
      await writeToRedis(body.index);
      return response.status(204).end();
    } catch {
      return response.status(400).json({ error: 'Invalid JSON' });
    }
  }

  return response.status(405).json({ error: 'Method not allowed' });
};
