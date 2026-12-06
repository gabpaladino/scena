import assert from 'node:assert/strict'
import { previewMessage } from '../web/src/bridge.js'

const frame = {}
const ready = { type: 'ready', generation: 'current', document: 'loaded' }
function receive(message, overrides = {}) {
  return previewMessage({ source: frame, origin: 'null', data: JSON.stringify(message), ...overrides },
    frame, ready.generation, ready.document)
}
assert.deepEqual(receive(ready), ready)
for (const override of [{ source: {} }, { origin: 'https://example.org' }, { data: {} },
  { data: ' '.repeat(201) + JSON.stringify(ready) }, { data: '{' }]) {
  assert.equal(receive(ready, override), null)
}
for (const fields of [{ generation: 'past' }, { document: 'previous' }, { type: 'submit' }, { extra: true }]) {
  assert.equal(receive({ ...ready, ...fields }), null)
}
const blocked = { ...ready, type: 'blocked', resource: 'controls.json' }
assert.deepEqual(receive(blocked), blocked)
for (const resource of ['', 'x'.repeat(181), 42]) assert.equal(receive({ ...blocked, resource }), null)
const target = { anchor: 'cutover', label: '2. Cut over', quote: '2. Cut over', before: '', after: '', truncated: false }
const pick = { ...ready, type: 'pick', target }
assert.deepEqual(receive(pick), pick)
for (const change of [{ after: 'x'.repeat(257) }, { truncated: 'false' }, { value: 'hidden' }, { anchor: '' }]) {
  assert.equal(receive({ ...pick, target: { ...target, ...change } }), null)
}
assert.equal(receive({ ...pick, document: 'superseded' }), null)
const observation = { ...ready, type: 'observation', request: 'requested', status: 'hidden' }
assert.deepEqual(receive(observation), observation)
for (const change of [{ document: 'previous' }, { request: null }, { status: 'resolve' }, { extra: 1 }]) {
  assert.equal(receive({ ...observation, ...change }), null)
}
const highlight = { ...ready, type: 'highlight', box: [0, -5, 100, 20], hint: 'cutover' }
assert.deepEqual(receive(highlight), highlight)
for (const change of [{ document: 'previous' }, { box: [0, 0, -1, 2] }, { box: [0, 0, '100%', 20] },
  { box: [0, 0, 1e9, 20] }, { box: [0] }, { hint: 'x'.repeat(49) }]) {
  assert.equal(receive({ ...highlight, ...change }), null)
}
