#!/usr/bin/env python3
"""주간 파이프라인 한 번에 실행: 수집 → 보드 → 대본 → 음성.

사용법:  python3 run.py              (음성까지 전부)
         python3 run.py --no-tts     (음성 빼고)
         python3 run.py --top 2      (경기 2개만)
"""
import argparse, subprocess, sys, os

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
    a = ap.parse_args()

    step("1/4  경기 데이터 수집", ["fetch.py", "--days", str(a.days), "--top", str(a.top)])
    step("2/4  그래픽 보드 생성", ["build_board.py"])
    step("3/4  대본 초안 생성", ["script.py"])
    if a.no_tts:
        print("\n(음성 생성은 건너뜀)")
    else:
        step("4/4  내레이션 음성 생성", ["tts.py"])

    print(f"\n{'='*58}\n전부 끝났습니다. dist/ 폴더를 확인하세요.\n{'='*58}")


if __name__ == "__main__":
    main()
