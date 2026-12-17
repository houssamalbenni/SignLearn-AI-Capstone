import {enabled,assets} from 'virtual:educational-preview'
export interface PreviewAsset {id:string;letterId:string;src:string;sourceUrl:string;license:string;author:string;convention:string;changes:string;selected:boolean;sourceClass?:string}
export function validatePreviewAssets(value:unknown):PreviewAsset[]{
 if(!Array.isArray(value))throw new Error('Invalid preview manifest')
 const ids=new Set<string>()
 return value.map((item:unknown)=>{
  if(!item||typeof item!=='object')throw new Error('Invalid preview item')
  const r=item as Record<string,unknown>
  if(!['id','letterId','src','sourceUrl','license','author','convention','changes'].every(k=>typeof r[k]==='string'&&String(r[k]).length>0)||typeof r.selected!=='boolean'||!(/^(https:\/\/|local:user-provided\/)/.test(String(r.sourceUrl)))||!/^\/_educational-preview\/[-a-z0-9.]+\.(png|svg)$/.test(String(r.src))||!['CC BY 4.0','CC BY-SA 4.0','CC BY-SA 3.0','Public domain','Creator/license unverified'].includes(String(r.license))||ids.has(String(r.id)))throw new Error('Invalid preview item')
  ids.add(String(r.id));return r as unknown as PreviewAsset
 })
}
export const previewEnabled=enabled
const candidates=enabled?validatePreviewAssets(assets):[]
export function previewImages(letterId:string){return candidates.filter(a=>a.letterId===letterId).sort((a,b)=>Number(b.selected)-Number(a.selected))}
