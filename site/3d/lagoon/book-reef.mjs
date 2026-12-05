import { Layout } from '../layout.mjs'
import { passageGraph, solveMaze } from '../../solver.mjs'
import { wallTop } from './swim.mjs'

const point=([x,z],y=0)=>({x,y,z})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

function scaleMaze(record,factor) {
  const scale=pair=>pair.map(value=>value*factor)
  return {...record,
    centers:record.centers.map(scale),
    polygons:record.polygons.map(polygon=>polygon?.map(scale)),
    walls:record.walls.replace(/-?\d+(?:\.\d+)?/g,n=>String(Math.round(Number(n)*factor*100000)/100000)),
    openings:record.openings.map(([index,at,normal])=>[index,scale(at),normal]),
    passages:record.passages.map(([a,b,x,z])=>[a,b,x*factor,z*factor]),
    bounds:scale(record.bounds), corridor:record.corridor*factor, wallWidth:record.wallWidth*factor,
  }
}

export class BookReef {
  constructor(record) {
    this.id=record.id
    this.title=record.title.split(' · ')[0]
    const scaled=scaleMaze(record,1.82/record.corridor)
    this.layout=new Layout(scaled)
    this.bounds=scaled.bounds.map((coordinate,i)=>coordinate+(i<2?-2.1:2.1))
    this.layout.boundary=this.bounds
    this.segments=this.layout.originalSegments
    this.wallWidth=this.layout.wallWidth
    this.graph=passageGraph(scaled)
    this.centers=scaled.centers.map(pair=>point(pair))
    const [[start],[finish,exit,normal]]=scaled.openings
    this.start=start
    const entryArea=new Set([start,...this.graph[start].map(([index])=>index)])
    this.patrolStarts=this.centers.map((_,i)=>i).filter(i=>!entryArea.has(i))
    const passage=this.graph[start][0]?.[1]??scaled.centers[finish]
    const initial=scaled.centers[start]
    this.entry={...point(initial,1.52),yaw:Math.atan2(passage[0]-initial[0],passage[1]-initial[1])}
    this.portal=point([exit[0]-normal[0]*.28,exit[1]-normal[1]*.28],1.50)
    this.portalYaw=Math.atan2(normal[0],normal[1])
    const solution=solveMaze(scaled).cells
    const used=new Set([start,finish])
    const pick=fraction=>{
      const desired=solution[Math.max(1,Math.min(solution.length-2,Math.round((solution.length-1)*fraction)))]
      const nearby=[desired,...this.graph[desired].map(([i])=>i),...solution]
      const id=nearby.find(i=>!used.has(i))??desired
      used.add(id)
      return id
    }
    this.chests=[{...this.centers[pick(.31)],y:.56,kind:'trident'},
      {...this.centers[pick(.72)],y:.56,kind:'key'}]
    this.gems=[.15,.43,.59,.84,.93].map((fraction,i)=>({...this.centers[pick(fraction)],y:1.15+i%3*.16}))
    const firstStep=this.graph[start][0]?.[0]??start
    this.dolphin={...this.centers[firstStep],y:2.24}
  }

  contact(x,z,aboveWalls=false) { return this.layout.wallContact(x,z,0,aboveWalls) }

  swimmerContact(x,z,aboveWalls=false) {
    const wall=this.contact(x,z,aboveWalls)
    if(wall || aboveWalls || this.layout.cellAt(x,z)!==undefined) return wall
    // Keep baseline swimming inside the printed outline at its two openings.
    // A raised tide still allows travel over the reef.
    const inside=this.nearestWater({x,z})
    const dx=inside.x-x,dz=inside.z-z,length=Math.hypot(dx,dz)
    return length?[dx/length,dz/length]:[0,0]
  }

  nearestWater(position) {
    if(this.layout.cellAt(position.x,position.z)!==undefined && !this.contact(position.x,position.z)) return position
    let best, range=Infinity
    for(const center of this.centers) {
      const d=distance(position,center)
      if(d<range) {best=center;range=d}
    }
    return best
  }

  visible(a,b,aboveWalls=false) {
    const steps=Math.max(1,Math.ceil(distance(a,b)/.09))
    for(let i=0;i<=steps;i++) {
      const t=i/steps
      const high=aboveWalls && a.y+(b.y-a.y)*t>wallTop+.08
      if(this.contact(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,high)) return false
    }
    return true
  }

  path(from,to,direct=true) {
    const start=this.nearestWater(from), end=this.nearestWater(to)
    if(direct && this.visible(start,end)) return [end]
    const initial=this.layout.cellAt(start.x,start.z), finish=this.layout.cellAt(end.x,end.z)
    const parents=new Map([[initial,null]]), queue=[initial]
    for(let k=0;k<queue.length && !parents.has(finish);k++) {
      const prev=queue[k]
      for(const [next,crossing] of this.graph[prev]??[]) if(!parents.has(next)) {
        parents.set(next,[prev,crossing])
        queue.push(next)
      }
    }
    if(!parents.has(finish)) return []
    const path=[end,this.centers[finish]]
    for(let i=finish;parents.get(i);) {
      const [prev,crossing]=parents.get(i)
      path.push(point(crossing),this.centers[prev])
      i=prev
    }
    return path.reverse()
  }

  patrol(seed,steps=32,nearEntrance=false) {
    const candidates=this.patrolStarts
    let cell=nearEntrance||!candidates.length?this.start:candidates[Math.abs(seed*19)%candidates.length]
    let previous
    const route=[this.centers[cell]]
    for(let i=0;i<steps;i++) {
      const exits=this.graph[cell]
      const forward=exits.filter(([next])=>next!==previous)
      const choices=forward.length?forward:exits
      if(!choices.length) break
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const [next,crossing]=choices[seed%choices.length]
      route.push(point(crossing),this.centers[next])
      previous=cell
      cell=next
    }
    return makeTrack(route.concat(route.slice(1,-1).reverse()),this)
  }
}

function makeTrack(points,level) {
  const rounded=[]
  // Cut only corners whose short chord stays safely inside the passage.
  for(let i=0;i<points.length;i++) {
    const p=points[i], before=points[(i+points.length-1)%points.length], after=points[(i+1)%points.length]
    const side=q=>{
      const t=Math.min(.22,.24/Math.max(.001,distance(p,q)))
      return {x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t}
    }
    const a=side(before), b=side(after)
    if(level.visible(a,b)) rounded.push(a,b)
    else rounded.push(p)
  }
  let length=0
  const spans=rounded.map((p,i)=>{
    const next=rounded[(i+1)%rounded.length]
    const start=length
    length+=distance(p,next)
    return {p,next,start,end:length}
  })
  return d=>{
    if(!length) return points[0]
    const at=(d%length+length)%length
    let lo=0,hi=spans.length-1
    while(lo<hi) {
      const mid=(lo+hi)>>1
      if(spans[mid].end<=at) lo=mid+1
      else hi=mid
    }
    const {p,next,start,end}=spans[lo]
    const t=(at-start)/(end-start||1)
    return {x:p.x+(next.x-p.x)*t,z:p.z+(next.z-p.z)*t}
  }
}
