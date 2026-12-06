const stage = document.querySelector('.stage');
const frame = stage.querySelector('iframe');
const surface = stage.querySelector('#surface');
const pins = stage.querySelector('.pins');
const indexButton = stage.querySelector('.index-button');
const toolbar = stage.querySelector('.toolbar');
const trigger = stage.querySelector('[data-action=open]');
const selectBubble = stage.querySelector('.selection');
const undo = stage.querySelector('.undo');
const appearanceMenu = document.querySelector('.appearance');
const media = matchMedia('(max-width:660px)');
const touch = matchMedia('(pointer:coarse)');
const url = new URL(location.href);
const state = {
  page: 'closed', mode: 'browse', selected: null, selection: null, anchors: {},
  filter: 'open', query: '', size: 'medium', listScroll: 0, appearance: url.searchParams.get('artifact') === 'light' ? 'light' : 'dark',
  lastResolution: null, opener: null, writingFrom: 'closed'
};
const threads = [
  { id:1, target:'Service migration', anchor:'overview', author:'Ana', time:'9:12 AM', quote:'Move production traffic in three reversible stages.', text:'Can we link the rollback checklist before readers get to the cutover step?', replies:[{author:'Iris',time:'9:24 AM',text:'I can add the link once the on-call owners sign off.'}] },
  { id:2, target:'Cut over', anchor:'cutover-control', author:'Rafael', time:'10:04 AM', quote:'Switch the primary service', text:'What needs to be true before we send any live traffic to the new service?', replies:[] },
  { id:3, target:'Mirror production traffic', anchor:'replication', author:'Iris', time:'10:29 AM', quote:'The current service still owns responses and writes.', text:'Can we specify how long we’ll observe mirrored requests before moving on?', replies:[] },
  { id:4, target:'Roll back safely', anchor:'rollback', author:'Ana', time:'11:18 AM', quote:'Return traffic to the current service.', text:'Who makes the rollback call if parity breaks during the first hour?', replies:[] },
  { id:5, target:'Old routing diagram', anchor:null, author:'Rafael', time:'Yesterday', quote:'Traffic to primary', text:'The old diagram needed to distinguish mirrored requests from live traffic.', replies:[], resolved:true }
];
const drafts = new Map();
try {
  for (const [key, value] of JSON.parse(sessionStorage.getItem('scena-thread-drafts-v2') || '[]')) drafts.set(key, value);
} catch {}
let nextId = threads.length + 1;
let fadeTimer;
const openThreads = () => threads.filter(thread => !thread.resolved);
const byId = id => threads.find(thread => thread.id === Number(id));
const announce = value => { document.querySelector('#live-status').textContent = value; };
const send = (type, value) => frame.contentWindow?.postMessage({type, value}, location.origin);
const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"></use></svg>';
const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[character]);

function actionButton(action, label, svg = '', className = '', attributes = '') {
  return '<button type="button" data-action="' + action + '" class="' + className + '" ' + attributes + '>' +
    (svg ? icon(svg) : '') + label + '</button>';
}

function iconButton(action, label, svg, extraClass = '', attributes = '') {
  return actionButton(action, '', svg, 'icon-control ' + extraClass, 'aria-label="' + label + '" title="' + label + '" ' + attributes);
}

function initials(author) { return author.split(/\s+/).map(part => part[0]).join('').slice(0,2); }
function identity(author) { return '<span class="identity" aria-hidden="true" data-author="' + escapeHTML(author) + '">' + escapeHTML(initials(author)) + '</span>'; }

