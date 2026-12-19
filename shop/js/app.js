/* app.js — 화면 전환과 쇼핑몰 동작 (손님 화면 + 사장님 화면) */
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');

const S = {
  shop: { name: '한벌 상점', tagline: '옷 사진 한 장으로 여는 쇼핑몰', bank: '', shipFee: 3000, freeOver: 50000 },
  products: [], orders: [], cart: []
};
const save = k => DB.set(k, S[k]);
const prod = id => S.products.find(p => p.id === id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- 화면 전환 ---------- */
let cur = '/';
function nav(r) {
  cur = r;
  try { if (location.hash.slice(1) !== r) location.hash = r; } catch (e) {}
  render(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => {
  const r = location.hash.slice(1) || '/';
  if (r !== cur) { cur = r; render(); window.scrollTo(0, 0); }
});

let toastT;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.className = 'on';
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 2200);
}

function header(admin) {
  const n = S.cart.reduce((a, i) => a + i.qty, 0);
  return `<header class="top">
    <button class="logo" data-nav="${admin ? '/admin' : '/'}">${esc(S.shop.name)}${admin ? '<small>사장님 화면</small>' : ''}</button>
    <nav>${admin
      ? `<button data-nav="/">가게 보기</button>`
      : `<button data-nav="/cart">장바구니${n ? `<b>${n}</b>` : ''}</button><button data-nav="/admin">사장님</button>`}
    </nav></header>`;
}

function render() {
  const [, a, b, c] = cur.split('/');
  const admin = a === 'admin';
  let v;
  if (admin) v = b === 'new' ? vEditor() : b === 'edit' ? vEditor(c) : vAdmin(b || 'products');
  else if (a === 'p') v = vProduct(b);
  else if (a === 'cart') v = vCart();
  else if (a === 'done') v = vDone(b);
  else v = vStore();
  app.innerHTML = header(admin) + `<main>${v}</main>`;
  if (admin && (b === 'new' || b === 'edit')) { paintImg(); paintConcepts(); paintPrev(); }
}

/* ---------- 손님 화면 ---------- */
const priceHTML = p => p.sale && +p.sale < +p.price
  ? `<em>${Math.round((1 - p.sale / p.price) * 100)}%</em> <b>${won(p.sale)}</b> <s>${won(p.price)}</s>` : `<b>${won(p.price)}</b>`;
const unit = p => (p.sale && +p.sale < +p.price) ? +p.sale : +p.price;

function vStore() {
  const list = S.products;
  return `<section class="banner"><h1>${esc(S.shop.name)}</h1><p>${esc(S.shop.tagline)}</p></section>
  ${list.length ? `<div class="grid">${list.map(p => `
    <button class="pcard" data-nav="/p/${p.id}">
      <div class="th th-${p.concept}${p.isCut ? '' : ' is-photo'}"><img src="${esc(p.img)}" alt="">${p.soldout ? '<span class="so">품절</span>' : ''}</div>
      <div class="pn">${esc(p.name)}</div><div class="pp">${priceHTML(p)}</div>
    </button>`).join('')}</div>`
  : `<div class="empty"><p>아직 진열된 상품이 없어요.</p>
      <button class="btn" data-nav="/admin/new">옷 사진 올려서 첫 상품 만들기</button>
      <button class="btn ghost" data-act="seed">샘플 상품 3개로 먼저 구경하기</button></div>`}`;
}

function vProduct(id) {
  const p = prod(id);
  if (!p) return `<div class="empty"><p>상품을 찾을 수 없어요.</p><button class="btn" data-nav="/">가게로</button></div>`;
  const sizes = p.sizes && p.sizes.length ? p.sizes : ['FREE'];
  return `<div class="pwrap">${renderDetail(p, S.shop)}</div>
  <div class="buybar"><div class="in">
    <select id="bsize">${sizes.map(s => `<option>${esc(s)}</option>`).join('')}</select>
    <div class="qty"><button data-act="qty" data-d="-1">−</button><input id="bqty" value="1" inputmode="numeric" readonly><button data-act="qty" data-d="1">＋</button></div>
    ${p.soldout ? `<button class="btn" disabled>품절</button>`
      : `<button class="btn ghost" data-act="addcart" data-id="${p.id}">담기</button><button class="btn" data-act="buynow" data-id="${p.id}">바로 구매</button>`}
  </div></div>`;
}

