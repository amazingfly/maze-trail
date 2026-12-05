import { cell, reef } from './swim.mjs'

const neighbors = [[1,0],[0,1],[-1,0],[0,-1]]

// The centers of adjacent water cells are always connected by open water.
// A return along the same route makes a continuous loop at the far end.
export function makeReefRoute(start, seed, steps = 32) {
  const route = [start]
  let state = seed
  for(let i=0;i<steps;i++) {
    const [x,z]=route.at(-1)
    const previous=route.at(-2)
    const exits=neighbors.map(([dx,dz])=>[x+dx,z+dz])
      .filter(([nx,nz])=>reef[nz]?.[nx] && reef[nz][nx]!=='#')
    const ahead=exits.filter(([nx,nz])=>nx!==previous?.[0] || nz!==previous?.[1])
    const choices=ahead.length?ahead:exits
    state=(Math.imul(state,1664525)+1013904223)>>>0
    route.push(choices[Math.floor(state/4294967296*choices.length)])
  }
  return route.concat(route.slice(1,-1).reverse())
}

export function reefRoutePoint(route, distance) {
  if(typeof route==='function') return route(distance)
  const position=(distance/cell%route.length+route.length)%route.length
  const index=Math.floor(position)
  const t=position-index
  const at=i=>route[(i+route.length)%route.length]
  const start=at(index)
  const end=at(index+1)
  const before=at(index-1)
  const after=at(index+2)
  // Round corners by blending toward the neighboring segment inside the
  // current water cell. The curve never cuts across a blocked diagonal.
  const round=.21
  const edge=t<round?start:t>1-round?end:null
  if(edge) {
    const d=t<round?t:t-1
    const u=(d+round)/(2*round)
    const incoming=t<round?before:start
    const outgoing=t<round?end:after
    return {
      x:(edge[0]+.5+round*((incoming[0]-edge[0])*(1-u)**2+(outgoing[0]-edge[0])*u*u))*cell,
      z:(edge[1]+.5+round*((incoming[1]-edge[1])*(1-u)**2+(outgoing[1]-edge[1])*u*u))*cell,
    }
  }
  return {x:(start[0]+.5+(end[0]-start[0])*t)*cell,z:(start[1]+.5+(end[1]-start[1])*t)*cell}
}
