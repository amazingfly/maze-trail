# Mermaid Lagoon merfolk

The ten cast presets combine original stylized heads, interchangeable silhouettes, and a shared Babylon.js animation rig. Each figure faces local +Z and the root pivot sits at the waist. Create the model once, place its root under a gameplay transform, and pass a continuous time in seconds to its pose method.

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
| Hair | `cascade`, `cloud`, `braids`, `sweep`, `waves`, `crest`, `knots`, `bob`, `ribbon` |
| Fluke | `veil`, `fan`, `fork` |
| Top | `shells`, `scallop`, `pearl-shell`, `kelp`, `harness`, `none` |
| Jewelry | `tiara`, `pearls`, `cuffs`, `none` |
| Tool | `scepter`, `trident`, `none` |

The presets also hold skin, hair, iris, metal, jewel, and three tail colors, and an optional two-color fluke palette. The model generates the scale texture and mouth surface from the preset. Tune `stroke` between 0 and 1. The swim cycles combine articulated arms, independent blinking, drifting hair, a continuous tail with a traveling bend, and fluke flex. Pass `swimming: false` for an upright pose. Accessories attach to the head, torso, or wrist and follow the animation.

From the repository root, run the render script with Chrome, Python Playwright, and Pillow. It exports individual PNGs and a contact sheet for each shot type. Face shots hide hand-held props.

```sh
python scripts/merfolk-qa/render.py /path/to/merfolk-renders
```

The lagoon uses `swimmers.mjs` to place every preset on a separate slow reef route. Routes round corners, and nearby merfolk can glance toward the player. The scene builds a character mesh when that character first comes into range.

Use `python scripts/merfolk-qa/reef.py /path/to/reef-renders` to check every swimmer’s animated geometry against the walls and capture it in the reef. The review shows an isolated silhouette next to the live scene with other wildlife.

## Greetings

Nearby swimmers with a clear view can pause their route, face the player, and pick a greeting line and gesture. Each visit plays at most one greeting at a time. The clip amplitudes in the manifest drive the mouth pose with the same clock as the subtitle. The game uses the free hand for gestures on characters carrying a trident or scepter.

The original lines were synthesized with Piper. Mermaid clips use the Cori model trained on public-domain LibriVox recordings. Merman clips use speaker p226 of the VCTK model trained with the [CSTR VCTK Corpus](https://datashare.ed.ac.uk/handle/10283/3443) by Junichi Yamagishi, Christophe Veaux, and Kirsten MacDonald under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The generated clips were trimmed and encoded as MP3.
