export interface Point{x:number;y:number;z:number}
export const fingers=['thumb','index','middle','ring','pinky'] as const
export type Finger=typeof fingers[number]
export interface HandGeometry{points:Point[];aspect:number;handedness:string;handednessScore:number;reliable:boolean;angles:Record<Finger,number[]>;extension:Record<Finger,number>;distances:Record<string,number>;orientation:{roll:number;normal:Point};scale:number;features:number[]}
export interface GeometryState{status:'off'|'loading'|'ready'|'error';at:number;hands:HandGeometry[];latencyMs:number;error?:string}
export const emptyGeometry=():GeometryState=>({status:'off',at:0,hands:[],latencyMs:0})
const sub=(a:Point,b:Point):Point=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
const norm=(v:Point)=>Math.hypot(v.x,v.y,v.z)
const dot=(a:Point,b:Point)=>a.x*b.x+a.y*b.y+a.z*b.z
const cross=(a:Point,b:Point):Point=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
const unit=(p:Point)=>{const n=norm(p)||1;return {x:p.x/n,y:p.y/n,z:p.z/n}}
export function angle(a:Point,b:Point,c:Point){const u=sub(a,b),v=sub(c,b),n=norm(u)*norm(v);return n<1e-9?0:Math.acos(Math.max(-1,Math.min(1,dot(u,v)/n)))*180/Math.PI}
export function measure(points:Point[],world:Point[]|undefined,handedness:string,score:number,width:number,height:number):HandGeometry|null{
 if(points.length!==21||!points.every(p=>[p.x,p.y,p.z].every(Number.isFinite)))return null
 const p=world?.length===21&&world.every(p=>[p.x,p.y,p.z].every(Number.isFinite))?world:points.map(v=>({x:v.x*width/height,y:v.y,z:v.z*width/height}))
 const scale=norm(sub(p[9]!,p[0]!)),angles={} as HandGeometry['angles'],extension={} as HandGeometry['extension'],distances:Record<string,number>={}
 if(!Number.isFinite(scale)||scale<.0001)return null
 for(let f=0;f<5;f++){const k=1+f*4,chain=[p[0]!,p[k]!,p[k+1]!,p[k+2]!,p[k+3]!];angles[fingers[f]!]=[angle(chain[0]!,chain[1]!,chain[2]!),angle(chain[1]!,chain[2]!,chain[3]!),angle(chain[2]!,chain[3]!,chain[4]!)];extension[fingers[f]!]=norm(sub(p[k+3]!,p[k]!))/(norm(sub(p[k+1]!,p[k]!))+norm(sub(p[k+2]!,p[k+1]!))+norm(sub(p[k+3]!,p[k+2]!))||1)}
 // Image-plane tip distances avoid unstable monocular depth estimates. Angles use world coordinates.
 const projected=points.map(v=>({x:v.x*width/height,y:v.y,z:0})),projectedScale=norm(sub(projected[9]!,projected[0]!))
 if(projectedScale<.025)return null
 for(let i=0;i<5;i++)for(let j=i+1;j<5;j++)distances[`${fingers[i]}-${fingers[j]}`]=norm(sub(projected[4+i*4]!,projected[4+j*4]!))/projectedScale
 const normal=unit(cross(sub(p[5]!,p[0]!),sub(p[17]!,p[0]!))),roll=Math.atan2(points[9]!.y-points[0]!.y,(points[9]!.x-points[0]!.x)*width/height)
 const span=Math.hypot((points[5]!.x-points[17]!.x)*width/height,points[5]!.y-points[17]!.y)
 const reliable=score>=.8&&span>.025&&points.every(v=>v.x>.005&&v.x<.995&&v.y>.005&&v.y<.995)&&Object.values(extension).every(v=>v>0&&v<=1.001)
 const features=[...fingers.flatMap(f=>[extension[f],...angles[f].slice(1).map(a=>a/180)]),...Object.values(distances)]
 return {points,aspect:width/height,handedness,handednessScore:score,reliable,angles,extension,distances,orientation:{roll,normal},scale,features}
}
export const skeletonEdges=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]]
