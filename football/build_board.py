#!/usr/bin/env python3
"""수집한 주간 데이터를 녹화용 그래픽 보드(단일 HTML)로 굽는다.

사용법:  python3 build_board.py [data/week-....json] [--lang ko|en|es]
         python3 build_board.py --lang all       (언어별로 전부)
결과:    dist/board-<날짜>-<언어>.html  (혼자 열리는 파일, 외부 의존 없음)
"""
import argparse, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))

KO = {
    "Manchester City": "맨체스터 시티", "Arsenal": "아스날", "Liverpool": "리버풀",
    "Manchester United": "맨체스터 유나이티드", "Chelsea": "첼시",
    "Tottenham Hotspur": "토트넘", "Newcastle United": "뉴캐슬",
    "Aston Villa": "아스톤 빌라", "Brighton & Hove Albion": "브라이튼",
    "West Ham United": "웨스트햄", "Everton": "에버턴", "Fulham": "풀럼",
    "Crystal Palace": "크리스탈 팰리스", "Nottingham Forest": "노팅엄",
    "Brentford": "브렌트포드", "Wolverhampton Wanderers": "울버햄튼",
    "Bournemouth": "본머스", "Leeds United": "리즈", "Sunderland": "선더랜드",
    "Burnley": "번리", "Hull City": "헐 시티",
    "Real Madrid": "레알 마드리드", "Barcelona": "바르셀로나",
    "Atletico Madrid": "AT 마드리드", "Athletic Club": "AT 빌바오",
    "Sevilla": "세비야", "Real Betis": "베티스", "Villarreal": "비야레알",
    "Valencia": "발렌시아", "Real Sociedad": "레알 소시에다드",
    "Inter": "인터 밀란", "AC Milan": "AC 밀란", "Juventus": "유벤투스",
    "Napoli": "나폴리", "AS Roma": "AS 로마", "Lazio": "라치오",
    "Atalanta": "아탈란타", "Fiorentina": "피오렌티나", "Bologna": "볼로냐",
    "Bayern München": "바이에른 뮌헨", "Bayern Munich": "바이에른 뮌헨",
    "Borussia Dortmund": "도르트문트", "Bayer Leverkusen": "레버쿠젠",
    "RB Leipzig": "라이프치히", "Eintracht Frankfurt": "프랑크푸르트",
    "VfB Stuttgart": "슈투트가르트",
    "Paris Saint-Germain": "파리 생제르맹", "Marseille": "마르세유",
    "Monaco": "모나코", "Lyon": "리옹", "Lille": "릴", "Nice": "니스",
}


def load_lang(code):
    """lang/<code>.json 을 읽는다."""
    p = os.path.join(HERE, "lang", f"{code}.json")
    if not os.path.exists(p):
        sys.exit(f"언어 파일이 없습니다: {p}")
    return json.load(open(p, encoding="utf-8"))


def available_langs():
    return sorted(os.path.splitext(os.path.basename(p))[0]
                  for p in glob.glob(os.path.join(HERE, "lang", "*.json")))


def team_name(name, lang):
    """한국어일 때만 한글 표기로 바꾼다. 다른 언어는 원문(영문) 그대로."""
    if lang.get("_lang") == "ko":
        return KO.get(name, name)
    return (lang.get("teams") or {}).get(name, name)


def ko(name):
    return KO.get(name, name)


def build_one(data_raw, lang, src, brand):
    data = json.loads(json.dumps(data_raw))          # 언어별로 원본을 건드리지 않는다
    lg = lang.get("leagues") or {}
    for m in data["matches"]:
        m["home"] = team_name(m["home"], lang)
        m["away"] = team_name(m["away"], lang)
        m["leagueKo"] = lg.get(m.get("league"), m.get("leagueKo") or m.get("league"))
    b = dict(brand)
    for k in ("channel", "handle", "intro_title", "outro_title", "credit"):
        v = brand.get(f"{k}_{lang['_lang']}")
        if v:
            b[k] = v
    data["brand"] = b
    data["i18n"] = {"ui": lang["ui"]}

    tpl = open(os.path.join(HERE, "board", "template.html"), encoding="utf-8").read()
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    stamp = re.search(r"week-([\d-]+)", os.path.basename(src))
    stamp = stamp.group(1) if stamp else "latest"
    title = f"{brand.get('channel','Big Match Board')} · {stamp} · {lang['_name']}"
    html = tpl.replace("__TITLE__", title).replace("__DATA__", payload)

    out_dir = os.path.join(HERE, "dist")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"board-{stamp}-{lang['_lang']}.html")
    open(out, "w", encoding="utf-8").write(html)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data", nargs="?")
    ap.add_argument("--lang", default="ko",
                    help="ko / en / es / all  (lang 폴더에 있는 것)")
    a = ap.parse_args()

    src = a.data
    if not src:
        files = sorted(glob.glob(os.path.join(HERE, "data", "week-*.json")))
        if not files:
            sys.exit("데이터 파일이 없습니다. 먼저 python3 fetch.py 를 실행하세요.")
        src = files[-1]
    data_raw = json.load(open(src, encoding="utf-8"))

    brand = {}
    bp = os.path.join(HERE, "brand.json")
    if os.path.exists(bp):
        brand = {k: v for k, v in json.load(open(bp, encoding="utf-8")).items()
                 if not k.startswith("_")}

    codes = available_langs() if a.lang == "all" else [a.lang]
    print(f"데이터  {src}")
    print(f"경기    {len(data_raw['matches'])}개")
    for c in codes:
        lang = load_lang(c)
        out = build_one(data_raw, lang, src, brand)
        print(f"  ✓ {lang['_name']:8s} {out}  ({os.path.getsize(out)//1024}KB)")


if __name__ == "__main__":
    main()
