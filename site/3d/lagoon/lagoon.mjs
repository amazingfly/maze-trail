import { phoneView } from '../phone-view.mjs'
import { BookReef } from './book-reef.mjs'
import { createReef } from './reef-view.mjs'
import { queenEntrance } from './queen-route.mjs'
import { spawn, swim } from './swim.mjs'
import { LagoonTreasure } from './treasure.mjs'
import { GreetingAudio } from './merfolk/greeting-audio.mjs'
import { TreasureAudio } from './treasure-audio.mjs'

const id = name => document.getElementById(name)
const game = id('game'), view = id('view'), panel = id('panel')
const keys = new Set()
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyC','KeyR'])
const touch = navigator.maxTouchPoints>0 || matchMedia('(pointer: coarse)').matches
const phone = navigator.userAgentData?.mobile || /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent)
  || (touch && Math.min(screen.width,screen.height)<=600)
game.dataset.touch = String(touch)
const displaySettings = [id('launch-display'),id('pause-display')]
const center = id('motion-center'), capture = id('capture-mouse')
const settingsKey = 'maze-trail:mermaid-lagoon:display'
const progressKey='maze-trail:mermaid-lagoon:page'
const choice=id('lagoon-level'), track=id('lagoon-track'), music=id('lagoon-music')
const transition=id('reef-transition')
const records=new Map()
let book, levels=[], selected=0, loadNumber=0, musicGain
let musicLevel=.28
let display=phone?'motion':'fullscreen', autoCapture=true
let heading, headingOffset, pitchOffset, permissionRequested=false, wasFullscreen=false, hadLock=false
try {
  const saved=JSON.parse(localStorage.getItem(settingsKey))
  if(['motion','fullscreen','browser'].includes(saved?.display)) display=saved.display
  autoCapture=saved?.autoCapture!==false
  if(typeof saved?.music==='number') musicLevel=Math.max(0,Math.min(1,saved.music))
} catch {}
capture.checked=autoCapture
music.value=musicLevel*100
const audio=new TreasureAudio()
const greetingAudio=new GreetingAudio(), caption=id('merfolk-caption')
let greeting
const trident=id('trident-fire'), tide=id('tide-time'), treasureStatus=id('treasure-status')
let quest, message='', messageUntil=0
let mode='menu', player, reef, previous=0, stroke, lookDrag
let lift=0, side=0, forward=0

function updateDisplay() {
  const motion = display==='motion'
  const tracking = motion && heading!==undefined
  game.dataset.display=display
  displaySettings.forEach(select=>{select.value=display})
  center.hidden=mode!=='play' || !motion || (!tracking && !window.DeviceOrientationEvent?.requestPermission)
  center.textContent=tracking?'Center':'Enable tilt'
  id('mouse-look').hidden=mode!=='play' || touch || motion || document.pointerLockElement===view
  id('look').hidden=tracking
  id('touch-help').textContent=tracking?'Swipe and hold to swim · Turn your phone to look':
    'Swipe and hold to swim · Drag Look to turn'
  id('look-help').textContent=tracking?'Turn your device to look':
    document.pointerLockElement===view?'Mouse to look':'Drag to look'
}

function saveDisplay() {
  try {localStorage.setItem(settingsKey,JSON.stringify({display,autoCapture,music:musicLevel}))} catch {}
}

async function requestMotion(retry=false) {
  const orientation=window.DeviceOrientationEvent
  if(!orientation?.requestPermission || (permissionRequested && !retry)) return
  permissionRequested=true
  try {await orientation.requestPermission()} catch {}
}

function lockPointer() {
  if(touch || display==='motion' || document.pointerLockElement===view) return
  try {view.requestPointerLock?.()?.catch(()=>{})} catch {}
}

function startMusic() {
  if(audio.context && !musicGain) {
    const source=audio.context.createMediaElementSource(track)
    musicGain=audio.context.createGain()
    source.connect(musicGain).connect(audio.context.destination)
  }
  setMusicVolume()
  if(musicLevel>0 && track.paused) track.play().catch(()=>{})
}

function setMusicVolume() {
  if(musicGain) musicGain.gain.value=musicLevel*.54
  else track.volume=musicLevel*.54
}

music.addEventListener('input',()=>{
  musicLevel=Number(music.value)/100
  setMusicVolume()
  saveDisplay()
})

function activateDisplay() {
  if(display==='motion') requestMotion()
  else if(autoCapture) lockPointer()
  if(display!=='browser' && document.fullscreenEnabled && !document.fullscreenElement) {
    game.requestFullscreen().catch(()=>{})
  }
}

