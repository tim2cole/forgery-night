'use strict';
// Forgery Night — game engine. All rules and secrets live here on the server.
const crypto = require('crypto');

const START_CASH = 1_500_000;
const INCREMENT = 50_000;
const INSPECT_FEE = 50_000;
const BANK_RATE = 0.75;           // the bank pays 75% of true value
const SPEED = (typeof process !== 'undefined' && process.env && Number(process.env.FN_SPEED)) || 1; // >1 speeds up timers (for testing)
const AUCTION_START_MS = 15_000 / SPEED;
const AUCTION_BUMP_MS = 6_000 / SPEED;    // a late bid pushes the clock back up to this
const RESULT_MS = 6_500 / SPEED;
const NEWS_CHANCE = 0.35;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;

const ARTISTS = [
  { name: 'Odette Marchand', style: 'landscape' },
  { name: 'Vasco Pellegrini', style: 'grid' },
  { name: 'Hana Tanabe-Ruiz', style: 'orbs' },
  { name: 'Greta Lindqvist', style: 'waves' },
  { name: 'Ambrose Okafor', style: 'face' },
  { name: 'Lucia Ferrante', style: 'bloom' },
  { name: 'Ines Valcourt', style: 'seascape' },
  { name: 'Tobias Achterberg', style: 'skyline' },
  { name: 'Mireille Okonkwo-Hart', style: 'stilllife' },
  { name: 'Desmond Fairweather', style: 'dots' },
  { name: 'Sunniva Brekke', style: 'shards' },
  { name: 'Rafael Quintanar', style: 'strokes' },
];
const COLORS = ['#e63946', '#f4a261', '#2a9d8f', '#4cc9f0', '#9b5de5', '#f15bb5', '#fee440', '#80ed99'];
const ADJ = ['Melancholy', 'Restless', 'Golden', 'Forgotten', 'Electric', 'Quiet', 'Burning', 'Velvet', 'Distant',
  'Crooked', 'Luminous', 'Hungry', 'Silent', 'Dancing', 'Sleepless', 'Bitter', 'Gentle', 'Wandering', 'Scarlet', 'Lonely',
  'Drowsy', 'Copper', 'Midnight', 'Tangled', 'Weeping', 'Feverish', 'Patient', 'Shattered', 'Amber', 'Whispering',
  'Reluctant', 'Glass', 'Northern', 'Borrowed', 'Laughing', 'Secret'];
const NOUN = ['Teacup', 'Harbor', 'Orchard', 'Duchess', 'Lighthouse', 'Pear', 'Afternoon', 'Violin', 'Staircase', 'Goose',
  'Cathedral', 'Mirror', 'Accordion', 'Lemon', 'Garden', 'Widow', 'Balcony', 'Comet', 'Fisherman', 'Umbrella', 'Bishop', 'Tide',
  'Pomegranate', 'Ferry', 'Sparrow', 'Bridge', 'Clocktower', 'Admiral', 'Rooftop', 'Peony', 'Lantern', 'Carousel',
  'Orchestra', 'Sailor', 'Quince', 'Gondola', 'Fox', 'Telegram', 'Harvest', 'Minister'];
const TEMPLATES = [
  (a, n) => `The ${a} ${n}`,
  (a, n) => `${n} in ${a} Light`,
  (a, n) => `Study for The ${a} ${n}`,
  (a, n, r) => `${a} ${n}, No. ${2 + Math.floor(r() * 9)}`,
  (a, n) => `Portrait of a ${a} ${n}`,
  (a, n) => `Where the ${n} Sleeps`,
  (a, n) => `${n} at Dusk`,
  (a, n) => `Untitled (${a} ${n})`,
  (a, n) => `The ${n}'s ${a} Dream`,
  (a, n, r) => `${a} ${n} in ${['Blue', 'Ochre', 'Crimson', 'Green', 'Grey', 'Gold'][Math.floor(r() * 6)]}`,
  (a, n) => `Last Light on the ${n}`,
];
const VALUES = [100, 150, 200, 250, 300, 350, 400, 500, 600, 750, 900, 1000].map(v => v * 1000);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const uid = (bytes = 8) => crypto.randomBytes(bytes).toString('hex');
function money(n) {
  if (!n) return '$0';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  return '$' + Math.round(n / 1000) + 'K';
}

