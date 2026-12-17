const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');
const crypto = require('crypto');

const root = __dirname;
let sharedSlide = 0;
let sharedRevision = 0;
let sharedSession = null;
const SESSION_TTL_MS = 15 * 60 * 1000;
const contentTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json'
};

function getLanAddress() {
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family === 'IPv4' && !address.internal) return address.address;
    }
  }
  return 'localhost';
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);

  if (requestUrl.pathname === '/api/session') {
    if (request.method === 'POST') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        try {
          const data = body ? JSON.parse(body) : {};
          const now = Date.now();
          if (data.sessionId && sharedSession && sharedSession.id === data.sessionId && sharedSession.expiresAt > now) {
            sharedSession.expiresAt = now + SESSION_TTL_MS;
            response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(JSON.stringify(sharedSession));
            return;
          }
          sharedSession = {
            id: crypto.randomBytes(12).toString('hex'),
            expiresAt: now + SESSION_TTL_MS
          };
          response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          response.end(JSON.stringify(sharedSession));
        } catch {
          response.writeHead(400);
          response.end('Invalid JSON');
        }
      });
      return;
    }

    if (request.method === 'GET') {
      const sessionId = requestUrl.searchParams.get('session');
      const valid = Boolean(sessionId && sharedSession && sharedSession.id === sessionId && sharedSession.expiresAt > Date.now());
      response.writeHead(valid ? 200 : 410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(valid ? { valid: true, ...sharedSession } : { valid: false }));
      return;
    }
  }

  if (requestUrl.pathname === '/api/state') {
    if (request.method === 'POST') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        try {
          const data = JSON.parse(body);
          const validSession = typeof data.sessionId === 'string'
            && sharedSession
            && sharedSession.id === data.sessionId
            && sharedSession.expiresAt > Date.now();
          if (!validSession) {
            response.writeHead(410, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(JSON.stringify({ error: 'Session expired' }));
            return;
          }
          if (!Number.isInteger(data.index) || data.index < 0 || data.index > 4
            || !Number.isInteger(data.revision) || data.revision < 0) {
            response.writeHead(400);
            response.end('Invalid slide index');
            return;
          }
          if (data.revision < sharedRevision) {
            response.writeHead(409, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(JSON.stringify({ index: sharedSlide, revision: sharedRevision }));
            return;
          }
          sharedRevision = data.revision;
          sharedSlide = data.index;
          response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          response.end(JSON.stringify({ index: sharedSlide, revision: sharedRevision }));
        } catch {
          response.writeHead(400);
          response.end('Invalid JSON');
        }
      });
      return;
    }

    if (request.method === 'GET') {
      response.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      });
      response.end(JSON.stringify({ index: sharedSlide, revision: sharedRevision }));
      return;
    }
  }

  if (requestUrl.pathname === '/qr') {
    try {
      const sessionId = requestUrl.searchParams.get('session');
      const qrData = requestUrl.searchParams.has('data')
        ? requestUrl.searchParams.get('data')
        : `http://${getLanAddress()}:4173/?mode=phone${sessionId ? `&session=${encodeURIComponent(sessionId)}` : ''}`;
      const png = await QRCode.toBuffer(qrData, {
        width: 320,
        margin: 1,
        errorCorrectionLevel: 'M'
      });
      response.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store'
      });
      response.end(png);
    } catch {
      response.writeHead(400);
      response.end('QR code generation failed');
    }
    return;
  }

  const requestedPath = requestUrl.pathname === '/' ? '/index.html' : requestUrl.pathname;
  const filePath = path.resolve(root, `.${requestedPath}`);

  if (!filePath.startsWith(root)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream'
    });
    response.end(data);
  });
});

server.listen(4173, '0.0.0.0', () => {
  console.log('Relais disponible sur http://localhost:4173');
  console.log('Acces reseau local : remplacez localhost par l adresse IP de cet ordinateur');
});
