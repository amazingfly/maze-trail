import { Engine } from '@babylonjs/core/Engines/engine.js'
import { WebXRExperienceHelper } from '@babylonjs/core/XR/webXRExperienceHelper.js'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { RoomMap, TILE, tileCenter, tileInAperture } from './room-map.mjs'
import { RoomRescue } from './room-rescue.mjs'
import { RoomWorld } from './room-world.mjs'
import { readRoom, readLandmarks, writeRoom, cameraOrigin, roomOffset, matchesRoom } from './saved-room.mjs'
import { agreesAt, agreeingAnchor, mergeRecoveredTiles, recoveryTransform } from './map-recovery.mjs'
import { MotionEvidence } from './motion-evidence.mjs'
import { DiscoveryFog } from './discovery-fog.mjs'
import { depthFrame } from './depth.mjs'
import { Encounters, autoAim, targetHeight } from './encounters.mjs'
import { EncounterView } from './encounter-view.mjs'
import { encounterSound, soundPan } from './encounter-sound.mjs'
import { JungleAudio } from '../sound.mjs'

const id=name=>document.getElementById(name)
const resume=id('resume')
const begin=id('begin'), ar=id('ar-ui'), canvas=id('ar-canvas')
const setup=id('room-start'), message=id('room-message'), state=id('scan-state')
const action=id('charge'), exterior=id('exterior'), report=id('report')
const rescueLabel=id('rescue-objective'), rescuedLabel=id('rescued-count')
const weapon=id('weapon'), guardian=id('guardian'), guardianHealth=guardian.querySelector('progress')
const spatter=id('hit-spatter')
let launcher=null, flameUnlocked=false, flameSelected=false, trigger=null, nextFlame=0, nextFlameSound=0, guardianRetry=0
weapon.addEventListener('click',()=>{
  flameSelected=!flameSelected
  trigger=null
  updateControls()
  announce(flameSelected?'Hold the screen to spray fire.':'Tap to fire the phaser.')
})
const motion=new MotionEvidence()
let stationarySlip=null
window.addEventListener('devicemotion',event=>{
  if(active) motion.read(event.acceleration,performance.now()/1000)
})
const fog=new DiscoveryFog(id('discovery-fog'))
const audio=new JungleAudio()
const maximumOpenings=6
const worldMode=new URLSearchParams(location.search).get('view')!=='camera'
const cameraButton=id('camera-view')
let cameraOnly=false, immersive=false, mappedAt=0
let anchors=[], anchorRequest=0, anchorGeneration=0, pendingAnchor=null

function clearAnchors() {
  anchorGeneration++
  pendingAnchor=null
  anchorRequest=0
  for(const pin of anchors) pin.anchor.delete()
  anchors=[]
}

function plantAnchor(frame,now) {
  if(!worldMode || recovery || alignment || !tracking || !(room.durable || room.playCells) || pendingAnchor || now<anchorRequest ||
    typeof frame.createAnchor!=='function' || typeof XRRigidTransform!=='function') return
  anchorRequest=now+5
  const distance=pin=>Math.hypot(pin.x-eye.x,pin.z-eye.z)
  const farthest=anchors.reduce((old,pin)=>!old || distance(pin)>distance(old)?pin:old,null)
  if(anchors.length>=4 && distance(farthest)<5) return
  const floor=room.floor.tiles.map(tileCenter).filter(p=>Math.hypot(p.x-eye.x,p.z-eye.z)<2.5 &&
    anchors.every(pin=>Math.hypot(p.x-pin.x,p.z-pin.z)>2))
  floor.sort((a,b)=>Vector3.DistanceSquared(new Vector3(a.x,a.y,a.z),eye)-
    Vector3.DistanceSquared(new Vector3(b.x,b.y,b.z),eye))
  const point=floor[0]
  if(!point) return
  const generation=anchorGeneration
  let request
  try { request=frame.createAnchor(new XRRigidTransform(point),space) } catch { return }
  pendingAnchor=request
  request.then(anchor=>{
    if(!active || generation!==anchorGeneration || recovery) {anchor.delete();return}
    if(anchors.length>=4) {
      farthest.anchor.delete()
      anchors=anchors.filter(pin=>pin!==farthest)
    }
    anchors.push({...point,yaw:0,anchor})
  }).catch(()=>{}).finally(()=>{if(pendingAnchor===request) pendingAnchor=null})
}

function setPresentation(now) {
  if(tracking && room.durable) mappedAt=now
  const inKnownArea=eye && room.cells?.has(Math.floor(eye.x/TILE)+':'+Math.floor(eye.z/TILE)) &&
    floorTiles.some(tile=>Math.hypot((tile.u+.5)*TILE-eye.x,(tile.v+.5)*TILE-eye.z)<.75)
  const next=!!(worldMode && !cameraOnly && viewPose && inKnownArea &&
    (room.durable || now-mappedAt<1.2) && (tracking || anchoredEye))
  if(next===immersive) return
  immersive=next
  ar.dataset.world=String(next)
  world.setImmersive(next)
}
cameraButton.hidden=!worldMode
if(!worldMode) {
  const link=id('alternate-view')
  link.href='?view=world'
  link.textContent='Mapped world'
  setup.querySelector('.start-copy p').textContent='Reveal the room through the mist and zap tiny dinosaurs.'
}
cameraButton.addEventListener('click',()=>{
  cameraOnly=!cameraOnly
  cameraButton.setAttribute('aria-pressed',String(cameraOnly))
  ar.dataset.camera=String(cameraOnly)
  setPresentation(performance.now()/1000)
  updateControls()
})
let engine, world, helper, output, manager, tracking=false, frameObserver, space, active=false
let map, tiles, room, eye, look, wall, ammo, surveyed, lastScan, lastSurvey, mappedVersion, heightBand
let lastDepth, lastPose, lastPoseAt, viewPose, anchoredEye, fire, previewMode, floorTiles, nextCrystal, domOverlay, verifiedWall

let saved=readRoom(), alignment=null, origin=null, saveVersion='', saveAt=0, lastFusion=0
let rawRoom, surveyFrom, surveyVersion=-1, terrainAt=0, renderedArea
let allowSave=true, recovery=null, noticeUntil=0
const landmarkPanel=id('landmark-panel'), landmarkList=id('known-landmark'), landmarkName=id('landmark-name')
let landmarkAction=null

