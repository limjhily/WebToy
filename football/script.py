#!/usr/bin/env python3
"""수집한 데이터에서 영상 대본 초안을 만든다. (다국어)

사용법:  python3 script.py [data/week-....json] [--lang ko|en|es|all]
결과:    dist/script-<날짜>-<언어>.md           본편 대본
         dist/shorts-script-<날짜>-<언어>-N.md  Shorts 대본
"""
import argparse, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_board import KO, load_lang, available_langs, team_name

# ── 한국어 조사 ────────────────────────────────────────────
_BATCHIM = set("0136780lmnrLMNR")


def _has_batchim(w):
    w = re.sub(r"[^가-힣0-9A-Za-z]", "", str(w))
    if not w:
        return False
    c = w[-1]
    if "가" <= c <= "힣":
        return (ord(c) - 0xAC00) % 28 != 0
    return c in _BATCHIM


def J(word, pair):
    a, b = pair.split("/")
    return f"{word}{a if _has_batchim(word) else b}"


_NAMES = {}
_np = os.path.join(HERE, "names.json")
if os.path.exists(_np):
    _NAMES = {k: v for k, v in json.load(open(_np, encoding="utf-8")).items()
              if not k.startswith("_")}


def pn(name, lang):
    """선수 이름: 한국어판만 사전에 있는 한글 표기로 바꾼다."""
    if lang["_lang"] == "ko":
        return _NAMES.get(name, name)
    return name


# ── 분석 ──────────────────────────────────────────────────
def xg_of(m, side):
    tid = m["homeId"] if side == "home" else m["awayId"]
    return sum(s.get("expectedGoals") or 0 for s in m["shots"] if s["teamId"] == tid)


def stat(m, key, i):
    v = (m.get("stats") or {}).get(key)
    try:
        return float(v[i])
    except Exception:
        return None


def best_window(mom, width=15):
    if not mom:
        return None
    vals = [p["value"] for p in mom]
    best = None
    for i in range(0, max(len(vals) - width, 1)):
        s = sum(vals[i:i + width])
        if best is None or abs(s) > abs(best[1]):
            best = (i, s)
    return {"start": best[0], "end": min(best[0] + width, len(vals) - 1), "sum": best[1]}


def analyse(m, lang):
    N, U = lang["narration"], lang["ui"]
    home, away = team_name(m["home"], lang), team_name(m["away"], lang)
    hx, ax = xg_of(m, "home"), xg_of(m, "away")
    a = {"home": home, "away": away, "hg": m["hg"], "ag": m["ag"],
         "hx": f"{hx:.2f}", "ax": f"{ax:.2f}", "_hx": hx, "_ax": ax,
         "league": (lang.get("leagues") or {}).get(m.get("league"), m.get("leagueKo") or m.get("league")),
         "home_gwa": J(home, "과/와"), "home_eun": J(home, "은/는"),
         "away_eun": J(away, "은/는")}

    a["_gap"] = (m["hg"] - m["ag"]) - (hx - ax)
    a["gap"] = f"{abs(a['_gap']):.1f}"
    lucky, unlucky = (home, away) if a["_gap"] > 0 else (away, home)
    a.update(lucky=lucky, unlucky=unlucky, lucky_i=J(lucky, "이/가"))

    # 슈팅 질
    for tag, tid in (("h", m["homeId"]), ("a", m["awayId"])):
        sh = [s for s in m["shots"] if s["teamId"] == tid]
        a[tag + "n"] = len(sh)
        a["_" + tag + "per"] = (sum(s.get("expectedGoals") or 0 for s in sh) / len(sh)) if sh else 0
    hi, lo = ((home, a["_hper"], a["hn"]), (away, a["_aper"], a["an"]))
    if lo[1] > hi[1]:
        hi, lo = lo, hi
    a.update(hi=hi[0], hi_n=hi[2], hi_per=f"{hi[1]:.3f}", hi_eun=J(hi[0], "은/는"), hi_i=J(hi[0], "이/가"),
             lo=lo[0], lo_n=lo[2], lo_per=f"{lo[1]:.3f}", lo_eun=J(lo[0], "은/는"))

    # 주도권
    w = best_window(m.get("momentum"))
    if w:
        win = home if w["sum"] > 0 else away
        a.update({"from": w["start"], "to": w["end"], "win": win,
                  "win_ieoss": J(win, "이었/였")})

    # 순위
    tb = {r["id"]: r for r in (m.get("table") or [])}
    bits = []
    for tid, nm in ((m["homeId"], home), (m["awayId"], away)):
        r = tb.get(tid)
        if r:
            bits.append(N["rank_bit"].format(team=nm, team_eun=J(nm, "은/는"),
                                             played=r["played"], pts=r["pts"], idx=r["idx"]))
    a["rank_bits"] = bits

    # 첫 골
    gs = [s for s in m["shots"] if s["eventType"] == "Goal"]
    if gs:
        g = sorted(gs, key=lambda s: s["min"])[0]
        a["g_min"] = g["min"]
        a["g_player"] = pn(g["playerName"], lang)
        a["g_team"] = home if g["teamId"] == m["homeId"] else away

    # 전술
    lu = m.get("lineup") or {}
    a["fh"] = (lu.get("homeTeam") or {}).get("formation")
    a["fa"] = (lu.get("awayTeam") or {}).get("formation")
    az = m.get("attackingZones") or {}
    zs = []
    for k, nm in (("home", home), ("away", away)):
        zt = (az.get(k) or {}).get("total")
        if zt:
            side = max(("left", "center", "right"), key=lambda q: zt.get(q, 0))
            zs.append((nm, N["z_" + side], zt.get(side, 0)))
    a["zones"] = zs
    runner = None
    for k, nm in (("homeTeam", home), ("awayTeam", away)):
        for p in (lu.get(k) or {}).get("starters", []):
            if p.get("dist") and (runner is None or p["dist"] > runner[1]):
                runner = (pn(p["name"], lang), p["dist"], nm)
    a["runner"] = runner

    # 평점
    best = None
    for k, nm in (("homeTeam", home), ("awayTeam", away)):
        for p in (lu.get(k) or {}).get("starters", []):
            if p.get("rating") and (best is None or p["rating"] > best[1]):
                best = (pn(p["name"], lang), p["rating"], nm)
    a["mvp"] = best

    # 지표 격차
    labels = [("BallPossesion", U["st_poss"], "%"), ("total_shots", U["st_shots"], ""),
              ("ShotsOnTarget", U["st_sot"], ""), ("big_chance", U["st_big"], ""),
              ("touches_opp_box", U["st_box"], "")]
    gaps = []
    for key, nm, u in labels:
        x, y = stat(m, key, 0), stat(m, key, 1)
        if x is None or y is None or (x + y) == 0:
            continue
        gaps.append((abs(x - y) / (x + y), nm, x, y, u))
    gaps.sort(reverse=True)
    a["gaps"] = gaps
    return a


