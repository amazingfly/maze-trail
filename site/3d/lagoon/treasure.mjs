import { cell, reef, marker, nearestWater, reefContact, waterline, wallTop } from './swim.mjs'

const spot=(col,row,y)=>({x:(col+.5)*cell,y,z:(row+.5)*cell})
export const chests=[
  {...spot(3,7,.56),kind:'trident'},
  {...spot(9,1,.56),kind:'key'},
]
export const gems=[spot(4,1,1.30),spot(2,9,1.15),spot(7,5,1.52),spot(7,8,1.54),spot(11,8,1.35)]
const [x,z]=marker('E')
export const portal={x,y:1.50,z}
export const tideDuration=60
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

export function tideLevel(left, start=waterline) {
  if(left<=0) return waterline
  const peak=wallTop*3
  if(left>58) return start+(peak-start)*(60-left)/2
  return waterline+(peak-waterline)*left/58
}

export function visiblePath(a,b,aboveWalls=false) {
  const steps=Math.max(1,Math.ceil(distance(a,b)/.09))
  for(let i=0;i<=steps;i++) {
    const t=i/steps
    const high=aboveWalls && a.y+(b.y-a.y)*t>wallTop+.08
    if(reefContact(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,high)) return false
  }
  return true
}

export function reefPath(from,to) {
  const start=nearestWater(from), goal=nearestWater(to)
  if(visiblePath(start,goal)) return [goal]
  const sx=Math.floor(start.x/cell), sz=Math.floor(start.z/cell)
  const gx=Math.floor(goal.x/cell), gz=Math.floor(goal.z/cell)
  const origin={col:sx,row:sz,parent:null}
  const queue=[origin], seen=new Set([sx+':'+sz])
  for(let i=0;i<queue.length;i++) {
    const node=queue[i]
    if(node.col===gx && node.row===gz) {
      const path=[goal]
      for(let current=node;current;current=current.parent) path.push(spot(current.col,current.row,0))
      return path.reverse()
    }
    for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const col=node.col+dc, row=node.row+dr, key=col+':'+row
      if(seen.has(key) || !reef[row]?.[col] || reef[row][col]==='#') continue
      seen.add(key)
      queue.push({col,row,parent:node})
    }
  }
  return []
}

function routeLength(from,route) {
  return route.reduce((total,point,i)=>total+distance(i?route[i-1]:from,point),0)
}

function guideTarget(from,opened,book) {
  let best=book?.portal??portal, shortest=Infinity
  const targets=book?.chests??chests
  targets.forEach((chest,index)=>{
    if(opened.has(index)) return
    const route=book?.path(from,chest)??reefPath(from,chest), length=routeLength(from,route)
    if(length<shortest) {best=chest;shortest=length}
  })
  return best
}

export class LagoonTreasure {
  constructor(emit=()=>{},book) {
    this.book=book
    this.gems=book?.gems??gems
    this.chests=book?.chests??chests
    this.portal=book?.portal??portal
    this.emit=emit
    this.opened=new Set()
    this.collected=new Set()
    this.tide=0
    this.tideStart=waterline
    this.time=0
    this.pulse=null
    this.lure=null
    this.dolphin={...(book?.dolphin??spot(2,1,1.24)),yaw:book?.entry.yaw??Math.PI/2,state:'return',wait:0,route:[],nextPlan:0}
  }

  contact(x,z,high) {return this.book ? this.book.contact(x,z,high) : reefContact(x,z,high)}
  nearest(position) {return this.book?.nearestWater(position)??nearestWater(position)}
  visible(a,b) {return this.book?.visible(a,b)??visiblePath(a,b)}
  path(a,b) {return this.book?.path(a,b)??reefPath(a,b)}

  get water() {return tideLevel(this.tide,this.tideStart)}
  get portalOpen() {return this.opened.has(1)}
  get trident() {return this.opened.has(0)}

