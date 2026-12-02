import { createReef } from './reef-view.mjs'
import { marker, spawn, swim, waterline } from './swim.mjs'

const id = name => document.getElementById(name)
const game = id('game'), view = id('view'), panel = id('panel')
const keys = new Set()
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyC','KeyR'])
game.dataset.touch = String(navigator.maxTouchPoints>0 || matchMedia('(pointer: coarse)').matches)
const [exitX,exitZ] = marker('E')
let mode='menu', player, reef, previous=0, stroke, lookDrag
let lift=0, side=0, forward=0

function setMode(next) {
  mode=next
  game.dataset.mode=next
  id('home').hidden=next!=='menu'
  for(const name of ['controls','hud','pause']) id(name).hidden=next!=='play'
}

function clearInput() {
  keys.clear()
  stroke=lookDrag=null
  lift=side=forward=0
}

function play(restart) {
  if(restart) player=spawn()
  previous=performance.now()
  if(panel.open) panel.close()
  setMode('play')
}

function pause(complete=false) {
  clearInput()
  setMode(complete?'complete':'paused')
  id('panel-title').textContent=complete?'Pearl gate found!':'Paused'
  id('resume').hidden=complete
  panel.showModal()
}

id('start').addEventListener('click',()=>play(true))
id('pause').addEventListener('click',()=>pause())
id('resume').addEventListener('click',()=>play(false))
id('restart').addEventListener('click',()=>play(true))
panel.addEventListener('cancel',event=>{
  event.preventDefault()
  if(mode==='paused') play(false)
})
window.addEventListener('keydown',event=>{
  if(mode!=='play') return
  if(event.code==='Escape') {
    event.preventDefault()
    if(!event.repeat) pause()
    return
  }
  if(!movement.has(event.code)) return
  event.preventDefault()
  if(event.code==='KeyR' && !event.repeat) player.surfacing=true
  keys.add(event.code)
})
window.addEventListener('keyup',event=>keys.delete(event.code))
window.addEventListener('blur',clearInput)

view.addEventListener('pointerdown',event=>{
  if(mode!=='play' || event.button!==0) return
  const pointer={id:event.pointerId,x:event.clientX,y:event.clientY}
  if(event.pointerType==='touch' && !stroke && !lookDrag) stroke=pointer
  else if(!lookDrag) lookDrag=pointer
  else return
  view.setPointerCapture(event.pointerId)
})
id('look').addEventListener('pointerdown',event=>{
  if(mode!=='play' || lookDrag || event.button!==0) return
  lookDrag={id:event.pointerId,x:event.clientX,y:event.clientY}
  event.currentTarget.setPointerCapture(event.pointerId)
})
game.addEventListener('pointermove',event=>{
  if(stroke?.id===event.pointerId) {
    const dx=event.clientX-stroke.x, dy=event.clientY-stroke.y
    const strength=Math.min(1,Math.max(0,(Math.hypot(dx,dy)-8)/44))
    const strafe=dy<0?Math.sign(dx)*Math.max(0,Math.abs(dx)+dy*.4):dx
    const length=Math.hypot(strafe,dy)
    side=length?strafe/length*strength:0
    forward=length?-dy/length*strength:0
  }
  if(lookDrag?.id===event.pointerId) {
    const sensitivity=event.pointerType==='touch'?.008:.004
    player.yaw+=(event.clientX-lookDrag.x)*sensitivity
    player.pitch=Math.max(-1.43,Math.min(1.43,player.pitch-(event.clientY-lookDrag.y)*sensitivity))
    lookDrag.x=event.clientX
    lookDrag.y=event.clientY
  }
})
for(const event of ['pointerup','pointercancel','lostpointercapture']) {
  game.addEventListener(event,e=>{
    if(stroke?.id===e.pointerId) {stroke=null;side=forward=0}
    if(lookDrag?.id===e.pointerId) lookDrag=null
  })
}

for(const [name,direction] of [['rise',1],['dive',-1]]) {
  const button=id(name)
  let pointer=null
  button.addEventListener('pointerdown',event=>{
    if(mode!=='play' || event.button!==0) return
    pointer=event.pointerId
    lift=direction
    button.setPointerCapture(pointer)
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,event=>{
    if(pointer!==event.pointerId) return
    pointer=null
    if(lift===direction) lift=0
  })
}
id('surface').addEventListener('click',()=>{player.surfacing=true})

function frame() {
  const now=performance.now()
  if(mode==='play') {
    const down=(...codes)=>Number(codes.some(code=>keys.has(code)))
    swim(player,{
      forward:forward+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),
      side:side+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),
      vertical:lift+down('Space')-down('KeyC'),
    },Math.min(.05,(now-previous)/1000))
    if(Math.hypot(player.x-exitX,player.z-exitZ)<.54 && Math.abs(player.y-1.5)<.78) pause(true)
    const depth=player.y>=waterline?'At the surface':'Underwater'
    if(id('depth').textContent!==depth) id('depth').textContent=depth
  }
  reef.draw(player,now/1000)
  previous=now
}

try {
  reef=createReef(view.querySelector('canvas'))
  new ResizeObserver(()=>reef.engine.resize()).observe(view)
  reef.engine.runRenderLoop(frame)
  id('start').disabled=false
} catch(error) {
  console.error(error)
  id('notice').textContent='The 3D reef could not start. Try reloading or opening the book mazes.'
}
