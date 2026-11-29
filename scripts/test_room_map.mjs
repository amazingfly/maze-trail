// Calibrated synthetic depth frames exercise the same unprojection and fusion
// used in the browser. Run with node scripts/test_room_map.mjs.
import assert from 'node:assert/strict'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { depthFrame } from '../site/3d/room/depth.mjs'
import { RoomMap, tileCenter } from '../site/3d/room/room-map.mjs'

const projection=Matrix.PerspectiveFovRH(1.12,1.20,.03,24)
const inverseProjection=Matrix.Invert(projection)
const roomMap=new RoomMap()
const eye=new Vector3(.5,1.58,.3)
const ceiling=2.55
let doorOpen=false
let backWall=2
const bounds=(v,min,max)=>v>=min-.00001 && v<=max+.00001

function roomDepth(eye,direction) {
  const inverse=Matrix.LookAtRH(eye,eye.add(direction),Vector3.Up())
  const world=Matrix.Invert(inverse)
  const view={projectionMatrix:projection.asArray(),transform:{matrix:world.asArray(),
    inverse:{matrix:inverse.asArray()}}}
  return depthFrame(view,{getDepthInMeters(u,v) {
    const ray=Vector3.TransformCoordinates(new Vector3(u*2-1,1-v*2,-1),inverseProjection)
    ray.scaleInPlace(1/-ray.z)
    const d=Vector3.TransformNormal(ray,world)
    const planes=[
      ['y',0,p=>bounds(p.x,-2,2) && bounds(p.z,-2,doorOpen ? 5 : backWall)],
      ['y',ceiling,p=>bounds(p.x,-2,2) && bounds(p.z,-2,doorOpen ? 5 : backWall)],
      ['x',-2,p=>bounds(p.y,0,ceiling) && bounds(p.z,-2,doorOpen ? 5 : backWall)],
      ['x',2,p=>bounds(p.y,0,ceiling) && bounds(p.z,-2,doorOpen ? 5 : backWall)],
      ['z',-2,p=>bounds(p.x,-2,2) && bounds(p.y,0,ceiling)],
      ['z',backWall,p=>bounds(p.x,-2,2) && bounds(p.y,0,ceiling) &&
        !(doorOpen && Math.abs(p.x)<.55 && p.y<2.1)],
      ['z',5,p=>bounds(p.x,-2,2) && bounds(p.y,0,ceiling)]
    ]
    let depth=20
    for (const [axis,at,valid] of planes) {
      if (Math.abs(d[axis])<1e-6) continue
      const rayDepth=(at-eye[axis])/d[axis]
      if (rayDepth>.18 && rayDepth<depth && valid(eye.add(d.scale(rayDepth)))) depth=rayDepth
    }
    return depth<8?depth:0
  }})
}

function sweep(origin,repeats=4,count=16,map=roomMap) {
  for (let repeat=0;repeat<repeats;repeat++) {
    const from=origin.add(new Vector3((repeat%2)*.10,0,(repeat%3)*.055))
    for (let i=0;i<count;i++) {
      const yaw=i*Math.PI*2/count
      for (const y of [-.85,-.3,.13,.66]) {
        const direction=new Vector3(Math.sin(yaw),y,Math.cos(yaw)).normalize()
        const frame=roomDepth(from,direction)
        map.integrate(from,frame.samples,frame.measure)
      }
    }
  }
}

function countDoor(map,z) {
  return map.confirmed().filter(tile=>{
    const p=tileCenter(tile)
    return tile.kind==='wall' && Math.abs(p.z-z)<.12 && Math.abs(p.x)<.36 && p.y>.45 && p.y<1.8
  }).length
}

const rangeMap=new RoomMap()
rangeMap.integrate(eye,[{point:new Vector3(0,1,19),normal:new Vector3(0,0,1)}],()=>null)
assert.equal(rangeMap.tiles.size,0,'ignore points outside the physical scan radius')

backWall=1.66 // Early frames have the back wall misregistered by 34cm.
sweep(eye)
assert.ok(countDoor(roomMap,1.66)>0,'early estimate should be visible')
backWall=2
sweep(eye,5)
assert.equal(countDoor(roomMap,1.66),0,'deeper evidence should remove the misregistered wall')
assert.ok(countDoor(roomMap,2)>0,'the corrected wall should take its place')
for (let i=0;i<3;i++) roomMap.survey(eye)
console.log('Closed room',roomMap.room.fraction,roomMap.room.floor.count,roomMap.room.roof.count,roomMap.room.cells.size)
assert.ok(roomMap.room.durable,'a repeatedly scanned room should qualify as enclosed')
const closedTarget=roomMap.wallTarget(new Vector3(0,1.45,0),new Vector3(0,0,1))
assert.ok(closedTarget && Math.abs(closedTarget.z-2)<.15,'closed door is targetable')
assert.equal(roomMap.farSide(closedTarget,0),false,'an unseen far side stays unclassified')

