/** Old persisted values remain accepted; visible selectors use canonical identifiers. */
export function canonicalModelId(value:string):string{return ({'arabic-sama-yolov8n':'arabic-yolov8n','arabic-sama-yolo11s':'arabic-yolo11s-main'} as Record<string,string>)[value]??value}
