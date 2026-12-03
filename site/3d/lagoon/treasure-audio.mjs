export class TreasureAudio {
  start() {
    const Context=window.AudioContext || window.webkitAudioContext
    if(!Context) return
    this.context??=new Context()
    this.context.resume().catch(()=>{})
  }

  play(cue) {
    const audio=this.context
    if(audio?.state!=='running') return
    const begin=audio.currentTime+.012
    const notes=cue==='dolphin' ? [[970,1870,.11],[1540,840,.10],[1320,2280,.16]] :
      cue==='pulse' ? [[320,730,.13],[490,1140,.17]] :
      [[523,659,.16],[659,784,.18],[784,1047,.23]]
    notes.forEach(([from,to,duration],i)=>{
      const osc=audio.createOscillator()
      const volume=audio.createGain()
      const start=begin+i*(cue==='dolphin'?.12:.065)
      osc.type=cue==='pulse'?'triangle':'sine'
      osc.frequency.setValueAtTime(from,start)
      osc.frequency.exponentialRampToValueAtTime(to,start+duration)
      volume.gain.setValueAtTime(.0001,start)
      volume.gain.exponentialRampToValueAtTime(cue==='dolphin'?.055:.085,start+.026)
      volume.gain.exponentialRampToValueAtTime(.0001,start+duration)
      osc.connect(volume).connect(audio.destination)
      osc.start(start)
      osc.stop(start+duration+.015)
    })
  }
}
