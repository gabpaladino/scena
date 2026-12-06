const sceneRevision = document.querySelector('meta[name="scena-revision"]').content;

document.addEventListener('click', (event) => {
  const anchor = event.target.closest('[id][data-scena-anchor]');
  if (anchor) {
    parent.postMessage({
      revision: sceneRevision,
      anchor: anchor.id,
      label: anchor.textContent.trim().slice(0, 64),
    }, location.origin);
  }
});

window.addEventListener('message', (event) => {
  if (event.source === parent && event.origin === location.origin &&
      typeof event.data?.focus === 'string') {
    document.getElementById(event.data.focus)?.click();
  }
});
