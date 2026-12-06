const frame = document.querySelector('iframe');
const target = document.querySelector('#target');
const comment = document.querySelector('#comment');
const save = document.querySelector('#save');
const error = document.querySelector('#error');
const threads = document.querySelector('#threads');
let picking = false;
let revision;
let selection;
let focusedAnchor;

function focusAnchor(anchor) {
  focusedAnchor = anchor;
  frame.contentWindow.postMessage({ focus: anchor }, '*');
}

async function refreshThreads() {
  const response = await fetch('/threads');
  if (!response.ok) {
    error.textContent = 'Could not load threads.';
    return;
  }
  const items = await response.json();
  threads.replaceChildren(...items.map((thread) => {
    const row = document.createElement('li');
    const jump = document.createElement('button');
    jump.textContent = `#${thread.id} · ${thread.label}`;
    jump.disabled = thread.target_status === 'missing';
    jump.onclick = () => focusAnchor(thread.anchor);
    row.append(jump, ` ${thread.body}`);
    if (jump.disabled) row.append(' (step removed)');
    return row;
  }));
}

document.querySelector('#pick').onclick = () => {
  picking = true;
  target.textContent = 'Click a step in the proposal.';
};

window.addEventListener('message', (event) => {
  const data = event.data;
  if (event.source !== frame.contentWindow || event.origin !== 'null' ||
      data?.revision !== revision || typeof data?.anchor !== 'string' ||
      typeof data.label !== 'string') return;
  focusedAnchor = data.anchor;
  if (!picking) return;
  picking = false;
  selection = { anchor: data.anchor, label: data.label, revision };
  target.textContent = data.label;
  error.textContent = '';
  save.disabled = false;
});

document.querySelector('form').onsubmit = async (event) => {
  event.preventDefault();
  if (!selection) return;
  save.disabled = true;
  const response = await fetch('/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...selection, body: comment.value }),
  });
  if (response.ok) {
    comment.value = '';
    selection = null;
    target.textContent = '';
    await refreshThreads();
    return;
  }
  error.textContent = response.status === 409
    ? 'The proposal changed. Pick the step again to save your draft.'
    : 'Could not save the comment.';
  save.disabled = response.status === 409;
};

frame.addEventListener('load', () => {
  if (focusedAnchor) focusAnchor(focusedAnchor);
});

new EventSource('/events').addEventListener('revision', (event) => {
  if (revision !== event.data) {
    revision = event.data;
    frame.src = `/preview/${revision}`;
  }
  refreshThreads();
});
