import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { reefPath, visiblePath } from './treasure.mjs'
import { makeReefRoute, reefRoutePoint } from './reef-roaming.mjs'

export function createSeaLife(scene, material, book) {
  const visible=(a,b)=>book?.visible(a,b)??visiblePath(a,b)
  const path=(a,b)=>book?.path(a,b)??reefPath(a,b)
  const orange = material('tangerine scales','#ff9940',.18)
  const yellow = material('lemon scales','#fddd50',.16)
  const blue = material('blue scales','#2aaec4',.15)
  const violet = material('violet scales','#a86afb',.20)
  const lime = material('lime scales','#9ee865',.18)
  const coral = material('coral body','#f16063',.16)
  const deepCoral = material('coral shading','#ba455e',.13)
  const lilac = material('lilac bell','#bca2ff',.31)
  const cream = material('pale markings','#fff1db',.16)
  const pupil = material('eyes','#182342')
  const green = material('turtle skin','#8ac278',.10)
  const shell = material('turtle shell','#3b7f72',.12)
  const scute = material('shell plates','#a6c86e',.12)
  const bell = material('jelly bell','#f9a7ed',.29)
  const tendril = material('jelly tentacles','#e387cf',.23)
  bell.alpha=lilac.alpha=.76
  const prism=['#ff84b3','#ffba70','#fff485','#82ffd4','#6ddfff','#b98aff'].map(
    (color,i)=>material('prism scales '+i,color,.27)
  )

  function part(parent,name,mat,x,y,z,sx,sy,sz) {
    const mesh=CreateSphere(name,{diameter:2,segments:8},scene)
    mesh.parent=parent
    mesh.position.set(x,y,z)
    mesh.scaling.set(sx,sy,sz)
    mesh.material=mat
    mesh.isPickable=false
    return mesh
  }
  function eyes(parent,x,y,z) {
    for(const side of [-1,1]) {
      part(parent,'eye white',cream,x*side,y,z,.043,.047,.044)
      part(parent,'eye pupil',pupil,x*side*1.11,y,z+.016,.025,.030,.028)
    }
  }
  function fish(mat,accent) {
    const root=new TransformNode('reef fish',scene)
    part(root,'fish body',mat,0,0,0,.12,.17,.32)
    const stripes=[-.13,.065].map((z,i)=>part(root,'fish stripe',accent,0,0,z,.117,.166,.039+i*.009))
    stripes[0].scaling.x=.108
    eyes(root,.099,.036,.183)
    part(root,'dorsal fin',mat,0,.15,-.06,.029,.12,.13)
    const tail=new TransformNode('fish tail',scene)
    tail.parent=root
    tail.position.z=-.24
    for(const side of [-1,1]) {
      part(tail,'tail lobe',mat,0,side*.079,-.105,.032,.072,.13).rotation.x=side*.52
    }
    return {root,animate(time,phase) {tail.rotation.y=Math.sin(time*8+phase)*.54}}
  }
  function turtle() {
    const root=new TransformNode('green sea turtle',scene)
    part(root,'shell underside',green,0,-.04,0,.29,.11,.39)
    part(root,'domed shell',shell,0,.045,0,.30,.18,.40)
    for(const [x,z,y] of [[0,0,.20],[-.14,.09,.17],[.14,.09,.17],[0,-.21,.175]]) {
      part(root,'shell marking',scute,x,y,z,.071,.025,.087)
    }
    part(root,'head',green,0,.015,.43,.128,.10,.151)
    eyes(root,.095,.047,.495)
    const paddles=[]
    for(const side of [-1,1]) {
      const pivot=new TransformNode('front flipper',scene)
      pivot.parent=root
      pivot.position.set(side*.21,-.036,.17)
      part(pivot,'flipper',green,side*.145,0,-.075,.231,.045,.096).rotation.y=side*.46
      part(root,'rear flipper',green,side*.25,-.06,-.29,.14,.039,.079).rotation.y=-side*.51
      paddles.push({pivot,side})
    }
    return {root,animate(time,phase) {
      for(const {pivot,side} of paddles) pivot.rotation.z=side*(.1+Math.sin(time*3+phase)*.48)
    }}
  }
  function jellyfish(bellMaterial=bell) {
    const root=new TransformNode('moon jelly',scene)
    const dome=part(root,'bell',bellMaterial,0,0,0,.255,.16,.255)
    const arms=[]
    for(let i=0;i<6;i++) {
      const angle=i*Math.PI/3
      arms.push(part(root,'trailing tentacle',tendril,.14*Math.cos(angle),-.20,.14*Math.sin(angle),.027,.18,.027))
    }
    return {root,animate(time,phase) {
      const beat=Math.sin(time*2.7+phase)
      dome.scaling.set(.255+beat*.024,.16-beat*.025,.255+beat*.024)
      arms.forEach((arm,i)=>{
        arm.rotation.x=Math.sin(time*2.7+i)*.22
        arm.rotation.z=Math.cos(time*2.7+i)*.22
      })
    }}
  }

  function octopus() {
    const root=new TransformNode('reef octopus',scene)
    part(root,'octopus mantle',violet,0,.15,0,.27,.30,.29)
    part(root,'octopus face',violet,0,.005,.12,.235,.16,.21)
    eyes(root,.145,.075,.257)
    const arms=[]
    for(let i=0;i<8;i++) {
      const pivot=new TransformNode('octopus arm',scene)
      pivot.parent=root
      pivot.rotation.y=i*Math.PI/4
      const base=part(pivot,'arm base',violet,0,-.139,.24,.065,.055,.155)
      base.rotation.x=.28
      const tip=part(pivot,'arm tip',violet,0,-.18,.41,.04,.041,.106)
      for(const z of [.27,.35,.42]) part(pivot,'sucker',cream,0,-.18,z,.024,.017,.025)
      arms.push({pivot,tip})
    }
    return {root,animate(time,phase) {
      arms.forEach(({pivot,tip},i)=>{
        const beat=time*3.3+phase-i*.70
        pivot.rotation.x=.34+Math.sin(beat)*.29
        tip.rotation.x=Math.cos(beat)*.42
      })
    }}
  }

  function ray() {
    const root=new TransformNode('spotted ray',scene)
    part(root,'ray body',blue,0,0,0,.24,.092,.34)
    eyes(root,.14,.054,.205)
    const wings=[]
    for(const side of [-1,1]) {
      const wing=new TransformNode('ray wing',scene)
      wing.parent=root
      wing.position.x=side*.10
      part(wing,'wing fin',blue,side*.26,0,-.025,.34,.044,.25).rotation.y=side*-.27
      for(const [x,z] of [[.16,.09],[.30,-.09],[.37,.04]]) part(wing,'wing spot',cream,side*x,.037,z,.033,.012,.028)
      wings.push({wing,side})
    }
    const tail=part(root,'ray tail',blue,0,-.012,-.47,.023,.018,.28)
    return {root,animate(time,phase) {
      const beat=Math.sin(time*3.45+phase)
      wings.forEach(({wing,side})=>{wing.rotation.z=side*beat*.40})
      tail.rotation.y=Math.sin(time*3.45+phase-.7)*.20
    }}
  }

  function seahorse() {
    const root=new TransformNode('golden seahorse',scene)
    part(root,'seahorse body',yellow,0,0,0,.12,.218,.125)
    part(root,'seahorse head',yellow,0,.225,.052,.098,.111,.114)
    part(root,'snout',orange,0,.196,.157,.052,.044,.105)
    eyes(root,.074,.245,.102)
    const fin=part(root,'seahorse dorsal fin',orange,0,.015,-.121,.025,.104,.073)
    for(let i=0;i<7;i++) {
      const a=i*.66
      const r=.104-i*.009
      part(root,'curling tail',yellow,0,-.248-r*Math.sin(a),r*Math.cos(a)-.05,.039,.054,.041)
    }
    return {root,animate(time,phase) {fin.rotation.y=Math.sin(time*17+phase)*.55}}
  }

  function crab() {
    const root=new TransformNode('shore crab',scene)
    part(root,'crab shell',coral,0,.155,0,.231,.105,.158)
    const legs=[]
    for(const side of [-1,1]) {
      for(let i=0;i<4;i++) {
        const hinge=new TransformNode('crab leg',scene)
        hinge.parent=root
        hinge.position.set(side*.15,.075,(i-1.5)*.073)
        part(hinge,'crab leg segment',deepCoral,side*.099,-.016,0,.13,.026,.027).rotation.z=-side*.27
        legs.push({hinge,side,i})
      }
      part(root,'claw arm',deepCoral,side*.175,.125,.142,.051,.046,.111)
      part(root,'claw',coral,side*.205,.136,.228,.086,.060,.089)
      part(root,'claw tip',coral,side*.24,.153,.28,.033,.03,.057)
      part(root,'eye stalk',coral,side*.09,.245,.088,.027,.057,.024)
    }
    eyes(root,.087,.279,.098)
    return {root,animate(time,phase) {
      legs.forEach(({hinge,side,i})=>{
        const beat=Math.sin(time*12+phase+(i+side)*1.65)
        hinge.rotation.y=side*beat*.31
        hinge.rotation.z=side*Math.max(0,beat)*.23
      })
    }}
  }

  function setPrism(member,time) {
    const color=time===null?-1:(Math.floor(time*3+member.phase)%prism.length)
    if(color===member.color) return
    member.color=color
    member.pigments??=member.model.root.getChildMeshes().filter(mesh=>
      mesh.material && mesh.material!==cream && mesh.material!==pupil && mesh.material.alpha===1
    ).map(mesh=>({mesh,material:mesh.material}))
    member.pigments.forEach(({mesh,material},index)=>{
      mesh.material=color<0?material:prism[(color+index%2)%prism.length]
    })
  }

  function lureDestination(lure,member) {
    const angle=member.phase*12.819
    for(const radius of [.86+(member.phase%1)*.64,.64,.34]) {
      const target={x:lure.x+Math.cos(angle)*radius,z:lure.z+Math.sin(angle)*radius}
      if(visible(lure,target)) return target
    }
    return {x:lure.x,z:lure.z}
  }

  function reactToLure(member,lure,time,dt,sideways) {
    const position=member.model.root.position
    if(!member.started) return false
    if(lure && member.lure!==lure && Math.hypot(position.x-lure.x,position.z-lure.z)<5.6 &&
      (member.checked!==lure || time>=member.nextCheck)) {
      member.checked=lure
      member.nextCheck=time+1.2
      const target=lureDestination(lure,member)
      const route=path(position,target)
      let distance=0, last=position
      for(const point of route) {
        distance+=Math.hypot(point.x-last.x,point.z-last.z)
        last=point
      }
      if(route.length && distance<8) {
        member.home??=position.clone()
        member.lure=lure
        member.route=route
      }
    }
    if(!member.home) return false
    if(member.lure && member.lure!==lure) {
      member.lure=null
      member.route=path(position,member.home)
      setPrism(member,null)
    }
    const point=member.route[0]
    if(point) {
      const dx=point.x-position.x, dz=point.z-position.z
      const distance=Math.hypot(dx,dz)
      const speed=(sideways?.92:1.54)*(.84+(member.phase%1)*.23)
      const step=Math.min(distance,dt*speed)
      if(distance>.002) {
        position.x+=dx*step/distance
        position.z+=dz*step/distance
        const turn=Math.atan2(dx,dz)-member.heading
        member.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*7))
      }
      if(step===distance) member.route.shift()
    }
    const desired=member.lure && !sideways ?
      Math.min(2.65,Math.max(.58,member.lure.y)) + Math.sin(member.phase*3)*.26 :
      member.home.y
    position.y+=(desired-position.y)*Math.min(1,dt*2)
    if(member.lure) setPrism(member,time)
    else if(!member.route.length && Math.abs(position.y-member.home.y)<.035) {
      position.copyFrom(member.home)
      member.home=null
    }
    return true
  }

  function group(start,seed,speed,models,{height=1.42,gap=.47,width=.27,
    depth=.19,bob=.11,sideways=false}={}) {
    const route=book?.patrol(seed,32)??makeReefRoute(start,seed)
    const members=models.map((model,index)=>{
      const side=index%2?1:-1
      const paired=models.length===2
      model.root.scaling.setAll((index===0?1:.88+.035*(index%3))*(book ? .84 : 1))
      return {
        model,
        phase:seed*.31+index*1.74,
        lag:index*gap,
        lane:paired ? side*width : index===0 ? 0 : side*width,
        level:height+(index%3-1)*depth,
        heading:undefined,
        delay:0,
        color:-1,
      }
    })
    let previousTime
    const sidewaysTurn=sideways?Math.PI/2:0
    return (time,player,lure,performanceSpot)=>{
      const dt=previousTime===undefined?0:Math.min(.08,Math.max(0,time-previousTime))
      previousTime=time
      for(const member of members) {
        const {model,phase}=member
        const reacting=reactToLure(member,lure,time,dt,sideways)
        if(reacting) member.delay+=dt
        else {
          const patrolTime=time-member.delay
          const lead=patrolTime*speed+Math.sin(patrolTime*.65+seed*.31)*speed*.38
          const distance=lead-member.lag+Math.sin(patrolTime*1.15+phase)*.085
          const point=reefRoutePoint(route,distance)
          const near=reefRoutePoint(route,distance-.12)
          const ahead=reefRoutePoint(route,distance+.16)
          const dx=ahead.x-near.x, dz=ahead.z-near.z
          const bearing=Math.hypot(dx,dz)>.002 ? Math.atan2(dx,dz) : (member.heading??0)
          member.heading??=bearing
          const change=bearing-member.heading
          member.heading+=Math.atan2(Math.sin(change),Math.cos(change))*(1-Math.exp(-dt*7))
          const lane=member.lane+Math.sin(time*1.37+phase)*.04
          model.root.position.set(point.x+lane*Math.cos(member.heading),
            member.level+Math.sin(patrolTime*1.8+phase)*bob,point.z-lane*Math.sin(member.heading))
          member.started=true
        }
        const {x,y,z}=model.root.position
        const inPerformance=performanceSpot && Math.hypot(x-performanceSpot.x,z-performanceSpot.z)<1.3 && y<1.95
        const nearby=!inPerformance && (!player || (Math.hypot(x-player.x,z-player.z)<8.5 &&
          (!book || Math.hypot(x-player.x,y-player.y,z-player.z)>.84)))
        model.root.setEnabled(nearby)
        if(!nearby) continue
        model.root.rotation.y=member.heading+sidewaysTurn
        model.animate(time,phase)
      }
    }
  }

  function schools(multiplier,seedOffset=0) {
    const shoal=(start,seed,speed,models,options)=>{
      const move=group(start,seed+seedOffset,speed,models,options)
      return (time,player,lure,performanceSpot)=>move(time*multiplier+seedOffset*.11,player,lure,performanceSpot)
    }
    return [
      shoal([3,1],50,.84,[fish(orange,cream),fish(violet,lime),fish(yellow,blue)]),
      shoal([2,3],9,.95,[fish(blue,yellow),fish(lime,orange),fish(blue,cream)],{height:1.22}),
      shoal([6,5],26,.78,[fish(lime,orange),fish(yellow,blue),fish(violet,cream)],{height:1.68}),
      shoal([10,9],32,.99,[fish(violet,cream),fish(blue,violet),fish(orange,cream)],{height:1.30}),
      shoal([5,2],23,.53,[turtle(),turtle()],{height:1.26,gap:.80}),
      shoal([4,5],18,.46,[jellyfish(),jellyfish(lilac),jellyfish()],{height:2.20,depth:.22}),
      shoal([9,9],54,.39,[jellyfish(lilac),jellyfish()],{height:2.31}),
      shoal([9,7],15,.37,[octopus(),octopus()],{height:.86,gap:.70}),
      shoal([7,5],39,.79,[ray(),ray()],{height:1.28,gap:.85,width:.16,depth:.37}),
      shoal([11,8],24,.42,[seahorse(),seahorse()],{height:1.76,gap:.40}),
      shoal([3,1],33,.56,[crab(),crab(),crab()],{height:0,depth:0,bob:0,sideways:true,gap:.45}),
      shoal([8,9],79,.63,[crab(),crab()],{height:0,depth:0,bob:0,sideways:true,gap:.45}),
    ]
  }
  const groups=[...schools(1),...schools(.5,187)]
  return (time,player,lure,performanceSpot)=>groups.forEach(group=>group(time,player,lure,performanceSpot))
}
