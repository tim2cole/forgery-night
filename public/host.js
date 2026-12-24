(function () {
  const { card, money, esc } = window.Art;
  const stage = document.getElementById('stage');
  const side = document.getElementById('side');
  // joinUrl: the friendly address people type. qrBase: the most reliable address, used for the QR code.
  let ws, S = null, offset = 0, joinUrl = location.origin, qrBase = location.origin, lastFx = 0, stageKey = '';

  fetch('/api/info').then(r => r.json()).then(info => {
    // On this computer (localhost) or opened by IP on a TV browser: show the nicest address we know.
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname);
    if (local) {
      joinUrl = info.localUrl || info.urls[0] || joinUrl;
      qrBase = info.urls[0] || joinUrl;
    }
    if (S) render(true);
  }).catch(() => {});

  const shortUrl = () => joinUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const qrImg = size => `<img class="qr" width="${size}" height="${size}" alt="Scan to join" src="/api/qr?text=${encodeURIComponent(qrBase + '/?code=' + S.code)}">`;

  // ---------- sound (tiny synth, no files needed) ----------
  let actx = null;
  document.addEventListener('click', () => { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); }, { once: false });
  function tone(freq, dur = 0.12, type = 'triangle', vol = 0.15, when = 0) {
    if (!actx) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    const t = actx.currentTime + when;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
  }
  const SFX = {
    bid: () => { tone(660, .08); tone(990, .1, 'triangle', .12, .06); },
    sold: () => { tone(140, .25, 'square', .2); tone(110, .3, 'square', .2, .18); [523, 659, 784, 1047].forEach((f, i) => tone(f, .2, 'triangle', .12, .45 + i * .1)); },
    unsold: () => { tone(300, .25, 'sawtooth', .08); tone(220, .4, 'sawtooth', .08, .2); },
    appraise: () => [392, 494, 587].forEach((f, i) => tone(f, .18, 'sine', .15, i * .12)),
    inspect: () => [800, 600, 800].forEach((f, i) => tone(f, .1, 'sine', .1, i * .15)),
    auction: () => [262, 330, 392, 523].forEach((f, i) => tone(f, .14, 'triangle', .13, i * .08)),
    news: () => [700, 700, 900].forEach((f, i) => tone(f, .1, 'square', .07, i * .14)),
    end: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, .25, 'triangle', .15, i * .15)),
    start: () => [392, 523, 659].forEach((f, i) => tone(f, .2, 'triangle', .14, i * .1)),
  };

  // ---------- connection ----------
  function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  function connect() {
    const saved = JSON.parse(sessionStorage.getItem('forgery-night-host') || '{}');
    const sock = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?role=host&code=' + encodeURIComponent(saved.code || ''));
    sock.onopen = () => send({ t: 'host', code: saved.code, key: saved.key });
    sock.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'hosted') return sessionStorage.setItem('forgery-night-host', JSON.stringify({ code: m.code, key: m.key }));
      if (m.t === 'host-reset') { sessionStorage.removeItem('forgery-night-host'); return sock.close(); }
      if (m.t !== 'state') return;
      offset = m.now - Date.now();
      const prev = S; S = m;
      if (m.fx && m.fx.seq !== lastFx) {
        if (prev) (SFX[m.fx.kind] || (() => {}))();
        lastFx = m.fx.seq;
      }
      render(false, prev);
    };
    sock.onclose = () => setTimeout(connect, sessionStorage.getItem('forgery-night-host') ? 1500 : 100);
  }

  const P = id => S.players.find(p => p.id === id) || { name: '???', color: '#888' };
  const nameTag = id => `<span style="color:${P(id).color}">${esc(P(id).name)}</span>`;

  // ---------- render ----------
  function render(force, prev) {
    renderSide();
    // Only rebuild the stage when the scene changes, so animations don't restart on every update.
    const key = [S.phase, S.turnId, S.round, S.fx && S.fx.seq, S.players.length, S.players.map(p => p.connected).join(), S.settings.rounds, joinUrl].join('|');
    if (S.phase === 'auction' && prev && prev.phase === 'auction' && !force) return updateAuction(prev);
    if (key === stageKey && !force) return;
    stageKey = key;
    const fn = { lobby: lobby, turn: turn, auction: auction, result: result, end: end }[S.phase];
    stage.innerHTML = fn() + (['turn', 'result'].includes(S.phase) ? '<button class="dark skipbtn" id="skip">Skip ⏭</button>' : '');
    stage.querySelectorAll('[data-rounds]').forEach(b => b.onclick = () => send({ t: 'rounds', rounds: +b.dataset.rounds }));
    stage.querySelector('#start')?.addEventListener('click', () => send({ t: 'start' }));
    stage.querySelector('#again')?.addEventListener('click', () => send({ t: 'again' }));
    stage.querySelector('#skip')?.addEventListener('click', () => send({ t: 'skip' }));
    tick();
  }

  function renderSide() {
    if (S.phase === 'lobby') { side.innerHTML = `<h2 class="logo" style="font-size:42px;margin:10px 0">Forgery<br>Night</h2>${howTo()}`; return; }
    side.innerHTML = `
      <div class="joinbox"><div class="muted">${esc(shortUrl())}</div><div class="code">${S.code}</div>${qrImg(120)}</div>
      <div class="muted" style="text-align:center">${S.phase === 'end' ? 'Final results' : `Round ${S.round} of ${S.settings.rounds}`}</div>
      <div class="plist">${S.players.map(p => `<div class="p ${p.id === S.turnId ? 'turn' : ''} ${p.connected ? '' : 'off'}">
        <span class="dot" style="background:${p.color}"></span>${esc(p.name)}${p.connected ? '' : '<span class="n">offline</span>'}</div>`).join('')}</div>
      <div class="log">${S.log.map(l => `<div>${esc(l)}</div>`).join('')}</div>`;
  }

  function howTo() {
    return `<div class="muted" style="font-size:15px;line-height:1.5">
      <p>Everyone gets <b style="color:var(--ink)">$1.5M</b> and two paintings. Every painting has a <b style="color:var(--ink)">secret value</b>, and some are <b style="color:var(--red)">forgeries</b> worth nothing.</p>
      <p>You only know what <i>your</i> paintings are worth. Bid, bluff, unload your fakes, and hire appraisers to snoop.</p>
      <p>Every auction looks the same. Nobody knows if a painting is fresh from the gallery or a rival quietly unloading a fake.</p>
      <p>Most money + true art value at the end wins.</p></div>`;
  }

  function lobby() {
    const enough = S.players.length >= S.rules.minPlayers;
    return `<div class="center">
      <h1 class="logo huge">Forgery Night<small>THE ART AUCTION OF LIES</small></h1>
      <div class="row" style="gap:64px;margin-top:27px;align-items:center">
        <div>${qrImg(220)}<div class="muted" style="margin-top:6px">Scan with your phone camera</div></div>
        <div>
          <p class="sub" style="margin:0">or go to <b style="color:var(--ink)">${esc(shortUrl())}</b></p>
          <div class="sub">Room code</div>
          <div class="bigcode">${S.code}</div>
        </div>
      </div>
      <div class="lobbyp">${S.players.map(p => `<div style="background:${p.color}">${esc(p.name)}</div>`).join('') || '<span class="sub">Waiting for collectors…</span>'}</div>
      <div class="row roundsel"><span class="sub">Rounds:</span>${[3, 4, 5].map(n => `<button class="${S.settings.rounds === n ? 'on' : 'dark'}" data-rounds="${n}">${n}</button>`).join('')}</div>
      <div style="margin-top:20px"><button id="start" ${enough ? '' : 'disabled'} style="font-size:26px;padding:18px 40px">${enough ? 'Everybody\'s in — Start!' : `Need ${S.rules.minPlayers}+ players`}</button></div>
      <p class="muted" style="margin-top:14px">The first player to join is the VIP and can also start from their phone. Click anywhere to enable sound.</p>
    </div>`;
  }

  function newsBar() {
    if (!S.news) return '';
    return `<div class="newsbar">${S.news.painting ? `<div style="width:120px">${card(S.news.painting, { size: 'sm' })}</div>` : '<div style="font-size:56px">📰</div>'}
      <div><h3>${esc(S.news.title)}</h3><p>${esc(S.news.text)}</p></div></div>`;
  }


  // Largest thumbnail width that fits `count` paintings into a w x h box (TVs can't scroll).
  function fitThumb(count, w, h, extra, max) {
    for (let tw = max; tw > 30; tw -= 4) {
      const cols = Math.max(1, Math.floor((w + 10) / (tw + 10)));
      const rows = Math.ceil(Math.max(count, 1) / cols);
      if (rows * (tw * 220 / 300 + extra + 10) <= h) return tw;
    }
    return 30;
  }

  // Paintings everyone watched sell. Who owns what now stays secret.
  function recentSales() {
    if (!S.sales.length) return '<div class="sales"><div class="muted sub" style="text-align:center;margin-top:40px">No sales yet. Every collection is a secret until the Grand Reveal.</div></div>';
    return `<div class="sales"><div class="muted" style="margin-bottom:10px;font-size:18px;letter-spacing:.2em">RECENT SALES</div><div class="srow2">${S.sales.map(x =>
      card(x.painting, { size: 'sm', caption: `<span class="price">${money(x.amount)} · <span style="color:${P(x.buyerId).color}">${esc(P(x.buyerId).name)}</span></span>` })).join('')}</div></div>`;
  }

  function turn() {
    return `<div style="text-align:center"><div class="sub">Round ${S.round} of ${S.settings.rounds}</div>
      <h1 class="huge serif">${nameTag(S.turnId)}'s turn</h1>
      <div class="sub">A fresh painting from the gallery… or are they quietly selling a fake? 🤔</div></div>
      ${newsBar()}${recentSales()}`;
  }

  function auction() {
    const a = S.auction;
    return `<div class="auction">
      <div>${card(a.painting, { size: 'lg' })}</div>
      <div class="bidbox">
        <div class="sub">Under the hammer <span class="muted">(there may be a secret reserve)</span></div>
        <div class="sub" style="margin-top:27px">${a.highBid ? 'Current bid' : 'Opening bid'}</div>
        <div class="amt" id="amt">${a.highBid ? money(a.highBid) : money(a.minBid)}</div>
        <div class="who" id="who">${a.highBid ? nameTag(a.highBidderId) : '<span class="muted">Bid on your phone!</span>'}</div>
        <div class="timer"><i id="tbar"></i></div>
        <div class="going" id="going"></div>
      </div></div>`;
  }

  function updateAuction(prev) {
    const a = S.auction;
    if (a.bids === prev.auction.bids) return;
    const amt = document.getElementById('amt');
    amt.textContent = money(a.highBid);
    amt.classList.remove('bump'); void amt.offsetWidth; amt.classList.add('bump');
    document.getElementById('who').innerHTML = nameTag(a.highBidderId);
    document.querySelector('.bidbox .sub:nth-child(2)').textContent = 'Current bid';
  }

  function result() {
    const r = S.result;
    let stamp = '';
    if (r.kind === 'sold') stamp = `<div class="stamp real" style="color:var(--gold)">SOLD</div>`;
    if (r.kind === 'unsold') stamp = `<div class="stamp fake">NO SALE</div>`;
    if (r.kind === 'appraise') stamp = r.forgery ? '<div class="stamp fake">FORGERY</div>' : '<div class="stamp real">AUTHENTIC</div>';
    if (r.kind === 'inspect') stamp = '<div class="stamp" style="color:#fff;font-size:80px;border:0;background:none">🔍</div>';
    const art = r.painting ? card(r.painting, { size: 'lg', stamp }) : '';
    return `<div class="auction result">
      <div>${art || '<div style="font-size:160px;text-align:center">😴</div>'}</div>
      <div class="bidbox"><h1 class="huge serif" style="color:var(--gold)">${esc(r.headline)}</h1>
      <p class="sub" style="color:var(--ink)">${esc(r.text)}</p></div></div>`;
  }

  function end() {
    const st = S.final.standings;
    const n = st.length;
    // Reveal from last place up to the winner.
    return `<div class="center" style="justify-content:flex-start">
      <h1 class="huge serif" style="color:var(--gold);font-size:clamp(36px,80px,80px)">The Grand Reveal</h1>
      <div class="standings">${st.map((p, i) => `
        <div class="srow ${i === 0 ? 'win' : ''}" style="animation-delay:${(n - 1 - i) * 2.2 + 0.5}s">
          <div class="rk">${i === 0 ? '🏆' : '#' + (i + 1)}</div>
          <div class="nm" style="color:${p.color}">${esc(p.name)}</div>
          <div class="items">${p.items.map(x => card(x, { size: 'sm', showValue: true }).replace('class="painting sm"', `class="painting sm" style="width:${fitThumb(p.items.length, 640, 640 / n - 24, 0, 120)}px"`)).join('') || '<span class="muted">no art</span>'}</div>
          <div class="tot">${money(p.total)}<small>${money(p.cash)} cash + ${money(p.art)} art</small></div>
        </div>`).join('')}</div>
      <div style="margin-top:20px;opacity:0;animation:reveal .5s ease forwards;animation-delay:${n * 2.2 + 0.5}s"><button id="again" style="font-size:22px">Play Again</button></div>
    </div>`;
  }

  function tick() {
    if (!S || S.phase !== 'auction') return;
    const left = Math.max(0, S.auction.endsAt - (Date.now() + offset));
    const bar = document.getElementById('tbar');
    if (bar) bar.style.width = Math.min(100, (left / S.auction.duration) * 100) + '%';
    const going = document.getElementById('going');
    if (going) going.textContent = left < 1500 ? 'Going twice…' : left < 3200 ? 'Going once…' : '';
  }
  setInterval(tick, 200);

  // Lay out at 1600x900, then scale to fill any screen (TV browsers often report 960x540).
  const canvas = document.querySelector('.host');
  function fit() {
    const k = Math.min(innerWidth / 1600, innerHeight / 900);
    canvas.style.transform = `translate(${(innerWidth - 1600 * k) / 2}px, ${(innerHeight - 900 * k) / 2}px) scale(${k})`;
  }
  addEventListener('resize', fit);
  fit();

  connect();
})();
