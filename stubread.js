// Reads a pay stub photo on the device itself: evens out the light, runs text
// recognition (Tesseract, files in reader/), then turns the words into numbers.
// reader/eng.txt is the English model in base64, because the host does not serve .bin files.
// reader/worker.min.js has one change from tesseract.js 5.1.1: language names use .code, not .data, when starting up.
// Nothing is sent anywhere.
const StubRead = (() => {
  // Divide each pixel by the paper brightness around it, so shadows disappear.
  function clean(src) {
    const k = Math.max(1, Math.min(3, 2600 / src.width)), W = Math.round(src.width * k), H = Math.round(src.height * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
    const im = g.getImageData(0, 0, W, H), d = im.data, B = 40, bw = Math.ceil(W / B), bh = Math.ceil(H / B), bg = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const h = new Uint32Array(256); let n = 0;
      for (let j = y * B; j < Math.min(H, y * B + B); j += 2) for (let i = x * B; i < Math.min(W, x * B + B); i += 2) { const o = (j * W + i) * 4; h[(d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8]++; n++; }
      let v = 255, t = n * .2; while (v > 0 && (t -= h[v]) > 0) v--;
      bg[y * bw + x] = Math.max(v, 40);
    }
    const at = (x, y) => bg[Math.min(bh - 1, Math.max(0, y)) * bw + Math.min(bw - 1, Math.max(0, x))];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = x / B - .5, fy = y / B - .5, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
      const b = (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v, o = (y * W + x) * 4;
      const p = Math.min(1, ((d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8) / b);
      d[o] = d[o + 1] = d[o + 2] = Math.max(0, Math.min(255, (p - .3) / .6 * 255));
    }
    g.putImageData(im, 0, 0); return c;
  }
  // Tilt of the text, which may change down the page when the photo was taken at an angle:
  // try many and keep the one that puts the most words on shared lines.
  function tilt(W, mh, X) {
    const ys = W.map(w => (w.y0 + w.y1) / 2), mid = (Math.min(...ys) + Math.max(...ys)) / 2, half = Math.max(1, Math.max(...ys) - mid), q = mh * .3, F = W.map(w => [(w.x0 + w.x1) / 2 - X, (w.y0 + w.y1) / 2]);
    const score = (a, m) => { const h = new Map(); for (const [x, y] of F) { const v = (y - (a + m * (y - mid) / half) * x) / q, i = Math.floor(v), f = v - i; h.set(i, (h.get(i) || 0) + 1 - f); h.set(i + 1, (h.get(i + 1) || 0) + f); } let t = 0; for (const c of h.values()) t += c * c; return t; };
    let best = [score(0, 0) * 1.02, 0, 0];
    for (let a = -.12; a <= .12; a += .003) for (let m = -.05; m <= .05; m += .005) { const t = score(a, m); if (t > best[0]) best = [t, a, m]; }
    const [, A, M] = best; for (let a = A - .003; a <= A + .003; a += .001) for (let m = M - .005; m <= M + .005; m += .001) { const t = score(a, m); if (t > best[0]) best = [t, a, m]; }
    return y => best[1] + best[2] * (y - mid) / half;
  }
  const NUM = /^[-(+$€£]*\d[\d,.\s]*\d?[-)*%A-Za-z+]{0,2}$/;
  function toNum(t, dec = 2) {
    const neg = /^\W*[-(]|-$|\)$/.test(t); let s = t.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
    if (!s) return null;
    const m = s.match(/^([\d.,]*?)[.,](\d{1,4})$/);
    let v;
    if (m && !(m[2].length === 3 && dec === 2)) v = +(m[1].replace(/\D/g, '') + '.' + m[2]);
    else { s = s.replace(/\D/g, ''); v = s.length > dec ? +(s.slice(0, -dec) + '.' + s.slice(-dec)) : +s; }
    return isFinite(v) ? (neg ? -v : v) : null;
  }
  const HEAD = [['ytd', /^(ytd|y-t-d|yeartodate|year)$/], ['cur', /^(current|period|thisperiod|amount|amt|curr)$/], ['hours', /^(hours|hrs|units|qty|quantity|h(ou)?rs?\/?[ui]nits?)$/], ['rate', /^(rate|payrate)$/]];
  const TAX = [['socialSecurity', /soc(ial)?\W*sec|oasdi|fica(?!.*med)|\bss\b|\bsst\b/i], ['medicare', /medicare|fed\W*med|\bmed\W*ee\b|fica.*med/i], ['state', /georgia|south\s*car|\b(ga|sc)\b.*(with|tax|inc|state)|state.*(tax|with)|^\W*(ga|sc)\W*$/i], ['federal', /fed(eral)?\b.*(with|inc|tax)|^\W*fed(eral)?\W*$|\bfit\b|\bfwt\b/i]];
  // Inside a section headed Taxes, stubs use short codes that mean something else under Deductions (MED, for one).
  const CODE = [['socialSecurity', /^(soc|ss|oasdi|fica)/i], ['medicare', /^med/i], ['federal', /^(fit|fed|fwt)/i], ['state', /^(ga|sc|state|sit)/i]];
  const secOf = t => /time off|accru|leave balance|other amount|employer|company paid/i.test(t) ? 'skip' : /\btax(es)?\b|withholding/i.test(t) ? 'tax' : /deduction/i.test(t) ? 'ded' : /\bnet\b/i.test(t) ? 'net' : /earning/i.test(t) ? 'earn' : '';
  const SKIP = /\b(total|gross|net|taxable|wages|balance|employer|sick|accrued|direct|deposit|checking|savings|account|exemption|allowance)\b/i;
  const r2 = x => Math.round(x * 100) / 100;

  function parse(words) {
    words = words.map(w => ({ ...w, t: w.t.trim() })).filter(w => /[A-Za-z0-9]/.test(w.t)); if (!words.length) return null;
    const X = (Math.min(...words.map(w => w.x0)) + Math.max(...words.map(w => w.x1))) / 2, mh = words.map(w => w.y1 - w.y0).sort((a, b) => a - b)[words.length >> 1];
    words = words.filter(w => w.y1 - w.y0 < mh * 2.5 && w.y1 - w.y0 > mh * .4); const s = tilt(words, mh, X);
    let W = words.map(w => { const cy = (w.y0 + w.y1) / 2, k = s(cy); return { ...w, h: w.y1 - w.y0, y: cy - k * ((w.x0 + w.x1) / 2 - X), l: w.x0 + k * cy, r: w.x1 + k * cy }; });
    W.sort((a, b) => a.y - b.y);
    const rows = [];
    for (const w of W) { const r = rows.at(-1); if (r && w.y - r.y < mh * .7) { r.w.push(w); r.y += (w.y - r.y) / r.w.length; } else rows.push({ y: w.y, w: [w] }); }
    for (const r of rows) {
      r.w.sort((a, b) => a.l - b.l);
      // Cents that came apart from their dollars: "1,234 56" is 1,234.56.
      for (let i = r.w.length - 1; i > 0; i--) { const p = r.w[i - 1], q = r.w[i]; if (/\d[.,]\d{3}$/.test(p.t) && /^\d\d$/.test(q.t) && q.l - p.r < mh * .7) { p.t += '.' + q.t; p.r = q.r; r.w.splice(i, 1); } }
      r.t = r.w.map(w => w.t).join(' '); }

    const out = { periodStart: null, periodEnd: null, payday: null, baseRate: null, straightHours: null, overtimeHours: null, gross: null, net: null, earnings: [], taxes: { federal: null, socialSecurity: null, medicare: null, state: null }, deductions: [], filing: null };
    // Dates: by the words just before each one.
    const D = [];
    for (const r of rows) for (const m of (/\bp[ae]\w{2,4}d\b|date|begin|end/i.test(r.t) ? r.t.replace(/(?<!\d)([01]\d)[\/17l|I]([0-3]\d)[\/17l|I](20\d\d)(?!\d)/g, '$1/$2/$3') : r.t).matchAll(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d\d|\d\d)(?!\d)/g)) {
      const y = +m[3] < 100 ? 2000 + +m[3] : +m[3], mo = +m[1], d = +m[2];
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      D.push({ v: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, b: r.t.slice(0, m.index).toLowerCase().replace(/[\d\/]+/g, '#') });
    }
    // Date headings on one line with the dates on the line below.
    rows.forEach((r, i) => {
      const n = rows[i + 1]; if (!n || !/date|begin|end|period/i.test(r.t) || /\d[\/\-.]\d/.test(r.t)) return;
      const G = []; for (const w of r.w) { const g = G.at(-1); if (g && w.l - g.r < mh * 1.2) { g.r = w.r; g.t += ' ' + w.t; } else G.push({ l: w.l, r: w.r, t: w.t }); }
      for (const w of n.w) { const m = w.t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d\d)$/), g = m && G.map(g => [Math.min(Math.abs(g.l - w.l), Math.abs(g.r - w.r), Math.abs(g.l + g.r - w.l - w.r) / 2), g]).sort((a, b) => a[0] - b[0])[0]; const d = g && g[0] < mh * 5 && D.find(d => d.v === `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` && !/[a-z]/.test(d.b)); if (d) d.b = g[1].t.toLowerCase(); }
    });
    for (const d of D) {
      const b = d.b.split('#').pop().trim().length > 2 ? d.b.split('#').pop() : d.b;
      if (/(pay|check|cheque|advice|deposit)\s*(ment)?\s*(da\s?te|day)|payday/.test(b)) out.payday ??= d.v;
      else if (/begin|start|from/.test(b)) out.periodStart ??= d.v;
      else if (/end|thru|through|\bto\b/.test(b)) out.periodEnd ??= d.v;
      else if (/\bp[ae]\w{2,4}d\b|week/.test(b)) { if (!out.periodStart) out.periodStart = d.v; else out.periodEnd ??= d.v; }
    }

    // Column headings. Each year-to-date heading closes one table, so tables side by side stay apart.
    let tabs = [];
    const nums = (r, a, b) => r.w.filter(w => w.r > a && w.r <= b && NUM.test(w.t) && !/\/|:/.test(w.t));
    const label = (r, a, b) => { const o = []; for (const w of r.w) { if (w.r <= a || w.l >= b) continue; if (/[.,]\d\d/.test(w.t) || (o.length && NUM.test(w.t) && !/[()]/.test(w.t))) break; o.push(w.t); } return o.join(' ').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9)]+$/g, ''); };
    const got = [];
    for (const r of rows) {
      const H = [];
      r.w.forEach((w, i) => { let t = w.t.toLowerCase().replace(/[^a-z\/-]/g, ''); if (t === 'date' && H.at(-1)?.k === 'ytd') { H.at(-1).r = w.r; return; } if (t === 'to' ) return; const k = HEAD.find(h => h[1].test(t)); if (k && !(t === 'period' && !/this|current/i.test(r.w[i - 1]?.t || ''))) { if (k[0] === 'cur' && H.at(-1)?.k === 'cur' && w.l - H.at(-1).r < mh * 2) H.at(-1).r = w.r; else H.push({ k: k[0], l: w.l, r: w.r }); } });
      const y = H.filter(h => h.k === 'ytd'), isHead = H.some(h => h.k === 'cur') || (y.length && H.length > 1);
      if (isHead && !nums(r, -1e9, 1e9).some(w => /[.,]\d\d/.test(w.t) && w.l > H[0].l)) {
        const next = [{ a: -1e9, b: 1e9, cols: [], top: r.y }], split = at => { next.at(-1).b = at; next.push({ a: at, b: 1e9, cols: [], top: r.y }); };
        for (const w of [...H, ...r.w.filter(w => /^(description|deductions?|tax(es)?|earnings|withholdings?|net)$/i.test(w.t)).map(w => ({ k: '', l: w.l, r: w.r }))].sort((x, y) => x.l - y.l)) {
          const c = next.at(-1).cols;
          if (!w.k) { if (c.length) split(w.l - mh); } else { if (c.at(-1)?.k === 'ytd') split(c.at(-1).r + mh * 1.5); next.at(-1).cols.push(w); }
        }
        // A side with only a net-pay box can sit under tables that go on beside it.
        const fresh = next[0]; let part = false;
        if (next.length === 1 && tabs.length > 1 && next[0].cols[0].l > tabs[1].a) { part = true; next[0].a = tabs[1].a; next.unshift(...tabs.slice(0, 1)); }
        else if (next.length === 1 && tabs.length > 1 && Math.max(...next[0].cols.map(c => c.r)) < tabs[1].a) { next[0].b = tabs[1].a; next.push(...tabs.slice(1)); }
        for (const n of next) if (n === fresh || !tabs.includes(n)) n.sec = secOf(label(r, n.a, n.b));
        tabs = next; if (part) r.from = fresh.a; else r.head = true;
      }
      else if (/accrued|available/i.test(r.t) && tabs.length) { tabs = tabs.map((t, i) => i ? t : { ...t, sec: 'skip', cols: [] }); r.head = true; }
      got.push(tabs);
    }
    const pick = (t, L) => { // give each number to the heading it sits under
      const o = {}; for (const w of L) {
        let best = null, bd = 1e9; for (const h of t.cols) { const d = Math.min(Math.abs(w.r - h.r), Math.abs(w.l - h.l), Math.abs(w.l + w.r - h.l - h.r) / 2); if (d < bd) { bd = d; best = h; } }
        if (best && bd < mh * 5 && (!o[best.k] || bd < o[best.k].d)) o[best.k] = { w, d: bd };
      } return o;
    };
    const cur = (o, L) => o.cur ? toNum(o.cur.w.t) : null;
    rows.forEach((r, i) => {
      if (r.head) return;
      // Summary boxes: gross and net named on one line, numbers on the line below.
      if (/gross/i.test(r.t) && /\bnet\b/i.test(r.t) && !nums(r, -1e9, 1e9).length) {
        const dn = rows[i + 1], G = r.w.find(w => /gross/i.test(w.t)), N = r.w.find(w => /^net$/i.test(w.t));
        const near = h => dn && nums(dn, -1e9, 1e9).filter(w => /\d[.,]?\d\d/.test(w.t)).map(w => [Math.min(Math.abs(w.l - h.l), Math.abs(w.r - h.r), Math.abs(w.l + w.r - h.l - h.r) / 2), w]).sort((a, b) => a[0] - b[0])[0]?.[1];
        const g = near(G), n = near(N); if (g && out.gross === null) out.gross = toNum(g.t); if (n && out.net === null) out.net = toNum(n.t); dn && (dn.used = true); return;
      }
      if (r.used) return;
      for (const t of got[i].length ? got[i] : [{ a: -1e9, b: 1e9, cols: [], sec: '' }]) {
        if (t.a >= r.from) continue;
        let name = label(r, t.a, t.b); const L = nums(r, t.a, t.b).filter(w => !name.split(' ').includes(w.t));
        // A long name can wrap above and below its numbers.
        if (!name && L.length) name = [rows[i - 1], rows[i + 1]].filter(q => q && !q.head && Math.abs(q.y - r.y) < mh * 2.6 && !nums(q, t.a, t.b).length).map(q => label(q, t.a, t.b)).join(' ').trim();
 if (!name && L.length && t.sec === 'tax' && !t.done && out.taxes.state === null) name = 'State'; // the shortest code, GA, is the easiest to miss
        if (!L.length || (t.sec !== 'net' && !/[A-Za-z]|401/.test(name))) continue;
        const o = pick(t, L), v = cur(o);
        if (t.sec === 'net' && v && out.net === null) { out.net = Math.abs(v); continue; }
        if (t.sec === 'skip' || t.done || /X{3,}|deposit|^DD[A-Z]{2}\d/i.test(name)) continue;
        if (/^total\b/i.test(name) && (t.sec === 'tax' || t.sec === 'ded')) { t.done = true; continue; }
        if (/gross/i.test(name) && !/tax|adj/i.test(name)) { const g = v ?? toNum(L[0].t); if (out.gross === null && g) out.gross = Math.abs(g); if (t.sec === 'earn') t.sec = ''; continue; }
        if (/\bnet\b\s*(pay|check|amount|wages)?/i.test(name) && !/tax|adj|deposit/i.test(name)) { const n = v ?? toNum(L[0].t); if (out.net === null && n) out.net = Math.abs(n); continue; }
        if (SKIP.test(name) || !t.cols.length) continue;
        const tx = t.sec !== 'earn' && TAX.find(x => x[1].test(name) && !/insur|dental|vision|plan/i.test(name)) || t.sec === 'tax' && CODE.find(x => x[1].test(name));
        // A tax line with only a year-to-date figure means none was taken out this time.
        if (tx) { if (out.taxes[tx[0]] === null) out.taxes[tx[0]] = v !== null ? Math.abs(v) : o.ytd ? 0 : null; continue; }
        const four = L.find(w => /[.,]\d{4}$/.test(w.t)); if (four && !o.rate && t.cols.some(c => c.k === 'hours')) o.rate = { w: four };
        const isE = t.cols.some(c => c.k === 'hours' || c.k === 'rate') && (o.hours || o.rate || (t.sec === 'earn' && v));
        if (isE) {
          let h = o.hours && toNum(o.hours.w.t), q = o.rate && Math.abs(toNum(o.rate.w.t, /[.,]/.test(o.rate.w.t) ? 2 : 4)), a = v;
          if (!h && q && a) { const f = L.map(w => toNum(w.t)).find(x => x && Math.abs(Math.abs(x * q) - Math.abs(a)) < .03 + x * .006); if (f) h = f; } // hours heading not read
          if (a === null && !(h && q)) continue;
          // Hours times rate must match the amount. If one number lost its decimal point, put it back.
          const ok = (x, y, z) => x && y && z && Math.abs(Math.abs(x * y) - Math.abs(z)) < .03 + Math.abs(x) * .006;
          if (h && q && a && !ok(h, q, a)) for (const [x, y, z] of [[h / 10, q, a], [h / 100, q, a], [h, q / 10, a], [h, q / 100, a], [h, q * 10, a], [h, q * 100, a], [h, q, a / 10], [h, q, a / 100], [h, q, a * 10], [h, q, a * 100]]) if (ok(x, y, z)) { h = r2(x); q = Math.round(y * 1e4) / 1e4; a = r2(z); break; }
          out.earnings.push({ name, hours: h ?? null, rate: q || null, amount: a });
        } else if (v) out.deductions.push({ name, amount: Math.abs(v), kind: /401/.test(name) && !/roth|loan|ln/i.test(name) ? 'k' : /med|^den|dent|vis|health|hsa|fsa|insur|pre\W*tax|section 125/i.test(name) && !/life|after/i.test(name) || (/\*/.test(r.t) && !/due/i.test(name)) ? 'pre' : 'post' });
      }
    });
    for (const r of rows) { const m = !/^\W*(ga|georgia|state)\b/i.test(r.t) && r.t.match(/(head of house|married filing sep|single|married)/i); if (m && !out.filing && /fit|fed|filing|marital/i.test(r.t)) out.filing = /head/i.test(m[1]) ? 'h' : /sep|single/i.test(m[1]) ? 's' : 'm'; }
    // A misread digit in one amount: hours times rate gives it back, if that also makes the lines add up to the gross.
    for (const e of out.earnings) if (e.hours && e.rate && out.gross) { const a = r2(e.hours * e.rate), rest = out.earnings.reduce((t, x) => t + (x === e ? a : x.amount || 0), 0); if (Math.abs(a - e.amount) > .02 && Math.abs(rest - out.gross) < .03) e.amount = a; }
    // Hours worked only: vacation and holiday lines are paid hours, not worked ones.
    const E = out.earnings.filter(e => !/^\W*(v[a-z]{1,5}|hol|hph)\b|vac|holiday|sick|jury|bereave|funeral/i.test(e.name)), most = L => L.filter(e => e.rate && e.hours).sort((a, b) => b.hours - a.hours)[0];
    const reg = most(E.filter(e => /reg|straight|\bst\b|base|hourly/i.test(e.name))) || most(E);
    if (reg) out.baseRate = reg.rate;
    const ot = e => /over\s*time|\bo\W?t\b|1\.5|\botp\b|time (and|&) (a|one)/i.test(e.name) || (reg && e.rate && e.rate > reg.rate * 1.4), sum = L => L.length ? r2(L.reduce((a, e) => a + (e.hours || 0), 0)) : null;
    out.straightHours = sum(E.filter(e => e.hours && !ot(e))); out.overtimeHours = sum(E.filter(e => e.hours && ot(e)));
    return out;
  }

  let engine = null;
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no({ code: 'reader_missing' }); }; document.head.append(s); });
  async function start() {
    // The one-page build carries the reader files inside the page, gzipped, as <script type="text/plain" id="reader/...">.
    if (document.readyState === 'loading') await new Promise(ok => document.addEventListener('DOMContentLoaded', ok));
    const packed = f => document.getElementById('reader/' + f), unpack = f => new Response(new Blob([Uint8Array.from(atob(packed(f).textContent.trim()), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip')));
    const urls = {}; for (const f of ['tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js']) if (packed(f)) urls[f] = URL.createObjectURL(new Blob([await unpack(f).text()], { type: 'text/javascript' })) + '#.js';
    const at = f => urls[f] || new URL('reader/' + f, document.baseURI).href;
    if (!window.Tesseract) await load(at('tesseract.min.js'));
    const inside = packed('eng.txt'), r = inside ? null : await fetch(at('eng.txt')); if (r && !r.ok) throw { code: 'reader_missing' };
    const eng = inside ? new Uint8Array(await unpack('eng.txt').arrayBuffer()) : Uint8Array.from(atob((await r.text()).trim()), c => c.charCodeAt(0));
    const w = await Tesseract.createWorker([{ code: 'eng', data: eng }], 1, { workerPath: at('worker.min.js'), corePath: at('tesseract-core-simd-lstm.wasm.js'), workerBlobURL: false, cacheMethod: 'none', gzip: false, errorHandler() {} });
    await w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1', user_defined_dpi: '200' });
    return w;
  }
  const words = async c => { const { data } = await engine.recognize(clean(c), {}, { blocks: true, text: false, hocr: false, tsv: false }), P = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)); return P.flatMap(l => l.words.map(w => ({ t: w.text, ...w.bbox }))); };
  async function read(canvases) {
    try { engine = engine || await start(); } catch (e) { throw e?.code ? e : { code: 'reader_missing' }; }
    const all = []; for (const c of canvases) { all.push(parse(await words(c))); }
    // More than one photo: keep the first value found, and put the lists together.
    return all.filter(Boolean).reduce((a, b) => { if (!a) return b; for (const k in b) if (Array.isArray(b[k])) a[k].push(...b[k]); else if (k === 'taxes') for (const t in b.taxes) a.taxes[t] ??= b.taxes[t]; else a[k] ??= b[k]; return a; }, null);
  }
  const stop = () => { engine?.terminate(); engine = null; };
  return { read, stop, parse, words: async c => { engine = engine || await start(); return words(c); }, clean };
})();
