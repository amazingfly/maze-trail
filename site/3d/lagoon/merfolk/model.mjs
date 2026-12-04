import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.js'
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js'
import { faces } from './cast.mjs'
import { profile, surface } from './geometry.mjs'

const tau=Math.PI*2
const tailShape=[[.258,.167],[.273,.173],[.241,.152],[.196,.119],[.140,.088],[.086,.062],[.052,.042]]
const finProfiles={
  veil:[[.05,.07,.035],[.19,.115,.11],[.36,.132,.19],[.53,.109,.25],[.66,.052,.32],[.72,.002,.38]],
  fan:[[.05,.07,.035],[.17,.035,.19],[.31,.070,.27],[.45,.124,.29],[.56,.17,.24],[.64,.23,.11],[.67,.28,.004]],
  fork:[[.04,.07,.034],[.15,.13,.09],[.28,.19,.12],[.42,.27,.115],[.54,.41,.068],[.59,.52,.005]],
}

export function createMerfolk(scene,parts) {
  const root=new TransformNode(parts.name,scene)
  const body=new TransformNode('swimming posture',scene)
  body.parent=root
  const head=new TransformNode('head and gaze',scene)
  head.parent=body
  head.position.set(0,.91,.005)
  const f=faces[parts.face]
  const color=hex=>Color3.FromHexString(hex)
  function mat(name,hex,gloss=.16,glow=0) {
    const m=new StandardMaterial(parts.id+' '+name,scene)
    m.diffuseColor=typeof hex==='string'?color(hex):hex
    m.specularColor=new Color3(gloss,gloss,gloss)
    m.specularPower=44
    m.emissiveColor=m.diffuseColor.scale(glow)
    return m
  }
  const skinColor=color(parts.skin)
  const skin=mat('skin',skinColor,.085)
  const blush=mat('ear warmth',Color3.Lerp(skinColor,color('#e47186'),.23))
  const lip=mat('lips',Color3.Lerp(skinColor,color('#a53e5c'),.55),.23)
  const darkLip=mat('smile line',Color3.Lerp(skinColor,color('#533049'),.65))
  const hair=mat('hair',parts.hairColor,.16)
  const sheen=mat('hair strands',parts.sheen,.24)
  const hairMid=mat('shaded locks',Color3.Lerp(color(parts.hairColor),color(parts.sheen),.36),.18)
  const white=mat('eye white','#ffefe8',.20)
  const iris=mat('iris',parts.eyes,.42)
  const limbal=mat('iris rim',Color3.Lerp(color(parts.eyes),color('#17223a'),.47))
  const pupil=mat('pupil and lashes','#241729',.13)
  const shine=mat('eye lights','#ffffff',.10,.80)
  const gold=mat('metal',parts.metal,.6,.14)
  const pearl=mat('pearls','#fff4e1',.5,.24)
  const stone=mat('cut gems',parts.accent,.7,.30)
  const fabric=mat('bodice',Color3.Lerp(color(parts.tail[0]),color(parts.accent),.24),.20)

  function ball(name,parent,m,x,y,z,rx,ry,rz,segments=18) {
    const mesh=CreateSphere(name,{diameter:2,segments},scene)
    mesh.parent=parent;mesh.material=m
    mesh.position.set(x,y,z)
    mesh.scaling.set(rx,ry,rz)
    return mesh
  }
  function tube(name,parent,m,points,radius) {
    const mesh=CreateTube(name,{path:points.map(p=>Vector3.FromArray(p)),radius,
      tessellation:8,cap:3},scene)
    mesh.parent=parent;mesh.material=m
    return mesh
  }
  function spindle(name,parent,m,a,b,width,depth=width) {
    const from=Vector3.FromArray(a),to=Vector3.FromArray(b)
    const center=Vector3.Center(from,to)
    const mesh=ball(name,parent,m,center.x,center.y,center.z,width,Vector3.Distance(from,to)*.62,depth,14)
    mesh.rotationQuaternion=Quaternion.FromUnitVectorsToRef(Vector3.Up(),to.subtract(from).normalize(),Quaternion.Identity())
    return mesh
  }
  function gem(name,parent,x,y,z,size) {
    const mesh=CreateIcoSphere(name,{radius:size,subdivisions:1,flat:true},scene)
    mesh.parent=parent;mesh.material=stone;mesh.position.set(x,y,z)
    return mesh
  }

  const shoulders=parts.body==='merman'?.327:.272
  const waist=parts.body==='merman'?.204:.185
  const torsoProfile=[[.250,.158,-.025],[.240,.156,.085],[waist,.142,.225],
    [shoulders*.87,.175,.41],[shoulders,.180,.56],[shoulders*.78,.143,.66],[.10,.103,.74]]
  const torso=surface(scene,'torso',body,26,36,(u,v)=>{
    const [x,z,y]=profile(torsoProfile,u), a=v*tau
    return [x*Math.sin(a),y,z*Math.cos(a)]
  },false,true).mesh
  torso.material=skin
  ball('neck',body,skin,0,.772,0,.101,.147,.100)
  const armNodes=[]
  for(const side of [-1,1]) {
    const shoulder=new TransformNode('shoulder',scene)
    shoulder.parent=body;shoulder.position.set(side*shoulders*.88,.548,.008)
    const elbow=new TransformNode('elbow',scene)
    elbow.parent=shoulder;elbow.position.y=-.276
    spindle('upper arm',shoulder,skin,[0,0,0],[0,-.28,0],.075,.073)
    spindle('forearm',elbow,skin,[0,0,0],[0,-.235,.004],.055,.051)
    ball('palm',elbow,skin,0,-.256,.010,.049,.068,.030,14)
    ball('thumb',elbow,skin,-side*.041,-.247,.027,.022,.039,.022,12)
    const wrist=ball('wrist bangle',elbow,gold,0,-.214,.005,.058,.028,.055,14)
    wrist.setEnabled(parts.adornment==='cuffs'||parts.tool!=='none')
    armNodes.push({shoulder,elbow,side})
  }

  const headShape=[[.001,.002,-.240],[.165,.139,-.208],[.235,.192,-.125],
    [.257,.218,-.006],[.255,.211,.104],[.200,.170,.213],[.001,.002,.276]]
  const face=surface(scene,'shaped face',head,38,44,(u,v)=>{
    const [width,depth,y]=profile(headShape,u)
    const a=v*tau, front=Math.cos(a)
    const jaw=1+(f.jaw-1)*Math.max(0,1-u*2.6)
    const cheeks=1+(f.cheek-1)*Math.exp(-(((u-.43)*7)**2))
    const socket=.012*Math.exp(-(((Math.abs(Math.sin(a))-.45)*6)**2)-(((y-.068)*16)**2))
    return [Math.sin(a)*width*jaw*cheeks,y,front*(depth-socket)+.011]
  },false,true).mesh
  face.material=skin
  const faceColors=[]
  const positions=face.getVerticesData(VertexBuffer.PositionKind)
  for(let i=0;i<positions.length;i+=3) {
    const x=Math.abs(positions[i]),y=positions[i+1],z=positions[i+2]
    const warmth=z>.05?.23*Math.exp(-(((x-.156)/.075)**2+((y+.037)/.049)**2)):0
    faceColors.push(1,1-warmth*.73,1-warmth*.30,1)
  }
  face.setVerticesData(VertexBuffer.ColorKind,faceColors)
  function faceDepth(x,y) {
    let lo=0, hi=1
    for(let i=0;i<14;i++) {
      const mid=(lo+hi)/2
      if(profile(headShape,mid)[2]<y) lo=mid
      else hi=mid
    }
    const u=(lo+hi)/2
    const [width,depth]=profile(headShape,u)
    const jaw=1+(f.jaw-1)*Math.max(0,1-u*2.6)
    const cheeks=1+(f.cheek-1)*Math.exp(-(((u-.43)*7)**2))
    return depth*Math.sqrt(Math.max(0,1-(x/(width*jaw*cheeks))**2))+.011
  }
  const eyeNodes=[]
  for(const side of [-1,1]) {
    ball('ear',head,skin,side*.241,-.045,.012,.047,.063,.034)
    ball('ear inset',head,blush,side*.258,-.047,.036,.018,.039,.009)
    const eyeRig=new TransformNode('eye',scene)
    eyeRig.parent=head;eyeRig.position.set(side*.106,.063,.183-f.seat)
    eyeRig.rotation.y=side*.18
    eyeRig.rotation.z=side*f.tilt
    eyeRig.scaling.set(f.eyes,f.eyes*f.open,1)
    ball('almond white',eyeRig,white,0,0,0,.085,.053,.048)
    ball('iris rim',eyeRig,limbal,-side*.003,.004,.042,.034,.039,.008)
    ball('iris',eyeRig,iris,-side*.003,.004,.049,.029,.033,.006)
    ball('pupil',eyeRig,pupil,-side*.002,.004,.054,.016,.023,.005)
    ball('large catchlight',eyeRig,shine,-.012,.020,.059,.010,.010,.003,12)
    ball('small catchlight',eyeRig,shine,.012,-.011,.059,.005,.005,.003,10)
    tube('upper lash',eyeRig,pupil,[[-.078,.009,.020],[-.061,.034,.036],[-.037,.047,.038],
      [0,.053,.040],[.039,.047,.036],[.066,.032,.030],[.081,.009,.021]],.0057)
    if(parts.body==='mermaid') tube('outer lash',eyeRig,pupil,
      [[side*.066,.026,.024],[side*.084,.032,.025],[side*.100,.044,.019]],.0043)
    eyeNodes.push(eyeRig)
    const brow=spindle('arched eyebrow',head,hair,[side*.053,.142+f.browLift,.183],
      [side*.166,.146+f.brow*.058+f.browLift,.159],.014,.009)
    brow.scaling.x*=parts.body==='merman'?1.25:1
    if(parts.freckles) for(let i=0;i<5;i++) {
      const x=.068+i*.025, z=.218-(x-.068)*.43
      ball('freckle',head,darkLip,side*x,-.025-(i%2)*.018,z,.0047,.0045,.0018,8)
    }
  }
  ball('nose bridge',head,skin,0,.003,.211,.031*f.nose,.053,.024)
  ball('nose tip',head,skin,0,-.037,.225,.039*f.nose,.022,.029)
  const w=.063+f.smile*.041
  let mouthOpen=0
  function mouth(u,v,raise=0) {
    const t=u*2-1
    const x=t*w
    const edge=-.112+t*t*.023+t*f.smileBias
    const y=edge-(1-t*t)*(f.mouth+mouthOpen*.050)*v
    return [x,y,faceDepth(x,y)+.003+raise]
  }
  const opening=surface(scene,'curved smile',head,24,7,(u,v)=>mouth(u,v),true,true)
  opening.mesh.material=darkLip
  const lipPath=Array.from({length:13},(_,i)=>mouth((i+1)/14,1,.002))
  const lowerLip=tube('soft lower lip',head,lip,lipPath,.006)
  if(f.mouth>.018) {
    const teeth=surface(scene,'small smile highlight',head,18,4,
      (u,v)=>mouth(.13+u*.74,.035+v*.34,.0015),false,true).mesh
    teeth.material=pearl
  }

  const cap=surface(scene,'sculpted hair cap',head,24,48,(u,v)=>{
    const a=v*tau
    const end=1.59-.57*Math.cos(a)+.15*Math.sin(a+.65)
    const p=.065+u*end
    const ripple=1+.013*Math.sin(a*9+p*5)
    return [Math.sin(a)*Math.sin(p)*.307*ripple,.025+.304*Math.cos(p),
      Math.cos(a)*Math.sin(p)*.272*ripple-.018]
  }).mesh
  cap.material=hair
  const flowing=[]
  function lock(name,from,to,width,shade=hairMid,parent=head) {
    return spindle(name,parent,shade,from,to,width,width*.66)
  }
  const short=['waves','crest','cloud','knots'].includes(parts.hair)
  if(parts.hair==='cloud') {
    const broad=parts.face==='moon'?1.12:.92
    for(let i=0;i<24;i++) {
      const a=i*2.39996
      const y=.172+(i%6)*(parts.face==='pebble'?.024:.032)+.039*Math.max(0,Math.cos(a))
      const r=.268-(y-.14)*.58
      const curl=ball('defined curl',head,i%6===0?hairMid:hair,
        broad*r*Math.sin(a),y,r*Math.cos(a)-.031,
        .085+(i%3)*.009,.077+(i%2)*.014,.087,14)
      curl.rotation.z=a*.27
    }
  } else {
    const flip=['sweep','bob'].includes(parts.hair)?-1:1
    const tall=parts.hair==='crest'?.04:0
    for(let i=0;i<5;i++) {
      const start=[flip*(-.162+i*.051),.231+Math.sin(i*.55)*.045+tall,.123-i*.015]
      const end=[flip*(.103+i*.030),.155-i*.014,.218-i*.020]
      lock('swept fringe',start,end,.072-i*.007,i%3===0?hairMid:hair)
      lock('silk glint',start.map((v,j)=>j===1?v+.021:j===2?v+.025:v),
        end.map((v,j)=>j===1?v+.016:j===2?v+.020:v),.011,i%2?hairMid:sheen)
    }
  }
  if(parts.hair==='knots') {
    for(const side of [-1,1]) {
      const x=side*.222
      ball('coiled bun',head,hair,x,.217,-.106,.126,.122,.125,18)
      for(let i=0;i<5;i++) {
        const a=i*tau/5
        const strand=ball('wrapped bun strand',head,i%2?hairMid:hair,
          x+.067*Math.sin(a),.217+.066*Math.cos(a),-.135,.064,.067,.093,12)
        strand.rotation.z=-a
      }
      ball('bun pin',head,pearl,x,.23,-.005,.033,.038,.024,12)
    }
  }
  for(const side of [-1,1]) {
    if(short) {
      lock('sideburn',[side*.227,.168,.112],[side*.240,-.076,.054],.041,hair)
      continue
    }
    const pivot=new TransformNode('floating lock anchor',scene)
    pivot.parent=head
    pivot.position.set(side*.196,.082,-.115)
    if(parts.hair==='bob') {
      for(let i=0;i<4;i++) {
        const x=side*(.048-i*.048)
        lock('curved bob', [x,.087,-i*.042], [x+side*.037,-.24+i*.020,-.10-i*.044],
          .067,i%2?hairMid:hair,pivot)
      }
    } else if(parts.hair==='braids') {
      for(let i=0;i<8;i++) {
        const x=side*(.062+Math.sin(i*.58)*.049)
        const z=-.045-i*.022
        for(const offset of [-1,1]) ball('braid weave',pivot,offset===1?hairMid:hair,
          x+offset*.035,-.09-i*.075,z,.066-i*.003,.058,.067-i*.003,12).rotation.z=offset*.45
      }
      ball('braid clasp',pivot,gold,side*.03,-.68,-.202,.054,.03,.047)
    } else {
      for(let i=0;i<4;i++) {
        const length=(parts.hair==='cascade'?.77:parts.hair==='ribbon'?.66:.52)+i*.037
        const from=[side*(.072-i*.041),0,-i*.042]
        const middle=[side*(.096-i*.035),-length*.51,-.135-i*.039]
        const to=[side*(.15-i*.047),-length,-.204-i*.049]
        if(parts.hair==='ribbon') {
          middle[0]+=side*(i%2?-.042:.073)
          to[0]+=side*(i%2?.040:-.062)
        }
        lock('waterborne hair',from,middle,.071,i===1?hairMid:hair,pivot)
        lock('floating hair ends',middle,to,.055,i===1?hairMid:hair,pivot)
        lock('fine hair ribbon',middle.map((v,j)=>j===2?v+.047:v),to,.013,hairMid,pivot)
      }
    }
    flowing.push({pivot,side})
  }

  if(['shells','scallop','pearl-shell','kelp'].includes(parts.top)) {
    const lay=parts.top==='scallop' ? -.06 : parts.top==='kelp' ? -.21 : .02
    const pearlShell=parts.top==='pearl-shell'
    const kelp=parts.top==='kelp'
    const blade=kelp?mat('kelp embroidery',Color3.Lerp(color(parts.accent),color(parts.tail[0]),.42),.12):null
    tube('shell neckline',body,gold,[[-.24,.49,.095],[-.135,.402,.179],[0,.361,.184],
      [.135,.402,.179],[.24,.49,.095]],.012)
    for(const side of [-1,1]) {
      const cup=new TransformNode('scallop ornament',scene)
      cup.parent=body;cup.position.set(side*.124,.432,.151);cup.rotation.z=side*lay
      ball('scallop cup',cup,pearlShell?pearl:fabric,0,0,0,.121,.113,.068)
      if(kelp) spindle('overlapping kelp blade',cup,blade,[-side*.075,-.051,.056],
        [side*.092,.078,.063],.039,.020)
      for(let i=-2;i<=2;i++) {
        const a=i*.39
        const mesh=spindle('raised shell ribs',cup,pearlShell?stone:i%2?pearl:stone,
          [0,-.080,.055],[Math.sin(a)*.099,.082*Math.cos(a),.040],.019,.015)
        mesh.rotationQuaternion.normalize()
      }
      ball('shell pearl',cup,pearl,0,-.080,.072,.025,.025,.020)
      if(pearlShell) for(const x of [-.072,0,.072])
        ball('pearl inlay',cup,gold,x,.078,.061,.014,.016,.012,10)
    }
    gem('neckline gem',body,0,.360,.209,.035)
  } else if(parts.top==='harness') {
    for(const side of [-1,1]) {
      tube('crossed sea silk',body,fabric,[[side*.242,.627,.082],[side*.143,.496,.165],
        [0,.357,.179],[-side*.092,.251,.142]],.030)
      tube('gold seam',body,gold,[[side*.248,.627,.096],[side*.152,.496,.182],
        [0,.357,.206],[-side*.092,.251,.157]],.008)
    }
    gem('harness clasp',body,0,.366,.207,.054)
  }
  if(parts.adornment==='tiara' || parts.adornment==='pearls') {
    for(const side of [-1,1]) {
      ball('earring pearl',head,pearl,side*.257,-.096,.060,.025,.030,.025)
      gem('earring drop',head,side*.267,-.139,.060,.023)
    }
  }
  if(parts.adornment==='tiara') {
    tube('gold tiara',head,gold,[[-.190,.205,.139],[-.10,.230,.173],[0,.283,.192],
      [.10,.230,.173],[.190,.205,.139]],.013)
    gem('crown center',head,0,.273,.205,.043).scaling.y=1.32
    for(const side of [-1,1]) gem('crown accent',head,side*.102,.228,.177,.023)
  }
  if(parts.adornment==='pearls') for(let i=-4;i<=4;i++) {
    ball('necklace bead',body,pearl,i*.029,.621+Math.abs(i)*.014,.129+(.035-Math.abs(i)*.006),
      .016,.016,.016,12)
  }

  let staff
  if(parts.tool!=='none') {
    staff=new TransformNode(parts.tool,scene)
    staff.parent=armNodes[1].elbow
    staff.position.set(.015,-.268,.027)
    staff.rotation.set(.20,0,-.12)
    spindle('staff grip',staff,gold,[0,-.50,0],[0,.52,0],.018,.018)
    for(const y of [-.43,.25,.38]) ball('wrapped grip ring',staff,fabric,0,y,0,.026,.018,.026,12)
    if(parts.tool==='trident') {
      tube('curved prongs',staff,gold,[[-.160,.668,0],[-.145,.47,0],[-.077,.419,0],
        [0,.397,0],[.077,.419,0],[.145,.47,0],[.160,.668,0]],.014)
      spindle('central tine',staff,gold,[0,.46,0],[0,.74,0],.017)
      for(const [x,y] of [[-.16,.68],[0,.75],[.16,.68]]) gem('tine jewel',staff,x,y,0,.022)
    } else {
      const ring=CreateTorus('scepter halo',{diameter:.225,thickness:.014,tessellation:28},scene)
      ring.parent=staff;ring.material=gold;ring.position.y=.57;ring.rotation.x=Math.PI/2
      gem('scepter crystal',staff,0,.57,0,.083).scaling.y=1.36
      for(const x of [-.106,.106]) ball('halo pearl',staff,pearl,x,.57,0,.018,.018,.018)
    }
  }

  const scales=mat('iridescent scales','#ffffff',.43,.05)
  const texture=new DynamicTexture(parts.id+' scale pattern',{width:256,height:512},scene,true)
  const ctx=texture.getContext()
  const ombre=ctx.createLinearGradient(0,0,0,512)
  parts.tail.forEach((hex,i)=>ombre.addColorStop(i*.5,hex))
  ctx.fillStyle=ombre;ctx.fillRect(0,0,256,512)
  const scaleAccent=parts.finColors?.[0]??parts.accent
  for(let y=0;y<33;y++) for(let x=-1;x<=16;x++) {
    const px=x*16+y%2*8, py=y*16
    if(((x+Math.floor(y*.43))*7+3*y)%13===0 && y>3 && y<29) {
      ctx.fillStyle=scaleAccent+'66'
      ctx.beginPath()
      ctx.ellipse(px,py+6,5.3,3.4,0,0,tau)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(px-8,py);ctx.quadraticCurveTo(px,py+14,px+8,py)
    ctx.strokeStyle='rgba(231,255,255,.20)';ctx.lineWidth=1.2;ctx.stroke()
    if((x*17+y*13)%11===0) {
      ctx.fillStyle='rgba(255,250,246,.30)';ctx.fillRect(px-1,py+4,2,2)
    }
  }
  texture.update()
  scales.diffuseTexture=texture
  const [finColor,rayColor]=parts.finColors??parts.tail.slice(1)
  const finDark=mat('fluke base',finColor,.24,.10)
  const finSkin=mat('fluke membrane','#ffffff',.28,.055)
  finSkin.backFaceCulling=false
  const finTexture=new DynamicTexture(parts.id+' fluke patterns',{width:128,height:256},scene,true)
  const finCtx=finTexture.getContext()
  finCtx.fillStyle=finColor
  finCtx.fillRect(0,0,128,256)
  const finGradient=finCtx.createLinearGradient(0,0,0,256)
  finGradient.addColorStop(0,rayColor+'75')
  finGradient.addColorStop(.63,rayColor+'08')
  finGradient.addColorStop(1,finColor)
  finCtx.fillStyle=finGradient
  finCtx.fillRect(0,0,128,256)
  for(const v of [.16,.34,.55,.77,.94]) {
    const x=128*v
    finCtx.beginPath()
    finCtx.moveTo(x,256)
    finCtx.quadraticCurveTo(x+3,137,x+2,0)
    finCtx.strokeStyle=rayColor+'a6'
    finCtx.lineWidth=2.2
    finCtx.stroke()
  }
  finTexture.update()
  finSkin.diffuseTexture=finTexture
  const finJoint=new TransformNode('tail fin hinge',scene)
  finJoint.parent=body
  const finProfile=finProfiles[parts.fin]
  ball('fluke root',finJoint,finDark,0,-.035,.002,.087,.092,.048,18)
  const finLobes=[]
  for(const side of [-1,1]) {
    function finPoint(u,v) {
      const [span,sweep,chord]=profile(finProfile,u)
      return [side*span,-sweep+Math.sin(v*Math.PI)*.025-chord*v,(v-.25)*chord*.82+.055*Math.sin(u*Math.PI)]
    }
    const hinge=new TransformNode('flexing fluke',scene)
    hinge.parent=finJoint
    finLobes.push({hinge,side})
    const lobe=surface(scene,'flowing fin lobe',hinge,24,14,finPoint).mesh
    lobe.material=finSkin
  }
  const belt=CreateTorus('hip circlet',{diameter:1,thickness:.044,tessellation:48},scene)
  belt.parent=body;belt.material=gold;belt.scaling.set(.510,.50,.338);belt.position.y=.044
  gem('hip brooch',body,0,.036,.184,.039)
  const tail=surface(scene,'flexible scaled tail',body,35,34,(u,v)=>{
    const [x,z]=profile(tailShape,u),a=v*tau
    return [x*Math.sin(a),.045-u*1.54,z*Math.cos(a)]
  },true)
  tail.mesh.material=scales

  const centers=Array.from({length:36},()=>[0,0,0,0])
  const tailRadii=centers.map((_,i)=>profile(tailShape,i/(centers.length-1)))
  function pose(time,{stroke=1,swimming=true,glance=0,greeting,greetingAge=0,
    greetingWeight=0,speech=0}={}) {
    const nod=Math.sin(Math.PI*Math.max(0,Math.min(1,(greetingAge-.36)/1.65)))
    const bow=greeting==='bow'?nod*greetingWeight:0
    const gain=swimming?Math.min(1,Math.max(0,stroke))*(1-.72*greetingWeight):.15
    const cycle=time*tau*(.80+.25*gain)
    body.rotation.x=(swimming?(1.03+.22*gain)*(1-.79*greetingWeight):0)+Math.sin(cycle)*.061*gain+bow*.32
    body.rotation.z=Math.sin(cycle*.49)*.078*gain
    head.rotation.x=(swimming?(-.87+.04*gain)*(1-.80*greetingWeight):0)+Math.sin(cycle+.36)*.041*gain+bow*.21
    head.rotation.y=Math.sin(time*1.21)*.105+glance*(1-greetingWeight)
    head.rotation.z=greeting==='hand-to-heart'?greetingWeight*.115:
      greeting==='flourish'?-greetingWeight*.105*nod:0
    root.position.y=Math.sin(cycle)*.040*gain
    const blink=1-Math.exp(-((((time+.61)%4.7-3.82)*27)**2))*.93
    for(const eye of eyeNodes) eye.scaling.y=f.eyes*f.open*blink
    if(Math.abs(speech-mouthOpen)>.035 || (!speech && mouthOpen)) {
      mouthOpen=speech
      opening.update((u,v)=>mouth(u,v))
      lowerLip.setEnabled(mouthOpen<.12)
    }
    for(const {shoulder,elbow,side} of armNodes) {
      const toolArm=side===1 && parts.tool!=='none'
      shoulder.rotation.z=side*(.25+gain*(.24+.13*Math.sin(cycle*.5+side)))
      shoulder.rotation.x=toolArm?-.44-gain*.18:(-.12+gain*(.41+.22*Math.sin(cycle*.5+side*.74)))
      elbow.rotation.x=toolArm?-.63-gain*.23:(-.25+gain*.19*Math.cos(cycle*.5+side*.74))
      shoulder.rotation.y=0
      elbow.rotation.z=0
      elbow.rotation.y=0
      if(side===-1 && greetingWeight) {
        let raise=0, reach=0, bend=0, fold=0
        if(greeting==='wave') {
          raise=1.20
          reach=-.26
          bend=.84+.40*Math.sin(greetingAge*12)
          fold=-.32
        } else if(greeting==='hand-to-heart') {
          raise=-.13
          reach=-.74
          bend=-1.02
          fold=-.91
        } else if(greeting==='flourish') {
          raise=.65+.59*nod
          reach=-.72+.29*nod
          bend=.40+.31*Math.sin(greetingAge*5)
          fold=-.37
        } else {
          reach=-.48*nod
          fold=-.56*nod
        }
        shoulder.rotation.z-=raise*greetingWeight
        shoulder.rotation.x+=reach*greetingWeight
        elbow.rotation.z=-bend*greetingWeight
        if(greeting==='wave') elbow.rotation.y=.32*Math.sin(greetingAge*12)*greetingWeight
        elbow.rotation.x+=fold*greetingWeight
      }
    }
    for(const {pivot,side} of flowing) {
      pivot.rotation.x=(swimming?.32:0)+Math.sin(cycle*.65+side)*gain*.15
      pivot.rotation.z=side*(.09+Math.sin(cycle*.64+side)*gain*.08)
    }
    if(staff) staff.rotation.set(1.00+gain*.55+Math.sin(cycle)*.07,.10,-.18)
    stone.emissiveColor.copyFrom(stone.diffuseColor).scaleInPlace(.21+.17*Math.pow(.5+.5*Math.sin(time*3.4),4))
    // Integrate a travelling bend down the body. Consecutive rings are a fixed
    // distance apart, and rotate with the local tangent instead of stretching.
    const ringStep=1.54/(centers.length-1)
    let y=.045, z=0
    for(let i=0;i<centers.length;i++) {
      const u=i/(centers.length-1)
      const angle=(.14+Math.sin(cycle-u*4.08)*.83*gain)*u**1.28
      const center=centers[i]
      if(i) {
        const middle=(centers[i-1][3]+angle)/2
        y-=Math.cos(middle)*ringStep
        z+=Math.sin(middle)*ringStep
      }
      center[0]=Math.sin(cycle*.48-u*2.7)*u*u*.092*gain
      center[1]=y
      center[2]=z
      center[3]=angle
    }
    tail.update((u,v)=>{
      const i=Math.round(u*(centers.length-1))
      const ring=centers[i]
      const [rx,rz]=tailRadii[i]
      const a=v*tau, z=rz*Math.cos(a)
      return [ring[0]+rx*Math.sin(a),ring[1]+z*Math.sin(ring[3]),
        ring[2]+z*Math.cos(ring[3])]
    })
    const [endX,endY,endZ,angle]=centers.at(-1)
    finJoint.position.set(endX,endY,endZ)
    finJoint.rotation.x=-angle+Math.sin(cycle-4.82)*.20*gain
    finJoint.rotation.z=(endX-centers.at(-2)[0])/ringStep
    for(const {hinge,side} of finLobes) hinge.rotation.y=side*Math.sin(cycle-4.48)*.13*gain
  }
  return {root,pose}
}
