import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { cell } from './swim.mjs'

export function createSeaLife(scene, material) {
  const orange = material('tangerine scales','#ff9940',.18)
  const yellow = material('lemon scales','#fddd50',.16)
  const blue = material('blue scales','#2aaec4',.15)
  const cream = material('pale markings','#fff1db',.16)
  const pupil = material('eyes','#182342')
  const green = material('turtle skin','#8ac278',.10)
  const shell = material('turtle shell','#3b7f72',.12)
  const scute = material('shell plates','#a6c86e',.12)
  const bell = material('jelly bell','#f9a7ed',.29)
  const tendril = material('jelly tentacles','#e387cf',.23)
  bell.alpha=.76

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
  function jellyfish() {
    const root=new TransformNode('moon jelly',scene)
    const dome=part(root,'bell',bell,0,0,0,.255,.16,.255)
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

  function patrol(model,from,to,height,period,phase,offset=0) {
    const start=new Vector3((from[0]+.5)*cell,height,(from[1]+.5)*cell)
    const end=new Vector3((to[0]+.5)*cell,height,(to[1]+.5)*cell)
    const heading=Math.atan2(end.x-start.x,end.z-start.z)
    return time=>{
      const angle=time*2*Math.PI/period+phase
      const mix=.5-.5*Math.cos(angle)
      Vector3.LerpToRef(start,end,mix,model.root.position)
      model.root.position.x+=offset*Math.cos(heading)
      model.root.position.z-=offset*Math.sin(heading)
      model.root.position.y+=Math.sin(time*1.8+phase)*.13
      // Turn during the slowdown at the ends of the swim rather than snapping.
      model.root.rotation.y=heading+Math.PI*.5*(1-Math.tanh(6*Math.sin(angle)))
      model.animate(time,phase)
    }
  }

  const moves=[
    patrol(fish(orange,cream),[2,1],[4,1],1.42,7.2,.5,-.28),
    patrol(fish(orange,cream),[2,1],[4,1],1.68,7.2,.25,.21),
    patrol(fish(yellow,blue),[2,1],[4,1],1.28,7.2,.9,.04),
    patrol(turtle(),[5,2],[5,4],1.31,14,1.2),
    patrol(fish(blue,yellow),[1,3],[4,3],1.25,9,.9),
    patrol(fish(yellow,cream),[2,9],[4,9],1.05,11,.8),
    patrol(turtle(),[7,9],[11,9],1.55,18,1.2),
    patrol(jellyfish(),[3,5],[5,5],2.19,16,.3,-.28),
    patrol(jellyfish(),[9,9],[10,9],2.36,14,1.4,.30),
    patrol(fish(blue,cream),[11,8],[11,9],1.1,8,2.3,-.30),
  ]
  return time=>moves.forEach(move=>move(time))
}
