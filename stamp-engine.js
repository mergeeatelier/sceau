const V = '0.160.0';
let THREE = null, Orbit = null;
async function load() {
  if (!THREE) {
    THREE = await import(`https://esm.sh/three@${V}`);
    Orbit = (await import(`https://esm.sh/three@${V}/examples/jsm/controls/OrbitControls.js`)).OrbitControls;
  }
}
let artSeq = 0;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const lum = (d, i) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;

function bboxAspect(c, invert) {
  const w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const L = lum(d, (y * w + x) * 4);
    if (invert ? L > 0.5 : L < 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return 1;
  return (y1 - y0 + 1) / (x1 - x0 + 1);
}

const FAM = '"Cormorant Garamond", "Noto Serif Thai", serif';
const segG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = s => segG ? [...segG.segment(s)].map(x => x.segment) : [...s];
// lines: [{ text, css, w, by: 'h'|'w'|null, mm, track }]  (mm = glyph height or line width in mm, track = letter spacing in mm)
export function textArtwork(lines, frame = 'double') {
  const g = document.createElement('canvas').getContext('2d');
  const L = (lines || []).map(l => ({ text: graphemes((l.text || '').trim()).slice(0, 20).join(''), css: l.css || FAM, w: l.w || 500, by: l.mm > 0 ? (l.by || 'h') : null, mm: l.mm > 0 ? +l.mm : 0, track: +l.track || 0 })).filter(l => l.text);
  if (!L.length) L.push({ text: 'A', css: FAM, w: 500, by: null, mm: 0, track: 0 });
  let tw = 0; for (const l of L) { g.font = `${l.w} 100px ${l.css}`; tw = Math.max(tw, g.measureText(l.text).width); }
  const pad = frame === 'none' ? 1.25 : 1.6, k = L.length, H0 = 120 * (k + 0.25 * (k - 1));
  const aspect = Math.min(1, Math.max(0.3, (H0 + 120 * (pad - 1)) / (tw + 120 * (pad - 1))));
  return { id: ++artSeq, isText: true, lines: L, text: L.map(l => l.text).join(' / '), frame, full: true, invert: false, aspect };
}
function framePts(cw, ch, inset, ell) {
  const pts = [], a = cw / 2 - inset, b = ch / 2 - inset;
  if (ell) { for (let i = 0; i <= 720; i++) { const th = (i / 720) * Math.PI * 2; pts.push([cw / 2 + a * Math.cos(th), ch / 2 + b * Math.sin(th)]); } }
  else { const c = [[inset, inset], [cw - inset, inset], [cw - inset, ch - inset], [inset, ch - inset], [inset, inset]];
    for (let s = 0; s < 4; s++) for (let i = 0; i < 180; i++) { const u = i / 180; pts.push([c[s][0] + (c[s + 1][0] - c[s][0]) * u, c[s][1] + (c[s + 1][1] - c[s][1]) * u]); } pts.push(c[4]); }
  return pts;
}
function strokePath(g, cw, ch, inset, ell, lw, m) {
  g.lineWidth = lw; g.beginPath();
  if (ell) g.ellipse(cw / 2, ch / 2, cw / 2 - inset, ch / 2 - inset, 0, 0, Math.PI * 2);
  else g.roundRect(inset, inset, cw - 2 * inset, ch - 2 * inset, m * 0.05);
  g.stroke();
}
const INNER = { none: 0.06, fine: 0.1, double: 0.13, beaded: 0.13, wax: 0.17 };
// lay out all lines: manual lines keep their mm size, auto lines share one font size; everything is capped to the inner area
function layoutText(g, cw, ch, art, ell, Wmm) {
  const m = Math.min(cw, ch), inner = m * (INNER[art.frame] ?? 0.06), pxmm = cw / (Wmm || 38);
  const bw = (cw - 2 * inner) * (ell ? 0.74 : 0.86), k = art.lines.length, bh = (ch - 2 * inner) * (k > 1 ? (ell ? 0.62 : 0.72) : (ell ? 0.42 : 0.5));
  const maxW = (cw - 2 * inner) * (ell ? 0.84 : 0.94), maxH = (ch - 2 * inner) * (ell ? 0.74 : 0.88), GAP = 0.3;
  const Ls = art.lines.map(l => {
    g.font = `${l.w} 100px ${l.css}`;
    const mt = g.measureText(l.text), n = graphemes(l.text).length;
    const asc = mt.actualBoundingBoxAscent, desc = mt.actualBoundingBoxDescent, hb = (asc + desc) || 70, tr = l.track * pxmm;
    let fs = null;
    if (l.by === 'h') fs = (l.mm * pxmm * 100) / hb;
    if (l.by === 'w') fs = (Math.max(1, l.mm * pxmm - tr * (n - 1)) * 100) / mt.width;
    return { ...l, tw: mt.width, asc, desc, hb, n, tr, fs };
  });
  const auto = Ls.filter(l => l.fs == null);
  if (auto.length) {
    let s = Infinity;
    for (const l of auto) s = Math.min(s, (Math.max(bw * 0.2, bw - l.tr * (l.n - 1)) * 100) / l.tw);
    const fixed = Ls.filter(l => l.fs != null).reduce((a, l) => a + (l.fs * l.hb) / 100, 0), sumHb = auto.reduce((a, l) => a + l.hb, 0);
    const avail = bh / (1 + GAP * (k - 1) / k) - fixed;
    s = Math.min(s, Math.max(bh * 0.15, avail) * 100 / sumHb);
    for (const l of auto) l.fs = s;
  }
  for (const l of Ls) { const wpx = (l.tw * l.fs) / 100 + l.tr * (l.n - 1); if (wpx > maxW) l.fs *= Math.max(0.05, (maxW - l.tr * (l.n - 1)) / ((l.tw * l.fs) / 100)); }
  const hs = () => Ls.map(l => (l.fs * l.hb) / 100);
  let H = hs(), gap = GAP * (H.reduce((a, v) => a + v, 0) / k), tot = H.reduce((a, v) => a + v, 0) + gap * (k - 1);
  if (tot > maxH) { const f = maxH / tot; for (const l of Ls) l.fs *= f; H = hs(); gap *= f; tot = maxH; }
  for (const l of Ls) { l.hMM = (l.fs * l.hb) / 100 / pxmm; l.wMM = ((l.tw * l.fs) / 100 + l.tr * (l.n - 1)) / pxmm; }
  return { Ls, H, gap, tot, maxWmm: maxW / pxmm, maxHmm: maxH / pxmm };
}
export function textInfo(art, p) {
  if (!art || !art.isText) return null;
  const cw = 900, ch = Math.round((900 * p.H) / p.W), g = document.createElement('canvas').getContext('2d');
  const r = layoutText(g, cw, ch, art, p.shape !== 'rect', p.W);
  return { lines: r.Ls.map(l => ({ hMM: l.hMM, wMM: l.wMM, auto: !l.by })), maxWmm: r.maxWmm, maxHmm: r.maxHmm };
}
function drawLine(g, l, cx, y) {
  g.font = `${l.w} ${l.fs}px ${l.css}`; g.textBaseline = 'alphabetic';
  if (!l.tr) { g.textAlign = 'center'; g.fillText(l.text, cx, y); return; }
  if ('letterSpacing' in g) { g.letterSpacing = l.tr + 'px'; g.textAlign = 'center'; g.fillText(l.text, cx + l.tr / 2, y); g.letterSpacing = '0px'; return; }
  g.textAlign = 'left'; let x = cx - ((l.tw * l.fs) / 100 + l.tr * (l.n - 1)) / 2;
  for (const ch of graphemes(l.text)) { g.fillText(ch, x, y); x += g.measureText(ch).width + l.tr; }
}
function drawText(g, cw, ch, art, ell, Wmm) {
  const m = Math.min(cw, ch);
  g.fillStyle = '#000'; g.strokeStyle = '#000';
  let inner = m * 0.06;
  if (art.frame === 'fine') { strokePath(g, cw, ch, m * 0.06, ell, m * 0.012, m); inner = m * 0.1; }
  if (art.frame === 'double') { strokePath(g, cw, ch, m * 0.05, ell, m * 0.026, m); strokePath(g, cw, ch, m * 0.1, ell, m * 0.009, m); inner = m * 0.13; }
  if (art.frame === 'wax') {
    const outer = framePts(cw, ch, m * 0.035, ell), C = [cw / 2, ch / 2];
    const wob = th => 0.018 * Math.sin(th * 7 + 0.6) + 0.012 * Math.sin(th * 13 + 2.1) + 0.008 * Math.sin(th * 23 + 4.4) - 0.02;
    g.beginPath();
    outer.forEach(([x, y], i) => {
      const th = Math.atan2(y - C[1], x - C[0]), dx = x - C[0], dy = y - C[1], L = Math.hypot(dx, dy) || 1;
      const o = wob(th) * m, X = x + (dx / L) * o, Y = y + (dy / L) * o;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    });
    g.closePath();
    const inr = framePts(cw, ch, m * 0.115, ell);
    g.moveTo(inr[0][0], inr[0][1]); for (let i = inr.length - 1; i >= 0; i--) g.lineTo(inr[i][0], inr[i][1]);
    g.closePath(); g.fill('evenodd');
    strokePath(g, cw, ch, m * 0.15, ell, m * 0.007, m); inner = m * 0.17;
  }
  if (art.frame === 'beaded') {
    const pts = framePts(cw, ch, m * 0.06, ell), r = m * 0.013;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1], n = Math.max(12, Math.round(total / (m * 0.042))), sp = total / n;
    let j = 1;
    for (let k = 0; k < n; k++) {
      const L = k * sp;
      while (j < pts.length - 1 && cum[j] < L) j++;
      const u = (L - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
      const x = pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, y = pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    strokePath(g, cw, ch, m * 0.1, ell, m * 0.008, m); inner = m * 0.13;
  }
  const r = layoutText(g, cw, ch, art, ell, Wmm);
  let y = ch / 2 - r.tot / 2;
  r.Ls.forEach((l, i) => { drawLine(g, l, cw / 2, y + (l.asc * l.fs) / 100); y += r.H[i] + r.gap; });
}

export function artFromDataURL(url, invert) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); res({ id: ++artSeq, canvas: c, full: false, invert: !!invert, aspect: bboxAspect(c, !!invert) }); };
    img.onerror = rej; img.src = url;
  });
}
export function fileArtwork(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      let iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (!iw || !ih) { iw = 1024; ih = 1024; }
      const s = /\.svg$/i.test(file.name) ? 1600 / Math.max(iw, ih) : Math.min(1, 1600 / Math.max(iw, ih));
      const w = Math.max(1, Math.round(iw * s)), h = Math.max(1, Math.round(ih * s));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let sum = 0, cnt = 0;
      for (let x = 0; x < w; x += 2) { sum += lum(d, x * 4) + lum(d, ((h - 1) * w + x) * 4); cnt += 2; }
      for (let y = 0; y < h; y += 2) { sum += lum(d, y * w * 4) + lum(d, (y * w + w - 1) * 4); cnt += 2; }
      URL.revokeObjectURL(url);
      const invert = sum / cnt < 0.5;
      res({ id: ++artSeq, canvas: c, full: false, invert, aspect: bboxAspect(c, invert) });
    };
    img.onerror = rej;
    img.src = url;
  });
}

