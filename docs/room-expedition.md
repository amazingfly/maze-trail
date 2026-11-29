# Room Expedition

Room Expedition uses an Android browser's WebXR immersive AR session. On supported Android devices, Chrome gets six-degree-of-freedom tracking and camera passthrough from ARCore. The session requires CPU depth and a DOM overlay. A phone that reports immersive AR opens Mapped World from the main 3D link. Camera Expedition is available from the Room Expedition landing page. The room page has a maze fallback, and printed page links open their original maze.

Tap **Start exploring** in a lit room. You enter the mist immediately. As you look around, grass, stone and sky appear wherever the phone recognizes floor, walls and ceiling. You start with the flamethrower equipped. Hold the screen to spray once tracking and depth are available. Tap the weapon button to switch to the phaser. In Mapped World, black crystals appear when the game finds a patch of connected floor and a wall. Camera Expedition unlocks them after enclosure. Look at a black crystal and press **Collect crystal**, or approach it on a clear floor. Aim at a scanned wall and tap **Blast wall**. If the far side has been surveyed, the window shows its reconstructed surfaces from the current viewing position. An unscanned far side stays misty until it is scanned via a real doorway. Select **Meadow view** before blasting an exterior wall to reveal the outdoor herd. The browser cannot identify the far side of a previously unseen wall from its depth image. The blast, opening and rubble are game graphics over the actual wall.

## Mapped World

The camera shows uncharted space through the mist. Confirmed surfaces become opaque meshes with the 3D maze’s rock, hedge, trail and sky assets. Once the mapper validates a local enclosure and finds floor near the player, the whole view switches to the 3D scene and an open sky. The verified footprint is saved and reused on revisits, including during temporary depth gaps. Turning in a mapped room reuses the built scene while depth checks continue in the background. Losing local enclosure evidence or walking into uncharted space brings the discovery view back. Tap **Camera** at any time for a clear view of the physical room.

On browsers that grant optional WebXR anchors, the game keeps up to four nearby anchors on mapped floor. As you enter another room it can replace a distant anchor. After a tracking jump, two separated anchors that agree on the correction over two checks can restore the map during a depth outage. With conflicting readings, the temporary map keeps growing while visual matching continues. You can also open **Landmarks** beside a familiar object, name the spot and tap **Save landmark**. The starting spot and up to eight named spots are available on this browser. To realign, return to the same spot, hold the phone at the same height facing the same direction, select its name and tap **I’m here · realign**. This directly corrects position and heading while the phone has positional tracking, including when depth is unavailable. A speaker works as a physical landmark with its radio turned off.

## Clutter and walked paths

The mapper looks for a continuous vertical surface supported by neighboring columns before treating it as a wall. Tabletops, counter faces, shelf edges and other supported clusters become grounded rocks or shrubs sized from their footprint and height. Isolated floating measurements are dropped from the scene. This uses shape and support, so the game can style unfamiliar objects without recognizing specific furniture.

The phone's reliable tracked motion records local free space. A second traversal of the same cell, separated by at least 1.15 m of tracked movement, takes priority over contradictory depth evidence near that floor. Pose jumps and tracking gaps break the recorded segment. First observations and verified free-space cells are saved with the room and transformed into the previous map when tracking recovery successfully merges two regions.

## Hatchling rescues

A hatchling, a large turquoise key, a gold rescue gate and berry patches appear on confirmed, connected floor in Mapped World. Approach the hatchling or tap it to have it follow you. Collect the turquoise key to wake the guardian. Defeat the guardian to open the gate, then guide the hatchling through. It can sidetrack for berries, chew and then catch up. Rescue items pause when you switch to Camera or temporarily lose the verified area.

