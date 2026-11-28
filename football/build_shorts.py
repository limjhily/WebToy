#!/usr/bin/env python3
"""경기별 세로형(9:16) Shorts 보드를 굽는다.

사용법:  python3 build_shorts.py [data/week-....json] [--lang ko|en|es|neutral|all]
결과:    dist/shorts-<날짜>-<언어>-N.html   (경기 하나당 한 파일)
"""
import argparse, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_board import load_lang, available_langs, team_name


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data", nargs="?")
    ap.add_argument("--lang", default="ko")
    a = ap.parse_args()

    src = a.data
    if not src:
        f = sorted(glob.glob(os.path.join(HERE, "data", "week-*.json")))
        if not f:
            sys.exit("데이터가 없습니다. 먼저 python3 fetch.py 를 실행하세요.")
        src = f[-1]

    raw = json.load(open(src, encoding="utf-8"))
    brand = {}
    bp = os.path.join(HERE, "brand.json")
    if os.path.exists(bp):
        brand = {k: v for k, v in json.load(open(bp, encoding="utf-8")).items()
                 if not k.startswith("_")}

    tpl = open(os.path.join(HERE, "board", "shorts.html"), encoding="utf-8").read()
    out_dir = os.path.join(HERE, "dist")
    os.makedirs(out_dir, exist_ok=True)
    stamp = re.search(r"week-([\d-]+)", os.path.basename(src))
    stamp = stamp.group(1) if stamp else "latest"

    codes = available_langs() if a.lang == "all" else [a.lang]
    for c in codes:
        lang = load_lang(c)
        lg = lang.get("leagues") or {}
        b = dict(brand)
        for k in ("channel", "handle", "credit"):
            v = brand.get(f"{k}_{c}")
            if v:
                b[k] = v
        for i, m0 in enumerate(raw["matches"], 1):
            m = json.loads(json.dumps(m0))
            m["home"] = team_name(m["home"], lang)
            m["away"] = team_name(m["away"], lang)
            m["leagueKo"] = lg.get(m.get("league"), m.get("leagueKo") or m.get("league"))
            m["brand"] = b
            m["i18n"] = {"ui": lang["ui"]}
            for k in ("momentum", "events", "lineup", "tableTop", "attackingZones", "table"):
                m.pop(k, None)
            payload = json.dumps(m, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
            title = f"Shorts {m['home']} {m['hg']}-{m['ag']} {m['away']} · {lang['_name']}"
            out = os.path.join(out_dir, f"shorts-{stamp}-{c}-{i}.html")
            open(out, "w", encoding="utf-8").write(
                tpl.replace("__TITLE__", title).replace("__DATA__", payload))
            print(f"  ✓ {c} {i}  {os.path.basename(out)}  ({os.path.getsize(out)//1024}KB)")


if __name__ == "__main__":
    main()
