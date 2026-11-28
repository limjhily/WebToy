#!/usr/bin/env python3
"""지난 N일간 유럽 5대 리그 빅매치를 골라 상세 데이터를 모은다.

사용법:  python3 fetch.py [--days 7] [--top 3]
결과:    data/week-<수집일>.json
"""
import argparse, datetime as dt, json, os, sys, time, urllib.request

BASE = "https://www.fotmob.com/api/data"
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")

LEAGUES = {47: "프리미어리그", 87: "라리가", 55: "세리에A", 54: "분데스리가", 53: "리그1"}

# 빅클럽 (fotmob team id)
BIG = {
    8456: "맨시티", 9825: "아스날", 8650: "리버풀", 10260: "맨유",
    8455: "첼시", 8586: "토트넘", 10261: "뉴캐슬",
    8633: "레알 마드리드", 8634: "바르셀로나", 9906: "AT 마드리드",
    8636: "인터", 8564: "AC 밀란", 9885: "유벤투스", 9875: "나폴리", 8686: "AS 로마",
    9823: "바이에른", 9789: "도르트문트", 8178: "레버쿠젠",
    9847: "PSG", 8592: "마르세유", 9829: "모나코", 9748: "리옹",
}


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def collect(days):
    """날짜별 경기 목록에서 5대 리그 종료 경기만 추린다."""
    out = []
    today = dt.date.today()
    for back in range(1, days + 1):
        d = today - dt.timedelta(days=back)
        try:
            day = get(f"{BASE}/matches?date={d.strftime('%Y%m%d')}")
        except Exception as e:
            print(f"  ! {d} 수집 실패: {e}", file=sys.stderr)
            continue
        for lg in day.get("leagues", []):
            if lg.get("primaryId") not in LEAGUES and lg.get("id") not in LEAGUES:
                continue
            lid = lg.get("primaryId") or lg.get("id")
            for m in lg.get("matches", []):
                if not (m.get("status") or {}).get("finished"):
                    continue
                h, a = m.get("home", {}), m.get("away", {})
                out.append({
                    "id": m["id"], "league": LEAGUES[lid], "leagueId": lid, "date": str(d),
                    "home": h.get("name"), "away": a.get("name"),
                    "homeId": h.get("id"), "awayId": a.get("id"),
                    "hg": h.get("score"), "ag": a.get("score"),
                })
        time.sleep(0.4)
    return out


def score(m):
    """영상 소재로서의 가치 점수."""
    bigs = sum(1 for t in (m["homeId"], m["awayId"]) if t in BIG)
    if bigs == 0:
        return -1
    goals = (m["hg"] or 0) + (m["ag"] or 0)
    s = bigs * 10 + goals * 2
    if bigs == 2:
        s += 15                      # 빅클럽 맞대결은 최우선
    if abs((m["hg"] or 0) - (m["ag"] or 0)) <= 1:
        s += 4                       # 박빙
    return s


def details(mid):
    d = get(f"{BASE}/matchDetails?matchId={mid}")
    c = d.get("content", {}) or {}
    mf = c.get("matchFacts", {}) or {}
    gen = d.get("general", {}) or {}

    shots = (c.get("shotmap") or {}).get("shots") or []
    keep = ("id", "eventType", "teamId", "playerName", "x", "y", "min",
            "expectedGoals", "expectedGoalsOnTarget", "shotType", "isBlocked",
            "isOnTarget", "situation", "period")
    shots = [{k: s.get(k) for k in keep if k in s} for s in shots]

    # 팀 스탯: Periods.All.stats 안의 묶음들을 평평하게 펴서 담는다
    stats = {}
    try:
        groups = (((c.get("stats") or {}).get("Periods") or {}).get("All") or {}).get("stats") or []
        for g in groups:
            for item in g.get("stats", []) or []:
                k = item.get("key") or item.get("title")
                if k and item.get("stats"):
                    stats[k] = item["stats"]
    except Exception:
        pass

    return {
        "id": mid,
        "league": gen.get("leagueName"),
        "round": gen.get("matchRound"),
        "utcTime": (mf.get("infoBox") or {}).get("Match Date", {}).get("utcTime"),
        "homeId": (gen.get("homeTeam") or {}).get("id"),
        "awayId": (gen.get("awayTeam") or {}).get("id"),
        "home": (gen.get("homeTeam") or {}).get("name"),
        "away": (gen.get("awayTeam") or {}).get("name"),
        "score": (mf.get("infoBox") or {}).get("Match Date") and None,
        "events": [
            {k: e.get(k) for k in ("type", "time", "player", "nameStr", "isHome",
                                   "ownGoal", "card", "goalDescription") if k in e}
            for e in ((mf.get("events") or {}).get("events") or [])
        ],
        "momentum": ((c.get("momentum") or {}).get("main") or {}).get("data"),
        "attackingZones": c.get("attackingZones"),
        "shots": shots,
        "stats": stats,
        "lineup": _lineup(c.get("lineup")),
        "h2h": ((c.get("h2h") or {}).get("summary")),
    }


