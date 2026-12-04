import { greetingLines } from './greeting-lines.mjs'

export class GreetingAudio {
  buffers=new Map()
  source=null

  preload(context) {
    if(!context) return
    for(const line of greetingLines) for(const voice of [line.mermaid,line.merman]) {
      if(this.buffers.has(voice.file)) continue
      const buffer=fetch('./merfolk/voices/'+voice.file)
        .then(response=>response.ok?response.arrayBuffer():null)
        .then(bytes=>bytes?context.decodeAudioData(bytes):null)
        .catch(()=>null)
      this.buffers.set(voice.file,buffer)
    }
  }

  play(context,voice,stillSpeaking) {
    this.stop()
    const request={}
    this.request=request
    this.buffers.get(voice.file)?.then(buffer=>{
      if(!buffer || this.request!==request || context.state!=='running' || !stillSpeaking()) return
      const source=context.createBufferSource()
      const gain=context.createGain()
      gain.gain.value=.48
      source.buffer=buffer
      source.connect(gain).connect(context.destination)
      this.source=source
      source.onended=()=>{if(this.source===source) this.source=null}
      source.start()
    })
  }

  stop() {
    this.request=null
    this.source?.stop()
    this.source=null
  }
}
