#!/usr/bin/env python3
"""수집한 데이터에서 영상 대본 초안을 만든다.

사용법:  python3 script.py [data/week-....json]
결과:    dist/script-<날짜>.md   (슬라이드 번호가 붙은 내레이션 원고)
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_board import ko  # 팀 이름 한국어 변환 재사용


# ---- 한국어 조사 자동 교정 ----------------------------------------------
_BATCHIM_CHARS = set("0136780lmnrLMNR")   # 숫자/영문의 받침 근사


def _has_batchim(w):
    w = re.sub(r"[^가-힣0-9A-Za-z]", "", str(w))
    if not w:
        return False
    c = w[-1]
    if "가" <= c <= "힣":
        return (ord(c) - 0xAC00) % 28 != 0
    return c in _BATCHIM_CHARS


def J(word, pair):
    """pair 예: '은/는' → 받침 유무에 맞는 조사를 붙여 돌려준다."""
    a, b = pair.split("/")
    return f"{word}{a if _has_batchim(word) else b}"


_NAMES = {}
_np = os.path.join(HERE, "names.json")
if os.path.exists(_np):
    _NAMES = {k: v for k, v in json.load(open(_np, encoding="utf-8")).items()
              if not k.startswith("_")}


def pn(name):
    """선수 이름을 한글 표기로 바꾼다 (사전에 없으면 원문)."""
    return _NAMES.get(name, name)


def xg_of(m, side):
    tid = m["homeId"] if side == "home" else m["awayId"]
    return sum(s.get("expectedGoals") or 0 for s in m["shots"] if s["teamId"] == tid)


def stat(m, key, idx):
    v = (m.get("stats") or {}).get(key)
    try:
        return float(v[idx])
    except Exception:
        return None


def best_window(mom, width=15):
    """주도권이 가장 한쪽으로 쏠린 구간을 찾는다."""
    if not mom:
        return None
    vals = [p["value"] for p in mom]
    best = None
    for i in range(0, max(len(vals) - width, 1)):
        s = sum(vals[i:i + width])
        if best is None or abs(s) > abs(best[1]):
            best = (i, s)
    i, s = best
    return {"start": i, "end": min(i + width, len(vals) - 1), "sum": s}


def analyse(m):
    hx, ax = xg_of(m, "home"), xg_of(m, "away")
    hg, ag = m["hg"], m["ag"]
    home, away = ko(m["home"]), ko(m["away"])
    a = {"home": home, "away": away, "hg": hg, "ag": ag, "hx": hx, "ax": ax,
         "league": m["leagueKo"], "round": m.get("round")}

    # 스코어와 내용의 괴리
    a["gap"] = (hg - ag) - (hx - ax)

    # 슈팅 질
    for side, tid, key in (("h", m["homeId"], "home"), ("a", m["awayId"], "away")):
        sh = [s for s in m["shots"] if s["teamId"] == tid]
        a[side + "_shots"] = len(sh)
        a[side + "_perShot"] = (sum(s.get("expectedGoals") or 0 for s in sh) / len(sh)) if sh else 0

    # 주도권 구간
    w = best_window(m.get("momentum"))
    if w:
        a["win_from"], a["win_to"] = w["start"], w["end"]
        a["win_team"] = home if w["sum"] > 0 else away

    # 최고 평점
    lu = m.get("lineup") or {}
    best = None
    for k, nm in (("homeTeam", home), ("awayTeam", away)):
        for p in (lu.get(k) or {}).get("starters", []):
            if p.get("rating") and (best is None or p["rating"] > best[1]):
                best = (p["name"], p["rating"], nm)
    a["mvp"] = (pn(best[0]), best[1], best[2]) if best else None

    # 격차가 가장 큰 지표
    labels = {"BallPossesion": "점유율", "total_shots": "전체 슈팅",
              "ShotsOnTarget": "유효 슈팅", "big_chance": "결정적 기회",
              "touches_opp_box": "상대 박스 터치"}
    gaps = []
    for k, ko_ in labels.items():
        x, y = stat(m, k, 0), stat(m, k, 1)
        if x is None or y is None or (x + y) == 0:
            continue
        gaps.append((abs(x - y) / (x + y), ko_, x, y))
    gaps.sort(reverse=True)
    a["topgap"] = gaps[0] if gaps else None
    a["gaps"] = gaps
    # 리그 순위 맥락
    tb = {r["id"]: r for r in (m.get("table") or [])}
    a["rank"] = {}
    for tid, nm in ((m["homeId"], home), (m["awayId"], away)):
        r = tb.get(tid)
        if r:
            a["rank"][nm] = r

    # 전술: 포메이션 + 공격 비중 + 최다 활동량
    lu2 = m.get("lineup") or {}
    a["form"] = {home: (lu2.get("homeTeam") or {}).get("formation"),
                 away: (lu2.get("awayTeam") or {}).get("formation")}
    az = m.get("attackingZones") or {}
    a["zones"] = {}
    for k, nm in (("home", home), ("away", away)):
        z = (az.get(k) or {}).get("total")
        if z:
            side = max(("left", "center", "right"), key=lambda q: z.get(q, 0))
            a["zones"][nm] = ({"left": "왼쪽", "center": "중앙", "right": "오른쪽"}[side],
                              z.get(side, 0))
    runner = None
    for k, nm in (("homeTeam", home), ("awayTeam", away)):
        for pl in (lu2.get(k) or {}).get("starters", []):
            if pl.get("dist") and (runner is None or pl["dist"] > runner[1]):
                runner = (pn(pl["name"]), pl["dist"], nm)
    a["runner"] = runner

    a["goals"] = [(pn(s["playerName"]), s["min"], home if s["teamId"] == m["homeId"] else away)
                  for s in m["shots"] if s["eventType"] == "Goal"]
    return a


def narrate(a, i):
    """한 경기 분량의 내레이션."""
    L, R = a["home"], a["away"]
    out = []
    P = out.append

    P(f"### {i}. {a['league']} · {L} {a['hg']}–{a['ag']} {R}\n")

    P(f"**[스코어보드]**\n")
    if abs(a["gap"]) < 0.8:
        P(f"{J(L, '과/와')} {R}의 경기는 {a['hg']}대 {J(a['ag'], '으로/로')} 끝났습니다. "
          f"기대득점은 {a['hx']:.2f} 대 {a['ax']:.2f}. "
          f"스코어와 내용이 거의 일치한, 정직한 경기였습니다.\n")
    else:
        lucky, unlucky = (L, R) if a["gap"] > 0 else (R, L)
        P(f"{L} {a['hg']}, {R} {a['ag']}. 하지만 기대득점을 보면 이야기가 달라집니다. "
          f"{a['hx']:.2f} 대 {a['ax']:.2f}. "
          f"내용상 {J(lucky, '이/가')} 약 {abs(a['gap']):.1f}골만큼 이득을 본 경기였습니다. "
          f"{unlucky} 입장에서는 억울할 만한 숫자죠.\n")

    if a["rank"]:
        bits = []
        for nm, r in a["rank"].items():
            bits.append(f"{J(nm, '은/는')} {r['played']}경기 "
                        f"{r['pts']}점으로 {r['idx']}위")
        P("이 결과로 " + ", ".join(bits) + "가 됐습니다.\n")

    P(f"**[xG 흐름]**\n")
    if a["goals"]:
        g = a["goals"][0]
        P(f"흐름을 분 단위로 따라가 보겠습니다. 첫 골은 {g[1]}분, {g[2]}의 {g[0]}였습니다. ")
    P(f"그래프에서 선이 수직으로 솟는 지점이 결정적 기회가 터진 순간입니다. "
      f"최종 누적 기대득점은 {L} {a['hx']:.2f}, {R} {a['ax']:.2f}로 마무리됐습니다.\n")

    P(f"**[슈팅 맵]**\n")
    hi, lo = ((L, a["h_perShot"], a["h_shots"]), (R, a["a_perShot"], a["a_shots"]))
    if lo[1] > hi[1]:
        hi, lo = lo, hi
    P(f"슈팅을 어디서 쐈는지 보면 차이가 분명합니다. "
      f"{J(hi[0], '은/는')} {hi[2]}번 슛을 쐈고 한 번당 기대득점이 {hi[1]:.3f}, "
      f"{J(lo[0], '은/는')} {lo[2]}번에 {lo[1]:.3f}였습니다. "
      f"{J(hi[0], '이/가')} 더 좋은 자리에서 때렸다는 뜻입니다.\n")

    if a.get("win_team"):
        P(f"**[경기 흐름]**\n")
        P(f"주도권이 가장 크게 쏠린 구간은 {a['win_from']}분부터 {a['win_to']}분까지였습니다. "
          f"이 15분 동안 경기를 지배한 쪽은 {J(a['win_team'], '이었/였')}습니다.\n")

    if a.get("topgap"):
        _, name, x, y = a["topgap"]
        P(f"**[핵심 지표]**\n")
        u = "%" if name == "점유율" else ""
        P(f"가장 벌어진 지표는 {name}입니다. {L} {x:g}{u}, {R} {y:g}{u}. "
          f"{'전반적인 경기 지배력이 그대로 드러난 숫자입니다.' if name in ('점유율','상대 박스 터치') else '이 차이가 결과를 갈랐습니다.'}\n")

    if a.get("form"):
        P(f"**[전술 배치]**\n")
        fh, fa = a["form"].get(L), a["form"].get(R)
        if fh and fa:
            P(f"{J(L, '은/는')} {fh}, {J(R, '은/는')} {fa}로 나왔습니다. ")
        if len(a.get("zones", {})) == 2:
            (n1_, z1), (n2_, z2) = list(a["zones"].items())
            P(f"공격 루트를 보면 {J(n1_, '은/는')} {J(z1[0], '을/를')} {z1[1]}퍼센트, "
              f"{J(n2_, '은/는')} {J(z2[0], '을/를')} {z2[1]}퍼센트 썼습니다. ")
        if a.get("runner"):
            rn, rd, rt_ = a["runner"]
            P(f"가장 많이 뛴 선수는 {rt_}의 {rn}, {rd/1000:.1f}킬로미터였습니다.")
        P("\n")

    if a.get("mvp"):
        nm, rt, tm = a["mvp"]
        P(f"**[평점]**\n")
        P(f"이 경기 최고 평점은 {tm}의 {nm}, {rt}점이었습니다.\n")

    return "\n".join(out)



def shorts_narrate(a, m):
    """Shorts 한 편(약 35초) 분량. 보드 슬라이드 5장과 순서가 같다."""
    L, R = a["home"], a["away"]
    out = []
    P = out.append

    # 1) 훅 — 가장 극적인 지표
    st = m.get("stats") or {}
    hook_line = None
    used = None
    bc = st.get("big_chance")
    if bc:
        x, y = float(bc[0]), float(bc[1])
        if abs(x - y) >= 4:
            big, small = (L, R) if x > y else (R, L)
            used = "결정적 기회"
            hook_line = (f"결정적 기회 {bc[0]} 대 {bc[1]}. "
                         f"{J(small, '은/는')} 거의 아무것도 못 만들었습니다.")
    if hook_line is None and abs(a["hx"] - a["ax"]) > 2.4:
        hook_line = (f"기대득점 {a['hx']:.2f} 대 {a['ax']:.2f}. "
                     f"숫자만 봐도 경기가 보입니다.")
    if hook_line is None and a.get("topgap"):
        _, nm_, x_, y_ = a["topgap"]
        u_ = "%" if nm_ == "점유율" else ""
        used = nm_
        hook_line = (f"{nm_} {x_:g}{u_} 대 {y_:g}{u_}. "
                     f"이 한 줄에 경기가 들어 있습니다.")
    if hook_line is None:
        hook_line = "두 팀의 차이를 숫자로 30초 만에 정리합니다."

    P("**[훅]**\n")
    P(f"{a['league']}, {L} 대 {R}. {hook_line}\n")

    P("**[스코어]**\n")
    if abs(a["gap"]) < 0.8:
        P(f"실제 결과는 {a['hg']}대 {a['ag']}. 내용과 결과가 일치했습니다.\n")
    else:
        lucky = L if a["gap"] > 0 else R
        P(f"실제 결과는 {a['hg']}대 {a['ag']}. "
          f"하지만 내용상 {J(lucky, '이/가')} {abs(a['gap']):.1f}골만큼 이득을 봤습니다.\n")

    P("**[슈팅]**\n")
    P(f"슈팅은 {L} {a['h_shots']}번, {R} {a['a_shots']}번. "
      f"어느 쪽이 상대 골문을 두드렸는지 한눈에 보입니다.\n")

    P("**[지표]**\n")
    gaps = [g for g in (a.get("gaps") or []) if g[1] != used]
    if gaps:
        _, name, x, y = gaps[0]
        u = "%" if name == "점유율" else ""
        P(f"{name}{'은' if _has_batchim(name) else '는'} {x:g}{u} 대 {y:g}{u}. "
          f"이 차이가 경기를 설명합니다.\n")
    else:
        P("세부 지표에서도 차이가 뚜렷했습니다.\n")

    P("**[마무리]**\n")
    P("전체 분석은 본편에서 확인하세요.\n")
    return "\n".join(out)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else None
    if not src:
        files = sorted(glob.glob(os.path.join(HERE, "data", "week-*.json")))
        if not files:
            sys.exit("데이터 파일이 없습니다. 먼저 python3 fetch.py 를 실행하세요.")
        src = files[-1]
    data = json.load(open(src, encoding="utf-8"))
    ans = [analyse(m) for m in data["matches"]]

    md = ["# 주간 빅매치 분석 — 내레이션 초안\n",
          "> 자동 생성 초안입니다. **당신의 의견과 해석을 넣는 것이 이 채널의 경쟁력**입니다.",
          "> 숫자는 사실, 해석은 당신 몫. 아래 문장은 뼈대로만 쓰세요.\n",
          "## 오프닝\n",
          "이번 주 유럽 빅매치, 숫자로 다시 봅니다. 오늘 다룰 경기는 세 경기입니다. "
          + ", ".join(f"{a['home']} {a['hg']}대 {a['ag']} {a['away']}" for a in ans) + ".\n"]

    for i, a in enumerate(ans, 1):
        md.append(narrate(a, i))

    md.append("## 클로징\n")
    md.append("여기까지 이번 주 빅매치였습니다. "
              "어느 경기가 가장 인상 깊으셨나요? 댓글로 남겨주세요. "
              "다음 주에도 같은 시간에 돌아오겠습니다.\n")

    body = "\n".join(md)
    # 분량 추정: 한국어 내레이션은 분당 약 330자
    chars = len(re.sub(r"[#*>\[\]\n]", "", body))
    md.append(f"---\n\n*본문 {chars:,}자 · 예상 분량 약 {chars/330:.1f}분*\n")
    body = "\n".join(md)

    out_dir = os.path.join(HERE, "dist")
    os.makedirs(out_dir, exist_ok=True)
    stamp = re.search(r"week-([\d-]+)", os.path.basename(src))
    out = os.path.join(out_dir, f"script-{stamp.group(1) if stamp else 'latest'}.md")
    open(out, "w", encoding="utf-8").write(body)
    print(f"대본 → {out}")
    print(f"      {chars:,}자 · 약 {chars/330:.1f}분")

    # Shorts 대본 (경기당 한 편)
    for i, (a, m) in enumerate(zip(ans, data["matches"]), 1):
        sb = [f"# Shorts {i} — {a['home']} {a['hg']}–{a['ag']} {a['away']}\n",
              shorts_narrate(a, m)]
        sp = os.path.join(out_dir, f"shorts-script-{stamp.group(1) if stamp else 'latest'}-{i}.md")
        open(sp, "w", encoding="utf-8").write("\n".join(sb))
        sc = len(re.sub(r"[#*>\[\]\n]", "", "\n".join(sb)))
        print(f"Shorts {i} → {sp}  ({sc}자 · 약 {sc/330*60:.0f}초)")


if __name__ == "__main__":
    main()
