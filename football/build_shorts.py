#!/usr/bin/env python3
"""경기별 세로형(9:16) Shorts 보드를 굽는다.

사용법:  python3 build_shorts.py [data/week-....json]
결과:    dist/shorts-<날짜>-1.html, -2.html, …  (경기 하나당 한 파일)
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_board import ko


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else None
    if not src:
        f = sorted(glob.glob(os.path.join(HERE, "data", "week-*.json")))
        if not f:
            sys.exit("데이터가 없습니다. 먼저 python3 fetch.py 를 실행하세요.")
        src = f[-1]

    data = json.load(open(src, encoding="utf-8"))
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

    made = []
    for i, m in enumerate(data["matches"], 1):
        m = dict(m)
        m["home"], m["away"] = ko(m["home"]), ko(m["away"])
        m["brand"] = brand
        # Shorts 에는 필요 없는 큰 덩어리를 빼서 파일을 가볍게 한다
        for k in ("momentum", "events", "lineup", "tableTop", "attackingZones"):
            m.pop(k, None)
        payload = json.dumps(m, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
        out = os.path.join(out_dir, f"shorts-{stamp}-{i}.html")
        title = f"Shorts {m['home']} {m['hg']}-{m['ag']} {m['away']}"
        open(out, "w", encoding="utf-8").write(
            tpl.replace("__TITLE__", title).replace("__DATA__", payload))
        made.append((out, f"{m['home']} {m['hg']}-{m['ag']} {m['away']}"))

    for path, label in made:
        print(f"  ✓ {os.path.basename(path)}  {label}  ({os.path.getsize(path)//1024}KB)")
    print(f"\nShorts {len(made)}개 → {out_dir}")


if __name__ == "__main__":
    main()
