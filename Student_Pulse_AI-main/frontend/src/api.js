const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

export function getToken() {
  return localStorage.getItem('studentpulse_token')
}

export async function apiRequest(path, options = {}) {
  const token = getToken()
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  }
  const response = await fetch(`${API_URL}${path}`, { ...options, headers })
  const payload = await response.json().catch(() => ({
    success: false,
    data: null,
    error: { code: 'INVALID_RESPONSE', message: 'The server returned an invalid response.' },
  }))
  if (!response.ok || payload.success === false) {
    throw Object.assign(new Error(payload.error?.message || 'Request failed'), {
      status: response.status,
      code: payload.error?.code,
      fields: payload.error?.fields,
    })
  }
  return payload
}

export function uploadRequest(path, file, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', `${API_URL}${path}`)
    request.timeout = 35000
    const token = getToken()
    if (token) request.setRequestHeader('Authorization', `Bearer ${token}`)
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    })
    request.addEventListener('load', () => {
      let payload
      try {
        payload = JSON.parse(request.responseText)
      } catch {
        reject(Object.assign(new Error('The server returned an invalid response.'), { code: 'INVALID_RESPONSE' }))
        return
      }
      if (request.status < 200 || request.status >= 300 || payload.success === false) {
        reject(Object.assign(new Error(payload.error?.message || 'Upload failed'), {
          status: request.status,
          code: payload.error?.code,
          fields: payload.error?.fields,
        }))
        return
      }
      resolve(payload)
    })
    request.addEventListener('error', () => reject(Object.assign(new Error('Network error while uploading the file.'), { code: 'NETWORK_ERROR' })))
    request.addEventListener('timeout', () => reject(Object.assign(new Error('Upload timed out. Please try again.'), { code: 'UPLOAD_TIMEOUT' })))
    const body = new FormData()
    body.append('file', file)
    request.send(body)
  })
}

