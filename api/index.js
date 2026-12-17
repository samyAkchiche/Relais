const QRCode = require('qrcode');

let sharedSlide = 0;

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');

  const requestUrl = new URL(request.url, `https://${request.headers.host || 'localhost'}`);

  if (requestUrl.pathname === '/api/state') {
    if (request.method === 'POST') {
      try {
        const body = typeof request.body === 'string'
          ? JSON.parse(request.body)
          : request.body;

        if (Number.isInteger(body.index) && body.index >= 0 && body.index <= 4) {
          sharedSlide = body.index;
          return response.status(204).end();
        }

        return response.status(400).json({ error: 'Invalid slide index' });
      } catch {
        return response.status(400).json({ error: 'Invalid JSON' });
      }
    }

    if (request.method === 'GET') {
      return response.status(200).json({ index: sharedSlide });
    }

    return response.status(405).json({ error: 'Method not allowed' });
  }

  if (requestUrl.pathname === '/qr') {
    try {
      const protocol = request.headers['x-forwarded-proto'] || 'https';
      const host = request.headers.host || 'localhost';
      const data = requestUrl.searchParams.get('data')
        || `${protocol}://${host}/?mode=phone`;
      const png = await QRCode.toBuffer(data, {
        width: 320,
        margin: 1,
        errorCorrectionLevel: 'M'
      });

      response.setHeader('Content-Type', 'image/png');
      return response.status(200).send(png);
    } catch {
      return response.status(400).json({ error: 'QR code generation failed' });
    }
  }

  return response.status(404).json({ error: 'Not found' });
};
