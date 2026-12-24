'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { WebSocketServer } = require('ws');
const { Room } = require('./game');
const { createHub, sync, qrSvg, randomCode } = require('./hub');

const PORT = Number(process.env.PORT) || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

function lanUrls() {
  const urls = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal) urls.push(`http://${i.address}:${PORT}`);
    }
  }
  return urls;
}

// The computer's Bonjour name (e.g. "Tims-MacBook.local"), so phones can type a name instead of an IP.
function localUrl() {
  let name = '';
  try {
    if (process.platform === 'darwin') name = execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8' }).trim() + '.local';
  } catch { /* fall back below */ }
  if (!name && os.hostname().endsWith('.local')) name = os.hostname();
  return name ? `http://${name.toLowerCase()}:${PORT}` : null;
}
const LOCAL_URL = localUrl();

const server = http.createServer((req, res) => {
  const [rawPath, query = ''] = (req.url || '/').split('?');
  let url = decodeURIComponent(rawPath);
  if (url === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ urls: lanUrls(), localUrl: LOCAL_URL }));
  }
  if (url === '/api/qr') {
    const svg = qrSvg(new URLSearchParams(query).get('text') || '');
    if (!svg) { res.writeHead(400); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
    return res.end(svg);
  }
  if (url === '/') url = '/index.html';
  if (url === '/host' || url === '/tv') url = '/host.html';
  const file = path.normalize(path.join(PUB, url));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const rooms = new Map();
const hub = createHub({
  getRoom: code => rooms.get(code),
  newRoom: () => {
    let code;
    do { code = randomCode(); } while (rooms.has(code));
    const r = new Room(code, sync);
    rooms.set(code, r);
    return r;
  },
});

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', ws => {
  ws.isAlive = true;
  const conn = { send: text => { if (ws.readyState === 1) ws.send(text); }, close: () => ws.close() };
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => hub.message(conn, String(raw)));
  ws.on('close', () => hub.close(conn));
});

// Keep connections alive and clean up abandoned rooms.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 25_000);
setInterval(() => {
  for (const [code, r] of rooms) {
    const anyone = r.hostConn || r.players.some(p => p.conn);
    if (!anyone && Date.now() - r.lastActive > 60 * 60 * 1000) { r.destroy(); rooms.delete(code); }
  }
}, 5 * 60 * 1000);

server.listen(PORT, () => {
  console.log(`\n🎨  Forgery Night is running!\n`);
  console.log(`   TV / big screen:  http://localhost:${PORT}/host`);
  if (LOCAL_URL) console.log(`   Phones join at:   ${LOCAL_URL}   (or scan the QR code on the TV)`);
  for (const u of lanUrls()) console.log(`   ${LOCAL_URL ? 'or by IP:        ' : 'Phones join at:  '} ${u}`);
  console.log('');
});
