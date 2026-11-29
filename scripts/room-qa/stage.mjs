import { renderSounds } from './audio.mjs'
window.renderSounds=renderSounds
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Color4 } from '@babylonjs/core/Maths/math.color.js'
import { Encounters, floorRoutes, targetHeight } from '../../site/3d/room/encounters.mjs'
import { RoomRescue } from '../../site/3d/room/room-rescue.mjs'
import { RoomMap, surfaceSample, TILE } from '../../site/3d/room/room-map.mjs'
import { RoomWorld } from '../../site/3d/room/room-world.mjs'
import { EncounterView } from '../../site/3d/room/encounter-view.mjs'

const canvas=document.querySelector('canvas')
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true})
const world=new RoomWorld(engine), scene=world.scene, camera=scene.activeCamera
scene.clearColor=new Color4(.29,.34,.31,1)
const view=new EncounterView(scene),tiles=[]
for(let u=-12;u<12;u++) for(let v=-12;v<12;v++) tiles.push({kind:'floor',u,v,plane:0})
for(let u=-12;u<12;u++) for(let v=0;v<12;v++) tiles.push({kind:'wall',u,v,nx:0,nz:1,plane:2.06})
world.rebuild(tiles,{floor:{count:1,y:0},roof:{count:1,y:2.7}})
const eye=new Vector3(0,1.35,-.85),look=new Vector3(0,-.54,.84)
const base=(id,kind,x,z)=>({id,kind,x,z,y:0,floor:0,age:.55,duration:1,state:'roam',travel:.195,yaw:2.55,
  entry:{x,z:2.06,nx:0,nz:1,key:'stage'}})
