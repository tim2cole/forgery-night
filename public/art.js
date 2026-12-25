// Procedural paintings. The same seed always draws the same painting on every screen.
(function () {
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const PALETTES = [
    ['#f4e9d8', '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f'],
    ['#fdf0d5', '#c1121f', '#780000', '#003049', '#669bbc'],
    ['#ede0d4', '#ddb892', '#b08968', '#7f5539', '#2f3e46'],
    ['#0b132b', '#1c2541', '#3a506b', '#5bc0be', '#f5f3f4'],
    ['#fefae0', '#283618', '#606c38', '#dda15e', '#bc6c25'],
    ['#fff0f3', '#ffb3c6', '#ff8fab', '#fb6f92', '#2b2d42'],
    ['#f8f9fa', '#212529', '#ffd60a', '#d00000', '#0353a4'],
    ['#f1faee', '#1d3557', '#457b9d', '#a8dadc', '#e63946'],
    ['#10002b', '#5a189a', '#e500a4', '#ff9e00', '#ffd6ff'],
    ['#ecf39e', '#90a955', '#4f772d', '#31572c', '#132a13'],
    ['#f6bd60', '#f7ede2', '#f5cac3', '#84a59d', '#f28482'],
    ['#22223b', '#4a4e69', '#9a8c98', '#c9ada7', '#f2e9e4'],
    ['#fff8e7', '#ee6c4d', '#293241', '#3d5a80', '#98c1d9'],
    ['#f2e8cf', '#386641', '#6a994e', '#a7c957', '#bc4749'],
    ['#03071e', '#6a040f', '#d00000', '#f48c06', '#ffba08'],
    ['#edf6f9', '#006d77', '#83c5be', '#ffddd2', '#e29578'],
    ['#fefee3', '#2c6e49', '#4c956c', '#ffc9b9', '#d68c45'],
    ['#f7f1e3', '#40407a', '#706fd3', '#ff5252', '#33d9b2'],
  ];
  const W = 300, H = 220;
  const f = n => n.toFixed(1);

  const STYLES = {
    landscape(r, pal, id) {
      const [bg, a, b, c, d] = pal;
      let s = `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d}"/><stop offset="1" stop-color="${bg}"/></linearGradient></defs>`;
      s += `<rect width="${W}" height="${H}" fill="url(#${id}s)"/>`;
      s += `<circle cx="${f(40 + r() * 220)}" cy="${f(30 + r() * 50)}" r="${f(14 + r() * 26)}" fill="${a}" opacity=".9"/>`;
      const layers = 3 + Math.floor(r() * 2);
      const cols = [c, b, a, c];
      for (let i = 0; i < layers; i++) {
        const y = 100 + i * (100 / layers) + r() * 15, amp = 8 + r() * 22, fr = 0.008 + r() * 0.02, ph = r() * 7;
        let d2 = `M0 ${H} L0 ${f(y)}`;
        for (let x = 0; x <= W; x += 10) d2 += ` L${x} ${f(y + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 2.7 + ph) * amp * 0.35)}`;
        s += `<path d="${d2} L${W} ${H} Z" fill="${cols[i % cols.length]}" opacity="${f(0.75 + i * 0.08)}"/>`;
      }
      const trees = Math.floor(r() * 5);
      for (let i = 0; i < trees; i++) {
        const x = r() * W, y = 150 + r() * 50, h = 15 + r() * 20;
        s += `<rect x="${f(x - 1.5)}" y="${f(y - h)}" width="3" height="${f(h)}" fill="${b}"/><circle cx="${f(x)}" cy="${f(y - h)}" r="${f(h * 0.45)}" fill="${c}" stroke="${b}" stroke-width="1.5"/>`;
      }
      return s;
    },
    grid(r, pal) {
      let s = `<rect width="${W}" height="${H}" fill="${pal[0]}"/>`;
      const fill = () => (r() < 0.55 ? pal[0] : pal[1 + Math.floor(r() * 4)]);
      (function split(x, y, w, h, d) {
        if (d > 4 || (d > 1 && r() < 0.28) || w < 36 || h < 36) {
          s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill()}" stroke="#151515" stroke-width="5"/>`;
          return;
        }
        if (w > h ? r() < 0.8 : r() < 0.2) { const k = w * (0.25 + r() * 0.5); split(x, y, k, h, d + 1); split(x + k, y, w - k, h, d + 1); }
        else { const k = h * (0.25 + r() * 0.5); split(x, y, w, k, d + 1); split(x, y + k, w, h - k, d + 1); }
      })(0, 0, W, H, 0);
      return s;
    },
    orbs(r, pal, id) {
      let s = `<defs><radialGradient id="${id}r"><stop offset="0" stop-color="${pal[0]}"/><stop offset="1" stop-color="${pal[1]}"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}r)"/>`;
      const n = 7 + Math.floor(r() * 9);
      for (let i = 0; i < n; i++) {
        s += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(12 + r() * 70)}" fill="${pal[1 + Math.floor(r() * 4)]}" opacity="${f(0.45 + r() * 0.45)}" style="mix-blend-mode:multiply"/>`;
      }
      for (let i = 0; i < 3; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(20 + r() * 40)}" fill="none" stroke="${pal[0]}" stroke-width="${f(1 + r() * 3)}"/>`;
      return s;
    },
    waves(r, pal) {
      let s = `<rect width="${W}" height="${H}" fill="${pal[0]}"/>`;
      const bands = 7 + Math.floor(r() * 7), fr = 0.01 + r() * 0.03, amp = 6 + r() * 18, tilt = (r() - 0.5) * 0.4;
      for (let i = 0; i < bands; i++) {
        const y0 = (i / bands) * H * 1.2 - 10, ph = i * (0.3 + r() * 0.8);
        let top = '', bot = '';
        for (let x = 0; x <= W; x += 10) top += ` L${x} ${f(y0 + x * tilt + Math.sin(x * fr + ph) * amp)}`;
        for (let x = W; x >= 0; x -= 10) bot += ` L${x} ${f(y0 + 18 + x * tilt + Math.sin(x * fr + ph + 0.6) * amp)}`;
        s += `<path d="M0 ${f(y0)}${top}${bot} Z" fill="${pal[1 + (i % 4)]}" opacity=".9"/>`;
      }
      return s;
    },
    face(r, pal) {
      const [bg, a, b, c, d] = pal;
      let s = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
      for (let i = 0; i < 4; i++) s += `<rect x="${f(r() * W)}" y="${f(r() * H - 40)}" width="${f(30 + r() * 90)}" height="${f(40 + r() * 120)}" fill="${[a, c, d][i % 3]}" opacity=".35" transform="rotate(${f((r() - 0.5) * 30)} 150 110)"/>`;
      const cx = 120 + r() * 60, cy = 115 + r() * 10, rx = 55 + r() * 15, ry = 72 + r() * 12;
      s += `<path d="M${f(cx - rx - 10)} ${H} Q${f(cx)} ${f(cy + ry - 10)} ${f(cx + rx + 10)} ${H} Z" fill="${b}"/>`;
      s += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${d}"/>`;
      s += `<path d="M${f(cx)} ${f(cy - ry)} A${f(rx)} ${f(ry)} 0 0 0 ${f(cx)} ${f(cy + ry)} Z" fill="${c}" opacity=".55"/>`;
      s += `<path d="M${f(cx - rx - 6)} ${f(cy - 10)} Q${f(cx)} ${f(cy - ry - 45)} ${f(cx + rx + 6)} ${f(cy - 20)} Q${f(cx)} ${f(cy - ry + 10)} ${f(cx - rx - 6)} ${f(cy - 10)} Z" fill="${b}"/>`;
      const e1 = 7 + r() * 8, e2 = 5 + r() * 12;
      s += `<ellipse cx="${f(cx - 22)}" cy="${f(cy - 5)}" rx="${f(e1 * 1.5)}" ry="${f(e1)}" fill="#fff"/><circle cx="${f(cx - 22)}" cy="${f(cy - 5)}" r="${f(e1 * 0.6)}" fill="${b}"/>`;
      s += `<ellipse cx="${f(cx + 24)}" cy="${f(cy - 10 + r() * 10)}" rx="${f(e2 * 1.4)}" ry="${f(e2)}" fill="#fff"/><circle cx="${f(cx + 24)}" cy="${f(cy - 8)}" r="${f(e2 * 0.55)}" fill="${a}"/>`;
      s += `<path d="M${f(cx)} ${f(cy)} L${f(cx - 8 + r() * 4)} ${f(cy + 24)} L${f(cx + 8)} ${f(cy + 22)}" fill="none" stroke="${b}" stroke-width="3"/>`;
      s += `<path d="M${f(cx - 18)} ${f(cy + 40)} Q${f(cx)} ${f(cy + 40 + (r() - 0.4) * 22)} ${f(cx + 20)} ${f(cy + 38)}" fill="none" stroke="${a}" stroke-width="5" stroke-linecap="round"/>`;
      return s;
    },
    bloom(r, pal) {
      const [bg, a, b, c, d] = pal;
      let s = `<rect width="${W}" height="${H}" fill="${bg}"/><rect y="${f(150 + r() * 20)}" width="${W}" height="80" fill="${d}" opacity=".5"/>`;
      const vx = 110 + r() * 80;
      s += `<path d="M${f(vx - 28)} 150 Q${f(vx - 40)} 205 ${f(vx)} 210 Q${f(vx + 40)} 205 ${f(vx + 28)} 150 Z" fill="${b}"/>`;
      const flowers = 3 + Math.floor(r() * 4);
      for (let i = 0; i < flowers; i++) {
        const fx = vx + (r() - 0.5) * 170, fy = 30 + r() * 80, pr = 12 + r() * 16, petals = 5 + Math.floor(r() * 5);
        const col = [a, c, d][Math.floor(r() * 3)];
        s += `<path d="M${f(vx + (r() - 0.5) * 20)} 152 Q${f((vx + fx) / 2)} ${f(fy + 60)} ${f(fx)} ${f(fy)}" fill="none" stroke="${c}" stroke-width="3"/>`;
        for (let k = 0; k < petals; k++) {
          s += `<ellipse cx="${f(fx)}" cy="${f(fy - pr * 0.7)}" rx="${f(pr * 0.45)}" ry="${f(pr * 0.8)}" fill="${col}" opacity=".9" transform="rotate(${f((360 / petals) * k)} ${f(fx)} ${f(fy)})"/>`;
        }
        s += `<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(pr * 0.35)}" fill="${b}"/>`;
      }
      return s;
    },
  };


  // ---- styles added in the second batch of artists ----
  STYLES.seascape = function (r, pal, id) {
    const [bg, a, b, c, d] = pal;
    const hz = 95 + r() * 40;
    let s = `<defs><linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d}"/><stop offset="1" stop-color="${bg}"/></linearGradient></defs>`;
    s += `<rect width="${W}" height="${f(hz)}" fill="url(#${id}k)"/><rect y="${f(hz)}" width="${W}" height="${f(H - hz)}" fill="${b}"/>`;
    const sx = 30 + r() * 240, sr = 12 + r() * 20;
    s += `<circle cx="${f(sx)}" cy="${f(hz - 15 - r() * 40)}" r="${f(sr)}" fill="${a}" opacity=".9"/>`;
    for (let i = 0; i < 3; i++) s += `<ellipse cx="${f(r() * W)}" cy="${f(15 + r() * (hz - 50))}" rx="${f(20 + r() * 35)}" ry="${f(5 + r() * 6)}" fill="#fff" opacity=".45"/>`;
    for (let i = 0; i < 9; i++) {
      const y = hz + 6 + i * ((H - hz) / 9), amp = 2 + i * 0.7, fr = 0.05 + r() * 0.04, ph = r() * 7;
      let d2 = `M0 ${f(y)}`;
      for (let x = 0; x <= W; x += 6) d2 += ` L${x} ${f(y + Math.sin(x * fr + ph) * amp)}`;
      s += `<path d="${d2}" fill="none" stroke="${i % 2 ? c : bg}" stroke-width="${f(1 + i * 0.25)}" opacity=".7"/>`;
    }
    s += `<path d="M${f(sx - 25)} ${f(hz + 4)} L${f(sx + 25)} ${f(hz + 4)} L${f(sx + 1)} ${f(hz + 70)} Z" fill="${a}" opacity=".25"/>`;
    const boats = 1 + Math.floor(r() * 2);
    for (let i = 0; i < boats; i++) {
      const bx = 40 + r() * 220, by = hz + 12 + r() * 40, k = 0.6 + (by - hz) / 60;
      s += `<path d="M${f(bx - 18 * k)} ${f(by)} L${f(bx + 18 * k)} ${f(by)} L${f(bx + 12 * k)} ${f(by + 7 * k)} L${f(bx - 12 * k)} ${f(by + 7 * k)} Z" fill="#1a1a1a"/>`;
      s += `<path d="M${f(bx)} ${f(by - 30 * k)} L${f(bx)} ${f(by - 2)} L${f(bx + 16 * k)} ${f(by - 4)} Z" fill="${bg}" stroke="#1a1a1a" stroke-width="1"/>`;
    }
    return s;
  };

  STYLES.skyline = function (r, pal, id) {
    const [bg, a, b, c, d] = pal;
    let s = `<defs><linearGradient id="${id}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0b1a"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}n)"/>`;
    for (let i = 0; i < 40; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * 110)}" r="${f(0.4 + r() * 1.1)}" fill="#fff" opacity="${f(0.4 + r() * 0.6)}"/>`;
    s += `<circle cx="${f(40 + r() * 220)}" cy="${f(25 + r() * 40)}" r="${f(10 + r() * 10)}" fill="${bg}"/>`;
    for (const layer of [0, 1]) {
      let x = -10;
      while (x < W) {
        const w = 18 + r() * 34, h = (layer ? 50 : 80) + r() * (layer ? 70 : 90);
        const y = H - h;
        s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${layer ? '#111' : b}" opacity="${layer ? 1 : 0.8}"/>`;
        if (layer) for (let wy = y + 6; wy < H - 6; wy += 9) for (let wx = x + 4; wx < x + w - 5; wx += 7) {
          if (r() < 0.45) s += `<rect x="${f(wx)}" y="${f(wy)}" width="3" height="4" fill="${r() < 0.7 ? a : d}" opacity=".9"/>`;
        }
        x += w + (layer ? 2 : -4);
      }
    }
    return s;
  };

  STYLES.stilllife = function (r, pal) {
    const [bg, a, b, c, d] = pal;
    const tableY = 140 + r() * 20;
    let s = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
    s += `<path d="M0 0 L${f(80 + r() * 60)} 0 L${f(40 + r() * 40)} ${f(tableY)} L0 ${f(tableY)} Z" fill="${d}" opacity=".35"/>`;
    s += `<rect y="${f(tableY)}" width="${W}" height="${f(H - tableY)}" fill="${b}"/>`;
    s += `<path d="M${f(20 + r() * 40)} ${f(tableY)} L${f(260 - r() * 40)} ${f(tableY)} L${f(280 - r() * 20)} ${H} L${f(r() * 20)} ${H} Z" fill="${bg}" opacity=".55"/>`;
    const bx = 110 + r() * 80, bw = 130 + r() * 40, rim = tableY - 38;
    // fruit piled in the bowl (drawn first, so the bowl's front edge overlaps them)
    const fruits = 6 + Math.floor(r() * 4);
    for (let i = 0; i < fruits; i++) {
      const row = i < 4 ? 0 : 1;
      const fx = bx - bw / 2 + 22 + r() * (bw - 44), fy = rim - 6 - row * 22 - r() * 12, fr = 15 + r() * 10, col = [a, d, '#e9c46a', '#6a994e', '#c1121f'][Math.floor(r() * 5)];
      s += `<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(fr)}" fill="${col}" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/><circle cx="${f(fx - fr * 0.35)}" cy="${f(fy - fr * 0.35)}" r="${f(fr * 0.25)}" fill="#fff" opacity=".45"/>`;
    }
    s += `<path d="M${f(bx - bw / 2)} ${f(rim)} Q${f(bx)} ${f(tableY + 26)} ${f(bx + bw / 2)} ${f(rim)} Z" fill="${c}" stroke="rgba(0,0,0,.3)" stroke-width="2"/>`;
    // a couple of loose fruit on the table
    for (let i = 0; i < 2; i++) {
      const fx = r() < 0.5 ? bx - bw / 2 - 18 - r() * 20 : bx + bw / 2 + 18 + r() * 20, fy = tableY + 8 + r() * 14, fr = 11 + r() * 6, col = [a, d, '#e9c46a'][Math.floor(r() * 3)];
      s += `<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(fr)}" fill="${col}"/><circle cx="${f(fx - fr * 0.35)}" cy="${f(fy - fr * 0.35)}" r="${f(fr * 0.25)}" fill="#fff" opacity=".45"/>`;
    }
    if (r() < 0.7) {
      const vx = r() < 0.5 ? 34 + r() * 20 : 250 + r() * 20, vh = 70 + r() * 30;
      s += `<path d="M${f(vx - 10)} ${f(tableY)} L${f(vx - 14)} ${f(tableY - vh * 0.6)} Q${f(vx - 8)} ${f(tableY - vh)} ${f(vx - 4)} ${f(tableY - vh - 10)} L${f(vx + 4)} ${f(tableY - vh - 10)} Q${f(vx + 8)} ${f(tableY - vh)} ${f(vx + 14)} ${f(tableY - vh * 0.6)} L${f(vx + 10)} ${f(tableY)} Z" fill="${a}" opacity=".85"/>`;
    }
    return s;
  };

  STYLES.dots = function (r, pal) {
    let s = `<rect width="${W}" height="${H}" fill="${pal[0]}"/>`;
    const cx = r() * W, cy = r() * H, step = 9 + r() * 4;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      const dist = Math.hypot(x - cx, y - cy) / 330;
      const band = Math.floor((dist * 4 + Math.sin(x * 0.03) * 0.4 + r() * 0.35) % 4);
      const rad = step * (0.25 + (1 - Math.min(dist, 1)) * 0.3) * (0.8 + r() * 0.4);
      s += `<circle cx="${f(x + (r() - 0.5) * 3)}" cy="${f(y + (r() - 0.5) * 3)}" r="${f(rad)}" fill="${pal[1 + band]}"/>`;
    }
    return s;
  };

  STYLES.shards = function (r, pal) {
    let s = `<rect width="${W}" height="${H}" fill="${pal[0]}"/>`;
    const pts = [];
    for (let i = 0; i < 16; i++) pts.push([r() * W, r() * H]);
    pts.push([0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [W / 2, H], [0, H / 2], [W, H / 2]);
    for (let i = 0; i < 34; i++) {
      const p1 = pts[Math.floor(r() * pts.length)], p2 = pts[Math.floor(r() * pts.length)], p3 = pts[Math.floor(r() * pts.length)];
      s += `<path d="M${f(p1[0])} ${f(p1[1])} L${f(p2[0])} ${f(p2[1])} L${f(p3[0])} ${f(p3[1])} Z" fill="${pal[1 + Math.floor(r() * 4)]}" opacity="${f(0.35 + r() * 0.5)}" stroke="${pal[0]}" stroke-width="1.5"/>`;
    }
    return s;
  };

  STYLES.strokes = function (r, pal) {
    let s = `<rect width="${W}" height="${H}" fill="${pal[0]}"/>`;
    const n = 14 + Math.floor(r() * 10);
    for (let i = 0; i < n; i++) {
      const x1 = r() * W, y1 = r() * H, ang = (r() - 0.5) * 1.6 + (r() < 0.5 ? 0 : Math.PI / 2), len = 50 + r() * 150;
      const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
      const mx = (x1 + x2) / 2 + (r() - 0.5) * 60, my = (y1 + y2) / 2 + (r() - 0.5) * 60;
      s += `<path d="M${f(x1)} ${f(y1)} Q${f(mx)} ${f(my)} ${f(x2)} ${f(y2)}" fill="none" stroke="${pal[1 + Math.floor(r() * 4)]}" stroke-width="${f(6 + r() * 22)}" stroke-linecap="round" opacity="${f(0.6 + r() * 0.4)}"/>`;
    }
    for (let i = 0; i < 25; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(1 + r() * 3)}" fill="${pal[1 + Math.floor(r() * 4)]}"/>`;
    return s;
  };

  function render(p) {
    const r = mulberry32(p.seed);
    const pal = PALETTES[Math.floor(r() * PALETTES.length)];
    const id = 'a' + p.seed;
    const body = (STYLES[p.style] || STYLES.orbs)(r, pal, id);
    const grain = `<filter id="${id}n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${W}" height="${H}" filter="url(#${id}n)" opacity=".13"/>`;
    return `<svg class="art" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">${body}${grain}</svg>`;
  }

  function money(n) {
    if (!n) return '$0';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    return '$' + Math.round(n / 1000) + 'K';
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // A framed painting card. opts: {size:'sm'|'md'|'lg', showValue, caption}
  function card(p, opts = {}) {
    let stamp = '';
    if (p.verdict === 'forgery' || (opts.showValue && p.forgery)) stamp = '<div class="stamp fake">FORGERY</div>';
    else if (p.verdict === 'authentic') stamp = '<div class="stamp real">AUTHENTIC</div>';
    if (opts.stamp !== undefined) stamp = opts.stamp;
    let val = '';
    if (opts.showValue && p.value !== undefined) val = `<div class="val ${p.forgery ? 'fake' : ''}">${p.forgery ? 'FAKE · $0' : money(p.value)}</div>`;
    return `<figure class="painting ${opts.size || 'md'}" data-pid="${p.id}">
      <div class="frame">${render(p)}${stamp}</div>
      <figcaption><b>${esc(p.title)}</b><span>${esc(p.artist)}</span>${opts.caption || ''}${val}</figcaption>
    </figure>`;
  }

  window.Art = { render, card, money, esc };
})();
