#!/usr/bin/env python3
"""Import verified Little Queen MP4s and their thumbnails into Maze Trail."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_VIEWS = ("front", "three-quarter", "side", "rear", "orbit")
VIEW_ORDER = ("performance", *DEFAULT_VIEWS)
RUN_TITLES = {"encore": "The Royal Greeting", "demo": "Little Queen Demo"}
SAFE_NAME = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
CONCERT_RUNS = ("worldgen-concert-wardrobe", "worldgen-concert-remake", "worldgen-concert-album")
TRACK_NAME = re.compile(r"little_queen_([a-z0-9]+(?:_[a-z0-9]+)*)")
MAX_VIDEO_BYTES = 90_000_000


def title(name):
    return name.replace("-", " ").title()


def copy_video(source, destination, previous, ffmpeg, concert=False):
    try:
        receipt = json.loads(source.with_suffix(".json").read_text())
        if not isinstance(receipt, dict) or (concert and receipt.get("full_decode") is not True):
            return None
        with source.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
    except (FileNotFoundError, json.JSONDecodeError):
        return None
    if receipt.get("sha256") != digest:
        return None
    if previous and previous["sha256"] == digest and (destination / previous["video"]).is_file() \
            and (destination / previous["poster"]).is_file():
        return previous

    slug = source.stem.removeprefix("little_queen_") if concert else source.stem
    album = "worldgen-concert" if concert else source.parent.parent.name
    video = f"media/{album}/{slug}-{digest[:12]}.mp4"
    poster = video.removesuffix(".mp4") + ".jpg"
    with TemporaryDirectory(dir=destination) as staging:
        staged = Path(staging)
        copy = staged / "video.mp4"
        shutil.copyfile(source, copy)
        with copy.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                return None
        if concert and copy.stat().st_size > MAX_VIDEO_BYTES:
            web = staged / "web.mp4"
            duration = receipt.get("duration")
            if not isinstance(duration, (float, int)) or not math.isfinite(duration) or duration <= 0:
                raise ValueError(f"Missing valid duration for {source}")
            audio_rate = 160_000
            video_rate = int(8 * 80_000_000 / duration) - audio_rate
            subprocess.run([ffmpeg, "-nostdin", "-loglevel", "error", "-i", copy,
                            "-map", "0:v:0", "-map", "0:a:0", "-c:v", "libx264",
                            "-preset", "veryfast", "-threads", "3", "-pix_fmt", "yuv420p",
                            "-b:v", str(video_rate), "-maxrate", str(video_rate),
                            "-bufsize", str(2 * video_rate), "-c:a", "aac",
                            "-b:a", str(audio_rate), "-movflags", "+faststart", web], check=True)
            if web.stat().st_size > MAX_VIDEO_BYTES:
                raise ValueError(f"Web copy exceeds the publishing limit for {source}")
            copy = web
        thumbnail = staged / "poster.jpg"
        subprocess.run([ffmpeg, "-nostdin", "-loglevel", "error", "-ss", "0.5",
                        "-i", copy, "-frames:v", "1", "-vf", "scale=480:-2",
                        "-q:v", "3", thumbnail], check=True)
        if not thumbnail.is_file():
            subprocess.run([ffmpeg, "-nostdin", "-loglevel", "error", "-i", copy,
                            "-frames:v", "1", "-vf", "scale=480:-2", "-q:v", "3", thumbnail],
                           check=True)
        (destination / video).parent.mkdir(parents=True, exist_ok=True)
        copy.replace(destination / video)
        thumbnail.replace(destination / poster)
    return {"video": video, "poster": poster, "sha256": digest}


def sync_concert(source, destination, existing, ffmpeg):
    try:
        batch = json.loads((source / "runs" / CONCERT_RUNS[0] / "videos" / "batch.json").read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return existing

    clips = {clip["id"]: clip for clip in existing["clips"]} if existing else {}
    for track in batch["tracks"]:
        match = TRACK_NAME.fullmatch(track)
        if not match:
            continue
        stem = match[1]
        clip_id = stem.replace("_", "-")
        previous = clips.get(clip_id)
        last_published = previous.get("render_run") if previous else None
        for run in CONCERT_RUNS:
            folder = source / "runs" / run
            candidates = [folder / "videos" / track / f"{stem}.mp4"]
            if run == CONCERT_RUNS[0]:
                candidates.append(folder / "colab" / "raw" / f"{track}.mp4")
            published = previous if previous and "video" in previous else None
            for candidate in candidates:
                media = copy_video(candidate, destination, published, ffmpeg, concert=True)
                if media:
                    clip = {"id": clip_id, "title": title(clip_id), "render_run": run}
                    clip.update({key: media[key] for key in ("video", "poster", "sha256")})
                    if run != CONCERT_RUNS[0]:
                        clip["status"] = "Earlier cut"
                    clips[clip_id] = clip
                    break
            if media or last_published == run:
                break
        clips.setdefault(clip_id, {"id": clip_id, "title": title(clip_id)})
    return {"id": "worldgen-concert", "title": "Little Queen Concert Videos", "clips": list(clips.values())}


def sync(source, destination, ffmpeg):
    manifest = destination / "videos.json"
    existing = json.loads(manifest.read_text()) if manifest.is_file() else []
    runs = {run["id"]: run for run in existing}
    for run in sorted((source / "runs").iterdir()):
        renders = run / "renders"
        if not SAFE_NAME.fullmatch(run.name):
            continue
        if not renders.is_dir() and not (run / "assembled" / "little-queen.blend").is_file():
            continue
        entry = runs.setdefault(run.name, {"id": run.name, "title": RUN_TITLES.get(run.name, title(run.name)),
                                           "clips": []})
        clips = {clip["id"]: clip for clip in entry["clips"]}
        discovered = {file.stem for file in renders.glob("*.mp4")}
        discovered.update(folder.name for folder in (renders / "frames").glob("*/*") if folder.is_dir())
        for view in set(DEFAULT_VIEWS) | {name for name in discovered if SAFE_NAME.fullmatch(name)}:
            previous = clips.get(view, {})
            clip = {"id": view, "title": "Performance cut" if view == "performance" else title(view)}
            clip.update(copy_video(renders / f"{view}.mp4", destination,
                                   previous if "video" in previous else None, ffmpeg) or previous)
            clips[view] = clip
        order = {view: i for i, view in enumerate(VIEW_ORDER)}
        entry["clips"] = sorted(clips.values(), key=lambda clip: (order.get(clip["id"], len(order)), clip["id"]))

    concert = sync_concert(source, destination, runs.get("worldgen-concert"), ffmpeg)
    if concert:
        runs[concert["id"]] = concert
    priority = {"worldgen-concert": 0, "encore": 1}
    ordered = sorted(runs.values(), key=lambda run: (priority.get(run["id"], 2), run["id"]))
    content = json.dumps(ordered, indent=2) + "\n"
    if not manifest.exists() or content != manifest.read_text():
        with TemporaryDirectory(dir=destination) as staging:
            staged = Path(staging) / manifest.name
            staged.write_text(content, encoding="utf-8")
            staged.replace(manifest)
    published = {clip[key] for run in ordered for clip in run["clips"] if "video" in clip
                 for key in ("video", "poster")}
    for asset in (destination / "media").glob("*/*"):
        if asset.is_file() and asset.relative_to(destination).as_posix() not in published:
            asset.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT.parent / "littlequeen")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    sync(args.source, ROOT / "site" / "little-queen", args.ffmpeg)


if __name__ == "__main__":
    main()