// STL → top-view relief: rasterise max Z per pixel, then raised areas (well above the dominant floor level) become black artwork
export async function stlArtwork(file) {
  const buf = await file.arrayBuffer(), dv = new DataView(buf);
  let tri;
  const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  if (n && 84 + n * 50 === buf.byteLength) {
    tri = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) tri[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true);
  } else {
    const v = [...new TextDecoder().decode(buf).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap(m => [+m[1], +m[2], +m[3]]);
    tri = new Float32Array(v.length - (v.length % 9)); tri.set(v.slice(0, tri.length));
  }
  if (!tri.length) throw new Error('empty stl');
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < tri.length; i += 3) { const x = tri[i], y = tri[i + 1], z = tri[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const S = 1024, sc = (S - 8) / Math.max(x1 - x0, y1 - y0, 1e-6), W = Math.ceil((x1 - x0) * sc) + 8, H = Math.ceil((y1 - y0) * sc) + 8;
  const Z = new Float32Array(W * H).fill(-Infinity);
  const px = x => (x - x0) * sc + 4, py = y => (y1 - y) * sc + 4;
  for (let i = 0; i < tri.length; i += 9) {
    const ax = px(tri[i]), ay = py(tri[i + 1]), az = tri[i + 2], bx = px(tri[i + 3]), by = py(tri[i + 4]), bz = tri[i + 5], cx = px(tri[i + 6]), cy = py(tri[i + 7]), cz = tri[i + 8];
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue;
    const mx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), Mx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), my = Math.max(0, Math.floor(Math.min(ay, by, cy))), My = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = my; y <= My; y++) for (let x = mx; x <= Mx; x++) {
      const X = x + 0.5, Y = y + 0.5, l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d, l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      const z = l1 * az + l2 * bz + l3 * cz, k = y * W + x; if (z > Z[k]) Z[k] = z;
    }
  }
  const B = 200, hist = new Uint32Array(B), span = Math.max(z1 - z0, 1e-6);
  for (const z of Z) if (z > -Infinity) hist[Math.min(B - 1, Math.floor(((z - z0) / span) * B))]++;
  let floorB = 0; for (let b = 1; b < B; b++) if (hist[b] > hist[floorB]) floorB = b;
  const floor = z0 + ((floorB + 0.5) / B) * span, thr = floor + (z1 - floor) * 0.4, flat = z1 - floor < span * 0.05;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), im = g.createImageData(W, H);
  for (let k = 0; k < W * H; k++) { const z = Z[k], on = z > -Infinity && (flat || z > thr), v = on ? 0 : 255; im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = v; im.data[k * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  return { id: ++artSeq, canvas: c, full: false, invert: false, aspect: bboxAspect(c, false), stl: { w: x1 - x0, h: y1 - y0 } };
}

function blur(a, Nx, Nz, r) {
  r = Math.round(r); if (r < 1) return a;
  const t = new Float32Array(Nx * Nz), o = new Float32Array(Nx * Nz), k = 2 * r + 1;
  const cx = x => (x < 0 ? 0 : x > Nx - 1 ? Nx - 1 : x), cz = z => (z < 0 ? 0 : z > Nz - 1 ? Nz - 1 : z);
  for (let y = 0; y < Nz; y++) {
    let s = 0; const row = y * Nx;
    for (let x = -r; x <= r; x++) s += a[row + cx(x)];
    for (let x = 0; x < Nx; x++) { t[row + x] = s / k; s += a[row + cx(x + r + 1)] - a[row + cx(x - r)]; }
  }
  for (let x = 0; x < Nx; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += t[cz(y) * Nx + x];
    for (let y = 0; y < Nz; y++) { o[y * Nx + x] = s / k; s += t[cz(y + r + 1) * Nx + x] - t[cz(y - r) * Nx + x]; }
  }
  return o;
}

// Supersampled design mask on an Nx×Nz grid (anti-aliased edges)
function mask(art, p, Nx, Nz) {
  const SS = 3, cw = Nx * SS, ch = Nz * SS;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = art.invert ? '#000' : '#fff'; g.fillRect(0, 0, cw, ch);
  const ell = p.shape !== 'rect';
  const f = art.fit ?? (art.full ? (ell ? 0.97 : 0.92) : (ell ? 0.68 : 0.86));
  if (p.inset) { const sx = Math.max(0.5, 1 - (2 * p.inset) / p.W), sz = Math.max(0.5, 1 - (2 * p.inset) / p.H); g.translate(cw / 2, ch / 2); g.scale(sx, sz); g.translate(-cw / 2, -ch / 2); }
  if (art.isText) drawText(g, cw, ch, art, ell, p.W);
  else {
    const w = art.canvas.width, h = art.canvas.height, s = Math.min((cw * f) / w, (ch * f) / h);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(art.canvas, (cw - w * s) / 2, (ch - h * s) / 2, w * s, h * s);
  }
  const d = g.getImageData(0, 0, cw, ch).data;
  const v = new Float32Array(Nx * Nz), n = SS * SS;
  for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) {
    let acc = 0;
    for (let sj = 0; sj < SS; sj++) for (let si = 0; si < SS; si++) {
      const X = i * SS + si, Y = j * SS + sj;
      let x = clamp01((0.62 - lum(d, (Y * cw + X) * 4)) / 0.24);
      if (art.invert) x = 1 - x;
      const ux = (X + 0.5) / cw * 2 - 1, uz = (Y + 0.5) / ch * 2 - 1;
      if (ell && ux * ux + uz * uz > 0.96) x = 0;
      if (p.rim) { const e = ell ? (1 - Math.hypot(ux, uz)) * Math.min(p.W, p.H) / 2 : Math.min((1 - Math.abs(ux)) * p.W, (1 - Math.abs(uz)) * p.H) / 2; if (e < p.rim) x = 0; }
      acc += x;
    }
    v[j * Nx + i] = acc / n;
  }
  if (!art.isText) { const b = blur(blur(v, Nx, Nz, 1), Nx, Nz, 1); for (let k = 0; k < v.length; k++) v[k] = clamp01((b[k] - 0.5) * 2.2 + 0.5); }
  return v;
}

