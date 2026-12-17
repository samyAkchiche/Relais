const QRCode = require('qrcode');

module.exports = async function handler(request, response) {
  try {
    const requestUrl = new URL(request.url, `https://${request.headers.host || 'localhost'}`);
    const protocol = request.headers['x-forwarded-proto'] || 'https';
    const host = request.headers.host || 'localhost';
    const session = requestUrl.searchParams.get('session');
    const data = requestUrl.searchParams.get('data')
      || `${protocol}://${host}/?mode=phone${session ? `&session=${encodeURIComponent(session)}` : ''}`;
    const png = await QRCode.toBuffer(data, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M'
    });

    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'image/png');
    return response.status(200).send(png);
  } catch {
    return response.status(400).json({ error: 'QR code generation failed' });
  }
};