function cartCalc() {
  const items = S.cart.map(i => ({ ...i, p: prod(i.pid) })).filter(i => i.p);
  const sub = items.reduce((a, i) => a + unit(i.p) * i.qty, 0);
  const ship = !items.length || sub >= +S.shop.freeOver ? 0 : +S.shop.shipFee;
  return { items, sub, ship, total: sub + ship };
}

function vCart() {
  const { items, sub, ship, total } = cartCalc();
  if (!items.length) return `<div class="empty"><p>장바구니가 비어 있어요.</p><button class="btn" data-nav="/">상품 보러 가기</button></div>`;
  return `<div class="narrow"><h2>장바구니</h2>
  ${items.map((i, k) => `<div class="citem">
    <div class="th th-${i.p.concept}${i.p.isCut ? '' : ' is-photo'}"><img src="${esc(i.p.img)}" alt=""></div>
    <div class="ci"><b>${esc(i.p.name)}</b><span>${esc(i.size)} · ${i.qty}개</span><span>${won(unit(i.p) * i.qty)}</span></div>
    <button class="x" data-act="rmcart" data-k="${k}" aria-label="삭제">✕</button></div>`).join('')}
  <div class="sum"><div><span>상품 금액</span><span>${won(sub)}</span></div><div><span>배송비</span><span>${ship ? won(ship) : '무료'}</span></div>
    <div class="tot"><span>결제 금액</span><span>${won(total)}</span></div></div>
  <h2>주문자 정보</h2>
  <form class="form" id="oform">
    <label>이름<input name="name" required autocomplete="name"></label>
    <label>연락처<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="010-0000-0000"></label>
    <label>배송 주소<input name="addr" required autocomplete="street-address"></label>
    <label>배송 메모<input name="memo" placeholder="예: 문 앞에 놓아 주세요"></label>
    <p class="hint">결제 방식: 무통장 입금 (주문 후 안내되는 계좌로 입금)</p>
    <button class="btn wide" type="submit">${won(total)} 주문하기</button>
  </form></div>`;
}

function vDone(id) {
  const o = S.orders.find(o => o.id === id);
  if (!o) return `<div class="empty"><p>주문을 찾을 수 없어요.</p><button class="btn" data-nav="/">가게로</button></div>`;
  return `<div class="narrow done"><div class="ok">✓</div><h2>주문이 접수되었어요</h2>
    <p>주문번호 <b>${o.id}</b></p>
    <div class="sum"><div class="tot"><span>입금하실 금액</span><span>${won(o.total)}</span></div>
    <div><span>입금 계좌</span><span>${esc(S.shop.bank || '판매자가 곧 안내해 드립니다')}</span></div></div>
    <p class="hint">입금이 확인되면 배송이 시작됩니다.</p>
    <button class="btn wide" data-nav="/">계속 쇼핑하기</button></div>`;
}

/* ---------- 사장님 화면 ---------- */
const STATUS = ['입금 대기', '결제 완료', '배송 중', '배송 완료', '취소'];

