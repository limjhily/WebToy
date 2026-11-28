#!/usr/bin/env python3
"""여러 언어 음성을 같은 타임라인에 맞춘다.

왜 필요한가:
  유튜브는 영상 하나에 여러 언어 음성을 붙일 수 있습니다(다국어 오디오 트랙).
  그런데 같은 내용이라도 언어마다 말하는 길이가 다릅니다.
  그대로 올리면 영상은 아직 재생 중인데 음성만 먼저 끝나버립니다.
  이 스크립트는 슬라이드마다 '가장 긴 언어'를 기준으로 칸을 잡고,
  짧은 언어는 뒤에 무음을 채워 모든 언어가 같은 지점에서 다음 슬라이드로 넘어가게 합니다.

사용법:  python3 timeline.py [--gap 0.6]
결과:    dist/track-<날짜>-<언어>.mp3   언어별 통짜 음성 (길이가 전부 같음)
         dist/timeline-<날짜>.md        화면 전환 시각표 (편집할 때 보는 표)
"""
import argparse, glob, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, "dist")


def duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", path],
        capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def find_sets():
    """dist/audio-<날짜>-<언어>/ 폴더들을 모은다 (Shorts 폴더는 제외)."""
    sets = {}
    for d in sorted(glob.glob(os.path.join(DIST, "audio-*"))):
        if not os.path.isdir(d) or "shorts" in os.path.basename(d):
            continue
        m = re.match(r"audio-([\d-]+)-([a-z]+)$", os.path.basename(d))
        if m:
            sets.setdefault(m.group(1), {})[m.group(2)] = d
    return sets


def mp3s(d):
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(".mp3")]


def build_track(files, slots, out):
    """각 파일 뒤에 무음을 붙여 slot 길이로 맞춘 뒤 하나로 잇는다."""
    cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    for f in files:
        cmd += ["-i", f]
    parts = "".join(f"[{i}]apad=whole_dur={slots[i]:.3f}[a{i}];" for i in range(len(files)))
    chain = "".join(f"[a{i}]" for i in range(len(files)))
    cmd += ["-filter_complex", f"{parts}{chain}concat=n={len(files)}:v=0:a=1[out]",
            "-map", "[out]", "-b:a", "192k", out]
    subprocess.run(cmd, check=True)


def fmt(sec):
    return f"{int(sec//60):02d}:{sec%60:05.2f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gap", type=float, default=0.6, help="슬라이드 사이 숨 쉬는 간격(초)")
    a = ap.parse_args()

    sets = find_sets()
    if not sets:
        sys.exit("음성 폴더가 없습니다. 먼저 python3 tts.py 를 언어별로 실행하세요.")
    stamp = sorted(sets)[-1]
    langs = sets[stamp]
    if len(langs) < 2:
        print(f"※ 언어가 하나뿐입니다({', '.join(langs)}). 그대로 통짜 트랙만 만듭니다.")

    print(f"날짜 {stamp} · 언어 {', '.join(sorted(langs))}\n")

    tracks = {c: mp3s(d) for c, d in langs.items()}
    n = min(len(v) for v in tracks.values())
    if len(set(len(v) for v in tracks.values())) > 1:
        print(f"※ 언어마다 파일 수가 다릅니다. 앞에서부터 {n}개만 맞춥니다.")

    durs = {c: [duration(p) for p in v[:n]] for c, v in tracks.items()}
    slots = [max(durs[c][i] for c in durs) + a.gap for i in range(n)]

    # 시각표
    rows, t = [], 0.0
    for i in range(n):
        rows.append((i + 1, os.path.basename(tracks[sorted(langs)[0]][i]), t, slots[i]))
        t += slots[i]

    md = [f"# 화면 전환 시각표 — {stamp}\n",
          f"전체 길이 **{fmt(t)}** · 슬라이드 {n}장 · 언어 {', '.join(sorted(langs))}\n",
          "편집 프로그램에서 아래 '시작' 시각에 맞춰 보드를 한 칸씩 넘기세요.",
          "언어별 음성 트랙은 길이가 모두 같으므로, 영상은 한 번만 만들면 됩니다.\n",
          "| # | 시작 | 길이 | " + " | ".join(sorted(langs)) + " |",
          "|---:|---|---|" + "---|" * len(langs)]
    for i, (idx, name, start, slot) in enumerate(rows):
        cells = " | ".join(f"{durs[c][i]:.1f}s" for c in sorted(langs))
        md.append(f"| {idx} | {fmt(start)} | {slot:.1f}s | {cells} |")
    md.append(f"\n합계: " + " · ".join(
        f"{c} {sum(durs[c]):.0f}s" for c in sorted(langs)) + f" → 맞춘 길이 {t:.0f}s\n")

    tl = os.path.join(DIST, f"timeline-{stamp}.md")
    open(tl, "w", encoding="utf-8").write("\n".join(md))
    print(f"시각표 → {tl}")
    print(f"전체 길이 {fmt(t)}\n")

    for c in sorted(langs):
        out = os.path.join(DIST, f"track-{stamp}-{c}.mp3")
        build_track(tracks[c][:n], slots, out)
        print(f"  ✓ {c}  {os.path.basename(out)}  "
              f"({duration(out):.1f}s · {os.path.getsize(out)//1024}KB)")


if __name__ == "__main__":
    main()
