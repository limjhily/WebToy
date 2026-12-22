// 월급계산소 미니앱 화면. 계산 공식과 요율은 웹사이트와 같은 파일(generated/engine.js)을 씁니다.
import './style.css';
import { RATES, BY, withYear, netSalary, insurance } from './generated/engine.js';
import { shareResult, mountBanner } from './toss.js';

const $ = (s, r = document) => r.querySelector(s);
const fmt = n => Math.round(n).toLocaleString('ko-KR');
const won = n => fmt(n) + '원';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => Number(String(v).replace(/[^\d.]/g, '')) || 0;
// 원 → "5,000만 원", "1억 2,000만 원"
const man = n => {
  const m = Math.round(n / 1e4), eok = Math.floor(m / 1e4), rest = m % 1e4;
  return (eok ? eok + '억 ' : '') + (rest || !eok ? fmt(rest) + '만 ' : '') + '원';
};
const pct = x => Number((x * 100).toFixed(3)) + '%';
const DAY = 864e5;
const ymd = d => d.toISOString().slice(0, 10);

// ── 저장 (마지막 입력값·탭·연도를 기억) ─────────────────────────
const KEY = 'salarycalc:v1';
let store = {};
try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* 저장소를 못 써도 계산은 됩니다 */ }
store.fields = store.fields || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* 무시 */ } };

// ── 연도 ─────────────────────────────────────────────────────
const YEARS = Object.keys(BY).map(Number);
function setYear(y) {
  Object.assign(RATES, BY[y]);
  try { localStorage.setItem('rateYear', String(y)); } catch (e) { /* 무시 */ }
}
// 지금 고른 연도와 다른 연도를 같은 입력으로 계산해 차이를 문장으로 만듭니다.
function yearCallout(fn, more, less, every = '') {
  const oy = YEARS.find(y => y !== RATES.year);
  if (!oy) return '';
  const cur = fn(), other = withYear(oy, fn);
  const later = Math.max(RATES.year, oy), earlier = Math.min(RATES.year, oy);
  const delta = Math.round(RATES.year === later ? cur - other : other - cur);
  if (!delta) return `${earlier}년과 ${later}년 금액이 같아요`;
  return `${later}년에는 ${earlier}년보다 ${every}<b>${won(Math.abs(delta))}</b> ${delta > 0 ? more : less}`;
}
const pending = key => RATES.notes && RATES.notes[key];

