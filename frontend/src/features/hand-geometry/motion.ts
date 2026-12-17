import type {GeometryState,HandGeometry} from './geometry'
export interface TrailPoint{x:number;y:number;nx:number;ny:number;at:number}
export interface MotionState{target:'j'|'z';status:'waiting'|'capturing'|'insufficient'|'captured';reason:string;points:TrailPoint[];pathLength:number;durationMs:number;recognitionAvailable:false;segmentPhase:'armed'|'moving'|'ended';directionChanges:number}
export class MotionCapture{
 private state:MotionState;private lastHand='';private started=0;private origin:{x:number;y:number;scale:number}|null=null;private ended=false;private movingAt=0;private quietSince=0;private anchorTip:{nx:number;ny:number}|null=null;private lastDirection=0;private lastObservationAt=0
 private target:'j'|'z'
 constructor(target:'j'|'z'){this.target=target;this.state=this.empty()}
 private empty():MotionState{return {target:this.target,status:'waiting',reason:'Hold the required handshape, then move.',points:[],pathLength:0,durationMs:0,recognitionAvailable:false,segmentPhase:'armed',directionChanges:0}}
 reset(){this.state=this.empty();this.lastHand='';this.started=0;this.origin=null;this.ended=false;this.movingAt=0;this.quietSince=0;this.anchorTip=null;this.lastDirection=0;this.lastObservationAt=0;return this.state}
 snapshot(){return this.state}
 update(geometry:GeometryState,now:number):MotionState{
  const hand=geometry.hands[0];let last=this.state.points.at(-1)
  if(geometry.status!=='ready'||geometry.hands.length!==1||!hand?.reliable||now-geometry.at>650){this.reset();this.state.reason='One clear hand is required.';return this.state}
  if(this.lastHand&&this.lastHand!==hand.handedness||this.lastObservationAt>0&&(geometry.at-this.lastObservationAt>500||geometry.at-this.lastObservationAt<0)){this.reset();last=undefined}
  if(!motionHandshape(hand,this.target)){this.reset();this.state.reason=this.target==='j'?'Extend the pinky and fold the other fingers.':'Extend the index and fold the other fingers.';return this.state}
  this.lastObservationAt=geometry.at
  if(this.ended)return this.state
  this.lastHand=hand.handedness;if(!this.started)this.started=geometry.at
  const tip=hand.points[this.target==='j'?20:8]!,wrist=hand.points[0]!,aspect=hand.aspect||1,scale=Math.hypot((hand.points[9]!.x-wrist.x)*aspect,hand.points[9]!.y-wrist.y)
  if(scale<.025){this.reset();return this.state}
  if(!this.origin)this.origin={x:wrist.x,y:wrist.y,scale}
  const nx=(tip.x-this.origin.x)*aspect/this.origin.scale*(hand.handedness==='Left'?-1:1),ny=(tip.y-this.origin.y)/this.origin.scale,p:TrailPoint={x:tip.x,y:tip.y,nx:last?.nx===undefined?nx:last.nx*.35+nx*.65,ny:last?.ny===undefined?ny:last.ny*.35+ny*.65,at:geometry.at}
  const step=last?Math.hypot(p.nx-last.nx,p.ny-last.ny):0
  // Engineering segmentation guards, not learned J/Z decision thresholds.
  if(step>.75){this.reset();this.state.reason='Tracking discontinuity; hold still and retry.';return this.state}
  if(!this.anchorTip)this.anchorTip={nx:p.nx,ny:p.ny}
  const displacement=Math.hypot(p.nx-this.anchorTip.nx,p.ny-this.anchorTip.ny)
  if(!this.movingAt&&displacement>.12)this.movingAt=geometry.at
  if(this.movingAt){if(step<.035){if(!this.quietSince)this.quietSince=geometry.at}else this.quietSince=0}
  const direction=step>.05?Math.atan2(p.ny-last!.ny,p.nx-last!.nx):this.lastDirection
  const turn=step>.05&&this.state.points.length>2&&Math.abs(Math.atan2(Math.sin(direction-this.lastDirection),Math.cos(direction-this.lastDirection)))>Math.PI/3?1:0
  this.lastDirection=direction
  const points=[...this.state.points,p].slice(-80),length=this.state.pathLength+step,duration=geometry.at-(this.movingAt||this.started)
  const enough=!!this.movingAt&&duration>700&&length>.8&&points.length>=8
  this.state={...this.state,status:enough?'captured':'capturing',segmentPhase:this.movingAt?'moving':'armed',reason:enough?'Trajectory captured. J/Z recognition is not validated.':this.movingAt?'Recording handshape-gated movement.':'Handshape ready; move to start the trajectory.',points,pathLength:length,durationMs:duration,directionChanges:this.state.directionChanges+turn}
  const quietEnd=this.quietSince>0&&geometry.at-this.quietSince>=650
  if(quietEnd||geometry.at-this.started>4500){this.ended=true;this.state.segmentPhase='ended';this.state.status=enough?'captured':'insufficient';this.state.reason=enough?'Segment ended; verified temporal references are unavailable.':'Insufficient movement; reset and retry.'}
  return this.state
 }
}
export function motionHandshape(hand:HandGeometry,target:'j'|'z'){
 const straight=(f:'index'|'middle'|'ring'|'pinky')=>hand.angles[f][1]!>150&&hand.angles[f][2]!>145&&hand.extension[f]>.82
 const folded=(f:'index'|'middle'|'ring'|'pinky')=>hand.angles[f][1]!<145||hand.extension[f]<.75
 return target==='j'?straight('pinky')&&folded('index')&&folded('middle')&&folded('ring'):straight('index')&&folded('middle')&&folded('ring')&&folded('pinky')
}

