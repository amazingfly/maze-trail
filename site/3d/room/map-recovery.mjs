import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { tileCenter } from './room-map.mjs'

export function mergeRecoveredTiles(previous, current, currentToPrevious, eye) {
  previous.restoreTrail(current.trailSnapshot().map(p=>{
    const point=Vector3.TransformCoordinates(new Vector3(p.x,p.y,p.z),currentToPrevious)
    return {x:point.x,y:point.y,z:point.z,passes:p.passes}
  }))
  previous.breakTrail()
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

// Compare at a physical landmark, since a small turn around a distant
// reference-space origin can produce a large change in the raw translation.
export function agreesAt(candidate, observation) {
  const {pin,pose}=observation
  const yaw=candidate.pose.yaw-candidate.pin.yaw
  const otherYaw=pose.yaw-pin.yaw
  if(Math.cos(yaw-otherYaw)<Math.cos(5*Math.PI/180)) return false
  const dx=pin.x-candidate.pin.x, dz=pin.z-candidate.pin.z
  const x=candidate.pose.x+Math.cos(yaw)*dx+Math.sin(yaw)*dz
  const z=candidate.pose.z-Math.sin(yaw)*dx+Math.cos(yaw)*dz
  return Math.hypot(x-pose.x,candidate.pose.y+pin.y-candidate.pin.y-pose.y,z-pose.z)<.18
}

export function agreeingAnchor(readings) {
  const majority=Math.max(2,Math.floor(readings.length/2)+1)
  // Require a mutually consistent group. A middle estimate can agree with
  // two contradictory estimates independently.
  for(let mask=1;mask<1<<readings.length;mask++) {
    const group=readings.filter((_,index)=>mask&(1<<index))
    if(group.length<majority) continue
    const consistent=group.every((a,i)=>group.every((b,j)=>i===j ||
      (Math.hypot(a.pin.x-b.pin.x,a.pin.z-b.pin.z)>=1 && agreesAt(a,b))))
    if(consistent) return group[0]
  }
  return null
}
