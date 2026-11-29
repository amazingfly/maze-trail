import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js'
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Hatchling } from '../hatchling.mjs'
import { advanceGaitClock, callHatchling, voiceEnvelope } from '../hatchling-play.mjs'
import { floorRoutes } from './encounters.mjs'
import { TILE } from './room-map.mjs'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const key=p=>Math.floor(p.x/TILE)+':'+Math.floor(p.z/TILE)
const species=['trike','stego','longneck','anky','rex']

function newMaterial(scene,name,tint,glow=0) {
  const mat=new StandardMaterial(name,scene)
  mat.diffuseColor=Color3.FromHexString(tint)
  mat.emissiveColor=mat.diffuseColor.scale(glow)
  mat.backFaceCulling=false
  return mat
}

export function rescueSites(room,eye,look,round) {
  if(!room.durable && !room.playCells) return null
  const candidates=[...floorRoutes(room,eye).values()].filter(p=>distance(p,eye)>.72 && distance(p,eye)<4.2)
  const clearance=p=>[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
    .filter(([u,v])=>{
      const k=(p.u+u)+':'+(p.v+v)
      return (room.playCells??room.cells).has(k) && !room.barrier?.has(k) && !room.obstacles?.has(k)
    }).length
  const score=p=>((p.x-eye.x)*look.x+(p.z-eye.z)*look.z)/distance(p,eye)-Math.abs(distance(p,eye)-1.5)*.42
  const front=candidates.sort((a,b)=>score(b)-score(a))
  // Try several starting spots before deferring a quest in a small patch.
  for(let i=0;i<Math.min(front.length,16);i++) {
    const baby=front[(i+round)%Math.min(front.length,16)]
    const gem=candidates.filter(p=>distance(p,baby)>.72).sort((a,b)=>.40*(clearance(b)-clearance(a))+distance(b,baby)-distance(a,baby))[0]
    if(!gem) continue
    const gate=candidates.filter(p=>distance(p,baby)>.72 && distance(p,gem)>.72)
      .sort((a,b)=>.25*(clearance(b)-clearance(a))+distance(a,eye)-distance(b,eye))[0]
    if(gate) return {baby,gem,gate,candidates}
  }
  return null
}

export class RoomRescue {
  constructor(world,audio,notify,finish) {
    this.world=world
    this.scene=world.scene
    this.audio=audio
    this.notify=notify
    this.finish=finish
    this.gold=newMaterial(this.scene,'portal amber','#f6c55a',.4)
    this.gemMat=newMaterial(this.scene,'turquoise portal key','#45ffe8',.59)
    this.gemMat.specularColor=Color3.White()
    this.gemMat.specularPower=92
    this.stone=newMaterial(this.scene,'weathered gate base','#63746b')
    this.water=newMaterial(this.scene,'portal light','#389ed3',.65)
    this.water.alpha=.74
    this.leaf=newMaterial(this.scene,'edible leaves','#72ae3b')
    this.berry=newMaterial(this.scene,'jungle berries','#ed8733',.14)
    this.round=0
    this.clear()
  }

  clear() {
    this.baby?.model.root.dispose(false,true)
    this.root?.dispose()
    this.root=null
    this.baby=this.gem=this.gate=null
    this.food=[]
    this.route=null
    this.routeKey=null
    this.routeAt=0
    this.gemHeld=false
    this.bossDefeated=false
    this.bossHealth=6
    this.finishedAt=0
    this.time=0
    this.visible=false
  }

  start(sites) {
    this.root=new TransformNode('hatchling rescue',this.scene)
    const {baby,gem,gate,candidates}=sites
    const kind=species[this.round%species.length]
    const model=new Hatchling(this.scene,kind,893+this.round*47)
    model.root.parent=this.root
    this.baby={x:baby.x,y:baby.y,z:baby.z,yaw:0,kind,model,gait:0,following:false,meal:null,until:0}
    const gemRoot=new TransformNode('portal key',this.scene)
    gemRoot.parent=this.root
    const prism=CreateCylinder('turquoise hexagonal prism',{height:.34,diameter:.31,tessellation:6},this.scene)
    prism.parent=gemRoot
    prism.material=this.gemMat
    for(const side of [-1,1]) {
      const tip=CreateCylinder('portal key point',{height:.14,diameterTop:side===1?0:.31,
        diameterBottom:side===1?.31:0,tessellation:6},this.scene)
      tip.parent=gemRoot
      tip.position.y=side*.24
      tip.material=this.gemMat
    }
    const halo=CreateTorus('gold setting',{diameter:.46,thickness:.025,tessellation:24},this.scene)
    halo.parent=gemRoot
    halo.rotation.x=.25
    halo.material=this.gold
    this.gem={...gem,mesh:gemRoot}
    const gateRoot=new TransformNode('rescue gate',this.scene)
    gateRoot.parent=this.root
    gateRoot.position.set(gate.x,gate.y+.72,gate.z)
    gateRoot.rotation.y=Math.atan2(baby.x-gate.x,baby.z-gate.z)
    const arch=CreateTorus('rescue ring',{diameter:1.14,thickness:.084,tessellation:30},this.scene)
    arch.parent=gateRoot
    arch.rotation.x=Math.PI/2
    arch.scaling.x=.77
    arch.material=this.gold
    const base=CreateCylinder('gate footing',{height:.21,diameterBottom:.65,diameterTop:.51,tessellation:7},this.scene)
    base.parent=gateRoot
    base.position.y=-.62
    base.scaling.z=.62
    base.material=this.stone
    const light=CreateDisc('rescue portal',{radius:.515,tessellation:28},this.scene)
    light.scaling.x=.77
    light.parent=gateRoot
    light.material=this.water
    light.setEnabled(false)
    this.gate={...gate,light}
    for(const p of candidates) {
      if(this.food.length>=2) break
      if(distance(p,baby)<.57 || distance(p,gem)<.60 || distance(p,gate)<.57 ||
        this.food.some(item=>distance(item,p)<1)) continue
      const mesh=new TransformNode('berry patch',this.scene)
      mesh.position.set(p.x,p.y+.10,p.z)
      mesh.parent=this.root
      for(let i=0;i<5;i++) {
        const leaf=CreateIcoSphere('berry leaf',{radius:.075,subdivisions:1},this.scene)
        leaf.parent=mesh
        leaf.position.set(Math.cos(i*1.25)*.085,-.05,Math.sin(i*1.25)*.085)
        leaf.scaling.set(1.8,.28,.66)
        leaf.rotation.y=i*1.25
        leaf.material=this.leaf
        if(i<3) {
          const berry=CreateIcoSphere('ripe berry',{radius:.044,subdivisions:1},this.scene)
          berry.parent=mesh
          berry.position.set(Math.cos(i*2.1)*.057,0,Math.sin(i*2.1)*.057)
          berry.material=this.berry
        }
      }
      this.food.push({...p,mesh})
    }
    this.notify('Find the hatchling and the turquoise portal key.')
  }

  progress() {
    if(!this.baby) return ''
    if(this.finishedAt) return 'Hatchling rescued!'
    if(this.gemHeld && !this.bossDefeated) return 'Defeat the portal guardian'
    if(!this.baby.following) return this.gemHeld?'Find the hatchling':'Find the hatchling and key'
    return this.gemHeld?'Lead the hatchling to the gate':'Find the turquoise key'
  }

  interact(eye,look) {
    if(!this.visible || !this.baby || this.finishedAt) return false
    const canReach=(item,height)=>{
      const steps=Math.ceil(distance(item,eye)/.12)
      for(let i=1;i<steps;i++) {
        const t=i/steps,k=key({x:eye.x+(item.x-eye.x)*t,z:eye.z+(item.z-eye.z)*t})
        if(this.room.barrier?.has(k) || this.room.obstacles?.has(k)) return false
      }
      if(distance(item,eye)<.56 && Math.abs(eye.y-item.y)<2.15) return true
      if(!look) return false
      const delta=new Vector3(item.x-eye.x,item.y+height-eye.y,item.z-eye.z)
      const range=delta.length()
      return range>.05 && range<2.7 && Vector3.Dot(delta,look)/range>.952
    }
    const a=this.baby
    if(!a.following && canReach(a,.32)) {
      a.following=true
      this.call(eye,look)
      this.notify('The hatchling is following you.')
      return true
    }
    if(!this.gemHeld && canReach(this.gem,.62)) {
      this.gemHeld=true
      this.world.burst(this.gem.mesh.position,15,1.3,performance.now()/1000)
      this.gem.mesh.setEnabled(false)
      this.audio.play('collect',{volume:.78})
      this.notify('The portal key woke a guardian!')
      return true
    }
    return false
  }

  defeatBoss() {
    if(!this.gemHeld || this.bossDefeated) return
    this.bossDefeated=true
    this.gate.light.setEnabled(true)
    this.notify('Portal open. Lead the hatchling through.')
  }

  call(eye,look) {
    callHatchling(this.baby,{x:eye.x,z:eye.z,yaw:look?Math.atan2(look.x,look.z):0},this.time,this.audio)
  }

  update(dt,show,playing,room,eye,look) {
    this.room=room
    this.visible=!!show && !!(room.durable || room.playCells)
    this.root?.setEnabled(this.visible)
    if(!this.visible || !playing) return
    this.time+=dt
    if(!this.root) {
      if(this.time<this.routeAt) return
      this.routeAt=this.time+.55
      const sites=rescueSites(room,eye,look,this.round)
      if(!sites) return
      this.start(sites)
    }
    const {baby,gem,gate}=this
    gem.mesh.position.set(gem.x,gem.y+.65+Math.sin(this.time*3)*.055,gem.z)
    gem.mesh.rotation.y=this.time*1.3
    gate.light.scaling.y=1+Math.sin(this.time*3.5)*.035
    if(this.finishedAt) {
      if(this.time>=this.finishedAt) {
        this.round++
        this.clear()
        this.routeAt=2
        this.finish()
      }
      return
    }
    this.interact(eye)
    if(baby.following && this.bossDefeated && distance(eye,gate)<.62 && distance(baby,gate)<1.08) {
      this.finishedAt=this.time+1.1
      baby.model.root.setEnabled(false)
      this.world.burst(new Vector3(gate.x,gate.y+.5,gate.z),25,1.9,performance.now()/1000)
      this.audio.play('collect',{volume:1})
      this.notify('Hatchling rescued!')
      return
    }
    this.follow(dt,room,eye,look)
  }

  follow(dt,room,eye,look) {
    const a=this.baby
    if(a.until && a.meal && !a.meal.eaten && a.until-this.time<.64) {
      const food=a.meal
      food.eaten=true
      this.food=this.food.filter(item=>food!==item)
      food.mesh.dispose()
      this.audio.play('forage',{volume:.65})
    }
    const finishMeal=a.meal && a.until && (this.time>=a.until || distance(eye,a)>2.8)
    if(finishMeal) {a.meal=null;a.until=0;this.routeAt=0}
    const eating=!!a.until
    let speed=0
    if(a.following && !eating) {
      a.meal=this.food.find(food=>distance(food,a)<1.4 && distance(food,eye)<2.25)??null
      const target=a.meal??eye
      const routeKey=key(target)
      if(this.time>=this.routeAt || routeKey!==this.routeKey) {
        this.route=floorRoutes(room,target)
        this.routeKey=routeKey
        this.routeAt=this.time+.27
      }
      const range=distance(a,target)
      const gap=a.meal?.18:.73
      if(range>gap) {
        const route=this.route
        const steps=Math.ceil(range/.10)
        let direct=range<2.9
        for(let i=1;direct && i<=steps;i++) direct=route?.has(key({
          x:a.x+(target.x-a.x)*i/steps,z:a.z+(target.z-a.z)*i/steps
        }))
        const node=route?.get(key(a))
        const next=direct?target:node?.next
        if(next) {
          const dx=next.x-a.x,dz=next.z-a.z,len=Math.hypot(dx,dz)
          const step=Math.min(len,dt*(a.meal?.52:Math.min(1.2,.44+range*.32)))
          if(len>.01) {
            a.x+=dx/len*step;a.z+=dz/len*step
            a.y=node?.y??room.floor.y
            a.yaw=Math.atan2(dx,dz)
            speed=step/Math.max(dt,.001)
          }
        }
      } else if(a.meal) {
        const food=a.meal
        a.yaw=Math.atan2(food.x-a.x,food.z-a.z)
        a.until=this.time+1.05
      }
    } else if(!a.following && this.time%5<dt) this.call(eye,look)
    const pose=a.model.root
    pose.position.set(a.x,a.y,a.z)
    pose.rotation.y=a.yaw
    const walk=Math.min(1,speed*1.16)
    a.gait=advanceGaitClock(a.kind,false,a.gait,speed,walk,0,dt)
    a.model.pose(this.time,{walk,gaitTime:a.gait,action:a.until?'feed':'',
      progress:a.until?1-(a.until-this.time)/1.05:0,voice:voiceEnvelope(a.call,this.time)})
  }
}
