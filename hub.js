'use strict';
// Message handling shared by the Mac/Node server (server.js) and the Cloudflare worker (worker.js).
// A "conn" is any object with send(text) and close(); the hub hangs room/role/player on it.
const QRCore = require('qrcode/lib/core/qrcode');
const QRSvg = require('qrcode/lib/renderer/svg-tag');
const { uid } = require('./game');

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels = no accidental words
function randomCode() {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
}

function send(conn, msg) {
  if (!conn) return;
  try { conn.send(JSON.stringify(msg)); } catch { /* socket already closed */ }
}
function sync(room) {
  send(room.hostConn, room.hostView());
  for (const p of room.players) send(p.conn, room.playerView(p));
}

// QR code for a join link, as SVG text. Returns null for anything that isn't a short web link.
function qrSvg(text) {
  if (!/^https?:\/\//.test(text) || text.length > 300) return null;
  const qr = QRCore.create(text, { errorCorrectionLevel: 'M' });
  return QRSvg.render(qr, { margin: 1, color: { dark: '#14100c', light: '#f6ecda' } });
}

// getRoom(code) -> Room or undefined; newRoom() -> a fresh Room (it picks the code).
function createHub({ getRoom, newRoom }) {
  function handle(conn, m) {
    const room = conn.room;
    const err = msg => msg && send(conn, { t: 'error', msg });

    if (m.t === 'host') {
      // Only the screen that created a room (it holds the room's key) may take it back over.
      let r = m.code && getRoom(String(m.code).toUpperCase());
      if (r && r.hostKey !== m.key) return send(conn, { t: 'host-reset' });
      if (!r) {
        r = newRoom();
        r.hostKey = uid(12);
        send(conn, { t: 'hosted', code: r.code, key: r.hostKey });
      }
      if (r.hostConn && r.hostConn !== conn) { const old = r.hostConn; old.room = null; try { old.close(); } catch {} }
      r.hostConn = conn; conn.room = r; conn.role = 'host';
      return sync(r);
    }
    if (m.t === 'join') {
      const r = getRoom(String(m.code || '').trim().toUpperCase());
      if (!r) return send(conn, { t: 'error', msg: "Couldn't find that room code.", fatal: true });
      const res = r.join(m.name, m.token);
      if (res.error) return send(conn, { t: 'error', msg: res.error, fatal: true });
      const p = res.player;
      if (p.conn && p.conn !== conn) { const old = p.conn; old.player = null; old.room = null; try { old.close(); } catch {} }
      p.conn = conn; p.connected = true;
      conn.room = r; conn.role = 'player'; conn.player = p;
      send(conn, { t: 'joined', code: r.code, token: p.token, name: p.name });
      return r.changed();
    }
    if (!room) return;
    const isHost = conn.role === 'host';
    const player = conn.player;
    const isVip = player && room.vip === player;

    switch (m.t) {
      case 'rounds': if (isHost || isVip) room.setRounds(m.rounds); break;
      case 'start': if (isHost || isVip) err(room.start()); break;
      case 'again': if (isHost || isVip) room.playAgain(); break;
      case 'skip': if (isHost) room.skip(); break;
      case 'act': if (player) err(room.act(player, m)); break;
      case 'bid': if (player) err(room.bid(player, m.amount)); break;
    }
  }

  function message(conn, raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m && typeof m === 'object') handle(conn, m);
  }

  function close(conn) {
    const room = conn.room;
    if (!room) return;
    if (conn.role === 'host' && room.hostConn === conn) room.hostConn = null;
    const p = conn.player;
    if (p && p.conn === conn) {
      p.conn = null;
      p.connected = false;
      if (room.phase === 'lobby') return room.leaveLobby(p);
      room.changed();
    }
  }

  return { message, close };
}

module.exports = { createHub, sync, qrSvg, randomCode };