function heading(title, options = {}) {
  return (options.size ? '<div class="sheet-grip" data-grip aria-hidden="true"><span></span></div>' : '') +
    '<div class="surface-head">' +
    (options.back ? iconButton('back', 'Back to thread index', 'left', 'back') : '') +
    '<h1 tabindex="-1">' + escapeHTML(title) + '</h1>' + (options.actions || '') +
    (options.size ? iconButton('size', state.size === 'expanded' ? 'Show less of the inbox' : 'Expand inbox', state.size === 'expanded' ? 'down' : 'up', 'size') : '') +
    iconButton('close', 'Close inbox', 'close') + '</div>';
}
function message({author, time, text}) {
  return '<div class="message">' + identity(author) + '<div><header><strong>' + escapeHTML(author) +
    '</strong><time>' + escapeHTML(time) + '</time></header><p>' + escapeHTML(text) + '</p></div></div>';
}
function anchor(thread) {
  if (!thread.anchor) return '<p class="context-note">Target removed · “' + escapeHTML(thread.quote) + '”</p>';
  return '<button type="button" data-action="reveal" class="context-link" aria-label="Show ' + escapeHTML(thread.target) +
    ' in artifact">' + icon('target') + '<span>“' + escapeHTML(thread.quote || thread.target) + '”</span>' + icon('right') + '</button>';
}
function filtered() {
  const query = state.query.toLocaleLowerCase().trim();
  return threads.filter(thread => Boolean(thread.resolved) === (state.filter === 'resolved') &&
    (!query || [thread.target, thread.author, thread.text, ...thread.replies.map(reply=>reply.text)].join(' ').toLocaleLowerCase().includes(query)));
}
function results() {
  const items = filtered();
  if (!items.length) return '<p class="context-note">' + (state.query ? 'No matching conversations.' : 'No ' + state.filter + ' threads.') + '</p>';
  return '<ul class="directory">' + items.map(thread => '<li><button type="button" data-action="thread" data-id="' + thread.id + '">' +
    identity(thread.author) + '<span><strong class="entry-title">' + escapeHTML(thread.target) + '</strong><span class="excerpt">' +
    escapeHTML(thread.text) + '</span></span><span class="entry-side">' +
    (thread.anchor ? icon('right') : 'Target removed') + (thread.replies.length ? '<span>' + thread.replies.length + (thread.replies.length === 1 ? ' reply' : ' replies') + '</span>' : '') +
    '</span></button></li>').join('') + '</ul>';
}
function directory() {
  return heading('Inbox',{size:true}) +
    '<div class="surface-body"><label class="search"><span class="sr-only">Search threads</span><input type="search" data-search placeholder="Search threads…" value="' +
    escapeHTML(state.query) + '" autocomplete="off"></label><div class="tray-tabs" role="group" aria-label="Thread status">' +
    ['open','resolved'].map(filter => actionButton('filter', (filter === 'open' ? 'Open' : 'Resolved') + ' <span>' +
      (filter === 'open' ? openThreads().length : threads.length-openThreads().length) + '</span>', '', '',
      'data-filter="' + filter + '" aria-pressed="' + (state.filter === filter) + '"')).join('') +
    '</div><div data-results>' + results() + '</div></div>';
}
function editor(key, label, persistent = false) {
  const value = drafts.get(key) || '';
  const fieldLabel = persistent ? '<span class="sr-only">' + label + '</span>' : label;
  const controls = persistent ? '' : actionButton('cancel', 'Cancel');
  return '<div class="form"><label>' + fieldLabel + '<textarea data-draft rows="2" placeholder="Write a ' +
    label.toLowerCase() + '…">' + escapeHTML(value) + '</textarea></label>' +
    '<div class="form-actions">' + controls +
    actionButton('post', label === 'Reply' ? 'Post reply' : 'Post comment', '', 'primary',
      persistent && !value.trim() ? 'disabled' : '') + '</div></div>';
}
function conversation() {
  const current = state.selected;
  const actions = '<details class="secondary"><summary class="icon-control" aria-label="Thread actions">' + icon('more') + '</summary><div>' +
    actionButton('resolve',current.resolved ? 'Reopen' : 'Resolve','check') +
    actionButton('copy','Copy reference') + '</div></details>';
  return heading(current.target,{back:true,size:true,actions}) +
    '<div class="surface-body">' + anchor(current) +
    (current.resolved ? '<p class="context-note">Resolved</p>' : '') + message(current) + current.replies.map(message).join('') +
    '</div><div class="composer inline-reply">' + editor(current.id,'Reply',true) + '</div>';
}
function newComment() {
  return heading('New comment') + '<div class="surface-body"><p class="context-note">“' +
    escapeHTML(state.selection?.name || '') + '”</p></div><div class="composer">' + editor('new','Comment') + '</div>';
}
function renderAppearance() {
  for (const button of appearanceMenu.querySelectorAll('[data-theme]')) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === state.appearance));
  }
}

