/* ─────────────────────────────────────────────
   scenes.js — 템플릿별 커버 연출 + 여는 인터랙션
   build(el, templateId, onOpen) 하나로 제작기 미리보기와 카드가 공유한다.
   ───────────────────────────────────────────── */
(function (g) {
  'use strict';

  const MARKUP = {
    giftbox: `<div class="gift">
        <div class="pop"></div>
        <div class="box"></div>
        <div class="lid"></div>
        <div class="bow"><i></i><i></i><b></b></div>
      </div>`,
    envelope: `<div class="env">
        <div class="body"></div>
        <div class="paper"><i></i><i></i><i></i><i></i></div>
        <div class="flap"></div>
        <div class="seal">✦</div>
      </div>`,
    cake: `<div class="cake">
        <div class="tier t2"><div class="candle"></div><div class="flame"></div><div class="smoke"></div></div>
        <div class="tier t1"></div>
      </div>`,
    scratch: `<div class="scratch">
        <div class="under"><span>🎉</span></div>
        <canvas></canvas>
      </div>`,
    balloon: `<div class="balloon-wrap">
        <div class="balloon"><span class="string"></span></div>
      </div>`,
    curtain: `<div class="curtain">
        <div class="star">✨</div>
        <div class="half l"></div><div class="half r"></div>
        <div class="rail"></div>
      </div>`,
    receipt: `<div class="rcpt">
        <div class="feed"><div class="slip">
          <b>THANK YOU</b>
          <p><span>마음</span><span>1</span></p>
          <p><span>진심</span><span>100%</span></p>
          <p class="sum"><span>TOTAL</span><span>♥</span></p>
          <i class="bar"></i>
        </div></div>
        <div class="printer"><span class="slot"></span><i class="led"></i></div>
      </div>`,
    story: `<div class="story">
        <div class="bars"><i></i><i></i><i></i></div>
        <div class="slides">
          <p data-i="0"></p><p data-i="1">전하고 싶은 말이</p><p data-i="2">있어요 💌</p>
        </div>
        <span class="next">탭 ›</span>
      </div>`,
    poll: `<div class="poll">
        <b class="q">카드, 열어볼까요?</b>
        <span class="opt" data-pct="50"><i></i><em>좋아요</em><u></u></span>
        <span class="opt" data-pct="50"><i></i><em>당연하죠</em><u></u></span>
      </div>`,
    zoom: `<div class="zoom">
        <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="track" cx="50" cy="50" r="46"/><circle class="prog" cx="50" cy="50" r="46"/>
        </svg>
        <div class="lens"><span class="tiny">💌</span></div>
      </div>`,
    tree: `<div class="tree">
        <i class="star">★</i>
        <div class="leaf l1"></div><div class="leaf l2"></div>
        <u class="orn o1"></u><u class="orn o2"></u><u class="orn o3"></u>
        <div class="trunk"></div><div class="pot"></div>
      </div>`
  };

  const SOUND = { giftbox:'pop', envelope:'up', cake:'down', scratch:'up', balloon:'pop', curtain:'up',
                  receipt:'up', story:'up', poll:'pop', zoom:'up', tree:'up' };

  const blip = k => { try { g.BGM && g.BGM.blip(k); } catch (e) {} };
  const onKey = (el, fn) => el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
  });

  /* 스토리: 탭할 때마다 한 장씩 넘어가고, 마지막 장 다음에 열린다 */
  function initStory(el, open, opt) {
    const slides = el.querySelectorAll('.slides p'), bars = el.querySelectorAll('.bars i');
    slides[0].textContent = opt && opt.to ? `${opt.to}에게` : '잠깐만요';
    let i = 0;
    const show = () => {
      slides.forEach((p, n) => p.classList.toggle('on', n === i));
      bars.forEach((b, n) => b.classList.toggle('on', n <= i));
    };
    const next = () => {
      if (i >= slides.length - 1) return open();
      i++; show(); blip('up');
    };
    show();
    el.addEventListener('click', next);
    onKey(el, next);
  }

  /* 투표 스티커: 하나를 고르면 결과 막대가 차오른 뒤 열린다 */
  function initPoll(el, open) {
    let done = false;
    const pick = opt => {
      if (done) return;
      done = true;
      const opts = el.querySelectorAll('.opt');
      opts.forEach(o => {
        const mine = o === opt;
        o.classList.toggle('mine', mine);
        o.style.setProperty('--w', (mine ? 100 : 0) + '%');
        o.querySelector('u').textContent = mine ? '100%' : '0%';
      });
      el.querySelector('.poll').classList.add('voted');
      blip('pop');
      setTimeout(open, 850);
    };
    el.addEventListener('click', e => pick(e.target.closest('.opt') || el.querySelector('.opt')));
    onKey(el, () => pick(el.querySelector('.opt')));
  }

  /* 확대: 누르고 있는 동안 커지고, 손을 떼면 다시 작아진다 */
  function initZoom(el, open) {
    const box = el.querySelector('.zoom');
    let p = 0, holding = false, done = false, raf = null, last = 0;
    const frame = t => {
      const dt = Math.min(50, t - (last || t)); last = t;
      p = Math.max(0, Math.min(1, p + (holding ? dt / 1300 : -dt / 500)));
      box.style.setProperty('--p', p.toFixed(3));
      if (p >= 1 && !done) { done = true; raf = null; return open(); }
      raf = (holding || p > 0) ? requestAnimationFrame(frame) : null;
    };
    const kick = () => { last = 0; if (!raf) raf = requestAnimationFrame(frame); };
    el.addEventListener('pointerdown', e => { if (done) return; holding = true; kick(); e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n =>
      el.addEventListener(n, () => { holding = false; }));
    el.addEventListener('contextmenu', e => e.preventDefault());
    onKey(el, open);
  }

  /* 트리: 탭할 때마다 장식이 하나씩 켜지고, 별까지 켜지면 열린다 */
  function initTree(el, open) {
    const lights = [...el.querySelectorAll('.orn'), el.querySelector('.star')];
    let n = 0;
    const tap = () => {
      if (n >= lights.length) return;
      lights[n++].classList.add('lit');
      if (n >= lights.length) setTimeout(open, 520); else blip('up');
    };
    el.addEventListener('click', tap);
    onKey(el, tap);
  }

  const INIT = { story: initStory, poll: initPoll, zoom: initZoom, tree: initTree };

  /* 스크래치 카드: 은박을 문질러 지우는 캔버스 */
  function initScratch(root, done) {
    const cvs = root.querySelector('canvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    let finished = false, drawing = false, sampled = 0;

    function paint() {
      const r = cvs.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cvs.width = Math.max(1, r.width * dpr);
      cvs.height = Math.max(1, r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gr = ctx.createLinearGradient(0, 0, r.width, r.height);
      gr.addColorStop(0, '#c9ccd6'); gr.addColorStop(.35, '#9aa0b0');
      gr.addColorStop(.55, '#dfe3ea'); gr.addColorStop(1, '#8e93a3');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, r.width, r.height);
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('여기를 문질러 주세요', r.width / 2, r.height / 2 + 5);
      ctx.globalCompositeOperation = 'destination-out';
    }

    function pos(e) {
      const r = cvs.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      return { x: p.clientX - r.left, y: p.clientY - r.top };
    }

    function scratchAt(e) {
      if (finished) return;
      const { x, y } = pos(e);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(22, cvs.clientWidth * .09), 0, 6.283);
      ctx.fill();
      if (++sampled % 8 === 0) check();
    }

    function check() {
      const d = ctx.getImageData(0, 0, cvs.width, cvs.height).data;
      let clear = 0, total = 0;
      for (let i = 3; i < d.length; i += 4 * 40) { total++; if (d[i] < 40) clear++; }
      if (total && clear / total > .42) { finished = true; done(); }
    }

    const start = e => { drawing = true; scratchAt(e); e.preventDefault(); };
    const move = e => { if (drawing) { scratchAt(e); e.preventDefault(); } };
    const end = () => { drawing = false; if (!finished) check(); };

    cvs.addEventListener('pointerdown', start);
    cvs.addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('resize', () => { if (!finished) paint(); });
    requestAnimationFrame(paint);
  }

  /**
   * @param {HTMLElement} el   .scene 요소
   * @param {string} tpl       템플릿 id
   * @param {Function} onOpen  열렸을 때 호출
   * @param {Object} [opt]     {emoji:'🎉'} 스크래치 밑그림
   */
  function build(el, tpl, onOpen, opt) {
    const id = MARKUP[tpl] ? tpl : 'giftbox';
    el.className = 'scene';
    el.dataset.tpl = id;
    el.innerHTML = MARKUP[id];

    let opened = false;
    function open() {
      if (opened) return;
      opened = true;
      el.classList.add('is-open');
      blip(SOUND[id]);
      // 영수증은 종이가 다 나올 때까지 잠깐 보여준 뒤 넘어간다
      if (onOpen) setTimeout(onOpen, id === 'receipt' ? 900 : 0);
    }

    if (id === 'scratch') {
      if (opt && opt.emoji) el.querySelector('.under span').textContent = opt.emoji;
      initScratch(el, open);
    } else if (INIT[id]) {
      INIT[id](el, open, opt);
    } else {
      el.addEventListener('click', open);
      onKey(el, open);
    }
    return { open, isOpen: () => opened };
  }

  g.Scenes = { build, MARKUP };
})(window);
