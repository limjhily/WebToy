
const { chromium } = require('playwright');
(async () => {
  const [html, out, w, h, burstN, burstMs] = process.argv.slice(2);
  const W = +w, H = +h, N = +burstN, MS = +burstMs;
  const b = await chromium.launch({ args: ['--no-sandbox', '--force-color-profile=srgb'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message)));
  await p.goto('file://' + html);
  await p.waitForLoadState('networkidle').catch(()=>{});
  await p.waitForTimeout(2500);                        // 웹폰트가 자리잡을 때까지
  await p.addStyleTag({ content: '#hud{display:none!important}' });

  const total = await p.evaluate(() => document.querySelectorAll('.slide').length);
  const manifest = [];
  for (let i = 0; i < total; i++) {
    // 슬라이드를 '껐다 켜서' 등장 모션을 처음부터 재생시킨다
    await p.evaluate(n => {
      const els = document.querySelectorAll('.slide');
      els.forEach(e => e.classList.remove('on'));
      void els[n].offsetWidth;
      els[n].classList.add('on');
      document.getElementById('bar').style.width = ((n+1)/els.length*100) + '%';
    }, i);
    const shots = [];
    for (let k = 0; k < N; k++) {
      const f = `${out}/s${String(i).padStart(2,'0')}_${String(k).padStart(3,'0')}.png`;
      await p.screenshot({ path: f });
      shots.push(f);
      await p.waitForTimeout(MS);
    }
    await p.waitForTimeout(900);                        // 모션이 완전히 끝난 뒤
    const still = `${out}/s${String(i).padStart(2,'0')}_still.png`;
    await p.screenshot({ path: still });
    manifest.push({ slide: i, burst: shots, still });
    process.stdout.write(`  슬라이드 ${i+1}/${total}\r`);
  }
  require('fs').writeFileSync(`${out}/frames.json`,
    JSON.stringify({ width: W, height: H, burstMs: MS, slides: manifest }, null, 1));
  console.log(`\n캡처 완료: 슬라이드 ${total}장` + (errs.length ? `  (오류 ${errs.length})` : ''));
  if (errs.length) console.log('  ' + errs.slice(0,3).join('\n  '));
  await b.close();
})();