function render(focus = false) {
  surface.dataset.page = state.page;
  surface.dataset.size = state.size;
  surface.toggleAttribute('data-writing', state.page === 'compose');
  const active = state.page !== 'closed';
  trigger.setAttribute('aria-expanded', String(active));
  trigger.setAttribute('aria-label', 'Threads, ' + openThreads().length + ' open');
  document.querySelector('#open-count').textContent = openThreads().length;
  document.querySelector('[data-action=inspect]').setAttribute('aria-pressed', String(state.mode !== 'browse'));
  const textButton = document.querySelector('[data-action=text]');
  textButton.hidden = !touch.matches || state.mode === 'browse';
  textButton.setAttribute('aria-pressed', String(state.mode === 'text'));
  const markerMode = state.page === 'markers';
  indexButton.hidden = !markerMode && state.page !== 'revealed';
  indexButton.querySelector('span').textContent = state.page === 'revealed' ? 'Back to inbox' : 'Open inbox';
  surface.hidden = !active || markerMode || state.page === 'revealed';
  stage.toggleAttribute('data-inbox-drawer', !surface.hidden);
  if (!surface.hidden) {
    surface.innerHTML = state.page === 'list' ? directory() :
      state.page === 'compose' ? newComment() : conversation();
    if (state.page === 'list') surface.querySelector('.surface-body').scrollTop = state.listScroll;
  }
  position();
  drawPins();
  if (focus && !surface.hidden) {
    const target = surface.querySelector(state.page === 'compose' ? 'textarea' : 'h1');
    target?.focus({preventScroll:true});
    if (target?.matches('textarea')) target.scrollIntoView({block:'nearest'});
  }
}
function renderedPins() {
  return ['markers','list','detail','revealed'].includes(state.page);
}
function drawPins() {
  pins.hidden = !renderedPins();
  if (pins.hidden) return;
  const visible = new Set();
  const stageBounds = frame.getBoundingClientRect();
  const occluders = [surface, toolbar, indexButton]
    .filter(element => !element.hidden).map(element => element.getBoundingClientRect());
  for (const thread of openThreads()) {
    const rect = state.anchors[thread.anchor];
    if (!rect || rect.bottom <= 0 || rect.top >= frame.clientHeight) continue;
    const x = Math.max(23, Math.min(frame.clientWidth - 23, rect.left - 11 + (rect.width < 160 ? rect.width / 2 : 0)));
    const y = Math.max(23, Math.min(frame.clientHeight - 23, rect.top + 5));
    const screenX = stageBounds.left + x;
    const screenY = stageBounds.top + y;
    if (occluders.some(box => screenX + 21 > box.left && screenX - 21 < box.right &&
        screenY + 21 > box.top && screenY - 21 < box.bottom)) continue;
    visible.add(thread.id);
    let pin = pins.querySelector('[data-id="' + thread.id + '"]');
    if (!pin) {
      pin = document.createElement('button');
      pin.type = 'button';
      pin.dataset.action = 'thread';
      pin.dataset.id = thread.id;
      pin.className = 'pin';
      pin.innerHTML = '<span>' + thread.id + '</span>';
      pin.setAttribute('aria-label', 'Comment on ' + thread.target);
      pins.append(pin);
    }
    pin.style.left = x + 'px';
    pin.style.top = y + 'px';
    if (state.selected === thread) pin.setAttribute('aria-current', 'true');
    else pin.removeAttribute('aria-current');
  }
  for (const pin of pins.querySelectorAll('.pin')) {
    if (!visible.has(Number(pin.dataset.id))) {
      if (pin === document.activeElement) trigger.focus();
      pin.remove();
    }
  }
}
function position() {
  const width = frame.clientWidth;
  const height = frame.clientHeight;
  stage.style.setProperty('--drawer-height', surface.offsetHeight + 'px');
  selectBubble.hidden = !state.selection || state.page !== 'closed';
  if (!selectBubble.hidden) {
    const box = state.selection.bounds;
    const x = Math.max(7,Math.min(width-selectBubble.offsetWidth-7,box.left));
    const y = box.bottom + selectBubble.offsetHeight + 70 < height ? box.bottom + 5 : box.top - selectBubble.offsetHeight - 5;
    selectBubble.style.left = x + 'px';
    selectBubble.style.top = Math.max(7,y) + 'px';
  }
}
function showAnchor(scroll = true) {
  const obstruction = Math.min(surface.offsetTop, toolbar.offsetTop);
  const bound = !surface.hidden && media.matches ? Math.max(130,obstruction - 12) : frame.clientHeight;
  send('reveal-thread',{ id:state.selected?.anchor, visibleHeight:bound, scroll });
}
function showThread(thread, reveal = true) {
  state.selected = thread;
  state.page = 'detail';
  render(true);
  showAnchor(reveal);
}
function openInbox(focus = true) {
  state.query = '';
  state.filter = 'open';
  state.listScroll = 0;
  state.size = 'medium';
  state.selected = null;
  state.page = 'list';
  send('reveal-thread',{ id:null });
  render(focus);
}
function close(keepPins = false) {
  state.page = keepPins ? 'markers' : 'closed';
  state.selected = null;
  send('reveal-thread',{ id:null });
  render();
  if (state.opener?.isConnected && !state.opener.closest('[hidden]')) state.opener.focus({preventScroll:true});
  else if (toolbar.open) trigger.focus({preventScroll:true});
  else toolbar.querySelector('summary').focus({preventScroll:true});
}
function switchMode(next) {
  state.mode = next;
  state.selection = null;
  send('mode',next);
  render();
}
function setDraft(key,value) {
  drafts.set(key,value);
  try { sessionStorage.setItem('scena-thread-drafts-v2',JSON.stringify([...drafts])); } catch {}
}
function toast(text, allowUndo = false) {
  clearTimeout(fadeTimer);
  undo.hidden = false;
  undo.querySelector('span').textContent = text;
  undo.querySelector('button').hidden = !allowUndo;
  fadeTimer = setTimeout(() => undo.hidden = true,5000);
}
function rememberList() {
  if (state.page === 'list') state.listScroll = surface.querySelector('.surface-body').scrollTop;
}
function currentDraftKey() { return state.page === 'compose' ? 'new' : state.selected?.id; }
function perform(action,control) {
  if (action === 'theme') {
    const next = new URL(location.href);
    state.appearance = control.dataset.theme;
    next.searchParams.set('artifact', state.appearance);
    history.replaceState(null, '', next);
    send('appearance', state.appearance);
    renderAppearance();
    return;
  }
  if (action === 'open') {
    state.opener = control;
    if (['markers','revealed'].includes(state.page)) return perform('list',control);
    return state.page === 'closed' ? openInbox() : close(true);
  }
  if (action === 'close') return close(true);
  if (action === 'inspect' || action === 'text') {
    if (state.page !== 'closed') close();
    const next = action === 'text' ? (state.mode === 'text' ? 'inspect' : 'text') : (state.mode === 'browse' ? 'inspect' : 'browse');
    return switchMode(next);
  }
  if (action === 'list' || action === 'back') {
    const last = state.page === 'revealed' || state.page === 'detail' ? state.selected?.id : null;
    state.page = 'list';
    state.selected = null;
    send('reveal-thread',{ id:null });
    render(true);
    if (last) surface.querySelector('[data-id="' + last + '"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'filter') {
    state.filter = control.dataset.filter;
    state.listScroll = 0;
    render();
    return surface.querySelector('[data-filter="' + state.filter + '"]').focus();
  }
  if (action === 'size') {
    state.size = state.size === 'expanded' ? 'medium' : 'expanded';
    render();
    return surface.querySelector('.size').focus();
  }
  if (action === 'thread') {
    rememberList();
    if (control.classList.contains('pin')) state.opener = control;
    return showThread(byId(control.dataset.id));
  }
  if (action === 'reveal') {
    state.page = 'revealed';
    render();
    indexButton.focus({preventScroll:true});
    return showAnchor();
  }
  if (action === 'new') {
    state.writingFrom = state.page;
    state.page = 'compose';
    return render(true);
  }
  if (action === 'cancel') {
    state.page = state.writingFrom;
    return render(true);
  }
  if (action === 'post') {
    const field = surface.querySelector('textarea');
    const value = field.value.trim();
    if (!value) return field.focus();
    if (state.page === 'detail') {
      state.selected.replies.push({ author:'You', time:'Just now', text:value });
      setDraft(state.selected.id,'');
      announce('Reply posted');
      return showThread(state.selected,false);
    }
    if (!state.selection) return;
    const thread = {id:nextId++,target:state.selection.name,quote:state.selection.name,anchor:state.selection.anchor,author:'You',time:'Just now',text:value,replies:[]};
    threads.push(thread);
    setDraft('new','');
    switchMode('browse');
    announce('Comment posted');
    return showThread(thread);
  }
  if (action === 'resolve') {
    state.lastResolution = {thread:state.selected, resolved:state.selected.resolved};
    state.selected.resolved = !state.selected.resolved;
    toast(state.selected.resolved ? 'Thread resolved' : 'Thread reopened',true);
    render();
    return surface.querySelector('summary')?.focus();
  }
  if (action === 'undo' && state.lastResolution) {
    const {thread,resolved} = state.lastResolution;
    thread.resolved = resolved;
    state.lastResolution = null;
    undo.hidden = true;
    return showThread(thread);
  }
  if (action === 'copy') {
    const ref = 'Scena prototype / thread ' + state.selected.id;
    navigator.clipboard?.writeText(ref).then(() => toast('Reference copied'), () => toast(ref));
    if (!navigator.clipboard) toast(ref);
  }
}
document.addEventListener('click',event => {
  if (appearanceMenu.open && !appearanceMenu.contains(event.target)) appearanceMenu.open = false;
  const control = event.target.closest('button');
  if (!control) return;
  if (control.dataset.action) perform(control.dataset.action,control);
});
surface.addEventListener('input',event => {
  if (event.target.matches('[data-draft]')) {
    const value = event.target.value;
    setDraft(currentDraftKey(),value);
    if (state.page === 'detail') surface.querySelector('[data-action=post]').disabled = !value.trim();
  }
  if (event.target.matches('[data-search]')) {
    state.query = event.target.value;
    surface.querySelector('[data-results]').innerHTML = results();
  }
});
let gripOrigin;
surface.addEventListener('pointerdown', event => {
  const grip = event.target.closest('[data-grip]');
  if (!grip || !media.matches) return;
  gripOrigin = event.clientY;
  grip.setPointerCapture(event.pointerId);
});
surface.addEventListener('pointerup', event => {
  if (gripOrigin === undefined) return;
  const delta = event.clientY - gripOrigin;
  gripOrigin = undefined;
  if (Math.abs(delta) < 28) return;
  state.size = delta < 0 ? (state.size === 'peek' ? 'medium' : 'expanded') :
    (state.size === 'expanded' ? 'medium' : 'peek');
  render();
});
surface.addEventListener('pointercancel', () => { gripOrigin = undefined; });
function escape() {
  if (appearanceMenu.open) {
    appearanceMenu.open = false;
    appearanceMenu.querySelector('summary').focus();
  } else if (state.page !== 'closed') close(!['markers','revealed'].includes(state.page));
  else if (state.mode !== 'browse') {
    switchMode('browse');
    toolbar.querySelector('[data-action=inspect]').focus();
  }
  else if (toolbar.open) {
    toolbar.open = false;
    toolbar.querySelector('summary').focus();
  }
}
document.addEventListener('keydown',event => { if (event.key === 'Escape') escape(); });
toolbar.addEventListener('toggle',() => {
  const handle = toolbar.querySelector('summary');
  const label = toolbar.open ? 'Collapse review controls' : 'Expand review controls';
  handle.setAttribute('aria-label',label);
  handle.dataset.tip = label;
  if (!toolbar.open && (state.mode !== 'browse' || state.page !== 'closed')) {
    close();
    switchMode('browse');
  }
});
window.addEventListener('message',event => {
  if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
  if (event.data.type === 'thread-anchors') {
    state.anchors = event.data.value;
    position();
    drawPins();
  }
  if (event.data.type === 'selection' && state.mode !== 'browse' && state.page !== 'compose') {
    state.selection = event.data.value;
    position();
  }
  if (event.data.type === 'escape') escape();
});
frame.addEventListener('load',() => {
  send('appearance',state.appearance);
  send('mode',state.mode);
  send('thread-anchors');
  if (state.selected) showAnchor(false);
});
function resize() {
  const viewport = innerHeight;
  const visible = visualViewport?.height || viewport;
  const keyboard = viewport - visible > 120 && surface.contains(document.activeElement) && document.activeElement.matches('textarea,input');
  stage.toggleAttribute('data-keyboard',keyboard);
  document.body.style.setProperty('--height', (keyboard ? visible : viewport) + 'px');
  position();
}
visualViewport?.addEventListener('resize',resize);
window.addEventListener('resize',resize);
touch.addEventListener('change',()=>render());
new ResizeObserver(() => { position(); drawPins(); }).observe(surface);
media.addEventListener('change',position);
renderAppearance();
openInbox(false);
resize();
