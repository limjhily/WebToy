#!/usr/bin/env python3
"""캡처한 프레임과 음성으로 영상 파일을 만든다. (영상 만들기 2단계)

timeline.py 가 맞춰 놓은 길이를 그대로 써서, 화면 전환과 말이 정확히 맞습니다.
여러 언어를 넘기면 오디오 트랙이 여러 개 들어간 mp4 하나가 나옵니다.
유튜브에 올릴 때는 보통 영상 1개 + 언어별 음성 파일을 따로 올리지만,
이 파일 하나로 "언어 바꿔 듣기"가 실제로 되는지 미리 확인할 수 있습니다.

사용법:
  python3 video.py dist/frames/board-2026-11-28-ko --langs ko
  python3 video.py dist/frames/board-2026-11-28-neutral --langs ko,en,es
  python3 video.py dist/frames/shorts-... --audio dist/audio-...-ko-shorts2 --gap 0.4
"""
import argparse, glob, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, "dist")
ISO = {"ko": "kor", "en": "eng", "es": "spa"}


def dur(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "default=nw=1:nk=1", p],
                         capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def mp3s(d):
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(".mp3")]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("frames", help="render.py 가 만든 폴더")
    ap.add_argument("--langs", default="ko", help="넣을 음성 언어 (ko / ko,en,es)")
    ap.add_argument("--audio", default=None, help="특정 음성 폴더를 직접 지정 (Shorts용)")
    ap.add_argument("--gap", type=float, default=0.6, help="슬라이드 사이 간격(초)")
    ap.add_argument("--out", default=None)
    ap.add_argument("--crf", type=int, default=23)
    a = ap.parse_args()

    fdir = os.path.abspath(a.frames)
    man = json.load(open(os.path.join(fdir, "frames.json"), encoding="utf-8"))
    slides = man["slides"]
    burst_s = man["burstMs"] / 1000.0

    codes = [c.strip() for c in a.langs.split(",") if c.strip()]

    # 슬라이드별 길이: 쓰는 언어 중 가장 긴 쪽 + 간격 (timeline.py 와 같은 규칙)
    if a.audio:
        sets = {codes[0]: os.path.abspath(a.audio)}
        stamp = None
    else:
        stamp = None
        sets = {}
        for c in codes:
            d = sorted(glob.glob(os.path.join(DIST, f"audio-*-{c}")))
            d = [x for x in d if os.path.isdir(x) and "shorts" not in os.path.basename(x)]
            if not d:
                sys.exit(f"음성 폴더가 없습니다: audio-*-{c}")
            sets[c] = d[-1]
            stamp = re.search(r"audio-([\d-]+)-", os.path.basename(d[-1])).group(1)

    durs = {c: [dur(p) for p in mp3s(d)] for c, d in sets.items()}
    n = min(len(slides), min(len(v) for v in durs.values()))
    if len(slides) != min(len(v) for v in durs.values()):
        print(f"※ 슬라이드 {len(slides)}장 / 음성 {min(len(v) for v in durs.values())}개 "
              f"— 앞에서부터 {n}개만 씁니다.")
    slots = [max(durs[c][i] for c in durs) + a.gap for i in range(n)]
    total = sum(slots)

    # ffmpeg concat 목록: 앞부분은 움직이는 프레임, 나머지는 정지 화면
    lines = ["ffconcat version 1.0"]
    for i in range(n):
        s, slot = slides[i], slots[i]
        nb = min(len(s["burst"]), max(int(slot / burst_s) - 1, 1))
        for f in s["burst"][:nb]:
            lines.append(f"file '{f}'")
            lines.append(f"duration {burst_s:.4f}")
        rest = max(slot - nb * burst_s, 0.05)
        lines.append(f"file '{s['still']}'")
        lines.append(f"duration {rest:.4f}")
    lines.append(f"file '{slides[n-1]['still']}'")      # concat 마지막 항목은 한 번 더 적어야 한다
    lst = os.path.join(fdir, "concat.txt")
    open(lst, "w").write("\n".join(lines) + "\n")

    base = os.path.basename(fdir)
    out = a.out or os.path.join(DIST, f"video-{base}-{'-'.join(codes)}.mp4")

    print(f"슬라이드 {n}장 · 전체 {int(total//60)}분 {total%60:.1f}초 · 언어 {', '.join(codes)}")
    print("인코딩 중…")

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst]
    for c in codes:
        trk = os.path.join(DIST, f"track-{stamp}-{c}.mp3") if stamp else None
        if trk and os.path.exists(trk):
            cmd += ["-i", trk]
        else:
            # 통짜 트랙이 없으면 조각들을 그 자리에서 이어 붙인다
            tmp = os.path.join(fdir, f"_track_{c}.mp3")
            build_track(mp3s(sets[c])[:n], slots, tmp)
            cmd += ["-i", tmp]
    cmd += ["-map", "0:v"]
    for k in range(len(codes)):
        cmd += ["-map", f"{k+1}:a"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", str(a.crf),
            "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart",
            "-c:a", "aac", "-b:a", "160k", "-shortest"]
    for k, c in enumerate(codes):
        cmd += [f"-metadata:s:a:{k}", f"language={ISO.get(c,c)}",
                f"-metadata:s:a:{k}", f"title={c}"]
    cmd += [out]
    subprocess.run(cmd, check=True)

    mb = os.path.getsize(out) / 1024 / 1024
    print(f"\n완료 → {out}")
    print(f"      {dur(out):.1f}초 · {mb:.1f}MB · 오디오 트랙 {len(codes)}개")


def build_track(files, slots, out):
    cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    for f in files:
        cmd += ["-i", f]
    parts = "".join(f"[{i}]apad=whole_dur={slots[i]:.3f}[a{i}];" for i in range(len(files)))
    chain = "".join(f"[a{i}]" for i in range(len(files)))
    cmd += ["-filter_complex", f"{parts}{chain}concat=n={len(files)}:v=0:a=1[out]",
            "-map", "[out]", "-b:a", "192k", out]
    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    main()
