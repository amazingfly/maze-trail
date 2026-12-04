"""Render the reusable merfolk using the same Babylon.js meshes as the lagoon."""
import argparse
from io import BytesIO
import os
import shutil
import subprocess
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--shots", nargs="+", choices=["face", "body", "swim", "greeting"], default=["face", "body", "swim"])
parser.add_argument("--swim-preview", action="store_true")
parser.add_argument("--remix", action="store_true", help="Add a mixed-parts character to the review")
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
poses = {
    "face": [("front", .21), ("quarter", .21), ("side", .21)],
    "body": [("front", .21), ("quarter", .21), ("rear", .21)],
    "greeting": [("quarter", .86), ("quarter", 1.04), ("quarter", 1.10), ("quarter", 1.25)],
    "swim": [("quarter", .12), ("side", .12), ("side", .37), ("side", .61), ("rear", .61)],
}


class PreviewHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory() as path, sync_playwright() as playwright:
    stage = Path(path)
    subprocess.run([str(root / "node_modules/.bin/esbuild"), str(Path(__file__).with_name("stage.mjs")),
                    "--bundle", "--format=esm", "--log-level=warning", f"--outfile={stage / 'stage.js'}"], check=True)
    (stage / "index.html").write_text(
        '<style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style>'
        '<canvas></canvas><script type="module" src="stage.js"></script>'
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(PreviewHandler, directory=stage))
    Thread(target=server.serve_forever, daemon=True).start()
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_BIN") or shutil.which("google-chrome"),
                                         args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":480,"height":480})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(f"http://127.0.0.1:{server.server_port}"+("/?remix" if args.remix else ""))
    page.wait_for_function("typeof renderMerfolk === 'function'")
    cast = page.evaluate("merfolkNames")
    for shot in args.shots:
        angles=poses[shot]
        sheet=Image.new("RGB",(len(angles)*240,len(cast)*252),"#102633")
        labels=ImageDraw.Draw(sheet)
        for i, character in enumerate(cast):
            for j, (view, time) in enumerate(angles):
                pose={"id":i,"view":view,"time":time,"shot":shot}
                gesture=["wave","bow","hand-to-heart","flourish"][j] if shot=="greeting" else None
                if gesture:
                    pose["gesture"]=gesture
                page.evaluate("pose=>renderMerfolk(pose)",pose)
                image_path=args.output/f"{character['id']}-{shot}-{gesture or view}-{time:.2f}.png"
                page.screenshot(path=str(image_path), animations="disabled")
                image=Image.open(image_path).convert("RGB")
                assert image.getextrema()[0][1]-image.getextrema()[0][0]>50, image_path
                sheet.paste(image.resize((240,240),Image.Resampling.LANCZOS),(j*240,i*252))
                labels.text((j*240+6,i*252+240),f"{character['name']} · {gesture or view}"+(f" · {time:.2f}s" if shot=="swim" else ""),fill="#e5f8f8")
        sheet.save(args.output/f"{shot}-sheet.jpg",quality=94)
        print(f"Rendered {shot} for {len(cast)} characters from {len(angles)} samples",flush=True)
    if args.swim_preview:
        frames=[]
        samples=[0,1,4]
        for frame in range(32):
            strip=Image.new("RGB",(900,316),"#102633")
            for i, index in enumerate(samples):
                page.evaluate("pose=>renderMerfolk(pose)",{"id":index,"time":frame/16,"view":"side","shot":"preview"})
                image=Image.open(BytesIO(page.screenshot())).convert("RGB")
                strip.paste(image.resize((300,300),Image.Resampling.LANCZOS),(i*300,0))
                ImageDraw.Draw(strip).text((i*300+8,302),cast[index]["name"],fill="#e5f8f8")
            frames.append(strip)
        frames[0].save(args.output/"swim-preview.webp",save_all=True,append_images=frames[1:],
                       duration=[62,63]*16,loop=0,quality=88)
        print("Rendered 32 animation frames for three swimmers",flush=True)
    assert not errors,errors
    browser.close()
    server.shutdown()