// ── 계산기 6종 ────────────────────────────────────────────────
const VIEWS = [
  {
    id: 'salary', tab: '실수령액',
    title: () => `${RATES.year}년 연봉 실수령액`,
    lead: '연봉을 넣으면 4대보험과 세금을 뺀 월급을 바로 보여드려요.',
    empty: '연봉을 입력해 주세요',
    fields: [
      { name: 'annual', label: '연봉', type: 'man', unit: '만 원', ph: '예: 5,000' },
      { name: 'nontax', label: '비과세액', hint: '월 기준 · 식대 등, 보통 20만 원', type: 'man', unit: '만 원', def: '20' },
      { name: 'family', label: '부양가족 수', hint: '본인 포함', type: 'select', def: '1', options: [1, 2, 3, 4, 5, 6].map(n => [n, n === 1 ? '1명 (본인)' : n + '명']) },
    ],
    calc(v) {
      const annual = v.annual * 1e4;
      if (!annual) return null;
      const nt = v.nontax * 1e4, fam = Number(v.family) || 1;
      const r = netSalary(annual, nt, fam);
      const raises = [3, 5, 10].map(p => {
        const a2 = Math.round(annual * (1 + p / 100) / 1e4) * 1e4;
        return [`${p}% 인상 · 연봉 ${man(a2)}`, `월 +${won(netSalary(a2, nt, fam).net - r.net)}`];
      });
      return {
        label: '월 실수령액', value: won(r.net),
        sub: `세전 월 ${won(r.gross)} · 1년 실수령 ${won(r.net * 12)}`,
        callout: yearCallout(() => netSalary(annual, nt, fam).net, '더 받아요', '덜 받아요', '매달 '),
        rowsTitle: '매달 빠지는 돈',
        rows: [
          ['국민연금', won(r.ins.pension)], ['건강보험', won(r.ins.health)], ['장기요양보험', won(r.ins.longCare)], ['고용보험', won(r.ins.employment)],
          ['소득세', won(r.tax)], ['지방소득세', won(r.local)], ['공제 합계', won(r.gross - r.net), 'sum'],
        ],
        extraTitle: '연봉이 오르면 얼마나 더 받을까요?', extra: raises,
        notes: ['소득세는 간이세액표가 아니라 공식으로 추정한 값이라, 실제 명세서와 수천 원 차이가 날 수 있어요.', pending('employment')],
        share: `연봉 ${man(annual)} → ${RATES.year}년 월 실수령액 ${won(r.net)}`,
      };
    },
  },
  {
    id: 'insurance', tab: '4대보험',
    title: () => `${RATES.year}년 4대보험료`,
    lead: '월급에서 빠지는 4대보험료를 항목별로 보여드려요.',
    empty: '월급을 입력해 주세요',
    fields: [{ name: 'monthly', label: '월급', hint: '세전 · 비과세 제외', type: 'man', unit: '만 원', ph: '예: 300' }],
    calc(v) {
      const m = v.monthly * 1e4;
      if (!m) return null;
      const i = insurance(m);
      return {
        label: '내가 내는 4대보험료 (월)', value: won(i.total),
        sub: `월급의 ${(i.total / m * 100).toFixed(2)}%`,
        callout: yearCallout(() => insurance(m).total, '더 내요', '덜 내요', '매달 '),
        rowsTitle: '항목별 금액',
        rows: [
          [`국민연금 ${pct(RATES.pension.rate)}`, won(i.pension)], [`건강보험 ${pct(RATES.health)}`, won(i.health)],
          [`장기요양 (건강보험료의 ${RATES.longCareLabel})`, won(i.longCare)], [`고용보험 ${pct(RATES.employment)}`, won(i.employment)],
          ['합계', won(i.total), 'sum'],
        ],
        notes: [`국민연금은 월 소득 ${man(RATES.pension.maxBase)}까지만 계산해요. 그보다 많이 벌어도 보험료는 같아요.`, '회사도 같은 금액 이상을 따로 내요. 산재보험은 회사만 부담해요.', pending('employment')],
        share: `월급 ${man(m)} → ${RATES.year}년 4대보험료 월 ${won(i.total)}`,
      };
    },
  },
  {
    id: 'severance', tab: '퇴직금',
    title: () => '퇴직금 계산',
    lead: '입사일·퇴사일과 마지막 3개월 급여로 예상 퇴직금을 계산해요.',
    empty: '입사일, 퇴사일, 3개월 급여를 입력해 주세요',
    fields: [
      { name: 'start', label: '입사일', type: 'date' },
      { name: 'end', label: '퇴사일', hint: '마지막 근무일 다음 날', type: 'date' },
      { name: 'pay3', label: '퇴직 전 3개월 급여 합계', hint: '세전', type: 'man', unit: '만 원', ph: '예: 900' },
      { name: 'bonus', label: '1년간 받은 상여금', type: 'man', unit: '만 원', def: '0' },
      { name: 'leave', label: '1년간 받은 연차수당', type: 'man', unit: '만 원', def: '0' },
    ],
    calc(v) {
      const s = new Date(v.start), e = new Date(v.end), pay = v.pay3 * 1e4;
      if (isNaN(s) || isNaN(e) || !pay) return null;
      if (e <= s) return { label: '예상 퇴직금', value: '-', sub: '퇴사일이 입사일보다 빨라요. 날짜를 확인해 주세요.' };
      const days = Math.round((e - s) / DAY);
      const from = new Date(e); from.setMonth(from.getMonth() - 3);
      const d3 = Math.round((e - from) / DAY);
      const total = pay + v.bonus * 1e4 * 3 / 12 + v.leave * 1e4 * 3 / 12;
      const avg = total / d3, sev = days < 365 ? 0 : avg * 30 * days / 365;
      return {
        label: '예상 퇴직금 (세전)', value: won(sev),
        sub: days < 365 ? '1년 이상 일해야 퇴직금을 받을 수 있어요' : `1일 평균임금 ${won(avg)} × 30일 × ${(days / 365).toFixed(2)}년`,
        rows: [['재직일수', `${fmt(days)}일`], ['3개월 달력 일수', `${d3}일`], ['3개월 임금 (상여·연차 반영)', won(total)], ['1일 평균임금', won(avg)]],
        notes: ['평균임금이 통상임금보다 적으면 통상임금으로 계산해야 해요.', '퇴직소득세는 따로 빠져요. DC형 퇴직연금은 금액이 다를 수 있어요.'],
        share: `${(days / 365).toFixed(1)}년 근무 → 예상 퇴직금 ${won(sev)}`,
      };
    },
  },
  {
    id: 'unemployment', tab: '실업급여',
    title: () => `${RATES.year}년 실업급여`,
    lead: '받을 수 있는 구직급여 총액과 기간을 계산해요.',
    empty: '퇴직 전 3개월 급여를 입력해 주세요',
    fields: [
      { name: 'pay3', label: '퇴직 전 3개월 급여 합계', hint: '세전', type: 'man', unit: '만 원', ph: '예: 900' },
      { name: 'end', label: '퇴사일', hint: '비워 두면 3개월을 91일로 계산', type: 'date' },
      { name: 'age', label: '퇴직 당시 나이', type: 'select', def: 'under50', options: [['under50', '만 50세 미만'], ['over50', '만 50세 이상 또는 장애인']] },
      { name: 'tenure', label: '고용보험 가입기간', hint: '모든 직장 합산', type: 'select', def: '0', options: [['0', '1년 미만'], ['1', '1년 이상 3년 미만'], ['2', '3년 이상 5년 미만'], ['3', '5년 이상 10년 미만'], ['4', '10년 이상']] },
    ],
    calc(v) {
      const pay = v.pay3 * 1e4;
      if (!pay) return null;
      let d3 = 91;
      const e = new Date(v.end);
      if (v.end && !isNaN(e)) { const s = new Date(e); s.setMonth(s.getMonth() - 3); d3 = Math.round((e - s) / DAY); }
      const days = (RATES.unemploymentDays[v.age] || RATES.unemploymentDays.under50)[Number(v.tenure) || 0];
      const daily = () => { const U = RATES.unemployment; return Math.floor(Math.max(U.dailyMin, Math.min(U.dailyMax, pay / d3 * U.rate))); };
      const U = RATES.unemployment, raw = pay / d3 * U.rate, d = daily();
      const tag = d === U.dailyMin && raw !== d ? ' (하한 적용)' : raw > U.dailyMax ? ' (상한 적용)' : '';
      return {
        label: '받을 수 있는 총액', value: won(d * days),
        sub: `하루 ${won(d)}${tag} × ${days}일`,
        callout: yearCallout(() => daily() * days, '더 받아요', '덜 받아요'),
        rows: [['1일 평균임금', won(pay / d3)], ['1일 구직급여', won(d)], ['받는 기간', `${days}일`], ['한 달(30일) 기준', won(d * 30)]],
        notes: ['권고사직·계약만료 같은 비자발적 퇴사이고, 퇴직 전 18개월 중 180일 이상 가입했어야 받을 수 있어요.', pending('unemployment')],
        share: `${RATES.year}년 실업급여 예상 ${won(d * days)} (하루 ${won(d)} × ${days}일)`,
      };
    },
  },
  {
    id: 'hourly', tab: '시급',
    title: () => '시급 → 월급 계산',
    lead: '주휴수당을 포함한 월급을 계산해요.',
    empty: '시급과 근무시간을 입력해 주세요',
    fields: [
      { name: 'wage', label: '시급', hint: () => `${RATES.year}년 최저임금 ${won(RATES.minWage)}`, type: 'won', unit: '원', def: () => fmt(RATES.minWage) },
      { name: 'hours', label: '하루 근무시간', hint: '휴게시간 제외', type: 'num', unit: '시간', def: '8' },
      { name: 'days', label: '주 근무일수', type: 'num', unit: '일', def: '5' },
    ],
    calc(v) {
      const w = v.wage, h = Math.min(v.hours, 24), d = Math.min(v.days, 7);
      if (!w || !h || !d) return null;
      const weekly = h * d, hol = weekly >= 15 ? Math.min(weekly, 40) / 40 * 8 : 0;
      const mh = Math.round((weekly + hol) * 365 / 7 / 12), month = w * mh;
      return {
        label: '월 예상 급여 (세전)', value: won(month),
        sub: `월 ${mh}시간 기준 (주휴 포함)`,
        callout: w < RATES.minWage ? `<span class="warn">시급이 ${RATES.year}년 최저임금 ${won(RATES.minWage)}보다 낮아요</span>` : '',
        rows: [['주 근로시간', `${weekly}시간`], ['주휴시간', `${hol.toFixed(1)}시간`], ['주휴수당', won(w * hol)], ['주급 (주휴 포함)', won(w * (weekly + hol))], ['일급', won(w * h)]],
        notes: [hol ? '주휴수당은 그 주를 빠짐없이 출근했을 때만 생겨요.' : '주 15시간 미만이라 주휴수당이 없어요.', '연장·야간·휴일 가산수당은 포함하지 않았어요.'],
        share: `시급 ${won(w)} · 주 ${weekly}시간 → 월 ${won(month)} (주휴 포함)`,
      };
    },
  },
  {
    id: 'leave', tab: '연차',
    title: () => '연차 개수 계산',
    lead: '입사일 기준으로 지금 쓸 수 있는 연차를 알려드려요.',
    empty: '입사일을 입력해 주세요',
    fields: [
      { name: 'start', label: '입사일', type: 'date' },
      { name: 'ref', label: '기준일', hint: '비워 두면 오늘', type: 'date' },
    ],
    calc(v) {
      const s = new Date(v.start), r = v.ref ? new Date(v.ref) : new Date();
      if (!v.start || isNaN(s) || isNaN(r)) return null;
      if (r < s) return { label: '현재 연차', value: '-', sub: '기준일이 입사일보다 빨라요. 날짜를 확인해 주세요.' };
      const addM = (d, m) => { const x = new Date(d); x.setMonth(x.getMonth() + m); return x; };
      const rows = []; let cur = 0;
      if (r < addM(s, 12)) {
        cur = Math.min(11, Math.floor((r - s) / DAY / 30.4375));
        rows.push(['1년 미만', `${cur}일 (한 달 개근마다 1일)`]);
      } else {
        rows.push(['1년 미만', '최대 11일 (1년 지나면 소멸)']);
        for (let y = 1; addM(s, 12 * y) <= r && y < 60; y++) {
          cur = Math.min(25, 15 + Math.floor((y - 1) / 2));
          rows.push([`${y + 1}년차 · ${ymd(addM(s, 12 * y))}부터`, `${cur}일`]);
        }
      }
      return {
        label: '지금 발생한 연차', value: `${cur}일`,
        sub: `입사 ${fmt(Math.floor((r - s) / DAY))}일째`,
        rowsTitle: '연차 발생 내역', rows: rows.slice(-6),
        notes: ['5인 이상 사업장, 주 15시간 이상 근무 기준이에요.', '출근율이 80% 미만인 해에는 개근한 달마다 1일만 생겨요.', '회사가 1월 1일 기준으로 관리하면 개수가 다르게 보일 수 있어요.'],
        share: `입사 ${ymd(s)} → 현재 연차 ${cur}일`,
      };
    },
  },
];

