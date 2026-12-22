/* Small SVG chart helpers shared by every page. */
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent, text) => {
  const node = document.createElementNS(NS, tag);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (text != null) node.textContent = text;
  if (parent) parent.append(node);
  return node;
};
const html = (tag, cls, parent, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (parent) parent.append(node);
  return node;
};

let tip;
function hover(node, text) {
  const show = (x, y) => {
    tip ??= html('div', 'tip', document.body);
    tip.hidden = false;
    tip.textContent = text;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14)) + 'px';
    tip.style.top = (y - h - 12 < 8 ? y + 18 : y - h - 12) + 'px';
  };
  const hide = () => { if (tip) tip.hidden = true; };
  node.addEventListener('pointermove', e => show(e.clientX, e.clientY));
  node.addEventListener('pointerdown', e => show(e.clientX, e.clientY));
  node.addEventListener('pointerleave', hide);
}
addEventListener('scroll', () => { if (tip) tip.hidden = true; }, { passive: true });

function frame(host, o) {
  const fig = document.querySelector(host);
  fig.classList.add('chart');
  if (o.title) html('figcaption', '', fig, o.title);
  if (o.sub) html('p', 'sub', fig, o.sub);
  if (o.legend) {
    const box = html('div', 'legend', fig);
    for (const [name, color] of o.legend) {
      const item = html('span', '', box);
      html('i', '', item).style.background = color;
      item.append(name);
    }
  }
  const plot = html('div', 'plot', fig);
  if (o.table) {
    const d = html('details', '', fig);
    html('summary', '', d, 'Show the numbers');
    const t = html('table', '', html('div', 'scroll', d));
    o.table.forEach((r, i) => {
      const tr = html('tr', '', t);
      r.forEach(c => html(i ? 'td' : 'th', '', tr, c));
    });
  }
  return plot;
}
function onWidth(plot, draw) {
  let last = 0;
  const go = () => { const w = plot.clientWidth; if (w && w !== last) { last = w; draw(w); } };
  new ResizeObserver(go).observe(plot);
  go();
}
const textWidth = (() => {
  const c = document.createElement('canvas').getContext('2d');
  return (s, px = 15) => { c.font = `500 ${px}px "Schibsted Grotesk", sans-serif`; return c.measureText(s).width; };
})();

/* Horizontal rows. Each row: {label, bar, ci:[lo,hi], dots:[{v,color}], end, tip}
   Bars start at zero; dots on a row are joined by a thin line. */
