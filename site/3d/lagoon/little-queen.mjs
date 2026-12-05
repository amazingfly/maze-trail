import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js'
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic'
import { createQueenRoute } from './queen-route.mjs'

// Page-relative URLs work for both the source scene and the split Pages bundle.
const assets='./little-queen/'
const gestures=[[.48,2.58],[2.65,4.38],[4.42,6.37],[6.47,8.24],[8.34,9.51]]
const blendTime=.32
let modelBytes
registerBuiltInLoaders()
MeshoptCompression.Configuration={decoder:{url:assets+'meshopt-decoder.js'}}

function loadBytes() {
  modelBytes??=fetch(assets+'queen.glb').then(response=>{
    if(!response.ok) throw new Error('Little Queen model could not load ('+response.status+')')
    return response.arrayBuffer()
  }).catch(error=>{
    modelBytes=undefined
    throw error
  })
  return modelBytes
}

function animatePerformance(group) {
  const tracks=group.targetedAnimations.map(({target,animation})=>[target,animation.targetProperty])
  const fps=group.targetedAnimations[0].animation.framePerSecond
  const duration=(group.to-group.from)/fps
  let previousClip, blendStart, previousPose
  group.start(true).pause()
  return (seconds,clip,time)=>{
    if(previousClip!==clip) {
      previousPose=previousClip===undefined?null:tracks.map(([target,key])=>target[key]?.clone?.()??target[key])
      blendStart=time
      previousClip=clip
    }
    group.goToFrame(group.from+Math.min(duration,seconds)*fps)
    if(!previousPose) return
    const amount=Math.min(1,(time-blendStart)/blendTime)
    if(amount===1) {previousPose=null;return}
    const eased=amount*amount*(3-2*amount)
    tracks.forEach(([target,key],i)=>{
      const from=previousPose[i], to=target[key]
      if(typeof from==='number') target[key]=from+(to-from)*eased
      else if(from && 'w' in from) Quaternion.SlerpToRef(from,to,eased,to)
      else if(from && 'z' in from) Vector3.LerpToRef(from,to,eased,to)
    })
  }
}

export function createLittleQueen(scene,book) {
  const actor=new TransformNode('Little Queen',scene)
  actor.setEnabled(false)
  actor.scaling.setAll(.82)
  let animate, updateRoute=createQueenRoute(book), currentQuest, lastTime, nextGesture, active, gestureStart, entranceTime, priorGesture

  loadBytes().then(bytes=>{
    if(scene.isDisposed) return
    return LoadAssetContainerAsync(new Uint8Array(bytes),scene,{
      pluginExtension:'.glb',name:'queen.glb',pluginOptions:{gltf:{animationStartMode:0}},
    })
  }).then(container=>{
    if(!container) return
    if(scene.isDisposed) {container.dispose();return}
    const performance=container.animationGroups.find(group=>group.name==='Scene')
    if(!performance) {container.dispose();throw new Error('Little Queen performance is missing')}
    container.addAllToScene()
    for(const root of container.rootNodes) root.parent=actor
    for(const mesh of container.meshes) mesh.isPickable=false
    animate=animatePerformance(performance)
  }).catch(error=>{if(!scene.isDisposed) console.warn('Mermaid Lagoon: Little Queen unavailable',error)})

  return (player,quest)=>{
    if(!player || !quest) return
    const time=quest.time
    if(currentQuest!==quest) {
      currentQuest=quest
      lastTime=entranceTime=time
      nextGesture=undefined
      priorGesture=active=null
      updateRoute=createQueenRoute(book)
    }
    const dt=time-lastTime
    lastTime=time
    const pose=updateRoute(player,time,dt)
    if(!animate) return
    actor.setEnabled(Math.hypot(player.x-pose.x,player.z-pose.z)<14)
    actor.position.set(pose.x,pose.y+(pose.following?.065*Math.sin(time*3.4):0),pose.z)
    actor.rotation.y=pose.yaw
    if(!pose.following) {
      animate((time-entranceTime)%10,quest,time)
      return
    }

    nextGesture??=time+2.4+Math.random()*2.2
    if(active && time-gestureStart>=active[1]-active[0]) {
      active=null
      nextGesture=time+4.5+Math.random()*5.5
    }
    if(time>=nextGesture && !active) {
      const available=gestures.filter(gesture=>gesture!==priorGesture)
      priorGesture=active=available[Math.floor(Math.random()*available.length)]
      gestureStart=time
    }
    const seconds=active?active[0]+time-gestureStart:.089+.08*(1+Math.sin(time*2.6))
    animate(seconds,active,time)
  }
}
