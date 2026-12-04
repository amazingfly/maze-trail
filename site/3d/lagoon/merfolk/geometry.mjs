import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js'

export function surface(scene,name,parent,rows,sides,sample,dynamic=false,flip=false) {
  const mesh = new Mesh(name,scene)
  mesh.parent=parent
  const positions=[], normals=[], indices=[], uvs=[]
  for(let i=0;i<=rows;i++) for(let j=0;j<=sides;j++) {
    positions.push(...sample(i/rows,j/sides))
    uvs.push(j/sides,1-i/rows)
    if(i<rows && j<sides) {
      const a=i*(sides+1)+j, b=a+sides+1
      indices.push(...(flip?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]))
    }
  }
  const data=new VertexData()
  VertexData.ComputeNormals(positions,indices,normals)
  Object.assign(data,{positions,normals,indices,uvs})
  data.applyToMesh(mesh,dynamic)
  return {mesh, update(pose) {
    for(let i=0;i<=rows;i++) for(let j=0;j<=sides;j++) {
      const k=(i*(sides+1)+j)*3
      const point=pose(i/rows,j/sides)
      positions[k]=point[0];positions[k+1]=point[1];positions[k+2]=point[2]
    }
    VertexData.ComputeNormals(positions,indices,normals)
    mesh.updateVerticesData(VertexBuffer.PositionKind,positions,true)
    mesh.updateVerticesData(VertexBuffer.NormalKind,normals)
  }}
}

export function profile(points,t) {
  const x=t*(points.length-1)
  const i=Math.min(points.length-2,Math.floor(x))
  const u=x-i
  const a=points[i],b=points[i+1]
  const c=points[Math.max(0,i-1)],d=points[Math.min(points.length-1,i+2)]
  return a.map((p,k)=>{
    const q=b[k], m=(q-c[k])*.5, n=(d[k]-p)*.5
    return p+u*(m+u*(3*(q-p)-2*m-n+u*(2*(p-q)+m+n)))
  })
}