function rows(host, o) {
  const plot = frame(host, o), [d0, d1] = o.domain, fmt = o.fmt ?? (v => v);
  const movers = [];
  onWidth(plot, W => {
    plot.replaceChildren(); movers.length = 0;
    const rh = o.rowHeight ?? 30, H = o.rows.length * rh;
    const left = Math.min(Math.max(...o.rows.map(r => textWidth(r.label))) + 16, W * .5);
    const right = Math.max(12, ...o.rows.map(r => r.end ? textWidth(r.end) + 14 : 0));
    const x = v => left + (v - d0) / (d1 - d0) * (W - left - right);
    const svg = el('svg', { height: H + 30, viewBox: `0 0 ${W} ${H + 30}`, role: 'img', 'aria-label': (o.title ?? o.label) + '. Values are in the table below the chart.' }, plot);
    for (const t of o.ticks) {
      el('line', { x1: x(t), x2: x(t), y1: 0, y2: H, style: `stroke:var(${t === 0 && d0 < 0 ? '--ink' : '--line'})` }, svg);
      el('text', { x: x(t), y: H + 21, 'text-anchor': 'middle', 'font-size': 14, class: 'ax' }, svg, fmt(t));
    }
    o.rows.forEach((r, i) => {
      const y = i * rh + rh / 2, g = el('g', { class: 'row' }, svg);
      el('rect', { class: 'hit', x: 0, y: y - rh / 2, width: W, height: rh }, g);
      const lab = el('text', { x: 0, y: y + 5, 'font-size': 15 }, g, r.label);
      if (lab.getComputedTextLength() > left - 8) { lab.setAttribute('textLength', left - 10); lab.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
      const at = [];
      if (r.bar != null) {
        const a = x(Math.max(0, d0)), b = x(r.bar), w = Math.abs(b - a), k = Math.min(4, w), s = b < a ? -1 : 1, h = Math.min(18, rh - 10) / 2;
        el('path', { d: `M${a} ${y - h}H${b - s * k}Q${b} ${y - h} ${b} ${y - h + k}V${y + h - k}Q${b} ${y + h} ${b - s * k} ${y + h}H${a}Z`, style: `fill:${r.color ?? o.color}` }, g);
        at.push(b);
      }
      if (r.dots?.length > 1) el('line', { x1: x(r.dots[0].v), x2: x(r.dots.at(-1).v), y1: y, y2: y, style: 'stroke:var(--mute);stroke-width:2' }, g);
      if (r.ci) { el('line', { x1: x(r.ci[0]), x2: x(r.ci[1]), y1: y, y2: y, style: `stroke:${r.bar != null ? 'var(--ink)' : (r.color ?? 'var(--mute)')};stroke-width:2` }, g); at.push(x(r.ci[1])); }
      for (const p of r.dots ?? []) {
        const c = el('circle', { r: o.r ?? 6, cy: y, style: `fill:${p.color ?? o.color};stroke:var(--bg);stroke-width:2;transform:translateX(${x(p.v)}px)`, class: 'mv' }, g);
        movers.push([c, i, x]);
        at.push(x(p.v));
      }
      if (r.end) el('text', { x: Math.max(...at) + 11, y: y + 5, 'font-size': 15, 'font-weight': 600 }, g, r.end);
      hover(g, r.tip ?? `${r.label}\n${r.end ?? ''}`);
    });
    o.after?.();
  });
  return { move: f => movers.forEach(([c, i, x]) => { const m = f(o.rows[i]); c.style.transform = `translateX(${x(m.v)}px)`; c.style.fill = m.color; }) };
}

/* Line chart. series: [{name,color,points:[[x,y,lo,hi]]}], xLabels in order. */
function lines(host, o) {
  const plot = frame(host, o), [d0, d1] = o.domain, n = o.xLabels.length;
  onWidth(plot, W => {
    plot.replaceChildren();
    const H = 280, L = 44, R = 14, x = i => L + 14 + i * (W - L - R - 28) / (n - 1), y = v => 10 + (d1 - v) / (d1 - d0) * (H - 10);
    const svg = el('svg', { height: H + 50, viewBox: `0 0 ${W} ${H + 50}`, role: 'img', 'aria-label': o.title + '. Values are in the table below the chart.' }, plot);
    for (const t of o.ticks) {
      el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), style: `stroke:var(${t === 0 ? '--ink' : '--line'})` }, svg);
      el('text', { x: L - 8, y: y(t) + 5, 'text-anchor': 'end', 'font-size': 14, class: 'ax' }, svg, o.fmt(t));
    }
    const step = Math.ceil(n * 62 / (W - L));
    o.xLabels.forEach((l, i) => { if (i % step === 0) el('text', { x: x(i), y: H + 24, 'text-anchor': 'middle', 'font-size': 14, class: 'ax' }, svg, l); });
    el('text', { x: L + (W - L - R) / 2, y: H + 46, 'text-anchor': 'middle', 'font-size': 14, class: 'ax' }, svg, o.xTitle);
    for (const s of o.series) {
      for (const p of s.points) if (p[2] != null) el('line', { x1: x(p[0]), x2: x(p[0]), y1: y(p[2]), y2: y(p[3]), style: `stroke:${s.color};stroke-width:2;opacity:.5` }, svg);
      if (s.points.length > 1) el('path', { d: 'M' + s.points.map(p => `${x(p[0])} ${y(p[1])}`).join('L'), style: `fill:none;stroke:${s.color};stroke-width:2;stroke-linejoin:round` }, svg);
      for (const p of s.points) {
        el('circle', { cx: x(p[0]), cy: y(p[1]), r: 5, style: `fill:${s.color};stroke:var(--bg);stroke-width:2` }, svg);
        hover(el('circle', { class: 'hit', cx: x(p[0]), cy: y(p[1]), r: 18 }, svg), p[4]);
      }
    }
  });
}
const signed = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(d);
const HOME = 'var(--home)', AWAY = 'var(--away)', MUTE = 'var(--mute)';