# ── 대본 ──────────────────────────────────────────────────
def g(v):
    """숫자를 보기 좋게 (12.0 → 12)."""
    return f"{v:g}"


def narrate(a, lang, i):
    N, U = lang["narration"], lang["ui"]
    out, P = [], None
    out.append(f"### {i}. {a['league']} · {a['home']} {a['hg']}–{a['ag']} {a['away']}\n")

    def sec(key, text):
        out.append(f"**[{N[key]}]**\n")
        out.append(text + "\n")

    body = N["score_even" if abs(a["_gap"]) < 0.8 else "score_lucky"].format(**a)
    if a["rank_bits"]:
        body += " " + N["rank"].format(bits=", ".join(a["rank_bits"]))
    sec("sec_score", body)

    xg = (N["xg_first"].format(min=a["g_min"], team=a["g_team"], player=a["g_player"]) + " "
          if "g_min" in a else "") + N["xg_body"].format(**a)
    sec("sec_xg", xg)

    sec("sec_shots", N["shots"].format(**a))

    if "win" in a:
        sec("sec_mom", N["momentum"].format(**a))

    if a["gaps"]:
        _, nm, x, y, u = a["gaps"][0]
        tail = N["topstat_tail_dom"] if nm in (U["st_poss"], U["st_box"]) else N["topstat_tail_gen"]
        sec("sec_stat", N["topstat"].format(name=nm, home=a["home"], away=a["away"],
                                            x=g(x), y=g(y), u=u, tail=tail))

    if a["fh"] and a["fa"]:
        tx = N["tactics_form"].format(home=a["home"], away=a["away"],
                                      home_eun=a["home_eun"], away_eun=a["away_eun"],
                                      fh=a["fh"], fa=a["fa"])
        if len(a["zones"]) == 2:
            (t1, z1, p1), (t2, z2, p2) = a["zones"]
            tx += " " + N["tactics_zone"].format(
                t1=t1, t2=t2, z1=z1, z2=z2, p1=p1, p2=p2,
                t1_eun=J(t1, "은/는"), t2_eun=J(t2, "은/는"),
                z1_eul=J(z1, "을/를"), z2_eul=J(z2, "을/를"))
        if a["runner"]:
            rn, rd, rt = a["runner"]
            tx += " " + N["tactics_runner"].format(player=rn, team=rt, km=f"{rd/1000:.1f}")
        sec("sec_tac", tx)

    if a["mvp"]:
        nm, rt, tm = a["mvp"]
        sec("sec_rate", N["rating"].format(player=nm, team=tm, rating=rt))

    return "\n".join(out)


