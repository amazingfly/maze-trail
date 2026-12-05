#!/usr/bin/env python3
"""Import verified Little Queen MP4s and their thumbnails into Maze Trail."""

import argparse
import hashlib
import json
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


def title(name):
    return name.replace("-", " ").title()


def copy_video(source, destination, previous, ffmpeg):
    try:
        receipt = json.loads(source.with_suffix(".json").read_text())
        with source.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
    except (FileNotFoundError, json.JSONDecodeError):
        return previous
    if not isinstance(receipt, dict) or receipt.get("sha256") != digest:
        return previous
    if previous and previous["sha256"] == digest and (destination / previous["video"]).is_file() \
            and (destination / previous["poster"]).is_file():
        return previous

    name = f"{source.stem}-{digest[:12]}"
    video = f"media/{source.parent.parent.name}/{name}.mp4"
    poster = video.removesuffix(".mp4") + ".jpg"
    with TemporaryDirectory(dir=destination) as staging:
        staged = Path(staging)
        copy = staged / "video.mp4"
        shutil.copyfile(source, copy)
        with copy.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                return previous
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
                                   previous if "video" in previous else None, ffmpeg) or {})
            clips[view] = clip
        order = {view: i for i, view in enumerate(VIEW_ORDER)}
        entry["clips"] = sorted(clips.values(), key=lambda clip: (order.get(clip["id"], len(order)), clip["id"]))

    ordered = sorted(runs.values(), key=lambda run: (run["id"] != "encore", run["id"]))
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
