// Plays many random games straight against the engine and checks the rules hold.
const assert = require('assert');
const { Room } = require('../game');

function playGame(nPlayers, rounds) {
  const room = new Room('TEST', () => {});
  for (let i = 0; i < nPlayers; i++) assert(room.join('P' + i).player);
  if (nPlayers < 8) assert.strictEqual(room.join('p0').error, 'Someone already took that name.');
  room.setRounds(rounds);
  assert.strictEqual(room.start(), undefined);
  assert(room.join('LATE').error, 'late joiners rejected');
  const owned0 = room.players.map(p => room.ownedBy(p.id).length);
  assert(owned0.every(n => n === 2), 'everyone starts with 2');
  let steps = 0;
  while (room.phase !== 'end') {
    assert(++steps < 5000, 'game should end');
    // views must always serialize and never leak secrets
    const a = room.auction;
    for (const p of room.players) {
      const v = JSON.parse(JSON.stringify(room.playerView(p)));
      const txt = JSON.stringify(v);
      assert(!txt.includes('"token"'), 'leaked token');
      assert(!txt.includes('sellerId') && !txt.includes('"count"') && !txt.includes('privateFor'), 'leaked seller/count');
      assert(!/highBidderId|winnerId|buyerId|"name":"[^"]*","amount"/.test(txt), 'leaked a bidder or buyer');
      if (a) assert.strictEqual(v.auction.leading, a.highBidderId === p.id, 'leading flag');
      for (const g of v.intel) if (g.ownerId) assert(room.paintings[g.id].ownerKnownBy.has(p.id), 'leaked an owner in intel');
      for (const g of [...v.intel, ...v.collection]) if (g.value !== undefined && g.verdict !== 'forgery') assert(p.known.has(g.id), 'leaked value');
      const withoutIntel = JSON.stringify({ ...v, intel: [] });
      assert(!withoutIntel.includes('"ownerId"'), 'leaked an owner outside intel');
      if (v.deckLeft !== undefined) assert(room.phase === 'turn' && room.active === p, 'deck count leaked');
      if (a) assert.strictEqual(v.auction.mine, a.sellerId === p.id, 'mine flag');
      if (a && a.sellerId !== p.id) assert.strictEqual(v.auction.reserve, undefined, 'reserve leaked');
    }
    if (room.phase !== 'end') {
      const hv = JSON.stringify(room.hostView());
      const bad = /sellerId|"count"|"ownerId"|deckLeft|privateText":"|highBidderId|winnerId|buyerId|"leading":true|"won":true/;
      assert(!bad.test(hv), 'host view leaked: ' + hv.match(bad));
      const hr = room.hostView().result;
      if (hr && hr.kind === 'inspect') assert.strictEqual(hr.painting, null, 'inspected painting shown on TV');
    }
    if (room.phase === 'turn') {
      const ap = room.active;
      const mine = room.ownedBy(ap.id);
      const rivals = room.players.filter(r => r !== ap && room.ownedBy(r.id).some(id => !ap.known.has(id)));
      assert(room.act(room.players.find(p => p !== ap), { action: 'pass' }), 'out-of-turn rejected');
      const roll = Math.random();
      let err;
      if (roll < 0.45 && room.deck.length) err = room.act(ap, { action: 'bank' });
      else if (roll < 0.7 && mine.length) err = room.act(ap, { action: 'sell', pid: mine[0], reserve: Math.random() < 0.5 ? 0 : 300000 });
      else if (roll < 0.82 && mine.length) err = room.act(ap, { action: 'appraise', pid: mine[0] });
      else if (roll < 0.95 && rivals.length && ap.cash >= 50000) {
        const before = ap.known.size;
        err = room.act(ap, { action: 'inspect', targetId: rivals[0].id });
        assert.strictEqual(ap.known.size, before + 1, 'inspect learns one painting');
      }
      else err = room.act(ap, { action: 'pass' });
      assert.strictEqual(err, undefined, 'valid action failed: ' + err);
    } else if (room.phase === 'auction') {
      const a = room.auction;
      if (a.sellerId) assert(room.bid(room.byId(a.sellerId), 1e6), 'seller cannot bid');
      for (let k = 0; k < 6; k++) {
        const b = room.players[Math.floor(Math.random() * room.players.length)];
        const amt = room.auction.minBid + Math.floor(Math.random() * 3) * 50000;
        const before = room.auction.highBid;
        const e = room.bid(b, amt);
        if (!e) { assert(room.auction.highBid > before); assert(amt <= b.cash); }
      }
      room.endAuction();
    } else if (room.phase === 'result') {
      room.advance();
    }
    for (const p of room.players) assert(p.cash >= 0, 'negative cash ' + p.cash);
  }
  const st = room.final.standings;
  for (let i = 1; i < st.length; i++) assert(st[i - 1].total >= st[i].total);
  assert.strictEqual(room.turnCount, nPlayers * rounds, 'turn count');
  room.playAgain();
  assert.strictEqual(room.phase, 'lobby');
  room.destroy();
  return st;
}

let games = 0;
for (let n = 2; n <= 8; n++) for (let r = 3; r <= 5; r++) for (let k = 0; k < 40; k++) { playGame(n, r); games++; }
console.log(`✔ ${games} simulated games passed`);
process.exit(0);