// ── 화면 ─────────────────────────────────────────────────────
let cur = VIEWS.find(v => v.id === store.tab) || VIEWS[0];
if (YEARS.includes(store.year)) setYear(store.year);
let lastShare = '';

$('#app').innerHTML = `
<header class="top">
  <div class="bar"><strong>계산 기준 연도</strong><div class="years" id="years"></div></div>
  <nav class="tabs" id="tabs"></nav>
</header>
<main>
  <div id="view"></div>
  <section id="out" aria-live="polite"></section>
  <div id="ad" class="ad" hidden></div>
  <p class="foot">계산 결과는 참고용 추정치예요. 실제 금액은 회사와 공단의 산정 결과와 다를 수 있어요.</p>
</main>
<div class="toast" id="toast"></div>`;

const fval = f => typeof f === 'function' ? f() : f;
function fieldHTML(f) {
  const saved = (store.fields[cur.id] || {})[f.name];
  const val = saved != null ? saved : (fval(f.def) ?? '');
  const lab = `<span class="lab">${f.label}${f.hint ? `<small>${fval(f.hint)}</small>` : ''}</span>`;
  if (f.type === 'select') {
    return `<label class="field">${lab}<select name="${f.name}">${f.options.map(([k, t]) => `<option value="${k}"${String(k) === String(val) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  }
  if (f.type === 'date') return `<label class="field">${lab}<input type="date" name="${f.name}" value="${esc(val)}" min="1950-01-01" max="2099-12-31"></label>`;
  return `<label class="field">${lab}<span class="inp"><input name="${f.name}" data-kind="${f.type}" inputmode="${f.type === 'num' ? 'decimal' : 'numeric'}" placeholder="${f.ph || ''}" value="${esc(val)}" maxlength="12" enterkeyhint="done"><i>${f.unit}</i></span></label>`;
}

function renderChrome() {
  $('#years').innerHTML = YEARS.map(y => `<button type="button" data-y="${y}" class="${y === RATES.year ? 'on' : ''}">${y}년</button>`).join('');
  $('#tabs').innerHTML = VIEWS.map(v => `<button type="button" data-tab="${v.id}" class="${v === cur ? 'on' : ''}">${v.tab}</button>`).join('');
  const on = $('#tabs .on');
  if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function renderView() {
  $('#view').innerHTML = `<h1>${cur.title()}</h1><p class="lead">${cur.lead}</p><form id="f" autocomplete="off" novalidate>${cur.fields.map(fieldHTML).join('')}</form>`;
  update();
}
function values() {
  const out = {};
  cur.fields.forEach(f => {
    const el = $(`#f [name="${f.name}"]`);
    out[f.name] = ['man', 'won', 'num'].includes(f.type) ? num(el.value) : el.value;
  });
  return out;
}
function update() {
  let r = null;
  try { r = cur.calc(values()); } catch (e) { r = null; }
  const out = $('#out');
  if (!r) { lastShare = ''; out.innerHTML = `<div class="empty">${cur.empty}</div>`; return; }
  lastShare = r.share || '';
  const list = rows => rows.map(([k, v, c]) => `<div class="row${c ? ' ' + c : ''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const notes = (r.notes || []).filter(Boolean);
  out.innerHTML = `
  <div class="result">
    <div class="rl">${r.label}</div>
    <div class="rv">${r.value}</div>
    ${r.sub ? `<div class="rs">${r.sub}</div>` : ''}
    ${r.callout ? `<div class="callout">${r.callout}</div>` : ''}
  </div>
  ${r.rows && r.rows.length ? `<div class="card"><h2>${r.rowsTitle || '계산 내역'}</h2><dl>${list(r.rows)}</dl></div>` : ''}
  ${r.extra ? `<div class="card"><h2>${r.extraTitle}</h2><dl>${list(r.extra)}</dl></div>` : ''}
  ${notes.length ? `<ul class="notes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>` : ''}
  ${lastShare ? '<button type="button" class="cta" id="share">결과 공유하기</button>' : ''}`;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800);
}

// ── 입력·버튼 처리 ────────────────────────────────────────────
document.addEventListener('input', e => {
  const el = e.target;
  if (!el.name || !el.closest('#f')) return;
  if (el.dataset.kind === 'man' || el.dataset.kind === 'won') {
    const d = el.value.replace(/[^\d]/g, '').slice(0, 9);
    el.value = d ? Number(d).toLocaleString('ko-KR') : '';
  } else if (el.dataset.kind === 'num') {
    el.value = el.value.replace(/[^\d.]/g, '').slice(0, 4);
  }
  (store.fields[cur.id] = store.fields[cur.id] || {})[el.name] = el.value;
  save(); update();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('#f')) { e.preventDefault(); e.target.blur(); } });
document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) {
    cur = VIEWS.find(v => v.id === b.dataset.tab) || cur;
    store.tab = cur.id; save(); renderChrome(); renderView(); window.scrollTo(0, 0);
  } else if (b.dataset.y) {
    setYear(Number(b.dataset.y)); store.year = RATES.year; save(); renderChrome(); renderView();
  } else if (b.id === 'share' && lastShare) {
    const res = await shareResult(`[월급계산소] ${lastShare}`);
    if (res === 'copied') toast('결과를 복사했어요');
    else if (res === 'failed') toast('공유하지 못했어요. 다시 시도해 주세요');
  }
});

renderChrome();
renderView();
mountBanner($('#ad'));