/** Comparison primitive only. Live J/Z acceptance stays disabled until reviewed time-series references exist. */
export function trajectoryDistance(a:{nx:number;ny:number}[],b:{nx:number;ny:number}[]){
 if(a.length<8||b.length<8)return Infinity
 const normalize=(p:{nx:number;ny:number}[])=>{const start=p[0]!,scale=Math.max(...p.map(v=>Math.hypot(v.nx-start.nx,v.ny-start.ny)));return scale<.1?null:p.map(v=>({x:(v.nx-start.nx)/scale,y:(v.ny-start.ny)/scale}))}
 const x=normalize(a),y=normalize(b);if(!x||!y)return Infinity
 let last=Array<number>(y.length+1).fill(Infinity);last[0]=0
 for(let i=1;i<=x.length;i++){const row=Array<number>(y.length+1).fill(Infinity);for(let j=1;j<=y.length;j++)row[j]=Math.hypot(x[i-1]!.x-y[j-1]!.x,x[i-1]!.y-y[j-1]!.y)+Math.min(row[j-1]!,last[j]!,last[j-1]!);last=row}
 return last[y.length]!/(x.length+y.length)
}


export interface TemporalReference{target:'j'|'z';handedness:'Left'|'Right';points:{nx:number;ny:number}[];maxDistance:number;reviewed:boolean;source:string}
/** Matching is gated by reviewed filmed references. No such reference is bundled. */
export function matchTemporalReference(state:MotionState,handedness:string,references:TemporalReference[]){
 const eligible=references.filter(r=>r.reviewed&&r.source&&r.target===state.target&&r.handedness===handedness&&Number.isFinite(r.maxDistance)&&r.maxDistance>0)
 if(!eligible.length)return {status:'unavailable' as const,distance:null,reason:'No reviewed same-hand temporal reference.'}
 if(state.segmentPhase!=='ended'||state.status!=='captured'||state.points.length<8||state.pathLength<=.8||state.durationMs<700)return {status:'rejected' as const,distance:null,reason:'Incomplete or insufficient handshape-gated movement.'}
 const matches=eligible.map(r=>({distance:trajectoryDistance(state.points,r.points),limit:r.maxDistance})).sort((a,b)=>a.distance-b.distance),best=matches[0]!
 return {status:best.distance<=best.limit?'candidate' as const:'rejected' as const,distance:best.distance,reason:'Experimental trajectory comparison only; no verified mastery.'}
}