const closedSnapshot=roomMap.snapshot()
doorOpen=true
sweep(new Vector3(0,1.55,1.04),6)
assert.equal(countDoor(roomMap,2),0,'open doorway should remove stale closed-door evidence')
assert.ok(roomMap.confirmed().some(tile=>tile.kind==='wall' && Math.abs(tileCenter(tile).z-2)<.12 &&
  Math.abs(tileCenter(tile).x)>.8),'real wall should remain beside the open doorway')
sweep(new Vector3(.2,1.53,3.4),5)
assert.equal(roomMap.farSide(closedTarget,0),true,'walked into adjacent room and identified its floor')
for (let i=0;i<3;i++) roomMap.survey(eye)
assert.ok(roomMap.room.durable,'connected rooms can once again form an enclosure')
console.log('Passed surface correction, enclosure, wall aiming, opening-door clearing, and adjacent-room scan.')

const restored = new RoomMap()
restored.restore(JSON.parse(JSON.stringify(closedSnapshot)))
assert.equal(JSON.stringify(restored.snapshot()),JSON.stringify(closedSnapshot))
const version=restored.changed
const stable=restored.confirmed().find(t=>t.kind==='floor')
const p=tileCenter(stable)
restored.integrate(eye,[{point:{...p,y:p.y+.04},normal:{x:0,y:1,z:0}}],()=>null)
assert.equal(restored.changed,version,'small depth jitter does not invalidate geometry')
assert.equal(stable.plane,p.y)
const doorwayEye=new Vector3(0,1.55,1.04)
sweep(doorwayEye,4,12,restored)
assert.equal(countDoor(restored,2),0,'a restored door updates when it opens')
assert.ok(restored.tiles.has(stable.key),'unaffected geometry was retained')
const {roomOffset}=await import('../site/3d/room/saved-room.mjs')
const offset=roomOffset({x:8,y:2,z:7,yaw:Math.PI/2},{x:2,y:1,z:3,yaw:0})
assert.ok(Vector3.Distance(new Vector3(5,1,9),new Vector3(offset.position.x,offset.position.y,offset.position.z))<1e-6)
console.log('Passed snapshot restore, stable geometry and rotated session alignment.')

const farEye=new Vector3(20,1.55,0)
restored.integrate(farEye,[{point:new Vector3(20,0,1),normal:Vector3.Up()}],()=>null)
assert.ok(restored.tiles.has('floor:76:3:0'),'exploration can continue beyond the original scan origin')
const {mergeRecoveredTiles}=await import('../site/3d/room/map-recovery.mjs')
const target=new RoomMap()
target.restore([{kind:'floor',key:'floor:0:0:0',u:0,v:0,plane:0}])
const temporary=new RoomMap()
temporary.restore([{kind:'floor',key:'floor:3:0:0',u:3,v:0,plane:0}])
mergeRecoveredTiles(target,temporary,Matrix.Translation(2.6,0,0),eye)
assert.ok(target.tiles.has('floor:13:0:0'))
assert.ok(target.tiles.has('floor:0:0:0'))
console.log('Passed exploration beyond the start and merging newly mapped tiles after an origin shift.')