for(const select of displaySettings) select.addEventListener('change',()=>{
  if(display!==select.value) heading=headingOffset=pitchOffset=undefined
  display=select.value
  updateDisplay()
  saveDisplay()
  if(display==='browser' && document.fullscreenElement===game) document.exitFullscreen().catch(()=>{})
})
capture.addEventListener('change',()=>{
  autoCapture=capture.checked
  saveDisplay()
})
center.addEventListener('click',()=>{
  if(heading===undefined) requestMotion(true)
  else {
    headingOffset=spawn(book).yaw+heading
    player.yaw=headingOffset-heading
  }
})
id('mouse-look').addEventListener('click',lockPointer)
window.addEventListener('deviceorientation',event=>{
  if(mode!=='play' || display!=='motion') return
  const angles=phoneView(event)
  if(!angles) return
  if(angles.yaw!==undefined) {
    const first=heading===undefined
    heading=angles.yaw
    // The lagoon camera's positive yaw points right. The phone's
    // projected heading increases when the device turns left.
    headingOffset??=player.yaw+heading
    player.yaw=headingOffset-heading
    if(first) updateDisplay()
  }
  pitchOffset??=player.pitch-angles.pitch
  player.pitch=Math.max(-1.43,Math.min(1.43,angles.pitch+pitchOffset))
})
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===view
  const escaped=hadLock && !locked
  hadLock=locked
  if(escaped && mode==='play') pause()
  if(locked && mode!=='play') document.exitPointerLock()
  updateDisplay()
})
document.addEventListener('fullscreenchange',()=>{
  const fullscreen=document.fullscreenElement===game
  const exited=wasFullscreen && !fullscreen
  wasFullscreen=fullscreen
  if(exited && mode==='play' && display!=='browser') pause()
})
updateDisplay()

function setMode(next) {
  mode=next
  game.dataset.mode=next
  id('home').hidden=next!=='menu'
  transition.hidden=next!=='transition'
  for(const name of ['controls','hud','pause']) id(name).hidden=next!=='play'
  updateDisplay()
}

function treasureCue(cue) {
  audio.play(cue)
  const text={gem:'Tide sapphire collected. The water is rising!',
    key:'Portal gem found. The pearl gate is open.',trident:'Prism trident found. Fire a rainbow lure for the sea creatures.'}[cue]
  if(text) {message=text;messageUntil=quest.time+3.5}
}

function onGreeting(line) {
  if(mode!=='play') return
  greeting=line
  caption.textContent=line.name+' · '+line.text
  caption.hidden=false
  greetingAudio.play(audio.context,line.voice,()=>mode==='play' && greeting===line && quest.time<line.until-.20)
}

function clearInput() {
  keys.clear()
  stroke=lookDrag=null
  lift=side=forward=0
}

function play(restart, activate=true) {
  if(!book) return
  if(restart) {
    player=spawn(book)
    const queen=queenEntrance(book)
    const dx=queen.x-player.x, dz=queen.z-player.z
    player.yaw=Math.atan2(dx,dz)
    player.pitch=Math.atan2(.88-player.y,Math.hypot(dx,dz))
    quest=new LagoonTreasure(treasureCue,book)
    greeting=null
    caption.hidden=true
    messageUntil=0
    trident.hidden=true
    tide.hidden=true
    treasureStatus.textContent='Follow the dolphin to the chests'
    heading=headingOffset=pitchOffset=undefined
  }
  previous=performance.now()
  if(panel.open) panel.close()
  setMode('play')
  audio.start()
  greetingAudio.preload(audio.context)
  startMusic()
  if(activate) activateDisplay()
}

function pause(complete=false) {
  clearInput()
  greetingAudio.stop()
  track.pause()
  caption.hidden=true
  setMode(complete?'complete':'paused')
  if(document.pointerLockElement===view) document.exitPointerLock()
  id('panel-title').textContent=complete?'Book complete!':'Paused'
  id('resume').hidden=complete
  panel.showModal()
}

id('start').addEventListener('click',()=>play(true))
choice.addEventListener('change',()=>selectLevel(Number(choice.value)))
async function json(url) {
  const response=await fetch(url)
  if(!response.ok) throw new Error('Could not load '+url)
  return response.json()
}