function availableLandmarks() {
  const owner=alignment??recovery
  const start=owner?.origin??origin
  return start?[{...start,name:'Starting spot'},...(owner?.map??map).landmarks]:[]
}

function showLandmarks(open) {
  landmarkPanel.hidden=!open
  id('landmarks').setAttribute('aria-expanded',String(open))
  landmarkAction=null
  if(!open) return
  const points=availableLandmarks()
  landmarkList.replaceChildren(...points.map((p,i)=>new Option(p.name,String(i))))
  id('align-landmark').disabled=!points.length
  id('save-landmark').disabled=!!(alignment || recovery || map.landmarks.length>=8)
  id('landmark-note').textContent=alignment || recovery?'Choose a saved spot to reconnect your map.':
    map.landmarks.length>=8?'All eight landmarks are saved.':''
}

function applyLandmark(frame,pose,now) {
  if(!landmarkAction) return false
  const action=landmarkAction
  landmarkAction=null
  const current=cameraOrigin(pose.transform)
  if(!current) {
    id('landmark-note').textContent='Hold the phone upright and try again.'
    return false
  }
  if(action.save) {
    if(alignment || recovery || map.landmarks.length>=8) {showLandmarks(true);return false}
    if(map.landmarks.some(p=>p.name.toLowerCase()===action.save.toLowerCase()) ||
      action.save.toLowerCase()==='starting spot') {
      id('landmark-note').textContent='Choose a different name for this spot.'
      return false
    }
    origin??=current
    map.landmarks.push({...current,name:action.save})
    saveMap()
    landmarkName.value=''
    showLandmarks(false)
    announce('Landmark marked: '+action.save)
    return false
  }
  const point=availableLandmarks()[action.index]
  if(!point) return false
  const offset=roomOffset(current,point)
  const next=space.getOffsetReferenceSpace(new XRRigidTransform(offset.position,offset.orientation))
  const corrected=frame.getViewerPose(next)
  if(!corrected || corrected.emulatedPosition) {
    id('landmark-note').textContent='Look around slowly for a moment, then tap realign again.'
    return false
  }
  const parked=alignment??recovery
  if(parked) {
    restoreParked(parked,next,corrected,now)
    alignment=null
  } else useSpace(next)
  clearAnchors()
  map.breakTrail()
  motion.clear()
  stationarySlip=null
  surveyFrom=null
  lastPose=cameraOrigin(corrected.transform)
  lastPoseAt=now
  anchoredEye=null
  previousFrame=null
  verifiedWall=wall=null
  fresh=false
  fog.reset()
  lastDepth=lastScan=lastSurvey=0
  showLandmarks(false)
  announce('World aligned at '+point.name+'.',2)
  return true
}

id('landmarks').addEventListener('click',()=>showLandmarks(landmarkPanel.hidden))
id('close-landmarks').addEventListener('click',()=>showLandmarks(false))
function queueLandmark(action) {
  if(!tracking) {
    id('landmark-note').textContent='Look around until the phone finds its position, then try again.'
    return
  }
  landmarkAction=action
}
id('save-landmark').addEventListener('click',()=>{
  const name=landmarkName.value.trim() || 'Trail marker '+(map.landmarks.length+1)
  queueLandmark({save:name})
})
id('align-landmark').addEventListener('click',()=>queueLandmark({index:landmarkList.selectedIndex}))

function saveMap() {
  const revision=map.changed+':'+map.trailVersion+':'+map.areaVersion+':'+map.landmarks.length
  if(!allowSave || !origin || revision===saveVersion) return
  const result=writeRoom(map,origin)
  if(result) {
    saved=result
    saveVersion=revision
  }
}

function startButtons() {
  resume.hidden=!saved
  resume.disabled=false
  begin.textContent=saved?'Start a new map':'Start exploring'
}

function useSpace(next) {
  space.removeEventListener('reset',onReset)
  space=next
  manager.referenceSpace=space
  space.addEventListener('reset',onReset)
}

function recoverTracking() {
  if(alignment || !lastPose || !map.changed) return
  saveMap()
  if(!recovery) {
    recovery={map,origin,portals:world.portals.map(p=>({
      x:p.x,z:p.z,nx:p.nx,nz:p.nz,top:p.top,bottom:p.bottom,width:p.width,
      floorY:p.floorY,key:p.key,kind:p.kind
    })), reference:lastPose, candidates:null, nextCheck:0, index:0}
  } else {
    recovery.anchorCheck=null
    recovery.candidates=null
  }
  const charges=ammo+Number(!!fire), score=encounter.score
  restartSurvey('',true)
  ammo=charges
  encounter.score=score
  tally.textContent=score
  allowSave=false
}

function observedAnchors(frame,eye) {
  const readings=[]
  for(const pin of anchors) {
    let pose
    try { pose=frame.getPose(pin.anchor.anchorSpace,space) } catch {}
    if(!pose || pose.emulatedPosition || pose.transform.matrix[5]<.96) continue
    const current=cameraOrigin(pose.transform)
    if(current && Math.hypot(current.x-eye.x,current.y-eye.y,current.z-eye.z)<6)
      readings.push({pin,pose:current})
  }
  return readings
}

function reconnectFromAnchors(frame,pose,now) {
  const parked=recovery
  if(!parked || anchors.length<2 || now<(parked.nextAnchorCheck??0)) return false
  const recent=now-(parked.nextAnchorCheck??0)<.75
  parked.nextAnchorCheck=now+.25
  const current=agreeingAnchor(observedAnchors(frame,pose.transform.position))
  const previous=parked.anchorCheck
  parked.anchorCheck=current
  if(!current || !previous || !recent || !agreesAt(previous,current)) return false
  const offset=roomOffset(current.pose,current.pin)
  const next=space.getOffsetReferenceSpace(new XRRigidTransform(offset.position,offset.orientation))
  const aligned=frame.getViewerPose(next)
  if(!aligned?.views[0] || aligned.emulatedPosition) return false
  // Anchors that never moved do not explain a large viewer-only jump.
  const a=aligned.transform.position,b=pose.transform.position
  if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.25 &&
    Math.cos(current.pose.yaw-current.pin.yaw)>Math.cos(.10)) return false
  mergeRecoveredTiles(parked.map,map,recoveryTransform(pose.views[0],aligned.views[0]),a)
  restoreParked(parked,next,aligned,now)
  fog.hold()
  return true
}

