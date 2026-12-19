/* concepts.js — 컨셉(분위기) 목록, 자동 문구, 상세페이지 그리기 */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';

const CATS = {
  top:    { name: '티셔츠·셔츠', cols: ['어깨', '가슴', '소매', '총장'], base: [44, 50, 21, 66], inc: [2, 2.5, 1, 2], pts: ['fabric', 'fit', 'daily'] },
  knit:   { name: '니트·맨투맨', cols: ['어깨', '가슴', '소매', '총장'], base: [50, 55, 58, 65], inc: [2, 2.5, 1, 2], pts: ['soft', 'fit', 'warm'] },
  outer:  { name: '아우터',      cols: ['어깨', '가슴', '소매', '총장'], base: [47, 56, 60, 70], inc: [2, 3, 1, 2], pts: ['warm', 'finish', 'daily'] },
  pants:  { name: '바지',        cols: ['허리', '엉덩이', '허벅지', '총장'], base: [34, 48, 29, 98], inc: [2, 2, 1.5, 1], pts: ['fit', 'stretch', 'wrinkle'] },
  skirt:  { name: '스커트',      cols: ['허리', '엉덩이', '밑단', '총장'], base: [32, 46, 52, 70], inc: [2, 2, 2, 1], pts: ['fit', 'light', 'daily'] },
  dress:  { name: '원피스',      cols: ['어깨', '가슴', '허리', '총장'], base: [37, 45, 38, 112], inc: [1.5, 2.5, 2.5, 1], pts: ['fit', 'light', 'fabric'] }
};
const SIZES = ['FREE', 'S', 'M', 'L', 'XL'];

const POINTS = {
  fabric:  ['탄탄한 원단', '쉽게 늘어나거나 비치지 않는 탄탄한 두께감. 여러 번 세탁해도 형태가 잘 유지됩니다.'],
  soft:    ['부드러운 촉감', '맨살에 닿아도 까슬거리지 않는 부드러운 터치감으로 하루 종일 편안합니다.'],
  fit:     ['여유로운 핏', '체형을 가리지 않는 넉넉한 실루엣. 툭 걸치기만 해도 자연스럽게 떨어집니다.'],
  daily:   ['어디에나 어울리는', '청바지에도 슬랙스에도 잘 어울려 코디 고민을 덜어 주는 데일리 아이템입니다.'],
  season:  ['사계절 활용', '단독으로도, 겹쳐 입기에도 좋아 계절에 상관없이 오래 입을 수 있습니다.'],
  wrinkle: ['구김 걱정 없이', '구김이 잘 가지 않아 다림질 없이도 깔끔하게 입을 수 있습니다.'],
  stretch: ['편안한 신축성', '움직임을 따라 자연스럽게 늘어나 앉거나 걸을 때도 답답하지 않습니다.'],
  light:   ['가벼운 착용감', '입은 듯 안 입은 듯 가벼워 오래 입어도 부담이 없습니다.'],
  warm:    ['포근한 보온성', '바람을 막아 주는 도톰한 두께로 쌀쌀한 날에도 따뜻합니다.'],
  cool:    ['시원한 통기성', '바람이 잘 통해 땀이 나도 쾌적하게 입을 수 있습니다.'],
  finish:  ['꼼꼼한 마감', '보이지 않는 안쪽 봉제까지 깔끔하게 마무리해 완성도를 높였습니다.']
};

const CONCEPTS = [
  { id: 'minimal', name: '미니멀', tag: 'ESSENTIAL', sub: '기본에 충실한 한 벌',
    head: () => '덜어낼수록\n선명해지는',
    intro: p => `군더더기 없는 실루엣과 차분한 ${p.c} 컬러. 어떤 옷과도 조용히 어울려 매일 손이 가는 ${p.k}입니다.` },
  { id: 'street', name: '스트릿', tag: 'NEW DROP', sub: 'Street essential',
    head: () => '거리 위에서\n제일 먼저 보이는',
    intro: p => `${p.c} 컬러에 힘 있는 핏. 대충 걸쳐도 스타일이 되는 ${p.n}.` },
  { id: 'vintage', name: '빈티지', tag: 'VINTAGE MOOD', sub: '오래 두고 입는 옷',
    head: () => '입을수록\n멋이 드는 옷',
    intro: p => `시간이 지나도 촌스럽지 않은 ${p.c} 톤. ${p.m}의 자연스러운 질감이 입을수록 깊어집니다.` },
  { id: 'lovely', name: '러블리', tag: 'LOVELY PICK', sub: '오늘의 기분 전환',
    head: () => '오늘 기분까지\n화사하게',
    intro: p => `보는 순간 기분 좋아지는 ${p.c} 컬러. 포근하게 감기는 ${p.n}으로 사랑스러운 하루를 완성하세요.` },
  { id: 'luxe', name: '럭셔리', tag: 'PREMIUM LINE', sub: 'Quiet luxury',
    head: () => '조용히 드러나는\n품격',
    intro: p => `절제된 ${p.c} 컬러와 정돈된 실루엣. 좋은 옷은 설명하지 않아도 느껴집니다.` },
  { id: 'natural', name: '내추럴', tag: 'DAILY NATURAL', sub: '편안한 매일',
    head: () => '편안해서\n자꾸 손이 가는',
    intro: p => `자연스러운 ${p.c} 톤과 ${p.m}의 편안함. 꾸미지 않아도 충분히 예쁜 ${p.k}.` }
];
const conceptOf = id => CONCEPTS.find(c => c.id === id) || CONCEPTS[0];