Completing a rescue clears the previous round’s creatures, crystal charges and virtual wall blasts. The mapped room and walked routes remain available, and the next rescue uses a different species and item placement. The rescue count is for the current session. The first rescue doubles the spawn probability for ordinary dinosaurs whenever there is a free slot. Aim and hold to spray fire, or switch back to the tap-to-fire phaser. Ordinary enemies fall after half a second of direct heat or two seconds of burning. The larger guardian has six health segments and can take repeated phaser hits or bursts of flame.

## Pocket dinosaurs

Look near a newly revealed patch of floor to find the first dinosaur. Feathered teal raptors burrow up through the floor, call, crouch and spring toward the shield. Gold-domed pachycephalosaurs break through a scanned wall or burrow up through the floor, then charge head-first. A contracting amber ring gives time to shoot. Only one dinosaur winds up at a time. A hit flares red with fading claw marks from a raptor or a cracked-shield pattern from a dome-headed dinosaur. Reduced motion softens the flare. Exploration continues after a hit.

Tap anywhere near a visible dinosaur to fire the phaser. Aim assist accepts about 33 degrees of error, favors the dinosaur closest to the tap direction and ignores targets hidden by scanned obstacles. A successful shot collapses the silhouette into crystal sparks and increments the star counter. The speaker button remembers the sound setting on this browser. All fifteen encounter cues are synthesized locally, with separate voices for each species and camera-relative stereo placement.

The animals follow the connected, observed floor. A broken wall window remains a physical barrier. Animals can roam any sufficiently large connected patch of confirmed floor near you, even with an open doorway or an unseen ceiling. Their movement pauses when positional tracking is lost, or when both local floor support and recent depth are unavailable. At most three indoor dinosaurs are active. The first burrow starts about a second after a suitable spot is found. For later spawns, the cumulative chance rises while there is room for another dinosaur. It reaches 99% by one minute of eligible play.

## How mapping works

- Every 130 ms, sample a 38×32 grid of CPU depth, unproject camera-plane distances with the view projection, and transform them into the tracked local reference space. Use neighboring rays to estimate surface normals and discard unreliable samples at depth discontinuities.
- In a familiar view, check geometry less often. Keep confirmed surfaces fixed through ordinary depth jitter. Process unmapped areas at the original rate.
- Quantize measurements to 5 cm and store their accumulated support in sparse 26 cm surface tiles. Each candidate takes repeated samples to become visible. Depth behind an old tile votes to remove it, after four clear observations. Foreground obstacles and invalid depth supply no removal evidence. Measurements are bounded to 12 m from the current viewer. Established areas use a slower repair pass and require more contradictory frames to remove an existing tile. At the tile limit the mapper can evict distant tiles to make room for new ones.
- Thicken or clear the fog independently across the camera view using the accumulated evidence for the physical tile under each depth sample. A newly seen surface gradually clears. Turning back to a known surface reuses its evidence. Missing observations, changed surfaces and tracking loss can restore mist.
- Validate the nearby floor and ceiling, then flood the horizontal grid from the tracked position and look for gaps in its wall boundary. Three consecutive enclosed evaluations qualify a footprint for the fully virtual view. The rescue can begin sooner if a connected floor patch contains three suitable item locations. An opened door can break the enclosure until the neighboring area is mapped. If WebXR supplies a reset transform, the game compensates for the origin shift. Otherwise a tracking jump starts a temporary local map and keeps the previous map for background matching. Several matching depth frames across differently oriented surfaces are required before combining the maps. The score and collected charges carry across the transition. If WebXR still provides orientation during position loss, the view follows the phone’s rotation from the last reliable location. Mapping needs reliable position and fresh depth. With positional tracking, dinosaurs on a known floor patch can keep moving through short depth gaps. When the browser supplies fresh linear-acceleration readings, quiet motion after a previously steady pose can hold the position through a sudden XR jump. The game checks the proposed correction against known geometry while continuing to render phone rotation. Bluetooth and Wi-Fi device discovery are outside this map and no device names or signal readings are collected. The saved map remains on disk until the areas are aligned or the player explicitly starts a new map.
- Keep the map updating after the first enclosure. Rebuild shared surface geometry as evidence changes, and keep virtual blast openings in their tracked planes. View windows use off-axis projection through the physical location of the opening. Rendering concentrates on nearby openings and caps active windows and dinosaur counts for phone GPUs.