// The temporary map builds normally while we check the previous map at a
// lower rate. Try the original coordinates as well as the last known pose.
function reconnect(frame,pose,depth,now) {
  const parked=recovery
  const current=cameraOrigin(pose.transform)
  if(!parked || now<parked.nextCheck || !current) return false
  parked.nextCheck=now+.45
  if(!parked.candidates) {
    parked.candidates=[{space,matches:0}]
    for(const reading of observedAnchors(frame,pose.transform.position)) {
      const offset=roomOffset(reading.pose,reading.pin)
      parked.candidates.unshift({space:space.getOffsetReferenceSpace(
        new XRRigidTransform(offset.position,offset.orientation)),matches:0})
    }
    if(typeof XRRigidTransform==='function') {
      const offset=roomOffset(current,parked.reference)
      for(const [dx,dz] of [[0,0],[.26,0],[-.26,0],[0,.26],[0,-.26]]) {
        const position={...offset.position,x:offset.position.x+dx,z:offset.position.z+dz}
        parked.candidates.push({space:space.getOffsetReferenceSpace(
          new XRRigidTransform(position,offset.orientation)),matches:0})
      }
    }
  }
  const candidate=parked.candidates[parked.index%parked.candidates.length]
  const previousPose=frame.getViewerPose(candidate.space)
  const previousView=previousPose?.views[0]
  if(!previousView || previousPose.emulatedPosition) {
    parked.index++
    return false
  }
  const scan=depthFrame(previousView,depth)
  const previousEye=previousPose.transform.position
  if(!matchesRoom(parked.map,previousEye,scan.samples)) {
    candidate.matches=0
    parked.index++
    return false
  }
  if(++candidate.matches<3) return false

  mergeRecoveredTiles(parked.map,map,recoveryTransform(pose.views[0],previousView),previousEye)
  restoreParked(parked,candidate.space,previousPose,now)
  fog.observe(map,scan.samples,previousPose,now)
  return true
}

function restoreParked(parked,next,previousPose,now) {
  const previousEye=previousPose.transform.position
  useSpace(next)
  surveyFrom=rawRoom=renderedArea=null
  surveyed=false
  room={floor:{count:0},roof:{count:0}}
  floorTiles=[]
  tiles=[]
  if(parked===alignment) {
    rescue?.clear()
    launcher?.dispose()
    launcher=null
  }
  ar.dataset.mapSource=parked===alignment?'saved':'reconnected'
  map=parked.map
  origin=parked.origin
  recovery=null
  allowSave=true
  saveVersion=-1
  mappedVersion=surveyVersion=-1
  anchoredEye=new Vector3(previousEye.x,previousEye.y,previousEye.z)
  lastPose=cameraOrigin(previousPose.transform)
  lastPoseAt=now
  world.clearProgress()
  creatures.clear()
  encounter.actors=[]
  for(const portal of parked.portals) if(map.tiles.has(portal.key)) world.addPortal(portal)
  if(fire) {ammo++;fire=null}
  wall=null
  verifiedWall=null
  fresh=false
  lastSurvey=0
  lastDepth=0
  previousFrame=null
  map.breakTrail()
  motion.clear()
  stationarySlip=null
  updateControls()
}

function checkAlignment(frame,pose,now) {
  if(!alignment) return false
  const current=cameraOrigin(pose.transform)
  if(!alignment.space && current && typeof XRRigidTransform==='function') {
    const offset=roomOffset(current,alignment.origin)
    alignment.space=space.getOffsetReferenceSpace(new XRRigidTransform(offset.position,offset.orientation))
  }
  if(alignment.space && now-alignment.checked>(alignment.timedOut?1.2:.16)) {
    alignment.checked=now
    const alignedPose=frame.getViewerPose(alignment.space)
    const view=alignedPose?.views[0]
    let depth
    try { if(view) depth=frame.getDepthInformation(view) } catch {}
    if(depth) {
      const scan=depthFrame(view,depth)
      if(matchesRoom(alignment.map,alignedPose.transform.position,scan.samples)) alignment.matches++
      else alignment.matches=0
    }
    if(alignment.matches>=3) {
      restoreParked(alignment,alignment.space,alignedPose,now)
      alignment=null
      announce('Saved room restored. Look around to explore.',2)
      return true
    }
  }
  if(!alignment.timedOut && now>alignment.started+16) {
    alignment.timedOut=true
    announce('Keep exploring, or use Landmarks to line up your saved map.')
  }
  return false
}