function vAdmin(tab) {
  const tabs = [['products', `상품 ${S.products.length}`], ['orders', `주문 ${S.orders.length}`], ['settings', '설정']];
  let body;
  if (tab === 'orders') {
    body = S.orders.length ? S.orders.map(o => `<div class="card ord">
      <div class="oh"><b>${o.id}</b><span>${new Date(o.at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}</span>
        <select data-order="${o.id}">${STATUS.map(s => `<option${s === o.status ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
      <ul>${o.items.map(i => `<li>${esc(i.name)} · ${esc(i.size)} · ${i.qty}개 <span>${won(i.price * i.qty)}</span></li>`).join('')}</ul>
      <div class="ob">${esc(o.buyer.name)} · ${esc(o.buyer.phone)}<br>${esc(o.buyer.addr)}${o.buyer.memo ? `<br>메모: ${esc(o.buyer.memo)}` : ''}</div>
      <div class="ot">합계 ${won(o.total)} <small>(배송비 ${won(o.ship)})</small></div></div>`).join('')
      : `<div class="empty"><p>아직 들어온 주문이 없어요.</p></div>`;
  } else if (tab === 'settings') {
    const f = (k, label, extra = '') => `<label>${label}<input data-shop="${k}" value="${esc(S.shop[k])}" ${extra}></label>`;
    body = `<div class="card form">
      ${f('name', '가게 이름')}${f('tagline', '한 줄 소개')}${f('bank', '입금 계좌', 'placeholder="예: 국민 000-00-000000 홍길동"')}
      ${f('shipFee', '배송비(원)', 'inputmode="numeric"')}${f('freeOver', '무료배송 기준(원)', 'inputmode="numeric"')}
      <p class="hint">${DB.persistent() ? '입력하면 바로 저장됩니다. 지금은 시제품이라 모든 데이터가 이 기기의 브라우저 안에만 저장됩니다.' : '이 화면에서는 저장소를 쓸 수 없어, 창을 닫으면 내용이 사라집니다.'}</p>
      <button class="btn ghost danger" data-act="reset">상품·주문 전부 지우기</button></div>`;
  } else {
    body = `<button class="btn wide" data-nav="/admin/new">＋ 옷 사진으로 상품 등록</button>
    ${S.products.length ? S.products.map(p => `<div class="card prow">
      <div class="th th-${p.concept}${p.isCut ? '' : ' is-photo'}"><img src="${esc(p.img)}" alt=""></div>
      <div class="pi"><b>${esc(p.name)}</b><span>${won(unit(p))} · ${conceptOf(p.concept).name}${p.soldout ? ' · 품절' : ''}</span>
        <div class="pa"><button data-nav="/p/${p.id}">보기</button><button data-nav="/admin/edit/${p.id}">수정</button>
        <button data-act="soldout" data-id="${p.id}">${p.soldout ? '판매 재개' : '품절 처리'}</button><button class="danger" data-act="del" data-id="${p.id}">삭제</button></div></div>
    </div>`).join('') : `<div class="empty"><p>탁자에 올려놓고 찍은 옷 사진 한 장이면 됩니다.</p>
      <button class="btn ghost" data-act="seed">샘플 상품 3개 넣어 보기</button></div>`}`;
  }
  return `<div class="narrow"><div class="tabs">${tabs.map(([k, l]) =>
    `<button class="${k === tab ? 'on' : ''}" data-nav="/admin${k === 'products' ? '' : '/' + k}">${l}</button>`).join('')}</div>${body}</div>`;
}

/* ---------- 상품 등록·수정 ---------- */
let D = null;          // 작성 중인 상품
let prevT;

function newDraft() {
  return { id: null, name: '', cat: 'top', price: '', sale: '', material: '', sizes: ['FREE'], points: [], desc: '', sizeNote: '',
    concept: 'minimal', useCut: true, tol: 42, img: '', orig: '', colors: [], isCut: false, soldout: false, src: null };
}

function vEditor(id) {
  if (!D || D.id !== (id || null) || D._done) {
    const p = id && prod(id);
    D = p ? { ...newDraft(), ...p, sizes: [...p.sizes], points: [...p.points], src: null } : newDraft();
    if (p && p.orig) IMG.fromURL(p.orig).then(c => { if (D && D.id === p.id) { D.src = c; paintImg(); } });
  }
  const inp = (k, label, extra = '') => `<label>${label}<input data-f="${k}" value="${esc(D[k])}" ${extra}></label>`;
  return `<div class="ed">
  <div class="ed-form">
    <h2>${id ? '상품 수정' : '상품 등록'}</h2>
    <section class="card"><h3>1. 옷 사진</h3>
      <input type="file" accept="image/*" id="file" hidden>
      <div id="imgbox"></div>
    </section>
    <section class="card form"><h3>2. 상품 정보</h3>
      ${inp('name', '상품명', 'placeholder="예: 에센셜 코튼 티셔츠"')}
      <label>종류<select data-f="cat">${Object.entries(CATS).map(([k, c]) => `<option value="${k}"${k === D.cat ? ' selected' : ''}>${c.name}</option>`).join('')}</select></label>
      <div class="two">${inp('price', '판매가(원)', 'inputmode="numeric" placeholder="29000"')}${inp('sale', '할인가(선택)', 'inputmode="numeric"')}</div>
      ${inp('material', '소재', 'placeholder="예: 면 100%"')}
      <div class="lab">사이즈</div><div class="chips" id="c-sizes"></div>
      <div class="lab">강조할 장점 <small>(최대 3개 · 안 고르면 자동)</small></div><div class="chips" id="c-points"></div>
      <label>직접 쓰는 소개글(선택)<textarea data-f="desc" rows="2" placeholder="손님에게 하고 싶은 말"></textarea></label>
      <label>실측 사이즈(선택)<textarea data-f="sizeNote" rows="2" placeholder="비워 두면 예시 표가 들어갑니다. 실제 판매 전에는 꼭 실측값을 적어 주세요."></textarea></label>
    </section>
    <section class="card"><h3>3. 컨셉 고르기</h3><div class="concepts" id="concepts"></div></section>
    <button class="btn wide" data-act="saveprod">${id ? '수정 내용 저장' : '상품 진열하기'}</button>
  </div>
  <div class="ed-prev"><div class="plabel">상세페이지 미리보기</div><div class="phone" id="prev"></div></div>
  </div>`;
}

function paintImg() {
  const box = $('#imgbox'); if (!box) return;
  box.innerHTML = D.img ? `
    <div class="cut ${D.isCut ? 'checker' : ''}"><img src="${esc(D.img)}" alt=""></div>
    ${D.useCut && !D.isCut && D.src ? `<p class="hint warn">배경을 깔끔하게 지우지 못해 원본 사진을 그대로 사용합니다. 단색 탁자·바닥 위에서 옷 전체가 나오게 찍으면 잘 됩니다.</p>` : ''}
    <label class="sw"><input type="checkbox" data-act="usecut" ${D.useCut ? 'checked' : ''}> 탁자 배경 자동으로 지우기</label>
    ${D.useCut ? `<label class="rng">지우는 강도 <input type="range" min="12" max="110" value="${D.tol}" id="tol"></label>` : ''}
    <button class="btn ghost" data-act="pick">다른 사진으로 바꾸기</button>`
  : `<button class="drop" data-act="pick"><b>＋ 옷 사진 올리기</b><span>탁자나 바닥에 펼쳐 놓고 위에서 찍은 사진이 가장 좋아요</span></button>
     <button class="btn ghost" data-act="sample">사진이 없다면 샘플로 체험</button>`;
  const set = (id, all, key, label) => { const el = $(id); if (el) el.innerHTML = all.map(v =>
    `<button class="${D[key].includes(v) ? 'on' : ''}" data-act="chip" data-k="${key}" data-v="${v}">${label(v)}</button>`).join(''); };
  set('#c-sizes', SIZES, 'sizes', v => v);
  set('#c-points', Object.keys(POINTS), 'points', v => POINTS[v][0]);
}
function paintConcepts() {
  const el = $('#concepts'); if (!el) return;
  el.innerHTML = CONCEPTS.map(c => `<button class="cc ${c.id === D.concept ? 'on' : ''}" data-act="concept" data-v="${c.id}">
    <div class="th th-${c.id}${D.isCut ? '' : ' is-photo'}">${D.img ? `<img src="${esc(D.img)}" alt="">` : ''}</div><span>${c.name}</span></button>`).join('');
}
function paintPrev() {
  const el = $('#prev'); if (el) el.innerHTML = renderDetail(D, S.shop);
}

function processImg() {
  if (!D.src) return;
  const cut = D.useCut ? IMG.cutout(D.src, +D.tol) : null;
  D.isCut = !!cut;
  D.img = IMG.toURL(cut || D.src, !!cut);
  D.colors = IMG.palette(cut || D.src, !cut);
  paintImg(); paintConcepts(); paintPrev();
}
async function setSource(canvas) {
  D.src = canvas;
  D.orig = IMG.toURL(canvas, false);
  processImg();
}

async function seed() {
  for (const s of SAMPLES) {
    const src = drawSample(s);
    const cut = IMG.cutout(src, 42);
    S.products.push({ id: uid(), name: s.name, cat: s.cat, price: s.price, sale: s.sale || '', material: s.material, sizes: s.sizes,
      points: [], desc: '', sizeNote: '', concept: s.concept, useCut: true, tol: 42, soldout: false,
      orig: IMG.toURL(src, false), img: IMG.toURL(cut || src, !!cut), isCut: !!cut, colors: IMG.palette(cut || src, !cut) });
  }
  await save('products'); toast('샘플 상품 3개를 진열했어요'); render();
}

/* ---------- 버튼 동작 ---------- */
const armed = new WeakSet();   // "한 번 더 누르면 실행" 확인용
function confirm2(el, msg) {
  if (armed.has(el)) return true;
  armed.add(el); el.dataset.old = el.textContent; el.textContent = msg;
  setTimeout(() => { if (el.isConnected) { armed.delete(el); el.textContent = el.dataset.old; } }, 3000);
  return false;
}
function addCart(id) {
  const size = $('#bsize').value, qty = Math.max(1, +$('#bqty').value || 1);
  const hit = S.cart.find(i => i.pid === id && i.size === size);
  if (hit) hit.qty += qty; else S.cart.push({ pid: id, size, qty });
  save('cart');
}
const ACT = {
  seed,
  qty(el) { const q = $('#bqty'); q.value = Math.max(1, Math.min(99, (+q.value || 1) + +el.dataset.d)); },
  addcart(el) { addCart(el.dataset.id); toast('장바구니에 담았어요'); render(); },
  buynow(el) { addCart(el.dataset.id); nav('/cart'); },
  rmcart(el) { S.cart.splice(+el.dataset.k, 1); save('cart'); render(); },
  soldout(el) { const p = prod(el.dataset.id); p.soldout = !p.soldout; save('products'); render(); },
  del(el) { if (!confirm2(el, '한 번 더 누르면 삭제')) return; S.products = S.products.filter(p => p.id !== el.dataset.id); save('products'); render(); },
  reset(el) {
    if (!confirm2(el, '정말요? 한 번 더 누르면 전부 지웁니다')) return;
    S.products = []; S.orders = []; S.cart = []; save('products'); save('orders'); save('cart'); toast('모두 지웠어요'); render();
  },
  pick() { $('#file').click(); },
  sample() { const s = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
    if (!D.name) { Object.assign(D, { name: s.name, cat: s.cat, price: s.price, material: s.material }); render(); }
    setSource(drawSample(s)); },
  usecut(el) { D.useCut = el.checked; processImg(); },
  chip(el) {
    const a = D[el.dataset.k], v = el.dataset.v, i = a.indexOf(v);
    if (i >= 0) a.splice(i, 1);
    else { if (el.dataset.k === 'points' && a.length >= 3) return toast('장점은 3개까지 고를 수 있어요'); a.push(v); }
    if (el.dataset.k === 'sizes') D.sizes = SIZES.filter(s => a.includes(s));
    paintImg(); paintPrev();
  },
  concept(el) { D.concept = el.dataset.v; paintConcepts(); paintPrev(); },
  saveprod() {
    if (!D.img) return toast('옷 사진을 먼저 올려 주세요');
    if (!D.name.trim()) return toast('상품명을 적어 주세요');
    if (!(+D.price > 0)) return toast('판매가를 숫자로 적어 주세요');
    const { src, _done, ...p } = D;
    p.price = +p.price; p.sale = +p.sale > 0 ? +p.sale : '';
    if (!p.sizes.length) p.sizes = ['FREE'];
    if (p.id) S.products[S.products.findIndex(x => x.id === p.id)] = p;
    else { p.id = uid(); S.products.unshift(p); }
    save('products'); D._done = true; toast('진열했어요'); nav('/p/' + p.id);
  }
};

document.addEventListener('click', e => {
  const n = e.target.closest('[data-nav]');
  if (n) return nav(n.dataset.nav);
  const a = e.target.closest('[data-act]');
  if (a && a.type !== 'checkbox' && ACT[a.dataset.act]) ACT[a.dataset.act](a, e);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f && D) { D[t.dataset.f] = t.value; clearTimeout(prevT); prevT = setTimeout(paintPrev, 120); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'file' && t.files[0]) {
    try { await setSource(await IMG.fromFile(t.files[0])); } catch (err) { toast(err.message); }
    t.value = '';
  } else if (t.id === 'tol') { D.tol = +t.value; processImg(); }
  else if (t.dataset.act === 'usecut') ACT.usecut(t);
  else if (t.dataset.shop) {
    const k = t.dataset.shop;
    S.shop[k] = (k === 'shipFee' || k === 'freeOver') ? Math.max(0, +t.value.replace(/[^\d]/g, '') || 0) : t.value;
    save('shop'); if (k === 'name') render();
  } else if (t.dataset.order) {
    S.orders.find(o => o.id === t.dataset.order).status = t.value; save('orders');
  }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'oform') return;
  e.preventDefault();
  const f = new FormData(e.target), c = cartCalc();
  if (!c.items.length) return;
  const o = { id: 'O' + Date.now().toString(36).toUpperCase(), at: Date.now(), status: STATUS[0],
    items: c.items.map(i => ({ pid: i.pid, name: i.p.name, size: i.size, qty: i.qty, price: unit(i.p) })),
    ship: c.ship, total: c.total, buyer: Object.fromEntries(f) };
  S.orders.unshift(o); S.cart = []; save('orders'); save('cart');
  nav('/done/' + o.id);
});

(async () => {
  await DB.open();
  for (const k of ['shop', 'products', 'orders', 'cart']) {
    const v = await DB.get(k);
    if (v) S[k] = k === 'shop' ? { ...S.shop, ...v } : v;
  }
  cur = location.hash.slice(1) || '/';
  render();
})();