window.renderPose=async name=>{
  view.clear()
  if(name==='furnished-room' || name.startsWith('rescue-')) {
    const furnished=new RoomWorld(engine,{solid:true}), map=new RoomMap()
    const eye=new Vector3(0,1.65,-1.7)
    const hits=new Map()
    function patch(x,y,z,normal) {
      const tile=surfaceSample({x,y,z},normal,eye)
      hits.set(tile.key,tile)
    }
    for(let u=-10;u<=10;u++) for(let v=-9;v<=11;v++) {
      patch((u+.5)*TILE,0,(v+.5)*TILE,Vector3.Up())
      patch((u+.5)*TILE,2.55,(v+.5)*TILE,Vector3.Up())
    }
    for(let u=-10;u<=10;u++) for(let j=0;j<10;j++) {
      patch((u+.5)*TILE,(j+.5)*TILE,2.65,Vector3.Forward())
      patch(-2.60,(j+.5)*TILE,(u+.5)*TILE,Vector3.Right())
      patch(2.60,(j+.5)*TILE,(u+.5)*TILE,Vector3.Right())
      patch((u+.5)*TILE,(j+.5)*TILE,-2.10,Vector3.Forward())
    }
    for(let u=-8;u<-4;u++) for(let v=2;v<9;v++)
      patch((u+.5)*TILE,.94,(v+.5)*TILE,Vector3.Up())
    for(let u=2;u<5;u++) for(let v=3;v<6;v++)
      patch((u+.5)*TILE,.57,(v+.5)*TILE,Vector3.Up())
    map.restore([...hits.values()])
    let room
    for(let i=0;i<3;i++) room=map.survey(eye)
    if(!room.props.size) throw new Error('Furniture fixture made no props')
    furnished.rebuild(map.confirmed(),room)
    furnished.setImmersive(true)
    const cam=furnished.scene.activeCamera
    cam.position.copyFrom(eye)
    cam.fov=1.3
    cam.setTarget(new Vector3(0,.16,1.65))
    if(name.startsWith('rescue-')) {
      let finishes=0, meals=0
      const audio={play(kind){if(kind==='forage') meals++},hatchlingCall(){}}
      const quest=new RoomRescue(furnished,audio,()=>{},()=>finishes++)
      const look=new Vector3(0,-.3,1).normalize()
      const tick=(pos,frames=1)=>{for(let i=0;i<frames;i++) quest.update(.05,true,true,room,pos,look)}
      const above=p=>new Vector3(p.x,p.y+1.5,p.z)
      quest.update(.05,false,true,room,eye,look)
      if(quest.root) throw new Error('Rescue spawned outside mapped view')
      tick(eye)
      if(!quest.baby || !quest.gem || !quest.gate || !quest.food.length) throw new Error('Missing verified rescue sites')
      if(quest.gate.light.isEnabled()) throw new Error('Gate opened before the key')
      const a=quest.baby
      const food=quest.food.slice().sort((l,r)=>Math.hypot(l.x-a.x,l.z-a.z)-Math.hypot(r.x-a.x,r.z-a.z))[0]
      const cameraAt=(p,close=false)=>{
        const views=[...floorRoutes(room,p).values()].filter(v=>v.steps>=2 && v.steps<=7)
        const cost=v=>Math.abs(Math.hypot(v.x-p.x,v.z-p.z)-(close?.78:1.28))
          +Math.abs(v.x-p.x)*.19 + (v.z>p.z?.18:0)
          +(name==='rescue-meal' && (v.x-quest.gate.x)*(p.x-quest.gate.x)
          +(v.z-quest.gate.z)*(p.z-quest.gate.z)<0?3:0)
        const from=views.sort((a,b)=>cost(a)-cost(b))[0]??eye
        cam.position.set(from.x,p.y+(close?.61:1.13),from.z)
        cam.setTarget(new Vector3(p.x,p.y+(close?.25:.57),p.z))
      }
      if(name==='rescue-key') cameraAt(quest.gem)
      else {
        tick(above(a))
        if(!a.following) throw new Error('The hatchling did not follow')
        for(let i=0;i<160 && !meals;i++) tick(above(food))
        if(!meals || quest.food.includes(food)) throw new Error('The hatchling did not eat')
        if(name==='rescue-meal') cameraAt(a,true)
        else {
          const gate=quest.gate
          tick(above(gate),100)
          if(finishes || quest.finishedAt) throw new Error('Rescued without the key')
          tick(above(quest.gem))
          if(!quest.gemHeld || gate.light.isEnabled()) throw new Error('The key bypassed the guardian')
          const enemies=new Encounters(type=>{if(type==='bossDefeated') quest.defeatBoss()},()=>.37)
          const origin=above(quest.gem)
          enemies.survey(room,origin,map.confirmed())
          if(!enemies.spawn(origin,look,true)) throw new Error('Guardian could not spawn')
          const boss=enemies.actors[0]
          const aim=new Vector3(boss.x-origin.x,boss.y+targetHeight(boss)-origin.y,boss.z-origin.z).normalize()
          boss.visible=true
          boss.state='stalk'
          for(let i=0;i<5;i++) enemies.shoot(origin,aim,i*.3)
          if(gate.light.isEnabled()) throw new Error('Guardian fell too early')
          enemies.shoot(origin,aim,1.5)
          if(!gate.light.isEnabled()) throw new Error('Defeating the guardian did not open the portal')
          if(name==='rescue-gate') cameraAt(gate)
          else {
            tick(above(gate),180)
            if(finishes!==1 || quest.round!==1) throw new Error('The hatchling did not complete the rescue')
            tick(above(gate),80)
            if(!quest.baby || quest.baby.kind===a.kind || quest.gemHeld) throw new Error('The next rescue did not reset')
            if(map.confirmed().length!==hits.size) throw new Error('Rescue changed the map')
            cameraAt(quest.baby,true)
          }
        }
      }
    }
    furnished.scene.render()
    await furnished.scene.whenReadyAsync()
    furnished.scene.render()
    const count=furnished.scene.getActiveMeshes().length
    furnished.dispose()
    return {meshes:count,propGroups:room.props.size}
  }
  let seed=39451
  Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const a=base(1,'raptor',.44,.86), b=base(2,'domer',-.42,1.42)
  const ground=name.startsWith('ground-')
  const actors=ground?[a]:[a,b]
  camera.fov=1.08
  camera.position.copyFrom(eye)
  camera.setTarget(new Vector3(0,.27,1))
  if(name==='side') {camera.position.set(1.23,.75,-.43);camera.setTarget(new Vector3(0,.30,1.1))}
  if(name==='warning') {a.x=.12;a.z=.29;a.state='warn';a.age=.84;b.state='breach'}
  if(name==='leap' || name==='vapor') {a.x=.12;a.z=.24;a.y=.74;a.state='lunge';a.age=.46}
  if(name==='ram') {b.x=-.18;b.y=.15;b.z=.36;b.age=.43;b.state='lunge';b.yaw=2.9;camera.setTarget(new Vector3(-.10,.35,.42))}
  if(name==='warning') camera.setTarget(new Vector3(.10,.22,.37))
  if(name==='leap' || name==='vapor') camera.setTarget(new Vector3(.11,.91,.30))
  if(name==='breach') {
    a.x=1.4;b.x=-.58;b.entry.x=-.83;b.z=1.62
    camera.position.set(-1.15,.61,.43);camera.setTarget(new Vector3(-.57,.26,1.87))
  }
  if(ground) {
    a.entry={x:a.x,z:a.z,surface:'floor'}
    a.age=name==='ground-crack'?.12:name==='ground-emerge'?.65:1
    a.state=name==='ground-debris'?'roam':'breach'
    camera.position.set(1.06,1.19,-.32)
    camera.setTarget(new Vector3(a.x,.13,a.z))
  }
  if(name==='guardian') b.boss=true
  for(const d of actors) view.event('spawn',d)
  if(ground) view.event('crack',a)
  if(name==='ground-debris') view.event('break',a)
  if(name==='warning' || name==='breach') view.event('crack',b)
  if(name==='breach') {b.state='stalk';view.event('break',b)}
  if(name==='guardian') {
    b.boss=true;b.state='warn';b.age=.72
    camera.setTarget(new Vector3(b.x,.55,b.z))
  }
  if(name==='burning') {a.burnTime=.7;camera.setTarget(new Vector3(a.x,.40,a.z))}
  if(name==='flamethrower') {
    const item=view.launcher(new Vector3(-.52,.51,.88))
    item.rotation.y=-.63
    camera.setTarget(new Vector3(-.10,.38,.88))
    view.throwFlame(eye,new Vector3(.14,-.48,.86).normalize())
  }
  if(name==='vapor') {
    view.draw(actors,0,1,true)
    view.event('shot',a,eye,look)
    view.event('vapor',a)
    view.event('remove',a)
  }
  for(let i=0;i<(name==='breach'||ground?15:5);i++) view.draw(actors,.013,1+i*.013,true)
  scene.render()
  await scene.whenReadyAsync()
  const before=engine._drawCalls.current
  scene.render()
  return {meshes:scene.getActiveMeshes().length,draws:engine._drawCalls.current-before}
}
