// Original synthesized cues. Each row is waveform, Hz start/end, duration,
// peak gain, onset and attack time in seconds. Layers share one pitch variation.
const cues={
  shot:[
    ['triangle',1430,260,.18,.27,0,.006],['sine',2390,540,.10,.13,.012,.005],
    ['noise',4900,880,.075,.13,0,.004],['triangle',770,255,.16,.086,.095,.012],['sine',1120,410,.16,.064,.145,.009]],
  vapor:[
    ['noise',3100,630,.32,.22,0,.012],['sine',610,1240,.21,.14,.01,.022],
    ['triangle',980,1690,.26,.09,.082,.024],['sine',1480,2190,.30,.065,.16,.019]],
  crack:[
    ['triangle',175,68,.18,.23,0,.009],['noise',2400,310,.15,.35,0,.007],
    ['noise',1670,450,.17,.25,.24,.009],['triangle',190,82,.14,.16,.48,.008]],
  break:[
    ['noise',2700,190,.40,.43,0,.006],['triangle',155,55,.37,.34,0,.008],
    ['noise',1950,510,.13,.19,.17,.006],['noise',840,230,.16,.16,.29,.008]],
  raptorWarn:[
    ['noise',1670,470,.46,.38,0,.043],['triangle',192,340,.31,.28,.026,.032],
    ['sawtooth',490,790,.19,.17,.24,.017],['noise',2630,1240,.16,.18,.47,.018]],
  raptorCry:[
    ['sawtooth',580,1190,.16,.25,0,.013],['triangle',1070,390,.42,.36,.082,.023],
    ['sine',2050,810,.27,.16,.104,.019],['triangle',780,295,.25,.22,.26,.020],
    ['noise',4220,810,.45,.35,.029,.019],['sawtooth',660,270,.19,.12,.32,.013]],
  domerWarn:[
    ['triangle',170,97,.34,.37,0,.035],['noise',1230,350,.31,.33,.05,.028],
    ['triangle',216,131,.26,.30,.28,.018],['sawtooth',116,82,.19,.14,.37,.028]],
  domerCry:[
    ['triangle',233,408,.17,.39,0,.023],['sawtooth',354,104,.47,.24,.10,.030],
    ['sine',130,57,.44,.26,.038,.028],['triangle',510,175,.40,.21,.115,.020],
    ['noise',2050,275,.54,.42,.062,.032],['triangle',210,120,.23,.18,.33,.022]],
  flame:[
    ['noise',1420,540,.26,.36,0,.013],['triangle',124,68,.21,.12,0,.018]],
  ignite:[
    ['noise',3100,740,.24,.36,0,.008],['sawtooth',700,1130,.16,.20,0,.012],
    ['triangle',1150,580,.28,.27,.10,.028]],
  burnCry:[
    ['sawtooth',790,1460,.16,.20,0,.012],['triangle',1310,500,.36,.30,.094,.018],
    ['noise',3900,1330,.33,.21,.04,.025]],
  burnOut:[
    ['noise',1770,180,.41,.31,0,.035],['triangle',154,67,.31,.14,0,.041]],
  bossRoar:[
    ['triangle',172,85,.64,.40,0,.042],['sawtooth',243,103,.69,.21,.08,.073],
    ['noise',1220,158,.79,.40,.04,.058],['triangle',204,122,.24,.19,.36,.039]],
  raptorHit:[
    ['noise',4500,430,.23,.44,0,.006],['triangle',680,178,.26,.30,.016,.010],
    ['sine',145,46,.30,.25,.018,.010],['noise',2600,530,.17,.21,.072,.007]],
  domerHit:[
    ['sine',170,51,.43,.38,0,.009],['triangle',602,155,.30,.32,.012,.010],
    ['noise',2550,240,.39,.39,.01,.011],['triangle',298,128,.24,.14,.13,.014]]
}
export function encounterSound(audio,type,kind,pan=0,distance=1,variation=Math.random()) {
  const title={warn:'Warn',cry:'Cry',hit:'Hit'}[type]
  const name=title?(kind??'raptor')+title:type
  const layers=cues[name]
  if(!layers) return
  const pitch=(.88+variation*.24)*(kind==='domer' && /^(ignite|burnCry)$/.test(type)?.67:1), gain=1/(1+.21*Math.max(0,distance-.6))
  for(const [wave,from,to,time,level,delay,attack] of layers)
    audio.voice({start:from*pitch,end:to*pitch,time,gain:level*gain,delay,attack,pan,
      type:wave==='noise'?'sine':wave,noise:wave==='noise'})
}

export function soundPan(look,dx,dz) {
  const scale=Math.hypot(look.x,look.z)*Math.hypot(dx,dz)
  return scale<.001?0:Math.max(-.88,Math.min(.88,(dz*look.x-dx*look.z)/scale))
}
