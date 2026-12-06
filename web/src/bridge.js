/** @param {unknown} value @param {number} limit */
function bounded(value, limit) {
  return typeof value === 'string' && Array.from(value).length <= limit
}

/** @param {any} target */
function validTarget(target) {
  return target && Object.keys(target).length === (target.incomplete === true ? 7 : 6) &&
    bounded(target.anchor, 256) && target.anchor.length > 0 &&
    bounded(target.label, 256) && bounded(target.quote, 2000) &&
    bounded(target.before, 256) && bounded(target.after, 256) &&
    typeof target.truncated === 'boolean'
}

/**
 * @param {MessageEvent} event
 * @param {Window | null} frame
 * @param {string} generation
 * @param {string | null} documentId
 */
export function previewMessage(event, frame, generation, documentId) {
  if (!frame || !documentId || event.source !== frame || event.origin !== 'null' ||
      typeof event.data !== 'string' || event.data.length > 32768) return null
  try {
    const msg = JSON.parse(event.data)
    if (!msg || msg.generation !== generation || msg.document !== documentId) return null
    const fields = Object.keys(msg).length
    if ((msg.type === 'ready' || msg.type === 'browse') && fields === 3 && event.data.length <= 200) return msg
    if (msg.type === 'blocked' && fields === 4 && bounded(msg.resource, 180) && msg.resource) return msg
    if (msg.type === 'highlight' && fields === 5 && bounded(msg.hint, 48) &&
        (msg.box === null || (Array.isArray(msg.box) && msg.box.length === 4 &&
          msg.box.every((/** @type {unknown} */ n) => typeof n === 'number' && Math.abs(n) <= 1e8) &&
          msg.box[2] >= 0 && msg.box[3] >= 0))) return msg
    if (msg.type === 'pick' && fields === 4 && validTarget(msg.target)) return msg
    if ((msg.type === 'attachment' || msg.type === 'observation') && fields === 5 && bounded(msg.request, 64) &&
        (['attached', 'removed', 'hidden', 'ambiguous'].includes(msg.status) ||
         (msg.type === 'observation' && msg.status === 'unavailable'))) return msg
  } catch { /* Ignore malformed artifact messages. */ }
  return null
}
