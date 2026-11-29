"""Exercise the shipped DOM controls with synthetic pose/depth and a real XR framebuffer."""
import argparse
import os
import shutil
from pathlib import Path

from playwright.sync_api import TimeoutError as PlaywrightTimeout, sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("url",help="Built room/ URL, local or deployed")
ap.add_argument("output",type=Path)
ap.add_argument("--shield",action="store_true",help="Wait for and photograph a shield impact before shooting")
args = ap.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or shutil.which("google-chrome"),
                                 args=["--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    errors = []
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.add_init_script(path=Path(__file__).with_name("mock-xr.js"))
    page.goto(args.url)
    page.evaluate("mockRoom.aim(0,-1.04);mockRoom.depth(false)")
    page.locator("#begin:enabled").tap()
    page.locator("#ar-ui").wait_for()
    assert page.locator("#phaser").is_disabled()
    assert page.locator("#weapon").get_attribute("aria-pressed")=="true"
    assert page.locator("#rescue-objective").is_hidden()
    assert "depth-sensing" in page.evaluate("requestedFeatures")
    # Examine the rendered alpha over the left and right thirds of the view.
    page.evaluate("""() => {
      window.mistLevels=()=>{
        const c=document.getElementById('discovery-fog')
        const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data
        return [.22,.79].map(f=>{
          let sum=0,n=0
          for(let y=8;y<23;y++) for(let x=-3;x<=3;x++) {
            sum+=p[(y*c.width+Math.floor(f*c.width)+x)*4+3];n++
          }
          return sum/n
        })
      }
    }""")
    assert min(page.evaluate("mistLevels()"))>150
    page.screenshot(path=str(args.output/"entry-mist.png"))
    # Level gaze with a narrow band of wall depth and no floor or ceiling.
    page.evaluate("mockRoom.aim(0,0);mockRoom.wallOnly(true);mockRoom.width(.54);mockRoom.depth(true)")
    page.locator("#phaser:enabled").wait_for()
    page.wait_for_function("document.getElementById('scan-state').textContent==='Exploring'")
    assert page.locator("#ar-ui").get_attribute("data-armed")=="false"
    # Hold on an empty part of the view before the first rescue or encounter.
    cdp = page.context.new_cdp_session(page)
    cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":196,"y":424}]})
    page.wait_for_function("""()=>{
      mockRoom.snapshot()
      const c=document.querySelector('#xr-mirror')
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      let hot=0
      for(let i=0;i<data.length;i+=16)
        if(data[i]>195 && data[i]>data[i+1]*1.2 && data[i+1]>data[i+2]*1.4) hot++
      return hot>30
    }""")
    cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
    page.locator("#weapon").tap()
    assert page.locator("#phaser").get_attribute("aria-label")=="Fire phaser"
    page.touchscreen.tap(196,424)
    assert page.locator("#charge").is_hidden()
    page.evaluate("mockRoom.wallOnly(false);mockRoom.aim(0,-1.04)")
    page.wait_for_function("mistLevels()[0]<30 && mistLevels()[1]>150")
    page.locator("#phaser:enabled").wait_for()
    if "view=camera" in args.url: assert page.locator("#charge").is_hidden()
    page.wait_for_function("document.getElementById('ar-ui').dataset.armed==='true'")
    page.wait_for_function("mockRoom.snapshot()>2000")
    page.screenshot(path=str(args.output/"partial-floor.png"))
    page.evaluate("mockRoom.depth(false);mockRoom.aim(Math.PI,.18)")
    page.wait_for_function("Math.min(...mistLevels())>150")
    page.evaluate("mockRoom.width(1);mockRoom.aim(0,-1.04);mockRoom.depth(true)")
    page.wait_for_function("Math.max(...mistLevels())<35")
    print("Entered in fog; only the observed half cleared. The floor and phaser appeared before enclosure.",flush=True)
    def capture(name):
        assert page.evaluate("mockRoom.snapshot()")>2000, "XR render target was empty"
        page.screenshot(path=str(args.output/(name+".png")))
    def find_target():
        for i in range(50):
            if page.locator("#ar-ui").get_attribute("data-lock")=="true":
                return
            if i%3==0: page.evaluate("i=>mockRoom.aim(i*.51,-.87)",i//3)
            page.wait_for_timeout(220)
        raise AssertionError("Visible target did not enter the reticle")
    if args.shield:
        page.evaluate("""() => {
          const shield=document.getElementById('shield-hit'), scars=document.getElementById('shield-scars'), spatter=document.getElementById('hit-spatter')
          function watch() {
            if(shield.getAnimations().length && Number(getComputedStyle(shield).opacity)>.20) {
              mockRoom.snapshot()
              // Hold the first actual hit frame for the screenshot.
              for(const a of [...shield.getAnimations(),...scars.getAnimations(),...spatter.getAnimations()]) a.pause()
              return
            }
            requestAnimationFrame(watch)
          }
          watch()
        }""")
        for i in range(8):
            find_target()
            page.wait_for_timeout(1000)
            if page.evaluate("document.getElementById('shield-hit').getAnimations().some(a=>a.playState==='paused')"): break
        assert page.evaluate("document.getElementById('shield-hit').getAnimations().some(a=>a.playState==='paused')"), "No shield hit"
        page.screenshot(path=str(args.output/"shield-hit.png"))
        page.evaluate("""() => {
          document.getElementById('shield-hit').getAnimations().forEach(a=>a.cancel())
          const scars=document.getElementById('shield-scars')
          const [fade]=scars.getAnimations()
          if(!fade || fade.effect.getTiming().duration<2600 || !scars.dataset.kind)
            throw new Error('Missing attack marks or slow fade')
          fade.currentTime=1300
          const spatter=document.getElementById('hit-spatter')
          const [drops]=spatter.getAnimations()
          if(!drops || drops.effect.getTiming().duration<3500 ||
            !spatter.getContext('2d').getImageData(0,0,360,640).data.some((value,i)=>i%4===3 && value>128))
            throw new Error('Missing lasting red spatter')
          drops.currentTime=1300
          mockRoom.snapshot()
        }""")
        assert float(page.locator("#shield-scars").evaluate("e=>getComputedStyle(e).opacity"))>.08
        page.screenshot(path=str(args.output/"shield-marks-fading.png"))
        page.evaluate("""() => {
          const [fade]=document.getElementById('shield-scars').getAnimations()
          fade.finish()
          document.getElementById('hit-spatter').getAnimations().forEach(animation=>animation.finish())
        }""")
        assert float(page.locator("#shield-scars").evaluate("e=>getComputedStyle(e).opacity"))==0
    find_target()
    capture("tracked-target")
    # A near miss on the glass should be assisted to the nearest visible target.
    for i in range(5):
        page.touchscreen.tap(207,428)
        page.wait_for_timeout(165)
        if int(page.locator("#tag-count").inner_text()): break
        find_target()
    assert int(page.locator("#tag-count").inner_text())==1,"Touch did not land a single assisted shot"
    if "view=camera" in args.url:
        assert page.locator("#charge").is_hidden()
    else:
        page.locator("#charge").wait_for()
        assert page.locator("#ar-ui").get_attribute("data-world")=="false"
    print("Tapped a dinosaur before mapping the ceiling or enclosing the room.",flush=True)
    capture("after-shot")
    page.evaluate("mockRoom.pause(true)")
    page.wait_for_function("document.querySelector('#phaser').disabled")
    page.touchscreen.tap(198,423)
    assert page.locator("#tag-count").inner_text()=="1"
    page.evaluate("mockRoom.pause(false)")
    page.locator("#phaser:enabled").wait_for()
    page.evaluate("mockRoom.depth(false)")
    page.wait_for_function("document.querySelector('#phaser').disabled")
    page.evaluate("mockRoom.depth(true)")
    page.locator("#phaser:enabled").wait_for()
    page.evaluate("mockRoom.scan()")
    page.get_by_text("Room mapped",exact=True).wait_for(timeout=95000)
    if "view=camera" not in args.url:
        assert page.evaluate("optionalFeatures.includes('anchors')")
        page.wait_for_function("mockRoom.anchorCount>0")
        page.wait_for_function("document.getElementById('ar-ui').dataset.world==='true'")
        page.locator("#rescue-objective").wait_for()
        assert page.locator("#rescued-count").inner_text()=="0"
        capture("mapped-world")
        assert page.evaluate("mockRoom.opaque")==1, "Mapped world left translucent pixels in the XR framebuffer"
        page.get_by_role("button",name="Camera",exact=True).tap()
        page.wait_for_function("(mockRoom.snapshot(),mockRoom.opaque===0)")
        assert page.locator("#phaser").is_disabled()
        assert page.locator("#rescue-objective").is_hidden()
        page.get_by_role("button",name="Camera",exact=True).tap()
        page.wait_for_function("(mockRoom.snapshot(),mockRoom.opaque===1)")
        print("Opaque mapped world, automatic anchor and transparent camera toggle passed.",flush=True)
    # Keep the original crystal and wall controls covered in the same encounter.
    for i in range(144):
        if int(page.locator("#ammo-count").inner_text()): break
        page.evaluate("i=>mockRoom.aim(i*Math.PI/18,[-.46,-.65,-.29,-.83][Math.floor(i/36)])",i)
        page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        # This shared button changes to Blast wall after collection. A fast
        # second synthetic tap must not spend the charge we are testing.
        page.locator("#charge").evaluate("""e=>{
          if(!e.disabled && e.textContent==='Collect crystal') e.click()
        }""")
    assert int(page.locator("#ammo-count").inner_text())>0, "Could not collect a crystal"
    for yaw,pitch in [(yaw,pitch) for pitch in [-.06,-.20,.13]
                      for yaw in [.07,.18,-.22,.43,1.45,-1.18,2.9]]:
        page.evaluate("([yaw,pitch])=>mockRoom.aim(yaw,pitch,[.08,1.53,.05])",[yaw,pitch])
        # Let XR consume the new pose before testing its aimed-wall state.
        page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        try:
            page.wait_for_function("!document.querySelector('#exterior').disabled",timeout=900)
            break
        except PlaywrightTimeout:
            continue
    assert page.locator("#exterior").is_enabled(),page.locator("#ar-ui").inner_text()
    page.locator("#exterior").tap(timeout=6000)
    page.locator("#charge:enabled").tap()
    page.get_by_text("Meadow revealed",exact=True).wait_for(timeout=20000)
    capture("meadow-window")
    print("Crystal collection and meadow wall blast passed alongside encounters.",flush=True)
    page.evaluate("yaw=>{mockRoom.aim(yaw+Math.PI,0);mockRoom.pause(true)}",yaw)
    page.wait_for_function("document.getElementById('ar-ui').dataset.tracking==='false'")
    assert page.locator("#phaser").is_disabled()
    page.wait_for_function("Math.max(...mistLevels())<90")
    capture("orientation-forward")
    page.evaluate("mockRoom.wander(4)")
    page.wait_for_timeout(150)
    capture("orientation-drift")
    page.evaluate("yaw=>mockRoom.aim(yaw+Math.PI+.66,-.37)",yaw)
    page.wait_for_timeout(150)
    capture("orientation-turned")
    from PIL import Image, ImageChops
    def view_difference(first, second):
        a=Image.open(args.output/(first+".png")).convert("RGB").crop((50,150,340,620))
        b=Image.open(args.output/(second+".png")).convert("RGB").crop((50,150,340,620))
        return sum(count for i,count in enumerate(ImageChops.difference(a,b).histogram()) if i%256>24)
    assert view_difference("orientation-forward","orientation-drift") < 290*470*.22
    assert view_difference("orientation-drift","orientation-turned") > 290*470*.25
    page.evaluate("mockRoom.noPose(true)")
    page.wait_for_function("Math.min(...mistLevels())>150")
    page.evaluate("mockRoom.noPose(false);mockRoom.wander(0);mockRoom.pause(false)")
    page.locator("#phaser:enabled").wait_for()
    assert page.locator("#tag-count").inner_text()=="1"
    print("View rotated with an orientation-only pose while ignoring four meters of reported drift.",flush=True)
    page.evaluate("mockRoom.aim(0,0)")
    page.wait_for_timeout(250)
    page.evaluate("mockRoom.compensatedReset()")
    page.wait_for_timeout(350)
    assert page.locator("#ar-ui").get_attribute("data-charges")=="true"
    assert page.locator("#tag-count").inner_text()=="1"
    page.evaluate("mockRoom.pause(true)")
    page.wait_for_function("document.querySelector('#phaser').disabled")
    page.evaluate("mockRoom.anchorMode='one';mockRoom.jump();mockRoom.floorOnly(true);mockRoom.aim(0,-1.04);mockRoom.pause(false)")
    page.locator("#phaser:enabled").wait_for()
    page.wait_for_function("document.getElementById('ar-ui').dataset.charges==='false'")
    page.wait_for_function("mockRoom.snapshot()>3500")
    assert page.locator("#tag-count").inner_text()=="1","Tracker jump reset the score"
    capture("tracking-recovery")
    assert page.locator("#ar-ui").get_attribute("data-charges")=="false"
    page.evaluate("mockRoom.floorOnly(false);mockRoom.aim(0,-.48)")
    page.wait_for_function("mockRoom.snapshot()>10000")
    page.evaluate("mockRoom.aim(0,0)")
    page.wait_for_function("document.querySelector('#ar-ui').dataset.charges==='true'")
    capture("reconnected-room")
    print("Tracker jump resumed on a temporary map and reconnected after depth overlap.",flush=True)
    if "view=camera" not in args.url:
        page.wait_for_function("mockRoom.anchorCount>=2")
        page.evaluate("mockRoom.anchorMode='disagree';mockRoom.depth(false);mockRoom.jump()")
        page.wait_for_function("document.querySelector('#ar-ui').dataset.mapSource==='local'")
        page.wait_for_timeout(600)
        assert page.locator("#ar-ui").get_attribute("data-map-source")=="local"
        page.evaluate("mockRoom.anchorMode='normal'")
        page.wait_for_function("document.querySelector('#ar-ui').dataset.mapSource==='reconnected'")
        page.wait_for_function("document.querySelector('#ar-ui').dataset.world==='true'")
        assert page.locator("#tag-count").inner_text()=="1"
        page.evaluate("mockRoom.depth(true)")
        page.locator("#phaser:enabled").wait_for()
        print("Conflicting anchors held the temporary map. Agreement restored the jungle and score with depth off.",flush=True)
    page.get_by_role("button",name="Mute sounds",exact=True).tap()
    assert page.locator("#sound").get_attribute("aria-pressed")=="true"
    page.set_viewport_size({"width":320,"height":660})
    boxes=[page.locator("#"+k).bounding_box() for k in ["rescan","exterior","charge"]]
    assert max(b["y"] for b in boxes)-min(b["y"] for b in boxes)<2
    assert all(0<=b["x"] and b["x"]+b["width"]<=321 for b in boxes)
    capture("compact-hud")
    # Rescan can now commit a replacement map within two depth scans. Keep
    # the completed expedition for the independent saved-room restore test.
    completed_map = page.evaluate("localStorage.getItem('room-expedition-map-v1')")
    page.evaluate("mockRoom.depth(false)")
    page.get_by_role("button",name="Rescan",exact=True).tap()
    assert page.locator("#tag-count").inner_text()=="0" and page.locator("#phaser").is_disabled()
    assert min(page.evaluate("mistLevels()"))>150 and page.locator("#charge").is_hidden()
    page.evaluate("mockRoom.depth(true)")
    page.locator("#phaser:enabled").wait_for()
    page.get_by_role("button",name="Exit",exact=True).tap()
    page.locator("#begin:enabled").wait_for()
    assert not errors,errors
    print("Tracking interruption, stale depth, recovery, rescan and exit passed.",flush=True)
    page.evaluate("saved=>localStorage.setItem('room-expedition-map-v1',saved)", completed_map)
    page.reload()
    page.locator("#resume").wait_for()
    page.evaluate("mockRoom.origin();mockRoom.aim(0,-.48)")
    page.locator("#resume").tap()
    page.wait_for_function("document.querySelector('#ar-ui').dataset.mapSource==='saved'")
    page.locator("#phaser:enabled").wait_for()
    assert page.locator("#weapon").get_attribute("aria-pressed")=="true"
    capture("restored-room")
    if "view=camera" not in args.url:
        page.wait_for_function("document.getElementById('ar-ui').dataset.world==='true'")
        page.evaluate("mockRoom.depth(false)")
        page.wait_for_function("document.querySelector('#phaser').disabled")
        page.wait_for_timeout(300)
        assert page.locator("#ar-ui").get_attribute("data-world")=="true"
        page.evaluate("mockRoom.depth(true)")
        page.locator("#phaser:enabled").wait_for()
        page.evaluate("mockRoom.quiet(true)")
        page.wait_for_timeout(1150)
        before = page.evaluate("mockRoom.offsets")
        page.evaluate("mockRoom.wander(.75)")
        page.wait_for_function("before=>mockRoom.offsets>before",arg=before)
        page.locator("#phaser:enabled").wait_for()
        assert page.locator("#ar-ui").get_attribute("data-world")=="true"
        assert page.locator("#ar-ui").get_attribute("data-charges")=="true"
        page.evaluate("mockRoom.quiet(false)")
        print("A quiet accelerometer and saved surfaces corrected a 75 cm position slip without leaving the world.",flush=True)
    page.get_by_role("button",name="Exit",exact=True).tap()
    assert not errors,errors
    print("Saved geometry survived reload and passed live depth alignment.",flush=True)
    browser.close()
