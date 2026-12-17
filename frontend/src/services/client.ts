import { config } from '../config/env'
export class ApiError extends Error {
  status: number
  code: string
  retryAfterMs: number
  requestId: string | null
  durationMs: number
  constructor(code: string, status = 0, retryAfterMs = 0, requestId: string | null = null, durationMs = 0) { super(code); this.name = 'ApiError'; this.code = code; this.status = status; this.retryAfterMs = retryAfterMs; this.requestId=requestId; this.durationMs=durationMs }
}
export function retryAfter(value: string | null, now = Date.now()): number {
  if (!value) return 0
  const seconds = Number(value)
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now
  return Number.isFinite(delay) ? Math.min(3600000, Math.max(0, delay)) : 0
}
export async function request<T>(path: string, options: RequestInit = {}, external?: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const started=performance.now()
  let timedOut = false
  const abort = () => controller.abort()
  if (external?.aborted) controller.abort()
  external?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, config.timeout)
  try {
    const response = await fetch(config.apiBase + path, { ...options, signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) {
      let code = 'http_error'
      try { const value = await response.json() as { error?: { code?: string } }; code = value.error?.code || code } catch { /* sanitized fallback */ }
      if(!/^[a-z_]{1,64}$/.test(code))code='http_error'
      throw new ApiError(code, response.status, retryAfter(response.headers.get('Retry-After')),response.headers.get('X-Request-Id'),performance.now()-started)
    }
    try {return await response.json() as T} catch {throw new ApiError('invalid_response',response.status,0,response.headers.get('X-Request-Id'),performance.now()-started)}
  } catch (error) {
    if (controller.signal.aborted) throw new ApiError(timedOut ? 'timeout' : 'cancelled',0,0,null,performance.now()-started)
    if (error instanceof ApiError) throw error
    throw new ApiError('backend_unavailable',0,0,null,performance.now()-started)
  } finally { clearTimeout(timer); external?.removeEventListener('abort', abort) }
}
