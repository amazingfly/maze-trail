# Little Queen game asset

`queen.glb` comes from `littlequeen/runs/encore/assembled/little-queen.glb` in the sibling Little Queen project. The game uses its ten-second `Scene` performance, including the facial morphs. The entrance plays the whole clip. The companion uses the gesture ranges in `../little-queen.mjs`.

To rebuild the web asset with glTF Transform CLI 4.5.1, run these commands in a temporary directory. Set `queen_source` to the source GLB and copy the final `queen.glb` into this directory.

```sh
gltf-transform simplify "$queen_source" simplified.glb --ratio .18 --error .008
gltf-transform resize simplified.glb resized.glb --width 1024 --height 1024
gltf-transform jpeg resized.glb color.glb --formats '*' --slots baseColorTexture --quality 88
gltf-transform jpeg color.glb textures.glb --formats png --quality 88
gltf-transform meshopt textures.glb queen.glb --level medium
```

`meshopt-decoder.js` is the unmodified `meshopt_decoder.cjs` browser-compatible distribution from `meshoptimizer` 1.2.0, with its license included here.
