#!/usr/bin/env python3
"""Export archived MazeGen geometry and illustrations for the website."""

import argparse
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]


def compact(point):
    return [round(value, 5) for value in point]


def export_artwork(page, library, output, digest, load_svg, exported):
    artwork = []
    frame = None
    for item in page["artwork"]:
        sha = item["sha256"]
        filename = f"{sha}.svg"
        if not re.fullmatch(r"[0-9a-f]{64}", sha) or item["asset"] != f"assets/{filename}":
            raise ValueError(f"Invalid artwork reference in {page['page_id']}")
        if sha not in exported:
            archived = library / "assets" / filename
            content = archived.read_bytes()
            if digest(content) != sha:
                raise ValueError(f"Archived artwork failed verification: {archived}")
            load_svg(archived)

            output.mkdir(parents=True, exist_ok=True)
            target = output / filename
            if not target.exists() or target.read_bytes() != content:
                temp = target.with_suffix(".tmp")
                temp.write_bytes(content)
                temp.replace(target)
            exported.add(sha)

        if item.get("role") == "frame":
            scale = page["layout"]["scale"]
            x, y = page["layout"]["offset"]
            left, top, right, bottom = item["page_bounds_pt"]
            frame = {
                "asset": sha,
                "bounds": compact(((left - x) / scale, (top - y) / scale,
                                   (right - x) / scale, (bottom - y) / scale)),
            }
            continue
        artwork.append({
            "asset": sha,
            "center": compact(item["maze_center"]),
            "size": round(item["maze_viewport"], 5),
            "angle": item["rotation_deg"],
        })
    return artwork, frame


def joined_paths(lines, path_data):
    return "".join(path_data(line) + ("Z" if line[0] == line[-1] else "") for line in lines)


def corners(cell):
    return [point for side in cell["sides"] for point in side[:-1]]


def encode(page, mesh, midpoint, path_data, wall_paths, artwork):
    source = page["source"]
    layout = page["layout"]
    config = source["config"]
    openings = [page["openings"][key] for key in ("start", "destination")]
    # Keep passage order. MazeGen uses it to break ties between equal shortest routes.
    passages = []
    for edge in sorted(source["passages"]):
        line, (a, b) = mesh.edges[edge]
        passages.append([a, b, *compact(midpoint(line))])

    payload = {
        "version": 2,
        "id": page["page_id"],
        "title": source.get("title") or (source.get("quest") or {}).get("name") or "Maze solution",
        "difficulty": config["difficulty"],
        "bounds": compact(mesh.bounds),
        "wallWidth": round(config["wall_pt"] / layout["scale"], 5),
        "wallStyle": config["wall_style"],
        "corridor": round(layout["corridor"] / layout["scale"], 5),
        "walls": joined_paths(page["walls"], path_data),
        "centers": [compact(cell["center"]) for cell in mesh.cells],
        "polygons": [
            [compact(point) for point in corners(cell)]
            if index not in mesh.reserved else None
            for index, cell in enumerate(mesh.cells)
        ],
        "passages": passages,
        "artwork": artwork,
        "openings": [
            [opening["cell"], compact(opening["center"]), compact(opening["outward"])]
            for opening in openings
        ],
    }
    if config.get("outline_pt"):
        gaps = set(source["passages"]) | set(source["openings"])
        payload["outline"] = {
            "path": joined_paths(wall_paths(mesh, gaps, exterior=True), path_data),
            "width": round(config["outline_pt"] / layout["scale"], 5),
        }
    if config.get("room_style") == "open" and source.get("rooms"):
        payload["roomFloor"] = "".join(
            path_data(corners(mesh.cells[cell])) + "Z"
            for room in source["rooms"] for cell in room["floor"]
        )
    return payload


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mazegen", type=Path, default=ROOT.parent / "mazeGen")
    parser.add_argument("--library", type=Path, help="MazeGen page library root")
    parser.add_argument("--output", type=Path, default=ROOT / "site" / "data")
    parser.add_argument("--production-manifest", type=Path,
                        help="Export this production book and set the selector to its maze pages")
    parser.add_argument("--book-catalog", type=Path,
                        help="Save printed page numbers and IDs for this book's website")
    parser.add_argument("--keep-selector", action="store_true",
                        help="Keep the default random maze selection when adding a companion book")
    parser.add_argument("ids", nargs="*", help="Optional mz1_ page IDs to export")
    args = parser.parse_args()
    if args.production_manifest and args.ids:
        parser.error("choose either a production manifest or individual page IDs")
    if args.book_catalog and not args.production_manifest:
        parser.error("--book-catalog requires a production manifest")

    sys.path.insert(0, str(args.mazegen.resolve()))
    from mazegen.assets import load_svg
    from mazegen.geometry import Mesh, midpoint
    from mazegen.page_identity import canonical, digest, parse_id, short_id
    from mazegen.render import path_data, wall_paths

    library = args.library or args.mazegen / "page-library"
    pages = library / "pages"
    ids = args.ids
    production = None
    if args.production_manifest:
        manifest = json.loads(args.production_manifest.read_text(encoding="utf-8"))
        if manifest["schema"] != "mazegen-production-v1":
            parser.error("expected a MazeGen production manifest")
        maze_pages = [page for page in manifest["pages"] if page["kind"] == "maze"]
        production = {parse_id(page["page_id"]): page["difficulty"] for page in maze_pages}
        if not production or len(production) != len(maze_pages):
            parser.error("production maze pages must have unique IDs")
        ids = list(production)
    files = ([pages / f"{parse_id(value)}.json" for value in ids] if ids
             else sorted(pages.glob("mz1_*.json")))
    if not files:
        parser.error(f"no archived pages found in {pages}")

    args.output.mkdir(parents=True, exist_ok=True)
    exported = set()
    for file in files:
        page = json.loads(file.read_text(encoding="utf-8"))
        record = {key: value for key, value in page.items() if key not in {"page_id", "sha256", "svg"}}
        checksum = digest(canonical(record))
        if (page["schema"] != "mazegen-page-v1" or file.stem != page["page_id"]
                or checksum != page["sha256"] or short_id(checksum) != file.stem):
            raise ValueError(f"Invalid archived page: {file}")
        source = page["source"]
        mesh = Mesh(source["cells"], set(source["reserved"]))
        artwork, frame = export_artwork(page, library, args.output / "art", digest, load_svg, exported)
        payload = encode(page, mesh, midpoint, path_data, wall_paths, artwork)
        if frame is not None:
            payload["frame"] = frame
        if production is not None and payload["difficulty"] != production[file.stem]:
            raise ValueError(f"Production difficulty disagrees with the archive: {file}")
        target = args.output / file.name
        temp = target.with_suffix(".tmp")
        temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
                        encoding="utf-8")
        temp.replace(target)
    if production is not None and not args.keep_selector:
        selection = args.output / "selector-pages.json"
        temp = selection.with_suffix(".tmp")
        temp.write_text(json.dumps(ids, indent=2) + "\n", encoding="utf-8")
        temp.replace(selection)
    if args.book_catalog:
        catalog = [{"page": page["number"], "id": parse_id(page["page_id"])} for page in maze_pages]
        temp = args.book_catalog.with_suffix(".tmp")
        temp.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
        temp.replace(args.book_catalog)
    print(f"Exported {len(files)} maze pages and {len(exported)} unique illustrations to {args.output}")


if __name__ == "__main__":
    main()
