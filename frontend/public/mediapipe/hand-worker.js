/* global self, importScripts, performance */
/* Google MediaPipe runs in a dedicated classic worker; never requests a camera. */
self.exports={};importScripts('/mediapipe/vision_bundle.js');
let task=null;
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   const files=await self.exports.FilesetResolver.forVisionTasks('/mediapipe/wasm');
   task=await self.exports.HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/mediapipe/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.65,minHandPresenceConfidence:.65,minTrackingConfidence:.65});
   self.postMessage({type:'ready'});return;
  }
  if(data.type==='close'){task?.close();task=null;self.close();return}
  if(data.type==='frame'){
   const start=performance.now();let result;
   try{if(!task)throw Error('Landmarker unavailable');result=task.detectForVideo(data.bitmap,data.at)}finally{data.bitmap.close()}
   self.postMessage({type:'result',at:data.at,result,latencyMs:performance.now()-start});
  }
 }catch{self.postMessage({type:'error',message:'Hand geometry unavailable; retry camera.'})}
};
