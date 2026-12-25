(function () {
  const { card, money, esc } = window.Art;
  const app = document.getElementById('app');
  const KEY = 'forgery-night-session';
  let ws, S = null, offset = 0, joined = false;
  let tab = 'play';
  let ui = { mode: null, pid: null, reserve: 0 };
  let lastTurnKey = '';
  let joinError = '';

  // ---------- connection ----------
  // Each socket belongs to one room (?code=), which is how the Cloudflare version finds the room.
  let want = null, wsCode = null;
  function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  function joinRoom(msg) {
    want = msg;
    if (ws && ws.readyState === 1 && wsCode === msg.code) send(msg); else connect(msg.code);
  }
  function connect(code) {
    if (ws) { ws.onclose = null; ws.close(); }
    wsCode = code;
    const sock = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?code=' + encodeURIComponent(code));
    sock.onopen = () => {
      document.querySelector('.banner-off')?.remove();
      if (want) send(want);
    };
    sock.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'joined') {
        joined = true;
        localStorage.setItem(KEY, JSON.stringify({ code: m.code, token: m.token, name: m.name }));
      } else if (m.t === 'error') {
        if (m.fatal) { localStorage.removeItem(KEY); joined = false; want = null; joinError = m.msg; S = null; renderJoin(); }
        else toast(m.msg);
      } else if (m.t === 'state') {
        offset = m.now - Date.now();
        onState(m);
      }
    };
    sock.onclose = () => {
      if (sock !== ws) return;
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (saved) {
        if (joined && !document.querySelector('.banner-off')) {
          const b = document.createElement('div'); b.className = 'banner-off'; b.textContent = 'Reconnecting…'; document.body.appendChild(b);
        }
        want = { t: 'join', code: saved.code, token: saved.token };
        setTimeout(() => { if (ws === sock) connect(saved.code); }, 1500);
      } else if (want) {
        want = null;
        joinError = "Couldn't reach the game. Check your connection and try again.";
        renderJoin();
      }
    };
  }

  function toast(msg) {
    document.querySelector('.toast')?.remove();
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
    navigator.vibrate?.(80);
  }

  // ---------- join ----------
  function renderJoin() {
    const params = new URLSearchParams(location.search);
    const saved = JSON.parse(localStorage.getItem('forgery-night-name') || '""');
    app.innerHTML = `
      <h1 class="logo" style="font-size:54px;margin:30px 0 10px">Forgery<br>Night<small>THE ART AUCTION OF LIES</small></h1>
      <div class="card stack">
        <label class="muted">ROOM CODE</label>
        <input id="code" maxlength="4" autocomplete="off" placeholder="ABCD" value="${esc(params.get('code') || '')}">
        <label class="muted">YOUR NAME</label>
        <input id="name" maxlength="12" autocomplete="off" placeholder="NAME" value="${esc(saved)}">
        <button id="go" style="font-size:22px;text-align:center;justify-content:center">JOIN THE AUCTION</button>
        ${joinError ? `<div style="color:var(--red);text-align:center">${esc(joinError)}</div>` : ''}
      </div>
      <p class="muted" style="text-align:center">Look at the TV for the 4-letter room code.</p>`;
    const go = () => {
      const code = document.getElementById('code').value.trim().toUpperCase();
      const name = document.getElementById('name').value.trim();
      if (code.length !== 4) { joinError = 'Room codes are 4 letters.'; return renderJoin(); }
      if (!name) { joinError = 'Enter your name.'; return renderJoin(); }
      localStorage.setItem('forgery-night-name', JSON.stringify(name));
      joinError = '';
      joinRoom({ t: 'join', code, name });
    };
    document.getElementById('go').onclick = go;
    app.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => e.key === 'Enter' && go()));
  }

  // ---------- state ----------
  function onState(s) {
    const prev = S;
    S = s;
    const turnKey = s.phase + ':' + s.turnId + ':' + s.round;
    if (turnKey !== lastTurnKey) { ui = { mode: null, pid: null, reserve: 0 }; lastTurnKey = turnKey; }
    if (s.phase === 'turn' && s.turnId === s.you.id && (!prev || prev.turnId !== s.turnId || prev.phase !== 'turn')) {
      navigator.vibrate?.([100, 60, 100]);
      tab = 'play';
    }
    if (s.phase === 'auction' && prev && prev.phase !== 'auction') tab = 'play';
    render();
  }

  const nameOf = id => (S.players.find(p => p.id === id) || {}).name || '???';
  const colorOf = id => (S.players.find(p => p.id === id) || {}).color || '#888';
  const isVip = () => S.vipId === S.you.id;

  function render() {
    if (!S) return;
    const you = S.you;
    let html = `<div class="topbar"><div><span class="dot" style="background:${you.color}"></span><b>${esc(you.name)}</b></div>
      ${S.phase === 'lobby' ? `<div class="muted">Room ${S.code}</div>` : `<div class="cash">${money(you.cash)}</div>`}</div>`;
    if (tab === 'mine') html += renderMine();
    else if (tab === 'intel') html += renderIntel();
    else html += renderPlay();
    if (S.phase !== 'lobby') {
      html += `<nav class="tabs">
        <button data-tab="play" class="${tab === 'play' ? 'on' : ''}">${S.phase === 'turn' && S.turnId === you.id ? '⭐ ' : ''}Play</button>
        <button data-tab="mine" class="${tab === 'mine' ? 'on' : ''}">My Art (${S.collection.length})</button>
        <button data-tab="intel" class="${tab === 'intel' ? 'on' : ''}">Intel</button></nav>`;
    }
    app.innerHTML = html;
    bind();
    tick();
  }

  function renderPlay() {
    switch (S.phase) {
      case 'lobby': return renderLobby();
      case 'turn': return renderTurn();
      case 'auction': return renderAuction();
      case 'result': return renderResult();
      case 'end': return renderEnd();
    }
    return '';
  }

  function renderLobby() {
    const enough = S.players.length >= S.rules.minPlayers;
    return `<div class="card"><p class="big serif">You're in!</p>
      <p class="muted" style="text-align:center">Watch the big screen. Everyone joins with code <b>${S.code}</b>.</p>
      <div class="players">${S.players.map(p => `<span class="chip"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</span>`).join('')}</div></div>
      ${isVip() ? `<div class="card stack"><b>⭐ You're the VIP: start when everyone's in.</b>
        <div class="muted">Rounds: ${[3, 4, 5].map(n => `<button class="${S.settings.rounds === n ? '' : 'dark'}" data-rounds="${n}" style="display:inline-block;width:auto;padding:8px 16px;margin:4px">${n}</button>`).join('')}</div>
        <button data-start ${enough ? '' : 'disabled'} style="justify-content:center;font-size:20px">${enough ? 'EVERYBODY\'S IN!' : `Need ${S.rules.minPlayers}+ players`}</button></div>`
      : `<div class="card muted" style="text-align:center">Waiting for <b>${esc(nameOf(S.vipId))}</b> to start the game…</div>`}
      ${howTo()}`;
  }

  function howTo() {
    return `<div class="card"><h3 style="margin-top:0">How to play</h3>
      <p>You're an art collector with <b>$1.5M</b>. Each painting has a secret value, and about 1 in 5 is a <b style="color:var(--red)">forgery</b> worth nothing.</p>
      <p>You only know the value of paintings you own (or secretly inspect). On your turn you can:</p>
      <p>🏛 Auction a new painting from the gallery<br>💰 Secretly auction one of yours (nobody knows it's you)<br>🧾 Sell one to the bank for 75% of its value<br>🔍 Pay $50K to secretly inspect a rival's painting</p>
      <p>Pass off your fakes. Spot theirs. At the end, <b>cash + true art value</b> wins.</p></div>`;
  }

  function newsCard() {
    if (!S.news) return '';
    return `<div class="card news"><h3>📰 ${esc(S.news.title)}</h3><div>${esc(S.news.text)}</div></div>`;
  }

  function renderTurn() {
    const mine = S.turnId === S.you.id;
    let h = newsCard();
    h += `<p class="muted" style="text-align:center">Round ${S.round} of ${S.settings.rounds}</p>`;
    if (!mine) {
      return h + `<div class="card"><p class="big serif"><span class="dot" style="background:${colorOf(S.turnId)}"></span>${esc(nameOf(S.turnId))} is deciding…</p>
        <p class="muted" style="text-align:center">Get your paddle ready. Check <b>My Art</b> to see what your paintings are really worth.</p></div>`;
    }
    const coll = S.collection;
    const rivals = S.players.filter(p => p.id !== S.you.id);
    if (ui.mode === 'sell' || ui.mode === 'appraise') {
      const sel = coll.find(p => p.id === ui.pid);
      h += `<div class="card"><h3 style="margin-top:0">${ui.mode === 'sell' ? 'Auction one of your paintings' : 'Sell to the bank (75% of value)'}</h3>
        <p class="muted">${ui.mode === 'sell' ? 'Nobody will know it\'s yours: it looks exactly like a gallery auction. The money goes to you. Got a fake? Now\'s your chance…' : 'The bank checks it. Forgeries get you nothing, and everyone sees!'}</p>
        <div class="grid2">${coll.map(p => `<div class="pick ${ui.pid === p.id ? 'sel' : ''}" data-pick="${p.id}">${card(p, { size: 'sm', showValue: true })}</div>`).join('')}</div>`;
      if (sel && ui.mode === 'sell') {
        h += `<p style="margin-bottom:0"><b>Secret reserve price</b> <span class="muted">(won't sell for less)</span></p>
          <div class="stepper"><button class="dark" data-res="-1">−</button><b>${ui.reserve ? money(ui.reserve) : 'None'}</b><button class="dark" data-res="1">+</button></div>
          <button data-go="sell" style="width:100%;font-size:20px">START THE AUCTION</button>`;
      }
      if (sel && ui.mode === 'appraise') {
        const payout = Math.round(sel.value * S.rules.bankRate / 10000) * 10000;
        h += `<button data-go="appraise" style="width:100%;font-size:20px;margin-top:12px">SELL FOR ${money(payout)}</button>`;
      }
      return h + `<button class="ghost" data-mode="" style="width:100%;margin-top:4px">← Back</button></div>`;
    }
    if (ui.mode === 'inspect') {
      h += `<div class="card"><h3 style="margin-top:0">Hire an appraiser (${money(S.rules.inspectFee)})</h3>
        <p class="muted">Pick a rival. The appraiser secretly checks one of their paintings you haven't seen yet and tells only you what it's worth. Everyone sees you hired them, but not what you learned.</p>
        <div class="stack">${rivals.map(p => `<button class="${ui.target === p.id ? '' : 'dark'}" data-target="${p.id}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</button>`).join('')}</div>
        ${ui.target ? `<button data-go="inspect" style="width:100%;font-size:20px;margin-top:12px">INSPECT ONE OF ${esc(nameOf(ui.target))}'S</button>` : ''}
        <button class="ghost" data-mode="" style="width:100%;margin-top:8px">← Back</button></div>`;
      return h;
    }
    h += `<div class="card"><p class="big serif" style="color:var(--gold)">⭐ Your turn!</p><div class="stack">
      <button data-go="bank" ${S.deckLeft ? '' : 'disabled'}><span class="ico">🏛</span><span>Auction from the gallery<small>${S.deckLeft} unseen paintings left. Money goes to the bank.</small></span></button>
      <button data-mode="sell" ${coll.length ? '' : 'disabled'}><span class="ico">💰</span><span>Auction one of mine<small>Looks just like a gallery auction. Unload a fake?</small></span></button>
      <button data-mode="appraise" ${coll.length ? '' : 'disabled'}><span class="ico">🧾</span><span>Sell to the bank<small>Get 75% of the true value in cash</small></span></button>
      <button data-mode="inspect" ${rivals.length && S.you.cash >= S.rules.inspectFee ? '' : 'disabled'}><span class="ico">🔍</span><span>Inspect a rival's painting<small>${money(S.rules.inspectFee)}, secretly learn what one is worth</small></span></button>
      <button class="dark" data-go="pass"><span class="ico">😴</span><span>Pass</span></button></div></div>`;
    return h;
  }

  function renderAuction() {
    const a = S.auction, p = a.painting, you = S.you;
    const seller = a.mine;
    const leading = a.leading;
    let h = `<div class="card">${card(p, { size: 'md', showValue: true })}
      <p class="muted" style="text-align:center;margin:8px 0 0">Under the hammer</p>
      ${p.value !== undefined && !seller ? `<div class="secret ${p.forgery ? 'bad' : ''}" style="margin-top:10px">🔍 You know: ${p.forgery ? "it's a FAKE!" : `worth ${money(p.value)}`}</div>` : ''}</div>
      <div class="card"><div class="muted" style="text-align:center">${a.highBid ? (leading ? 'Top bid · <b style="color:var(--green)">YOU</b>' : 'Top bid · 🕵️ a secret bidder') : 'No bids yet'}</div>
      <div class="bidnow">${money(a.highBid)}</div><div class="timer"><i id="tbar"></i></div>`;
    if (seller) {
      h += `<div class="secret">🤫 This is YOUR painting. Nobody else knows.<br>Secret reserve: ${a.reserve ? money(a.reserve) : 'none'}<br><span class="muted" style="font-size:15px;font-weight:500">Bids are secret, so nobody can tell you're not bidding. Keep a straight face…</span></div></div>`;
    } else if (leading) {
      h += `<div class="winning">You're the top bidder!</div></div>`;
    } else {
      const opts = [...new Set([a.minBid, a.highBid + 100000, a.highBid + 250000, a.highBid + 500000])].filter(v => v >= a.minBid);
      h += `<div class="bids">${opts.map(v => `<button data-bid="${v}" ${v > you.cash ? 'disabled' : ''}>${money(v)}</button>`).join('')}
        <button class="allin" data-bid="${you.cash}" ${you.cash < a.minBid ? 'disabled' : ''}>ALL IN · ${money(you.cash)}</button></div></div>`;
    }
    return h;
  }

  function renderResult() {
    const r = S.result;
    let h = r.painting ? `<div class="card">${card(r.painting, { size: 'md', showValue: true })}</div>` : '';
    h += `<div class="card"><p class="big serif" style="color:var(--gold)">${esc(r.headline)}</p><p style="text-align:center">${esc(r.text)}</p>`;
    if (r.privateText) h += `<div class="secret ${r.privateText.includes('FORGERY') ? 'bad' : ''}">🤫 ${esc(r.privateText)}</div>`;
    if (r.mine) h += `<div class="secret">${r.kind === 'sold' ? `💰 You secretly sold it for ${money(r.amount)}!` : '🤫 Nobody bought it. It stays in your collection.'}</div>`;
    if (r.kind === 'sold' && r.won && r.painting) {
      h += `<div class="secret ${r.painting.forgery ? 'bad' : ''}">${r.painting.forgery ? '😱 Uh oh… it\'s a FORGERY. Maybe you can sell it to someone else?' : `🎉 It's authentic! Worth ${money(r.painting.value)}.`}</div>`;
    }
    return h + '</div>';
  }

  function renderEnd() {
    const st = S.final.standings;
    const rank = st.findIndex(x => x.id === S.you.id) + 1;
    const me = st[rank - 1];
    return `<div class="card"><p class="big serif" style="color:var(--gold)">${rank === 1 ? '🏆 You win!' : `You finished #${rank}`}</p>
      <p style="text-align:center">Cash ${money(me.cash)} + Art ${money(me.art)} = <b style="color:var(--gold)">${money(me.total)}</b></p>
      <p class="muted" style="text-align:center">Winner: ${esc(st[0].name)} with ${money(st[0].total)}</p>
      ${isVip() ? '<button data-again style="width:100%;justify-content:center">PLAY AGAIN</button>' : ''}</div>`;
  }

  function renderMine() {
    const total = S.collection.reduce((s, p) => s + (p.value || 0), 0);
    return `<div class="card"><h3 style="margin-top:0">My Collection</h3>
      <p class="muted">Only you can see these values. Art total: <b style="color:var(--green)">${money(total)}</b></p>
      ${S.collection.length ? `<div class="grid2">${S.collection.map(p => card(p, { size: 'sm', showValue: true })).join('')}</div>` : '<p>No paintings yet. Go win some!</p>'}</div>`;
  }

  function renderIntel() {
    const known = S.intel;
    return `<div class="card"><h3 style="margin-top:0">Intel</h3>
      <p class="muted">Rival paintings you know about. Buyers are secret, so once a painting changes hands its owner is unknown until someone inspects it.</p>
      ${known.length ? `<div class="grid2">${known.map(p => card(p, { size: 'sm', showValue: true, caption: p.ownerId ? `<span style="color:${colorOf(p.ownerId)}">${esc(nameOf(p.ownerId))}</span>` : '<span class="muted">owner unknown</span>' })).join('')}</div>` : '<p>Nothing yet.</p>'}</div>`;
  }

  // ---------- events ----------
  function bind() {
    app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
    app.querySelectorAll('[data-rounds]').forEach(b => b.onclick = () => send({ t: 'rounds', rounds: +b.dataset.rounds }));
    app.querySelector('[data-start]')?.addEventListener('click', () => send({ t: 'start' }));
    app.querySelector('[data-again]')?.addEventListener('click', () => send({ t: 'again' }));
    app.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { ui = { mode: b.dataset.mode || null, pid: null, reserve: 0 }; render(); });
    app.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { ui.pid = b.dataset.pick; render(); });
    app.querySelectorAll('[data-target]').forEach(b => b.onclick = () => { ui.target = b.dataset.target; render(); });
    app.querySelectorAll('[data-res]').forEach(b => b.onclick = () => {
      ui.reserve = Math.max(0, Math.min(5000000, ui.reserve + (+b.dataset.res) * 50000)); render();
    });
    app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => send({ t: 'act', action: b.dataset.go, pid: ui.pid, reserve: ui.reserve, targetId: ui.target }));
    app.querySelectorAll('[data-bid]').forEach(b => b.onclick = () => { send({ t: 'bid', amount: +b.dataset.bid }); navigator.vibrate?.(30); });
  }

  function tick() {
    const bar = document.getElementById('tbar');
    if (bar && S && S.auction) {
      const left = Math.max(0, S.auction.endsAt - (Date.now() + offset));
      bar.style.width = Math.min(100, (left / S.auction.duration) * 100) + '%';
      bar.style.background = left < 3000 ? 'var(--red)' : '';
    }
  }
  setInterval(tick, 200);

  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) joinRoom({ t: 'join', code: saved.code, token: saved.token });
  else renderJoin();
})();
