"""Verify early rescue placement and voluntary pose calibration on the bundled XR entry."""
import math
import os
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or shutil.which("google-chrome"),
                                 args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":390,"height":844}, has_touch=True, is_mobile=True)
    errors = []
    def record_error(error):
        if str(error) not in errors:
            errors.append(str(error))
            print(error.stack, flush=True)
    page.on("pageerror", record_error)
    page.add_init_script(path=Path(__file__).with_name("mock-xr.js"))
    page.goto(sys.argv[1])
    page.evaluate("mockRoom.floorOnly(true);mockRoom.aim(0,-.92)")
    page.locator("#begin:enabled").tap()
    page.locator("#phaser:enabled").wait_for()
    for heading in [0, .5, -.5, 1, -1, 1.6, -1.6]:
        page.evaluate("yaw=>mockRoom.aim(yaw,-.92)", heading)
        page.wait_for_timeout(350)
        if page.locator("#rescue-objective").is_visible():
            break
    page.locator("#rescue-objective").wait_for()
    assert page.locator("#ar-ui").get_attribute("data-world")=="false"
    assert page.locator("#charge").is_hidden()
    print("A hatchling quest started on measured floor without any ceiling or walls.",flush=True)

    def mark(name, yaw, pos):
        page.evaluate("([yaw,pos])=>mockRoom.aim(yaw,-.35,pos)", [yaw,pos])
        page.locator("#landmarks").tap()
        page.locator("#landmark-name").fill(name)
        page.locator("#save-landmark").tap()
        page.locator("#landmark-panel").wait_for(state="hidden")

    mark("Kitchen speaker", .7, [.4,1.55,.3])
    mark("Hall doorway", -.8, [-.3,1.5,.6])
    page.locator("#end-room").tap()
    page.locator("#resume").wait_for()
    saved = page.evaluate("JSON.parse(localStorage.getItem('room-expedition-map-v1'))")
    assert [p["name"] for p in saved["landmarks"]]==["Kitchen speaker","Hall doorway"]
    page.reload()
    # Resume with different XR coordinates, at the second landmark, with no depth evidence.
    page.evaluate("mockRoom.origin();mockRoom.jump();mockRoom.aim(-.8,-.35,[-.3,1.5,.6]);mockRoom.depth(false)")
    page.locator("#resume").tap()
    page.wait_for_function("document.querySelector('#ar-ui').dataset.tracking==='true'")
    page.locator("#landmarks").tap()
    page.locator("#known-landmark").select_option(label="Hall doorway")
    page.locator("#align-landmark").tap()
    page.locator("#landmark-panel").wait_for(state="hidden")
    assert page.locator("#ar-ui").get_attribute("data-map-source")=="saved"
    corrected = page.evaluate("({p:mockRoom.lastOffset.position,yaw:mockRoom.lastOffset.yaw})")
    assert math.dist(corrected["p"], [3.1,0,0])<.001 and abs(corrected["yaw"])<.001,corrected
    page.evaluate("mockRoom.depth(true)")
    page.locator("#phaser:enabled").wait_for()
    page.locator("#end-room").tap()
    page.locator("#resume").wait_for()
    after = page.evaluate("JSON.parse(localStorage.getItem('room-expedition-map-v1'))")
    assert after["landmarks"]==saved["landmarks"] and len(after["tiles"])>=len(saved["tiles"])
    assert not errors,errors
    print("Two landmarks persisted. Returning to the second fixed a 3.1 m origin shift and rotated reference space with depth disabled.",flush=True)
    browser.close()
