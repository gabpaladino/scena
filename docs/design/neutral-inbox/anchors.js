const threadAnchors = ['overview', 'intro', 'cutover-control', 'replication', 'rollback', 'rollback-detail'];
let currentThreadAnchor;

function reportAnchors() {
  const rectangles = {};
  const newAnchors = [...document.querySelectorAll('[data-thread-anchor]')].map(element => element.id);
  for (const id of new Set([...threadAnchors, ...newAnchors])) {
    const element = document.getElementById(id);
    if (element?.getClientRects().length) rectangles[id] = element.getBoundingClientRect().toJSON();
  }
  dispatch('thread-anchors', rectangles);
}

function revealAnchor(value) {
  currentThreadAnchor?.removeAttribute('data-thread-target');
  currentThreadAnchor = document.getElementById(value?.id);
  if (currentThreadAnchor) {
    currentThreadAnchor.setAttribute('data-thread-target', '');
    const box = currentThreadAnchor.getBoundingClientRect();
    const visibleHeight = Math.max(120, value.visibleHeight || innerHeight);
    if (value.scroll !== false && (box.top < 20 || box.bottom > visibleHeight - 12)) {
      window.scrollBy(0, box.top + Math.min(box.height, visibleHeight) / 2 - visibleHeight / 2);
    }
  }
  reportAnchors();
}

window.addEventListener('message', event => {
  if (event.source !== parent || event.origin !== location.origin) return;
  if (event.data.type === 'reveal-thread') revealAnchor(event.data.value);
  if (event.data.type === 'thread-anchors') reportAnchors();
});
window.addEventListener('scroll', reportAnchors, { passive: true });
window.addEventListener('resize', reportAnchors);
document.addEventListener('click', () => requestAnimationFrame(reportAnchors));
reportAnchors();
