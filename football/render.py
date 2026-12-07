#!/usr/bin/env python3
"""보드 HTML을 슬라이드별 프레임으로 캡처한다. (영상 만들기 1단계)

슬라이드가 바뀔 때 요소가 올라오는 모션이 있으므로,
각 슬라이드의 앞부분만 여러 장 찍고(= 움직임 보존) 나머지는 정지 화면 한 장으로 둔다.
프레임 수천 장을 찍지 않아도 되므로 빠르다.

사용법:  python3 render.py dist/board-2026-11-28-ko.html [--out frames/ko] [--vertical]
결과:    <out>/slide00_000.png …  +  <out>/frames.json (슬라이드별 프레임 목록)
"""
import argparse, json, os, shutil, subprocess, sys, textwrap

HERE = os.path.dirname(os.path.abspath(__file__))

JS = r"""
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
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("html")
    ap.add_argument("--out", default=None)
    ap.add_argument("--vertical", action="store_true", help="Shorts(1080x1920)")
    ap.add_argument("--burst", type=int, default=20, help="슬라이드 앞부분에서 찍을 장 수")
    ap.add_argument("--burst-ms", type=int, default=60, help="그 장들 사이 간격(ms)")
    a = ap.parse_args()

    html = os.path.abspath(a.html)
    if not os.path.exists(html):
        sys.exit(f"없는 파일: {html}")
    out = os.path.abspath(a.out or os.path.join(
        HERE, "dist", "frames", os.path.splitext(os.path.basename(html))[0]))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out, exist_ok=True)

    w, h = (1080, 1920) if a.vertical else (1920, 1080)
    print(f"캡처 {os.path.basename(html)}  {w}x{h} → {out}")

    js = os.path.join(out, "_capture.js")
    open(js, "w").write(JS)
    r = subprocess.run(["node", js, html, out, str(w), str(h),
                        str(a.burst), str(a.burst_ms)],
                       cwd="/tmp", text=True)
    if r.returncode != 0:
        sys.exit("캡처 실패")
    print(f"프레임 → {out}")


if __name__ == "__main__":
    main()
