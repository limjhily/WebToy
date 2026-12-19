// 연도별 요율 모음 — 새 연도가 확정되면 BY 에 한 줄만 추가하면 됩니다.
// 출처: 최저임금 고시(고용노동부), 건강보험정책심의위원회·장기요양위원회 의결(보건복지부), 국민연금법 부칙, 고용보험법 시행령
// 마지막 확인: 2026-12-19
(function(){
  // 연도와 무관하게 같은 값 (2026·2027 세법 개정에서 근로소득 세율·공제는 변동 없음)
  const common = {
    // 근로소득공제 (총급여 기준)
    earnedDeduction: [
      [5000000, 0.70, 0],
      [15000000, 0.40, 3500000],
      [45000000, 0.15, 7500000],
      [100000000, 0.05, 12000000],
      [Infinity, 0.02, 14750000]
    ],
    earnedDeductionMax: 20000000,
    basicDeduction: 1500000,        // 인적공제 1인당
    // 종합소득세 기본세율 (과세표준 상한, 세율, 누진공제)
    brackets: [
      [14000000, 0.06, 0],
      [50000000, 0.15, 1260000],
      [88000000, 0.24, 5760000],
      [150000000, 0.35, 15440000],
      [300000000, 0.38, 19940000],
      [500000000, 0.40, 25940000],
      [1000000000, 0.42, 35940000],
      [Infinity, 0.45, 65940000]
    ],
    localTax: 0.10,                 // 지방소득세 = 소득세의 10%
    // 실업급여 소정급여일수 [연령][가입기간 구간]
    unemploymentDays: {
      under50: [120, 150, 180, 210, 240],
      over50:  [120, 180, 210, 240, 270]
    },
    unemploymentTenure: [1, 3, 5, 10]
  };
  const BY = {
    2026: {
      year: 2026,
      minWage: 10320,
      pension: { rate: 0.0475, minBase: 410000, maxBase: 6590000 }, // 전체 9.5%
      health: 0.03595,                    // 전체 7.19%
      longCare: 0.9448 / 7.19,            // 장기요양 = 건강보험료 × (0.9448% ÷ 7.19%) ≒ 13.14%
      longCareLabel: '13.14%',
      employment: 0.009,                  // 실업급여 계정 근로자 0.9%
      unemployment: { dailyMax: 68100, dailyMin: 66048, rate: 0.6 },
      notes: {}
    },
    2027: {
      year: 2027,
      minWage: 10700,                     // 2026.8.5 고시, 월 2,236,300원(209시간)
      pension: { rate: 0.05, minBase: 410000, maxBase: 6590000 },   // 전체 10.0% (법정). 상·하한은 2027.6까지, 7월에 다시 바뀜
      health: 0.03595,                    // 7.19% 동결 (2026.9.8 의결)
      longCare: 0.9994 / 7.19,            // ≒ 13.90% (2026.10.30 의결)
      longCareLabel: '13.90%',
      employment: 0.009,                  // 1.0% 인상안은 시행령 개정 전이라 현행 유지
      unemployment: { dailyMax: 68100, dailyMin: 68480, rate: 0.6 }, // 하한 = 10,700 × 80% × 8시간. 하한이 상한보다 높음
      notes: {
        employment: '고용보험료율을 0.9% → 1.0%로 올리는 정부안은 아직 확정 전이라 현행 0.9%로 계산합니다. 확정되면 월급 300만 원 기준 월 3,000원이 더 공제됩니다.',
        unemployment: '실업급여 상한액(현행 68,100원)을 하한액의 103%로 올리는 개편안은 확정 전입니다. 현행 규정으로는 하한액 68,480원이 상한보다 높아 하한액이 적용됩니다.'
      }
    }
  };
  // 기준연도 선택: 주소의 ?y= → 이전에 고른 값 → 오늘 날짜
  function pick(){
    let y = Number(new URLSearchParams(location.search).get('y'));
    if(!BY[y]){ try{ y = Number(localStorage.getItem('rateYear')); }catch(e){} }
    if(!BY[y]) y = new Date().getFullYear();
    if(!BY[y]) y = y < 2026 ? 2026 : 2027;
    return y;
  }
  const year = pick();
  window.RATES_BY_YEAR = BY;
  window.RATES = Object.assign({}, common, BY[year]);
  // 연도를 바꾸고 같은 입력값으로 다시 계산 (입력값은 주소 # 뒤에 저장되어 유지됨)
  window.setRateYear = function(y){
    try{ localStorage.setItem('rateYear', String(y)); }catch(e){}
    const u = new URL(location.href);
    if(u.searchParams.has('y')){ u.searchParams.delete('y'); location.href = u.toString(); }
    else location.reload();
  };
  // 다른 연도 요율로 잠깐 계산해 보기 (연도 비교용)
  window.withYear = function(y, fn){
    const keep = Object.assign({}, BY[window.RATES.year]);
    Object.assign(window.RATES, BY[y]);
    try{ return fn(); } finally { Object.assign(window.RATES, keep); }
  };
  // 화면에 연도 전환 버튼과 미확정 안내를 넣습니다.
  document.addEventListener('DOMContentLoaded', function(){
    document.querySelectorAll('.yr').forEach(function(e){ e.textContent = year; });
    const box = document.querySelector('[data-year-switch]');
    if(!box) return;
    box.className = 'year-switch';
    box.innerHTML = '<span>기준연도</span>' + Object.keys(BY).map(function(y){
      return '<button type="button" data-y="' + y + '"' + (Number(y) === year ? ' class="on"' : '') + '>' + y + '년</button>';
    }).join('');
    box.querySelectorAll('button').forEach(function(b){ b.onclick = function(){ if(Number(b.dataset.y) !== year) window.setRateYear(b.dataset.y); }; });
    // data-notes="employment" 처럼 그 페이지와 관련된 안내만 보여줍니다.
    const notes = (box.getAttribute('data-notes') || '').split(' ').map(function(k){ return BY[year].notes[k]; }).filter(Boolean);
    if(notes.length){
      box.insertAdjacentHTML('afterend', '<div class="pending"><b>' + year + '년 미확정 항목</b><ul>' + notes.map(function(n){ return '<li>' + n + '</li>'; }).join('') + '</ul></div>');
    }
  });
})();