async function selectLevel(index) {
  const load=++loadNumber, entry=levels[index]
  id('start').disabled=true
  try {
    const record=records.get(entry.id)??await json('../../data/'+entry.id+'.json')
    records.set(entry.id,record)
    if(load!==loadNumber) return false
    const next=new BookReef(record)
    const previousReef=reef
    reef=createReef(view.querySelector('canvas'),{onGreeting,book:next,engine:previousReef?.engine})
    previousReef?.dispose()
    book=next
    player=null
    quest=null
    selected=index
    choice.value=String(index)
    id('lagoon-page').textContent='Page '+entry.page+' · '+(index+1)+' of '+levels.length
    id('lagoon-title').textContent=entry.title
    const address=new URL(location.href)
    address.searchParams.set('page',entry.page)
    history.replaceState(null,'',address)
    try {localStorage.setItem(progressKey,String(entry.page))} catch {}
    id('notice').textContent=''
    id('start').disabled=false
    if(!previousReef) {
      new ResizeObserver(()=>reef.engine.resize()).observe(view)
      reef.engine.runRenderLoop(frame)
    }
    return true
  } catch(error) {
    if(load!==loadNumber) return false
    console.error(error)
    id('notice').textContent='This maze could not load. Choose a page to try again.'
    return false
  }
}

async function finishMaze() {
  const next=selected+1
  if(next>=levels.length) {pause(true);return}
  clearInput()
  greetingAudio.stop()
  greeting=null
  caption.hidden=true
  transition.textContent='Pearl gate found! Next maze · '+levels[next].title
  setMode('transition')
  await new Promise(resolve=>setTimeout(resolve,1550))
  if(await selectLevel(next)) play(true,false)
  else {
    if(document.pointerLockElement===view) document.exitPointerLock()
    if(document.fullscreenElement===game) document.exitFullscreen().catch(()=>{})
    track.pause()
    setMode('menu')
  }
}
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
  if(event.code==='KeyF') {
    event.preventDefault()
    if(!event.repeat) quest.fire(player)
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
  if(mode!=='play' || event.button!==0 || document.pointerLockElement===view) return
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
function look(dx,dy) {
  if(display==='motion' && heading!==undefined) return
  player.yaw=(player.yaw+dx)%(2*Math.PI)
  player.pitch=Math.max(-1.43,Math.min(1.43,player.pitch-dy))
}

document.addEventListener('mousemove',event=>{
  if(mode==='play' && document.pointerLockElement===view) look(event.movementX*.0026,event.movementY*.0026)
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
    look((event.clientX-lookDrag.x)*sensitivity,(event.clientY-lookDrag.y)*sensitivity)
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
trident.addEventListener('click',()=>{if(mode==='play') quest.fire(player)})

function frame() {
  const now=performance.now()
  if(mode==='play') {
    const dt=Math.min(.05,(now-previous)/1000)
    const down=(...codes)=>Number(codes.some(code=>keys.has(code)))
    swim(player,{
      forward:forward+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),
      side:side+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),
      vertical:lift+down('Space')-down('KeyC'),
    },dt,quest.water,book)
    if(quest.update(player,dt)) finishMaze()
    if(greeting && quest.time>=greeting.until) {greeting=null;caption.hidden=true}
    const depth=player.y>=quest.water?'At the surface':'Underwater'
    trident.hidden=!quest.trident
    const lureTime=quest.lure ? Math.ceil(quest.lure.expiry-Math.max(quest.time,quest.lure.start)) : 0
    const tridentLabel=lureTime?'✦ Rainbow lure · '+lureTime+'s':'✦ Prism trident'
    if(trident.textContent!==tridentLabel) trident.textContent=tridentLabel
    tide.hidden=quest.tide<=0
    const timer='↑ Tide · '+Math.ceil(quest.tide)+'s'
    if(tide.textContent!==timer) tide.textContent=timer
    const objective=quest.time<messageUntil?message:quest.opened.size===2?'Follow the dolphin to the pearl gate':
      'Chests '+quest.opened.size+'/2 · Follow the dolphin'
    if(treasureStatus.textContent!==objective) treasureStatus.textContent=objective
    if(id('depth').textContent!==depth) id('depth').textContent=depth
  }
  reef.draw(player,now/1000,quest)
  previous=now
}

try {
  levels=await json('./levels.json?v=1')
  choice.replaceChildren(...levels.map((entry,i)=>new Option('Page '+entry.page+' · '+entry.title,String(i))))
  choice.disabled=false
  let saved
  try {saved=localStorage.getItem(progressKey)} catch {}
  const page=new URLSearchParams(location.search).get('page')??saved
  await selectLevel(Math.max(0,levels.findIndex(entry=>String(entry.page)===page)))
} catch(error) {
  console.error(error)
  id('notice').textContent='The 3D reef could not start. Try reloading or opening the book mazes.'
}
