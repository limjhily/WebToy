#!/usr/bin/env python3
"""주간 파이프라인 한 번에 실행.

  수집 → 가로 보드 → 세로 Shorts 보드 → 대본(본편+Shorts) → 음성

사용법:  python3 run.py              전부
         python3 run.py --no-tts     음성 빼고
         python3 run.py --no-shorts  Shorts 빼고
         python3 run.py --top 2      경기 2개만
"""
import argparse, glob, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def step(title, args):
    print(f"\n{'='*58}\n▶ {title}\n{'='*58}")
    r = subprocess.run([sys.executable, "-I", os.path.join(HERE, args[0])] + args[1:])
    if r.returncode != 0:
        sys.exit(f"\n✗ {title} 실패 — 여기서 멈춥니다.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=3)
    ap.add_argument("--days", type=int, default=7)
    ap.add_argument("--no-tts", action="store_true")
    ap.add_argument("--no-shorts", action="store_true")
    a = ap.parse_args()

    step("1  경기 데이터 수집", ["fetch.py", "--days", str(a.days), "--top", str(a.top)])
    step("2  가로 보드 생성 (본편용)", ["build_board.py"])
    if not a.no_shorts:
        step("3  세로 보드 생성 (Shorts용)", ["build_shorts.py"])
    step("4  대본 생성 (본편 + Shorts)", ["script.py"])

    if a.no_tts:
        print("\n(음성 생성은 건너뜀)")
    else:
        step("5  본편 내레이션 음성", ["tts.py"])
        if not a.no_shorts:
            for sp in sorted(glob.glob(os.path.join(HERE, "dist", "shorts-script-*.md"))):
                step(f"6  Shorts 음성 — {os.path.basename(sp)}", ["tts.py", sp])

    print(f"\n{'='*58}\n전부 끝났습니다. dist/ 폴더를 확인하세요.\n{'='*58}")


if __name__ == "__main__":
    main()
