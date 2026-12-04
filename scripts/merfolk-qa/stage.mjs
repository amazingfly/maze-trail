import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { merfolk } from '../../site/3d/lagoon/merfolk/cast.mjs'
import { createMerfolk } from '../../site/3d/lagoon/merfolk/model.mjs'

const engine=new Engine(document.querySelector('canvas'),true,{preserveDrawingBuffer:true})
const scene=new Scene(engine)
scene.clearColor=new Color4(.056,.147,.225,1)
const camera=new FreeCamera('review camera',Vector3.Zero(),scene)
camera.minZ=.03
camera.fov=.61
const sky=new HemisphericLight('softbox',new Vector3(.18,1,.53),scene)
sky.groundColor=Color3.FromHexString('#7986a4')
sky.intensity=.92
const key=new DirectionalLight('warm key',new Vector3(-.48,-.66,-.57),scene)
key.diffuse=Color3.FromHexString('#ffe4dc')
key.intensity=.57
const rim=new DirectionalLight('cool rim',new Vector3(-.42,-.16,.68),scene)
rim.diffuse=Color3.FromHexString('#8df4ec')
rim.intensity=.44

const cast=[...merfolk]
if(new URLSearchParams(location.search).has('remix')) {
  cast.push({...merfolk[0], id:'mosaic',name:'Mosaic',face:'cove',hair:'braids',
    fin:'fan',top:'harness',adornment:'cuffs',tool:'trident'})
}
const models=cast.map(parts=>createMerfolk(scene,parts))
const angles={front:0,quarter:.65,side:Math.PI/2,rear:Math.PI-.47}
window.renderMerfolk=async ({id,view='quarter',time=.21,shot='body',gesture})=>{
  for(const [i,m] of models.entries()) m.root.setEnabled(id===i)
  const model=models[id]
  model.pose(time,{
    swimming:shot==='swim'||shot==='preview'||!!gesture,
    greeting:gesture,greetingAge:time,greetingWeight:gesture?1:0,speech:gesture?.length ? .4 : 0,
  })
  const tool=model.root.getChildTransformNodes().find(node=>node.name==='trident'||node.name==='scepter')
  tool?.setEnabled(shot!=='face')
  const a=angles[view]
  const eye=shot==='swim'?(view==='rear'?.59:.20):.055
  const direction=new Vector3(Math.sin(a),eye,Math.cos(a)).normalize()
  const look=new Vector3(0,.965,.028)
  let distance=1.52
  if(shot==='preview') {
    look.set(0,-.24,-.19)
    distance=5.4
  } else if(shot!=='face') {
    for(const mesh of model.root.getChildMeshes()) mesh.computeWorldMatrix(true)
    const {min,max}=model.root.getHierarchyBoundingVectors(true,mesh=>mesh.isEnabled())
    look.copyFrom(Vector3.Center(min,max))
    const right=Vector3.Cross(Vector3.Up(),direction).normalize()
    const up=Vector3.Cross(direction,right)
    const limit=Math.tan(camera.fov*.5)*.87
    distance=.8
    for(const x of [min.x,max.x]) for(const y of [min.y,max.y]) for(const z of [min.z,max.z]) {
      const p=new Vector3(x,y,z).subtract(look)
      distance=Math.max(distance,Vector3.Dot(p,direction)+
        Math.max(Math.abs(Vector3.Dot(p,right)),Math.abs(Vector3.Dot(p,up)))/limit)
    }
  }
  camera.position.copyFrom(look.add(direction.scale(distance)))
  camera.setTarget(look)
  scene.render()
  await scene.whenReadyAsync()
  scene.render()
}
window.merfolkNames=cast.map(({id,name})=>({id,name}))
