import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { visiblePath } from '../treasure.mjs'
import { approachTime, returnTime, chooseGreeting, greetingApproach, greetingBlend, greetingPosition, speechMouth, speechStart } from './greetings.mjs'
import { makeReefRoute, reefRoutePoint } from '../reef-roaming.mjs'
import { merfolk } from './cast.mjs'
import { createMerfolk } from './model.mjs'

const starts=[[2,1],[3,3],[4,7],[7,2],[7,5],[11,4],[7,9],[2,9],[9,7],[10,5]]
const seeds=[47,3,63,79,21,103,88,114,55,201]

export const swimmerScale=.48

export function makeMerfolkRoutes(book) {
  return merfolk.map((parts,i)=>({
    parts,
    route:book?.patrol(seeds[i],38+i%4*3,i===0)??makeReefRoute(starts[i],seeds[i],38+i%4*3),
    speed:.29+i%4*.045,
    lead:book && i===0?1.48:.58,
    height:1.39+i%4*.22,
    phase:i*2.37,
  }))
}

export function merfolkRoutePose(actor,time) {
  const {route,speed,height,phase,lead}=actor
  const distance=lead+time*speed+.21*Math.sin(time*.43+phase)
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

export function createMerfolkSwimmers(scene,announce,book) {
  const clear=(a,b,high=false)=>book?.visible(a,b,high)??visiblePath(a,b,high)
  const actors=makeMerfolkRoutes(book).map(actor=>({
    ...actor, anchor:new TransformNode(actor.parts.id+' swimmer',scene), model:null,
    heading:undefined, nextPose:0, delay:0, readyAt:0, latched:false,
  }))
  let previous, previousTime=0, active=null, nextGreeting=1, lastGreeting
  return (player,quest,performanceSpot)=>{
    const time=quest?.time??0
    const restart=quest!==previous
    const dt=restart?0:Math.min(.1,Math.max(0,time-previousTime))
    previous=quest
    previousTime=time
    if(restart) {
      active=null
      lastGreeting=null
      nextGreeting=time+1
    }
    let candidate=null, distanceToCandidate=Infinity
    for(const actor of actors) {
      if(restart) {
        actor.heading=undefined
        actor.nextPose=0
        actor.delay=0
        actor.readyAt=0
        actor.latched=false
      }
      if(active?.actor===actor && time>=active.start+active.duration) {
        actor.delay+=active.duration
        actor.readyAt=time+22
        active=null
        nextGreeting=time+3.5
      }
      const greeting=active?.actor===actor?active:null
      const totalAge=greeting?time-greeting.start:0
      const age=totalAge-approachTime
      const patrol=merfolkRoutePose(actor,(greeting?.start??time)-actor.delay)
      const pose=greeting?greetingPosition(patrol,greeting.target,totalAge,greeting.duration):patrol
      const dx=player?player.x-pose.x:0, dz=player?player.z-pose.z:0
      const range=player?Math.hypot(dx,player.y-pose.y,dz):Infinity
      const inPerformance=performanceSpot && Math.hypot(pose.x-performanceSpot.x,pose.z-performanceSpot.z)<1.55
      if(range>3.25) actor.latched=false
      if(announce && quest && !performanceSpot && dt>0 && !active && time>=nextGreeting && !actor.latched &&
        time>=actor.readyAt && range<Math.min(2.55,distanceToCandidate) &&
        range>=.65 && Math.abs(player.y-pose.y)<.86) {
        const along=-dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw)
        if(along>range*.34 && clear(player,pose,true)) {
          candidate=actor
          distanceToCandidate=range
        }
      }
      const visible=!inPerformance && range<5.8 && (!book || range>.65)
      actor.anchor.setEnabled(visible)
      const facing=greeting && range<3.6?Math.atan2(dx,dz):pose.heading
      if(facing!==undefined) {
        actor.heading??=facing
        const turn=facing-actor.heading
        actor.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*4))
      }
      if(greeting && !greeting.spoken && age>=speechStart) {
        greeting.spoken=true
        if(range<4.2 && clear(player,pose,true))
          announce({name:actor.parts.name,text:greeting.text,voice:greeting.voice,
            until:time+greeting.voice.duration+.38})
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
      const nearby=Math.hypot(dx,dz)<2.2
      const difference=Math.atan2(dx,dz)-actor.anchor.rotation.y
      const glance=nearby?Math.atan2(Math.sin(difference),Math.cos(difference)):0
      actor.model.pose(time*.79+actor.phase,{
        stroke:.38+.13*Math.sin(time*.7+actor.phase),
        glance:Math.max(-.48,Math.min(.48,glance))*.9,
        greeting:greeting?.gesture, greetingAge:age,
        greetingWeight:greeting?greetingBlend(age,greeting.lineDuration):0,
        speech:greeting?.spoken?speechMouth(greeting.voice,age-speechStart):0,
      })
      actor.nextPose=time+1/26
    }
    if(candidate && !active) {
      candidate.latched=true
      lastGreeting=chooseGreeting(candidate.parts.body,lastGreeting)
      const origin=merfolkRoutePose(candidate,time-candidate.delay)
      const target=greetingApproach(origin,player,clear)
      active={...lastGreeting,actor:candidate,start:time,spoken:false,target,
        lineDuration:lastGreeting.duration,duration:lastGreeting.duration+approachTime+returnTime}
    }
  }
}
