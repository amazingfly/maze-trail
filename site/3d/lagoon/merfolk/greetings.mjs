import { greetingLines } from './greeting-lines.mjs'

export const gestures=['wave','bow','hand-to-heart','flourish']
export const speechStart=.62

export function chooseGreeting(body,previous,random=Math.random) {
  const picks=gestures.filter(gesture=>gesture!==previous?.gesture)
  const lines=greetingLines.filter(line=>line.text!==previous?.text)
  const gesture=picks[Math.floor(random()*picks.length)]
  const {text,[body]:voice}=lines[Math.floor(random()*lines.length)]
  return {gesture,text,voice,duration:Math.max(3.1,speechStart+voice.duration+.68)}
}

export function greetingBlend(age,duration) {
  const t=Math.max(0,Math.min(1,age/.53,(duration-age)/.61))
  return t*t*(3-2*t)
}

export function speechMouth(voice,seconds) {
  const position=seconds*25
  if(position<0 || seconds>=voice.duration) return 0
  const i=Math.floor(position)
  const a=Number(voice.mouth[i]??0), b=Number(voice.mouth[i+1]??0)
  return (a+(b-a)*(position-i))/9
}