The game saves confirmed geometry for the most recent room in this browser. Tap **Resume saved room** from the same spot and face the same direction as when you first started that map. The new tracking session checks the saved geometry against live depth before showing it. While automatic alignment runs, new surfaces can still appear. If the visual match fails, use a saved landmark to reconnect during the same expedition. **Start a new map** or **Rescan** replaces the saved room once enough new geometry is confirmed. Camera images, raw depth and game progress stay out of the save.

## Verification

Run `node scripts/test_room_map.mjs` from the repository root. The test derives synthetic perspective depth for a closed room, a misregistered wall, a door that opens and an adjoining room. It uses the same unprojection, surface fusion and enclosure validation as the game.

On a physical compatible phone, test camera permission, a complete sweep and the difference between a closed and newly opened door. Check that the reticle and crystals stay attached to the scene while walking and that opening an exterior view shows parallax on a sideways step. Chrome's support for the chosen depth features can only be confirmed when an immersive session is requested.

## Encounter review and repeatable tests

| Pass | What the test or render exposed | Change |
| --- | --- | --- |
| 1 | The original session test ended at enclosure, and a page screenshot captured only the controls. | Add a framebuffer capture and exercise indoor spawning, warnings, hits and touch shooting after the scan. |
| 2 | Front and side renders showed a segmented tail, a cap-like skull and a cropped leap. | Taper the tail continuously, blend the dome into the skull and frame the warning separately from the leap. |
| 3 | A head-on image hid the burrow behind the animal. A single-room simulation missed disconnected floor. | Render the breach from the side, animate the emerging body and debris, and route over connected floor with a single attacker winding up at a time. |
| 4 | The phaser tail was brief and the stereo direction was reversed for a right-handed XR camera. | Extend the descending phaser and species-specific calls. Render isolated stereo cues and test panning after a half-turn. |
| 5 | The phone-height capture hid the raptor’s eyes. The charge counter wrapped to its own row. | Raise its gaze, slim the brow, move inventory into the scanner and check action placement at 320 CSS pixels. |
| 6 | A room without a usable low wall could stall future spawns. Both species shared an attack arc, and the laser obscured its core. | Add floor-spawn fallback, a low dome-first ram, a translucent beam halo and a brief shrinking afterimage. Retest the original crystal and meadow controls during an encounter. |

From the repository root, run the following. The render and session scripts use Python Playwright and Pillow. They use installed Google Chrome, a Playwright Chromium installation, or the executable given by `CHROME_BIN`.

```sh
node scripts/test_room_map.mjs
node scripts/test_room_encounters.mjs
python scripts/room-qa/render.py ./renders/encounters roam side warning leap breach ram vapor
```

To exercise the built site, pass its room URL and a capture directory. The test enters in dense fog with a synthetic camera and depth feed. It withholds depth from half the view, checks the fog on both halves, taps a dinosaur before enclosure, then completes the room, collects a crystal, opens a meadow window, interrupts and restores tracking and depth, mutes audio, rescans and exits. Add `--shield` to capture the impact reaction as well.

```sh
python scripts/room-qa/session.py http://localhost:8000/3d/room/ ./renders/session
python scripts/room-qa/landmarks.py http://localhost:8000/3d/room/
```

The pose renderer exports a contact sheet, individual PNGs, a stereo WAV and per-cue peak, RMS, balance and audible duration. The WAV plays the phaser, raptor warning, raptor cry, wall cracks, breach, dome warning, dome cry, raptor strike, dome impact, flame jet, ignition, burning cry, burnout, guardian roar and vaporization in that order. On a phone, check the cues over its speakers, try standing and seated eye heights, and walk past actual furniture to evaluate occlusion and tracking.
