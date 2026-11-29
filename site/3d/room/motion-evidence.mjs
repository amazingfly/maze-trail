// Linear acceleration is a short-lived motion cue. ARCore still supplies
// translation. A quiet sensor can challenge a sudden shift only after the
// tracked pose was already steady.
export class MotionEvidence {
  clear() {
    this.at=-Infinity
    this.quietSince=Infinity
    this.poseAt=-Infinity
    this.stillSince=Infinity
    this.reference=null
  }

  read(acceleration,now) {
    const {x,y,z}=acceleration??{}
    if(![x,y,z].every(Number.isFinite)) return
    if(now-this.at>.30 || Math.hypot(x,y,z)>.36) this.quietSince=now
    this.at=now
  }

  observe(position,now) {
    const p=this.reference
    if(!p || now-this.poseAt>.45 || Math.hypot(p.x-position.x,p.y-position.y,p.z-position.z)>.13) {
      this.reference={x:position.x,y:position.y,z:position.z}
      this.stillSince=now
    }
    this.poseAt=now
  }

  still(now) {
    return now-this.at<.28 && now-this.poseAt<.45 &&
      now-this.quietSince>.48 && now-this.stillSince>.48
  }

  constructor() {this.clear()}
}
