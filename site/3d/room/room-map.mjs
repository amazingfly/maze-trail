import { classifyRoom } from './room-structure.mjs'

// Distances are in meters in the XR reference space.
export const TILE = .26
const VOXEL = .05
const PLANE_STEP = .19
const RADIUS = 12
const MAX_TILES = 12500
const WALL_ANGLES = 8
const cell = (value, size = TILE) => Math.floor(value / size)
const key2 = (x, z) => x + ':' + z
const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z)
const copy = ({x,y,z}) => ({x,y,z})
const quantize = value => Math.round(value / VOXEL) * VOXEL

export function surfaceSample(point, normal, eye) {
  const x = quantize(point.x), y = quantize(point.y), z = quantize(point.z)
  if (Math.abs(normal.y) >= .84 && Math.abs(y-eye.y) > .32) {
    const kind = y < eye.y ? 'floor' : 'ceiling'
    const u = cell(x), v = cell(z)
    return { kind, key: [kind,u,v,Math.round(y/PLANE_STEP)].join(':'), u, v, plane:y }
  }
  if (Math.abs(normal.y) > .30) return null
  const angle = Math.round(Math.atan2(normal.x, normal.z) * WALL_ANGLES / Math.PI)
  const axis = (angle % WALL_ANGLES + WALL_ANGLES) % WALL_ANGLES
  const yaw = axis * Math.PI / WALL_ANGLES
  const nx = Math.sin(yaw), nz = Math.cos(yaw)
  const u = cell(x*nz-z*nx), v = cell(y), plane = x*nx+z*nz
  return { kind:'wall', key: ['wall',axis,u,v,Math.round(plane/PLANE_STEP)].join(':'), u, v, nx, nz, plane }
}

export function tileCenter(tile) {
  const u = (tile.u+.5)*TILE, v = (tile.v+.5)*TILE
  if (tile.kind !== 'wall') return {x:u,y:tile.plane,z:v}
  return {x:u*tile.nz+tile.plane*tile.nx,y:v,z:-u*tile.nx+tile.plane*tile.nz}
}

export class RoomMap {
  tiles = new Map()
  changed = 0
  scan = 0
  room = null
  enclosedScans = 0
  walked = new Map()
  walkDistance = 0
  lastWalk = null
  trailVersion = 0
  areas = []
  areaVersion = 0
  landmarks = []

  breakTrail() { this.lastWalk=null }

  recordWalk(eye) {
    const floor=this.room?.floor
    if(!floor?.count || eye.y-floor.y<.85 || eye.y-floor.y>2.15) {this.breakTrail();return}
    const from=this.lastWalk??eye
    const stride=Math.hypot(eye.x-from.x,eye.z-from.z)
    if(this.lastWalk && stride<.16) return
    this.lastWalk=copy(eye)
    if(stride>1.3) return
    this.walkDistance+=stride
    const steps=Math.max(1,Math.ceil(stride/.11))
    for(let i=0;i<=steps;i++) {
      const t=i/steps,x=from.x+(eye.x-from.x)*t,z=from.z+(eye.z-from.z)*t
      const u=cell(x),v=cell(z),key=key2(u,v)+':'+Math.round(floor.y/.55)
      const seen=this.walked.get(key)
      if(seen && this.walkDistance-seen.last<1.15) continue
      if(!seen && this.walked.size>=6000) continue
      const passes=Math.min(3,(seen?.passes??0)+1)
      this.walked.set(key,{x:(u+.5)*TILE,z:(v+.5)*TILE,y:floor.y,passes,last:this.walkDistance})
      if(passes!==(seen?.passes??0)) this.trailVersion++
      if(passes===2) this.changed++
    }
  }

  walkedThrough(point,baseY) {
    const u=cell(point.x),v=cell(point.z)
    for(let band=Math.round(baseY/.55)-1;band<=Math.round(baseY/.55)+1;band++) {
      const p=this.walked.get(key2(u,v)+':'+band)
      if(p?.passes>=2 && Math.abs(baseY-p.y)<.37 && point.y>p.y+.22 && point.y<p.y+1.97) return true
    }
    return false
  }

  trailSnapshot(confirmedOnly=false) {
    return [...this.walked.values()].filter(p=>!confirmedOnly || p.passes>=2).map(({x,y,z,passes})=>({x,y,z,passes}))
  }

  restoreTrail(path=[]) {
    if(!Array.isArray(path)) return
    for(const p of path.slice(0,6000)) {
      if(![p?.x,p?.y,p?.z].every(Number.isFinite) || !Number.isInteger(p.passes) || p.passes<1 || p.passes>3) continue
      const key=key2(cell(p.x),cell(p.z))+':'+Math.round(p.y/.55)
      const old=this.walked.get(key)
      if((old?.passes??0)>=p.passes || this.walked.size>=6000) continue
      this.walked.set(key,{...p,last:this.walkDistance})
      this.trailVersion++
      if(p.passes>=2 && (old?.passes??0)<2) this.changed++
    }
  }

