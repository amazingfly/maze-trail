import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js'
import { chests as demoChests, gems as demoGems, portal as demoPortal } from './treasure.mjs'

export function createTreasureView(scene,material,camera,book) {
  const {chests,gems,portal}=book??{chests:demoChests,gems:demoGems,portal:demoPortal}
  const gold=material('treasure gold','#f8c679',.29)
  const wood=material('lacquered chest','#6b4579',.14)
  const aqua=material('tide sapphire','#45eaff',.55)
  const pearl=material('portal pearl','#fff3cc',.65)
  const locked=material('sleeping pearl gate','#6d7592',.07)
  const active=material('open pearl gate','#71f8ff',.75)
  const light=material('treasure beam','#77f4ff',.45)
  light.alpha=.46
  function add(mesh,parent,mat,x,y,z) {
    mesh.parent=parent
    mesh.material=mat
    mesh.position.set(x,y,z)
    mesh.isPickable=false
    return mesh
  }
  function box(name,parent,mat,x,y,z,width,height,depth) {
    return add(CreateBox(name,{width,height,depth},scene),parent,mat,x,y,z)
  }
  function oval(name,parent,mat,x,y,z,sx,sy,sz) {
    const mesh=add(CreateSphere(name,{diameter:2,segments:12},scene),parent,mat,x,y,z)
    mesh.scaling.set(sx,sy,sz)
    return mesh
  }
  function crystal(name,parent,mat,x,y,z,size) {
    const mesh=add(CreateIcoSphere(name,{radius:size,subdivisions:1,flat:true},scene),parent,mat,x,y,z)
    mesh.scaling.y=1.42
    return mesh
  }

  const tideGems=gems.map((spot,i)=>{
    const root=new TransformNode('tide sapphire '+(i+1),scene)
    crystal('tide sapphire',root,aqua,0,0,0,.21)
    const ring=add(CreateTorus('sapphire glint',{diameter:.61,thickness:.024,tessellation:20},scene),root,pearl,0,0,0)
    ring.rotation.z=.42
    return {root,spot}
  })
  function trident(parent,scale) {
    const root=new TransformNode('prism trident',scene)
    root.parent=parent
    root.scaling.setAll(scale)
    box('gold shaft',root,gold,0,0,0,.038,.79,.041)
    box('prongs',root,gold,0,.32,0,.29,.046,.05)
    for(const x of [-.128,0,.128]) {
      box('fork',root,gold,x,.405,0,.034,.23,.04)
      crystal('aqua fork tip',root,aqua,x,.525,0,.037)
    }
    return root
  }
  const chestViews=chests.map(spot=>{
    const root=new TransformNode(spot.kind+' chest',scene)
    root.position.set(spot.x,.02,spot.z)
    // The dead end chest faces back down its corridor.
    root.rotation.y=spot.kind==='trident'?Math.PI*1.5:Math.PI
    box('chest base',root,wood,0,.19,0,.62,.34,.43)
    const lid=new TransformNode('hinged lid',scene)
    lid.parent=root
    lid.position.set(0,.37,-.20)
    box('lid',lid,wood,0,.057,.20,.65,.135,.45)
    for(const x of [-.221,.221]) {
      box('gold trim',lid,gold,x,.126,.20,.048,.014,.46)
      box('gold band',root,gold,x,.185,.22,.045,.34,.02)
    }
    box('clasp',lid,gold,0,.017,.434,.095,.14,.023)
    const reward=spot.kind==='trident'?trident(root,.52):crystal('portal gem',root,pearl,0,.62,0,.175)
    reward.position.y=.62
    return {lid,reward,openedAt:null}
  })

  const gate=add(CreateTorus('pearl gate',{diameter:1.35,thickness:.12,tessellation:36},scene),
    null,locked,portal.x,portal.y,portal.z)
  gate.rotation.set(Math.PI/2,book?.portalYaw??0,0)
  const key=crystal('pearl gate light',null,active,portal.x,portal.y,portal.z,.22)
  const portalGlow=oval('portal inside',null,light,portal.x,portal.y,portal.z,.55,.55,.055)
  portalGlow.rotation.y=book?.portalYaw??0
  const held=trident(camera,.52)
  held.position.set(.37,-.30,.73)
  held.rotation.set(.38,0,-.25)
  const rainbow=['#ff638b','#ff9a4c','#ffe567','#68f29d','#5de8ff','#9892ff','#f59eff']
  const beam=rainbow.map((color,i)=>{
    const mat=material('prism color '+i,color,.9)
    const mesh=add(CreateCylinder('rainbow beam',{height:1,diameter:.044,tessellation:7},scene),null,mat,0,0,0)
    mesh.rotationQuaternion=Quaternion.Identity()
    const spark=crystal('prism spark',null,mat,0,0,0,.044)
    return {mesh,spark}
  })
  const lureRoot=new TransformNode('rainbow lure',scene)
  const ripples=rainbow.map((_,i)=>{
    const mat=beam[i].mesh.material
    return add(CreateTorus('lure ripple',{diameter:1,thickness:.023,tessellation:38},scene),lureRoot,mat,0,0,0)
  })
  const motes=Array.from({length:12},(_,i)=>
    crystal('lure mote',lureRoot,beam[i%rainbow.length].mesh.material,0,0,0,.035+(i%3)*.01)
  )
  const dolphin=new TransformNode('guide dolphin',scene)
  const blue=material('dolphin back','#4188b2',.14)
  const belly=material('dolphin belly','#c1e9f4',.19)
  const eye=material('dolphin eye','#151d42',.12)
  oval('dolphin body',dolphin,blue,0,.01,0,.205,.225,.47)
  oval('pale belly',dolphin,belly,0,-.105,.13,.158,.12,.34)
  oval('dolphin head',dolphin,blue,0,.035,.29,.173,.177,.23)
  oval('dolphin snout',dolphin,blue,0,-.04,.47,.113,.071,.18)
  oval('lower jaw',dolphin,belly,0,-.083,.48,.103,.035,.15)
  oval('dorsal fin',dolphin,blue,0,.22,-.075,.036,.17,.135).rotation.x=-.52
  const flippers=[]
  for(const side of [-1,1]) {
    const limb=oval('dolphin flipper',dolphin,blue,side*.16,-.097,.108,.162,.033,.103)
    flippers.push({limb,side})
    oval('eye white',dolphin,pearl,side*.14,.071,.361,.035,.036,.036)
    oval('dark eye',dolphin,eye,side*.158,.072,.368,.021,.025,.025)
  }
  const tail=new TransformNode('dolphin tail',scene)
  tail.parent=dolphin
  tail.position.z=-.34
  oval('tail stock',tail,blue,0,0,-.139,.088,.082,.25)
  for(const side of [-1,1]) oval('tail fluke',tail,blue,side*.105,0,-.344,.141,.033,.098).rotation.y=-side*.38
  const direction=Vector3.Zero()
  let previousQuest
  function draw(quest,time) {
    if(previousQuest!==quest) {
      chestViews.forEach(chest=>{chest.openedAt=null})
      previousQuest=quest
    }
    const elapsed=quest?.time??0
    tideGems.forEach(({root,spot},i)=>{
      root.setEnabled(!!quest && !quest.collected.has(i))
      root.position.set(spot.x,spot.y+Math.sin(time*2.1+i)*.085,spot.z)
      root.rotation.y=time*1.35+i
    })
    chestViews.forEach((view,i)=>{
      const {lid,reward}=view
      const opened=quest?.opened.has(i)
      if(opened) view.openedAt??=elapsed
      const age=elapsed-(view.openedAt??elapsed)
      lid.rotation.x=opened?-Math.min(1.73,age*6):0
      reward.setEnabled(!!opened && age<1.18)
      reward.position.y=.57+age*.41
      reward.rotation.y=time*2
    })
    gate.material=quest?.portalOpen?active:locked
    key.setEnabled(!!quest?.portalOpen)
    portalGlow.setEnabled(!!quest?.portalOpen)
    key.rotation.y=time*1.5
    portalGlow.scaling.x=.54+.045*Math.sin(time*3)
    held.setEnabled(!!quest?.trident)
    const pulse=quest?.pulse
    beam.forEach(({mesh,spark},i)=>{
      mesh.setEnabled(!!pulse && pulse.length>.1)
      spark.setEnabled(!!pulse && pulse.length>.1)
      if(!pulse || pulse.length<=.1) return
      const span=Math.min(pulse.length,pulse.age*35)
      direction.set(pulse.dx,pulse.dy,pulse.dz)
      Quaternion.FromUnitVectorsToRef(Vector3.Up(),direction,mesh.rotationQuaternion)
      mesh.scaling.y=span
      const offset=(i-3)*.055
      const sideX=pulse.dz*offset, sideZ=-pulse.dx*offset
      mesh.position.set(pulse.x+pulse.dx*span*.5+sideX,pulse.y+pulse.dy*span*.5-.07,pulse.z+pulse.dz*span*.5+sideZ)
      spark.position.set(pulse.x+pulse.dx*span+sideX,pulse.y+pulse.dy*span+Math.sin(time*19+i)*.10,pulse.z+pulse.dz*span+sideZ)
      spark.rotation.y=time*6
    })
    const lure=quest?.lure
    const lureAge=lure ? elapsed-lure.start : -1
    lureRoot.setEnabled(lureAge>=0)
    if(lureAge>=0) {
      lureRoot.position.set(lure.x,lure.y,lure.z)
      const fade=Math.min(1,(lure.expiry-elapsed)*.63)
      const intro=Math.min(1,lureAge*3.7)
      lureRoot.scaling.setAll(Math.max(.001,fade*intro))
      ripples.forEach((ring,i)=>{
        const cycle=(lureAge*.66+i/ripples.length)%1
        ring.scaling.setAll(.27+cycle*1.31)
        ring.rotation.set(.32*Math.sin(lureAge+i),lureAge*.94+i,.42*Math.cos(lureAge*.8+i))
        ring.position.y=(cycle-.5)*.65
      })
      motes.forEach((mote,i)=>{
        const phase=elapsed*(.83+i%3*.24)+i*2.4
        const radius=.19+(i%4)*.115
        mote.position.set(Math.cos(phase)*radius,Math.sin(phase*1.5+i)*.42,Math.sin(phase)*radius)
        mote.rotation.y=elapsed*3+i
      })
    }
    dolphin.setEnabled(!!quest)
    if(quest) {
      const d=quest.dolphin
      dolphin.position.set(d.x,d.y+Math.sin(elapsed*3.2)*.044,d.z)
      dolphin.rotation.y=d.yaw
      tail.rotation.x=Math.sin(elapsed*7)*(d.state==='wait'?.17:.40)
      for(const {limb,side} of flippers) limb.rotation.z=side*(.25+Math.sin(elapsed*6)*.15)
    }
  }
  return draw
}
