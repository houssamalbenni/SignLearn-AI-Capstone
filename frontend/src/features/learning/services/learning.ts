import type { Letter } from '../../../data/educational'
import { hasApprovedMedia } from '../../../data/educational'
export function normalizeSearch(text:string){return text.normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g,'').replace(/ـ/g,'').trim().toLocaleLowerCase()}
export function filterLetters(letters:Letter[],query:string,availability:'all'|'media'|'pending'='all'){
  const search=normalizeSearch(query)
  return letters.filter(l=>{
    const candidates=[l.character,l.lowercase??'',...l.searchAliases]
    const matches=!search||(search.length===1?candidates.some(s=>normalizeSearch(s)===search):[...candidates,l.name.ar,l.name.en].some(s=>normalizeSearch(s).includes(search)))
    return matches&&(availability==='all'||(availability==='media'?hasApprovedMedia(l):!hasApprovedMedia(l)))
  })
}
