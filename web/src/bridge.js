/**
 * @param {MessageEvent} event
 * @param {Window | null} frame
 * @param {string} generation
 */
export function previewStatus(event, frame, generation) {
  if (!frame || event.source !== frame || event.origin !== 'null' ||
      typeof event.data !== 'string' || event.data.length > 1280) return null

  try {
    const message = JSON.parse(event.data)
    if (!message || typeof message !== 'object' || message.generation !== generation) return null
    const fields = Object.keys(message).length
    if (fields === 2 && message.type === 'ready' && event.data.length <= 160) return 'Ready'
    if (fields === 3 && message.type === 'blocked' && typeof message.resource === 'string' &&
        message.resource.length > 0 && message.resource.length <= 180) {
      return 'Blocked resource: ' + message.resource
    }
  } catch {
    return null
  }
  return null
}
