// A depth tile describes a measured patch. Promote it to architecture only
// when adjacent columns support a wall-height boundary.
export function classifyRoom(tiles,floor,roof,trail,centerOf,size) {
  const walls=new Set()
  const props=new Map()
  const obstacles=new Set()
  if(!floor.count) return {walls,props,obstacles}

  const columns=new Map()
  const columnKey=(axis,u,plane)=>axis+':'+u+':'+plane
  for(const tile of tiles) if(tile.kind==='wall') {
    const [,axis,u,,plane]=tile.key.split(':').map(Number)
    const key=columnKey(axis,u,plane)
    if(!columns.has(key)) columns.set(key,{axis,u,plane,tiles:[]})
    columns.get(key).tiles.push(tile)
  }
  const minWallHeight=roof.count?Math.min(1.67,roof.y-floor.y-.25):1.67
  const maxPropHeight=roof.count?Math.min(2.1,roof.y-floor.y-.22):2.1
  for(const {axis,u,plane,tiles:column} of columns.values()) {
    const rows=new Set(), supportedColumns=new Set()
    for(let offset=-1;offset<=1;offset++) {
      for(let bin=-1;bin<=1;bin++) {
        const adjacent=columns.get(columnKey(axis,u+offset,plane+bin))
        for(const tile of adjacent?.tiles??[]) {
          const p=centerOf(tile)
          if(!trail(p)) {rows.add(tile.v);supportedColumns.add(tile.u)}
        }
      }
    }
    const low=(Math.min(...rows)+.5)*size-floor.y
    const high=(Math.max(...rows)+.5)*size-floor.y
    if(rows.size>=4 && supportedColumns.size>=2 && low<.87 && high>minWallHeight && high-low>1.1) {
      for(const tile of column) if(!trail(centerOf(tile))) walls.add(tile.key)
    }
  }

  const evidence=new Map()
  for(const tile of tiles) {
    if(walls.has(tile.key)) continue
    const p=centerOf(tile), height=p.y-floor.y
    if(height<.30 || height>maxPropHeight || trail(p)) continue
    const u=Math.floor(p.x/size), v=Math.floor(p.z/size), key=u+':'+v
    const cell=evidence.get(key)??{u,v,height:0,base:Infinity,levels:new Set(),top:false}
    cell.height=Math.max(cell.height,height)
    cell.base=Math.min(cell.base,height)
    cell.levels.add(Math.floor(height/size))
    cell.top ||= tile.kind==='floor'
    evidence.set(key,cell)
  }
  // Group nearby evidence into small footprints so L-shaped counters and
  // rows of furniture do not become one giant box across a walkway.
  for(const [key,cell] of evidence) {
    const {u,v,height}=cell
    const neighbors=[[u+1,v],[u-1,v],[u,v+1],[u,v-1]].map(([x,z])=>evidence.get(x+':'+z)).filter(Boolean)
    if(cell.base>1.35 && !neighbors.some(neighbor=>neighbor.base<1.25)) continue
    const nearby=neighbors.length>0
    if(!nearby && (cell.levels.size<2 || !cell.top)) continue
    const groupKey=Math.floor(u/3)+':'+Math.floor(v/3)
    const group=props.get(groupKey)??{minU:u,maxU:u,minV:v,maxV:v,height:0,count:0}
    group.minU=Math.min(group.minU,u);group.maxU=Math.max(group.maxU,u)
    group.minV=Math.min(group.minV,v);group.maxV=Math.max(group.maxV,v)
    group.height=Math.max(group.height,height);group.count++
    props.set(groupKey,group)
    obstacles.add(key)
  }
  for(const [key,prop] of [...props]) {
    if(prop.count<2) continue
    const cells=[]
    let crossed=false
    for(let u=prop.minU;u<=prop.maxU;u++) for(let v=prop.minV;v<=prop.maxV;v++) {
      const cellKey=u+':'+v
      if(obstacles.has(cellKey)) cells.push(evidence.get(cellKey))
      if(trail({x:(u+.5)*size,y:floor.y+.6,z:(v+.5)*size})) crossed=true
    }
    if(crossed) {
      props.delete(key)
      for(const c of cells) props.set('cell:'+c.u+':'+c.v,
        {minU:c.u,maxU:c.u,minV:c.v,maxV:c.v,height:c.height,count:1})
    }
  }
  return {walls,props,obstacles}
}