def _lineup(lu):
    """선발 11명: 이름·평점·등번호·피치 위 평균 위치·활동량."""
    if not isinstance(lu, dict):
        return None
    out = {}
    for side in ("homeTeam", "awayTeam"):
        t = lu.get(side) or {}
        players = []
        for grp in t.get("starters", []) or []:
            items = grp if isinstance(grp, list) else [grp]
            for p in items:
                if not isinstance(p, dict):
                    continue
                perf = p.get("performance") or {}
                vl = p.get("verticalLayout") or {}
                players.append({
                    "name": p.get("name"),
                    "last": p.get("lastName") or p.get("name"),
                    "no": p.get("shirtNumber"),
                    "rating": perf.get("rating"),
                    "dist": perf.get("totalDistanceCovered"),
                    "speed": perf.get("topSpeed"),
                    "captain": bool(p.get("isCaptain")),
                    # 피치 위 평균 위치 (0~1). x=가로, y=세로(0이 자기 골문 쪽)
                    "px": vl.get("x"), "py": vl.get("y"),
                })
        out[side] = {
            "formation": t.get("formation"),
            "coach": ((t.get("coach") or [{}])[0] or {}).get("name")
                     if isinstance(t.get("coach"), list) else None,
            "starters": players,
        }
    return out


_TABLE_CACHE = {}


def league_table(league_id):
    """리그 순위표를 가져온다 (리그당 한 번만)."""
    if league_id in _TABLE_CACHE:
        return _TABLE_CACHE[league_id]
    rows = []
    try:
        d = get(f"{BASE}/leagues?id={league_id}&tab=table")
        tb = (d.get("table") or [{}])[0].get("data", {}).get("table", {})
        src = tb.get("all") if isinstance(tb, dict) else None
        for r in src or []:
            rows.append({k: r.get(k) for k in
                         ("id", "name", "idx", "played", "wins", "draws",
                          "losses", "pts", "goalConDiff", "scoresStr")})
    except Exception as e:
        print(f"  ! 순위표 {league_id} 실패: {e}", file=sys.stderr)
    _TABLE_CACHE[league_id] = rows
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=7, help="며칠 전까지 볼지")
    ap.add_argument("--top", type=int, default=3, help="고를 경기 수")
    a = ap.parse_args()

    print(f"[1/3] 최근 {a.days}일 5대 리그 경기 수집…")
    games = collect(a.days)
    print(f"      종료 경기 {len(games)}개")

    ranked = sorted((g for g in games if score(g) > 0), key=score, reverse=True)
    picked = ranked[:a.top]
    print(f"[2/3] 빅매치 {len(picked)}개 선정")
    for g in picked:
        print(f"      · {g['league']} {g['home']} {g['hg']}-{g['ag']} {g['away']} ({g['date']})")

    print("[3/3] 상세 데이터 수집…")
    full = []
    for g in picked:
        d = details(g["id"])
        d["hg"], d["ag"], d["date"] = g["hg"], g["ag"], g["date"]
        d["leagueKo"] = g["league"]
        tbl = league_table(g["leagueId"])
        d["table"] = [r for r in tbl if r["id"] in (d["homeId"], d["awayId"])]
        d["tableTop"] = tbl[:4]
        full.append(d)
        print(f"      · {g['home']}–{g['away']}: 슈팅 {len(d['shots'])}개, 이벤트 {len(d['events'])}개")
        time.sleep(0.5)

    os.makedirs(DATA, exist_ok=True)
    path = os.path.join(DATA, f"week-{dt.date.today()}.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"collected": str(dt.datetime.now()), "matches": full}, f,
                  ensure_ascii=False, indent=1)
    print(f"\n완료 → {path}")


if __name__ == "__main__":
    main()