const encounter=new Encounters(onEncounter)
let muted=false
try {muted=localStorage.getItem('room-muted')==='true'} catch {}
function setSound() {
  id('sound').setAttribute('aria-pressed',String(muted))
  id('sound').setAttribute('aria-label',muted?'Unmute sounds':'Mute sounds')
  audio.setLevels(0,muted?0:.43,active)
}
id('sound').addEventListener('click',()=>{
  muted=!muted
  try {localStorage.setItem('room-muted',String(muted))} catch {}
  setSound()
})
let creatures, rescue, rescued=0, inverseProjection, cameraWorld, previousFrame, fresh=false
const field=id('phaser'), hits=id('shield-hit'), scars=id('shield-scars'), tally=id('tag-count')
function onEncounter(type,actor,direction) {
  creatures.event(type,actor,eye,direction)
  let pan=0,distance=1
  if(actor && eye && look) {
    const dx=actor.x-eye.x,dz=actor.z-eye.z
    distance=Math.hypot(dx,dz)
    pan=soundPan(look,dx,dz)
  }
  encounterSound(audio,type,actor?.kind,type==='shot'?0:type==='hit'?pan*.45:pan,type==='shot'?0:distance)
  if(type==='bossRoar') {
    if(rescue) actor.hp=rescue.bossHealth
    announce('Portal guardian · keep aiming!')
  }
  if(type==='bossWound' && rescue) rescue.bossHealth=actor.hp
  if(type==='bossDefeated') rescue?.defeatBoss()
  if(type==='hit') {
    clearHit()
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    const peak=reduced?.30:.87
    hits.animate([{opacity:0},{opacity:peak,offset:.13},{opacity:peak*.46,offset:.38},{opacity:0}],
      {duration:630,easing:'ease-out'})
    scars.dataset.kind=actor.kind
    scars.style.setProperty('--impact-x',50+pan*22+'%')
    scars.style.setProperty('--impact-turn',(pan*18-12)+'deg')
    scars.animate([{opacity:0},{opacity:reduced?.42:.93,offset:.07},
      {opacity:reduced?.22:.62,offset:.37},{opacity:0}],{duration:2850,easing:'ease-out'})
    paintSpatter(pan,reduced)
    announce('Shield hit · keep zapping!')
  }
  if(type==='spawn' && actor.id===1) announce('Look near the floor. Tap a dinosaur to zap it.')
  if(type==='vapor' || type==='burnOut') {
    tally.textContent=encounter.score
    if(!actor.boss) announce(type==='vapor'?'Dinosaur zapped!':'Dinosaur burned!')
  }
}
function aimAt(pixel) {
  if(!pixel || !inverseProjection || !cameraWorld) return look
  const rect=field.getBoundingClientRect()
  const x=2*(pixel.clientX-rect.left)/rect.width-1,y=1-2*(pixel.clientY-rect.top)/rect.height
  const local=Vector3.TransformCoordinates(new Vector3(x,y,-1),inverseProjection)
  return Vector3.TransformNormal(local,cameraWorld).normalize()
}

function claimLauncher(dir) {
  if(!launcher || cameraOnly || !playableGround() || recovery) return false
  const delta=launcher.position.subtract(eye)
  const range=delta.length()
  if(Math.hypot(delta.x,delta.z)>.52 && !(dir && range<2.3 && range>.02 && Vector3.Dot(dir,delta)/range>.944)) return false
  launcher.dispose()
  launcher=null
  flameUnlocked=flameSelected=true
  audio.play('collect',{volume:.94})
  announce('Flamethrower ready. Hold the screen to fire.')
  updateControls()
  return true
}

function firePhaser(event) {
  if(!active || !landmarkPanel.hidden || cameraOnly || !tracking || !fresh || !eye) return
  const dir=aimAt(event?.detail?event:null)
  if(claimLauncher(dir) || (!recovery && rescue?.interact(eye,dir))) return
  if(!flameSelected) encounter.shoot(eye,dir,performance.now()/1000)
}

function paintSpatter(pan,reduced) {
  const ctx=spatter.getContext('2d')
  const cx=180+pan*82,cy=295
  ctx.clearRect(0,0,360,640)
  for(let i=0;i<34;i++) {
    const angle=Math.random()*Math.PI*2/3-1.05+(pan>0?0:Math.PI)
    const distance=19+Math.random()*155
    const radius=1+Math.random()**2*8
    const x=cx+Math.cos(angle)*distance, y=cy+Math.sin(angle)*distance*1.34
    ctx.fillStyle=['#7b091ddd','#b21426df','#dd2738e5','#5d0a23ce'][i%4]
    ctx.beginPath()
    ctx.ellipse(x,y,radius*(.75+distance*.006),radius,angle,0,Math.PI*2)
    ctx.fill()
    if(i%7===0) {
      ctx.lineWidth=Math.max(1,radius*.43)
      ctx.lineCap='round'
      ctx.strokeStyle=ctx.fillStyle
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-1,y+radius*3);ctx.stroke()
    }
  }
  spatter.animate([{opacity:0},{opacity:reduced?.47:.94,offset:.09},
    {opacity:reduced?.31:.73,offset:.36},{opacity:0}],{duration:3850,easing:'ease-out'})
}

function updateWeapon(now,dt,playing) {
  if(!playing) {trigger=null;return}
  if(rescued && !flameUnlocked && playableGround() && !recovery && !launcher) {
    const sites=[...encounter.routes.values()].filter(p=>{
      const d=Math.hypot(p.x-eye.x,p.z-eye.z)
      return d>.74 && d<2.05
    })
    sites.sort((a,b)=>scoreCrystal(b)-scoreCrystal(a))
    const site=sites[0]
    if(site) {
      launcher=creatures.launcher(new Vector3(site.x,site.y+.53,site.z))
      announce('Find the flamethrower reward in the mapped room.')
    }
  }
  if(launcher) {
    launcher.rotation.y=now*1.4
    claimLauncher()
  }
  if(!flameSelected || !trigger || !look) return
  const dir=aimAt(trigger.pixel)
  encounter.flame(eye,dir,dt)
  if(now>=nextFlame) {
    nextFlame=now+.041
    creatures.throwFlame(eye,dir)
  }
  if(now>=nextFlameSound) {
    nextFlameSound=now+.13
    encounterSound(audio,'flame',null,0,0)
  }
}

function clearHit() {
  for(const layer of [hits,scars,spatter]) for(const animation of layer.getAnimations()) animation.cancel()
}

function resetMap(reason='',keepRescue=false) {
  showLandmarks(false)
  noticeUntil=0
  ar.dataset.mapSource='local'
  immersive=false
  trigger=null
  launcher?.dispose()
  launcher=null
  nextFlame=nextFlameSound=guardianRetry=0
  mappedAt=0
  ar.dataset.world='false'
  world?.setImmersive(false)
  origin=null
  lastFusion=saveAt=terrainAt=0
  saveVersion=''
  rawRoom=surveyFrom=renderedArea=null
  surveyVersion=-1
  stationarySlip=null
  motion.clear()
  alignment=null
  encounter.reset()
  if(!keepRescue) rescue?.clear()
  if(rescue) rescue.round=rescued
  rescueLabel.hidden=true
  creatures?.clear()
  previousFrame=null
  fresh=false
  tracking=false
  field.disabled=true
  ar.dataset.armed='false'
  tally.textContent=0
  clearHit()
  map=new RoomMap()
  tiles=[]
  floorTiles=[]
  room={floor:{count:0},roof:{count:0}}
  eye=look=wall=viewPose=anchoredEye=null
  lastPose=null
  lastPoseAt=0
  fire=null
  surveyed=false
  previewMode=false
  verifiedWall=null
  ammo=0
  lastScan=lastSurvey=lastDepth=0
  heightBand=null
  nextCrystal=mappedVersion=-1
  fog.reset()
  state.textContent='Exploring the mist'
  ar.dataset.charges='false'
  ar.dataset.tracking='false'
  announce(reason)
}

