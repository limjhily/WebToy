/*
 * 보이스 스튜디오 서버 — 외부 라이브러리 없이 Node만으로 동작합니다.
 *
 *   node voice/server.js            → http://localhost:8787
 *
 * 하는 일
 *   1) voice/public 의 화면 파일을 내려줍니다.
 *   2) 화면 대신 ElevenLabs / Typecast 에 요청을 보냅니다.
 *      (API 키는 서버에만 있고 브라우저로는 절대 나가지 않습니다.)
 *
 * 환경 변수
 *   PORT                 포트 (기본 8787)
 *   ELEVENLABS_API_KEY   ElevenLabs 키
 *   TYPECAST_API_KEY     Typecast 키
 *   ACCESS_CODE          정하면 이 코드를 아는 사람만 음성을 만들 수 있습니다.
 *   MAX_CHARS            한 번에 만들 수 있는 글자 수 (기본 500)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 8787;
const MAX_CHARS = Number(process.env.MAX_CHARS) || 500;
const ACCESS_CODE = process.env.ACCESS_CODE || '';
const EL_KEY = process.env.ELEVENLABS_API_KEY || 'dummy';
const TC_KEY = process.env.TYPECAST_API_KEY || 'dummy';
const PUBLIC = path.join(__dirname, 'public');

const EL = 'https://api.elevenlabs.io';
const TC = 'https://api.typecast.ai';

/* ---------- 목소리 목록 (10분 동안 기억해 둠) ---------- */
const cache = {};
async function cached(key, loader) {
  const hit = cache[key];
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;
  const data = await loader();
  cache[key] = { at: Date.now(), data };
  return data;
}

async function getJson(url, headers) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

const GENDER = { male: '남성', female: '여성' };

function loadElevenVoices() {
  return cached('el', async () => {
    const j = await getJson(`${EL}/v1/voices`, { 'xi-api-key': EL_KEY });
    return j.voices.map(v => ({
      id: v.voice_id,
      name: v.name.split(' - ')[0],
      desc: v.name.split(' - ')[1] || (v.labels && v.labels.descriptive) || '',
      gender: GENDER[v.labels && v.labels.gender] || '',
      preview: v.preview_url || '',
      emotions: [],
    }));
  });
}

function loadTypecastVoices() {
  return cached('tc', async () => {
    const j = await getJson(`${TC}/v2/voices?model=ssfm-v30`, { 'X-API-KEY': TC_KEY });
    return j.map(v => ({
      id: v.voice_id,
      name: v.voice_name,
      desc: (v.use_cases || []).join(', '),
      gender: GENDER[v.gender] || '',
      preview: '',
      emotions: ((v.models || []).find(m => m.version === 'ssfm-v30') || {}).emotions || ['normal'],
    }));
  });
}

/* ---------- 음성 만들기 ---------- */
const clamp = (n, lo, hi, d) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, +n)) : d);

function elevenTts(b) {
  return fetch(`${EL}/v1/text-to-speech/${encodeURIComponent(b.voice)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': EL_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      text: b.text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        speed: clamp(b.speed, 0.7, 1.2, 1),
        stability: clamp(b.stability, 0, 1, 0.5),
        similarity_boost: 0.75,
      },
    }),
  });
}

function typecastTts(b) {
  return fetch(`${TC}/v1/text-to-speech`, {
    method: 'POST',
    headers: { 'X-API-KEY': TC_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      voice_id: b.voice,
      text: b.text,
      model: 'ssfm-v30',
      prompt: {
        emotion_type: 'preset',
        emotion_preset: String(b.emotion || 'normal'),
        emotion_intensity: clamp(b.intensity, 0, 2, 1),
      },
      output: {
        audio_format: 'mp3',
        audio_tempo: clamp(b.speed, 0.5, 2, 1),
        audio_pitch: Math.round(clamp(b.pitch, -12, 12, 0)),
        volume: 100,
      },
    }),
  });
}

/* ---------- HTTP ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 64 * 1024) { reject(new Error('요청이 너무 큽니다.')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new Error('잘못된 요청입니다.')); }
    });
    req.on('error', reject);
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');

  if (url.pathname === '/api/config') {
    return send(res, 200, { maxChars: MAX_CHARS, needCode: !!ACCESS_CODE });
  }

  if (url.pathname === '/api/voices') {
    const p = url.searchParams.get('provider');
    const list = p === 'elevenlabs' ? await loadElevenVoices() : await loadTypecastVoices();
    return send(res, 200, list);
  }

  if (url.pathname === '/api/tts' && req.method === 'POST') {
    const b = await readBody(req);
    if (ACCESS_CODE && b.code !== ACCESS_CODE) return send(res, 401, { error: '접속 코드가 맞지 않습니다.' });
    b.text = String(b.text || '').trim();
    if (!b.text) return send(res, 400, { error: '읽을 문장을 입력해 주세요.' });
    if (b.text.length > MAX_CHARS) return send(res, 400, { error: `한 번에 ${MAX_CHARS}자까지 만들 수 있습니다.` });
    if (!/^[\w-]{6,64}$/.test(String(b.voice || ''))) return send(res, 400, { error: '목소리를 골라 주세요.' });

    const r = b.provider === 'elevenlabs' ? await elevenTts(b) : await typecastTts(b);
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      console.error('[tts]', b.provider, r.status, detail);
      return send(res, 502, { error: `음성 서비스가 요청을 거절했습니다 (${r.status}).`, detail });
    }
    return send(res, 200, Buffer.from(await r.arrayBuffer()), 'audio/mpeg');
  }

  if (url.pathname.startsWith('/api/')) return send(res, 404, { error: '없는 주소입니다.' });

  // 화면 파일
  const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, '찾을 수 없습니다.', 'text/plain; charset=utf-8');
  }
  send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
}

http.createServer((req, res) => {
  handle(req, res).catch(e => {
    console.error('[error]', e.message);
    if (!res.headersSent) send(res, 500, { error: e.message });
  });
}).listen(PORT, () => console.log(`보이스 스튜디오: http://localhost:${PORT}`));
