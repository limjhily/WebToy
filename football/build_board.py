#!/usr/bin/env python3
"""수집한 주간 데이터를 녹화용 그래픽 보드(단일 HTML)로 굽는다.

사용법:  python3 build_board.py [data/week-....json]
결과:    dist/board-<날짜>.html   (혼자 열리는 파일, 외부 의존 없음)
"""
import glob, json, os, re, sys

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


def ko(name):
    return KO.get(name, name)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else None
    if not src:
        files = sorted(glob.glob(os.path.join(HERE, "data", "week-*.json")))
        if not files:
            sys.exit("데이터 파일이 없습니다. 먼저 python3 fetch.py 를 실행하세요.")
        src = files[-1]

    with open(src, encoding="utf-8") as f:
        data = json.load(f)

    # 팀 이름을 한국어로 치환
    for m in data["matches"]:
        m["home"], m["away"] = ko(m["home"]), ko(m["away"])

    bp = os.path.join(HERE, "brand.json")
    if os.path.exists(bp):
        data["brand"] = {k: v for k, v in json.load(open(bp, encoding="utf-8")).items()
                         if not k.startswith("_")}

    tpl = open(os.path.join(HERE, "board", "template.html"), encoding="utf-8").read()
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    # </script> 가 JSON 안에 들어가 템플릿을 깨뜨리는 일을 막는다
    payload = payload.replace("</", "<\\/")
    html = tpl.replace("__DATA__", payload)

    out_dir = os.path.join(HERE, "dist")
    os.makedirs(out_dir, exist_ok=True)
    stamp = re.search(r"week-([\d-]+)", os.path.basename(src))
    out = os.path.join(out_dir, f"board-{stamp.group(1) if stamp else 'latest'}.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    print(f"데이터  {src}")
    print(f"경기    {len(data['matches'])}개")
    print(f"보드    {out}  ({os.path.getsize(out)//1024}KB)")


if __name__ == "__main__":
    main()
