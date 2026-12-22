#!/usr/bin/env node
// 나라장터 입찰공고에서 내 업종 공고만 골라 보기 좋은 목록(HTML)으로 만듭니다.
// 사용법:  node bid-watch.mjs            (실제 조회. 공공데이터포털 인증키 필요)
//          node bid-watch.mjs --sample   (인증키 없이 가짜 샘플로 동작 확인)
// 인증키는 이 폴더의 .env 파일에  DATA_GO_KR_KEY=발급받은키  한 줄로 넣습니다. (.env 는 git에 올라가지 않습니다)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(resolve(here, 'config.json'), 'utf8'));
const SAMPLE = process.argv.includes('--sample');
const outDir = resolve(here, 'out');

// 조달청_나라장터 입찰공고정보서비스 (공공데이터포털 15129394)
const BASE = 'https://apis.data.go.kr/1230000/ad/BidPublicInfoService';
const OPS = { 물품: 'getBidPblancListInfoThngPPSSrch', 용역: 'getBidPblancListInfoServcPPSSrch', 공사: 'getBidPblancListInfoCnstwkPPSSrch' };

function readKey() {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY.trim();
  const f = resolve(here, '.env');
  if (existsSync(f)) {
    const m = readFileSync(f, 'utf8').match(/^\s*DATA_GO_KR_KEY\s*=\s*(.+)\s*$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}
const pad = n => String(n).padStart(2, '0');
const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => (Number(n) > 0 ? Math.round(Number(n)).toLocaleString('ko-KR') + '원' : '-');

// 한 종류(물품/용역)의 공고를 기간 안에서 모두 가져옵니다.
async function fetchKind(kind, key, from, to) {
  const items = [];
  const k = key.includes('%') ? key : encodeURIComponent(key); // 포털이 주는 '인코딩 키'와 '디코딩 키' 둘 다 받기
  for (let page = 1; page <= 20; page++) {
    const url = `${BASE}/${OPS[kind]}?serviceKey=${k}&pageNo=${page}&numOfRows=999&type=json&inqryDiv=1&inqryBgnDt=${stamp(from)}0000&inqryEndDt=${stamp(to)}2359`;
    const res = await fetch(url);
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch (e) {
      throw new Error(`[${kind}] 응답을 읽지 못했습니다 (HTTP ${res.status}). 인증키가 틀렸거나 활용신청이 아직 승인 전일 수 있습니다.\n응답 앞부분: ${text.slice(0, 300)}`);
    }
    const head = json.response?.header ?? json['nkoneps.com.response.ResponseError']?.header ?? {};
    if (head.resultCode && head.resultCode !== '00') throw new Error(`[${kind}] API 오류 ${head.resultCode}: ${head.resultMsg}`);
    const body = json.response?.body ?? {};
    const list = Array.isArray(body.items) ? body.items : body.items?.item ? [].concat(body.items.item) : [];
    items.push(...list);
    if (!list.length || items.length >= Number(body.totalCount || 0)) break;
  }
  return items.map(x => ({ ...x, _kind: kind }));
}

// API 필드 이름을 화면용 이름으로 정리
function normalize(x) {
  return {
    kind: x._kind,
    no: [x.bidNtceNo, x.bidNtceOrd].filter(Boolean).join('-'),
    title: x.bidNtceNm || '',
    agency: x.dminsttNm || x.ntceInsttNm || '',
    posted: x.bidNtceDt || x.rgstDt || '',
    close: x.bidClseDt || '',
    price: Number(x.presmptPrce || x.asignBdgtAmt || 0),
    method: [x.cntrctCnclsMthdNm, x.sucsfbidMthdNm].filter(Boolean).join(' · '),
    type: x.ntceKindNm || '',
    url: x.bidNtceDtlUrl || x.bidNtceUrl || '',
  };
}
function match(b) {
  const t = b.title;
  const hit = cfg.include.filter(w => t.includes(w));
  if (!hit.length) return null;
  if (cfg.exclude.some(w => t.includes(w))) return null;
  if (cfg.minPrice && b.price && b.price < cfg.minPrice) return null;
  if (cfg.maxPrice && b.price && b.price > cfg.maxPrice) return null;
  if (cfg.agencies?.length && !cfg.agencies.some(a => b.agency.includes(a))) return null;
  return { ...b, hit };
}
function daysLeft(close) {
  const d = new Date(String(close).replace(' ', 'T'));
  return isNaN(d) ? null : Math.ceil((d - new Date()) / 864e5);
}
function html(list, total, from, to) {
  const rows = list.map(b => {
    const left = daysLeft(b.close);
    const badge = left == null ? '' : left < 0 ? '<span class="b end">마감</span>' : `<span class="b${left <= 3 ? ' hot' : ''}">D-${left}</span>`;
    const title = /^https:\/\//.test(b.url) ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.title)}</a>` : esc(b.title);
    return `<article${b.isNew ? ' class="new"' : ''}><h2>${b.isNew ? '<span class="b n">새 공고</span>' : ''}${badge}${title}</h2>
<p class="m">${esc(b.agency)} · ${esc(b.kind)}${b.type ? ' · ' + esc(b.type) : ''}</p>
<dl><div><dt>추정가격</dt><dd>${won(b.price)}</dd></div><div><dt>마감</dt><dd>${esc(b.close || '-')}</dd></div><div><dt>방식</dt><dd>${esc(b.method || '-')}</dd></div></dl>
<p class="k">걸린 단어: ${b.hit.map(esc).join(', ')} · 공고번호 ${esc(b.no)}</p></article>`;
  }).join('\n');
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>입찰 알림 ${stamp(to)}</title>
<style>body{margin:0;background:#f2f4f6;color:#191f28;font:16px/1.5 -apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;word-break:keep-all}
main{max-width:720px;margin:0 auto;padding:20px 16px 60px}h1{font-size:22px;margin:0 0 4px}.s{color:#6b7684;margin:0 0 16px;font-size:14px}
article{background:#fff;border-radius:16px;padding:16px 18px;margin-bottom:10px;border:2px solid transparent}article.new{border-color:#3182f6}
h2{font-size:17px;margin:0 0 4px;line-height:1.4}a{color:#191f28}.m{margin:0 0 10px;color:#4e5968;font-size:14px}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0}dt{font-size:12px;color:#8b95a1}dd{margin:0;font-weight:600;font-size:14px}
.k{margin:10px 0 0;font-size:12px;color:#8b95a1}.b{display:inline-block;font-size:12px;font-weight:700;padding:1px 7px;border-radius:6px;background:#e5e8eb;color:#4e5968;margin-right:6px;vertical-align:2px}
.b.hot{background:#ffeeee;color:#f04452}.b.n{background:#3182f6;color:#fff}.b.end{background:#191f28;color:#fff}
@media(max-width:480px){dl{grid-template-columns:1fr 1fr}}</style>
<main><h1>내 업종 입찰 공고 ${list.length}건</h1>
<p class="s">${stamp(from)} ~ ${stamp(to)} 게시 · 전체 ${total.toLocaleString('ko-KR')}건 중 선별${SAMPLE ? ' · <b>가짜 샘플 데이터입니다</b>' : ''}</p>
${rows || '<article><h2>조건에 맞는 공고가 없습니다</h2><p class="m">config.json 의 include 단어를 늘려 보세요.</p></article>'}
</main></html>`;
}

const to = new Date(), from = new Date(Date.now() - (cfg.days - 1) * 864e5);
let raw = [];
if (SAMPLE) {
  raw = JSON.parse(readFileSync(resolve(here, 'sample.json'), 'utf8')).items;
} else {
  const key = readKey();
  if (!key) { console.error('인증키가 없습니다. 이 폴더에 .env 파일을 만들고  DATA_GO_KR_KEY=발급받은키  를 넣어 주세요. (README 참고)'); process.exit(1); }
  for (const kind of cfg.kinds) raw.push(...await fetchKind(kind, key, from, to));
}
mkdirSync(outDir, { recursive: true });
const seenFile = resolve(outDir, SAMPLE ? 'seen-sample.json' : 'seen.json');
const seen = new Set(existsSync(seenFile) ? JSON.parse(readFileSync(seenFile, 'utf8')) : []);
const byNo = new Map();
for (const b of raw.map(normalize).map(match).filter(Boolean)) byNo.set(b.no || b.title, b); // 같은 공고 중복 제거
const list = [...byNo.values()].map(b => ({ ...b, isNew: !seen.has(b.no) }))
  .sort((a, b) => ((daysLeft(a.close) < 0) - (daysLeft(b.close) < 0)) || (b.isNew - a.isNew) || String(a.close || '9').localeCompare(String(b.close || '9'))); // 마감 지난 공고는 맨 아래
list.forEach(b => seen.add(b.no));
writeFileSync(seenFile, JSON.stringify([...seen].slice(-5000)));
const file = resolve(outDir, SAMPLE ? 'sample.html' : 'latest.html');
writeFileSync(file, html(list, raw.length, from, to));
writeFileSync(resolve(outDir, SAMPLE ? 'sample-result.json' : 'latest.json'), JSON.stringify(list, null, 2));
console.log(`전체 ${raw.length}건 중 ${list.length}건 선별 (새 공고 ${list.filter(b => b.isNew).length}건)`);
list.slice(0, 5).forEach(b => console.log(` - [${b.kind}] ${b.title} / ${b.agency} / ${won(b.price)} / 마감 ${b.close}`));
console.log(`결과 파일: ${file}`);
