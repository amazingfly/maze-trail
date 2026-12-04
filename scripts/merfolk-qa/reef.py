"""Check every animated swimmer against the reef and render them in the game scene."""
import argparse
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

repo = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory() as path, sync_playwright() as playwright:
    stage = Path(path)
    subprocess.run([str(repo / "node_modules/.bin/esbuild"), str(Path(__file__).with_name("reef-stage.mjs")),
                    "--bundle", "--format=esm", "--log-level=warning", f"--outfile={stage / 'stage.js'}"], check=True)
    (stage / "index.html").write_text(
        '<style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style>'
        '<canvas></canvas><script type=module src="stage.js"></script>'
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=stage))
    Thread(target=server.serve_forever, daemon=True).start()
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_BIN") or shutil.which("google-chrome"),
                                         args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":576,"height":456})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(f"http://127.0.0.1:{server.server_port}")
    page.wait_for_function("typeof renderReefSwimmer === 'function'")
    starters = page.evaluate("merfolkStartup()")
    assert "nacre swimmer" in starters, starters
    audit = page.evaluate("verifyMerfolkTravel()")
    print(audit, flush=True)
    assert not audit["issues"], audit["issues"]
    assert min(character["cells"] for character in audit["travel"]) >= 10
    cast = page.evaluate("reefMerfolk")
    sheet=Image.new("RGB",(576,len(cast)*240),"#102633")
    labels=ImageDraw.Draw(sheet)
    for i, character in enumerate(cast):
        for j, offset in enumerate([.31,2.04]):
            image_path=args.output/f"{character['id']}-reef-{j+1}.png"
            assert page.evaluate("shot=>renderReefSwimmer(shot)",{"id":i,"time":4+j*9,"offset":offset,"isolate":j==0}), image_path
            page.screenshot(path=str(image_path))
            image=Image.open(image_path).convert("RGB")
            sheet.paste(image.resize((288,228),Image.Resampling.LANCZOS),(j*288,i*240))
            labels.text((j*288+6,i*240+228),character["name"],fill="#e5f8f8")
    sheet.save(args.output/"reef-sheet.jpg",quality=94)
    assert not errors,errors
    browser.close()
    server.shutdown()