  knownArea(eye) {
    const key=key2(cell(eye.x),cell(eye.z))
    return this.areas.find(area=>area.cells.has(key) && eye.y-area.floorY>.65 && eye.y-area.floorY<2.3)
  }

  rememberArea(room,eye) {
    const current=this.knownArea(eye)
    if(!room.durable || !room.cells.size || (current && room.cells.size<=current.cells.size+8)) return
    if(current) this.areas=this.areas.filter(area=>area!==current)
    this.areas.unshift({floorY:room.floor.y,roofY:room.roof.y,cells:new Set(room.cells)})
    this.areas.length=Math.min(this.areas.length,12)
    this.areaVersion++
  }

  reuseArea(room,eye,tiles) {
    if(room.durable) return room
    const area=this.knownArea(eye)
    if(!area) return room
    const floorTiles=tiles.filter(t=>t.kind==='floor' && Math.abs(t.plane-area.floorY)<.20 &&
      area.cells.has(key2(t.u,t.v)))
    const existing=new Set(floorTiles.map(t=>key2(t.u,t.v)))
    for(const mark of this.walked.values()) {
      if(mark.passes<2 || Math.abs(mark.y-area.floorY)>.3) continue
      const u=cell(mark.x),v=cell(mark.z),key=key2(u,v)
      if(area.cells.has(key) && !existing.has(key))
        floorTiles.push({kind:'floor',u,v,plane:area.floorY})
    }
    if(!floorTiles.length) return room
    return {...room,cells:area.cells,sealed:true,durable:true,
      floor:{y:area.floorY,count:floorTiles.length,tiles:floorTiles},
      roof:{...room.roof,count:Math.max(1,room.roof.count),y:area.roofY}}
  }

  areaSnapshot() {
    return this.areas.map(a=>({...a,cells:[...a.cells]}))
  }

  restoreAreas(areas=[]) {
    if(!Array.isArray(areas)) return
    this.areas=areas.slice(0,12).filter(a=>Number.isFinite(a?.floorY) && Number.isFinite(a.roofY) &&
      Array.isArray(a.cells) && a.cells.length<=3600).map(a=>({...a,cells:new Set(a.cells)}))
  }

  snapshot() {
    return this.confirmed().map(({kind,key,u,v,nx,nz,plane})=>({kind,key,u,v,nx,nz,plane}))
  }

  restore(tiles) {
    for(const tile of tiles) this.tiles.set(tile.key,{...tile,confirmed:true,seen:9,misses:0,last:0})
    this.changed++
  }

  sampleTile(sample,eye,surface=surfaceSample(sample.point,sample.normal,eye)) {
    if(!surface) return null
    sample.key=surface.key
    const exact=this.tiles.get(surface.key)
    if(exact?.confirmed || Math.abs(surface.plane-(exact?.plane??Infinity))<.08) return exact
    // Uncertainty around a quantization boundary is ordinary depth jitter.
    const prefix=surface.key.slice(0,surface.key.lastIndexOf(':')+1)
    const bin=Math.round(surface.plane/PLANE_STEP)
    for(const adjacent of [bin-1,bin+1]) {
      const tile=this.tiles.get(prefix+adjacent)
      if(tile?.confirmed && Math.abs(tile.plane-surface.plane)<.115) {
        sample.key=tile.key
        return tile
      }
    }
    return exact
  }

  adoptSurface(sample,eye) {
    if(this.tiles.size>=MAX_TILES || this.sampleTile(sample,eye)?.confirmed) return
    const surface=surfaceSample(sample.point,sample.normal,eye)
    if(!surface) return
    this.tiles.set(surface.key,{...surface,confirmed:true,seen:9,misses:0,last:this.scan})
    this.changed++
  }

