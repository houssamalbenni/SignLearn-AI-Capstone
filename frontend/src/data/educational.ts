export type LocalizedText = { ar:string; en:string }
export type ReviewStatus='missing'|'candidate'|'under-review'|'approved'|'rejected'
export interface Review { status:ReviewStatus; reviewer:string|null; date:string|null }
export interface Alphabet { id:string; slug:'arabic'|'english'; language:'ar'|'en'; title:LocalizedText; count:number; signLanguageSystemId:string|null; systemStatus:'unconfirmed'|'confirmed' }
export interface Media {
  src:string; alt:LocalizedText; sourceUrl:string; attribution:LocalizedText;
  licenseStatus:'pending'|'permission-granted'|'cc-by-4.0'|'cc-by-sa-3.0'|'cc-by-sa-4.0'|'public-domain'|'cc0'; review:Review;
  transcript:LocalizedText|null
}
export interface Instructions {
  handPosition:LocalizedText|null; fingerPosition:LocalizedText|null; palmOrientation:LocalizedText|null;
  thumbPosition:LocalizedText|null; movement:LocalizedText|null; steps:LocalizedText[]; tips:LocalizedText[]
}
export interface Letter {
  id:string; alphabetId:string; slug:string; character:string; lowercase:string|null; order:number;
  name:LocalizedText; searchAliases:string[]; signLanguageSystemId:string|null;
  contentAvailability:'written-only'|'in-review'|'reviewed'; image:Media|null; video:Media|null;
  contentStatus:{image:ReviewStatus;video:ReviewStatus;instructions:ReviewStatus;commonMistakes:ReviewStatus};
  movement:'static'|'motion'|null; instructions:Instructions|null; commonMistakes:LocalizedText[]|null;
  source:{kind:string;url:string;note:LocalizedText}; licenseStatus:'not-applicable'|'pending'|'permission-granted'|'cc-by-4.0'|'cc0'; review:Review
}
export interface ModelClass { classId:number; className:string }
export interface LetterMapping {
  letterId:string; modelId:string; classes:ModelClass[]; status:'unmapped'|'proposed'|'verified'|'unsupported';
  evidenceSource:string|null; reviewer:string|null; reviewDate:string|null; recognitionAvailable:boolean
}
export interface EducationCatalog { schemaVersion:2; alphabets:Alphabet[]; letters:Letter[]; models:{modelId:string;classes:ModelClass[]}[]; mappings:LetterMapping[] }
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const str=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=4000
const identifier=(v:unknown):v is string=>typeof v==='string'&&/^[a-z][a-z0-9._-]{0,99}$/.test(v)
const localized=(v:unknown):v is LocalizedText=>record(v)&&str(v.en)&&str(v.ar)
const url=(v:unknown):v is string=>typeof v==='string'&&/^https:\/\/[^\s]+$/.test(v)
const reviewStatuses=['missing','candidate','under-review','approved','rejected']
const review=(v:unknown):v is Review=>record(v)&&reviewStatuses.includes(String(v.status))&&(v.status==='approved'?str(v.reviewer)&&typeof v.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&Number.isFinite(Date.parse(v.date)):(v.reviewer===null||str(v.reviewer))&&(v.date===null||typeof v.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&Number.isFinite(Date.parse(v.date))))
const nullableText=(v:unknown)=>v===null||localized(v)
function media(v:unknown,kind:'image'|'video',slug:string):boolean {
  if(v===null)return true
  if(!record(v)||typeof v.src!=='string')return false
  const ext=kind==='image'?'png|webp|jpg|jpeg':'mp4|webm'
  return new RegExp(`^/assets/educational/${slug}/${kind==='image'?'images':'videos'}/[a-z0-9-]+\\.(${ext})$`).test(v.src)&&localized(v.alt)&&url(v.sourceUrl)&&localized(v.attribution)&&['pending','permission-granted','cc-by-4.0','cc-by-sa-3.0','cc-by-sa-4.0','public-domain','cc0'].includes(String(v.licenseStatus))&&review(v.review)&&nullableText(v.transcript)&&(kind!=='video'||localized(v.transcript))
}
export function approvedMedia(value:Media|null):value is Media {return value!==null&&value.review.status==='approved'&&value.licenseStatus!=='pending'}
export function hasInstructionalContent(letter:Letter){return letter.contentStatus.instructions==='approved'&&letter.review.status==='approved'&&!!letter.signLanguageSystemId&&!!letter.instructions}
export function hasApprovedMedia(letter:Letter){return !!letter.signLanguageSystemId&&(letter.contentStatus.image==='approved'&&approvedMedia(letter.image)||letter.contentStatus.video==='approved'&&approvedMedia(letter.video))}
export function validateEducation(value:unknown):EducationCatalog {
  const fail=()=>{throw new Error('Invalid educational catalog')}
  if(!record(value)||value.schemaVersion!==2||!Array.isArray(value.alphabets)||!Array.isArray(value.letters)||!Array.isArray(value.models)||!Array.isArray(value.mappings))return fail()
  const ids=new Set<string>(),routes=new Set<string>()
  for(const a of value.alphabets){
    if(!record(a)||!identifier(a.id)||ids.has(a.id)||!['arabic','english'].includes(String(a.slug))||!['ar','en'].includes(String(a.language))||!localized(a.title)||!Number.isInteger(a.count)||!['unconfirmed','confirmed'].includes(String(a.systemStatus))||(a.signLanguageSystemId!==null&&!identifier(a.signLanguageSystemId))||(a.systemStatus==='confirmed')!==(a.signLanguageSystemId!==null))return fail()
    ids.add(a.id)
    if(routes.has(String(a.slug)))return fail()
    routes.add(String(a.slug))
  }
  for(const l of value.letters){
    if(!record(l)||!identifier(l.id)||ids.has(l.id)||!identifier(l.slug)||!str(l.character)||[...l.character].length!==1||!localized(l.name)||!Array.isArray(l.searchAliases)||!l.searchAliases.every(str)||!Number.isInteger(l.order)||!review(l.review)||!['written-only','in-review','reviewed'].includes(String(l.contentAvailability))||!['not-applicable','pending','permission-granted','cc-by-4.0','cc0'].includes(String(l.licenseStatus))||!record(l.source)||!str(l.source.kind)||!url(l.source.url)||!localized(l.source.note))return fail()
    if(!record(l.contentStatus)||!['image','video','instructions','commonMistakes'].every(k=>reviewStatuses.includes(String((l.contentStatus as Record<string,unknown>)[k]))))return fail()
    const a=value.alphabets.find(a=>a.id===l.alphabetId)
    if(!a||l.signLanguageSystemId!==a.signLanguageSystemId||(l.lowercase!==null&&!str(l.lowercase))||!media(l.image,'image',a.slug)||!media(l.video,'video',a.slug)||!['static','motion',null].includes(l.movement as string|null))return fail()
    if(l.instructions!==null){const x=l.instructions;if(!record(x)||!['handPosition','fingerPosition','palmOrientation','thumbPosition','movement'].every(k=>nullableText(x[k]))||!Array.isArray(x.steps)||!x.steps.every(localized)||!Array.isArray(x.tips)||!x.tips.every(localized))return fail()}
    if(l.commonMistakes!==null&&(!Array.isArray(l.commonMistakes)||!l.commonMistakes.every(localized)))return fail()
    const statuses=l.contentStatus as Record<string,unknown>
    if(statuses.image==='approved'&&!approvedMedia(l.image as Media|null)||statuses.video==='approved'&&!approvedMedia(l.video as Media|null)||statuses.instructions==='approved'&&(!l.instructions||l.review.status!=='approved')||statuses.commonMistakes==='approved'&&(!Array.isArray(l.commonMistakes)||!l.commonMistakes.length||l.review.status!=='approved'))return fail()
    if(l.contentAvailability==='reviewed'&&(!l.signLanguageSystemId||l.review.status!=='approved'||(!l.instructions&&!approvedMedia(l.image as Media|null)&&!approvedMedia(l.video as Media|null))))return fail()
    if(l.contentAvailability==='written-only'&&(l.image!==null||l.video!==null||l.instructions!==null||l.commonMistakes!==null))return fail()
    const route=`${a.slug}/${l.slug}`;if(routes.has(route))return fail();routes.add(route);ids.add(l.id)
  }
  for(const a of value.alphabets){const letters=value.letters.filter(l=>l.alphabetId===a.id).sort((a,b)=>a.order-b.order);const expected=a.slug==='arabic'?[...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي']:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];if(a.count!==expected.length||letters.length!==expected.length||letters.some((l,i)=>l.order!==i+1||l.character!==expected[i]||(a.slug==='english'&&l.lowercase!==l.character.toLowerCase())))return fail()}
  if(value.alphabets.length!==2)return fail()
  const modelIds=new Set<string>()
  for(const m of value.models){if(!record(m)||!['arabic-yolov8n','arabic-yolo11s-main'].includes(String(m.modelId))||modelIds.has(String(m.modelId))||!Array.isArray(m.classes)||m.classes.length!==32||m.classes.some((c,i)=>!record(c)||c.classId!==i||!str(c.className)))return fail();modelIds.add(String(m.modelId))}
  if(modelIds.size!==2||JSON.stringify(value.models[0].classes)!==JSON.stringify(value.models[1].classes))return fail()
  const pairs=new Set<string>()
  for(const m of value.mappings){
    if(!record(m)||!value.letters.some(l=>l.id===m.letterId&&l.alphabetId==='alphabet.arabic')||!modelIds.has(String(m.modelId))||!['unmapped','proposed','verified','unsupported'].includes(String(m.status))||!Array.isArray(m.classes)||typeof m.recognitionAvailable!=='boolean')return fail()
    const model=value.models.find(x=>x.modelId===m.modelId)
    if(m.classes.some(c=>!record(c)||!model.classes.some((x:ModelClass)=>x.classId===c.classId&&x.className===c.className))||new Set(m.classes.map(c=>c.classId)).size!==m.classes.length)return fail()
    if((m.evidenceSource!==null&&!str(m.evidenceSource))||(m.reviewer!==null&&!str(m.reviewer))||(m.reviewDate!==null&&(typeof m.reviewDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.reviewDate)||!Number.isFinite(Date.parse(m.reviewDate)))))return fail()
    if(m.status==='verified'&&(!m.classes.length||!str(m.evidenceSource)||!str(m.reviewer)||!str(m.reviewDate)||!value.letters.find(l=>l.id===m.letterId)?.signLanguageSystemId))return fail()
    if(m.recognitionAvailable!==(m.status==='verified')||(['unmapped','unsupported'].includes(String(m.status))&&m.classes.length))return fail()
    const pair=`${m.letterId}/${m.modelId}`;if(pairs.has(pair))return fail();pairs.add(pair)
  }
  if(pairs.size!==56)return fail()
  return structuredClone(value) as unknown as EducationCatalog
}