function sizeTable(p) {
  if (p.sizeNote && p.sizeNote.trim()) return `<p class="dp-pre">${esc(p.sizeNote)}</p>`;
  const cat = CATS[p.cat] || CATS.top;
  const sizes = p.sizes && p.sizes.length ? p.sizes : ['FREE'];
  const rows = sizes.map(s => {
    const step = s === 'FREE' ? 1 : SIZES.indexOf(s) - 1;
    return `<tr><th>${esc(s)}</th>${cat.base.map((b, i) => `<td>${b + cat.inc[i] * step}</td>`).join('')}</tr>`;
  }).join('');
  return `<table><tr><th>사이즈</th>${cat.cols.map(c => `<th>${c}</th>`).join('')}</tr>${rows}</table>
    <p class="dp-note">단면 cm · 재는 방법에 따라 1~3cm 오차가 있을 수 있습니다.</p>`;
}

/* 상품 하나를 고른 컨셉의 상세페이지(HTML)로 만듭니다 */
function renderDetail(p, shop) {
  const c = conceptOf(p.concept);
  const cat = CATS[p.cat] || CATS.top;
  const colors = p.colors && p.colors.length ? p.colors : [{ hex: '#888888', name: '그레이' }];
  const v = { n: p.name || '상품명', k: cat.name.split('·')[0], c: colors[0].name, m: p.material || '부드러운 원단' };
  const pts = (p.points && p.points.length ? p.points : cat.pts).slice(0, 3);
  const pos = ['50% 6%', '50% 50%', '50% 96%'];
  const img = esc(p.img || '');
  const price = p.sale && +p.sale < +p.price
    ? `<s>${won(p.price)}</s> <b>${won(p.sale)}</b> <em>${Math.round((1 - p.sale / p.price) * 100)}%</em>`
    : `<b>${won(p.price)}</b>`;
  return `
<article class="dp dp-${c.id}${p.isCut ? '' : ' is-photo'}" style="--c1:${esc(colors[0].hex)}">
  <section class="dp-hero">
    <div class="dp-tag">${c.tag}</div>
    <h1>${esc(v.n)}</h1>
    <p class="dp-sub">${c.sub}</p>
    <div class="dp-stage">${img ? `<img src="${img}" alt="${esc(v.n)}">` : '<span class="dp-empty">옷 사진을 올려 주세요</span>'}</div>
    <div class="dp-price">${price}</div>
  </section>
  <section class="dp-intro">
    <h2>${esc(c.head(v))}</h2>
    <p>${esc(c.intro(v))}</p>
    ${p.desc ? `<p class="dp-own">${esc(p.desc)}</p>` : ''}
  </section>
  ${pts.map((k, i) => `
  <section class="dp-point">
    <div class="dp-crop" style="background-image:url('${img}');background-position:${pos[i]}"></div>
    <div class="dp-ptxt"><span>POINT 0${i + 1}</span><h3>${POINTS[k][0]}</h3><p>${POINTS[k][1]}</p></div>
  </section>`).join('')}
  <section class="dp-color">
    <h4>COLOR</h4>
    <div class="dp-chips">${colors.map(x => `<div><i style="background:${esc(x.hex)}"></i>${esc(x.name)}</div>`).join('')}</div>
    <p class="dp-note">모니터·휴대폰 화면에 따라 실제 색상과 조금 다르게 보일 수 있습니다.</p>
  </section>
  <section class="dp-size"><h4>SIZE</h4>${sizeTable(p)}</section>
  <section class="dp-info">
    <h4>INFO</h4>
    <dl>
      <dt>소재</dt><dd>${esc(p.material || '상세 소재는 문의해 주세요')}</dd>
      <dt>세탁</dt><dd>찬물 단독 손세탁 또는 세탁망 사용을 권장합니다. 건조기 사용은 피해 주세요.</dd>
      <dt>배송</dt><dd>${won(shop.shipFee)} (${won(shop.freeOver)} 이상 무료) · 결제 확인 후 1~3일 내 출고</dd>
      <dt>교환·반품</dt><dd>상품을 받은 날부터 7일 이내 가능합니다. 착용·세탁한 상품은 교환·반품이 어렵습니다.</dd>
    </dl>
  </section>
  <footer class="dp-foot">${esc(shop.name)}</footer>
</article>`;
}
