import assert from 'node:assert/strict'
import { previewStatus } from '../web/src/bridge.js'

const frame = {}
const generation = 'current'
const data = JSON.stringify({ type: 'ready', generation })
const ready = { source: frame, origin: 'null', data }
assert.equal(previewStatus(ready, frame, generation), 'Ready')
for (const change of [
  { source: {} }, { origin: 'https://example.org' }, { data: data.replace('current', 'previous') },
  { data: data.replace('ready', 'stop') }, { data: '{"type":"ready","generation":"current","extra":1}' },
  { data: ' '.repeat(200) + data }, { data: '{' }, { data: null }, { data: {} },
]) assert.equal(previewStatus({ ...ready, ...change }, frame, generation), null)

const blocked = { type: 'blocked', generation, resource: 'missing.json' }
function status(message) {
  return previewStatus({ ...ready, data: JSON.stringify(message) }, frame, generation)
}
assert.equal(status(blocked), 'Blocked resource: missing.json')
for (const change of [{ resource: '' }, { resource: 'x'.repeat(181) }, { extra: true },
                      { generation: 'previous' }, { resource: 42 }]) {
  assert.equal(status({ ...blocked, ...change }), null)
}
