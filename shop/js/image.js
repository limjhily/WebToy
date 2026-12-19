/* image.js — 사진 줄이기, 탁자 배경 지우기(누끼), 옷 색상 뽑기. 전부 브라우저 안에서 처리합니다. */
const IMG = (() => {
  const MAX = 900;

  function fit(im) {
    const s = Math.min(1, MAX / Math.max(im.width, im.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.width * s));
    c.height = Math.max(1, Math.round(im.height * s));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  const fromURL = src => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(fit(im));
    im.onerror = () => rej(new Error('이미지를 읽을 수 없어요'));
    im.src = src;
  });
  const fromFile = async file => {
    const url = URL.createObjectURL(file);
    try { return await fromURL(url); } finally { URL.revokeObjectURL(url); }
  };

  /* 배경 지우기: 사진 가장자리 색(=탁자)에서 출발해 비슷한 색을 따라 번져 나가며 지웁니다.
     tol 이 클수록 더 과감하게 지웁니다. 실패하면 null. */
  function cutout(src, tol) {
    const w = src.width, h = src.height, n = w * h;
    const id = src.getContext('2d').getImageData(0, 0, w, h);
    const p = id.data;

    const rs = [], gs = [], bs = [];
    const add = i => { rs.push(p[i * 4]); gs.push(p[i * 4 + 1]); bs.push(p[i * 4 + 2]); };
    for (let x = 0; x < w; x += 2) { add(x); add((h - 1) * w + x); }
    for (let y = 0; y < h; y += 2) { add(y * w); add(y * w + w - 1); }
    const med = a => a.sort((x, y) => x - y)[a.length >> 1];
    const R = med(rs), G = med(gs), B = med(bs);
    const dm = i => {
      const a = p[i * 4] - R, b = p[i * 4 + 1] - G, c = p[i * 4 + 2] - B;
      return Math.sqrt(a * a + b * b + c * c);
    };
    const dl = (i, j) => {
      const a = p[i * 4] - p[j * 4], b = p[i * 4 + 1] - p[j * 4 + 1], c = p[i * 4 + 2] - p[j * 4 + 2];
      return Math.sqrt(a * a + b * b + c * c);
    };

    const bg = new Uint8Array(n), q = new Int32Array(n);
    let qh = 0, qt = 0;
    const seed = i => { if (!bg[i] && dm(i) < tol * 1.5) { bg[i] = 1; q[qt++] = i; } };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    const step = Math.max(6, tol * 0.28), cap = tol * 2;
    const nb = [0, 0, 0, 0];
    const neigh = i => {
      const x = i % w, y = (i / w) | 0;
      nb[0] = x > 0 ? i - 1 : -1; nb[1] = x < w - 1 ? i + 1 : -1;
      nb[2] = y > 0 ? i - w : -1; nb[3] = y < h - 1 ? i + w : -1;
    };
    while (qh < qt) {
      const i = q[qh++];
      neigh(i);
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0 || bg[j]) continue;
        const d = dm(j);
        if (d < tol || (d < cap && dl(i, j) < step)) { bg[j] = 1; q[qt++] = j; }
      }
    }

    // 옷이 아닌 작은 얼룩(부스러기, 소품)은 버리고 큰 덩어리만 남깁니다
    const lab = new Int32Array(n), sizes = [0];
    let L = 0, big = 0;
    for (let s = 0; s < n; s++) {
      if (bg[s] || lab[s]) continue;
      L++; let cnt = 0; qh = qt = 0; q[qt++] = s; lab[s] = L;
      while (qh < qt) {
        const i = q[qh++]; cnt++;
        neigh(i);
        for (let k = 0; k < 4; k++) {
          const j = nb[k];
          if (j >= 0 && !bg[j] && !lab[j]) { lab[j] = L; q[qt++] = j; }
        }
      }
      sizes[L] = cnt; if (cnt > big) big = cnt;
    }
    let A = new Float32Array(n), kept = 0;
    for (let i = 0; i < n; i++) if (!bg[i] && sizes[lab[i]] >= big * 0.08) { A[i] = 255; kept++; }
    const ratio = kept / n;
    if (ratio < 0.03 || ratio > 0.92) return null;

    // 가장자리를 부드럽게
    for (let pass = 0; pass < 2; pass++) {
      const T = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        T[i] = (A[x > 0 ? i - 1 : i] + 2 * A[i] + A[x < w - 1 ? i + 1 : i]) / 4;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        A[i] = (T[y > 0 ? i - w : i] + 2 * T[i] + T[y < h - 1 ? i + w : i]) / 4;
      }
    }
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, Math.min(255, (A[i] - 110) * 255 / 110));
      p[i * 4 + 3] = a;
      if (a > 20) {
        const x = i % w, y = (i / w) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    const tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    tmp.getContext('2d').putImageData(id, 0, 0);
    const pad = 10;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(tmp, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  const NAMES = [
    ['화이트', 250, 250, 250], ['아이보리', 240, 232, 214], ['베이지', 214, 196, 168], ['그레이', 150, 150, 150],
    ['차콜', 70, 70, 74], ['블랙', 25, 25, 25], ['네이비', 30, 40, 80], ['블루', 50, 100, 200],
    ['스카이블루', 150, 195, 235], ['데님블루', 80, 110, 150], ['그린', 40, 130, 70], ['카키', 95, 105, 65],
    ['민트', 160, 220, 200], ['옐로우', 240, 210, 70], ['머스타드', 200, 160, 50], ['오렌지', 235, 130, 50],
    ['레드', 200, 40, 45], ['버건디', 110, 25, 40], ['핑크', 240, 170, 190], ['퍼플', 130, 80, 170],
    ['라벤더', 190, 170, 225], ['브라운', 115, 75, 50], ['카멜', 190, 140, 90]
  ];
  const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const nameOf = c => NAMES.reduce((best, n) => d3(c, n.slice(1)) < d3(c, best.slice(1)) ? n : best)[0];
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

  /* 옷의 대표 색 최대 3개. center=true 면 사진 가운데 부분만 봅니다(누끼가 없을 때). */
  function palette(c, center) {
    const w = c.width, h = c.height;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    const m = new Map();
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      if (center && (x < w * .3 || x > w * .7 || y < h * .3 || y > h * .7)) continue;
      const i = (y * w + x) * 4;
      if (d[i + 3] < 200) continue;
      const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
      let e = m.get(k);
      if (!e) m.set(k, e = [0, 0, 0, 0]);
      e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2];
    }
    const sorted = [...m.values()].sort((a, b) => b[0] - a[0]).map(e => [e[1] / e[0], e[2] / e[0], e[3] / e[0]]);
    const pick = [];
    for (const c of sorted) {
      if (pick.every(q => d3(q, c) >= 55)) pick.push(c);
      if (pick.length === 3) break;
    }
    if (!pick.length) pick.push([120, 120, 120]);
    return pick.map(c => ({ hex: hex(c), name: nameOf(c) }));
  }

  const toURL = (c, alpha) => {
    if (!alpha) return c.toDataURL('image/jpeg', 0.86);
    const u = c.toDataURL('image/webp', 0.9);
    return u.startsWith('data:image/webp') ? u : c.toDataURL('image/png');
  };

  return { fromFile, fromURL, cutout, palette, toURL };
})();
