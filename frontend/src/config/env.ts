const rawUrl = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
const url = new URL(rawUrl)
if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid API base URL')
const timeout = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS || 15000)
if (!Number.isFinite(timeout) || timeout < 100 || timeout > 120000) throw new Error('Invalid request timeout')
export const config = { apiBase: rawUrl.replace(/\/$/, ''), timeout, maxBytes: 2097152, maxSide: 4096, maxPixels: 4000000 }
