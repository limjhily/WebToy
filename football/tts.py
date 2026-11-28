#!/usr/bin/env python3
"""대본(.md)을 슬라이드 단위 음성 파일로 굽는다. (Typecast)

사용법:  python3 tts.py [dist/script-....md] [--voice tc_...] [--dry]
결과:    dist/audio-<날짜>/01-오프닝.mp3 … (편집 프로그램에 그대로 얹으면 됨)

편집할 때 파일 하나가 보드 슬라이드 하나에 대응합니다.
"""
import argparse, glob, json, os, re, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
API = "https://api.typecast.ai/v1/text-to-speech"

# 언어별 기본 목소리. 바꾸려면 --voice 로 덮어쓰거나 여기를 고치세요.
#   목록:  curl -s https://api.typecast.ai/v1/voices
VOICES = {
    "ko": ("tc_6af54d77f4d336c400d1370d", "kor"),   # Jinheon
    "en": ("tc_6aebeb819569c33a9ae4d6bc", "eng"),   # Alistair
    "es": ("tc_6ad958fa8cb18b4a0e13d864", "spa"),   # Alder
}
DEFAULT_VOICE = VOICES["ko"][0]


def parse(md):
    """대본을 (제목, 읽을 텍스트) 묶음으로 쪼갠다."""
    lines = md.splitlines()
    out, title, buf = [], None, []

    def flush():
        if title and buf:
            txt = " ".join(x.strip() for x in buf if x.strip())
            txt = re.sub(r"\*\*|\*|`", "", txt).strip()
            if txt:
                out.append((title, txt))

    for ln in lines:
        if ln.startswith(">") or ln.startswith("---") or ln.startswith("*본문"):
            continue
        m_sec = re.match(r"^\*\*\[(.+?)\]\*\*\s*$", ln)
        m_h2 = re.match(r"^##\s+(.+)$", ln)
        m_h3 = re.match(r"^###\s+(.+)$", ln)
        if m_h3:                       # 경기 구분 — 제목은 읽지 않는다
            flush(); buf = []
            title = None
            cur_match = re.sub(r"[·#]", "", m_h3.group(1)).strip()
            out.append(("--- " + cur_match, None))
            continue
        if m_sec or m_h2:
            flush(); buf = []
            title = (m_sec or m_h2).group(1).strip()
            continue
        if ln.startswith("#"):
            continue
        buf.append(ln)
    flush()
    return out


def say(text, voice, tts_lang="kor", tries=3):
    body = json.dumps({
        "voice_id": voice, "text": text, "model": "ssfm-v31", "language": tts_lang,
        "prompt": {"emotion_preset": "normal"},
        "output": {"volume": 100, "audio_pitch": 0, "audio_tempo": 1.0,
                   "audio_format": "mp3"},
    }).encode("utf-8")
    req = urllib.request.Request(API, data=body, headers={
        "Content-Type": "application/json", "X-API-KEY": "dummy"})
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("script", nargs="?")
    ap.add_argument("--voice", default=None, help="비우면 파일 이름의 언어에 맞춰 고릅니다")
    ap.add_argument("--lang", default=None, help="ko / en / es (보통 파일 이름에서 알아냅니다)")
    ap.add_argument("--dry", action="store_true", help="읽을 텍스트만 확인")
    a = ap.parse_args()

    src = a.script
    if not src:
        f = sorted(glob.glob(os.path.join(HERE, "dist", "script-*.md")))
        if not f:
            sys.exit("대본이 없습니다. 먼저 python3 script.py 를 실행하세요.")
        src = f[-1]

    blocks = parse(open(src, encoding="utf-8").read())
    speak = [b for b in blocks if b[1]]
    print(f"대본 {src}\n블록 {len(speak)}개\n")

    base = os.path.basename(src)
    m_s = re.match(r"shorts-script-([\d-]+)-([a-z]+)-(\d+)\.md", base)
    m_m = re.match(r"script-([\d-]+)-([a-z]+)\.md", base)
    if m_s:
        code = a.lang or m_s.group(2)
        out_dir = os.path.join(HERE, "dist", f"audio-{m_s.group(1)}-{code}-shorts{m_s.group(3)}")
    elif m_m:
        code = a.lang or m_m.group(2)
        out_dir = os.path.join(HERE, "dist", f"audio-{m_m.group(1)}-{code}")
    else:
        code = a.lang or "ko"
        out_dir = os.path.join(HERE, "dist", f"audio-{code}")
    voice, tts_lang = VOICES.get(code, VOICES["ko"])
    if a.voice:
        voice = a.voice
    print(f"언어 {code} · 목소리 {voice}")

    if a.dry:
        for t, x in blocks:
            print(f"[{t}]" if x is None else f"  · {t}: {x[:60]}…")
        return

    os.makedirs(out_dir, exist_ok=True)
    i, group = 0, ""
    total = 0
    for title, text in blocks:
        if text is None:
            group = title.replace("--- ", "")
            continue
        i += 1
        safe = re.sub(r"[^\w가-힣]+", "-", f"{i:02d}-{title}").strip("-")
        path = os.path.join(out_dir, safe + ".mp3")
        if os.path.exists(path):
            print(f"  건너뜀 {safe}")
            continue
        audio = say(text, voice, tts_lang)
        open(path, "wb").write(audio)
        total += len(audio)
        print(f"  ✓ {safe}.mp3  ({len(audio)//1024}KB)  {text[:34]}…")
        time.sleep(0.4)

    print(f"\n완료 → {out_dir}  ({total//1024}KB, {i}개)")


if __name__ == "__main__":
    main()