def shorts_narrate(a, m, lang):
    N, U = lang["narration"], lang["ui"]
    out = []

    def sec(key, text):
        out.append(f"**[{N[key]}]**\n")
        out.append(text + "\n")

    used, hook = None, None
    bc = (m.get("stats") or {}).get("big_chance")
    if bc:
        x, y = float(bc[0]), float(bc[1])
        if abs(x - y) >= 4:
            used = U["st_big"]
            small = a["away"] if x > y else a["home"]
            hook = N["s_hook_big"].format(league=a["league"], home=a["home"], away=a["away"],
                                          x=bc[0], y=bc[1], small=small,
                                          small_eun=J(small, "은/는"))
    if hook is None and abs(a["_hx"] - a["_ax"]) > 2.4:
        hook = N["s_hook_xg"].format(**a)
    if hook is None and a["gaps"]:
        _, nm, x, y, u = a["gaps"][0]
        used = nm
        hook = N["s_hook_gap"].format(league=a["league"], home=a["home"], away=a["away"],
                                      name=nm, x=g(x), y=g(y), u=u)
    sec("sec_hook", hook or a["league"])

    sec("sec_sscore", N["s_score_even" if abs(a["_gap"]) < 0.8 else "s_score_lucky"].format(**a))
    sec("sec_sshots", N["s_shots"].format(home=a["home"], away=a["away"], hn=a["hn"], an=a["an"]))

    rest = [x for x in a["gaps"] if x[1] != used]
    if rest:
        _, nm, x, y, u = rest[0]
        sec("sec_sstat", N["s_stat"].format(name=nm, name_eun=J(nm, "은/는"),
                                            x=g(x), y=g(y), u=u))
    sec("sec_scta", N["s_cta"])
    return "\n".join(out)


def build_for_lang(data, lang, out_dir, stamp):
    N = lang["narration"]
    ans = [analyse(m, lang) for m in data["matches"]]
    head = {"ko": "# 주간 빅매치 분석 — 내레이션 초안",
            "en": "# Weekly Big Match Analysis — narration draft",
            "es": "# Análisis semanal — borrador de narración"}.get(lang["_lang"], "# Narration draft")
    hint = {"ko": "> 자동 생성 초안입니다. **당신의 해석을 넣는 것이 이 채널의 경쟁력**입니다.",
            "en": "> Auto-generated draft. **Your own read is what makes the channel.**",
            "es": "> Borrador automático. **Tu lectura propia es lo que diferencia al canal.**"
            }.get(lang["_lang"], "")

    md = [head + "\n", hint + "\n", f"## {N['sec_open']}\n",
          N["opening"].format(n=len(ans),
                              list=", ".join(f"{x['home']} {x['hg']}–{x['ag']} {x['away']}" for x in ans)) + "\n"]
    for i, a in enumerate(ans, 1):
        md.append(narrate(a, lang, i))
    md.append(f"## {N['sec_close']}\n")
    md.append(N["closing"] + "\n")

    body = "\n".join(md)
    chars = len(re.sub(r"[#*>\[\]\n]", "", body))
    # 실제 TTS 음성 길이를 재서 얻은 값 (언어마다 글자당 말하는 시간이 다르다)
    per_min = {"ko": 562, "en": 754, "es": 799}.get(lang["_lang"], 700)
    md.append(f"---\n\n*{chars:,} · ~{chars/per_min:.1f}min*\n")
    body = "\n".join(md)

    out = os.path.join(out_dir, f"script-{stamp}-{lang['_lang']}.md")
    open(out, "w", encoding="utf-8").write(body)
    print(f"  ✓ {lang['_name']:16s} {os.path.basename(out)}  ({chars:,}자 · 약 {chars/per_min:.1f}분)")

    for i, (a, m) in enumerate(zip(ans, data["matches"]), 1):
        sb = f"# Shorts {i} — {a['home']} {a['hg']}–{a['ag']} {a['away']}\n\n" + shorts_narrate(a, m, lang)
        sp = os.path.join(out_dir, f"shorts-script-{stamp}-{lang['_lang']}-{i}.md")
        open(sp, "w", encoding="utf-8").write(sb)
        sc = len(re.sub(r"[#*>\[\]\n]", "", sb))
        print(f"      Shorts {i}  {os.path.basename(sp)}  ({sc}자 · 약 {sc/per_min*60:.0f}초)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data", nargs="?")
    ap.add_argument("--lang", default="ko", help="ko / en / es / all")
    a = ap.parse_args()

    src = a.data
    if not src:
        f = sorted(glob.glob(os.path.join(HERE, "data", "week-*.json")))
        if not f:
            sys.exit("데이터가 없습니다. 먼저 python3 fetch.py 를 실행하세요.")
        src = f[-1]
    data = json.load(open(src, encoding="utf-8"))

    out_dir = os.path.join(HERE, "dist")
    os.makedirs(out_dir, exist_ok=True)
    st = re.search(r"week-([\d-]+)", os.path.basename(src))
    stamp = st.group(1) if st else "latest"

    codes = [c for c in available_langs() if c != "neutral"] if a.lang == "all" else [a.lang]
    print(f"데이터  {src}\n")
    for c in codes:
        lang = load_lang(c)
        if not lang.get("narration"):
            continue
        build_for_lang(data, lang, out_dir, stamp)


if __name__ == "__main__":
    main()