// inside distance (in cells) to the design edge; edge pixels start at their sub-pixel coverage so edges stay smooth
function distIn(v, Nx, Nz, noBorder) {
  const N = Nx * Nz, INF = 1e9, d = new Float32Array(N);
  for (let k = 0; k < N; k++) d[k] = v[k] < 0.5 ? 0 : INF;
  for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) {
    const k = j * Nx + i; if (!d[k]) continue;
    if ((!noBorder && (i === 0 || j === 0 || i === Nx - 1 || j === Nz - 1)) || (i > 0 && !d[k - 1]) || (i < Nx - 1 && !d[k + 1]) || (j > 0 && !d[k - Nx]) || (j < Nz - 1 && !d[k + Nx])) d[k] = Math.max(0.05, v[k] - 0.5);
  }
  const D2 = Math.SQRT2;
  for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) {
    const k = j * Nx + i; if (!d[k]) continue; let m = d[k];
    if (i > 0) m = Math.min(m, d[k - 1] + 1);
    if (j > 0) { m = Math.min(m, d[k - Nx] + 1); if (i > 0) m = Math.min(m, d[k - Nx - 1] + D2); if (i < Nx - 1) m = Math.min(m, d[k - Nx + 1] + D2); }
    d[k] = m;
  }
  for (let j = Nz - 1; j >= 0; j--) for (let i = Nx - 1; i >= 0; i--) {
    const k = j * Nx + i; if (!d[k]) continue; let m = d[k];
    if (i < Nx - 1) m = Math.min(m, d[k + 1] + 1);
    if (j < Nz - 1) { m = Math.min(m, d[k + Nx] + 1); if (i < Nx - 1) m = Math.min(m, d[k + Nx + 1] + D2); if (i > 0) m = Math.min(m, d[k + Nx - 1] + D2); }
    d[k] = m;
  }
  return d;
}
function maxFilter(d, Nx, Nz, rr) {
  const t = new Float32Array(d.length), o = new Float32Array(d.length);
  for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) { let m = 0; for (let x = Math.max(0, i - rr); x <= Math.min(Nx - 1, i + rr); x++) m = Math.max(m, d[j * Nx + x]); t[j * Nx + i] = m; }
  for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) { let m = 0; for (let y = Math.max(0, j - rr); y <= Math.min(Nz - 1, j + rr); y++) m = Math.max(m, t[y * Nx + i]); o[j * Nx + i] = m; }
  return o;
}
// Grow strokes narrower than minW out to minW; wide strokes and counters stay as they are
function thicken(v, Nx, Nz, cell, minW) {
  if (!minW) return v;
  const half = minW / 2 / cell, dIn = distIn(v, Nx, Nz), loc = blur(blur(maxFilter(dIn, Nx, Nz, Math.ceil(half * 2)), Nx, Nz, Math.ceil(half)), Nx, Nz, Math.ceil(half));
  const inv = new Float32Array(v.length); for (let k = 0; k < v.length; k++) inv[k] = 1 - v[k];
  const dOut = distIn(inv, Nx, Nz, true), out = new Float32Array(v.length);
  for (let k = 0; k < v.length; k++) { const grow = half - loc[k]; out[k] = grow > 0 ? Math.max(v[k], clamp01(grow - dOut[k] + 0.5)) : v[k]; }
  const sm = blur(blur(out, Nx, Nz, 1), Nx, Nz, 1);
  for (let k = 0; k < sm.length; k++) { const x = clamp01((sm[k] - 0.5) * 2.2 + 0.5); sm[k] = Math.max(v[k], x); }
  return sm;
}
// Female cavity = male height field (mm) offset by a ball of radius t = paper + clearance,
// shifted so flat areas stay flush: walls clear by ≈t sideways, crown clears by paper. Mouth edge is then rounded.
function cavity(h, Nx, Nz, cell, paper, tol) {
  const t = paper + tol, Ri = Math.ceil(t / cell), offs = [];
  for (let dj = -Ri; dj <= Ri; dj++) for (let di = -Ri; di <= Ri; di++) { const d = Math.hypot(di, dj) * cell; if (d <= t) offs.push(di, dj, Math.sqrt(t * t - d * d) - t); }
  const o = new Float32Array(Nx * Nz);
  for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) {
    let m = 0;
    for (let q = 0; q < offs.length; q += 3) { const x = i + offs[q], y = j + offs[q + 1]; if (x < 0 || y < 0 || x >= Nx || y >= Nz) continue; const v = h[y * Nx + x] + offs[q + 2]; if (v > m) m = v; }
    o[j * Nx + i] = m;
  }
  const b = blur(o, Nx, Nz, Math.max(1, 0.15 / cell));
  for (let k = 0; k < o.length; k++) if (b[k] > o[k]) o[k] = b[k];
  return o;
}
// Draft: the top keeps the design's full width; walls flare outward at the draft angle (thin strokes keep full height).
// A light blur rounds crown and foot as small fillets.
function draft(P, v, Nx, Nz, cell, hmm, deg) {
  if (!deg || hmm <= 0) return P;
  const run = hmm * Math.tan((deg * Math.PI) / 180), inv = new Float32Array(v.length);
  for (let k = 0; k < v.length; k++) inv[k] = 1 - v[k];
  const d = distIn(inv, Nx, Nz, true), out = new Float32Array(P.length);
  // adaptive: local gap width = 2 × local max of the outside distance. Gaps ≥ 2 mm get the full draft,
  // narrower gaps get steeper walls, down to vertical at ≤ 0.5 mm, so dividing walls keep full height.
  const R = Math.max(1, Math.ceil(0.9 / cell)), hg = blur(maxFilter(d, Nx, Nz, R), Nx, Nz, Math.max(1, Math.round(0.2 / cell)));
  for (let k = 0; k < P.length; k++) {
    if (!d[k]) { out[k] = P[k]; continue; }
    const sc = clamp01((2 * hg[k] * cell - 0.5) / 1.5), r = run * sc;
    if (r <= cell * 0.5) { out[k] = P[k]; continue; }
    const x = 1 - clamp01((d[k] * cell) / r); out[k] = Math.max(P[k], x * x * (3 - 2 * x));
  }
  return blur(out, Nx, Nz, Math.max(1, 0.08 / cell));
}
// Blur gives a smooth shoulder, but on strokes narrower than the blur the peak drops below 1.
// Dividing by the local peak of the blurred field brings every stroke centre back to full height.
function profile(v, Nx, Nz, prof, cell) {
  if (prof === 'flat') return v;
  const round = prof === 'round', r = Math.max(1, (round ? 0.18 : 0.32) / cell);
  let b = blur(blur(v, Nx, Nz, r), Nx, Nz, r);
  if (!round) b = blur(b, Nx, Nz, r);
  const m = round ? null : blur(v, Nx, Nz, 1), out = new Float32Array(b.length);
  for (let k = 0; k < b.length; k++) {
    if (b[k] < 0.02 || v[k] < 0.02) continue;
    const n = clamp01(b[k] * 1.15);
    if (round) { const x = clamp01((n - 0.08) / 0.84); out[k] = x * x * (3 - 2 * x); }
    else out[k] = m[k] * Math.pow(clamp01(n * 1.25), 0.55);
  }
  return out;
}
// thinnest stroke width (mm) of the design, from ridge points of the distance field
export function strokeInfo(art, p) {
  if (!art) return null;
  const { Nx, Nz, cell } = grid(p.W, p.H, 440), v = mask(art, p, Nx, Nz), d = distIn(v, Nx, Nz), loc = maxFilter(d, Nx, Nz, 1), ridge = [];
  for (let k = 0; k < d.length; k++) if (d[k] && d[k] >= loc[k] - 1e-3) ridge.push(d[k]);
  if (!ridge.length) return null;
  ridge.sort((a, b) => a - b);
  return { minMM: ridge[Math.floor(ridge.length * 0.03)] * 2 * cell };
}

