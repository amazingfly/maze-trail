import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js'
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js'
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { createMerfolkSwimmers } from './merfolk/swimmers.mjs'
import { createSeaLife } from './sea-life.mjs'
import { createTreasureView } from './treasure-view.mjs'
import { buildBookWalls } from './book-walls.mjs'
import { createLittleQueen } from './little-queen.mjs'
import { queenDepartureDistance, queenEntrance } from './queen-route.mjs'
import { reef, cell, wallTop, waterline } from './swim.mjs'

export function createReef(canvas,{onGreeting,book,engine=new Engine(canvas,true,{},true)}={}) {
  engine.setHardwareScalingLevel(Math.max(1,devicePixelRatio/1.6))
  const scene = new Scene(engine)
  const camera = new FreeCamera('swimmer',Vector3.Zero(),scene)
  camera.minZ = .035
  camera.maxZ = 100
  camera.fov = 1.15
  const sky = new HemisphericLight('sky',new Vector3(.2,1,.3),scene)
  sky.intensity = .95
  sky.groundColor = Color3.FromHexString('#51737e')
  const sun = new DirectionalLight('sun',new Vector3(-.4,-1,.5),scene)
  sun.intensity = .55

  function material(name,color,glow=.06) {
    const mat = new StandardMaterial(name,scene)
    mat.diffuseColor = Color3.FromHexString(color)
    mat.emissiveColor = mat.diffuseColor.scale(glow)
    mat.specularColor = Color3.White().scale(.12)
    return mat
  }
  const [left,top,right,bottom]=book?.bounds??[0,0,reef[0].length*cell,reef.length*cell]
  const w=right-left,d=bottom-top
  const centerX=left+w/2, centerZ=top+d/2
  function ground(name,y,mat) {
    const mesh = CreateGround(name,{width:w, height:d},scene)
    mesh.position.set(centerX,y,centerZ)
    mesh.material = mat
    return mesh
  }
  const sand = material('pale sand','#cbbb91')
  const sandPattern = new DynamicTexture('sand ripples',256,scene,true)
  const sandContext = sandPattern.getContext()
  sandContext.fillStyle = '#fff6d7'
  sandContext.fillRect(0,0,256,256)
  for(let y=0;y<256;y++) {
    const light = 1+Math.sin(y*Math.PI/16)
    sandContext.fillStyle = 'rgba(126,115,86,'+(.025*light)+')'
    sandContext.fillRect(0,y,256,1)
  }
  sandPattern.update()
  sandPattern.uScale = 9
  sandPattern.vScale = 9
  sand.diffuseTexture = sandPattern
  ground('seafloor',0,sand)

  const caustics = material('caustics','#e4ffff',.48)
  caustics.disableLighting = true
  caustics.alpha = .48
  const lightPattern = new DynamicTexture('rippling sunlight',128,scene,true)
  lightPattern.hasAlpha = true
  const lightContext = lightPattern.getContext()
  const pixels = lightContext.createImageData(128,128)
  for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
    const u=x*Math.PI/64, v=y*Math.PI/64
    const a=Math.sin(3*u+2*v+1.2*Math.sin(2*v))
    const b=Math.sin(u-3*v+1.4*Math.sin(u+v))
    const strength=Math.max(0,(.24-Math.abs(a+b*.64))/.24)
    const i=(y*128+x)*4
    pixels.data.set([223,255,251,255*strength],i)
  }
  lightContext.putImageData(pixels,0,0)
  lightPattern.update()
  lightPattern.uScale = lightPattern.vScale = 6
  caustics.diffuseTexture = lightPattern
  caustics.useAlphaFromDiffuseTexture = true
  const causticFloor=ground('rippling sunlight on sand',.009,caustics)
  causticFloor.alphaIndex=1

  const water = material('water surface','#46dbeb',.55)
  water.backFaceCulling = false
  water.disableLighting = true
  water.alpha = .35
  const waves = new DynamicTexture('surface ripples',256,scene,true)
  waves.hasAlpha = true
  const ctx = waves.getContext()
  ctx.fillStyle = '#38cee760'
  ctx.fillRect(0,0,256,256)
  for(let row=0; row<256; row+=16) {
    ctx.beginPath()
    for(let x=0;x<=256;x+=4) {
      const y = row + Math.sin(x*Math.PI/64+row*.08)*4
      if(x===0) ctx.moveTo(x,y)
      else ctx.lineTo(x,y)
    }
    ctx.strokeStyle = row%48===0 ? '#e6ffff' : '#b0f7ffbd'
    ctx.lineWidth=row%48===0?2.4:1.3
    ctx.stroke()
  }
  waves.update()
  waves.uScale = waves.vScale = 7
  water.diffuseTexture = waves
  water.useAlphaFromDiffuseTexture = true
  const surface=ground('lagoon waterline',waterline,water)
  surface.alphaIndex=3

  const colors = ['#f178a5','#d44a83','#ed916f','#a67bda','#e776a1','#a966aa']
  const coral = colors.map((color,i)=>material('reef '+i,color))
  const parts = coral.map(()=>[])
  function piece(mesh,index,x,y,z) {
    mesh.material = coral[index]
    mesh.position.set(x,y,z)
    parts[index].push(mesh)
  }
  if(!book) for(const [z,row] of reef.entries()) for(let x=0;x<row.length;x++) {
    if(row[x]!=='#') continue
    const cx=(x+.5)*cell, cz=(z+.5)*cell
    const base = (x*13+z*7)%colors.length
    for(let layer=0;layer<3;layer++) {
      const mesh=CreateBox('reef wall',{width:cell,depth:cell,height:wallTop/3},scene)
      piece(mesh,(base+layer)%colors.length,cx,(layer+.5)*wallTop/3,cz)
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const adjacent=reef[z+dz]?.[x+dx]
      if(!adjacent || adjacent==='#') continue
      for(let n=0;n<3;n++) {
        const growth=CreateIcoSphere('coral outcrop',{radius:1,subdivisions:1,flat:true},scene)
        const along=(n-1)*.47
        growth.scaling.set(dx?.16:.20+n*.08,.22+n*.17,dz?.16:.20+n*.08)
        piece(growth,(base+n+3)%colors.length,cx+dx*.82+dz*along,.58+n*.62,cz+dz*.82+dx*along)
      }
    }
    for(let n=0;n<3;n++) {
      const h=(n+1)*.33
      const tip=CreateIcoSphere('coral crown',{radius:1,subdivisions:1,flat:true},scene)
      tip.scaling.set(.17+n*.07,h,.23)
      tip.rotation.z=(n-1)*.28
      piece(tip,(base+n+2)%colors.length,cx+(n-1)*.43,wallTop+h*.25,cz+Math.sin(x+z+n)*.34)
    }
  }
  if(book) {
    buildBookWalls(scene,book,coral)
    const stride=Math.max(13,Math.floor(book.segments.length/105))
    for(let i=4;i<book.segments.length;i+=stride) {
      const [[x,z],[tx,tz]]=book.segments[i]
      for(let n=0;n<3;n++) {
        const tip=CreateIcoSphere('coral tips',{radius:1,subdivisions:1,flat:true},scene)
        tip.scaling.set(.097+n*.018,.16+n*.12,.10)
        tip.rotation.z=(n-1)*.31
        piece(tip,(i+n)%coral.length,(x+tx)/2+Math.sin(i+n)*.09,
          wallTop+.03, (z+tz)/2+Math.cos(i+n)*.08)
      }
    }
  }
  for(const group of parts) if(group.length) Mesh.MergeMeshes(group,true,true)

  const animateSeaLife = createSeaLife(scene,material,book)
  const animateMerfolk = createMerfolkSwimmers(scene,onGreeting,book)
  const animateQueen = book && createLittleQueen(scene,book)
  const royalSpot = book && queenEntrance(book)
  const drawTreasure=createTreasureView(scene,material,camera,book)
  const bubbleMaterial=material('bubble glow','#c9fcff',.32)
  bubbleMaterial.alpha=.65
  const open=reef.flatMap((row,z)=>Array.from(row,(ch,x)=>ch==='#'?null:[x,z]).filter(Boolean))
  const bubbles = Array.from({length:25},(_,i) => {
    const mesh = CreateIcoSphere('bubble',{radius:.038+(i%4)*.012,subdivisions:1},scene)
    mesh.material = bubbleMaterial
    mesh.alphaIndex=2
    if(book) return {mesh,...book.centers[i*17%book.centers.length]}
    const [x,z]=i<4?[i+2,1]:open[i*13%open.length]
    return {mesh,x:(x+.5)*cell,z:(z+.5)*cell}
  })
  const underwater = new Color4(.45,.84,.87,1)
  const above = new Color4(.52,.83,.98,1)
  const look = Vector3.Zero()
  let seaLifeStart
  let lastQuest, leftEntrance
  function draw(player,time,quest) {
    const level=quest?.water??waterline
    surface.position.y=level
    const submerged=!!player && player.y < level
    scene.clearColor = submerged ? underwater : above
    sky.diffuse.set(1,submerged?.96:1,submerged?1.10:1)
    seaLifeStart??=time
    const lure=quest?.lure && quest.time>=quest.lure.start?quest.lure:null
    if(lastQuest!==quest) {lastQuest=quest;leftEntrance=false}
    if(royalSpot && player && Math.hypot(player.x-book.entry.x,player.z-book.entry.z)>queenDepartureDistance) leftEntrance=true
    const performanceSpot=royalSpot && player && !leftEntrance ? royalSpot : null
    animateSeaLife(time-seaLifeStart,player,lure,performanceSpot)
    animateMerfolk(player,quest,performanceSpot)
    animateQueen?.(player,quest)
    waves.uOffset=time*.021
    lightPattern.uOffset=time*.032
    lightPattern.vOffset=time*.017
    bubbles.forEach(({mesh,x,z},i)=>{
      mesh.position.set(x+.3*Math.sin(i+time),(.47*time+i*.71)%waterline,z+.24*Math.cos(i+time*.6))
    })
    drawTreasure(quest,time)
    if(player) {
      const {x,y,z,yaw,pitch}=player
      camera.position.set(x,y,z)
      camera.setTarget(look.set(x+Math.sin(yaw)*Math.cos(pitch),y+Math.sin(pitch),z+Math.cos(yaw)*Math.cos(pitch)))
    } else {
      camera.position.set(left+w*.81,Math.max(13,Math.max(w,d)*.84),top-d*.25)
      camera.setTarget(look.set(centerX,0,centerZ))
    }
    scene.render()
  }
  return {engine,draw,dispose:()=>scene.dispose(),updateMerfolk:animateMerfolk}
}