  integrate(eye, samples, measure,repair=false) {
    this.scan++
    const hits = new Map()
    for (const sample of samples) {
      const {point,normal}=sample
      if (distance(point,eye)>RADIUS) continue
      const surface = surfaceSample(point,normal,eye)
      if (!surface) continue
      const known=this.sampleTile(sample,eye,surface)
      const key=known?.confirmed?known.key:surface.key
      const hit = hits.get(key)
      if (hit) {
        hit.sum += surface.plane
        hit.count++
      } else hits.set(key,{surface,sum:surface.plane,count:1})
    }
    if(this.tiles.size+hits.size>MAX_TILES) {
      let newTiles=0
      for(const key of hits.keys()) if(!this.tiles.has(key)) newTiles++
      const overflow=this.tiles.size+newTiles-MAX_TILES
      const distant=[]
      for(const [key,tile] of this.tiles) {
        const range=distance(eye,tileCenter(tile))
        if(overflow>0 && !hits.has(key) && range>8) distant.push({key,tile,range})
      }
      distant.sort((a,b)=>b.range-a.range)
      for(const {key,tile} of distant.slice(0,Math.min(512,Math.max(0,overflow)))) {
        this.tiles.delete(key)
        if(tile.confirmed) this.changed++
      }
    }
    for (const [key,{surface,sum,count}] of hits) {
      let tile = this.tiles.get(key)
      if (!tile) {
        if (this.tiles.size >= MAX_TILES) continue
        tile = {...surface,seen:0,misses:0,confirmed:false,from:copy(eye),last:this.scan}
        this.tiles.set(key,tile)
      }
      tile.misses=0
      if(tile.confirmed) continue
      tile.plane += (sum/count-tile.plane) * (tile.seen ? .26 : 1)
      tile.seen++
      tile.last=this.scan
      // Two dense observations can place scenery even if the player only turns.
      // Sparse depth and repairs inside an established room need more evidence.
      const minimum=repair?5:count>=3?2:4
      const verified=tile.seen>=minimum && (count>=3 || distance(tile.from,eye)>.075 || tile.seen>=minimum+2)
      if (verified) {
        tile.confirmed=true
        this.changed++
      }
    }
    for (const [key,tile] of this.tiles) {
      if (hits.has(key)) continue
      if (!tile.confirmed && this.scan-tile.last>55) {
        this.tiles.delete(key)
        continue
      }
      const point = tileCenter(tile)
      const range = distance(eye,point)
      if (range<.23 || range>6.5) continue
      const face = tile.kind==='wall' ? Math.abs((eye.x-point.x)*tile.nx+(eye.z-point.z)*tile.nz) :
        Math.abs(eye.y-point.y)
      if (face/range < .34) continue
      // Only depth clearly behind a surface contradicts it. Furniture or a
      // person in front of it supplies no evidence that it went away.
      const observed = measure(point)
      if (!observed) continue
      const {depth,expected} = observed
      if (depth > expected+Math.max(.26,expected*.065)) {
        tile.misses++
        if (tile.misses>=(repair?7:4)) {
          this.tiles.delete(key)
          if (tile.confirmed) this.changed++
        }
      } else if (Math.abs(depth-expected)<.13) tile.misses=0
    }
  }

  confirmed() {
    return [...this.tiles.values()].filter(tile => tile.confirmed)
  }