function announce(text,hold=0) {
  const now=performance.now()/1000
  if((domOverlay || !active) && (hold || now>=noticeUntil)) {
    report.textContent=text
    noticeUntil=now+hold
  }
}

function updateControls() {
  const boss=encounter.actors.find(a=>a.boss)
  guardian.hidden=!boss || cameraOnly || !tracking || !!recovery
  if(boss) guardianHealth.value=boss.hp
  weapon.hidden=!flameUnlocked || cameraOnly
  weapon.textContent=flameSelected?'Flamethrower · hold':'Phaser · tap'
  weapon.setAttribute('aria-pressed',String(flameSelected))
  field.setAttribute('aria-label',flameSelected?'Hold to fire flamethrower':'Fire phaser')
  field.disabled=cameraOnly || !tracking || !fresh || !landmarkPanel.hidden
  ar.dataset.armed=String(encounter.enabled || surveyed)
  ar.dataset.rescue=String(worldMode && playableGround())
  ar.dataset.charges=String(surveyed)
  ar.dataset.lock=String(!field.disabled && encounter.enabled && !!autoAim(encounter.actors,eye,look))
  const locked=cameraOnly || !tracking || !fresh || !wall || !surveyed || fire || world.portals.length>=maximumOpenings
  const collectable=!cameraOnly && tracking && fresh && surveyed && !fire && world.crystalIndex(eye,look,true)>=0
  action.disabled=!(collectable || (ammo && !locked))
  const label=fire ? 'Fusing…' : collectable || !ammo ? 'Collect crystal' : 'Blast wall'
  if(action.textContent!==label) action.textContent=label
  exterior.disabled=!!locked || !ammo
  exterior.setAttribute('aria-pressed',String(previewMode))
  id('ammo-count').textContent=ammo
  ar.dataset.target=locked ? 'false' : 'true'
}

function capturePose(pose) {
  const p=pose.transform.position
  eye=new Vector3(p.x,p.y,p.z)
  cameraWorld=Matrix.FromArray(pose.transform.matrix)
  look=Vector3.TransformNormal(new Vector3(0,0,-1),cameraWorld).normalize()
}

function playableGround() { return !!(room.durable || room.playCells) }

function chooseCrystal(now) {
  if (!surveyed || !playableGround() || now<nextCrystal || ammo+world.crystals.length>=2 || fire ||
    world.portals.length>=maximumOpenings) return
  const choices=floorTiles.map(t=>tileCenter(t)).filter(p=>{
    const dx=p.x-eye.x,dz=p.z-eye.z,distance=Math.hypot(dx,dz)
    return (room.playCells??room.cells).has(Math.floor(p.x/TILE)+':'+Math.floor(p.z/TILE)) && distance>.75 && distance<2.5 &&
      !world.crystals.some(c=>Vector3.DistanceSquared(c.position,new Vector3(p.x,p.y+.66,p.z))<1.1)
  })
  if (!choices.length) { nextCrystal=now+.65; return }
  choices.sort((a,b)=>scoreCrystal(b)-scoreCrystal(a))
  const choice=choices[Math.floor(Math.random()*Math.min(5,choices.length))]
  world.addCrystal(new Vector3(choice.x,choice.y+.79,choice.z))
  nextCrystal=now+1
}

function scoreCrystal(p) {
  const dx=p.x-eye.x,dz=p.z-eye.z,distance=Math.hypot(dx,dz)
  return (dx*look.x+dz*look.z)/distance-Math.abs(distance-1.75)*.25
}

function status(now) {
  ar.dataset.tracking=String(tracking)
  let text='Exploring the mist'
  if(viewPose?.emulatedPosition && anchoredEye && tiles.length) text='Exploring'
  else if(!tracking) text='Finding your position…'
  else if(!lastDepth || now-lastDepth>1.6) text='Finding nearby surfaces…'
  else if(room.durable) text='Room mapped'
  else if(tiles.length) text='Exploring'
  if(state.textContent!==text) state.textContent=text
}

function rejectStationaryShift(frame,pose,now) {
  if(!lastPose || !map.changed || typeof XRRigidTransform!=='function') return false
  const p=pose.transform.position
  const jump=Math.hypot(p.x-lastPose.x,p.y-lastPose.y,p.z-lastPose.z)
  if(!stationarySlip) {
    if(jump<.38 || !motion.still(now) || !map.knownArea(lastPose)) return false
    const offset=new XRRigidTransform({x:p.x-lastPose.x,y:p.y-lastPose.y,z:p.z-lastPose.z})
    stationarySlip={space:space.getOffsetReferenceSpace(offset),until:now+1.05,next:0,matches:0}
  }
  const check=stationarySlip
  if(jump<.21) {
    stationarySlip=null
    return false
  }
  if(now>=check.until) {
    stationarySlip=null
    motion.clear()
    if(jump>.38) {
      recoverTracking()
      return true
    }
    return false
  }
  if(now>=check.next) {
    check.next=now+.18
    const aligned=frame.getViewerPose(check.space)
    let depth
    try {if(aligned?.views[0]) depth=frame.getDepthInformation(aligned.views[0])} catch {}
    if(depth && !aligned.emulatedPosition) {
      const scan=depthFrame(aligned.views[0],depth)
      if(matchesRoom(map,aligned.transform.position,scan.samples)) check.matches++
      else check.matches=0
      if(check.matches>=2) {
        useSpace(check.space)
        stationarySlip=null
        motion.clear()
      }
    }
  }
  // Keep rotation live while the position estimate is being checked.
  viewPose={transform:pose.transform,views:pose.views,emulatedPosition:true}
  capturePose(viewPose)
  eye=anchoredEye
  tracking=fresh=false
  trigger=null
  field.disabled=true
  map.breakTrail()
  return true
}