class Room {
  constructor(code, onChange) {
    this.code = code;
    this.onChange = onChange || (() => {});
    this.players = [];
    this.settings = { rounds: 4 };
    this.fxSeq = 0;
    this.fx = null;
    this.timer = null;
    this.lastActive = Date.now();
    this.resetGame();
  }

  // ---------- setup ----------
  resetGame() {
    clearTimeout(this.timer);
    this.timer = null;
    this.phase = 'lobby';
    this.paintings = {};
    this.deck = [];
    this.turnIdx = 0;
    this.startIdx = 0;
    this.round = 1;
    this.turnCount = 0;
    this.auction = null;
    this.result = null;
    this.news = null;
    this.artistBonus = {};
    this.log = [];
    this.final = null;
    this.sales = [];
    for (const p of this.players) { p.cash = START_CASH; p.known = new Set(); }
  }

  changed() { this.lastActive = Date.now(); this.onChange(this); }
  addLog(msg) { this.log.unshift(msg); if (this.log.length > 14) this.log.length = 14; }
  setFx(kind, extra = {}) { this.fx = { seq: ++this.fxSeq, kind, ...extra }; }
  schedule(ms, fn) { clearTimeout(this.timer); this.timer = setTimeout(fn, Math.max(0, ms)); }
  destroy() { clearTimeout(this.timer); }

  byId(id) { return this.players.find(p => p.id === id); }
  get active() { return this.players[this.turnIdx]; }
  get vip() { return this.players[0]; }
  ownedBy(id) { return Object.values(this.paintings).filter(p => p.status === 'owned' && p.ownerId === id).map(p => p.id); }
  ownedIds() { return Object.values(this.paintings).filter(p => p.status === 'owned').map(p => p.id); }
  value(pid) {
    const p = this.paintings[pid];
    if (p.forgery) return 0;
    return Math.max(50_000, p.base + (this.artistBonus[p.artist] || 0));
  }

