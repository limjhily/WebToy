/* samples.js — 체험용 "탁자 위 옷 사진"을 그림으로 만들어 냅니다 (실제 사진 없이도 써 볼 수 있게) */
const SAMPLES = [
  { name: '에센셜 코튼 티셔츠', cat: 'top', price: 29000, sale: 23900, material: '면 100%', sizes: ['M', 'L', 'XL'], concept: 'minimal',
    table: '#b98f62', cloth: '#232f52',
    path: 'M300 170Q400 235 500 170L640 230L700 370L610 410L570 340L570 680L230 680L230 340L190 410L100 370L160 230Z' },
  { name: '오버핏 스웨트셔츠', cat: 'knit', price: 45000, sale: 0, material: '면 80% 폴리 20%', sizes: ['FREE'], concept: 'street',
    table: '#4a3527', cloth: '#e9e2d0',
    path: 'M310 160Q400 215 490 160L610 210L720 600L640 625L580 400L575 670L225 670L220 400L160 625L80 600L190 210Z' },
  { name: '와이드 코튼 팬츠', cat: 'pants', price: 52000, sale: 46800, material: '면 97% 스판 3%', sizes: ['S', 'M', 'L'], concept: 'natural',
    table: '#d9cdb8', cloth: '#5c6846',
    path: 'M270 110L530 110L570 700L425 700L400 300L375 700L230 700Z' }
];

function drawSample(s) {
  const c = document.createElement('canvas');
  c.width = c.height = 800;
  const x = c.getContext('2d');
  x.fillStyle = s.table; x.fillRect(0, 0, 800, 800);
  // 나뭇결
  for (let i = 0; i < 90; i++) {
    const y = (i * 53) % 800;
    x.strokeStyle = `rgba(${i % 2 ? '0,0,0' : '255,255,255'},${0.03 + (i % 5) * 0.008})`;
    x.lineWidth = 1 + (i % 3);
    x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(260, y + (i % 7) - 3, 540, y - (i % 5) + 2, 800, y + (i % 4)); x.stroke();
  }
  const path = new Path2D(s.path);
  // 탁자에 드리운 옅은 그림자
  x.save(); x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 22; x.shadowOffsetY = 8;
  x.fillStyle = s.cloth; x.fill(path); x.restore();
  // 옷감의 명암과 박음질
  x.save(); x.clip(path);
  const g = x.createLinearGradient(100, 0, 700, 0);
  g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(.35, 'rgba(255,255,255,.07)');
  g.addColorStop(.65, 'rgba(255,255,255,.03)'); g.addColorStop(1, 'rgba(0,0,0,.18)');
  x.fillStyle = g; x.fillRect(0, 0, 800, 800);
  x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = 2; x.setLineDash([7, 5]);
  x.strokeRect(215, 655, 370, 60);
  x.restore();
  x.strokeStyle = 'rgba(0,0,0,.2)'; x.lineWidth = 2; x.stroke(path);
  return c;
}