// thin silhouette line around the overall design outline
function outline(M, Nx, Nz, cell) {
  const r = Math.max(1, 0.7 / cell);
  const D = blur(blur(M, Nx, Nz, r), Nx, Nz, r);
  const S = new Float32Array(D.length);
  for (let k = 0; k < D.length; k++) S[k] = D[k] > 0.1 ? 1 : 0;
  const B = blur(S, Nx, Nz, Math.max(1, 0.12 / cell));
  for (let k = 0; k < B.length; k++) B[k] = clamp01(1 - Math.abs(B[k] - 0.5) * 2.4);
  return B;
}
// ---- mixed relief: dark = raised, mid-grey = sunk, light = flat; regions can be toggled
const clsCache = new Map(), splitCache = new Map();
function sourceCanvas(art, p) {
  if (!art.isText) return { c: art.canvas, inv: art.invert };
  const cw = 900, ch = Math.max(60, Math.round((900 * p.H) / p.W));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
  drawText(g, cw, ch, art, p.shape !== 'rect', p.W);
  return { c, inv: false };
}
function classify(art, p) {
  const key = art.id + '|' + (art.isText ? p.shape + p.W + 'x' + p.H : '');
  if (clsCache.has(key)) return clsCache.get(key);
  const { c, inv } = sourceCanvas(art, p);
  const s = Math.min(1, 420 / Math.max(c.width, c.height));
  const w = Math.max(1, Math.round(c.width * s)), h = Math.max(1, Math.round(c.height * s));
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const g = t.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, n = w * h;
  const Ls = new Float32Array(n), G = new Float32Array(n);
  for (let k = 0; k < n; k++) { let L = lum(d, k * 4); if (inv) L = 1 - L; Ls[k] = L; G[k] = L >= 0.3 && L < 0.8 ? 1 : 0; }
  const Gb = blur(G, w, h, 2), cls = new Uint8Array(n);
  for (let k = 0; k < n; k++) { const L = Ls[k]; cls[k] = L < 0.3 ? 1 : L < 0.8 ? (Gb[k] > 0.5 ? 2 : L < 0.55 ? 1 : 0) : 0; }
  const comp = new Int32Array(n).fill(-1); let nc = 0; const st = [];
  for (let k = 0; k < n; k++) {
    if (!cls[k] || comp[k] >= 0) continue;
    const cc = cls[k]; comp[k] = nc; st.push(k);
    while (st.length) {
      const q = st.pop(), x = q % w, y = (q / w) | 0;
      const nb = [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1];
      for (const r of nb) if (r >= 0 && comp[r] < 0 && cls[r] === cc) { comp[r] = nc; st.push(r); }
    }
    nc++;
  }
  const res = { w, h, cls, comp, src: c, inv };
  clsCache.set(key, res); return res;
}
const togSet = t => new Set(String(t || '').split(',').filter(Boolean).map(Number));
function effCls(C, k, tog) { const c = C.cls[k]; if (!c) return 0; return tog.has(C.comp[k]) ? 3 - c : c; }
function splitArt(art, p, toggles) {
  const C = classify(art, p), key = art.id + '|' + (art.isText ? p.shape + p.W + 'x' + p.H : '') + '|' + (toggles || '');
  if (splitCache.has(key)) return splitCache.get(key);
  const tog = togSet(toggles), src = C.src, W = src.width, H = src.height;
  const g = document.createElement('canvas'); g.width = W; g.height = H;
  const gx = g.getContext('2d', { willReadFrequently: true }); gx.fillStyle = '#fff'; gx.fillRect(0, 0, W, H); gx.drawImage(src, 0, 0);
  const d = gx.getImageData(0, 0, W, H).data;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); return { c, x, im: x.createImageData(W, H) }; };
  const A = mk(), B = mk();
  const look = (X, Y) => {
    const lx = Math.min(C.w - 1, Math.floor((X / W) * C.w)), ly = Math.min(C.h - 1, Math.floor((Y / H) * C.h));
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = lx + dx, y = ly + dy; if (x < 0 || y < 0 || x >= C.w || y >= C.h) continue;
      const k = y * C.w + x; if (C.cls[k]) return k;
    }
    return ly * C.w + lx;
  };
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = (Y * W + X) * 4; let L = lum(d, i); if (C.inv) L = 1 - L;
    let c = 0;
    if (L < 0.8) {
      const k = look(X, Y), lc = C.cls[k];
      c = L < 0.3 ? 1 : lc === 2 ? 2 : L < 0.55 ? 1 : 0;
      if (c && lc && tog.has(C.comp[k])) c = 3 - c;
    }
    const ra = c === 1 ? 0 : 255, sa = c === 2 ? 0 : 255;
    A.im.data[i] = A.im.data[i + 1] = A.im.data[i + 2] = ra; A.im.data[i + 3] = 255;
    B.im.data[i] = B.im.data[i + 1] = B.im.data[i + 2] = sa; B.im.data[i + 3] = 255;
  }
  A.x.putImageData(A.im, 0, 0); B.x.putImageData(B.im, 0, 0);
  const fit = art.isText ? 1 : undefined;
  const res = { raised: { id: 'r' + key, canvas: A.c, full: art.full, invert: false, fit }, sunk: { id: 's' + key, canvas: B.c, full: art.full, invert: false, fit } };
  if (splitCache.size > 12) splitCache.clear();
  splitCache.set(key, res); return res;
}
// Tone layers: cluster the artwork's non-white luminance into distinct tones (overlaps of
// semi-transparent shapes come out as their own tone); thin anti-alias halos are folded into neighbours.
const toneCache = new Map(), toneMaskCache = new Map();
function tones(art, p) {
  const key = art.id + '|' + (art.isText ? p.shape + p.W + 'x' + p.H : '');
  if (toneCache.has(key)) return toneCache.get(key);
  const { c, inv } = sourceCanvas(art, p);
  const s = Math.min(1, 420 / Math.max(c.width, c.height));
  const w = Math.max(1, Math.round(c.width * s)), h = Math.max(1, Math.round(c.height * s));
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const g = t.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, n = w * h, WH = 0.93, B = 240;
  const Ls = new Float32Array(n), hist = new Float32Array(B); let dark = 0;
  for (let k = 0; k < n; k++) { let L = lum(d, k * 4); if (inv) L = 1 - L; Ls[k] = L; if (L < WH) { hist[Math.min(B - 1, Math.floor((L / WH) * B))]++; dark++; } }
  const sm = hist.map((_, i) => (hist[i - 1] || 0) * 0.25 + hist[i] * 0.5 + (hist[i + 1] || 0) * 0.25);
  let peaks = [];
  for (let i = 0; i < B; i++) if (sm[i] >= (sm[i - 1] || 0) && sm[i] > (sm[i + 1] || 0) && sm[i] > dark * 0.004) peaks.push(i);
  // merge peaks closer than ~4/255, keeping the stronger one
  const mp = []; for (const v of peaks) { const q = mp[mp.length - 1]; if (q != null && v - q < 4) { if (sm[v] > sm[q]) mp[mp.length - 1] = v; } else mp.push(v); }
  peaks = mp;
  if (!peaks.length && dark) peaks = [0];
  const PL = peaks.map(i => ((i + 0.5) / B) * WH);
  const lab = new Uint8Array(n);
  for (let k = 0; k < n; k++) { if (Ls[k] >= WH) continue; let bi = 0, bd = 9; PL.forEach((v, i) => { const dd = Math.abs(v - Ls[k]); if (dd < bd) { bd = dd; bi = i; } }); lab[k] = bi + 1; }
  const out = lab.slice(), r = 3, cnt = new Uint16Array(PL.length + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, l = lab[k]; if (!l) continue;
    cnt.fill(0);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) cnt[lab[Y * w + X]]++; }
    let best = 0; for (let i = 1; i < cnt.length; i++) if (i !== l && cnt[i] > cnt[best]) best = i;
    if (best && cnt[l] < 15 && cnt[l] < cnt[best] * 0.5) out[k] = best;
  }
  const share = new Float32Array(PL.length); for (let k = 0; k < n; k++) if (out[k]) share[out[k] - 1]++;
  const res = { w, h, lab: out, src: c, inv, list: PL.map((L, i) => { const v = Math.round(L * 255).toString(16).padStart(2, '0'); return { L, hex: '#' + v + v + v, share: share[i] / Math.max(1, dark) }; }) };
  if (toneCache.size > 8) toneCache.clear();
  toneCache.set(key, res); return res;
}
export function toneInfo(art, p) { return art ? tones(art, p).list : []; }
export function hasGrey(art) { return !art.isText && tones(art, { shape: 'ellipse', W: 38, H: 38 }).list.length > 1; }
// full-resolution black-on-white canvas of the chosen tones, wrapped as artwork for mask()
function toneArt(art, p, ids) {
  const T = tones(art, p), key = art.id + '|' + (art.isText ? p.shape + p.W + 'x' + p.H : '') + '|' + ids.join(',');
  if (toneMaskCache.has(key)) return toneMaskCache.get(key);
  const src = T.src, W = src.width, H = src.height, want = new Set(ids.map(i => i + 1));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, W, H), d = im.data;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = (Y * W + X) * 4; let L = lum(d, i); if (T.inv) L = 1 - L;
    let on = false;
    if (L < 0.93) {
      const lx = Math.min(T.w - 1, Math.floor((X / W) * T.w)), ly = Math.min(T.h - 1, Math.floor((Y / H) * T.h));
      let l = T.lab[ly * T.w + lx];
      if (!l) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = lx + dx, yy = ly + dy; if (xx >= 0 && yy >= 0 && xx < T.w && yy < T.h && T.lab[yy * T.w + xx]) { l = T.lab[yy * T.w + xx]; break; } }
      on = want.has(l);
    }
    const v = on ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const res = { id: 't' + key, canvas: c, full: art.full, invert: false, fit: art.isText ? 1 : undefined };
  if (toneMaskCache.size > 24) toneMaskCache.clear();
  toneMaskCache.set(key, res); return res;
}
export function drawPreview(el, art, p, set, col) {
  const T = tones(art, p);
  el.width = T.w; el.height = T.h;
  const x = el.getContext('2d'), im = x.createImageData(T.w, T.h);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), bg = hex(col.bg), up = hex(col.raised), dn = hex(col.sunk), off = hex(col.off);
  const maxD = Math.max(0.1, ...set.map(s => s.d || 0));
  const cs = [bg, ...T.list.map((_, i) => { const s = set[i] || { m: 'off' }; if (s.m === 'off') return off; const base = s.m === 'up' ? up : dn, a = 0.45 + 0.55 * Math.min(1, (s.d || 0) / maxD); return base.map((v, j) => Math.round(bg[j] + (v - bg[j]) * a)); })];
  for (let k = 0; k < T.lab.length; k++) { const c = cs[T.lab[k]] || bg; im.data[k * 4] = c[0]; im.data[k * 4 + 1] = c[1]; im.data[k * 4 + 2] = c[2]; im.data[k * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
}
export function pickTone(art, p, u, v) {
  const T = tones(art, p), x0 = Math.floor(u * T.w), y0 = Math.floor(v * T.h);
  for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= T.w || y >= T.h) continue;
    const l = T.lab[y * T.w + x]; if (l) return l - 1;
  }
  return -1;
}
function grid(W, H, N) {
  const cell = Math.max(W, H) / (N - 1);
  return { Nx: Math.max(8, Math.round(W / cell) + 1), Nz: Math.max(8, Math.round(H / cell) + 1), cell };
}

