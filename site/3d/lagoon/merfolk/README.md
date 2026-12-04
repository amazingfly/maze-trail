# Mermaid Lagoon merfolk

The seven cast presets combine original stylized heads, interchangeable silhouettes, and a shared Babylon.js animation rig. Each figure faces local +Z and the root pivot sits at the waist. Create the model once, place its root under a gameplay transform, and pass a continuous time in seconds to its pose method.

```js
import { merfolk } from './merfolk/cast.mjs'
import { createMerfolk } from './merfolk/model.mjs'

const character = createMerfolk(scene, {
  ...merfolk[0],
  id: 'reef-messenger',
  name: 'Reef Messenger',
  face: 'moon',
  hair: 'braids',
  fin: 'fork',
  top: 'harness',
  adornment: 'cuffs',
  tool: 'trident',
})
character.root.parent = swimmerTransform
character.pose(elapsedSeconds, { swimming: true, stroke: .7 })
```

| Part | Choices |
| --- | --- |
| Body | `mermaid`, `merman` |
| Face | `petal`, `moon`, `heart`, `oval`, `cove`, `kite`, `pebble` |
| Hair | `cascade`, `cloud`, `braids`, `sweep`, `waves`, `crest` |
| Fluke | `veil`, `fan`, `fork` |
| Top | `shells`, `scallop`, `harness`, `none` |
| Jewelry | `tiara`, `pearls`, `cuffs`, `none` |
| Tool | `scepter`, `trident`, `none` |

The presets also hold skin, hair, iris, metal, jewel, and three tail colors. The model generates the scale texture and mouth surface from the preset. Tune `stroke` between 0 and 1. The swim cycles combine articulated arms, independent blinking, drifting hair, a continuous tail with a traveling bend, and fluke flex. Pass `swimming: false` for an upright pose. Accessories attach to the head, torso, or wrist and follow the animation.

From the repository root, run the render script with Chrome, Python Playwright, and Pillow. It exports individual PNGs and a contact sheet for each shot type. Face shots hide hand-held props.

```sh
python scripts/merfolk-qa/render.py /path/to/merfolk-renders
```
