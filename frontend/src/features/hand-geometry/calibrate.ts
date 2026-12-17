/** Offline development calibration utility. Never requests a camera or uploads images. */
import {FilesetResolver,HandLandmarker} from '@mediapipe/tasks-vision'
import {measure} from './geometry'
export async function calibrationTask(){return HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('/mediapipe/wasm'),{baseOptions:{modelAssetPath:'/mediapipe/hand_landmarker.task',delegate:'CPU'},runningMode:'IMAGE',numHands:2,minHandDetectionConfidence:.65,minHandPresenceConfidence:.65})}
export async function calibrateImage(task:Awaited<ReturnType<typeof calibrationTask>>,url:string){
 const image=new Image();image.src=url;await image.decode();const result=task.detect(image)
 if(result.landmarks.length!==1)return null
 const h=measure(result.landmarks[0]!,result.worldLandmarks[0],result.handedness[0]?.[0]?.categoryName??'Unknown',result.handedness[0]?.[0]?.score??0,image.naturalWidth,image.naturalHeight)
 return h?.reliable?h:null
}
