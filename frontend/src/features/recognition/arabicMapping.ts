import catalog from '../../content/mappings/arabic-classes.json'
export const arabicClasses=catalog.classes
export function arabicClass(modelId:string,classId:number,className:string){
 if(!catalog.models.includes(modelId)&&!['arabic-original-yolo11s','arabic-yolo11s'].includes(modelId))return null
 return arabicClasses.find(r=>r.modelClassId===classId&&r.originalClassName===className)??null
}
export function targetClass(modelId:string,letterId:string){return catalog.models.includes(modelId)?arabicClasses.find(r=>r.supported&&r.educationalLetterId===letterId)??null:null}
export function recognitionLabel(modelId:string,classId:number,className:string){const r=arabicClass(modelId,classId,className);return r?.supported?`${r.arabicCharacter} · ${r.transliteration} (${className})`:className}
