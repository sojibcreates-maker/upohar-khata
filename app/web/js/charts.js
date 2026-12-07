/* Pure-SVG animated charts */
(function () {
  'use strict';
  let n = 0;
  const C = {};
  C.PALETTE = ['#C97B84', '#E3A3AA', '#8E5A63', '#F2C5C5', '#D9A06B', '#B9C4D6'];
  // segments: [{v, color}] ; returns donut svg with a sweeping reveal
  C.donut = function (segs, center1, center2) {
    const id = 'dm' + (++n); const tot = segs.reduce(function (a, s) { return a + s.v; }, 0) || 1;
    let off = 0; let arcs = '';
    segs.forEach(function (s) {
      const p = s.v / tot * 100; if (p <= 0) return;
      const gap = segs.filter(function (x) { return x.v > 0; }).length > 1 ? 0.8 : 0;
      arcs += '<circle r="15.9155" cx="21" cy="21" fill="none" stroke="' + s.color + '" stroke-width="5.2" stroke-dasharray="' + Math.max(0, p - gap).toFixed(3) + ' ' + (100 - Math.max(0, p - gap)).toFixed(3) + '" stroke-dashoffset="' + (25 - off).toFixed(3) + '"/>';
      off += p;
    });
    return '<svg class="ch donut" viewBox="0 0 42 42" role="img"><defs><mask id="' + id + '"><circle class="ch-sweep" r="15.9155" cx="21" cy="21" fill="none" stroke="#fff" stroke-width="7" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 21 21)"/></mask></defs>' +
      '<circle r="15.9155" cx="21" cy="21" fill="none" class="ch-track" stroke-width="5.2"/><g mask="url(#' + id + ')">' + arcs + '</g>' +
      '<text x="21" y="20.2" text-anchor="middle" class="ch-c1">' + (center1 || '') + '</text><text x="21" y="25.6" text-anchor="middle" class="ch-c2">' + (center2 || '') + '</text></svg>';
  };
  // items: [{label, v, vl}] vertical bars
  C.bars = function (items) {
    const bid = 'bg' + (++n); const W = 320, H = 170, pad = 22, bw = (W - pad * 2) / items.length; const max = Math.max.apply(null, items.map(function (i) { return i.v; }).concat([1]));
    let g = '';
    [0.25, 0.5, 0.75, 1].forEach(function (k) { const y = H - 34 - (H - 64) * k; g += '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y + '" y2="' + y + '" class="ch-grid"/>'; });
    items.forEach(function (it, i) {
      const h = Math.max(it.v ? 4 : 0, (H - 64) * it.v / max); const x = pad + i * bw + bw * 0.18; const w = bw * 0.64; const y = H - 34 - h;
      g += '<rect class="ch-bar" style="animation-delay:' + (i * 70) + 'ms" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="7" fill="url(#' + bid + ')"/>' +
        '<text class="ch-v" x="' + (x + w / 2).toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle">' + it.vl + '</text>' +
        '<text class="ch-l" x="' + (x + w / 2).toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle">' + it.label + '</text>';
    });
    return '<svg class="ch bars" viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="' + bid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E3A3AA"/><stop offset="1" stop-color="#C97B84"/></linearGradient></defs>' + g + '</svg>';
  };
  // pts: [{x:0..1, y:value}] cumulative line + area; labels: [left,right]
  C.timeline = function (pts, labels, topLabel) {
    const id = 'tl' + (++n); const W = 320, H = 160, L = 14, R = 14, T = 22, B = 30;
    const max = Math.max.apply(null, pts.map(function (p) { return p.y; }).concat([1]));
    const P = pts.map(function (p) { return [L + p.x * (W - L - R), T + (1 - p.y / max) * (H - T - B)]; });
    let d = ''; P.forEach(function (p, i) { d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); });
    const area = d + 'L' + P[P.length - 1][0].toFixed(1) + ' ' + (H - B) + 'L' + P[0][0].toFixed(1) + ' ' + (H - B) + 'Z';
    const dots = P.length <= 40 ? P.map(function (p, i) { return '<circle class="ch-dot" style="animation-delay:' + (300 + i * 900 / P.length).toFixed(0) + 'ms" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6"/>'; }).join('') : '';
    return '<svg class="ch timeline" viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C97B84" stop-opacity=".32"/><stop offset="1" stop-color="#C97B84" stop-opacity="0"/></linearGradient></defs>' +
      '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" class="ch-grid"/>' +
      '<path class="ch-area" d="' + area + '" fill="url(#' + id + ')"/><path class="ch-line" d="' + d + '" pathLength="1" fill="none" stroke="#C97B84" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' + dots +
      '<text class="ch-l" x="' + L + '" y="' + (H - 10) + '">' + (labels[0] || '') + '</text><text class="ch-l" x="' + (W - R) + '" y="' + (H - 10) + '" text-anchor="end">' + (labels[1] || '') + '</text>' +
      '<text class="ch-v" x="' + (W - R) + '" y="14" text-anchor="end">' + (topLabel || '') + '</text></svg>';
  };
  C.spark = function (vals, color) {
    if (vals.length < 2) vals = [0].concat(vals.length ? vals : [0]);
    const W = 120, H = 34; const max = Math.max.apply(null, vals) || 1; const min = Math.min.apply(null, vals);
    const P = vals.map(function (v, i) { return [(i / (vals.length - 1)) * (W - 4) + 2, H - 3 - ((v - min) / ((max - min) || 1)) * (H - 8)]; });
    let d = ''; P.forEach(function (p, i) { d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); });
    const last = P[P.length - 1];
    return '<svg class="ch spark" viewBox="0 0 ' + W + ' ' + H + '"><path class="ch-line" d="' + d + '" pathLength="1" fill="none" stroke="' + (color || '#fff') + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle class="ch-dot" style="animation-delay:900ms" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3" fill="' + (color || '#fff') + '"/></svg>';
  };
  window.Charts = C;
})();