/* Open original charts in a dialog instead of leaving the page. */
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href$=".png"]');
  if (!a) return;
  e.preventDefault();
  const d = html('dialog', 'zoom', document.body), b = html('button', 'btn', d, 'Close');
  const img = html('img', '', html('div', 'scroll', d));
  img.src = a.href; img.alt = a.querySelector('img')?.alt ?? '';
  b.onclick = () => d.close();
  d.onclick = ev => { if (ev.target === d) d.close(); };
  d.onclose = () => d.remove();
  d.showModal();
});

/* Shorthands for the common shapes. data: [label, value, tooltip?] */
const bars = (host, o, data, f = String) => rows(host, { color: HOME, rowHeight: 34, fmt: f, ...o,
  rows: data.map(([label, v, tip]) => ({ label, bar: v, color: o.pick && !o.pick(label) ? MUTE : HOME, end: f(v), tip: tip && `${label}\n${tip}` })), table: [o.head, ...data.map(d => [d[0], f(d[1])])] });
const points = (host, o, data, f = v => v.toFixed(2)) => rows(host, { color: HOME, rowHeight: 34, fmt: v => v.toFixed(1), ...o,
  rows: data.map(([label, v, tip]) => ({ label, dots: [{ v }], end: f(v), tip: tip && `${label}\n${f(v)}\n${tip}` })), table: [o.head, ...data.map(d => [d[0], f(d[1])])] });
const duo = (host, o, data, names, f = v => v.toFixed(2)) => rows(host, { ...o, legend: [[names[0], HOME], [names[1], AWAY]],
  rows: data.map(([label, a, b]) => ({ label, dots: [{ v: a, color: HOME }, { v: b, color: AWAY }], tip: `${label}\n${names[0]} ${f(a)}\n${names[1]} ${f(b)}` })), table: [[o.head, ...names], ...data.map(([l, a, b]) => [l, f(a), f(b)])] });

/* Labelled scatter plot. data: [label, x, y] */
function scatter(host, o, data) {
  const plot = frame(host, { ...o, table: [o.head, ...data.map(([l, x, y]) => [l, o.fx(x), o.fy(y)])] });
  onWidth(plot, W => {
    plot.replaceChildren();
    const H = 340, L = 52, R = 22, x = v => L + (v - o.dx[0]) / (o.dx[1] - o.dx[0]) * (W - L - R), y = v => H - (v - o.dy[0]) / (o.dy[1] - o.dy[0]) * (H - 10);
    const svg = el('svg', { height: H + 50, viewBox: `0 0 ${W} ${H + 50}`, role: 'img', 'aria-label': o.title + '. Values are in the table below the chart.' }, plot);
    for (const t of o.ty) { el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), style: 'stroke:var(--line)' }, svg); el('text', { x: L - 8, y: y(t) + 5, 'text-anchor': 'end', 'font-size': 14, class: 'ax' }, svg, o.fy(t)); }
    for (const t of o.tx) el('text', { x: x(t), y: H + 22, 'text-anchor': 'middle', 'font-size': 14, class: 'ax' }, svg, o.fx(t));
    el('text', { x: L + (W - L - R) / 2, y: H + 45, 'text-anchor': 'middle', 'font-size': 14, class: 'ax' }, svg, o.xTitle);
    for (const [l, a, b] of data) {
      el('circle', { cx: x(a), cy: y(b), r: 7, style: 'fill:var(--home);stroke:var(--bg);stroke-width:2' }, svg);
      if (o.name.includes(l)) el('text', { x: x(a) + (x(a) > W * .75 ? -12 : 12), y: y(b) + 5, 'text-anchor': x(a) > W * .75 ? 'end' : 'start', 'font-size': 14, 'font-weight': 600 }, svg, l);
      hover(el('circle', { class: 'hit', cx: x(a), cy: y(b), r: 16 }, svg), `${l}\n${o.head[1]} ${o.fx(a)}\n${o.head[2]} ${o.fy(b)}`);
    }
  });
}
