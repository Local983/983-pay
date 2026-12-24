// Pay rules from the 2023-2027 agreement plus withholding tax. No page code here, so it can be tested alone.
const Pay = (() => {
  const MIN = 60000;
  const STD = { m: 12900, s: 8600, h: 8600 };           // Pub. 15-T Worksheet 1A line 1g
  const RATES = [0, .10, .12, .22, .24, .32, .35, .37];
  const FED = {                                         // Pub. 15-T annual thresholds, standard schedule
    2026: { m: [0, 19300, 44100, 120100, 230700, 422850, 531750, 788000], s: [0, 7500, 19900, 57900, 113200, 209275, 263725, 648100], h: [0, 15550, 33250, 83000, 121250, 217300, 271750, 656150] },
    2027: { m: [0, 20300, 45900, 124350, 238550, 436950, 549400, 813950], s: [0, 8000, 20800, 60025, 117125, 216325, 272550, 669375], h: [0, 16325, 34575, 85975, 125425, 224625, 280875, 677675] }
  };
  const GA = { rate: .0499, std: { s: 15000, m1: 30000, m2: 15000 }, dep: 5000 };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
  const monday = s => add(s, -((day(s).getDay() + 6) % 7));
  const at = (s, t) => { const d = day(s), [h, m] = t.split(':').map(Number); d.setHours(h, m); return d; };
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const isWork = e => e.type === 'shift' || e.type === 'callin' || e.type === 'wire';

  // Paid minutes of one entry, as timestamps. Lunch comes out 5 hours in (noon on a 7:00 start).
  // With round on, each punch goes to the nearest quarter hour: 1 to 7 minutes back, 8 to 14 forward.
  function minutes(e, round) {
    if (!e.start || !e.end) return [];
    const a = at(e.date, e.start); let b = at(e.date, e.end);
    if (b <= a) b = at(add(e.date, 1), e.end);
    if (round) for (const d of [a, b]) d.setMinutes(Math.floor((d.getMinutes() + 7) / 15) * 15);
    const n = Math.max(0, Math.round((b - a) / MIN)), lunch = Math.min(num(e.lunch), n), ls = Math.min(300, n - lunch), out = [];
    for (let i = 0; i < n; i++) if (i < ls || i >= ls + lunch) out.push(+a + i * MIN);
    return out;
  }

  // Marks daily overtime (over `cap` minutes in the 24 hours from the shift start) and the over-16 rule.
  function markOT(list, cap) {
    let end = 0, used = 0, chain = [];
    const next = t => { const d = new Date(t); d.setDate(d.getDate() + 1); return +d; };
    const close = () => {
      const all = chain.flatMap(s => s.min);
      if (all.some((t, i) => i + 960 < all.length && all[i + 960] - t < 1440 * MIN)) chain.forEach(s => { s.long = true; s.ot = new Set(s.min); });
      chain = [];
    };
    for (const s of list) {
      s.ot = new Set();
      if (!s.min.length) continue;
      if (s.min[0] >= end - 15 * MIN) { end = next(s.min[0]); used = 0; }
      for (const t of s.min) {
        if (t >= end) { end = next(end); used = 0; }
        if (++used > cap) s.ot.add(t);
      }
      const last = chain.at(-1);
      if (last && s.min[0] - last.min.at(-1) >= 480 * MIN) close();
      chain.push(s);
    }
    close();
  }

  // The pay week turns at 10 a.m. Monday for tour workers and 7 a.m. Monday for day workers (Art. X, Sec. 5).
  // So 6 to 10 a.m. of a Monday day shift is paid in the week before. `all` holds the weeks on both sides too.
  // An entry may carry base (the rate of the job picked for its week) and rate (a job picked for that day).
  function gross(p, all, ws) {
    const turn = p.turn || (p.kind === 'day' ? '07:00' : '10:00'), lo = +at(ws, turn), hi = +at(add(ws, 7), turn), last = add(ws, 6);
    const rt = d => p.rateOn ? p.rateOn(d) : num(p.rate), lines = [], warn = [];
    const line = (label, how, amt, cite) => { if (amt) lines.push({ label, how, amt: cents(amt), cite }); };
    const h = n => +n.toFixed(2) + ' h', $ = n => '$' + n.toFixed(Math.abs(n * 100 - Math.round(n * 100)) > .001 ? 4 : 2);
    const entries = all.filter(e => e.date >= ws && e.date <= last), round = p.round !== 'none';
    const near = t => [lo, hi].some(b => t < b && b - t <= 15 * MIN);      // a punch a few minutes early does not split a shift
    const work = all.filter(isWork).map(e => { const min = minutes(e, round), whole = e.type !== 'shift' || near(min[0]), t0 = near(min[0]) ? min[0] + 15 * MIN : min[0]; return { e, min, part: min.filter(t => (whole ? t0 : t) >= lo && (whole ? t0 : t) < hi) }; }).sort((a, b) => (a.min[0] || 0) - (b.min[0] || 0));
    for (let i = 1; i < work.length; i++) if (work[i].min.length && work[i - 1].min.length && work[i].min[0] <= work[i - 1].min.at(-1)) warn.push('Two entries overlap around ' + work[i].e.date + '. Those hours are counted twice until you fix one.');
    // Day workers get daily overtime after 8 hours. 12-hour tour workers get it only after 40 in a week, as their stubs are paid.
    markOT(work.filter(s => s.e.type === 'shift'), 60 * (num(p.otAfter) || (p.kind === 'day' ? 8 : Infinity)));
    const mine = work.filter(s => s.part.length);
    let worked = 0, ot = 0, st = 0, d25 = 0, d40 = 0, back = 0, backPay = 0;
    const byRate = {}, base = {};
    for (const s of mine) {
      const hrs = s.part.length / 60, R = s.e.base ?? rt(s.e.date), own = num(s.e.rate) || R, r = s.e.kept ? Math.max(R, own) : own;
      s.hrs = s.min.length / 60; s.r = r; s.R = R; s.main = s.part.at(-1) === s.min.at(-1);
      if (s.e.type === 'wire') continue;                                    // stands alone, not used in overtime (Art. XI, Sec. 2)
      worked += hrs; st += hrs * r;
      if (s.e.date > last && s.e.type === 'shift') { back += hrs; backPay += hrs * r; } else { byRate[r] = (byRate[r] || 0) + hrs; base[r] ||= r === R; }
      ot += s.e.type === 'shift' ? s.part.filter(t => s.ot.has(t)).length / 60 : hrs;
      const gone = (s.min.length - s.part.length) / 60;
      if (gone && s.e.date <= last) warn.push(h(gone) + ' of the Monday shift is paid in the week before, because the pay week turns at ' + (p.kind === 'day' ? '7' : '10') + ' a.m. Monday (Art. X, Sec. 5).');
      if (s.long && s.main) warn.push('Over 16 hours in 24 on ' + s.e.date + ': all of those hours are at time and one-half (Art. IX, Sec. 4).');
      if (p.kind === 'day') for (const t of s.part) {
        const c = new Date(t), m = c.getHours() * 60 + c.getMinutes();
        if (m >= 930 && m < 1380) d25++; else if (m >= 1380 || m < 420) d40++;
      }
    }
    const hol = entries.filter(e => e.type === 'holiday'), holCount = hol.filter(e => e.sched !== false && !entries.some(x => x.type === 'shift' && x.date === e.date)).length * 8;   // only a scheduled day not worked counts toward 40
    const weekly = Math.max(0, worked + holCount - 40), daily = ot;
    ot = Math.min(worked, Math.max(daily, weekly));   // an hour never counts twice
    const diff = d25 / 60 * .25 + d40 / 60 * .40, reg = worked ? (st + diff) / worked : 0;
    for (const r of Object.keys(byRate).map(Number).sort((a, b) => a - b)) line(base[r] ? 'Hours worked' : 'Hours at another position', h(byRate[r]) + ' × ' + $(r), byRate[r] * r, 'Exhibit A');
    line('Next Monday’s first hours (AUGWWR)', h(back) + ' × ' + $(back ? backPay / back : 0) + ', the position picked for that shift', backPay, 'Art. X, Sec. 5');
    line('Shift differential, 3:30 to 11 p.m.', h(d25 / 60) + ' × $0.25', d25 / 60 * .25, 'Art. XVI, Sec. 3');
    line('Shift differential, 11 p.m. to 7 a.m.', h(d40 / 60) + ' × $0.40', d40 / 60 * .40, 'Art. XVI, Sec. 3');
    line('Overtime, the extra half', h(ot) + ' × half of ' + $(reg), ot * reg / 2, 'Art. IX, Sec. 2');
    for (const s of mine.filter(s => s.main)) {
      if (s.e.type === 'wire') line('Wire or clothing call-in', h(s.hrs) + ', the greater of 5 h straight time or time and one-half', Math.max(5, 1.5 * s.hrs) * s.r, 'Art. XI, Sec. 2');
      else if (s.e.type === 'callin') line('Call-in minimum', 'brings ' + h(s.hrs) + ' up to 4 h straight time', Math.max(0, 4 * s.r - 1.5 * s.hrs * s.r), 'Art. XI, Sec. 1');
       else if (s.e.sent) line('Reporting pay', 'brings ' + h(s.hrs) + ' up to 4 h', Math.max(0, 4 - s.hrs) * s.r, 'Art. XI, Sec. 1');
      if (num(s.e.qc) > 0) { const q = Math.max(2, num(s.e.qc)); line('Quick change', h(q) + ' × ' + $(s.R), q * s.R, 'Art. IX, Sec. 3'); }
      if (s.e.hol) {
        line('Holiday worked premium', h(s.hrs) + ' × ' + num(p.holx) + ' × ' + $(s.R), s.hrs * s.R * num(p.holx), 'Your setting');
        if (!num(p.holx)) warn.push('Holiday worked on ' + s.e.date + ': no holiday premium is added. Set one in Settings if your mill pays it.');
      }
    }
    for (const e of hol) line('Holiday pay' + (e.note ? ', ' + e.note : ''), '8 h × ' + $(rt(e.date)), 8 * rt(e.date), 'Art. XIV, Sec. 2');
    const vac = entries.filter(e => e.type === 'vacation'), days = entries.filter(e => e.type === 'vacday');   // neither counts toward 40
    if (vac.length || days.length) {
      const per = p.kind === 'day' ? 5 : 4, two = num(p.lastGross) * .02, floor = date => p.v1350 === false ? 0 : 43 * rt(date);
      const week = date => Math.max(two, floor(date)), how = date => two >= floor(date) ? '2% of last year’s gross' : '43 h minimum';
      if (vac.length) line('Vacation', vac.length + ' week' + (per === 4 ? ', 48 h off' : '') + ' × ' + how(vac[0].date), vac.length * week(vac[0].date), 'Art. XIII');
      for (const e of days) line('Single vacation day', (per === 4 ? '12 h off, ' : '') + '1/' + per + ' of a week, ' + how(e.date), week(e.date) / per, 'Art. XIII, Sec. 6');
      if (days.length && per === 5) warn.push('A single vacation day is figured as 1/5 of a vacation week for day workers. The contract does not give a daily amount, so check it against your stub.');
      if (!num(p.lastGross)) warn.push('Vacation uses the 43-hour minimum. Add last year’s gross in Settings to test the 2% figure.');
    }
    for (const e of entries) {
      const R = rt(e.date);
      if (e.type === 'funeral') line('Bereavement', h(num(e.hours)) + ' × ' + $(R), num(e.hours) * R, 'Art. XII, Sec. 3');
      if (e.type === 'jury') line('Jury duty difference', h(num(e.hours)) + ' × ' + $(R) + ' less $' + num(e.amt).toFixed(2), Math.max(0, num(e.hours) * R - num(e.amt)), 'Art. XII, Sec. 4');
      if (e.type === 'other') line(e.note || 'Other pay', 'entered by you', num(e.amt), '');
    }
    const own = entries.filter(isWork), len = on => own.reduce((a, e) => a + minutes(e, on).length, 0) / 60, clocked = len(false), paid = len(round);
    return { lines, warn, worked, clocked, paid, wwr: back, wwrRate: back ? backPay / back : 0, ot, straight: worked - ot, daily, weekly, gross: cents(lines.reduce((a, l) => a + l.amt, 0)) };
  }

  // n is how many checks a year: 52 weekly, 26 every two weeks.
  function federal(p, wages, year, n = 52) {
    const f = p.filing || 's', T = FED[year] || FED[year < 2026 ? 2026 : 2027];
    const wage = Math.max(0, wages * n + num(p.w4a) - num(p.w4b) - (p.two ? 0 : STD[f]));
    const lim = T[f].map((x, i) => p.two && i ? (x + STD[f]) / 2 : x);
    let tax = 0;
    lim.forEach((lo, i) => { if (wage > lo) tax += (Math.min(wage, lim[i + 1] ?? Infinity) - lo) * RATES[i]; });
    return cents(Math.max(0, tax / n - num(p.w3) / n) + num(p.w4c));
  }
  // One check can cover several pay weeks. Overtime is already settled week by week in each part; taxes and
  // deductions are figured on the whole check. lag is days from the last week's Monday to payday.
  function settle(p, parts, start) {
    const N = parts.length, yr = 52 / N, sum = k => parts.reduce((a, x) => a + x[k], 0), back = sum('wwr');
    const g = { parts, lines: parts.flatMap(x => x.lines), warn: [...new Set(parts.flatMap(x => x.warn))], wwrRate: back ? parts.reduce((a, x) => a + x.wwr * x.wwrRate, 0) / back : 0 };
    for (const k of ['worked', 'clocked', 'paid', 'wwr', 'ot', 'straight', 'gross']) g[k] = sum(k);
    g.gross = cents(g.gross);
    const payday = add(start, 7 * (N - 1) + (num(p.lag) || 11));
    const first = +payday.slice(8) <= 7 * N, year = +payday.slice(0, 4), ded = [], tax = [];
    let s125 = 0, k = 0;
    // Company-paid life insurance over $50,000 (GL50) is taxed as pay but never paid in cash: in the gross, then back out.
    const cash = g.gross; g.imputed = cash ? cents((p.ded || []).filter(d => d.kind === 'imp').reduce((a, d) => a + num(d.amt), 0)) : 0; g.gross = cents(cash + g.imputed);
    for (const d of p.ded || []) {
      if (d.freq === 'month' && !first) continue;
      const a = cents(Math.min(cash, d.unit === '%' ? cash * num(d.amt) / 100 : num(d.amt)));
      if (!a) continue;
      if (d.kind === 'pre') s125 += a; if (d.kind === 'k') k += a;
      ded.push({ label: d.name || 'Deduction', amt: a });
    }
    const fica = Math.max(0, g.gross - s125), inc = Math.max(0, fica - k);
    tax.push({ label: 'Social Security, 6.2%', amt: cents(fica * .062) }, { label: 'Medicare, 1.45%', amt: cents(fica * .0145) }, { label: 'Federal withholding', amt: p.fedNone ? 0 : federal(p, inc, year, yr) });
    if (p.state !== 'none') tax.push({ label: 'Georgia withholding', amt: cents(Math.max(0, inc * yr - GA.std[p.ga || 's'] - GA.dep * num(p.gadep)) * GA.rate / yr) });
    const out = [...tax, ...ded].reduce((a, x) => a + x.amt, 0);
    return { ...g, tax, ded, payday, net: cents(g.gross - out) };
  }
  const check = (p, ws, all) => settle(p, [gross(p, all, ws)], ws);
  return { check, settle, gross, federal, minutes, isWork, add, monday, iso, day, num, cents };
})();
if (typeof module !== 'undefined') module.exports = Pay;