function onFrame(frame) {
  const now=performance.now()/1000
  const pose=frame.getViewerPose(space)
  const wasTracking=tracking
  const previousView=viewPose
  viewPose=manager.session.visibilityState==='visible'?pose:null
  tracking=!!viewPose && !viewPose.emulatedPosition
  if (!tracking) {
    if(wasTracking) {
      if(recovery) recovery.anchorCheck=null
      map.breakTrail()
      motion.clear()
      lastDepth=0
      verifiedWall=null
    }
    if(viewPose && anchoredEye && tiles.length) {
      capturePose(viewPose)
      eye=anchoredEye
      fog.hold()
    } else if(previousView) fog.reset()
    previousFrame=null
    trigger=null
    fresh=false
    field.disabled=true
    if(wasTracking || !!previousView!==!!viewPose || now-lastSurvey>.25) {
      lastSurvey=now
      updateControls()
      status(now)
    }
    return
  }
  if(applyLandmark(frame,pose,now) || reconnectFromAnchors(frame,pose,now) || checkAlignment(frame,pose,now) || (!alignment && rejectStationaryShift(frame,pose,now))) return
  capturePose(pose)
  const view=pose.views[0]
  const projection=Matrix.FromArray(view.projectionMatrix)
  inverseProjection=Matrix.Invert(projection)
  const clip=Matrix.FromArray(view.transform.inverse.matrix).multiply(projection)
  for(const a of encounter.actors) {
    const p=Vector3.TransformCoordinates(new Vector3(a.x,a.y+targetHeight(a),a.z),clip)
    a.inFrame=p.z>0 && p.z<1 && Math.abs(p.x)<1 && Math.abs(p.y)<1
  }
  const currentPose=cameraOrigin(pose.transform)
  if(!alignment && map.changed && lastPose && currentPose &&
    Math.hypot(lastPose.x-currentPose.x,lastPose.y-currentPose.y,lastPose.z-currentPose.z)>
      Math.max(1.5,Math.min(2.4,(now-lastPoseAt)*3))) {
    recoverTracking()
    return
  }
  anchoredEye=eye
  motion.observe(eye,now)
  if(!previousFrame || now-previousFrame>.45) map.breakTrail()
  map.recordWalk(eye)
  if(currentPose) {
    origin??=currentPose
    lastPose=currentPose
    lastPoseAt=now
  }
  let currentDepth=null, requestedDepth=false
  const moved=fog.outdated(pose,now)
  const localCell=Math.floor(eye.x/TILE)+':'+Math.floor(eye.z/TILE)
  const familiar=(immersive && !!map.knownArea(eye)) || !!room.playCells?.has(localCell)
  if (now-lastScan>(familiar?.27:.13) || (!familiar && moved && now-lastScan>.065)) {
    lastScan=now
    requestedDepth=true
    // Chrome exposes CPU depth on the frame. Browsers may temporarily return
    // null while ARCore initializes or recovers from low light or fast motion.
    let depth
    try { depth=frame.getDepthInformation(view) } catch {}
    if (depth) {
      if(recovery && reconnect(frame,pose,depth,now)) return
      const scan=depthFrame(view,depth)
      if (scan.samples.length>20) {
        let known=0
        for(const sample of scan.samples) if(map.sampleTile(sample,eye)?.confirmed) known++
        const knownRatio=known/scan.samples.length
        const interval=knownRatio>.82?(familiar?1.35:.55):.13
        if(now-lastFusion>=interval) {
          map.integrate(eye,scan.samples,scan.measure,familiar && knownRatio>.65)
          lastFusion=now
        }
        if(!immersive) fog.observe(map,scan.samples,pose,now)
        lastDepth=now
        currentDepth=scan
        for(const a of encounter.actors) {
          const seen=scan.measure({x:a.x,y:a.y+targetHeight(a),z:a.z})
          if(seen) a.hidden=seen.depth<seen.expected-.20
        }
        for (const portal of world.portals) {
          const observed=scan.measure(portal.center)
          portal.obstructed=!!observed && observed.depth<observed.expected-.26
        }
      }
    }
  }
  if(requestedDepth && !currentDepth && (moved || now-lastDepth>1.6)) {
    if(room.durable) fog.hold()
    else if(moved) fog.reset()
  }
  if (now-lastSurvey>.44) {
    lastSurvey=now
    const newEvidence=map.changed!==surveyVersion
    if(newEvidence) tiles=map.confirmed()
    if(tiles.length && (newEvidence || !surveyFrom || !rawRoom ||
      (rawRoom.sealed && !rawRoom.durable) || Vector3.DistanceSquared(eye,surveyFrom)>.075)) {
      surveyFrom=eye.clone()
      surveyVersion=map.changed
      rawRoom=map.survey(eye,tiles)
      map.rememberArea(rawRoom,eye)
      room=map.reuseArea(rawRoom,eye,tiles)
    }
    if(tiles.length) {
      encounter.survey(room,eye,tiles)
      // Only offer quests on measured floor connected to the player's feet.
      // Unknown cells and obstacles never qualify as item sites.
      const routes=encounter.routes
      const nearby=worldMode && eye.y-room.floor.y>=.80 && routes.size>=16 && [...routes.values()].some(p=>
        Math.hypot(p.x-eye.x,p.z-eye.z)<.85)
      room.playCells=nearby?routes:null
    }
    if ((room.durable || (room.playCells && room.walls?.size)) && !surveyed) {
      surveyed=true
      announce('Black crystals discovered. Aim at one and press Collect.')
    }
    floorTiles=room.floor.tiles ?? []
    let portalChanged=false
    for (const portal of world.portals.slice()) {
      if (!map.tiles.has(portal.key)) { world.removePortal(portal); portalChanged=true }
      else if (portal.kind==='unknown' && map.farSide(portal,portal.floorY,tiles)) { portal.kind='interior'; portalChanged=true }
    }
    const measuredBand=[room.floor.y,room.roof.y].map(y=>Math.round(y*10)).join(':')+':'+room.sealed
    const currentArea=map.knownArea(eye)
    const sceneryChanged=map.changed!==mappedVersion || measuredBand!==heightBand || currentArea!==renderedArea
    if(portalChanged || (sceneryChanged && (!familiar || now>=terrainAt))) {
      terrainAt=now+1.1
      renderedArea=currentArea
      world.rebuild(tiles,room)
      mappedVersion=map.changed
      heightBand=measuredBand
    }
    if(now>=saveAt) {
      saveAt=now+3
      saveMap()
    }
    chooseCrystal(now)
    status(now)
  }
  fresh=lastDepth>0 && now-lastDepth<1.6
  const dt=previousFrame===null?0:Math.min(.10,now-previousFrame)
  previousFrame=now
  // XR can still track motion when a depth image is temporarily unavailable.
  // A saved floor cell is enough to keep its inhabitants moving.
  const playing=(fresh || room.playCells?.has(localCell)) && !cameraOnly && landmarkPanel.hidden
  encounter.spawnMultiplier=rescued?2:1
  if(playing) encounter.step(dt,eye,look)
  updateWeapon(now,dt,playing)
  creatures.draw(encounter.actors,playing?dt:0,encounter.time,playing,playing && encounter.enabled)
  wall=surveyed && fresh ? map.wallTarget(eye,look,tiles) : null
  if (wall && world.portals.some(p=>tileInAperture(wall.tile,p))) wall=null
  if (currentDepth) {
    const viewDepth=wall ? currentDepth.measure(wall) : null
    verifiedWall=viewDepth && Math.abs(viewDepth.depth-viewDepth.expected)<=.32 ? wall.tile.key : null
  }
  if (wall?.tile.key!==verifiedWall) wall=null
  if (fire && now>=fire.at) {
    const {aperture}=fire
    fire=null
    // The tracked wall may have moved while the charge was fusing (e.g. a door).
    if (map.tiles.get(aperture.key)?.confirmed) {
      world.addPortal(aperture)
      audio.play('blast',{volume:.52})
      world.rebuild(tiles,room)
      announce(aperture.kind==='exterior' ? 'Meadow revealed' : aperture.kind==='interior' ?
        'Mapped space revealed' : 'Far side unscanned. Scan it through a real doorway.')
    } else {
      ammo++
      announce('That surface moved. Charge returned.')
    }
  }
  if (!cameraOnly && fresh && surveyed && world.collect(eye,look)) pickup()
  if(fresh) plantAnchor(frame,now)
  if(rescue) {
    rescue.update(dt,!cameraOnly && !recovery,playing,room,eye,look)
    if(playing && playableGround() && rescue.gemHeld && !rescue.bossDefeated && !recovery &&
      now>=guardianRetry && !encounter.actors.some(actor=>actor.boss)) {
      guardianRetry=now+.5
      encounter.spawn(eye,look,true)
    }
    const objective=rescue.progress()
    rescueLabel.hidden=!rescue.visible || !objective
    if(rescueLabel.textContent!==objective) rescueLabel.textContent=objective
  }
  updateControls()
}

