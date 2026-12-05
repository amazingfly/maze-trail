const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const facing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z)
const followGap=1.45
export const queenDepartureDistance=.90

function clearPassage(book,a,b) {
  const steps=Math.max(1,Math.ceil(distance(a,b)/.04))
  for(let i=1;i<=steps;i++) {
    const t=i/steps
    if(book.swimmerContact(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)) return false
  }
  return true
}

export function queenEntrance(book) {
  const {x,z,yaw}=book.entry
  for(const ahead of [1.85,1.55,1.30,1.05,.8]) for(const side of [0,-.28,.28]) {
    const spot={x:x+Math.sin(yaw)*ahead+Math.cos(yaw)*side,
      z:z+Math.cos(yaw)*ahead-Math.sin(yaw)*side}
    if(book.layout.cellAt(spot.x,spot.z)!==undefined && book.visible(book.entry,spot)) return spot
  }
  return book.centers[book.start]
}

export function createQueenRoute(book) {
  const entrance=queenEntrance(book)
  const pose={...entrance,y:0,yaw:facing(entrance,book.entry),following:false}
  let route=[], target, nextPlan=0
  return (player,time,dt)=>{
    if(!pose.following && distance(book.entry,player)>queenDepartureDistance) pose.following=true
    if(!pose.following) return pose

    const water=book.nearestWater(player)
    const range=distance(pose,water)
    const visible=range<3.5 && clearPassage(book,pose,water)
    const resting=visible && range<=followGap
    let yaw=pose.yaw
    if(resting) {
      if(range>.18) yaw=facing(pose,water)
    } else {
      if(!target || time>=nextPlan && distance(water,target)>.32) {
        target={...water}
        route=book.path(pose,water,false)
        nextPlan=time+.26
      }
      while(route.length>1 && (distance(pose,route[0])<.015 ||
        distance(pose,route[1])<2.2 && clearPassage(book,pose,route[1]))) route.shift()
      const next=visible?water:route[0]
      if(next) {
        const length=distance(pose,next)
        const remaining=visible?length-followGap:length
        if(remaining>.001) {
          const speed=Math.min(3.9,1.15+range*.69)
          const fraction=Math.min(remaining,dt*speed)/length
          const x=pose.x+(next.x-pose.x)*fraction, z=pose.z+(next.z-pose.z)*fraction
          if(!book.swimmerContact(x,z)) {
            yaw=facing(pose,next)
            pose.x=x
            pose.z=z
          } else target=undefined
        }
      }
    }
    const turn=Math.atan2(Math.sin(yaw-pose.yaw),Math.cos(yaw-pose.yaw))
    pose.yaw+=turn*(1-Math.exp(-dt*6))
    const height=Math.max(.12,Math.min(1.36,player.y-1.14))
    pose.y+=(height-pose.y)*(1-Math.exp(-dt*2.6))
    return pose
  }
}
