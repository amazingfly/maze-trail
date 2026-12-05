import { slidePlayer } from '../movement.mjs'

export const reef = [
  '#############',
  '#S....#...#.#',
  '#####.#.#.#.#',
  '#.....#.#...#',
  '#.###.#.###.#',
  '#.#.....#...#',
  '#.#.#####.###',
  '#.#...#...#E#',
  '#.###.#.###.#',
  '#.....#.....#',
  '#############',
]
export const cell = 1.8
export const waterline = 3.05
export const wallTop = 3.48
export const surfaceEye = waterline + .12
const bottomEye = .46
const radius = .25

export function marker(symbol) {
  const row = reef.findIndex(line => line.includes(symbol))
  return [(reef[row].indexOf(symbol) + .5) * cell, (row + .5) * cell]
}

export function spawn(book) {
  const [x,z] = marker('S')
  const start=book?.entry??{x,z,y:1.52,yaw:Math.PI/2}
  return { ...start, pitch: 0, vx: 0, vy: 0, vz: 0, surfacing: false }
}

export function reefContact(x,z,outerOnly=false) {
  for (let row = Math.floor((z-radius)/cell); row <= Math.floor((z+radius)/cell); row++) {
    for (let col = Math.floor((x-radius)/cell); col <= Math.floor((x+radius)/cell); col++) {
      const interior=row>0 && row<reef.length-1 && col>0 && col<reef[0].length-1
      if (interior && (outerOnly || reef[row][col]!=='#')) continue
      const dx = x - Math.max(col*cell, Math.min((col+1)*cell,x))
      const dz = z - Math.max(row*cell, Math.min((row+1)*cell,z))
      const distance = Math.hypot(dx,dz)
      if (distance < radius) return distance ? [dx/distance,dz/distance] : [0,0]
    }
  }
  return null
}

export function nearestWater({x,z}) {
  if(!reefContact(x,z)) return {x,z}
  let best, distance=Infinity
  for(const [row,line] of reef.entries()) for(let col=0;col<line.length;col++) {
    if(line[col]==='#') continue
    const px=(col+.5)*cell, pz=(row+.5)*cell
    const d=Math.hypot(x-px,z-pz)
    if(d<distance) {distance=d;best={x:px,z:pz}}
  }
  return best
}

export function swim(player, { forward=0, side=0, vertical=0 }, dt, level=waterline, book) {
  if (vertical < 0) player.surfacing = false
  const {pitch} = player
  const forwardY = Math.sin(pitch)*forward
  const horizontal = Math.cos(pitch)*forward
  const up = forwardY + vertical * (1.65/2.45)
  const strength = Math.hypot(horizontal,side,up)
  const thrust = Math.max(1,strength)
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw)
  const easing = 1-Math.exp(-dt*8)
  player.vx += ((sin*horizontal+cos*side)*2.45/thrust-player.vx)*easing
  player.vz += ((cos*horizontal-sin*side)*2.45/thrust-player.vz)*easing
  const lift = player.surfacing ? 1.5 : up*2.45/thrust
  player.vy += (lift-player.vy)*easing
  const y = player.y + player.vy*dt
  const surface=level+(surfaceEye-waterline)
  const clearance=wallTop+.40
  const contact=book ? (x,z,above)=>book.swimmerContact(x,z,above) : reefContact
  const overWall=player.y>=clearance && contact(player.x,player.z)
  // Keep the swimmer above solid rock, then return to the nearest channel
  // if the receding water no longer covers the wall.
  if(overWall && surface<clearance) Object.assign(player,book?.nearestWater(player)??nearestWater(player))
  const floor=overWall && surface>=clearance ? clearance : bottomEye
  player.y = Math.max(floor,Math.min(surface,y))
  if (y !== player.y) {
    player.vy = 0
    if (y >= surface) player.surfacing = false
  }
  slidePlayer(player,player.vx*dt,player.vz*dt,(x,z)=>contact(x,z,player.y>=clearance))
}
