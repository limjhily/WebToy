// 웹사이트(sites/01-salary-calc)의 요율·계산 파일을 미니앱이 쓸 수 있는 모듈로 묶습니다.
// 요율은 웹사이트 쪽 한 곳만 고치면 미니앱에도 반영됩니다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const assets = resolve(here, '../../../sites/01-salary-calc/assets');
const out = resolve(here, '../src/generated/engine.js');

const body = ['rates.js', 'calc.js'].map(f => readFileSync(resolve(assets, f), 'utf8')).join('\n');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `// 자동 생성 파일입니다. 직접 고치지 말고 sites/01-salary-calc/assets 를 고치세요.
${body}
export { insurance, netSalary, cut10 };
export const RATES = window.RATES;
export const BY = window.RATES_BY_YEAR;
export const withYear = window.withYear;
`);
console.log('engine.js 생성 완료');
