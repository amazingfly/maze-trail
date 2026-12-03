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

export function spawn() {
  const [x,z] = marker('S')
  return { x, y: 1.52, z, yaw: Math.PI/2, pitch: 0, vx: 0, vy: 0, vz: 0, surfacing: false }
}

export function reefContact(x,z) {
  for (let row = Math.floor((z-radius)/cell); row <= Math.floor((z+radius)/cell); row++) {
    for (let col = Math.floor((x-radius)/cell); col <= Math.floor((x+radius)/cell); col++) {
      if (reef[row]?.[col] && reef[row][col] !== '#') continue
      const dx = x - Math.max(col*cell, Math.min((col+1)*cell,x))
      const dz = z - Math.max(row*cell, Math.min((row+1)*cell,z))
      const distance = Math.hypot(dx,dz)
      if (distance < radius) return distance ? [dx/distance,dz/distance] : [0,0]
    }
  }
  return null
}

export function swim(player, { forward=0, side=0, vertical=0 }, dt) {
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
  const sink = player.y<waterline ? .068*Math.max(0,1-strength) : 0
  const lift = player.surfacing ? 1.5 : up*2.45/thrust-sink
  player.vy += (lift-player.vy)*easing
  const y = player.y + player.vy*dt
  player.y = Math.max(bottomEye,Math.min(surfaceEye,y))
  if (y !== player.y) {
    player.vy = 0
    if (y >= surfaceEye) player.surfacing = false
  }
  slidePlayer(player,player.vx*dt,player.vz*dt,reefContact)
}