  survey(eye, tiles = this.confirmed()) {
    const known=this.knownArea(eye)
    const band = (kind,min,max) => {
      const bands = new Map()
      for (const tile of tiles) {
        if (tile.kind!==kind || tile.plane<eye.y+min || tile.plane>eye.y+max) continue
        const center = tileCenter(tile)
        if (Math.hypot(center.x-eye.x,center.z-eye.z)>4.6) continue
        const band = Math.round(tile.plane/.22)
        const pile = bands.get(band) ?? []
        pile.push(tile)
        bands.set(band,pile)
      }
      const ranked=[...bands.values()].sort((a,b)=>b.length-a.length)
      if(known) {
        const height=kind==='floor'?known.floorY:known.roofY
        const stable=ranked.flatMap(pile=>pile.filter(tile=>Math.abs(tile.plane-height)<.20))
        if(stable.length>=4) return {count:stable.length,y:height,tiles:stable}
      }
      let selected=ranked[0]??[]
      if(kind==='floor') {
        // A tabletop can dominate the depth image. Prefer a substantial
        // lower plane when both layers are clearly present.
        const plausible=ranked.filter(pile=>pile.length>=Math.max(12,selected.length*.30) &&
          eye.y-pile[0].plane>=.9)
        for(const pile of plausible) if(pile[0].plane<selected[0].plane-.28) selected=pile
      }
      return {count:selected.length,y:selected.reduce((sum,t)=>sum+t.plane,0)/selected.length,tiles:selected}
    }
    const floor=band('floor',-2.35,-.56), roof=band('ceiling',.26,3.1)
    const result = {floor,roof,sealed:false,durable:false,cells:new Set(),fraction:0}
    this.room = result
    const structure=classifyRoom(tiles,floor,roof,p=>this.walkedThrough(p,floor.y),tileCenter,TILE)
    Object.assign(result,structure)
    const occupied = new Map()
    const wallTop=roof.count?Math.min(roof.y-.20,floor.y+1.94):floor.y+1.94
    for (const wall of tiles) {
      if (!structure.walls.has(wall.key)) continue
      const center=tileCenter(wall)
      if (center.y<floor.y+.42 || center.y>wallTop) continue
      for (const offset of [-.145,0,.145]) {
        for (const depth of [-.045,.045]) {
          const u=cell(center.x+wall.nz*offset+wall.nx*depth), v=cell(center.z-wall.nx*offset+wall.nz*depth)
          const key=key2(u,v)
          if (this.walkedThrough({x:(u+.5)*TILE,y:center.y,z:(v+.5)*TILE},floor.y)) continue
          if (!occupied.has(key)) occupied.set(key,new Set())
          occupied.get(key).add(wall.v)
        }
      }
    }
    const barrier = new Set([...occupied].filter(([,heights])=>heights.size>=2).map(([key])=>key))
    result.barrier=barrier
    if (floor.count<12 || roof.count<12 || roof.y-floor.y<1.7) {
      this.enclosedScans=0
      result.fraction=Math.min(1,floor.count/12)*.24+Math.min(1,roof.count/12)*.24
      return result
    }
    const sx=cell(eye.x), sz=cell(eye.z), pending=[[sx,sz]]
    result.cells.add(key2(sx,sz))
    let escaped=false
    for (let i=0;i<pending.length;i++) {
      const [x,z]=pending[i]
      if (Math.abs(x-sx)>29 || Math.abs(z-sz)>29) { escaped=true; break }
      for (const [nx,nz] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]) {
        const key=key2(nx,nz)
        if (!barrier.has(key) && !result.cells.has(key)) {
          result.cells.add(key)
          pending.push([nx,nz])
        }
      }
    }
    const floorCells = new Set(floor.tiles.map(t=>key2(t.u,t.v)))
    const roofCells = new Set(roof.tiles.map(t=>key2(t.u,t.v)))
    const footprint = pending.length
    const floorCoverage = pending.filter(([x,z])=>floorCells.has(key2(x,z))).length/footprint
    const roofCoverage = pending.filter(([x,z])=>roofCells.has(key2(x,z))).length/footprint
    result.sealed = !escaped && !barrier.has(key2(sx,sz)) && footprint>=18 &&
      floorCoverage>=.18 && roofCoverage>=.12
    this.enclosedScans=result.sealed ? this.enclosedScans+1 : 0
    result.durable=this.enclosedScans>=3
    result.fraction=result.durable ? 1 : result.sealed ? .86 : Math.min(.79,.48+barrier.size/310)
    if (escaped) result.cells.clear()
    return result
  }

  wallTarget(eye,direction,tiles=this.confirmed()) {
    let nearest=null
    for (const tile of tiles) {
      if (tile.kind!=='wall' || (this.room?.walls && !this.room.walls.has(tile.key))) continue
      const incidence=direction.x*tile.nx+direction.z*tile.nz
      if (Math.abs(incidence)<.20) continue
      const distance=(tile.plane-eye.x*tile.nx-eye.z*tile.nz)/incidence
      if (distance<.68 || distance>4.8 || (nearest && distance>=nearest.distance)) continue
      const x=eye.x+direction.x*distance, y=eye.y+direction.y*distance, z=eye.z+direction.z*distance
      const u=x*tile.nz-z*tile.nx
      // A confirmed wall can have a seam between depth tiles. Snap within
      // a fraction of a tile and verify the actual aimed point with live depth.
      if (Math.abs(u-(tile.u+.5)*TILE)<TILE*.72 && Math.abs(y-(tile.v+.5)*TILE)<TILE*.72) {
        const sign=Math.sign(incidence)
        nearest={tile,u,x,y,z,distance,nx:sign*tile.nx,nz:sign*tile.nz}
      }
    }
    return nearest
  }

  farSide(target,floorY,tiles=this.confirmed()) {
    return tiles.some(t=>{
      if (t.kind!=='floor' || Math.abs(t.plane-floorY)>.48) return false
      const p=tileCenter(t), x=p.x-target.x, z=p.z-target.z
      const behind=x*target.nx+z*target.nz
      return behind>.48 && behind<3.6 && Math.abs(x*target.nz-z*target.nx)<.83
    })
  }
}

export function tileInAperture(tile, aperture) {
  if (tile.kind!=='wall') return false
  const point=tileCenter(tile), x=point.x-aperture.x, z=point.z-aperture.z
  return Math.abs(x*aperture.nx+z*aperture.nz)<.28 &&
    Math.abs(x*aperture.nz-z*aperture.nx)<aperture.width/2 &&
    point.y>=aperture.bottom && point.y<=aperture.top
}
