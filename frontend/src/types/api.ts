export interface Detection { classId: number; className: string; confidence: number; boundingBox: [number, number, number, number] }
export interface Prediction { requestId: string; frameId?: number | null; detectionStatus: 'detected' | 'no_detection'; modelId: string; modelVersion: string; language: string; image: { width: number; height: number }; detections: Detection[]; timingMs: { decode: number; inference: number; total: number } }
export interface ModelInfo { enabled?:boolean; id: string; modelVersion: string; adapter: string; languages: string[]; inputModality: string; classCount: number; ready: boolean; educationalReady: boolean; unavailableReason: string | null; capabilities: { rawDetection: boolean; handPresence: boolean; educationalGrading: boolean; motion: boolean } }
export interface ModelsResponse { models: ModelInfo[]; defaults?:{webcam:string;upload:string} }
export interface ClassesResponse { modelId: string; ready: boolean; classes: { classId: number; className: string }[] }
export interface HealthResponse { status: 'ok' }
export interface ReadyResponse { status: 'ready'; device: string }
