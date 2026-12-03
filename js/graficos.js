// Gráficos SVG sin librerías (funcionan sin conexión)
const COL = ['#0b7a85', '#c59b45', '#7b5b3a', '#8fb8b3', '#b9a58c', '#d9b873'];
function lineas(series, etq) {
  const W = 640, H = 240, l = 34, r = 10, t = 10, b = 26, n = etq.length;
  const mx = Math.max(1, ...series.flatMap(s => s.v)), top = mx <= 4 ? 4 : Math.ceil(mx / 4) * 4;
  const X = i => l + (n > 1 ? i * (W - l - r) / (n - 1) : (W - l - r) / 2), Y = v => H - b - v * (H - t - b) / top;
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = top * k / 4; g += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${v}</text>`; }
  const paso = Math.max(1, Math.ceil(n / 8));
  g += etq.map((e, i) => i % paso ? '' : `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" class="ax">${esc(e)}</text>`).join('');
  g += series.map(s => `<polyline fill="none" stroke="${s.c}" stroke-width="2.2" points="${s.v.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>` +
    s.v.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="${s.c}"><title>${esc(s.n)} · ${esc(etq[i])}: ${v}</title></circle>`).join('')).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${g}</svg><div class="leyenda h">${series.map(s => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join('')}</div>`;
}
function dona(o, centro) {
  const e = Object.entries(o || {}), t = e.reduce((s, x) => s + x[1], 0), r = 54, c = 2 * Math.PI * r;
  let off = 0;
  const arcos = e.map(([k, n], i) => { const len = t ? n / t * c : 0;
    const s = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${COL[i % COL.length]}" stroke-width="20" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(k)}: ${n}</title></circle>`; off += len; return s; });
  return `<div class="dona"><svg viewBox="0 0 140 140" width="140" height="140">${arcos.join('')}<text x="70" y="68" text-anchor="middle" class="dn">${t}</text><text x="70" y="85" text-anchor="middle" class="dl">${esc(centro)}</text></svg>
    <ul class="leyenda">${e.map(([k, n], i) => `<li><i style="background:${COL[i % COL.length]}"></i>${esc(k)} <b>${n}</b></li>`).join('') || '<li class="mute">Sin datos</li>'}</ul></div>`;
}
function barras(o, color, fmt) {
  const e = Object.entries(o || {}).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...e.map(x => x[1]));
  return e.map(([k, n]) => `<div class="hb"><span class="lab">${esc(k)}</span><div class="bar"><i style="width:${n * 100 / mx}%;background:${color || COL[2]}"></i></div><b>${fmt ? fmt(n) : n}</b></div>`).join('') || '<p class="mute">Sin datos en el periodo.</p>';
}
