const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');

const root = __dirname;
let sharedSlide = 0;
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

  if (requestUrl.pathname === '/api/state') {
    if (request.method === 'POST') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        try {
          const data = JSON.parse(body);
          if (Number.isInteger(data.index) && data.index >= 0 && data.index <= 4) {
            sharedSlide = data.index;
            response.writeHead(204);
            response.end();
          } else {
            response.writeHead(400);
            response.end('Invalid slide index');
          }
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
      response.end(JSON.stringify({ index: sharedSlide }));
      return;
    }
  }

  if (requestUrl.pathname === '/qr') {
    try {
      const qrData = requestUrl.searchParams.has('data')
        ? requestUrl.searchParams.get('data')
        : `http://${getLanAddress()}:4173/?mode=phone`;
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