  join(name, token) {
    if (token) {
      const existing = this.players.find(p => p.token === token);
      if (existing) return { player: existing };
    }
    if (this.phase !== 'lobby') return { error: 'That game already started. Hang tight for the next one!' };
    if (this.players.length >= MAX_PLAYERS) return { error: 'This room is full (8 players max).' };
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 12).toUpperCase();
    if (!name) return { error: 'Enter a name first.' };
    if (this.players.some(p => p.name === name)) return { error: 'Someone already took that name.' };
    const used = new Set(this.players.map(p => p.color));
    const color = COLORS.find(c => !used.has(c)) || pick(COLORS);
    const player = { id: uid(4), token: uid(12), name, color, cash: START_CASH, known: new Set(), connected: true, conn: null };
    this.players.push(player);
    this.addLog(`${name} joined the party`);
    this.changed();
    return { player };
  }

  leaveLobby(player) {
    if (this.phase !== 'lobby') return;
    this.players = this.players.filter(p => p !== player);
    this.changed();
  }

  setRounds(n) {
    if (this.phase !== 'lobby') return;
    n = Number(n);
    if ([2, 3, 4, 5, 6].includes(n)) { this.settings.rounds = n; this.changed(); }
  }

  buildDeck() {
    const n = this.players.length * 6 + 4;
    const forgeryCount = Math.round(n * 0.22);
    const forgeries = new Set(shuffle([...Array(n).keys()]).slice(0, forgeryCount));
    const titles = new Set();
    for (let i = 0; i < n; i++) {
      const seed = Math.floor(Math.random() * 2 ** 31);
      const r = mulberry32(seed);
      const artist = ARTISTS[i % ARTISTS.length];
      let title;
      do { title = pick(TEMPLATES, r)(pick(ADJ, r), pick(NOUN, r), r); } while (titles.has(title));
      titles.add(title);
      const base = VALUES[Math.floor(Math.pow(r(), 1.5) * VALUES.length)];
      const id = 'p' + (i + 1);
      this.paintings[id] = {
        id, seed, title, artist: artist.name, style: artist.style, base,
        forgery: forgeries.has(i), ownerId: null, status: 'deck', verdict: null,
      };
      this.deck.push(id);
    }
    shuffle(this.deck);
  }

  give(pid, player) {
    const p = this.paintings[pid];
    p.ownerId = player.id;
    p.status = 'owned';
    player.known.add(pid);
    // Buyers are secret: after a sale, only the new owner knows where the painting went.
    p.ownerKnownBy = new Set([player.id]);
  }

  start() {
    if (this.phase !== 'lobby') return 'The game is already running.';
    if (this.players.length < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} players to start.`;
    this.resetGame();
    this.buildDeck();
    // Everyone starts with two paintings. The first is guaranteed authentic.
    for (const pl of this.players) {
      const idx = this.deck.findIndex(id => !this.paintings[id].forgery);
      this.give(this.deck.splice(idx, 1)[0], pl);
      this.give(this.deck.shift(), pl);
    }
    this.startIdx = this.turnIdx = Math.floor(Math.random() * this.players.length);
    this.addLog('The auction house opens its doors!');
    this.setFx('start');
    this.beginTurn();
  }

  // ---------- turn flow ----------
  beginTurn() {
    this.phase = 'turn';
    this.auction = null;
    this.result = null;
    this.news = null;
    clearTimeout(this.timer);
    if (this.turnCount >= this.players.length && Math.random() < NEWS_CHANCE) this.rollNews();
    this.changed();
  }

  advance() {
    this.turnCount++;
    this.turnIdx = (this.turnIdx + 1) % this.players.length;
    if (this.turnIdx === this.startIdx) this.round++;
    if (this.round > this.settings.rounds) return this.endGame();
    this.beginTurn();
  }

  rollNews() {
    const artist = pick(ARTISTS).name;
    const ap = this.active;
    const owned = this.ownedIds().filter(id => !this.paintings[id].verdict);
    let kind = pick(['darling', 'darling', 'slump', 'grant', 'tax', 'expose', 'expose']);
    if (kind === 'expose' && !owned.length) kind = 'grant';
    switch (kind) {
      case 'darling':
        this.artistBonus[artist] = (this.artistBonus[artist] || 0) + 200_000;
        this.news = { kind, title: "Critic's Darling!", text: `A rave review: every authentic ${artist} is now worth $200K more.` };
        break;
      case 'slump':
        this.artistBonus[artist] = (this.artistBonus[artist] || 0) - 100_000;
        this.news = { kind, title: 'Scathing Review', text: `The critics turn on ${artist}. Every authentic one loses $100K.` };
        break;
      case 'grant':
        ap.cash += 100_000;
        this.news = { kind, title: 'Patron Grant', text: `A mysterious patron gives ${ap.name} $100K.` };
        break;
      case 'tax':
        for (const p of this.players) p.cash -= Math.round(p.cash * 0.1 / 10_000) * 10_000;
        this.news = { kind, title: 'Luxury Tax', text: 'The tax collector visits. Everyone pays 10% of their cash.' };
        break;
      case 'expose': {
        const pid = pick(owned);
        const p = this.paintings[pid];
        p.verdict = p.forgery ? 'forgery' : 'authentic';
        const owner = this.byId(p.ownerId);
        for (const pl of this.players) p.ownerKnownBy.add(pl.id);
        this.news = {
          kind, title: 'Expert Exposé', pid,
          text: `An expert examined "${p.title}" (owned by ${owner.name}). Verdict: ${p.forgery ? 'A FORGERY!' : 'Authentic.'}`,
        };
        break;
      }
    }
    this.addLog(`📰 ${this.news.title}: ${this.news.text}`);
    this.setFx('news');
  }

  act(player, { action, pid, reserve, targetId }) {
    if (this.phase !== 'turn') return 'Not right now.';
    if (this.active !== player) return "It's not your turn.";
    const p = pid ? this.paintings[pid] : null;
    const mine = p && p.status === 'owned' && p.ownerId === player.id;
    switch (action) {
      case 'bank':
        if (!this.deck.length) return 'The gallery storeroom is empty.';
        // Sometimes the gallery has a hidden reserve too, so a stalled auction doesn't give a seller away.
        return this.startAuction(this.deck.shift(), null, Math.random() < 0.3 ? (2 + Math.floor(Math.random() * 7)) * INCREMENT : 0);
      case 'sell': {
        if (!mine) return "You don't own that painting.";
        let res = Math.round((Number(reserve) || 0) / INCREMENT) * INCREMENT;
        res = Math.min(Math.max(res, 0), 5_000_000);
        return this.startAuction(pid, player.id, res);
      }
      case 'appraise': {
        if (!mine) return "You don't own that painting.";
        const v = this.value(pid);
        const payout = Math.round(v * BANK_RATE / 10_000) * 10_000;
        player.cash += payout;
        p.ownerId = null;
        p.status = 'museum';
        p.verdict = p.forgery ? 'forgery' : 'authentic';
        this.addLog(`${player.name} sold "${p.title}" to the bank: ${p.forgery ? 'FORGERY, $0' : money(payout)}`);
        return this.showResult({
          kind: 'appraise', pid, playerId: player.id, value: v, payout, forgery: p.forgery,
          headline: p.forgery ? 'FORGERY!' : `AUTHENTIC — ${money(v)}`,
          text: p.forgery
            ? `${player.name} tried to sell "${p.title}" to the bank. It's a fake! They get nothing.`
            : `${player.name} sold "${p.title}" to the bank and pocketed ${money(payout)} (75%).`,
        });
      }
      case 'inspect': {
        // You pick a rival; the appraiser looks at one of their paintings you don't know yet.
        const owner = this.byId(targetId);
        if (!owner || owner === player) return 'Pick another player.';
        if (player.cash < INSPECT_FEE) return "You can't afford the appraiser.";
        const unknown = this.ownedBy(owner.id).filter(id => !player.known.has(id));
        if (!unknown.length) return `You already know everything ${owner.name} owns.`;
        pid = unknown[Math.floor(Math.random() * unknown.length)];
        const p = this.paintings[pid];
        player.cash -= INSPECT_FEE;
        player.known.add(pid);
        p.ownerKnownBy.add(player.id);
        this.addLog(`${player.name} secretly inspected one of ${owner.name}'s paintings`);
        return this.showResult({
          kind: 'inspect', pid, playerId: player.id, headline: 'Secret Inspection',
          text: `${player.name} paid an appraiser to secretly inspect one of ${owner.name}'s paintings…`,
          privateFor: player.id,
          privateText: p.forgery ? "It's a FORGERY! Worth nothing." : `It's authentic. Worth ${money(this.value(pid))}.`,
        });
      }
      case 'pass':
        this.addLog(`${player.name} passed`);
        return this.showResult({ kind: 'pass', playerId: player.id, headline: 'Pass', text: `${player.name} admires the gallery and passes.` });
      default:
        return 'Unknown action.';
    }
  }

  skip() {
    if (this.phase === 'turn') {
      const name = this.active.name;
      this.addLog(`${name}'s turn was skipped`);
      this.showResult({ kind: 'pass', headline: 'Skipped', text: `${name}'s turn was skipped.` });
    } else if (this.phase === 'result') {
      this.advance();
    }
  }

  // ---------- auctions ----------
  startAuction(pid, sellerId, reserve) {
    this.phase = 'auction';
    const now = Date.now();
    this.auction = { pid, sellerId, reserve, highBid: 0, highBidderId: null, endsAt: now + AUCTION_START_MS, bids: 0 };
    const p = this.paintings[pid];
    this.addLog(`"${p.title}" goes under the hammer`);
    this.schedule(AUCTION_START_MS, () => this.endAuction());
    this.setFx('auction');
    this.changed();
  }

  bid(player, amount) {
    if (this.phase !== 'auction') return 'No auction is running.';
    const a = this.auction;
    if (player.id === a.sellerId) return "You can't bid on your own painting.";
    if (a.highBidderId === player.id) return "You're already the top bidder!";
    amount = Math.round(Number(amount) / 10_000) * 10_000;
    if (!Number.isFinite(amount)) return 'Invalid bid.';
    const min = a.highBid ? a.highBid + INCREMENT : INCREMENT;
    if (amount < min) return `Someone beat you to it. Bid at least ${money(min)}.`;
    if (amount > player.cash) return "You can't afford that bid.";
    a.highBid = amount;
    a.highBidderId = player.id;
    a.bids++;
    const now = Date.now();
    if (a.endsAt - now < AUCTION_BUMP_MS) a.endsAt = now + AUCTION_BUMP_MS;
    this.schedule(a.endsAt - now, () => this.endAuction());
    this.setFx('bid', { amount });
    this.changed();
  }

  endAuction() {
    if (this.phase !== 'auction') return;
    const a = this.auction;
    const p = this.paintings[a.pid];
    const winner = this.byId(a.highBidderId);
    const seller = a.sellerId ? this.byId(a.sellerId) : null;
    const base = { pid: a.pid, sellerId: a.sellerId, amount: a.highBid, reserve: a.reserve || null };
    if (winner && a.highBid >= a.reserve && winner.cash >= a.highBid) {
      winner.cash -= a.highBid;
      if (seller) seller.cash += a.highBid;
      this.give(a.pid, winner);
      this.sales.unshift({ pid: a.pid, amount: a.highBid });
      this.addLog(`"${p.title}" SOLD for ${money(a.highBid)}`);
      return this.showResult({
        ...base, kind: 'sold', winnerId: winner.id, headline: `SOLD! ${money(a.highBid)}`,
        text: `"${p.title}" goes to a secret bidder.`,
      });
    }
    let text;
    if (!seller) {
      p.status = 'deck';
      this.deck.splice(Math.floor(Math.random() * (this.deck.length + 1)), 0, a.pid);
    }
    text = winner
      ? `Bidding stalled at ${money(a.highBid)}, under the secret reserve of ${money(a.reserve)}. No sale!`
      : 'No bids! No sale.';
    this.addLog(`"${p.title}" went unsold`);
    return this.showResult({ ...base, kind: 'unsold', headline: 'NO SALE', text });
  }

  showResult(res) {
    this.phase = 'result';
    this.result = res;
    this.auction = null;
    this.schedule(RESULT_MS, () => this.advance());
    this.setFx(res.kind);
    this.changed();
  }

  endGame() {
    clearTimeout(this.timer);
    this.phase = 'end';
    const standings = this.players.map(pl => {
      const items = this.ownedBy(pl.id).map(pid => ({ ...this.publicPainting(pid), value: this.value(pid), forgery: this.paintings[pid].forgery }));
      const art = items.reduce((s, x) => s + x.value, 0);
      return { id: pl.id, name: pl.name, color: pl.color, cash: pl.cash, art, total: pl.cash + art, items };
    }).sort((a, b) => b.total - a.total);
    this.final = { standings };
    this.addLog(`🏆 ${standings[0].name} wins with ${money(standings[0].total)}!`);
    this.setFx('end');
    this.changed();
  }

  playAgain() {
    if (this.phase !== 'end') return;
    this.resetGame();
    this.changed();
  }

  // ---------- views ----------
  publicPainting(pid) {
    const p = this.paintings[pid];
    return { id: p.id, title: p.title, artist: p.artist, seed: p.seed, style: p.style, verdict: p.verdict };
  }

  knownPainting(pid, player) {
    const pub = this.publicPainting(pid);
    if (player && player.known.has(pid)) {
      pub.value = this.value(pid);
      pub.forgery = this.paintings[pid].forgery;
    } else if (pub.verdict === 'forgery') {
      pub.value = 0; pub.forgery = true;
    }
    return pub;
  }

  // What a screen may see. Who owns which painting, how many each player has, who is selling
  // and how many paintings are left in storage are all secret until the Grand Reveal.
  commonView(viewer) {
    const a = this.auction;
    const r = this.result;
    const mine = viewer && a && viewer.id === a.sellerId;
    const resultPainting = r && r.pid && (r.kind !== 'inspect' || (viewer && viewer.id === r.playerId))
      ? this.knownPainting(r.pid, viewer) : null;
    return {
      t: 'state',
      code: this.code,
      phase: this.phase,
      now: Date.now(),
      settings: this.settings,
      round: Math.min(this.round, this.settings.rounds),
      turnId: this.phase === 'lobby' || this.phase === 'end' ? null : this.active && this.active.id,
      vipId: this.vip ? this.vip.id : null,
      players: this.players.map(p => ({ id: p.id, name: p.name, color: p.color, connected: p.connected })),
      sales: (this.sales || []).slice(0, 8).map(x => ({ ...x, painting: this.knownPainting(x.pid, viewer) })),
      auction: a && {
        painting: this.knownPainting(a.pid, viewer),
        mine: !!mine, highBid: a.highBid, leading: !!(viewer && a.highBidderId === viewer.id), endsAt: a.endsAt,
        minBid: a.highBid ? a.highBid + INCREMENT : INCREMENT, bids: a.bids, duration: AUCTION_START_MS,
        reserve: mine ? a.reserve : undefined,
      },
      result: r && {
        kind: r.kind, headline: r.headline, text: r.text, amount: r.amount, won: !!(viewer && r.winnerId === viewer.id),
        playerId: r.playerId, value: r.value, payout: r.payout, forgery: r.forgery,
        reserve: r.kind === 'unsold' ? r.reserve : undefined,
        mine: !!(viewer && r.sellerId === viewer.id),
        privateText: viewer && r.privateFor === viewer.id ? r.privateText : undefined,
        painting: resultPainting,
      },
      news: this.news && { ...this.news, painting: this.news.pid ? this.publicPainting(this.news.pid) : null },
      final: this.final,
      log: this.log,
      fx: this.fx,
      rules: { inspectFee: INSPECT_FEE, bankRate: BANK_RATE, increment: INCREMENT, minPlayers: MIN_PLAYERS },
    };
  }

  hostView() { return this.commonView(null); }

  playerView(pl) {
    const v = this.commonView(pl);
    v.you = { id: pl.id, name: pl.name, color: pl.color, cash: pl.cash };
    v.collection = this.ownedBy(pl.id).map(pid => this.knownPainting(pid, pl));
    // Only the active player learns how many paintings are left in storage.
    v.deckLeft = this.phase === 'turn' && this.active === pl ? this.deck.length : undefined;
    // Intel: rivals' paintings this player knows about, and who owns them when this player knows that.
    v.intel = this.ownedIds()
      .filter(id => this.paintings[id].ownerId !== pl.id && (pl.known.has(id) || this.paintings[id].verdict))
      .map(id => {
        const p = this.paintings[id];
        return { ...this.knownPainting(id, pl), ownerId: p.ownerKnownBy.has(pl.id) ? p.ownerId : null };
      });
    return v;
  }
}

module.exports = { Room, money, uid, START_CASH, MIN_PLAYERS };
