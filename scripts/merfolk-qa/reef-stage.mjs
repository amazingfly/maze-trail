import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js'
import { createReef } from '../../site/3d/lagoon/reef-view.mjs'
import { makeMerfolkRoutes, merfolkRoutePose } from '../../site/3d/lagoon/merfolk/swimmers.mjs'
import { cell, reef, spawn } from '../../site/3d/lagoon/swim.mjs'
import { LagoonTreasure, visiblePath } from '../../site/3d/lagoon/treasure.mjs'

const world=createReef(document.querySelector('canvas'))
const scene=world.engine.scenes[0]
const routes=makeMerfolkRoutes()
const worldPoint=Vector3.Zero()
const anchors=routes.map(({parts})=>scene.getTransformNodeByName(parts.id+' swimmer'))
let quest=new LagoonTreasure()

function swimmerCamera(actor,time,offset) {
  const subject=merfolkRoutePose(actor,time)
  const view=subject.heading??0
  const options=[offset,-offset,Math.PI+offset,Math.PI-offset,0,Math.PI]
  for(const r of [2.0,1.6,1.2]) for(const angle of options) {
    const yaw=view+angle
    const camera={x:subject.x+Math.sin(yaw)*r,y:subject.y+.22,z:subject.z+Math.cos(yaw)*r,
      yaw:yaw+Math.PI,pitch:-Math.atan2(.22,r)}
    if(visiblePath(camera,subject)) return camera
  }
  return null
}

window.reefMerfolk=routes.map(({parts})=>({id:parts.id,name:parts.name}))
window.renderReefSwimmer=async ({id,time,offset,isolate=false})=>{
  const player=swimmerCamera(routes[id],time,offset)
  if(!player) return false
  quest=new LagoonTreasure()
  quest.time=time
  if(isolate) for(let i=0;i<5;i++) quest.collected.add(i)
  world.draw(player,time,quest)
  await scene.whenReadyAsync()
  world.draw(player,time,quest)
  if(isolate) {
    // Hold the reef and the selected swimmer in view for the silhouette check.
    const wildlife=new Set(['reef fish','green sea turtle','moon jelly','reef octopus',
      'spotted ray','golden seahorse','shore crab','guide dolphin'])
    const hidden=scene.transformNodes.filter(node=>node.isEnabled() &&
      (wildlife.has(node.name) || (anchors.includes(node) && node!==anchors[id])))
    for(const node of hidden) node.setEnabled(false)
    scene.render()
    for(const node of hidden) node.setEnabled(true)
  }
  return anchors[id].isEnabled() && anchors[id].getChildMeshes().length>40
}

window.verifyMerfolkTravel=()=>{
  const issues=[]
  const seen=routes.map(()=>new Set())
  for(const [index,actor] of routes.entries()) {
    const anchor=anchors[index]
    const chase=new LagoonTreasure()
    for(let i=0;i<=720;i++) {
      const time=i*.32
      chase.time=time
      const target=merfolkRoutePose(actor,time)
      world.updateMerfolk(target,chase)
      seen[index].add(Math.floor(target.x/cell)+':'+Math.floor(target.z/cell))
      if(i%3) continue
      for(const mesh of anchor.getChildMeshes()) {
        const matrix=mesh.computeWorldMatrix(true)
        const points=mesh.getVerticesData(VertexBuffer.PositionKind)
        for(let p=0;p<points.length;p+=39) {
          Vector3.TransformCoordinatesFromFloatsToRef(points[p],points[p+1],points[p+2],matrix,worldPoint)
          const col=Math.floor(worldPoint.x/cell), row=Math.floor(worldPoint.z/cell)
          if(reef[row]?.[col]==='#' && issues.length<25)
            issues.push({id:actor.parts.id,time,part:mesh.name,x:worldPoint.x,z:worldPoint.z})
        }
      }
    }
  }
  return {issues,travel:seen.map((cells,i)=>({name:routes[i].parts.name,cells:cells.size}))}
}

window.merfolkStartup=async ()=>{
  const run=new LagoonTreasure()
  const player=spawn()
  world.draw(player,0,run)
  await scene.whenReadyAsync()
  return anchors.filter(node=>node.isEnabled() && node.getChildMeshes().length>40).map(node=>node.name)
}