function completeRescue() {
  clearHit()
  rescued++
  rescuedLabel.textContent=rescued
  encounter.reset()
  creatures.clear()
  tally.textContent=0
  world.clearProgress({keepGeometry:true})
  world.rebuild(tiles,room)
  ammo=0
  fire=null
  verifiedWall=wall=null
  previewMode=false
  nextCrystal=0
  announce('Rescued! A new hatchling and portal key are on their way.')
}

function pickup() {
  ammo++
  audio.play('collect',{volume:.64})
  announce('Charge collected. Aim at a mapped wall.')
}

function useCharge() {
  if (cameraOnly || !tracking || !fresh || !surveyed || !eye || fire) return
  if (world.collect(eye,look,true)) { pickup();updateControls();return }
  if (!ammo || !wall || world.portals.length>=maximumOpenings ||
    !room.floor.count) return
  const kind=previewMode ? 'exterior' : map.farSide(wall,room.floor.y,tiles) ? 'interior' : 'unknown'
  const bottom=room.floor.y+.72, top=room.roof.count?Math.min(room.roof.y-.15,room.floor.y+2.32):room.floor.y+2.32
  if (top-bottom<.65) return
  const aperture={x:wall.x,z:wall.z,nx:wall.nx,nz:wall.nz,bottom,top,width:1.34,
    floorY:room.floor.y,key:wall.tile.key,kind}
  fire={at:performance.now()/1000+.60,aperture}
  ammo--
  previewMode=false
  audio.play('fuse',{volume:.5})
  announce('Virtual charge placed')
  updateControls()
}

function restartSurvey(reason,keepRescue=false) {
  world.clearProgress()
  resetMap(reason,keepRescue)
  updateControls()
}

async function exit() {
  if (active && manager) await manager.exitXRAsync().catch(()=>{})
}

function cleanup() {
  saveMap()
  clearAnchors()
  recovery=null
  active=false
  manager?.onXRFrameObservable.remove(frameObserver)
  space?.removeEventListener('reset',onReset)
  engine?.stopRenderLoop()
  world.clearProgress()
  resetMap()
  audio.setLevels(0,0,false)
  setup.hidden=false
  ar.hidden=true
  canvas.hidden=true
  begin.disabled=false
  startButtons()
  message.textContent=saved?'Resume from your starting spot, or use Landmarks at a spot you saved.':'Start another expedition.'
}

function onReset(event) {
  if(event.transform?.inverse && !alignment) {
    useSpace(space.getOffsetReferenceSpace(event.transform.inverse))
    lastPose=null
    map.breakTrail()
    stationarySlip=null
    motion.clear()
    anchoredEye=null
    if(recovery) { recovery.candidates=null; recovery.index=0; recovery.anchorCheck=null }
    fog.reset()
    return
  }
  recoverTracking()
}

