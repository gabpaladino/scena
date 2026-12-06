/** @param {unknown} value @param {number} limit */
function bounded(value, limit) {
  return typeof value === 'string' && Array.from(value).length <= limit
}

/** @param {any} target */
function validTarget(target) {
  if (!target || typeof target !== 'object' ||
      !bounded(target.label, 256) || !bounded(target.quote, 2000) ||
      !bounded(target.before, 256) || !bounded(target.after, 256) ||
      typeof target.truncated !== 'boolean' ||
      ('incomplete' in target && target.incomplete !== true)) return false
  let fields = Object.keys(target).length - ('incomplete' in target ? 1 : 0)
  if ('anchor' in target) return fields === 6 && bounded(target.anchor, 256) && !!target.anchor
  if ('context' in target) {
    const c = target.context
    if (target.kind !== 'range' || !c || Object.keys(c).length !== 2 ||
        !bounded(c.before, 256) || !bounded(c.after, 256) || !(c.before || c.after)) return false
    fields--
  }
  return fields === 8 && (target.kind === 'element' || (target.kind === 'range' && !!target.quote.trim())) &&
    typeof target.tag === 'string' && /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(target.tag) &&
    Array.isArray(target.path) && target.path.length > 0 && target.path.length <= 32 &&
    target.path.every((/** @type {number} */ n) => Number.isInteger(n) && n > 0 && n <= 65535)
}

/** @param {unknown} box */
function validBox(box) {
  return Array.isArray(box) && box.length === 4 &&
    box.every(n => typeof n === 'number' && Math.abs(n) <= 1e8) &&
    box[2] >= 0 && box[3] >= 0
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
        (msg.box === null || validBox(msg.box) ||
         (Array.isArray(msg.boxes) && msg.boxes.length <= 64 && msg.boxes.every(validBox)))) return msg
    if (msg.type === 'selection' && fields === 4 &&
        (msg.target === null || (validTarget(msg.target) && msg.target.kind === 'range'))) return msg
    if (msg.type === 'pick' && fields === 4 && validTarget(msg.target)) return msg
    if ((msg.type === 'attachment' || msg.type === 'observation') && fields === 5 && bounded(msg.request, 64) &&
        (['attached', 'removed', 'hidden', 'ambiguous'].includes(msg.status) ||
         (msg.type === 'observation' && msg.status === 'unavailable'))) return msg
  } catch { /* Ignore malformed artifact messages. */ }
  return null
}