const cluttered=new RoomMap()
const clutterEye=new Vector3(0,1.55,0)
const {surfaceSample,TILE}=await import('../site/3d/room/room-map.mjs')
const collected=new Map()
const patch=(x,y,z,normal)=>{
  const surface=surfaceSample({x,y,z},normal,clutterEye)
  collected.set(surface.key,surface)
  return surface.key
}
for(let u=-7;u<=7;u++) for(let v=-7;v<=7;v++) {
  patch((u+.5)*TILE,0,(v+.5)*TILE,Vector3.Up())
  patch((u+.5)*TILE,2.55,(v+.5)*TILE,Vector3.Up())
}
for(let u=-7;u<=7;u++) for(let j=0;j<9;j++) {
  patch((u+.5)*TILE,(j+.5)*TILE,2,Vector3.Forward())
}
const tableTop=[]
for(let u=-1;u<=2;u++) for(let v=2;v<=5;v++) {
  tableTop.push(patch((u+.5)*TILE,.77,(v+.5)*TILE,Vector3.Up()))
}
const falseWall=patch(.13,1.19,.81,Vector3.Forward())
const trueWall=patch(.13,1.19,2,Vector3.Forward())
const floating=patch(1.61,1.23,-.79,Vector3.Forward())
cluttered.restore([...collected.values()])
let result=cluttered.survey(clutterEye)
assert.equal(result.floor.y,0)
assert.ok(result.walls.has(trueWall))
assert.ok(!result.walls.has(falseWall) && !result.walls.has(floating))
assert.ok(result.props.size>0 && result.obstacles.size>=tableTop.length)
assert.ok(!result.obstacles.has('6:-4'),'one floating depth patch is ignored')
const from=new Vector3(.13,1.55,-.50), through=new Vector3(.13,1.55,.81)
for(let i=0;i<60;i++) cluttered.recordWalk(from)
assert.equal(cluttered.trailSnapshot(true).length,0,'standing still is not repeat traversal')
for(let pass=0;pass<3;pass++) for(let i=0;i<=14;i++) {
  const t=pass%2?1-i/14:i/14
  cluttered.recordWalk(Vector3.Lerp(from,through.add(new Vector3(0,0,.8)),t))
}
assert.ok(cluttered.walkedThrough(through,0),'repeated route marks free space')
assert.ok(!cluttered.walkedThrough(through,2.7),'route does not affect another floor')
result=cluttered.survey(clutterEye)
assert.ok(!result.obstacles.has('0:3'),'the route overrides prop evidence')
const reopened=new RoomMap()
reopened.restoreTrail(cluttered.trailSnapshot())
assert.ok(reopened.walkedThrough(through,0),'verified route survives reload')
console.log('Passed grounded furniture, floating-patch rejection, structural boundaries and saved traversed corridors.')

const {MotionEvidence}=await import('../site/3d/room/motion-evidence.mjs')
const motion=new MotionEvidence()
for(let i=0;i<13;i++) {
  motion.read({x:.02,y:.03,z:0},i*.05)
  motion.observe(eye,i*.05)
}
assert.ok(motion.still(.60),'fresh quiet motion supports a previously stable pose')
motion.read({x:1,y:0,z:0},.65)
assert.ok(!motion.still(.65),'motion disables stationary correction')
assert.ok(!motion.still(1.3),'expired readings do not imply stillness')
motion.clear()
assert.ok(!motion.still(0),'browsers without motion samples use ordinary tracking')

const remembered=new RoomMap()
remembered.restore(closedSnapshot)
for(let i=0;i<4;i++) remembered.survey(eye)
remembered.rememberArea(remembered.room,eye)
assert.ok(remembered.knownArea(eye))
const partial={...remembered.room,durable:false,sealed:false,cells:new Set()}
const revisited=new RoomMap()
revisited.restore(closedSnapshot)
revisited.restoreAreas(remembered.areaSnapshot())
assert.ok(revisited.reuseArea(partial,eye,revisited.confirmed()).durable)
assert.ok(!revisited.reuseArea(partial,farEye,revisited.confirmed()).durable)
remembered.recordWalk(eye)
const savedPass=remembered.trailSnapshot()[0]
assert.equal(savedPass.passes,1)
revisited.restoreTrail([savedPass])
assert.equal(revisited.trailSnapshot()[0].passes,1)
console.log('Passed stationary motion evidence, saved room occupancy, and first-pass route retention.')

const {agreesAt,agreeingAnchor}=await import('../site/3d/room/map-recovery.mjs')
const anchorYaw=.31
const anchors=[[22,-14],[24,-13],[20,-16],[23,-18]].map(([x,z])=>({
  pin:{x,y:0,z,yaw:0},
  pose:{x:3+Math.cos(anchorYaw)*x+Math.sin(anchorYaw)*z,y:.26,
    z:2-Math.sin(anchorYaw)*x+Math.cos(anchorYaw)*z,yaw:anchorYaw}
}))
const shifted=(a,x,yaw=0)=>({...a,pose:{...a.pose,x:a.pose.x+x,yaw:a.pose.yaw+yaw}})
assert.ok(agreesAt(anchors[0],anchors[1]),'rotation around a distant origin is supported')
assert.equal(agreeingAnchor(anchors.slice(0,1)),null)
assert.equal(agreeingAnchor([anchors[0],anchors[0]]),null,'two readings at one spot supply no baseline')
assert.equal(agreeingAnchor([anchors[0],shifted(anchors[1],.6)]),null)
assert.equal(agreeingAnchor([anchors[0],shifted(anchors[1],0,.14)]),null)
assert.ok(agreeingAnchor([anchors[0],shifted(anchors[1],.06),shifted(anchors[2],.8)]))
assert.equal(agreeingAnchor([anchors[0],anchors[1],shifted(anchors[2],1),shifted(anchors[3],1)]),null)
console.log('Passed independent anchor agreement, outlier rejection and competing corrections.')
