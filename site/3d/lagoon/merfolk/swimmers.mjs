import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { makeReefRoute, reefRoutePoint } from '../reef-roaming.mjs'
import { merfolk } from './cast.mjs'
import { createMerfolk } from './model.mjs'

const starts=[[2,1],[3,3],[4,7],[7,2],[7,5],[11,4],[7,9],[2,9],[9,7],[10,5]]
const seeds=[47,3,63,79,21,103,88,114,55,201]

export const swimmerScale=.48

export function makeMerfolkRoutes() {
  return merfolk.map((parts,i)=>({
    parts,
    route:makeReefRoute(starts[i],seeds[i],38+i%4*3),
    speed:.29+i%4*.045,
    height:1.39+i%4*.22,
    phase:i*2.37,
  }))
}

export function merfolkRoutePose(actor,time) {
  const {route,speed,height,phase}=actor
  const distance=.58+time*speed+.21*Math.sin(time*.43+phase)
  const point=reefRoutePoint(route,distance)
  const ahead=reefRoutePoint(route,distance+.29)
  const behind=reefRoutePoint(route,distance-.22)
  const dx=ahead.x-behind.x, dz=ahead.z-behind.z
  return {
    ...point,
    y:height+.145*Math.sin(time*.61+phase)+.073*Math.sin(time*1.31+phase*.8),
    heading:Math.hypot(dx,dz)>.007?Math.atan2(dx,dz):undefined,
  }
}

export function createMerfolkSwimmers(scene) {
  const actors=makeMerfolkRoutes().map(actor=>({
    ...actor, anchor:new TransformNode(actor.parts.id+' swimmer',scene), model:null,
    heading:undefined, nextPose:0,
  }))
  let previous, previousTime=0
  return (player,quest)=>{
    const time=quest?.time??0
    const restart=quest!==previous
    const dt=restart?0:Math.min(.1,Math.max(0,time-previousTime))
    previous=quest
    previousTime=time
    for(const actor of actors) {
      if(restart) {actor.heading=undefined;actor.nextPose=0}
      const pose=merfolkRoutePose(actor,time)
      const visible=!!player && Math.hypot(pose.x-player.x,pose.y-player.y,pose.z-player.z)<5.8
      actor.anchor.setEnabled(visible)
      if(pose.heading!==undefined) {
        actor.heading??=pose.heading
        const turn=pose.heading-actor.heading
        actor.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*4))
      }
      if(!visible) continue
      actor.anchor.position.set(pose.x,pose.y,pose.z)
      actor.anchor.rotation.y=actor.heading??0
      if(!actor.model) {
        actor.model=createMerfolk(scene,actor.parts)
        actor.model.root.parent=actor.anchor
        actor.model.root.scaling.setAll(swimmerScale)
      }
      if(time<actor.nextPose) continue
      const dx=player.x-pose.x, dz=player.z-pose.z
      const nearby=Math.hypot(dx,dz)<2.2
      const difference=Math.atan2(dx,dz)-actor.anchor.rotation.y
      const glance=nearby?Math.atan2(Math.sin(difference),Math.cos(difference)):0
      actor.model.pose(time*.79+actor.phase,{
        stroke:.38+.13*Math.sin(time*.7+actor.phase),
        glance:Math.max(-.48,Math.min(.48,glance))*.9,
      })
      actor.nextPose=time+1/26
    }
  }
}
