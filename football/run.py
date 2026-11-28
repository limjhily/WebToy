#!/usr/bin/env python3
"""주간 파이프라인 한 번에 실행 (다국어).

  수집 → 가로 보드 → 세로 Shorts → 대본 → 음성 → 언어별 타임라인 정렬

사용법:
  python3 run.py                      한국어만
  python3 run.py --langs ko,en,es     세 언어
  python3 run.py --langs all          lang 폴더에 있는 전부
  python3 run.py --no-tts             음성 빼고 (빠르게 화면만 확인)
  python3 run.py --top 2              경기 2개만
"""
import argparse, glob, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def step(title, args, quiet=False):
    print(f"\n{'─'*58}\n▶ {title}\n{'─'*58}")
    r = subprocess.run([sys.executable, "-I", os.path.join(HERE, args[0])] + args[1:],
                       capture_output=quiet, text=True)
    if r.returncode != 0:
        if quiet and r.stderr:
            print(r.stderr)
        sys.exit(f"\n✗ {title} 실패 — 여기서 멈춥니다.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--langs", default="ko", help="ko / ko,en,es / all")
    ap.add_argument("--top", type=int, default=3)
    ap.add_argument("--days", type=int, default=7)
    ap.add_argument("--no-tts", action="store_true")
    ap.add_argument("--no-shorts", action="store_true")
    a = ap.parse_args()

    step("1  경기 데이터 수집", ["fetch.py", "--days", str(a.days), "--top", str(a.top)])
    # 보드는 항상 모든 언어로 굽는다 (언어 중립판까지 한 번에 나온다)
    step("2  가로 보드 (본편용)", ["build_board.py", "--lang", "all"])
    if not a.no_shorts:
        step("3  세로 보드 (Shorts용)", ["build_shorts.py", "--lang", "all"])
    step("4  대본", ["script.py", "--lang", "all"])

    if a.no_tts:
        print("\n(음성 생성은 건너뜀)")
        return

    codes = ([c for c in sorted(os.path.splitext(os.path.basename(p))[0]
                                for p in glob.glob(os.path.join(HERE, "lang", "*.json")))
              if c != "neutral"]
             if a.langs == "all" else [c.strip() for c in a.langs.split(",") if c.strip()])

    for c in codes:
        sp = os.path.join(HERE, "dist", f"script-*-{c}.md")
        for f in sorted(glob.glob(sp)):
            step(f"5  본편 음성 — {c}", ["tts.py", f])
        for f in sorted(glob.glob(os.path.join(HERE, "dist", f"shorts-script-*-{c}-*.md"))):
            step(f"6  Shorts 음성 — {os.path.basename(f)}", ["tts.py", f], quiet=True)

    if len(codes) > 1:
        step("7  언어별 타임라인 정렬", ["timeline.py"])

    print(f"\n{'═'*58}\n전부 끝났습니다. dist/ 폴더를 확인하세요.\n{'═'*58}")


if __name__ == "__main__":
    main()