async function prepare() {
  let supported=false
  try { supported=await navigator.xr?.isSessionSupported('immersive-ar') } catch {}
  if (!supported) {
    message.textContent='Room Expedition needs an Android browser with WebXR AR and depth sensing. The 3D maze is available on this device.'
    begin.hidden=true
    return
  }
  try {
    engine=new Engine(canvas,true,{alpha:true,stencil:true,premultipliedAlpha:true})
    world=new RoomWorld(engine,{solid:worldMode})
    creatures=new EncounterView(world.scene)
    if(worldMode) rescue=new RoomRescue(world,audio,announce,completeRescue)
    helper=await WebXRExperienceHelper.CreateAsync(world.scene)
    if (!helper.camera || !helper.sessionManager) throw new Error('WebXR initialization failed')
    helper.camera.minZ=.03
    helper.camera.maxZ=120
    output=helper.sessionManager.getWebXRRenderTarget({canvasElement:canvas,
      canvasOptions:{alpha:true,depth:true,stencil:true,framebufferScaleFactor:.83}})
    begin.disabled=false
    startButtons()
    message.textContent=saved?'Resume from your starting spot, or use Landmarks at a spot you saved.':'Use a lit room. Move slowly and keep the phone in your hand.'
  } catch (error) {
    message.textContent='The AR renderer could not start on this device. You can play the 3D maze instead.'
    console.error(error)
  }
}

async function enter(restore=false) {
  if (!helper || active) return
  begin.disabled=true
  resume.disabled=true
  message.textContent='Opening camera and depth tracking…'
  audio.start({ambience:false})
  try {
    manager=await helper.enterXRAsync('immersive-ar','local',output,{
      requiredFeatures:['depth-sensing','dom-overlay'],
      optionalFeatures:worldMode?['anchors']:[],
      domOverlay:{root:ar},
      depthSensing:{usagePreference:['cpu-optimized'],dataFormatPreference:['float32','luminance-alpha','unsigned-short']}
    })
    active=true
    space=manager.referenceSpace
    space.addEventListener('reset',onReset)
    manager.onXRSessionEnded.addOnce(cleanup)
    domOverlay=!!manager.session.domOverlayState
    manager.session.addEventListener('select',()=>firePhaser())
    ar.hidden=false
    setup.hidden=true
    canvas.hidden=false
    world.clearProgress()
    rescued=0
    flameUnlocked=flameSelected=false
    rescuedLabel.textContent=0
    resetMap()
    allowSave=!restore
    if(restore && saved) {
      const previous=new RoomMap()
      previous.landmarks=readLandmarks(saved)
      previous.restore(saved.tiles)
      previous.restoreTrail(saved.trail)
      previous.restoreAreas(saved.areas)
      alignment={map:previous,origin:saved.origin,portals:[],space:null,matches:0,checked:-Infinity,started:performance.now()/1000}
      state.textContent='Finding your saved room'
      announce('Start from the same spot and face the same way. Hold the phone steady, then look around slowly.')
    } else announce('Look around. The world appears through the mist as you explore.')
    cameraOnly=false
    cameraButton.setAttribute('aria-pressed','false')
    ar.dataset.camera='false'
    setSound()
    world.scene.autoClear=true
    frameObserver=manager.onXRFrameObservable.add(onFrame)
    engine.runRenderLoop(()=>{
      if (!active) return
      setPresentation(performance.now()/1000)
      launcher?.setEnabled(playableGround() && !cameraOnly && !recovery)
      if(rescue?.root) {
        const showRescue=playableGround() && !cameraOnly && !recovery
        rescue.root.setEnabled(showRescue)
        rescueLabel.hidden=!showRescue || !rescue.progress()
      }
      const orientationOnly=viewPose?.emulatedPosition && anchoredEye
      const rigs=helper.camera.rigCameras
      for(const [i,rig] of rigs.entries()) {
        rig.layerMask=!cameraOnly && viewPose && (tracking || orientationOnly)?helper.camera.layerMask:0
        if(!orientationOnly) continue
        // Retain each view’s XR rotation and eye offset around the last
        // reliable position so the emulated position cannot slide the map.
        const estimated=viewPose.transform.position
        const renderTransform=viewPose.views[i]?.transform??viewPose.transform
        const renderEye=renderTransform.position
        Quaternion.FromRotationMatrixToRef(Matrix.FromArray(renderTransform.matrix),rig.rotationQuaternion)
        rig.position.set(anchoredEye.x+renderEye.x-estimated.x,
          anchoredEye.y+renderEye.y-estimated.y,anchoredEye.z+renderEye.z-estimated.z)
        rig.getViewMatrix(true)
      }
      world.tick(performance.now()/1000,!cameraOnly && (tracking || orientationOnly)?eye:null,look)
      world.scene.render()
    })
  } catch (error) {
    message.textContent='Could not start AR with camera depth. Check camera permission, Google Play Services for AR, and your device’s Depth support.'
    begin.disabled=false
    resume.disabled=false
    console.info('Room Expedition session request:',error)
  }
}

begin.addEventListener('click',()=>enter())
resume.addEventListener('click',()=>enter(true))
field.addEventListener('click',firePhaser)
field.addEventListener('contextmenu',event=>{if(flameSelected) event.preventDefault()})
field.addEventListener('pointerdown',event=>{
  if(!flameSelected || field.disabled || event.button!==0 || trigger) return
  trigger={pointer:event.pointerId,pixel:event}
  field.setPointerCapture(event.pointerId)
})
field.addEventListener('pointermove',event=>{
  if(trigger?.pointer===event.pointerId) trigger.pixel=event
})
for(const event of ['pointerup','pointercancel','lostpointercapture']) {
  field.addEventListener(event,e=>{if(trigger?.pointer===e.pointerId) trigger=null})
}
field.addEventListener('keydown',event=>{
  if(event.code==='Space' && flameSelected && !field.disabled) {
    event.preventDefault()
    trigger??={pointer:null,pixel:null}
  }
})
field.addEventListener('keyup',event=>{
  if(event.code==='Space' && trigger?.pointer===null) trigger=null
})
field.addEventListener('blur',()=>{if(trigger?.pointer===null) trigger=null})
action.addEventListener('click',useCharge)
exterior.addEventListener('click',()=>{
  previewMode=!previewMode
  announce(previewMode ? 'Meadow view selected for the next wall blast.' : 'Use the scanned view behind the wall.')
  updateControls()
})
id('end-room').addEventListener('click',exit)
id('rescan').addEventListener('click',()=>{clearAnchors();recovery=null;allowSave=true;restartSurvey('Starting fresh in the mist.')})
ar.addEventListener('beforexrselect',event=>{ if (event.target.closest?.('button, #landmark-panel')) event.preventDefault() })
window.addEventListener('pagehide',()=>{if(active) saveMap();exit()})
prepare()
