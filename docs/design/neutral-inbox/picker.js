const steps = [...document.querySelectorAll('[data-stage]')];
const hoverLabel = document.querySelector('.hover-label');
const textTargets = 'h1, h2, p';
const regions = 'section, nav, header, article';
let mode = 'browse';
let locked;
let hovered;
let selectionKind;
let draggingText = false;
let nextAnchorId = 0;

function anchorOf(element) {
  if (!element.id) element.id = 'demo-anchor-' + (++nextAnchorId);
  element.dataset.threadAnchor = '';
  return element.id;
}

function dispatch(type, value) { parent.postMessage({ type, value }, location.origin); }

function bestTarget(element) {
  if (element === document.body || element === document.documentElement) return null;
  return element.closest('button') || element.closest(textTargets) || element.closest(regions);
}

function nameOf(element) {
  const name = element.getAttribute('aria-label')
    || (element.matches(regions) ? element.querySelector('h1, h2')?.textContent : element.innerText);
  return name?.trim().replace(/\s+/g, ' ').slice(0, 100) || 'Section';
}

function hover(element) {
  if (hovered !== element) {
    hovered?.removeAttribute('data-hover');
    hovered = element;
    hovered?.setAttribute('data-hover', '');
  }
  hoverLabel.hidden = !hovered;
  if (!hovered) return;

  hoverLabel.textContent = nameOf(hovered);
  const bounds = hovered.getBoundingClientRect();
  const width = hoverLabel.offsetWidth;
  const height = hoverLabel.offsetHeight;
  const x = Math.max(6, Math.min(bounds.left, innerWidth - width - 6));
  const y = bounds.top >= height + 10 ? bounds.top - height - 6 : bounds.bottom + 6;
  hoverLabel.style.transform = 'translate(' + x + 'px,' + Math.max(6, Math.min(y, innerHeight - height - 6)) + 'px)';
}

function publishSelection() {
  if (selectionKind === 'element' && locked) {
    dispatch('selection', { name: nameOf(locked), anchor: anchorOf(locked), bounds: locked.getBoundingClientRect().toJSON() });
  }
  if (selectionKind === 'text') {
    const selection = window.getSelection();
    const name = selection.toString().trim();
    if (name && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      const start = range.startContainer;
      const anchor = anchorOf(start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement);
      dispatch('selection', { name, anchor, bounds: range.getBoundingClientRect().toJSON() });
    } else {
      selectionKind = undefined;
      dispatch('selection', null);
    }
  }
}

function lock(element) {
  if (!element) return;
  hover(null);
  locked?.removeAttribute('data-locked');
  locked = element;
  locked.setAttribute('data-locked', '');
  selectionKind = 'element';
  publishSelection();
}

function setMode(next) {
  mode = next;
  draggingText = false;
  hover(null);
  locked?.removeAttribute('data-locked');
  locked = null;
  selectionKind = undefined;
  window.getSelection().removeAllRanges();
}

window.addEventListener('message', event => {
  if (event.source !== parent || event.origin !== location.origin) return;
  const { type, value } = event.data;
  if (type === 'mode') setMode(value);
  if (type === 'appearance') document.documentElement.dataset.appearance = value;
});

document.addEventListener('pointermove', event => {
  if (mode === 'inspect' && event.pointerType !== 'touch' && event.buttons === 0) {
    const candidate = bestTarget(event.target);
    hover(candidate === locked ? null : candidate);
  }
});
document.addEventListener('pointerleave', () => hover(null));
document.addEventListener('focusin', event => {
  if (mode === 'inspect' && event.target.matches(':focus-visible')) {
    const candidate = bestTarget(event.target);
    hover(candidate === locked ? null : candidate);
  }
});
document.addEventListener('focusout', () => hover(null));
document.addEventListener('click', event => {
  if (mode !== 'browse') {
    event.preventDefault();
    if (mode === 'inspect' && !window.getSelection().toString().trim()) lock(bestTarget(event.target));
    return;
  }
  const step = event.target.closest('[data-stage]');
  if (!step) return;
  for (const candidate of steps) {
    const active = candidate === step;
    candidate.setAttribute('aria-pressed', active);
    document.getElementById(candidate.dataset.stage).hidden = !active;
  }
});
function readTextSelection() {
  if (mode === 'browse' || draggingText) return;
  if (!window.getSelection().toString().trim()) {
    if (selectionKind === 'text') publishSelection();
    return;
  }
  locked?.removeAttribute('data-locked');
  locked = null;
  hover(null);
  selectionKind = 'text';
  publishSelection();
}
document.addEventListener('mousedown', () => {
  draggingText = mode !== 'browse';
  if (draggingText) hover(null);
});
window.addEventListener('mouseup', () => {
  draggingText = false;
  readTextSelection();
});
window.addEventListener('blur', () => { draggingText = false; });
document.addEventListener('selectionchange', readTextSelection);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') dispatch('escape');
});
window.addEventListener('scroll', () => {
  hover(null);
  publishSelection();
}, { passive: true });
window.addEventListener('resize', () => {
  hover(null);
  publishSelection();
});
