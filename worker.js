// Forgery Night on Cloudflare: the web page files from ./public are bundled into this worker, and
// each room runs in its own Durable Object ("GameRoom"), named by its 4-letter code, holding the game in memory.
import { DurableObject } from 'cloudflare:workers';
import files from './pages.gen.js'; // public/ packed by build-pages.js

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml' };
const ALIASES = { '/': '/index.html', '/host': '/host.html', '/tv': '/host.html' };
import gameModule from './game.js';
import hubModule from './hub.js';

const { Room } = gameModule;
const { createHub, sync, qrSvg, randomCode } = hubModule;
const HOUR = 60 * 60 * 1000;

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    this.code = null;
    this.claimedAt = 0;
    this.hub = createHub({
      getRoom: code => (this.room && this.room.code === code ? this.room : undefined),
      newRoom: () => {
        if (this.room) this.room.destroy();
        this.room = new Room(this.code, sync);
        return this.room;
      },
    });
  }

  // A room code is free unless a game used it recently or another TV is about to.
  taken() {
    if (Date.now() - this.claimedAt < 60_000) return true;
    const r = this.room;
    return !!r && (r.hostConn || r.players.some(p => p.conn) || Date.now() - r.lastActive < 2 * HOUR);
  }

  async fetch(request) {
    const url = new URL(request.url);
    this.code = url.searchParams.get('code');
    if (url.pathname === '/claim') {
      if (this.taken()) return new Response('taken', { status: 409 });
      this.claimedAt = Date.now();
      if (this.room) { this.room.destroy(); this.room = null; }
      return new Response('ok');
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    const conn = {
      send: text => server.send(text),
      close: () => server.close(1000, 'Replaced by a newer connection'),
    };
    server.addEventListener('message', e => this.hub.message(conn, typeof e.data === 'string' ? e.data : ''));
    server.addEventListener('close', () => this.hub.close(conn));
    server.addEventListener('error', () => this.hub.close(conn));
    return new Response(null, { status: 101, webSocket: client });
  }
}

const roomStub = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/ws') {
      let code = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      // A TV without a room yet: find a free code first.
      if (url.searchParams.get('role') === 'host' && code.length !== 4) {
        code = '';
        for (let i = 0; i < 10 && !code; i++) {
          const c = randomCode();
          const res = await roomStub(env, c).fetch(`https://room/claim?code=${c}`);
          if (res.ok) code = c;
        }
        if (!code) return new Response('No free rooms right now, try again.', { status: 503 });
      }
      if (code.length !== 4) return new Response('Bad room code', { status: 400 });
      return roomStub(env, code).fetch(new Request(`https://room/ws?code=${code}`, request));
    }

    if (url.pathname === '/api/info') {
      // On the web the page's own address is the one to share, so there are no local addresses.
      return Response.json({ urls: [], localUrl: null });
    }

    if (url.pathname === '/api/qr') {
      const svg = qrSvg(url.searchParams.get('text') || '');
      if (!svg) return new Response('Bad request', { status: 400 });
      return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' } });
    }

    const name = ALIASES[url.pathname] || url.pathname;
    if (Object.hasOwn(files, name)) {
      const type = TYPES[name.split('.').pop()] || 'text/plain; charset=utf-8';
      return new Response(files[name], { headers: { 'Content-Type': type, 'Cache-Control': 'no-cache' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