export async function createViewer(el) {
  await load();
  const BASE = 6, MARK = 0.3, KR = 3, T = 1.6; let GAP = 4;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:none;cursor:grab';
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 3000);
  camera.position.set(0, 100, 120);
  const controls = new Orbit(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = true; controls.screenSpacePanning = true;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  renderer.domElement.addEventListener('dblclick', () => frame());

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-60, 90, 50); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 400 });
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.3;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.8); rim.position.set(70, 40, -60); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ opacity: 0.13 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -BASE - 0.05; ground.receiveShadow = true; scene.add(ground);

  const faceMat = new THREE.MeshStandardMaterial({ color: '#E8E1D1', roughness: 0.5, metalness: 0.05 });
  const baseMat = new THREE.MeshStandardMaterial({ color: '#A4532F', roughness: 0.6, metalness: 0.02 });
  const backMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02 });
  const magMat = new THREE.MeshStandardMaterial({ color: '#3B3B3F', roughness: 0.3, metalness: 0.85 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: '#A4532F', roughness: 0.5, metalness: 0.02, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  const paperMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const male = new THREE.Group(), female = new THREE.Group(), pivot = new THREE.Group(), sleeve = new THREE.Group();
  pivot.add(female); scene.add(male, pivot, sleeve);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paperMat);
  paper.rotation.x = -Math.PI / 2; scene.add(paper);

  const mkLabel = () => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;transform:translate(0,-50%);pointer-events:none;font:500 11px/1 "IBM Plex Sans Thai",sans-serif;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap';
    el.appendChild(d); return d;
  };
  const lm = mkLabel(), lf = mkLabel();

  function surface(Hm, Nx, Nz, W, H, ell, y0, sy, mirror, down) {
    const pos = new Float32Array(Nx * Nz * 3), sv = new Float32Array(Nx * Nz);
    for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) {
      const k = j * Nx + i;
      let u = (i / (Nx - 1)) * 2 - 1, v = (j / (Nz - 1)) * 2 - 1, h;
      if (ell) {
        // square→disc mapping: grid edge lands exactly on the rim, no folded triangles; height sampled at the mapped point
        const mu = u * Math.sqrt(1 - (v * v) / 2), mv = v * Math.sqrt(1 - (u * u) / 2); u = mu; v = mv;
        const fx = ((u + 1) / 2) * (Nx - 1), fz = ((v + 1) / 2) * (Nz - 1), i0 = Math.min(Nx - 2, Math.floor(fx)), j0 = Math.min(Nz - 2, Math.floor(fz)), tx = fx - i0, tz = fz - j0, a = j0 * Nx + i0;
        h = (Hm[a] * (1 - tx) + Hm[a + 1] * tx) * (1 - tz) + (Hm[a + Nx] * (1 - tx) + Hm[a + Nx + 1] * tx) * tz;
        if (i === 0 || j === 0 || i === Nx - 1 || j === Nz - 1) h = 0;
      } else h = Hm[k];
      sv[k] = h;
      let x = (u / 2) * W, z = (v / 2) * H, y = y0 + h * sy;
      if (mirror === 'x') x = -x;
      if (mirror === 'z') z = -z;
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    }
    const idx = new Uint32Array((Nx - 1) * (Nz - 1) * 6); let o = 0;
    const flip = !!mirror !== down;
    for (let j = 0; j < Nz - 1; j++) for (let i = 0; i < Nx - 1; i++) {
      const a = j * Nx + i, b = a + 1, c = a + Nx, d = c + 1;
      if (!flip) { idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
      else { idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = b; idx[o++] = d; idx[o++] = c; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); g.userData.sv = sv;
    return g;
  }
  function wall(W, H, ell) {
    const segs = ell ? 160 : 4, rr = ell ? W / 2 : (W / 2) * Math.SQRT2;
    const g = new THREE.CylinderGeometry(rr, rr, BASE, segs, 1, true);
    if (!ell) g.rotateY(Math.PI / 4);
    g.scale(1, 1, H / W);
    g.translate(0, -BASE / 2, 0);
    const out = ell ? g : g.toNonIndexed(); out.computeVertexNormals();
    const m = new THREE.Mesh(out, baseMat); m.userData.noRecv = true; return m;
  }
  function back(M, Nx, Nz, W, H, ell, mirror) {
    const g = surface(M, Nx, Nz, W, H, ell, -BASE, MARK, mirror, true);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Nx * Nz * 3), 3));
    g.userData.m = g.userData.sv || M;
    return new THREE.Mesh(g, backMat);
  }
  function tubeX(x0, x1, y, z, ro, ri, mat) {
    const out = [];
    for (const [r, side] of [[ro, THREE.FrontSide], [ri, THREE.BackSide]]) { const g = new THREE.CylinderGeometry(r, r, x1 - x0, 40, 1, true); g.rotateZ(Math.PI / 2); g.translate((x0 + x1) / 2, y, z); out.push(g); }
    for (const [x, s] of [[x0, -1], [x1, 1]]) { const g = new THREE.RingGeometry(ri, ro, 40); g.rotateY(s * Math.PI / 2); g.translate(x, y, z); out.push(g); }
    return out.map(g => new THREE.Mesh(g, mat));
  }
  function boxMesh(xa, xb, ya, yb, za, zb, mat) {
    const g = new THREE.BoxGeometry(xb - xa, yb - ya, Math.abs(zb - za)); g.translate((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2); return new THREE.Mesh(g, mat);
  }
  function buildHinge(W, H, mg, fg) {
    const L = W * 0.6, zh = -H / 2 - GAP, c = 0.3;
    const segs = { male: [[-L / 2, -L / 6 - c], [L / 6 + c, L / 2]], female: [[-L / 6 + c, L / 6 - c]] };
    const leaf = (g, x0, x1, sgn) => {
      const xm = Math.max(Math.abs(x0), Math.abs(x1)), zw = (H / 2) * Math.sqrt(Math.max(0, 1 - (2 * xm / W) ** 2)) - 0.6;
      // top stays below the Ø2.2 pin hole (bottom at -1.1) so the hole is fully round
      g.add(boxMesh(x0, x1, -BASE, -KR * 0.5, sgn * (H / 2), sgn * (-zh + KR * 0.866), baseMat));
      g.add(boxMesh(x0, x1, -BASE, -SUB, sgn * zw, sgn * (H / 2 + 0.01), baseMat));
    };
    for (const [x0, x1] of segs.male) { leaf(mg, x0, x1, -1); mg.add(...tubeX(x0, x1, 0, zh, KR, 1.1, baseMat)); }
    for (const [x0, x1] of segs.female) { leaf(fg, x0, x1, 1); fg.add(...tubeX(x0, x1, 0, -zh, KR, 1.1, baseMat)); }
  }
  function buildSleeve(W, H, ell, paperT) {
    const R0 = ell ? W / 2 + 0.4 : (W / 2 + 0.4) * Math.SQRT2, sz = (H + 0.8) / (W + 0.8), Rt = ell ? R0 + T : R0 + T * Math.SQRT2;
    const [st, len, n] = ell ? [Math.PI * 0.62, Math.PI * 0.76, 80] : [Math.PI * 0.75, Math.PI * 0.5, 1];
    const add = g => sleeve.add(new THREE.Mesh(g, sleeveMat));
    const y0 = -BASE, y1 = paperT + BASE * 0.8, F = 3.5;
    for (const r of [R0, Rt]) {
      const g = new THREE.CylinderGeometry(r, r, y1 - y0, n, 1, true, st, len); g.scale(1, 1, sz); g.translate(0, (y0 + y1) / 2, 0); add(g);
      const f = new THREE.CylinderGeometry(r + F, r, F, n, 1, true, st, len); f.scale(1, 1, sz); f.translate(0, y1 + F / 2, 0); add(f);
    }
    for (const th of [st, st + len]) {
      const s = Math.sin(th), c = Math.cos(th);
      const P4 = [[R0, y0], [Rt, y0], [Rt + F, y1 + F], [R0 + F, y1 + F]].map(([r, y]) => [r * s, y, r * c * sz]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1, 2, 0, 2, 3].flatMap(i => P4[i])), 3));
      g.computeVertexNormals(); add(g);
    }
  }
  function buildMagnet(W, H, md, mt, ell) {
    const RP = md / 2 + 0.15, PD = Math.min(BASE - 1.2, mt + 0.2), RE = RP + 2.2, OFF = RE + 0.4;
    const k = OFF * 0.75;
    const spots = ell
      ? [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map(th => {
          // true outward normal of the ellipse at this edge point; ear sits on it
          const a = W / 2, b = H / 2, ex = a * Math.sin(th), ez = b * Math.cos(th);
          let nx = Math.sin(th) / a, nz = Math.cos(th) / b; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
          return [ex + nx * OFF, ez + nz * OFF, nx, nz];
        })
      : [[-W / 2 - OFF, 0, -1, 0], [W / 2 + OFF, 0, 1, 0]];
    for (const g of [male, female]) for (const [x, z, nx, nz] of spots) {
      const parts = [];
      const ow = new THREE.CylinderGeometry(RE, RE, BASE, 40, 1, true); ow.translate(x, -BASE / 2, z); parts.push(ow);
      const pw = new THREE.CylinderGeometry(RP, RP, PD, 32, 1, true); pw.translate(x, -PD / 2, z); parts.push(pw);
      const top = new THREE.RingGeometry(RP, RE, 40); top.rotateX(-Math.PI / 2); top.translate(x, 0, z); parts.push(top);
      const pb = new THREE.CircleGeometry(RP, 32); pb.rotateX(-Math.PI / 2); pb.translate(x, -PD, z); parts.push(pb);
      const bt = new THREE.CircleGeometry(RE, 40); bt.rotateX(Math.PI / 2); bt.translate(x, -BASE, z); parts.push(bt);
      parts.forEach((p, i) => g.add(new THREE.Mesh(p, i === 1 ? new THREE.MeshStandardMaterial({ color: baseMat.color, roughness: 0.6, side: THREE.BackSide }) : baseMat)));
      if (!ell) { const sg = Math.sign(x), xa = sg * (W / 2 - 0.5), xb = x - sg * (RP + 0.3); g.add(boxMesh(Math.min(xa, xb), Math.max(xa, xb), -BASE, -0.02, -RE, RE, baseMat)); continue; }
      const bl = OFF + 2 - (RP + 0.4); const bx = new THREE.BoxGeometry(5, BASE - SUB, bl); bx.translate(0, -BASE / 2 - SUB / 2, -(RP + 0.4) - bl / 2);
      bx.rotateY(Math.atan2(nx, nz)); bx.translate(x, 0, z);
      g.add(new THREE.Mesh(bx, baseMat));
    }
  }
  // swapped: female carries the inner L stop (hanging down past the paper), male carries the outer L collar
  function buildCorner(W, H, paperT, pos) {
    const [sx, sz] = { fl: [1, 1], fr: [-1, 1], bl: [1, -1], br: [-1, -1] }[pos] || [1, 1];
    const mir = new THREE.Matrix4().makeScale(sx, 1, sz);
    const fixMir = g => { g.applyMatrix4(mir); if (sx * sz < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; } };
    const x0 = -W / 2 - 3, z0 = H / 2 + 3, lx = W * 0.5, lz = H * 0.5, th = 1.6, up = 1.6;
    const c = 0.3, t2 = 1.6, xl2 = x0 - th - c - t2, zf2 = z0 + th + c + t2, top = paperT + BASE;
    const ex = -(W / 2) * 0.7071, ez = (H / 2) * 0.7071, len = Math.hypot(x0 - ex, z0 - ez) + 3;
    const toLocal = new THREE.Matrix4().set(-1, 0, 0, 0, 0, -1, 0, paperT, 0, 0, 1, 0, 0, 0, 0, 1);
    const wbox = (g, xa, xb, ya, yb, za, zb, local) => { const b = new THREE.BoxGeometry(xb - xa, yb - ya, zb - za); b.translate((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2); fixMir(b); if (local) b.applyMatrix4(toLocal); g.add(new THREE.Mesh(b, baseMat)); };
    const bridge = (g, ya, yb, l, local) => { const b = new THREE.BoxGeometry(6, yb - ya, l); b.translate(0, (ya + yb) / 2, l / 2 - 1.5); b.rotateY(Math.atan2(x0 - ex, z0 - ez)); b.translate(ex, 0, ez); fixMir(b); if (local) b.applyMatrix4(toLocal); g.add(new THREE.Mesh(b, baseMat)); };
    // female stop (world coords when closed)
    wbox(female, x0, x0 + lx, paperT, top, H / 2, z0, true);
    wbox(female, x0, -W / 2, paperT, top, z0 - lz, z0, true);
    wbox(female, x0 - th, x0 + lx, paperT - up, top, z0, z0 + th, true);
    wbox(female, x0 - th, x0, paperT - up, top, z0 - lz, z0 + th, true);
    bridge(female, paperT + SUB, top, len - 4.5, true);
    // male collar
    const yt = paperT - up - 0.25;
    wbox(male, xl2, x0 + lx, -BASE, yt, H / 2, zf2, false);
    wbox(male, xl2, -W / 2, -BASE, yt, z0 - lz, zf2, false);
    wbox(male, xl2, x0 + lx, -BASE, paperT + 1.4, z0 + th + c, zf2, false);
    wbox(male, xl2, x0 - th - c, -BASE, paperT + 1.4, z0 - lz, zf2, false);
    bridge(male, -BASE, Math.min(-SUB, yt), len - 2, false);
  }
  const backs = [];
  function recolor() {
    if (!P) return;
    const a = new THREE.Color(P.baseColor), b = new THREE.Color(P.faceColor);
    for (const m of backs) {
      const M = m.geometry.userData.m, col = m.geometry.attributes.color;
      for (let k = 0; k < M.length; k++) { const t = clamp01((M[k] - 0.15) / 0.7); col.setXYZ(k, a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t); }
      col.needsUpdate = true;
    }
  }
  const clear = g => { for (const c of [...g.children]) { g.remove(c); c.traverse(o => o.geometry && o.geometry.dispose()); } };

  let SUB = 2, P = null, geoKey = '', colKey = '', t = 0, tT = 0, frameKey = '', raf = 0, timer = 0;

  const hingeTheta = p => ({ back: 0, left: Math.PI / 2, right: -Math.PI / 2, front: Math.PI })[p.hingeSide] ?? 0;
  const hingeD = p => (Math.abs(Math.sin(hingeTheta(p))) < 0.5 ? p.H : p.W);
  const hingeS = p => (Math.abs(Math.sin(hingeTheta(p))) < 0.5 ? p.W : p.H);
  function rebuild(p, res = 340) {
    const W = p.W, H = p.H, ell = p.shape !== 'rect', hinge = p.mode === 'hinge';
    const th = hinge ? hingeTheta(p) : 0, alongX = Math.abs(Math.sin(th)) < 0.5, fm = hinge ? (alongX ? 'z' : 'x') : 'x';
    const { Nx, Nz, cell } = grid(W, H, res);
    const tol = p.clear ?? 0.15, dg = +p.draftDeg || 0, cav = h => cavity(h, Nx, Nz, cell, p.paper, tol);
    const rim = (dg ? Math.max(p.depth, 0.5) * Math.tan((dg * Math.PI) / 180) : 0) + p.paper + tol + 1.3, pr = { ...p, rim, inset: rim };
    const relief = (art, hmm) => { const v = mask(art, pr, Nx, Nz); return draft(profile(v, Nx, Nz, p.profile, cell), v, Nx, Nz, cell, hmm, dg); };
    const mixed = p.relief === 'mixed', gb = grid(W, H, 260);
    let Hm, F, Hs, Fs, MB;
    let maxUp = 0, maxDn = 0;
    if (mixed) {
      // stacked terraces per side: each distinct height adds one level over the union of tones at least that tall
      const set = (p.tones || []).map((s, i) => ({ ...s, i })).filter(s => s.m !== 'off' && s.d > 0);
      const N = Nx * Nz, side = m => {
        const ts = set.filter(s => s.m === m), hs = [...new Set(ts.map(s => s.d))].sort((a, b) => a - b);
        const Hh = new Float32Array(N); let prev = 0;
        hs.forEach(hv => {
          const P = relief(toneArt(p.art, p, ts.filter(s => s.d >= hv).map(s => s.i)), hv - prev);
          for (let k = 0; k < N; k++) Hh[k] += P[k] * (hv - prev);
          prev = hv;
        });
        return { Hh, Ff: prev > 0 ? cav(Hh) : new Float32Array(N), max: prev };
      };
      const U = side('up'), Dn = side('down');
      Hm = U.Hh; F = U.Ff; Hs = Dn.Hh; Fs = Dn.Ff; maxUp = U.max; maxDn = Dn.max;
      MB = outline(set.length ? mask(toneArt(p.art, p, set.map(s => s.i)), p, gb.Nx, gb.Nz) : new Float32Array(gb.Nx * gb.Nz), gb.Nx, gb.Nz, gb.cell);
    } else {
      Hm = relief(p.art, p.depth); for (let k = 0; k < Hm.length; k++) Hm[k] *= p.depth; F = cav(Hm);
      MB = outline(mask(p.art, p, gb.Nx, gb.Nz), gb.Nx, gb.Nz, gb.cell);
    }
    { // flared walls / cavity must not run past the rim: fade every height field to 0 at the edge
      const fade = new Float32Array(Nx * Nz);
      for (let j = 0; j < Nz; j++) for (let i = 0; i < Nx; i++) {
        const ux = (i / (Nx - 1)) * 2 - 1, uz = (j / (Nz - 1)) * 2 - 1;
        fade[j * Nx + i] = ell ? clamp01((1 - Math.sqrt(ux * ux + uz * uz)) * Math.min(W, H) / 2 / 1.0) : clamp01(Math.min((1 - Math.abs(ux)) * W, (1 - Math.abs(uz)) * H) / 2 / 1.0);
      }
      for (const A of [Hm, F, Hs, Fs]) if (A) for (let k = 0; k < A.length; k++) A[k] *= fade[k];
    }
    clear(male); clear(female); clear(sleeve); backs.length = 0;
    const bm = back(new Float32Array(MB.length), gb.Nx, gb.Nz, W, H, ell, fm), bf = back(p.backMark === false ? new Float32Array(MB.length) : MB, gb.Nx, gb.Nz, W, H, ell, fm);
    backs.push(bm, bf);
    const deb = p.relief === 'deboss', d2 = p.depth2 || 0.5;
    SUB = Math.min(BASE - 1, (mixed ? Math.max(maxUp, maxDn) : p.depth) + tol + 0.5);
    let ms, fs;
    if (mixed) {
      const Cm = new Float32Array(Hm.length), Cf = new Float32Array(Hm.length);
      for (let k = 0; k < Hm.length; k++) { Cm[k] = Hm[k] - Fs[k]; Cf[k] = Hs[k] - F[k]; }
      ms = surface(Cm, Nx, Nz, W, H, ell, 0, 1, null, false); fs = surface(Cf, Nx, Nz, W, H, ell, 0, 1, fm, false);
    } else {
      ms = deb ? surface(F, Nx, Nz, W, H, ell, 0, -1, null, false) : surface(Hm, Nx, Nz, W, H, ell, 0, 1, null, false);
      fs = deb ? surface(Hm, Nx, Nz, W, H, ell, 0, 1, fm, false) : surface(F, Nx, Nz, W, H, ell, 0, -1, fm, false);
    }
    male.add(new THREE.Mesh(ms, faceMat), wall(W, H, ell), bm);
    const fIn = new THREE.Group(); fIn.rotation.y = -th; female.add(fIn);
    fIn.add(new THREE.Mesh(fs, faceMat), wall(W, H, ell), bf);
    if (hinge) { const mh = new THREE.Group(); mh.rotation.y = th; male.add(mh); buildHinge(alongX ? W : H, alongX ? H : W, mh, female); }
    if (p.mode === 'corner') buildCorner(W, H, p.paper, p.cornerPos); else if (p.mode === 'sleeve') buildSleeve(W, H, ell, p.paper); else if (p.mode === 'magnet') buildMagnet(W, H, p.magD || 5, p.magT || 2, ell); 
    for (const g of [male, female]) g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = !m.userData.noRecv; } });
    paper.scale.set(W * 1.6, H * 1.3, 1);
    recolor();
  }
  function frame() {
    if (!P) return;
    const w = el.clientWidth || 1, h = el.clientHeight || 1, asp = w / h, hinge = P.mode === 'hinge', free = !hinge && P.mode !== 'sleeve';
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const th = hingeTheta(P), hd = hingeD(P) / 2 + GAP;
    controls.target.set(hinge ? -Math.sin(th) * hd : 0, hinge || free ? -1 : BASE * 0.4, hinge ? -Math.cos(th) * hd : 0);
    const ext = hinge ? Math.max(hingeS(P), (2 * hingeD(P) + 2 * GAP) * 0.8) : free ? Math.max(P.W * 2.3, P.H) : Math.max(P.W, P.H) * 1.15;
    const need = Math.max((ext * 0.62) / (half * asp), (ext * 0.62) / half) * 1.25;
    const dir = new THREE.Vector3(0, 100, 120).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, need);
    controls.minDistance = Math.max(P.W, P.H) * 1.1; controls.maxDistance = need * 2.5;
  }
  const ease = x => x * x * (3 - 2 * x);
  const wp = new THREE.Vector3();
  function place() {
    if (!P) return;
    const e = ease(t);
    male.position.set(0, 0, 0);
    const hingeLike = P.mode === 'hinge';
    if (!hingeLike && P.mode !== 'sleeve') {
      const off = P.W * 0.64 + (P.mode === 'magnet' ? ((P.magD || 5) / 2 + 2.6) * 2 + 2 : P.mode === 'corner' ? 5 : 0);
      male.position.set(-off * (1 - e), 0, 0);
      pivot.position.set(0, 0, 0); pivot.rotation.set(0, 0, 0);
      female.position.set(off * (1 - e), e * P.paper + Math.sin(Math.PI * e) * P.W * 0.7, 0);
      female.rotation.set(0, 0, Math.PI * e);
    } else if (hingeLike) {
      const th = hingeTheta(P), hd = hingeD(P) / 2 + GAP;
      pivot.position.set(-Math.sin(th) * hd, P.paper / 2, -Math.cos(th) * hd); pivot.rotation.set(-Math.PI * (1 - e), th, 0, 'YXZ');
      female.position.set(0, P.paper / 2, hd); female.rotation.set(Math.PI, 0, 0);
    } else {
      pivot.position.set(0, 0, 0); pivot.rotation.set(0, 0, 0);
      female.position.set(0, P.paper + (1 - e) * (BASE * 1.8 + Math.max(P.W, P.H) * 0.35), 0); female.rotation.set(0, 0, Math.PI);
    }
    { const th = P.mode === 'hinge' ? hingeTheta(P) : 0; paper.position.set(Math.sin(th) * P.W * 0.3, P.paper * 0.5, Math.cos(th) * P.H * 0.45); }
    paperMat.opacity = e > 0.85 ? ((e - 0.85) / 0.15) * 0.92 : 0;
    const w = el.clientWidth, h = el.clientHeight;
    [[lm, male], [lf, female]].forEach(([d, g]) => {
      g.getWorldPosition(wp);
      const v = new THREE.Vector3(wp.x + P.W / 2 + 6, wp.y - BASE / 2, wp.z).project(camera);
      d.style.left = ((v.x + 1) / 2) * w + 'px';
      d.style.top = ((1 - v.y) / 2) * h + 'px';
      d.style.opacity = String(Math.max(0, 1 - e * 3));
    });
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    if (t !== tT) t = Math.abs(tT - t) < 0.02 ? tT : t + Math.sign(tT - t) * 0.02;
    place(); controls.update(); renderer.render(scene, camera);
  }
  const ro = new ResizeObserver(() => {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); frame();
  });
  ro.observe(el);
  loop();

  // geometries of one piece in its own local frame (face up, back at -BASE)
  function collect(group) {
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), parts = [];
    group.traverse(m => {
      if (!m.isMesh || m.userData.noExport) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.deleteAttribute('color');
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); parts.push(g);
    });
    return parts;
  }
  function stl(parts) {
    let count = 0; for (const g of parts) count += g.attributes.position.count / 3;
    const buf = new ArrayBuffer(84 + 50 * count), dv = new DataView(buf);
    dv.setUint32(80, count, true);
    let o = 84;
    const a = new THREE.Vector3(), bb = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), ab = new THREE.Vector3();
    const w3 = v => { dv.setFloat32(o, v.x, true); dv.setFloat32(o + 4, -v.z, true); dv.setFloat32(o + 8, v.y, true); o += 12; };
    for (const g of parts) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); bb.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        n.subVectors(c, bb).cross(ab.subVectors(a, bb)).normalize();
        w3(n); w3(a); w3(bb); w3(c); o += 2;
      }
      g.dispose();
    }
    return new Blob([buf], { type: 'model/stl' });
  }
  // all pieces side by side on one build plate, each resting on the bed
  function plate() {
    const groups = [male, female, ...(sleeve.children.length ? [sleeve] : [])].map(collect).filter(p => p.length);
    let x = 0; const out = [];
    for (const parts of groups) {
      const b = new THREE.Box3(); for (const g of parts) { g.computeBoundingBox(); b.union(g.boundingBox); }
      const cz = (b.min.z + b.max.z) / 2;
      for (const g of parts) { g.translate(x - b.min.x, -b.min.y, -cz); out.push(g); }
      x += b.max.x - b.min.x + 6;
    }
    return out;
  }
  const download = (blob, name) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  };

  return {
    update(p) {
      const first = !P; P = p; GAP = 4;
      const k = [p.art.id, p.shape, p.W, p.H, p.depth, p.profile, p.paper, p.clear, p.draftDeg, p.mode, p.relief, p.magD, p.magT, p.hingeSide, p.cornerPos, p.relief === 'mixed' ? JSON.stringify(p.tones || []) : '', p.backMark].join('|');
      if (k !== geoKey) {
        geoKey = k; clearTimeout(timer);
        if (first) rebuild(p); else timer = setTimeout(() => rebuild(P), 60);
      }
      const fk = p.W + 'x' + p.H + p.mode + p.hingeSide; if (fk !== frameKey) { frameKey = fk; frame(); }
      faceMat.color.set(p.faceColor); baseMat.color.set(p.baseColor); sleeveMat.color.set(p.baseColor);
      const ck = p.faceColor + p.baseColor; if (ck !== colKey) { colKey = ck; recolor(); }
      tT = p.view === 'closed' ? 1 : 0;
      if (p.labels) { lm.textContent = p.labels.male; lf.textContent = p.labels.female; lm.style.color = lf.style.color = p.labels.color; }
    },
    // export at a finer surface grid, then restore the lighter preview mesh
    exportSTL(prefix = 'stamp') { if (!P) return; rebuild(P, 760); download(stl(plate()), `${prefix}.stl`); rebuild(P); },
    snapshot(w = 320, bg = '#ECE7DD') {
      renderer.render(scene, camera);
      const c = renderer.domElement, t = document.createElement('canvas'), s = w / c.width;
      t.width = w; t.height = Math.max(1, Math.round(c.height * s));
      const x = t.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, t.width, t.height); x.drawImage(c, 0, 0, t.width, t.height);
      return t.toDataURL('image/jpeg', 0.8);
    },
    dispose() { cancelAnimationFrame(raf); clearTimeout(timer); ro.disconnect(); renderer.dispose(); el.innerHTML = ''; }
  };
}
