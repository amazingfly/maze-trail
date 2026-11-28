import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { tileCenter } from './room-map.mjs'

export function mergeRecoveredTiles(previous, current, currentToPrevious, eye) {
  for(const tile of current.confirmed()) {
    const center=tileCenter(tile)
    const point=Vector3.TransformCoordinates(new Vector3(center.x,center.y,center.z),currentToPrevious)
    const normal=Vector3.TransformNormal(tile.kind==='wall' ?
      new Vector3(tile.nx,0,tile.nz) : Vector3.Up(),currentToPrevious)
    previous.adoptSurface({point,normal},eye)
  }
}

export function recoveryTransform(currentView, previousView) {
  return Matrix.FromArray(currentView.transform.inverse.matrix)
    .multiply(Matrix.FromArray(previousView.transform.matrix))
}
