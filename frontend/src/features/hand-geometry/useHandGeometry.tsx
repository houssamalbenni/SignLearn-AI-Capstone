import {useEffect,useRef,useState} from 'react'
import type {RefObject} from 'react'
import {emptyGeometry,measure,skeletonEdges} from './geometry'
import type {GeometryState,Point} from './geometry'
const inactiveGeometry=emptyGeometry()
export function useHandGeometry(video:RefObject<HTMLVideoElement|null>,running:boolean){
 const [state,setState]=useState<GeometryState>(emptyGeometry),generation=useRef(0)
 useEffect(()=>{
  const epoch=++generation.current;if(!running){return}
  let dead=false,failed=false,busy=false,ready=false,lastMedia=-1,nextAt=0,timer:ReturnType<typeof setTimeout>|undefined,deadline:ReturnType<typeof setTimeout>|undefined
  if(typeof Worker==='undefined'||typeof createImageBitmap!=='function'){setState({...emptyGeometry(),status:'error',error:'Browser hand geometry is unsupported'});return}
  const worker=new Worker('/mediapipe/hand-worker.js');const current=()=>!dead&&!failed&&epoch===generation.current
  const publish=(s:GeometryState)=>{if(current())setState(s)}
  const fail=()=>{if(!current())return;publish({...emptyGeometry(),status:'error',error:'Hand geometry unavailable'});failed=true;busy=false;ready=false;clearTimeout(timer);clearTimeout(deadline);worker.terminate()}
  function schedule(delay:number){if(current()){clearTimeout(timer);timer=setTimeout(()=>{void tick()},Math.max(0,delay))}}
  async function tick(){
   if(!current())return
   const v=video.current
   if(!ready||busy||document.hidden||!v||v.readyState<2||v.currentTime===lastMedia){schedule(32);return}
   const at=performance.now()
   if(at<nextAt){schedule(nextAt-at);return}
   busy=true;lastMedia=v.currentTime;nextAt=at+125
   deadline=setTimeout(fail,3000)
   try{const bitmap=await createImageBitmap(v);if(!current()){bitmap.close();return}worker.postMessage({type:'frame',bitmap,at},[bitmap])}catch{fail()}
   // Completion schedules the next fresh frame. No periodic polling slot or historical frame is queued.
  }
  worker.onerror=fail;worker.onmessage=({data})=>{
   if(!current())return
   if(data.type==='ready'){clearTimeout(deadline);ready=true;publish({...emptyGeometry(),status:'ready'});schedule(0)}
   if(data.type==='error')fail()
   if(data.type==='result'){clearTimeout(deadline);busy=false;const v=video.current;if(!v)return;const hands=(data.result.landmarks as Point[][]).map((points,i)=>measure(points,data.result.worldLandmarks[i],data.result.handedness[i]?.[0]?.categoryName??'Unknown',data.result.handedness[i]?.[0]?.score??0,v.videoWidth,v.videoHeight)).filter((h):h is NonNullable<typeof h>=>!!h);publish({status:'ready',at:data.at,hands,latencyMs:data.latencyMs});schedule(Math.max(0,nextAt-performance.now()))}
  }
  deadline=setTimeout(fail,20000)
  worker.postMessage({type:'init'});publish({...emptyGeometry(),status:'loading'})
  return ()=>{dead=true;clearTimeout(timer);clearTimeout(deadline);worker.terminate()}

 },[video,running])
 return running?state:inactiveGeometry
}
export function HandSkeleton({geometry,mirror,visible,trajectory=[]}:{geometry:GeometryState;mirror:boolean;visible:boolean;trajectory?:{x:number;y:number}[]}){
 if(!visible)return null
 return <svg className="hand-skeleton" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Hand landmarks and trajectory" data-testid="hand-skeleton" style={{transform:mirror?'scaleX(-1)':'none'}}>{geometry.hands.map((hand,h)=><g key={h} stroke={hand.reliable?'#00e5ca':'#ffbd59'}>{skeletonEdges.map(([a,b],i)=><line key={i} x1={hand.points[a!]!.x*1000} y1={hand.points[a!]!.y*1000} x2={hand.points[b!]!.x*1000} y2={hand.points[b!]!.y*1000}/>)}{hand.points.map((p,i)=><circle key={i} cx={p.x*1000} cy={p.y*1000} r="6" fill="#fff"/>)}</g>)}{trajectory.length>1&&<polyline points={trajectory.map(p=>`${p.x*1000},${p.y*1000}`).join(' ')} fill="none" stroke="#ffbd59" strokeWidth="5"/>}</svg>
}
