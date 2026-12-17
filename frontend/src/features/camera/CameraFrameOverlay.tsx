import {useLayoutEffect,useRef,useState} from 'react'
import type {RefObject,ReactNode} from 'react'
export function containedFrame(width:number,height:number,frameWidth:number,frameHeight:number,fill=false){
 if(!frameWidth||!frameHeight||fill)return {left:0,top:0,width,height}
 const scale=Math.min(width/frameWidth,height/frameHeight),w=frameWidth*scale,h=frameHeight*scale
 return {left:(width-w)/2,top:(height-h)/2,width:w,height:h}
}
/** Overlays cover actual video pixels, excluding object-fit:contain letterboxing. */
export function CameraFrameOverlay({video,stage,children}:{video:RefObject<HTMLVideoElement|null>;stage:RefObject<HTMLDivElement|null>;children:ReactNode}){
 const overlay=useRef<HTMLDivElement>(null)
 const [rect,setRect]=useState({left:0,top:0,width:0,height:0})
 useLayoutEffect(()=>{
  const s=overlay.current?.parentElement,v=s?.querySelector('video');if(!v||!s)return
  const update=()=>setRect(containedFrame(s.clientWidth,s.clientHeight,v.videoWidth,v.videoHeight,getComputedStyle(v).objectFit==='fill'))
  const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(update):null;resize?.observe(s);window.addEventListener('resize',update);v.addEventListener('resize',update);update()
  return ()=>{resize?.disconnect();window.removeEventListener('resize',update);v.removeEventListener('resize',update)}
 },[stage,video])
 return <div ref={overlay} className="camera-frame-overlay" data-testid="camera-frame-overlay" style={{position:'absolute',...rect,pointerEvents:'none',zIndex:3}}>{children}</div>
}
