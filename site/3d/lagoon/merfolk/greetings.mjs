import { greetingLines } from './greeting-lines.mjs'

export const gestures=['wave','bow','hand-to-heart','flourish']
export const speechStart=.62

export function chooseGreeting(body,previous,random=Math.random) {
  const picks=gestures.filter(gesture=>gesture!==previous?.gesture)
  const lines=greetingLines.filter(line=>line.text!==previous?.text)
  const gesture=picks[Math.floor(random()*picks.length)]
  const {text,[body]:voice}=lines[Math.floor(random()*lines.length)]
  return {gesture,text,voice,duration:Math.max(3.1,speechStart+voice.duration+.68)}
}

export function greetingBlend(age,duration) {
  const t=Math.max(0,Math.min(1,age/.53,(duration-age)/.61))
  return t*t*(3-2*t)
}

export function speechMouth(voice,seconds) {
  const position=seconds*25
  if(position<0 || seconds>=voice.duration) return 0
  const i=Math.floor(position)
  const a=Number(voice.mouth[i]??0), b=Number(voice.mouth[i+1]??0)
  return (a+(b-a)*(position-i))/9
}

export const approachTime=.86
export const returnTime=.70

export function greetingApproach(from,viewer,clear) {
  const {x,y,z,yaw,pitch}=viewer
  const headingX=Math.sin(yaw), headingZ=Math.cos(yaw)
  const horizontal=Math.cos(pitch)
  const forward={x:headingX*horizontal,y:Math.sin(pitch),z:headingZ*horizontal}
  function score(p) {
    const dx=p.x-x, dy=p.y+.34-y, dz=p.z-z
    return (dx*forward.x+dy*forward.y+dz*forward.z)/Math.max(.05,Math.hypot(dx,dy,dz))
  }
  let best=from, alignment=score(from)
  for(const reach of [1.5,1.85,2.14]) for(const side of [0,.22,-.22,.40,-.40]) {
    const target={
      x:x+headingX*reach+headingZ*side,
      y:Math.max(.98,Math.min(2.12,y+forward.y*reach-.31)),
      z:z+headingZ*reach-headingX*side,
    }
    const alignmentHere=score(target)
    if(alignmentHere<=alignment+.025 || Math.hypot(target.x-from.x,target.y-from.y,target.z-from.z)>1.18 ||
      !clear(from,target) || !clear(viewer,target)) continue
    best=target
    alignment=alignmentHere
  }
  return best
}

export function greetingPosition(from,to,age,duration) {
  const amount=Math.max(0,Math.min(1,age/approachTime,(duration-age)/returnTime))
  const t=amount*amount*(3-2*amount)
  return {...from,x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t}
}
