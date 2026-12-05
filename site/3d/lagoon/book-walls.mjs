import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { wallTop } from './swim.mjs'

export function buildBookWalls(scene,book,materials) {
  const batches=materials.map(()=>({positions:[],indices:[]}))
  const half=book.wallWidth*.5
  function quad(batch,a,b,c,d) {
    const i=batch.positions.length/3
    batch.positions.push(...a,...b,...c,...d)
    batch.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const [[x,z],[tx,tz]] of book.segments) {
    const dx=tx-x,dz=tz-z, length=Math.hypot(dx,dz)
    if(length<.00001) continue
    const ox=dz/length*half, oz=-dx/length*half
    const cap=Math.min(half,.027)
    const alongX=dx/length*cap, alongZ=dz/length*cap
    const ax=x-alongX, az=z-alongZ, bx=tx+alongX, bz=tz+alongZ
    const color=Math.abs(Math.floor((x+tx)*.48+1.34*z))%materials.length
    const point=(end,side,y)=>end?[bx+side*ox,y,bz+side*oz]:[ax+side*ox,y,az+side*oz]
    for(let layer=0;layer<3;layer++) {
      const y=wallTop*layer/3, top=wallTop*(layer+1)/3
      const batch=batches[(color+layer)%batches.length]
      quad(batch,point(0,1,y),point(0,1,top),point(1,1,top),point(1,1,y))
      quad(batch,point(1,-1,y),point(1,-1,top),point(0,-1,top),point(0,-1,y))
      quad(batch,point(0,-1,y),point(0,-1,top),point(0,1,top),point(0,1,y))
      quad(batch,point(1,1,y),point(1,1,top),point(1,-1,top),point(1,-1,y))
      if(layer===2) quad(batch,point(0,1,top),point(0,-1,top),point(1,-1,top),point(1,1,top))
    }
  }
  batches.forEach(({positions,indices},i)=>{
    if(!indices.length) return
    const mesh=new Mesh('printed coral walls '+i,scene)
    const vertexData=new VertexData()
    const normals=[]
    VertexData.ComputeNormals(positions,indices,normals)
    Object.assign(vertexData,{positions,normals,indices})
    vertexData.applyToMesh(mesh)
    mesh.material=materials[i]
    mesh.material.backFaceCulling=false
    mesh.freezeWorldMatrix()
  })
}