  fire(player) {
    if(!this.trident || this.pulse?.age<.45) return
    const {x,y,z,yaw,pitch}=player
    this.pulse={x,y,z,age:0,dx:Math.sin(yaw)*Math.cos(pitch),dy:Math.sin(pitch),dz:Math.cos(yaw)*Math.cos(pitch),length:0}
    const p=this.pulse
    for(let d=.045;d<=7;d+=.045) {
      const height=y+p.dy*d
      if(height<.12 || height>Math.max(y,this.water) ||
        this.contact(x+p.dx*d,z+p.dz*d,height>wallTop+.08)) break
      p.length=d
    }
    const impact={x:x+p.dx*p.length,y:y+p.dy*p.length,z:z+p.dz*p.length}
    const safe=this.nearest(impact)
    this.lure={...safe,y:Math.max(.42,Math.min(this.water-.2,impact.y)),
      start:this.time+Math.min(.2,p.length/35), expiry:this.time+20+Math.min(.2,p.length/35)}
    this.emit('pulse')
  }

  update(player,dt) {
    this.time+=dt
    this.tide=Math.max(0,this.tide-dt)
    if(this.lure && this.time>=this.lure.expiry) this.lure=null
    if(this.pulse) {
      this.pulse.age+=dt
      if(this.pulse.age>=.65) this.pulse=null
    }
    this.gems.forEach((gem,i)=>{
      if(this.collected.has(i) || range(gem,player)>.55) return
      this.collected.add(i)
      this.tideStart=this.water
      this.tide=tideDuration
      this.emit('gem')
    })
    this.chests.forEach((chest,i)=>{
      if(this.opened.has(i) || distance(chest,player)>.68 || Math.abs(player.y-chest.y)>1.1) return
      this.opened.add(i)
      this.dolphin.state='return'
      this.dolphin.nextPlan=0
      this.emit(chest.kind)
    })
    this.updateDolphin(player,dt)
    return range(player,this.portal)<.65 && this.portalOpen
  }

  updateDolphin(player,dt) {
    const dolphin=this.dolphin
    const atEntrance=this.book && distance(player,this.book.entry)<1.1
    const targetHeight=atEntrance?2.24:Math.max(.8,Math.min(2.30,player.y-(this.book ? .38 : .12)))
    dolphin.y+=(targetHeight-dolphin.y)*Math.min(1,dt*2)
    const swimmer=this.nearest(player)
    const canSee=this.visible(dolphin,swimmer)
    const close=distance(dolphin,swimmer)<1.72
    if(dolphin.state==='wait') {
      dolphin.wait-=dt
      const facing=Math.atan2(swimmer.x-dolphin.x,swimmer.z-dolphin.z)
      this.turn(facing,dt)
      if(dolphin.wait>0) return
      this.emit('dolphin')
      const target=guideTarget(swimmer,this.opened,this.book)
      dolphin.state='lead'
      dolphin.route=this.path(dolphin,target)
      dolphin.goal=target
    }
    if(dolphin.state==='turn') {
      dolphin.wait-=dt
      this.turn(dolphin.turn,dt)
      if(dolphin.wait>0) return
      dolphin.state='return'
      dolphin.nextPlan=0
    }
    if(dolphin.state==='return') {
      if(close && canSee) {
        dolphin.state='wait'
        dolphin.wait=1
        return
      }
      if(this.time>=dolphin.nextPlan || !dolphin.route.length) {
        dolphin.route=this.path(dolphin,swimmer)
        dolphin.nextPlan=this.time+.27
      }
      this.moveDolphin(dt,1.55)
      return
    }
    if(!canSee || distance(dolphin,dolphin.goal)<.68) {
      dolphin.state='turn'
      dolphin.wait=1
      const next=this.path(dolphin,swimmer).find(p=>distance(dolphin,p)>.11)??swimmer
      dolphin.turn=Math.atan2(next.x-dolphin.x,next.z-dolphin.z)
      return
    }
    this.moveDolphin(dt,1.07)
  }

  moveDolphin(dt,speed) {
    const dolphin=this.dolphin
    while(dolphin.route.length && distance(dolphin,dolphin.route[0])<.035) dolphin.route.shift()
    const target=dolphin.route[0]
    if(!target) return
    const dx=target.x-dolphin.x, dz=target.z-dolphin.z, length=Math.hypot(dx,dz)
    const step=Math.min(length,dt*speed)
    dolphin.x+=dx*step/length
    dolphin.z+=dz*step/length
    this.turn(Math.atan2(dx,dz),dt)
  }

  turn(yaw,dt) {
    const d=this.dolphin
    const difference=yaw-d.yaw
    d.yaw+=Math.atan2(Math.sin(difference),Math.cos(difference))*(1-Math.exp(-dt*5))
  }
}
