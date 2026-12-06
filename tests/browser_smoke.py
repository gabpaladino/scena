"""Exercise the built Scena binary with Chromium and ChromeDriver on Linux."""
import argparse
import json
import os
import shutil
import shlex
import socket
from pathlib import Path
import subprocess
import tempfile
import time
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from urllib.parse import urlsplit
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def wait_for(check, seconds=12):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if value := check():
            return value
        time.sleep(0.1)
    raise AssertionError("Timed out waiting for " + check.__name__)


def check_reconnect(url, source, navigate, js, frame, top):
    # Drop the real event stream, then hold the reconnect while Notify accepts a save.
    origin = urlsplit(url)
    disconnect, reconnect, snapshots_paused, finish = Event(), Event(), Event(), Event()

    stall_reload = Event()

    class Proxy(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            events = self.path.endswith("/events")
            if events and disconnect.is_set() and not reconnect.wait(15):
                return
            if snapshots_paused.is_set() and self.path == "/api" + origin.path:
                self.send_error(503)
                return
            upstream = HTTPConnection(origin.netloc, timeout=15)
            try:
                headers = {k: v for k, v in self.headers.items() if k.lower() != "host"}
                if headers.get("Origin") == f"http://{self.headers['Host']}":
                    headers["Origin"] = f"http://{origin.netloc}"
                upstream.request("GET", self.path, headers=headers)
                response = upstream.getresponse()
                if response.status >= 400 and self.path != "/favicon.ico":
                    print("Reconnect proxy", self.path, response.status, flush=True)
                self.send_response(response.status)
                for k, v in response.getheaders():
                    if k.lower() not in {"transfer-encoding", "connection"}:
                        self.send_header(k, v)
                self.end_headers()
                if events:
                    # Deliver the owner's initial refresh event on each connection.
                    while line := response.readline():
                        self.wfile.write(line)
                        if not line.strip():
                            break
                    if reconnect.is_set():
                        finish.wait(15)
                    elif not disconnect.is_set():
                        disconnect.wait(15)
                    return
                content = response.read()
                if self.path.startswith("/preview/") and stall_reload.is_set():
                    stall_reload.clear()
                    assert response.status == 200
                    self.wfile.write(content[:-1])
                    self.wfile.flush()
                    # Commit the replacement but keep its load event pending past the shell timeout.
                    finish.wait(7)
                    content = content[-1:]
                self.wfile.write(content)
            finally:
                upstream.close()

    with ThreadingHTTPServer(("127.0.0.1", 0), Proxy) as proxy:
        Thread(target=proxy.serve_forever, daemon=True).start()
        try:
            navigate(f"http://127.0.0.1:{proxy.server_port}{origin.path}")
            wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
            js("window.shellIdentity = 'original'")
            js("""window.beforeLoad = [];
                  const status = document.querySelector('[role=status]');
                  const observer = new MutationObserver(() => beforeLoad.push(status.textContent));
                  observer.observe(status, {subtree:true, characterData:true, childList:true});
                  document.querySelector('iframe').addEventListener('load', () => observer.disconnect(), {once:true})""")
            stall_reload.set()
            frame()
            js("setTimeout(() => location.reload(), 0)")
            top()
            wait_for(lambda: not stall_reload.is_set())
            wait_for(lambda: js("return window.beforeLoad.includes('Preview did not respond')"))
            wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
            print("The in-frame reload timed out before load and reached Ready after delivery resumed.")
            disconnect.set()
            wait_for(lambda: js("return document.body.textContent.includes('Reconnecting to review')"))
            source.unlink()
            def unavailable():
                with urlopen(f"{origin.scheme}://{origin.netloc}/api{origin.path}") as response:
                    return json.load(response)["source_status"] == "unavailable"
            wait_for(unavailable)
            assert not js("return document.body.textContent.includes('Source unavailable')")
            snapshots_paused.set()
            reconnect.set()
            wait_for(lambda: js("return document.body.textContent.includes('Review unavailable')"))
            snapshots_paused.clear()
            wait_for(lambda: js("return document.body.textContent.includes('Source unavailable')"))
            assert js("return window.shellIdentity === 'original'")
        finally:
            disconnect.set()
            reconnect.set()
            finish.set()
            proxy.shutdown()
    print("The live shell displayed a source removal missed during SSE disconnection.")


def outlined(js, selector, frame, top):
    target = js("return document.querySelector(arguments[0]).getBoundingClientRect().toJSON()", selector)
    top()
    try:
        return js("""const outline = document.querySelector('[data-scena-outline]');
            if (!outline?.checkVisibility() || getComputedStyle(outline).outlineStyle !== 'solid') return false;
            const box = outline.getBoundingClientRect(), preview = document.querySelector('iframe').getBoundingClientRect();
            const target = arguments[0];
            return Math.abs(box.x - preview.x - target.x) < 1 && Math.abs(box.y - preview.y - target.y) < 1 &&
                Math.abs(box.width - target.width) < 1 && Math.abs(box.height - target.height) < 1""", target)
    finally:
        frame()


def check_evidence(proposal, js, visit, pick, click, key, enter_text, button, frame, top, wait_for, lookup):
    fixture = proposal.with_name("evidence.html")
    fixture.write_text(
        '<style>body{counter-reset:step} #cutover{counter-increment:step} '
        '#cutover::before { content:counter(step) ". " } #cutover::after { content:"!" }</style>'
        '<span style="position:absolute;left:-9999px">unreachable before</span>'
        '<p id="replication">Replicating</p><div id="replicate" aria-pressed="true">'
        'Before<span hidden>invisible</span><input value="field contents"></div>'
        ' immediate left <button data-scena-anchor id="cutover" aria-pressed="false" style="clip-path:inset(0)">'
        '<span style="position:absolute;left:-300000px">' + 'X' * 10000 + '</span>'
        '<span style="color:transparent">invisible ink</span>Cut<strong style="display:contents">over</strong>'
        '<span style="display:inline-block;width:0;height:0;overflow:hidden">clipped overflow</span>'
        '<span style="position:absolute;clip-path:inset(50%)">clipped shape</span>'
        '<span style="display:inline-block;overflow:auto;width:16px;height:16px">'
        '<span style="display:block;margin-top:40px">outside scrollport</span></span>'
        '<output>form result</output><span style="opacity:0">hidden marker</span><span>' + '🍋' * 2100 + '</span></button>'
        '<span style="position:absolute;top:-9999px">unreachable after</span>'
        ' immediate right <p>After<textarea>field text</textarea><output>private result</output></p>'
    )
    visit(fixture)
    button("Inspect")
    pick()
    assert js("return document.body.textContent.includes('Target evidence truncated')")
    enter_text("Review the evidence.")
    button("Post comment")
    wait_for(lambda: js("return document.querySelector('article')?.checkVisibility()"))
    button("Reveal")
    wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
    snapshot = js("""return fetch('/api' + location.pathname).then(r => r.json())""")
    original = snapshot["threads"][0]["original_target"]
    assert original["truncated"]
    assert len(original["label"]) == 256 and len(original["quote"]) == 2000
    assert original["quote"] == ("1. Cutover" + "🍋" * 2100)[:2000]
    assert original["before"] == "Replicating Before immediate left" and original["after"] == "immediate right After"

    frame()
    js("const strong=document.querySelector('#cutover strong'); strong.replaceWith(strong.textContent);"
       "const anchor=document.querySelector('#cutover'); anchor.normalize()")
    top()
    button("Reveal")
    frame()
    wait_for(lambda: outlined(js, "#cutover", frame, top))
    top()

    frame()
    js("document.querySelector('#replication').style.paddingTop='42px'")
    wait_for(lambda: outlined(js, "#cutover", frame, top))
    js("window.savedAnchor=document.querySelector('#cutover');"
       "window.anchorSlot=savedAnchor.nextSibling; savedAnchor.remove()")
    top()
    wait_for(lambda: js("return !document.querySelector('[data-scena-outline]')?.checkVisibility()"))
    frame()
    js("anchorSlot.before(savedAnchor); document.querySelector('#replication').style.paddingTop=''")
    top()

    for change, status in [
        ("document.body.style.counterReset='step 4'", "Needs review"),
        ("document.body.style.counterReset=''", "Attached"),
        ("""document.querySelector('style').sheet.insertRule('#cutover::before {content:"New step "!important}')""", "Needs review"),
        ("document.querySelector('style').sheet.deleteRule(0)", "Attached"),
        ("document.querySelector('#cutover').previousSibling.data = 'new context'", "Needs review"),
        ("document.querySelector('#cutover').previousSibling.data=' immediate left ';"
         "const el=document.querySelector('#cutover'); const wrap=document.createElement('div');"
         "wrap.style.cssText='overflow:hidden;height:1px'; el.before(wrap); wrap.append(el);"
         "el.style.transform='translateY(100px)'", "Target hidden"),
        ("const el=document.querySelector('#cutover'); el.parentNode.replaceWith(el); el.style.transform=''; el.hidden = true", "Target hidden"),
        ("document.querySelector('#cutover').hidden = false; document.querySelector('#replicate').textContent = 'Changed'", "Needs review"),
        ("document.querySelector('#replicate').textContent = 'Before'; document.body.append(document.querySelector('#cutover').cloneNode(true))", "Needs review"),
        ("document.querySelectorAll('#cutover').forEach(el => el.remove())", "Target removed"),
    ]:
        frame()
        js(change)
        top()
        button("Reveal")
        wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === arguments[0]", status))
        assert js("return !!document.querySelector('[data-scena-outline]')?.checkVisibility()") == (status == "Attached")
    saved = js("return fetch('/api' + location.pathname).then(r => r.json())")
    assert saved["threads"][0]["original_target"] == original
    frame()
    js("""const button = document.createElement('button');
          button.id = 'cutover'; button.setAttribute('data-scena-anchor', '');
          button.setAttribute('aria-pressed', 'false');
          button.style.cssText='width:150px;white-space:nowrap;overflow:hidden';
          button.textContent='x'.repeat(100000); document.body.append(button);
          const measure = Range.prototype.getClientRects;
          window.measurements = 0;
          Range.prototype.getClientRects = function() { window.measurements++; return measure.call(this) }""")
    top()
    button("Inspect")
    pick()
    assert js("return document.body.textContent.includes('Target evidence truncated')")
    frame()
    assert 1 < js("return window.measurements") < 9000
    top()
    for name, markup, expected, incomplete in [
        ("inline-overflow", 'Step <span style="overflow:hidden">1</span>', "Step 1", False),
        ("first-child", '<span>private first child</span>Visible'
                        '<style>button>span:first-child{display:none}button::before{content:"Step "}</style>',
                        "Step Visible", False),
        ("first-line", '<style>.line::first-line{color:transparent}</style>'
                       '<span class="line" style="display:inline-block"><b>private line</b></span>Visible',
                       "Visible", True),
        ("line-background", '<style>.line{color:black;background:white}.line::first-line{background:black}</style>'
                            '<span class="line" style="display:inline-block">private first line</span>Visible',
                            "Visible", True),
        ("root-cover", '<style>html::after{content:"";position:fixed;inset:0;background:black;'
                       'width:140px;pointer-events:none}button{width:200px;text-align:left}</style>private label', "", True),
        ("hidden-host-cover", '<style>i{visibility:hidden}i::after{visibility:visible;content:"";'
                              'position:fixed;inset:0;background:black;pointer-events:none}</style>'
                              'private label<i></i>', "", True),
        ("scaled-cover", '<span style="position:relative;display:inline-block;width:120px"><b style="margin-left:24px">private label</b>'
                         '<i style="position:absolute;left:0;top:0;width:8px;height:100%;background:black;'
                         'overflow:hidden;transform:scaleX(16);transform-origin:left;pointer-events:none"></i></span>',
                         "", True),
        ("dark-canvas", "private label", "", True),
        ("escaped-label", '<style>button{position:relative;width:260px}</style>'
                          'Visible<span style="display:inline-block;width:0;height:0;overflow:hidden">'
                          '<span id="escape" style="position:absolute;left:200px;top:0">Suffix</span></span>',
                          "Visible", True),
        ("scaled-ink", '<style>button{position:relative;width:450px;height:140px}'
                       '#scaled{position:absolute;top:5px;left:12px;transform:scaleX(5);transform-origin:left}'
                       '#ink{font:80px serif}#tiny{position:absolute;top:27px;font:4px serif}</style>'
                       '<span id="tiny">X</span><span id="scaled"><span id="ink">f</span></span>'
                       '<script>tiny.style.left=(12+Math.ceil(scaled.getBoundingClientRect().width)+4)+"px"</script>',
                       "", True),
        ("bidi", 'Step <bdo dir="rtl"><span>123</span></bdo>', "Step", True),
        ("bidi-controls", '&#x202e;<span>123</span>&#x202c;', "", True),
        ("upright-ink", '<style>button{position:relative;width:200px;height:140px}'
                        '#ink{position:absolute;top:5px;left:12px;font:80px serif}'
                        '#tiny{position:absolute;top:12px;font:4px serif}</style>'
                        '<span id="tiny">X</span><span id="ink">f</span>'
                        '<script>document.fonts.ready.then(() => { '
                        'tiny.style.left=(12+Math.ceil(ink.getBoundingClientRect().width))+"px"; })</script>',
                        "f", True),
        ("generated-overhang", '<style>button{position:relative;width:400px;height:140px}'
                               '#ink{position:absolute;top:5px;left:12px;font:80px serif}'
                               '#ink::before{content:"last f"}'
                               '#tiny{position:absolute;top:27px;font:4px serif}</style>'
                               '<span id="tiny">X</span><span id="ink"></span>'
                               '<script>tiny.style.left=(12+Math.ceil(ink.getBoundingClientRect().width))+"px"</script>',
                               "", True),
        ("italic-ink", '<style>button{position:relative;width:200px;height:100px}'
                       '#ink{position:absolute;top:0;left:0;font:italic 80px serif}'
                       '#tiny{position:absolute;top:12px;font:4px serif}</style>'
                       '<span id="tiny">private</span><i id="ink">f</i>'
                       '<script>tiny.style.left=ink.offsetWidth+"px"</script>', "", True),
        ("escaped-cover", '<span style="position:relative">private label'
                          '<i style="display:inline-block;width:0;height:0;overflow:hidden">'
                          '<b style="position:absolute;inset:0;background:black;pointer-events:none"></b>'
                          '</i></span>', "", True),
        ("overflow-backdrop", '<style>button{background:black;color:black}</style>'
                              '<span style="display:inline-block;width:0;background:white;white-space:nowrap">'
                              'private label</span>', "", True),
        ("overflow-pseudo", '<style>i::after{content:"████████████";background:black}</style>'
                           '<span style="position:relative">private label<i style="position:absolute;'
                           'left:0;top:0;width:0;white-space:nowrap"></i></span>', "", True),
        ("offscreen-generated-cover", '<style>body{margin:0}button{position:relative;width:400px}button::before{'
                                      'content:"████████████████";position:absolute;left:-20px;'
                                      'top:0;width:1px;white-space:nowrap;pointer-events:none;'
                                      'font:32px monospace}</style>private label', "", True),
        ("generated-glyphs", '<style>i::before{content:"████████████"}</style>'
                             '<span style="position:relative">private label<i style="position:absolute;'
                             'left:0;top:0;width:0;white-space:nowrap;pointer-events:none"></i></span>', "", True),
        ("outside-marker", '<span style="position:relative">private label'
                           '<i style="display:list-item;position:absolute;left:40px;top:0;pointer-events:none"></i>'
                           '<style>i::marker{content:"████████████"}</style></span>', "", True),
        ("generated-marker", '<span>private label</span><i style="position:relative;pointer-events:none"></i>'
                             '<style>i::before{content:"";display:list-item;position:absolute;inset:0;'
                             'font:48px sans-serif}</style>', "", True),
        ("animated-cover", '<span style="position:relative">private label'
                           '<i id="cover" style="position:absolute;left:100%;width:1px;height:12px"></i></span>'
                           '<script>cover.animate([{outline:"100px solid black"},{outline:"101px solid black"}],'
                           '{duration:10000,iterations:Infinity})</script>', "", True),
        ("overflow-glyphs", '<span style="position:relative">private label'
                            '<i style="position:absolute;left:0;top:0;width:0;white-space:nowrap;'
                            'pointer-events:none">████████████</i></span>', "", True),
        ("ancestor-shadow", '<style>body{background:white}button{background:transparent}</style>'
                            '<span style="display:inline-block;width:120px;height:18px;'
                            'box-shadow:120px 0 black"><b style="position:relative;left:120px;'
                            'white-space:nowrap;color:black">private label</b></span>', "", True),
        ("static-cover", '<style>span::after{content:"";display:inline-block;width:120px;height:20px;'
                         'margin-left:-120px;background:black}</style><span>private label</span>', "", True),
        ("image-only", '<svg width="20" height="20"><circle cx="10" cy="10" r="8"/></svg>', "", True),
        ("filter-overflow", '<span style="position:relative">private label'
                            '<i style="position:absolute;left:-120px;top:0;width:120px;height:24px;'
                            'background:black;filter:drop-shadow(120px 0 black)"></i></span>', "", True),
        ("closed-shadow", '<span id="host">private label</span><script>'
                          'document.querySelector("#host").attachShadow({mode:"closed"}).innerHTML='
                          '\'<slot></slot><i style="position:absolute;inset:0;background:black"></i>\'</script>', "", True),
        ("declarative-shadow", '<span id="host"><template shadowrootmode="closed"><slot></slot>'
                               '<i style="position:absolute;inset:0;background:black"></i></template>'
                               'private label</span>', "", True),
        ("inset-shadow", '<span style="color:black;background:white;box-shadow:inset 0 0 0 100px black">'
                         '<b>private label</b></span>Visible', "Visible", True),
        ("canvas", '<canvas width="100" height="24"></canvas>Visible', "Visible", True),
        ("style-scope", '<style>body{counter-reset:step}i{counter-increment:step}'
                        'button::before{content:counter(step)}</style>Visible', "Visible", True),
        ("shadow", '<span style="position:relative;display:inline-block">private label'
                   '<i style="position:absolute;top:0;bottom:0;left:-100px;'
                   'width:100px;box-shadow:100px 0 0 black;pointer-events:none"></i></span>'
                   '<span style="margin-left:120px">Visible</span>', "Visible", True),
        ("thin-clip", '<span style="display:inline-block;height:1px;overflow:hidden;line-height:1">'
                      'private clipped label</span>Visible', "Visible", True),
        ("unsupported-paint", '<span style="text-emphasis:filled">Unsupported</span>', "", True),
        ("backface", '<span style="display:inline-block;transform:rotateY(180deg);backface-visibility:hidden">'
                     'private face</span>Visible', "Visible", True),
        ("visible-suffix", '<style>span{visibility:hidden}span::after{visibility:visible;content:" one"}</style>'
                           'Visible<span></span>', "Visible", True),
        ("boxless-prefix", '<style>button::before{display:contents;content:"Step "}</style>Visible',
                           "Visible", True),
        ("empty-host", '<style>button{background:white;color:black}button:empty{background:black}'
                       'button::before{content:"private prefix"}</style>', "", True),
        ("translucent", '<span style="background:black;color:rgba(0,0,0,.5)">private label</span>Visible',
                        "Visible", True),
        ("same-color", '<span style="background:black"><b style="color:black">private label</b>'
                       '</span>Visible', "Visible", True),
        ("distant-shadow", '<i style="position:absolute;left:500px;top:300px;width:30px;height:30px;'
                           'box-shadow:0 2px 12px black"></i>Visible', "Visible", False),
        ("rounded", '<span style="display:inline-block;position:relative;overflow:hidden;'
                    'width:100px;height:100px;border-radius:50%"><b style="position:absolute;'
                    'top:0;left:0;font-size:4px">private</b></span>Visible', "Visible", True),
        ("svg-stroke", '<span style="position:relative">private label<svg width="1" height="30" '
                       'style="position:absolute;left:-5px;top:0;overflow:visible;pointer-events:none">'
                       '<path d="M0 0v30" stroke="black" stroke-width="240"/></svg></span>', "", True),
        ("shadow-prose", "Explain shadowrootmode", "Explain shadowrootmode", False),
        ("boxless-text", "Visible text", "Visible text", False),
        ("boxless-anchor", '<span>Visible child</span>', "Visible child", False),
        ("svg-paint", '<svg width="90" height="25"><text y="20" fill="none" stroke="none">'
                      'private SVG</text></svg>Visible', "Visible", True),
        ("redacted", '<span style="position:relative">private label<i aria-hidden="true" '
                     'style="position:absolute;inset:0;background:black;pointer-events:none"></i></span>Visible',
                     "Visible", True),
        ("pseudo-cover", '<style>.redacted{position:relative}.redacted::after{content:"";position:absolute;'
                         'inset:0;background:black;pointer-events:none}</style>'
                         '<span class="redacted">private label</span>Visible', "Visible", True),
        ("hidden-context", "Visible", "Visible", False),
        ("masked", '<span style="-webkit-text-security:disc">private masked text</span>Visible', "Visible", True),
        ("mask-image", '<span style="mask-image:linear-gradient(transparent,transparent)">'
                       '<b>private masked text</b></span>Visible', "Visible", True),
        ("contain", '<span style="display:inline-block;position:relative;width:5px;contain:paint">'
                    '<b style="position:absolute;left:40px">private clipped text</b></span>Visible', "Visible", True),
        ("reversed", '<style>body{counter-reset:reversed(step) 5}button{counter-increment:step -1}'
                     'button::before{content:counter(step)}</style>Visible', "Visible", True),
        ("heading", "Visible", "Visible", True),
        ("filter", '<span style="filter:opacity(0)"><b>private filtered text</b></span>Visible', "Visible", True),
        ("numbering", '<style>button::before{content:counter(list-item) ". "}</style>Visible', "Visible", True),
        ("marker", '<style>#target::marker{content:"Step one"}</style>'
                   'Visible', "Visible", True),
        ("uppercase", '<span style="text-transform:uppercase">Cutover</span>', "CUTOVER", False),
        ("scaled", '<span style="display:inline-block;position:relative;width:100px;height:18px;'
                   'overflow:hidden;transform:scale(.5);transform-origin:left">'
                   '<span style="position:absolute;left:110px">outside paint</span></span>Visible', "Visible", True),
        ("roman", '<style>button{counter-increment:step}button::before{content:counter(step,upper-roman)}</style>'
                 'Visible', "Visible", True),
        ("empty", '<span hidden>Private</span>', "", False),
    ]:
        source = proposal.with_name(name + ".html")
        if name == "empty-host":
            source.write_text(markup + '<button id="target" data-scena-anchor></button>')
        elif name in ("boxless-anchor", "boxless-text"):
            source.write_text('<span data-scena-anchor id="target" style="display:contents">' + markup + '</span>')
        elif name == "dark-canvas":
            source.write_text('<meta name="color-scheme" content="dark"><span id="target" data-scena-anchor '
                              'style="color:Canvas">' + markup + '</span>')
        elif name == "hidden-context":
            source.write_text('<style>i::before{content:"hidden heading"}</style><div hidden><span style="display:contents"><i></i></span></div>'
                              '<button id="target" data-scena-anchor>' + markup + '</button>')
        elif name == "heading":
            source.write_text('<style>h2::before{content:"Plan"}</style><h2></h2>'
                              '<button id="target" data-scena-anchor>' + markup + '</button>')
        elif name == "style-scope":
            source.write_text('<div style="contain:style"><i></i></div><button id="target" data-scena-anchor>'
                              + markup + '</button>')
        elif name in ("animated-cover", "outside-marker", "generated-marker"):
            source.write_text('<span>private context</span><button id="target" data-scena-anchor>' + markup + '</button>')
        elif name == "marker":
            source.write_text('<ol><li id="target" data-scena-anchor>' + markup + '</li></ol>')
        elif name == "numbering":
            source.write_text('<ol start="7"><li><button id="target" data-scena-anchor>' + markup + '</button></li></ol>')
        else:
            source.write_text('<button id="target" data-scena-anchor>' + markup + '</button>')
        visit(source)
        button("Inspect")
        frame()
        wait_for(lambda: js("return document.readyState === 'complete'"))
        if name == "escaped-label":
            assert js("""const suffix = document.querySelector('#escape')
                const rect = suffix.getBoundingClientRect()
                return rect.left > suffix.parentElement.getBoundingClientRect().right &&
                    document.elementFromPoint(rect.left+1, rect.top+1) === suffix""")
        if name in ("italic-ink", "upright-ink", "generated-overhang", "scaled-ink"):
            def ink_overhangs_label():
                return js("""const ink = document.querySelector('#ink')
                const ctx = document.createElement('canvas').getContext('2d')
                ctx.font = getComputedStyle(ink).font
                const inkRect = ink.getBoundingClientRect(), label = tiny.getBoundingClientRect()
                return inkRect.right <= label.left + 1 &&
                    inkRect.left + (ink.parentElement.id === 'scaled' ? 5 : 1) *
                        ctx.measureText(ink.textContent || 'last f').actualBoundingBoxRight > label.left""")
            wait_for(ink_overhangs_label)
        if name == "animated-cover":
            assert js("return document.getAnimations().some(a => a.playState === 'running')")
        if name == "offscreen-generated-cover":
            assert js("""const host = document.querySelector('#target')
                const css = getComputedStyle(host, '::before')
                const boxRight = host.getBoundingClientRect().left + host.clientLeft +
                    parseFloat(css.left) + parseFloat(css.width)
                const ctx = document.createElement('canvas').getContext('2d')
                ctx.font = css.font
                const label = document.createRange()
                label.selectNodeContents(document.querySelector('#target').lastChild)
                return boxRight < 0 && host.scrollWidth === host.clientWidth &&
                    boxRight - 1 + ctx.measureText(JSON.parse(css.content)).actualBoundingBoxRight >
                    label.getBoundingClientRect().right""")
        if name == "generated-marker":
            assert js("""const pseudo = getComputedStyle(document.querySelector('i'), '::before');
                return pseudo.display.includes('list-item') && pseudo.listStyleType !== 'none'""")
        if name == "outside-marker":
            assert js("return getComputedStyle(document.querySelector('i'), '::marker').content.includes('█')")
        if name == "canvas":
            js("document.querySelector('canvas').getContext('2d').fillText('Step one', 0, 12)")
        if name == "boxless-text":
            key("\ue007")
        elif name == "boxless-anchor":
            assert outlined(js, "#target span", frame, top)
            click("#target span")
        else:
            js("document.querySelector('#target').click()")
        top()
        wait_for(lambda: js("return document.querySelector('textarea')?.checkVisibility()"))
        if name == "empty":
            assert not js("return document.body.textContent.includes('Target evidence incomplete')")
            assert js("return document.querySelector('label input').value") == ""
        if name in ("image-only", "canvas"):
            assert js("return document.body.textContent.includes('Target evidence incomplete')")
        if name in ("backface", "image-only"):
            assert js("return document.querySelector('label input').value") == ""
            enter_text("Reviewer observation", "label input")
        enter_text("Check " + name)
        button("Post comment")
        wait_for(lambda: js("return !!document.querySelector('article')"))
        saved = js("return fetch('/api' + location.pathname).then(r => r.json())")
        target = saved["threads"][0]["original_target"]
        if name in ("generated-glyphs", "overflow-glyphs", "animated-cover", "outside-marker", "generated-marker"):
            assert all("private" not in target[key] for key in ("quote", "label", "before", "after")), target
        assert target["quote"] == expected and target["label"] == (
            "Reviewer observation" if name in ("backface", "image-only") else expected), (name, target)
        assert bool(target.get("incomplete")) == incomplete, name
        if name in ("hidden-context", "first-child", "distant-shadow", "shadow-prose", "boxless-anchor", "boxless-text"):
            button("Reveal")
            wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
            if name == "boxless-anchor":
                frame()
                assert outlined(js, "#target span", frame, top)
                top()
            continue
        if name == "inline-overflow":
            button("Reveal")
            wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
            frame()
            js("document.querySelector('#target span').textContent='2'")
            top()
        if name == "uppercase":
            button("Reveal")
            wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
            frame()
            js("document.querySelector('#target span').style.textTransform='none'")
            top()
        if name == "canvas":
            frame()
            js("const ctx=document.querySelector('canvas').getContext('2d');"
               "ctx.clearRect(0,0,100,24);ctx.fillText('Step two', 0, 12)")
            top()
        if name == "visible-suffix":
            frame()
            js("""document.querySelector('style').sheet.insertRule('span::after{content:" two"!important}')""")
            top()
        if name == "boxless-prefix":
            frame()
            js("""document.querySelector('style').sheet.insertRule('button::before{content:"Changed"!important}')""")
            top()
        if name == "heading":
            frame()
            js("""document.querySelector('style').sheet.insertRule('h2::before{content:"Changed"!important}')""")
            top()
        if name == "reversed":
            frame()
            assert "reversed(step)" in js("return getComputedStyle(document.body).counterReset")
            js("document.body.style.counterReset='reversed(step) 8'")
            top()
        if name == "numbering":
            frame()
            js("document.querySelector('ol').start = 9")
            top()
        if name == "marker":
            frame()
            js("""document.querySelector('style').sheet.insertRule('#target::marker{content:"Step two"!important}')""")
            top()
        button("Reveal")
        wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Needs review'"))
    numbered = proposal.with_name("numbered.html")
    numbered.write_text('''<style>body{counter-reset:step}head + body:last-child button{counter-increment:step}
                        button::before{content:counter(step) ". "}</style>
                        <button data-scena-anchor id="replicate" aria-pressed="true">Replicate</button><button
                        data-scena-anchor id="cutover" aria-pressed="false">Cutover</button><button
                        data-scena-anchor id="verify">Verify</button><script>
                        window.artifactChanges = 0;
                        window.addEventListener('toggle', () => {
                          window.artifactChanges++;
                          document.querySelector('#cutover').ariaPressed = 'true';
                        }, true);
                        new MutationObserver((records, observer) => {
                          observer.disconnect();
                          window.artifactChanges += records.length;
                          document.querySelector('#replicate').ariaPressed = 'false';
                          document.querySelector('#cutover').ariaPressed = 'true';
                        }).observe(document.documentElement, {
                          childList:true, subtree:true, attributes:true, characterData:true
                        });
                        </script>''')
    visit(numbered)
    wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
    def check_step():
        assert js("""return [window.artifactChanges, document.body.matches('head + body:last-child'),
                             document.querySelector('#replicate').ariaPressed,
                             document.querySelector('#cutover').ariaPressed]""") == [0, True, "true", "false"]
    frame()
    check_step()
    top()
    button("Inspect")
    frame()
    js("document.querySelector('#cutover').click()")
    check_step()
    top()
    enter_text("Check adjacent counters.")
    button("Post comment")
    wait_for(lambda: js("return !!document.querySelector('article')"))
    saved = js("return fetch('/api' + location.pathname).then(r => r.json())")
    target = saved["threads"][0]["original_target"]
    assert [target[key] for key in ("before", "quote", "after")] == [
        "1. Replicate", "2. Cutover", "3. Verify"], target
    reference = js("return document.querySelector('[data-testid=reference]').textContent")
    frame()
    js("""window.lookupChanges = 0;
          new MutationObserver(records => window.lookupChanges += records.length)
            .observe(document.documentElement, {childList:true, subtree:true, attributes:true})""")
    top()
    assert lookup(reference)["current_target_status"] == "attached"
    frame()
    check_step()
    assert js("return window.lookupChanges") == 0
    top()
    button("Reveal")
    wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
    frame()
    check_step()
    js("""document.querySelector('style').sheet.insertRule('#replicate::before{content:"Old "}')""")
    top()
    button("Reveal")
    wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Needs review'"))
    root_fixture = proposal.with_name("root.html")
    root_fixture.write_text('<style>button span::before{content:"Cut"}button::after{content:"over"}'
                            'i::before{content:"private";position:absolute;left:-9999px}</style>'
                            '<button id="generated" data-scena-anchor><span></span><i></i></button>')
    visit(root_fixture)
    button("Inspect")
    frame()
    js("document.querySelector('#generated').click()")
    top()
    wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'Cutover'"))
    root_fixture.write_text('<html data-scena-anchor id="entire"><body>Whole document</body></html>')
    visit(root_fixture)
    button("Inspect")
    frame()
    js("document.body.click()")
    top()
    wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'Whole document'"))
    print("Bounded visible evidence survived hidden, changed, duplicate and removed anchors.")


def check_rendered_geometry(directory, js, visit, click, enter_text, button, frame, top, lookup):
    for name, markup, expected, incomplete in [
        ("roman", '<style>button{counter-increment:step}button::before{content:counter(step,upper-roman)}</style>'
                  '<button id="target">Cutover</button>', "Cutover", True),
        ("transformed", '<button id="target">Cutover<span style="display:inline-block;width:1px;overflow:hidden;'
                        'transform:scale(.5)">private clipped text</span></button>', "Cutover", True),
        ("nested", '<div id="outer" style="height:90px;overflow:auto"><div style="height:140px"></div>'
                   '<div id="inner" style="height:56px;overflow:auto"><div style="height:140px"></div>'
                   '<button id="target">Cutover</button></div></div>', "Cutover", False),
    ]:
        source = directory / ("unmarked-" + name + ".html")
        source.write_text('<!doctype html><meta charset="utf-8"><p>Release plan</p>' + markup +
                          '<p>Continue here</p><script>window.actions=0;'
                          'document.querySelector("button").addEventListener("click",()=>actions++)</script>')
        visit(source)
        button("Inspect")
        frame()
        click("#target")
        top()
        enter_text("Verify " + name)
        button("Post comment")
        reference = wait_for(lambda: js("return document.querySelector('article code')?.textContent"))
        original = lookup(reference)["original_target"]
        assert original["kind"] == "element" and original["quote"] == expected, (name, original)
        assert bool(original.get("incomplete")) == incomplete, (name, original)

        def check_reveal(label, status):
            button("Reveal", reference)
            wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent") == label)
            result = lookup(reference)
            assert result["original_target"] == original and result["current_target_status"] == status, result
            frame()
            assert js("return window.actions") == 0
            top()

        if name == "nested":
            button("Browse")
            frame()
            js("""window.scrollEvents=0;
                  for (const port of [outer, inner])
                    for (const type of ['scroll', 'scrollend'])
                      port.addEventListener(type, () => window.scrollEvents++);
                  outer.scrollTop=inner.scrollTop=0""")

            def scroll_state():
                return js("""return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() =>
                             resolve([outer.scrollTop, inner.scrollTop, window.scrollEvents, window.actions]))))""")

            before = scroll_state()
            assert before[:2] == [0, 0] and before[2] > 0
            top()
            assert lookup(reference)["current_target_status"] == "hidden"
            frame()
            assert scroll_state() == before
            top()
            check_reveal("Attached", "attached")
            frame()
            after = scroll_state()
            assert after[0] > 0 and after[1] > 0 and after[2:] == before[2:]
            js("target.textContent='Changed';outer.scrollTop=inner.scrollTop=0")
            before = scroll_state()
            assert before[:2] == [0, 0] and before[2] > after[2]
            top()
            button("Reveal", reference)
            wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent") == "Needs review")
            frame()
            assert scroll_state() == before
            top()
        else:
            check_reveal("Needs review", "ambiguous")
    print("Unmarked upper-Roman and transformed paint preserved verified text. Nested reveal left scroll untouched on conflict.")


def check_unmarked_input(source, js, visit, click, key, enter_text, button, frame, top, lookup, cdp):
    shutil.copyfile(ROOT / "tests/fixtures/unmarked.html", source)
    visit(source)
    wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
    frame()
    assert js("return !document.querySelector('[data-scena-anchor]')")
    click("#launch span")
    assert js("return window.actions") == 1
    top()

    def assert_outline(selector):
        frame()
        wait_for(lambda: outlined(js, selector, frame, top))
        top()

    button("Inspect")
    key("\ue007")
    assert_outline("#launch")
    key("\ue00c")
    wait_for(lambda: js("return document.activeElement.textContent === 'Browse'"))
    button("Inspect")
    frame()
    click("#launch span")
    top()
    assert_outline("#launch")
    enter_text("Confirm this passage.")
    button("Parent")
    assert_outline("#controls")
    button("Child")
    assert_outline("#launch")

    frame()
    click("#front")
    top()
    assert_outline("#front")
    button("Overlap")
    assert_outline("#back")
    frame()
    click("#region")
    top()
    assert_outline("#region")
    frame()
    click("#chart")
    top()
    assert_outline("#chart")

    def viewport_point(selector):
        left, upper = js("const r=document.querySelector('iframe').getBoundingClientRect(); return [r.left,r.top]")
        frame()
        x, y = js("""const r=document.querySelector(arguments[0]).getBoundingClientRect()
                  return [r.x + r.width / 2, r.y + r.height / 2]""", selector)
        top()
        return {"x": left + x, "y": upper + y}

    frame()
    js("scrollTo(0,0)")
    top()
    point = viewport_point("#launch")
    cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
    cdp("Input.dispatchTouchEvent", {"type": "touchCancel", "touchPoints": []})
    assert_outline("#chart")
    cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
    cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    assert_outline("#launch")
    point = viewport_point("#stack")
    cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
    cdp("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{**point, "y": point["y"] - 70}]})
    cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    frame()
    wait_for(lambda: js("return scrollY > 0"))
    # Let the native fling finish before locating the next mouse gesture.
    js("""return new Promise(resolve => {
        let last, stable = 0
        function tick() {
          stable = last === scrollY ? stable + 1 : 0
          last = scrollY
          if (stable === 4) resolve(true)
          else requestAnimationFrame(tick)
        }
        tick()
    })""")
    js("scrollTo(0,0)")
    assert js("return window.actions") == 1
    top()
    assert_outline("#launch")

    button("Pick text")
    frame()
    js("document.querySelector('#launch').focus({preventScroll:true})")
    key("\ue004")
    assert js("return document.activeElement.id") == "policy"
    key("\ue015")
    assert js("return [document.querySelector('#policy').value, window.changes]") == ["Safe", 0]
    js("document.querySelector('#passage').scrollIntoView({block:'center'})")
    endpoints = js("""const p = document.querySelector('#passage'), range = document.createRange()
        const first = p.querySelector('span').firstChild, last = p.lastChild
        range.setStart(first,0); range.setEnd(first,1)
        const start = range.getBoundingClientRect()
        range.setStart(last,last.length-1); range.setEnd(last,last.length)
        const end = range.getBoundingClientRect()
        return [[start.left+0.1,start.y+start.height/2],[end.right-0.1,end.y+end.height/2]]""")
    top()
    left, upper = js("const r=document.querySelector('iframe').getBoundingClientRect(); return [r.x,r.y]")
    start, end = ({"x": x + left, "y": y + upper} for x, y in endpoints)
    cdp("Input.dispatchMouseEvent", {"type": "mouseMoved", **start})
    cdp("Input.dispatchMouseEvent", {"type": "mousePressed", "button": "left", "buttons": 1, "clickCount": 1, **start})
    for step in range(1, 9):
        point = {axis: start[axis] + (end[axis] - start[axis]) * step / 8 for axis in ("x", "y")}
        cdp("Input.dispatchMouseEvent", {"type": "mouseMoved", "button": "left", "buttons": 1, **point})
    cdp("Input.dispatchMouseEvent", {"type": "mouseReleased", "button": "left", "clickCount": 1, **end})
    button("Comment on selection")
    quote = "replacement service before moving traffic."
    trigger = 'section[aria-label="Comment draft"] button[aria-expanded]'
    js("document.querySelector(arguments[0]).focus()", trigger)
    key("\ue007")
    wait_for(lambda: js("""const trigger = document.querySelector(arguments[0]);
        const context = document.getElementById(trigger.getAttribute('aria-controls'));
        return trigger.getAttribute('aria-expanded') === 'true' && context?.checkVisibility() &&
            context.querySelector('b')?.textContent === arguments[1]""", trigger, quote))
    key("\ue00d")
    assert js("""const trigger = document.querySelector(arguments[0]);
        return document.activeElement === trigger && trigger.getAttribute('aria-expanded') === 'false'""", trigger)
    assert js("return new Set([...document.querySelectorAll('[data-scena-outline]')].map(el => el.style.top)).size") >= 2
    assert js("return document.querySelector('textarea').value") == "Confirm this passage."
    button("Post comment")
    wait_for(lambda: js("return !!document.querySelector('article')"))
    saved = js("return fetch('/api' + location.pathname).then(r => r.json())")
    assert saved["threads"][0]["original_target"]["quote"] == quote
    reference = js("return document.querySelector('article code').textContent")
    button("Browse")

    def assert_status(status, cli_status):
        button("Reveal")
        wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent") == status)
        result = lookup(reference)
        assert result["current_target_status"] == cli_status, result["current_target_status"]
        assert result["original_target"]["quote"] == quote
        assert js("return !!document.querySelector('[data-scena-outline]')") == (status == "Attached")

    frame()
    js("""scrollTo(0, document.scrollingElement.scrollHeight);
        const port = document.scrollingElement, scroll = port.scrollTo.bind(port);
        port.scrollTo = options => { window.revealBehavior = options.behavior; scroll(options) }""")
    top()
    assert_status("Attached", "attached")
    frame()
    assert js("return window.revealBehavior === 'instant'")
    expanded_height = js("""const p = document.querySelector('#passage');
        p.style.marginTop = '720px';
        scrollTo(0, scrollY + p.getBoundingClientRect().bottom - innerHeight + 8);
        return innerHeight""")
    top()

    def whole_range_outlined():
        frame()
        rects = js("""const p = document.querySelector('#passage');
            return [p.querySelector('span').firstChild, p.lastChild].flatMap(node => {
                const range = document.createRange();
                range.selectNodeContents(node);
                return [...range.getClientRects()].map(rect => rect.toJSON());
            })""")
        top()
        return js("""const preview = document.querySelector('iframe').getBoundingClientRect();
            const boxes = [...document.querySelectorAll('[data-scena-outline]')]
                .map(el => el.getBoundingClientRect());
            const rects = arguments[0], near = (a, b) => Math.abs(a - b) < 1;
            const sameLine = (box, rect) => near(box.top - preview.top, rect.top) &&
                near(box.bottom - preview.top, rect.bottom);
            return new Set(rects.map(rect => rect.top)).size >= 2 &&
                rects.every(rect => rect.top >= 0 && rect.bottom <= preview.height &&
                    boxes.some(box => sameLine(box, rect) && box.left - preview.left <= rect.left + 1 &&
                        box.right - preview.left >= rect.right - 1)) &&
                boxes.every(box => rects.some(rect => sameLine(box, rect)));""", rects)

    wait_for(whole_range_outlined)
    button("Hide threads")
    wait_for(whole_range_outlined)
    frame()
    assert js("""const p = document.querySelector('#passage'), range = document.createRange();
        range.selectNodeContents(p.querySelector('span'));
        const limit = arguments[0];
        const first = range.getClientRects()[0];
        scrollTo(0, scrollY + first.bottom - limit + 2);
        return range.getClientRects()[0].bottom <= limit && p.getBoundingClientRect().bottom > limit;""", expanded_height)
    top()
    wait_for(whole_range_outlined)
    button("Threads")
    wait_for(whole_range_outlined)
    frame()
    js("passage.after(passage.cloneNode(true))")
    top()
    assert_status("Needs review", "ambiguous")
    frame()
    js("const el=document.querySelector('#passage'); el.nextElementSibling.remove(); el.lastChild.data=' after the handoff.'")
    top()
    assert_status("Needs review", "ambiguous")
    frame()
    assert js("return window.actions") == 1
    top()
    print("Unmarked controls, SVG, canvas, refinement, keyboard, touch, and native multiline text drag passed.")


def check_locked_pick_resize(directory, visit, js, click, button, frame, top, ready):
    content = '<div style="height:580px"></div><button id="target">Open plan</button><div style="height:1100px"></div>'
    for nested in (True, False):
        source = directory / ("nested-resize.html" if nested else "root-resize.html")
        if nested:
            markup = '<div id="port" style="height:100vh;overflow:auto">' + content + '</div>'
        else:
            markup = content
        source.write_text('<!doctype html><meta charset="utf-8"><body style="margin:0">' + markup)
        visit(source)
        wait_for(ready)
        button("Inspect")
        frame()
        assert js("""const target = document.querySelector('#target').getBoundingClientRect();
            return target.top >= 0 && target.bottom <= innerHeight && scrollY === 0""")
        click("#target")
        top()
        wait_for(lambda: js("return !!document.querySelector('textarea')"))

        def target_visible():
            frame()
            try:
                return js("""const rect = document.querySelector('#target').getBoundingClientRect();
                    const port = document.querySelector('#port');
                    return rect.top >= 0 && rect.bottom <= innerHeight &&
                        (!port || (port.scrollTop > 0 && scrollY === 0 &&
                        document.scrollingElement.scrollHeight === innerHeight));""") and outlined(js, "#target", frame, top)
            finally:
                top()

        wait_for(target_visible)
        if not nested:
            frame()
            scrolled = js("""scrollTo(0, 900);
                return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() =>
                    resolve([scrollY, innerHeight, document.querySelector('#target').getBoundingClientRect().bottom]))));""")
            assert scrolled[0] == 900 and scrolled[2] < 0, scrolled
            top()
        button("Hide threads")
        if nested:
            wait_for(target_visible)
        else:
            frame()
            after = js("""return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() =>
                resolve([scrollY, innerHeight, document.querySelector('#target').getBoundingClientRect().bottom]))));""")
            assert after[0] == scrolled[0] and after[1] > scrolled[1] and after[2] < 0, after
            top()
    print("Panel resize recovered a nested pick and preserved the scroll position after leaving a locked pick.")


def check_reveal_evidence(directory, visit, js, click, button, enter_text, frame, top, lookup):
    def open_fixture(name, html):
        source = directory / (name + ".html")
        source.write_text('<!doctype html><meta charset="utf-8">' + html)
        visit(source)

    def post(body):
        enter_text(body)
        button("Post comment")
        return wait_for(lambda: js("return document.querySelector('article code')?.textContent"))

    def reveal(reference, label, status):
        button("Reveal", reference)
        wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent") == label)
        if status:
            assert lookup(reference)["current_target_status"] == status
        assert js("return !!document.querySelector('[data-scena-outline]')") == (label == "Attached")

    def select_text(selector):
        button("Pick text")
        frame()
        js("""const range = document.createRange();
              range.selectNodeContents(document.querySelector(arguments[0]));
              getSelection().removeAllRanges();
              getSelection().addRange(range)""", selector)
        top()
        button("Comment on selection")

    open_fixture("edit-row", '<div id="row"><p>Order 284</p><button>Edit</button><p>Order details</p></div>')
    button("Inspect")
    frame()
    click("#row button")
    top()
    reference = post("Review this order.")
    original = lookup(reference)["original_target"]
    assert [original["before"], original["quote"], original["after"]] == ["Order 284", "Edit", "Order details"]
    frame()
    js("""document.querySelector('#row').outerHTML =
          '<div id="row"><p>Order 713</p><button>Edit</button><p>Order details</p></div>'""")
    top()
    assert lookup(reference)["current_target_status"] == "ambiguous"
    reveal(reference, "Needs review", "ambiguous")

    open_fixture("form-evidence", '<section id="account"><p>Account settings</p>'
                 '<div><input value="private input" aria-label="Account"></div>'
                 '<div><select aria-label="Access"><option>private choice</option></select></div>'
                 '<div><textarea aria-label="Notes">private notes</textarea></div></section>')
    button("Inspect")
    frame()
    click("#account p")
    top()
    button("Parent")
    reference = post("Review these settings.")
    original = lookup(reference)["original_target"]
    assert original["tag"] == "section" and original["quote"] == "Account settings", original
    assert original["incomplete"] and "private" not in str(original), original

    open_fixture("full-passage", '<section id="original"><h2>Primary service</h2>'
                 '<p id="selected">Review the rollout steps.</p></section>'
                 '<section id="other"><h2>Standby service</h2></section>')
    select_text("#selected")
    reference = post("Review the primary service.")
    original = lookup(reference)["original_target"]
    assert original["before"] == original["after"] == ""
    assert original["context"] == {"before": "Primary service", "after": ""}, original
    reveal(reference, "Attached", "attached")
    frame()
    js("document.querySelector('#original').prepend(document.createElement('div'))")
    top()
    reveal(reference, "Attached", "attached")
    frame()
    js("const p = document.querySelector('#selected'); document.querySelector('#other').append(p.cloneNode(true)); p.remove()")
    top()
    assert lookup(reference)["current_target_status"] == "ambiguous"
    reveal(reference, "Needs review", "ambiguous")

    open_fixture("scroll-passage", '<div id="port" style="height:56px;overflow:auto"><div id="container">'
                 '<div style="height:160px"></div><span id="words">Verify the backup.</span>'
                 '<div style="height:160px"></div></div></div><script>window.scrollEvents = 0;'
                 'for (const event of ["scroll", "scrollend"]) '
                 'document.querySelector("#port").addEventListener(event, () => window.scrollEvents++)</script>')
    wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
    frame()
    js("document.querySelector('#port').scrollTop = 155")
    top()
    select_text("#words")
    reference = post("Review the backup.")
    button("Browse")

    def settled_scroll():
        return js("""return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() =>
                     resolve([document.querySelector('#port').scrollTop, window.scrollEvents]))))""")

    frame()
    js("document.querySelector('#port').scrollTop = 0")
    before = settled_scroll()
    bounds = js("""const port = document.querySelector('#port').getBoundingClientRect();
                  const container = document.querySelector('#container').getBoundingClientRect();
                  const words = document.querySelector('#words').getBoundingClientRect();
                  return container.top < port.bottom && words.top > port.bottom""")
    assert before[0] == 0 and bounds
    top()
    result = lookup(reference)
    assert result["current_target_status"] == "hidden", result
    frame()
    assert settled_scroll() == before
    top()
    reveal(reference, "Attached", "attached")
    frame()
    after = settled_scroll()
    assert after[0] > 0 and after[1] == before[1], (before, after)
    assert js("""const port = document.querySelector('#port').getBoundingClientRect();
                 const words = document.querySelector('#words').getBoundingClientRect();
                 return words.top >= port.top && words.bottom <= port.bottom""")
    js("document.querySelector('#words').textContent = 'Verify the mirror.'; document.querySelector('#port').scrollTop = 0")
    before = settled_scroll()
    top()
    reveal(reference, "Needs review", "ambiguous")
    frame()
    assert settled_scroll() == before and before[0] == 0
    top()
    print("Row and passage context rejected wrong targets. Form values stayed private. Range Reveal preserved authored scroll handlers.")


def check_confirmed_attachment(directory, visit, js, click, button, enter_text, frame, top, ready, lookup, scena):
    source = directory / "cutover-regression.html"
    shutil.copyfile(ROOT / "tests/fixtures/cutover.html", source)
    visit(source)
    button("Inspect")

    def choose(selector):
        frame()
        click(selector)
        top()

    choose("#cutover-button")
    wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'Cutover'"))
    enter_text("Review the traffic switch.")
    button("Post comment")
    reference = wait_for(lambda: js("return document.querySelector('article code')?.textContent"))
    original = lookup(reference)
    assert original["original_target"]["quote"] == "Cutover"

    def resolution(status, display):
        button("Reveal", reference)
        wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === arguments[0]", display))
        assert lookup(reference)["current_target_status"] == status, display
        assert js("return !!document.querySelector('[data-scena-outline]')") == (status == "attached")

    resolution("attached", "Attached")
    frame()
    js("document.querySelector('#cutover-button').textContent='Different action'")
    top()
    resolution("ambiguous", "Needs review")
    frame()
    js("document.querySelector('#cutover-button').hidden=true")
    top()
    resolution("hidden", "Target hidden")
    frame()
    js("document.querySelector('#cutover-button').remove()")
    top()
    resolution("removed", "Target removed")

    button("Replace attachment", reference)
    choose("button")
    button("Cancel replacement")
    assert lookup(reference)["current_target"] == original["original_target"]

    button("Replace attachment", reference)
    choose("button")
    old_frame = js("return document.querySelector('iframe').src")
    fresh = source.with_suffix(".new")
    fresh.write_text(source.read_text() + "<!-- accepted save -->")
    fresh.replace(source)
    wait_for(lambda: ready() and js("return document.querySelector('iframe').src !== arguments[0]", old_frame))
    assert js("return document.querySelector('[aria-label=\"Replacement attachment\"] p').textContent") == "Pick a target in the current preview."
    choose("button[aria-controls=replicate]")
    button("Confirm replacement")
    wait_for(lambda: js("return !document.querySelector('[aria-label=\"Replacement attachment\"]')"))
    resolution("attached", "Attached")
    persisted = lookup(reference)
    assert persisted["current_target"]["quote"] == "Replicate"
    assert persisted["current_target"]["kind"] == "element"
    assert persisted["original_revision"] != persisted["attachment_revision"]
    assert persisted["original_target"] == original["original_target"]
    frame()
    assert js("return document.querySelector('[aria-pressed=true]').textContent") == "Replicate"
    top()
    scena("stop")
    visit(source)
    wait_for(ready)
    button("Threads")
    resolution("attached", "Attached")
    restored = lookup(reference)
    for field in ("original_target", "original_revision", "current_target", "attachment_revision"):
        assert restored[field] == persisted[field], field

    source = directory / "moved-controls.html"
    shutil.copyfile(ROOT / "tests/fixtures/unmarked.html", source)
    visit(source)
    wait_for(ready)
    # Move the second layered control into normal flow so its full label is visible.
    frame()
    js("document.querySelector('#front').style.position='static'")
    top()
    button("Inspect")
    choose("#launch")
    enter_text("Keep this control.")
    button("Post comment")
    reference = wait_for(lambda: js("return document.querySelector('article code')?.textContent"))
    resolution("attached", "Attached")
    for update, status, display in [
        ("const wrap=document.createElement('div'); launch.before(wrap); wrap.append(launch)", "attached", "Attached"),
        ("launch.after(launch.cloneNode(true))", "ambiguous", "Needs review"),
        ("document.querySelectorAll('#launch').forEach(el=>el.remove())", "removed", "Target removed"),
    ]:
        frame()
        js(update)
        assert js("return window.actions") == 0
        top()
        resolution(status, display)
    print("Cutover font, live target changes, unmarked move, canceled and stale replacements, and restart passed.")


def check_linen(directory, js, visit, click, key, enter_text, button, frame, top, ready, cdp, viewport, zoom):
    def fits_shell():
        return js("return document.documentElement.scrollWidth === innerWidth")

    def focused(label):
        return js("""const el = document.activeElement;
            return el.textContent === arguments[0] && el.matches(':focus-visible') &&
                getComputedStyle(el).outlineWidth === '2px'""", label)

    def visible_outline(selector):
        frame()
        try:
            aligned = outlined(js, selector, frame, top)
        finally:
            top()
        return aligned and js("""const outline = document.querySelector('[data-scena-outline]');
            const box = outline.getBoundingClientRect(), preview = document.querySelector('iframe').getBoundingClientRect();
            const style = getComputedStyle(outline);
            const visible = Math.min(box.bottom, preview.bottom) - Math.max(box.top, preview.top);
            return visible >= Math.min(box.height, preview.height) - 2 &&
                style.outlineColor === arguments[0] && style.boxShadow.startsWith(arguments[1])""", stroke, outer)

    for width, height, scale in [(1280, 800, 1), (768, 480, 1), (390, 844, 1), (1280, 800, 2)]:
        zoom(scale)
        viewport(width, height)
        for starter, scheme, selector, color, font, shell, stroke, outer in [
            ("document", "light", "#decision", "rgb(251, 248, 240)", "Georgia", "rgb(238, 236, 228)",
             "rgb(100, 140, 101)", "rgb(255, 255, 255)"),
            ("interactive", "dark", "#advance", "rgb(19, 28, 35)", "system-ui", "rgb(32, 35, 30)",
             "rgb(146, 194, 141)", "rgb(23, 29, 23)"),
        ]:
            cdp("Emulation.setEmulatedMedia", {"features": [
                {"name": "prefers-color-scheme", "value": scheme},
                {"name": "prefers-reduced-motion", "value": "reduce"},
            ]})
            source = directory / f"{starter}-{width}-{scale}.html"
            shutil.copyfile(ROOT / "skills/scena/assets" / starter / "index.html", source)
            visit(source)
            wait_for(ready)
            assert js("return [innerWidth, innerHeight, devicePixelRatio, visualViewport.scale]") == [
                width // scale, height // scale, scale, 1]
            assert js("return getComputedStyle(document.body).backgroundColor") == shell
            assert fits_shell()
            frame()
            assert js("return getComputedStyle(document.body).backgroundColor") == color
            assert js("return getComputedStyle(document.querySelector('h2')).fontFamily.includes(arguments[0])", font)
            if starter == "interactive":
                click("#advance")
                click("input[value=degraded]")
            js("window.panelProbe = true")
            top()

            button("Inspect")
            wait_for(lambda: js("return !!document.querySelector('.anchor-hint')"))
            frame()
            # Start just inside the lower edge so opening the phone panel would
            # cover this target if the frame kept its old scroll position.
            x, y = js("""const el = document.querySelector(arguments[0]);
                scrollTo({top: scrollY + el.getBoundingClientRect().bottom - innerHeight + 8, behavior: 'instant'});
                const r = el.getBoundingClientRect();
                return [r.left + r.width / 2, r.top + r.height / 2]""", selector)
            top()
            left, upper = js("const r = document.querySelector('iframe').getBoundingClientRect(); return [r.left, r.top]")
            cdp("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": left + x, "y": upper + y})
            wait_for(lambda: visible_outline(selector))
            key("\ue007")
            wait_for(lambda: js("return !!document.querySelector('textarea')"))
            wait_for(lambda: visible_outline(selector))
            assert fits_shell()
            assert js("""const aside = document.querySelector('aside'), r = aside.getBoundingClientRect(),
                canvas = document.querySelector('iframe').parentElement.getBoundingClientRect();
                const style = getComputedStyle(aside);
                return matchMedia('(prefers-reduced-motion: reduce)').matches &&
                    style.scrollBehavior === 'auto' && style.transitionDuration === '0s' &&
                    (innerWidth <= 768 ? r.top >= canvas.bottom && canvas.height >= 96 &&
                        r.width === canvas.width && style.maxHeight !== 'none' : r.left >= canvas.right)""")
            enter_text("Keep this review draft.")
            key("\ue00c")
            wait_for(lambda: focused("Browse"))
            key("\ue004")
            wait_for(lambda: focused("Inspect"))
            key("\ue004")
            wait_for(lambda: focused("Threads"))
            if scale == 1 and width == 390:
                # Approximate the reduced content viewport with a software keyboard.
                enter_text(" Still editing.")
                viewport(width, 440)
                assert fits_shell()
                assert js("return document.activeElement === document.querySelector('textarea')")
                key("\ue004")
                wait_for(lambda: focused("Post comment"))
                viewport(width, height)
            draft = js("return document.querySelector('textarea').value")
            # The unchanged starter styles can require a reviewer label.
            if js("return !!document.querySelector('aside input')"):
                enter_text("Starter target", "aside input")
            button("Pick text")
            button("Browse")
            js("document.querySelector('aside header button').focus()")
            key("\ue007")
            wait_for(lambda: focused("Threads"))
            assert js("return !document.querySelector('aside')")
            key("\ue007")
            assert js("return document.querySelector('textarea').value") == draft
            if width == 1280 and scale == 1:
                # The enabled primary button keeps its contrasting fill on hover.
                x, y = js("""const button = [...document.querySelectorAll('aside button')]
                    .find(button => button.textContent === 'Post comment');
                    button.scrollIntoView({block: 'nearest'});
                    const r = button.getBoundingClientRect();
                    return [r.x + r.width / 2, r.y + r.height / 2]""")
                cdp("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
                wait_for(lambda: js("""const button = [...document.querySelectorAll('aside button:hover')]
                    .find(button => button.textContent === 'Post comment');
                    return button && getComputedStyle(button).backgroundColor === arguments[0]""",
                    "rgb(44, 98, 74)" if scheme == "light" else "rgb(182, 216, 172)"))
            button("Post comment")
            wait_for(lambda: js("return document.querySelectorAll('article').length === 1"))
            button("Reveal")
            wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Needs review'"))
            assert js("return document.querySelector('article h2').textContent.includes('Starter target')")
            button("Hide threads")
            button("Threads")
            frame()
            assert js("return window.panelProbe === true")
            if starter == "interactive":
                assert js("""return document.querySelector('#advance').disabled &&
                    document.querySelector('input[value=degraded]').checked &&
                    document.querySelector('[aria-current=step]').textContent === 'Expand · 25%'""")
            top()
            print(f"Linen {starter} {width}x{height} at {scale * 100}%: colors, focus, draft, target state and panel reflow passed.")

    zoom(1)
    viewport(390, 844)
    resource = "./" + "x" * 220
    source = directory / "long-resource.html"
    source.write_text(f"<script>fetch({json.dumps(resource)}).catch(() => {{}})</script>")
    visit(source)
    status = wait_for(lambda: js("""const status = document.querySelector('[role=status]')?.textContent;
        return status?.startsWith('Blocked resource: ') && status"""))
    displayed = status.removeprefix("Blocked resource: ")
    assert len(displayed) == 180 and displayed.endswith("x" * 100), status
    assert fits_shell()
    assert js("""const label = document.querySelector('[role=status]'), range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length > 1 && label.scrollWidth <= label.clientWidth""")
    old_src = js("return document.querySelector('iframe').src")
    button("Reload")
    wait_for(lambda: js("""return document.querySelector('iframe')?.src !== arguments[0] &&
        document.querySelector('[role=status]')?.textContent === arguments[1]""", old_src, status))
    button("Close")
    assert js("""return !document.querySelector('iframe') && document.activeElement.textContent === 'Reload' &&
        document.querySelector('[role=status]').textContent === 'Preview closed'""")
    button("Reload")
    wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === arguments[0]", status))
    print("Phone-width startup warning wrapped all 180 characters. Reload, Close and reopen passed.")


def check_preview_bundle(directory, source_dir, js, visit, click, enter_text, button, frame, top, ready, lookup):
    for name, browse, selector, label, anchor, comment in [
        ("northstar-decision", 'a[href="#rollback-owner"]', "#rollback-owner h2", "Open decision", "rollback-owner",
         "Can we name the person who owns rollback?"),
        ("northstar-rollout", '[data-condition="degraded"]', "#health-gates h2", "Health gates", "health-gates",
         "What signals tell us when to roll back?"),
        ("tidal-lab", "#high-tide", "#high-tide span", "High tide", None, "Which datum should observers log here?"),
    ]:
        source = directory / f"{name}.html"
        shutil.copyfile(source_dir / source.name, source)
        visit("./" + source.name)
        wait_for(ready)
        frame()
        marker = None
        if name == "tidal-lab":
            assert js("return document.querySelector('#water-level').textContent") == "0.4 m"
            marker = js("return document.querySelector('#tide-marker').style.transform")
        click(browse)

        def browse_state():
            if name == "northstar-decision":
                return js("return location.hash === '#rollback-owner'")
            if name == "northstar-rollout":
                return js("""return document.querySelector('#advance').disabled &&
                    document.querySelector('#latency').textContent === '310 ms' &&
                    document.querySelector('[data-condition=degraded]').getAttribute('aria-pressed') === 'true'""")
            return js("""return document.querySelector('#water-level').textContent === '2.8 m' &&
                document.querySelector('#tide-marker').style.transform !== arguments[0] &&
                document.querySelector('#high-tide').getAttribute('aria-pressed') === 'true'""", marker)

        assert browse_state()
        top()
        button("Inspect")
        frame()
        click(selector)
        top()
        wait_for(lambda: js("return !!document.querySelector('textarea')"))
        enter_text(comment)
        # Keep the fixture styles. Supply a label when the bridge can only
        # capture a locator and marks the original evidence incomplete.
        incomplete = js("return !!document.querySelector('aside input')")
        if incomplete:
            enter_text(label, "aside input")
        button("Post comment")
        reference = wait_for(lambda: js("return document.querySelector('article code')?.textContent"))
        saved = lookup(reference)["original_target"]
        assert saved.get("anchor") == anchor and label in (saved["label"] + saved["quote"]), saved
        button("Browse")
        button("Reveal")
        status = "Needs review" if incomplete else "Attached"
        wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === arguments[0]", status))
        frame()
        assert browse_state()
        top()
        print(f"{source.name}: Browse action and {label} comment passed. Reveal reported {status}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--installed", nargs=3, type=Path, metavar=("BINARY", "SKILL_DIR", "PROPOSAL"),
                        help="use an installed binary, skill directory, and packaged Cutover fixture")
    parser.add_argument("--qa-bundle", type=Path, metavar="DIRECTORY",
                        help="check disposable copies of the three prepared checkpoint B artifacts")
    args = parser.parse_args()
    if args.installed and args.qa_bundle:
        parser.error("choose either --installed or --qa-bundle")
    if args.installed:
        binary, skill, fixture = (path.resolve(strict=True) for path in args.installed)
        if not binary.is_file() or not os.access(binary, os.X_OK):
            parser.error("BINARY must be an executable file")
        if not (skill / "SKILL.md").is_file() or not fixture.is_file():
            parser.error("SKILL_DIR must contain SKILL.md and PROPOSAL must be a file")
    else:
        binary, fixture = ROOT / "target/debug/scena", ROOT / "tests/fixtures/proposal.html"

    with tempfile.TemporaryDirectory() as temp:
        env = dict(os.environ, XDG_RUNTIME_DIR=temp + "/runtime", XDG_STATE_HOME=temp + "/state #private")
        env.pop("SCENA_PROFILE", None)
        Path(env["XDG_RUNTIME_DIR"]).mkdir()
        if args.installed:
            profile = Path(temp) / "profile #private"
            profile.mkdir(mode=0o700)
            env.update(SCENA_PROFILE=str(profile), PATH=str(binary.parent))
            assert all(shutil.which(tool, path=env["PATH"]) is None for tool in ("node", "npm"))
            print(f"Installed binary {binary}; private temporary profile; node and npm absent from Scena PATH.")

        if args.qa_bundle:
            profile = Path(temp) / "profile"
            profile.mkdir(mode=0o700)
            env["SCENA_PROFILE"] = str(profile)

        def scena(*command):
            return subprocess.check_output([binary, *command], env=env, cwd=temp, text=True)

        def open_artifact(source):
            output = scena("open", "--no-browser", source)
            review, browser_url, _ = output.splitlines()
            assert review.startswith("Review ") and browser_url.startswith("file:///")
            return browser_url

        driver = subprocess.Popen(
            ["chromedriver", "--port=0"], stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True,
        )
        owner_stopped = False
        try:
            for line in driver.stdout:
                if "started successfully on port" in line:
                    port = int(line.strip().rstrip(".").split()[-1])
                    break
            else:
                raise RuntimeError("ChromeDriver failed to start")

            def call(path, data=None, method=None):
                req = Request(f"http://127.0.0.1:{port}" + path,
                              data=json.dumps(data).encode() if data is not None else None,
                              headers={"Content-Type": "application/json"}, method=method)
                try:
                    with urlopen(req, timeout=15) as response:
                        return json.load(response)["value"]
                except HTTPError as error:
                    raise RuntimeError(json.load(error)["value"]["message"]) from error

            session = call("/session", {"capabilities": {"alwaysMatch": {
                "browserName": "chrome", "goog:chromeOptions": {
                    "binary": "/usr/bin/chromium",
                    "args": ["--headless", "--force-dark-mode", "--disable-dev-shm-usage",
                             "--enable-blink-features=CSSCounterResetReversed",
                             "--user-data-dir=" + temp + "/browser"]
                }
            }}})
            prefix = "/session/" + session["sessionId"]

            def js(script, *args):
                return call(prefix + "/execute/sync", {"script": script, "args": args})

            def cdp(cmd, params):
                return call(prefix + "/goog/cdp/execute", {"cmd": cmd, "params": params})

            def viewport(width, height):
                cdp("Emulation.setDeviceMetricsOverride", {
                    "width": width, "height": height, "deviceScaleFactor": 1, "mobile": False,
                })

            def zoom(scale):
                # Use Chromium's page zoom setting. Pinch zoom does not reflow CSS.
                call(prefix + "/url", {"url": "chrome://settings/appearance"})
                assert js("""function find(root) {
                    const select = root.querySelector('#zoomLevel');
                    if (select) return select;
                    for (const el of root.querySelectorAll('*')) {
                        const match = el.shadowRoot && find(el.shadowRoot);
                        if (match) return match;
                    }
                }
                const select = find(document);
                select.value = String(arguments[0]);
                select.dispatchEvent(new Event('change'));
                return select.value""", scale) == str(scale)

            def visit(path):
                call(prefix + "/url", {"url": open_artifact(path)})

            def click(selector):
                element = call(prefix + "/element", {"using": "css selector", "value": selector})
                def interact():
                    try:
                        call(prefix + "/element/" + next(iter(element.values())) + "/click", {})
                    except RuntimeError as error:
                        if "element not interactable" in str(error):
                            return False
                        raise
                    return True
                wait_for(interact)

            def top():
                call(prefix + "/frame", {"id": None})

            def frame():
                call(prefix + "/frame", {"id": 0})

            def button(label, reference=None):
                def enabled():
                    return js("""return [...document.querySelectorAll('button')].find(b =>
                        b.textContent.trim() === arguments[0] && b.checkVisibility() && !b.disabled &&
                        (!arguments[1] || b.closest('article')?.querySelector('code')?.textContent === arguments[1]))""", label, reference)
                element = wait_for(enabled)
                call(prefix + "/element/" + next(iter(element.values())) + "/click", {})

            def draft_submit_disabled():
                return js("""return [...document.querySelectorAll('section button')].find(
                    button => button.textContent === 'Post comment').disabled""")

            def ready():
                return js("return document.querySelector('[role=status]')?.textContent === 'Ready'")

            def pick():
                frame()
                click("#cutover")
                assert js("return document.getElementById('replicate').getAttribute('aria-pressed')") == "true"
                assert js("return document.getElementById('cutover').getAttribute('aria-pressed')") == "false"
                assert js("return document.getElementById('replication').checkVisibility()")
                top()
                wait_for(lambda: js("return document.querySelector('textarea')?.checkVisibility()"))

            def enter_text(body, selector="textarea"):
                element = call(prefix + "/element", {"using": "css selector", "value": selector})
                call(prefix + "/element/" + next(iter(element.values())) + "/value", {"text": body})

            def key(value):
                call(prefix + "/actions", {"actions": [{"type": "key", "id": "keyboard",
                     "actions": [{"type": "keyDown", "value": value}, {"type": "keyUp", "value": value}]}]})

            def browse_proposal():
                for step, section, expected in [
                    ("cutover", "switch", "Route new traffic to the replacement service."),
                    ("replicate", "replication", "Replicate traffic to the new service."),
                ]:
                    click("#" + step)
                    assert js("return [...document.querySelectorAll('[data-step][aria-pressed=true]')].map(el => el.id)") == [step]
                    assert js("return [...document.querySelectorAll('body > section')].filter(el => el.checkVisibility()).map(el => el.id)") == [section]
                    assert js("return document.getElementById(arguments[0]).textContent", section) == expected

            try:
                print("Chromium", session["capabilities"]["browserVersion"])
                call(prefix + "/goog/cdp/execute", {"cmd": "Emulation.setEmulatedMedia",
                     "params": {"features": [{"name": "prefers-color-scheme", "value": "dark"}]}})
                if args.qa_bundle:
                    viewport(390, 844)
                    check_preview_bundle(Path(temp), args.qa_bundle, js, visit, click, enter_text, button,
                                         frame, top, ready,
                                         lambda ref: json.loads(scena("threads", "show", ref, "--json")))
                    return

                if args.installed:
                    document = Path(temp) / "document.html"
                    shutil.copyfile(skill / "assets/document/index.html", document)
                    visit(document)
                    wait_for(ready)
                    frame()
                    assert js("return document.querySelector('h1').textContent") == "Move Northstar in stages"
                    assert js("return document.querySelectorAll('table tbody tr').length") == 3
                    wait_for(lambda: js("return document.querySelector('#decision').checkVisibility()"))
                    top()

                    simulator = Path(temp) / "simulator.html"
                    shutil.copyfile(skill / "assets/interactive/index.html", simulator)
                    visit(simulator)
                    wait_for(ready)
                    frame()
                    assert js("return document.querySelector('#traffic-split').textContent.includes('Northstar 5%')")
                    click('#advance')
                    assert js("return document.querySelector('[aria-current=step]').textContent") == "Expand · 25%"
                    click('input[value=degraded]')
                    assert js("return document.querySelector('#advance').disabled")
                    assert js("return document.querySelector('#health').textContent.includes('Both checks fail')")
                    js("document.querySelector('#reset').focus()")
                    key("\ue007")
                    assert js("return document.querySelector('[aria-current=step]').textContent") == "Canary · 5%"
                    assert js("return document.querySelector('input[value=healthy]').checked && !document.querySelector('#advance').disabled")
                    top()

                    existing = Path(temp) / "existing.html"
                    existing_html = ('<!doctype html><meta charset="utf-8"><title>Existing page</title>'
                                     '<link rel="icon" href="data:image/png;base64,'
                                     'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQaEgAAAHcAQm9Ii4YAAAAAElFTkSuQmCC">'
                                     '<h1>Independent HTML file</h1>')
                    existing.write_text(existing_html)
                    visit(existing)
                    wait_for(ready)
                    frame()
                    assert js("return document.querySelector('h1').textContent") == "Independent HTML file"
                    assert js("""const icon = new Image(); icon.src = document.querySelector('link[rel=icon]').href;
                        return icon.decode().then(() => icon.naturalWidth === 1 && icon.naturalHeight === 1)""")
                    assert existing.read_text() == existing_html
                    top()
                    print("Both installed starters and the existing HTML reached Ready. Simulator advance, blocked state and keyboard reset passed. PNG decoded.")

                proposal = Path(temp) / "proposal.html"
                shutil.copyfile(fixture, proposal)
                with proposal.open("a") as source:
                    source.write("""<script>if (location.hash === '#silent') {
                        const parse = JSON.parse;
                        JSON.parse = function(...args) {
                            const value = parse(...args);
                            if (value?.type === 'hello') {
                                window.silentHook = true;
                                return null;
                            }
                            return value;
                        };
                    }</script>""")
                source_link = Path(temp) / "proposal-alias.html"
                source_link.symlink_to(proposal)
                original_launcher = open_artifact(source_link)
                call(prefix + "/url", {"url": original_launcher})
                wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
                assert js("return document.querySelector('iframe').getAttribute('sandbox')") == "allow-scripts"
                wait_for(lambda: js("return matchMedia('(prefers-color-scheme: dark)').matches"))
                preview_url = js("return document.querySelector('iframe').src")
                call(prefix + "/frame", {"id": 0})
                wait_for(lambda: js("return matchMedia('(prefers-color-scheme: dark)').matches"))
                browse_proposal()
                print("Browse switched to Cutover and back to Replicate.")
                js("""const anchor=document.querySelector('#cutover');
                      const scroll=document.createElement('div');
                      scroll.id='steps-scroll';
                      scroll.style.cssText='overflow:auto;height:44px';
                      anchor.before(scroll); scroll.append(anchor);
                      const spacer=document.createElement('div'); spacer.style.height='400px'; scroll.append(spacer)""")
                js("""const cutover=document.querySelector('#cutover');
                      for (const type of ['pointerover', 'pointermove','mouseover','mouseenter']) {
                        cutover.addEventListener(type, () => {
                          document.body.dataset.hoverAction = type;
                          cutover.click();
                        });
                      }""")
                js("document.body.dataset.frameIdentity = 'before-thread'")
                top()
                js("""window.previewMessages = []; addEventListener('message', e => {
                      if (e.source === document.querySelector('iframe')?.contentWindow)
                        window.previewMessages.push(e.data)
                    })""")
                button("Inspect")
                pick()
                frame()
                assert js("return document.body.dataset.hoverAction === undefined")
                top()
                js("""const field=document.querySelector('textarea');
                      const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
                      window.editDraft = value => { set.call(field, value);
                        field.dispatchEvent(new Event('input', {bubbles:true})) };
                      window.editDraft('🍋'.repeat(8193))""")
                assert js("return document.querySelector('#comment-limit').textContent.includes('Remove 1 more character')")
                assert draft_submit_disabled()
                js("window.editDraft('🍋'.repeat(8192))")
                assert not draft_submit_disabled()
                js("window.editDraft('')")
                comment = "Where do we check whether it’s safe to switch traffic?"
                enter_text(comment)
                # Stall the response after commit until the request deadline expires.
                js("""const request = window.fetch;
                      window.fetch = async (...args) => {
                        const response = await request(...args);
                        if (args[1]?.method === 'POST') {
                          window.fetch = request;
                          const signal = args[1].signal;
                          signal.throwIfAborted();
                          return new Promise((_, reject) => signal.addEventListener('abort',
                            () => reject(signal.reason), {once:true}));
                        }
                        return response;
                      }""")
                button("Post comment")
                wait_for(lambda: js("return document.querySelector('textarea')?.value === arguments[0]", comment))
                wait_for(lambda: js("return document.querySelector('[role=alert]')?.textContent.includes('unconfirmed')"))
                button("Retry comment")
                wait_for(lambda: js("return !document.querySelector('textarea')"))
                assert js("return document.querySelectorAll('article').length") == 1
                wait_for(lambda: js("return document.querySelector('[data-testid=reference]')?.textContent.includes('/')"))
                frame()
                js("document.querySelector('#steps-scroll').scrollTop=300")
                assert js("const el=document.querySelector('#cutover');"
                          "return el.getBoundingClientRect().bottom <= el.parentNode.getBoundingClientRect().top")
                top()
                button("Reveal")
                frame()
                wait_for(lambda: outlined(js, "#cutover", frame, top))
                top()
                wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
                frame()
                assert js("""const el = document.querySelector('#cutover'), port = el.parentElement;
                    const text = document.createRange(); text.selectNodeContents(el);
                    port.scrollTop = text.getBoundingClientRect().y + text.getBoundingClientRect().height / 2 -
                        port.getBoundingClientRect().top + port.scrollTop;
                    const clip = port.getBoundingClientRect().top, label = text.getBoundingClientRect();
                    return label.top < clip && label.bottom > clip""")
                top()
                button("Reveal")
                frame()
                wait_for(lambda: js("return document.querySelector('#steps-scroll').scrollTop === 0"))
                assert outlined(js, "#cutover", frame, top)
                top()
                wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
                reference = js("return document.querySelector('[data-testid=reference]').textContent")

                def lookup(ref=reference):
                    return json.loads(scena("threads", "show", ref, "--json"))

                def attached():
                    result = lookup()
                    return result if result["current_target_status"] == "attached" else None

                frame()
                js("""window.lookupMutations = 0;
                      new MutationObserver(records => window.lookupMutations += records.length)
                        .observe(document.documentElement, {childList:true, subtree:true, attributes:true})""")
                top()
                result = wait_for(attached)
                frame()
                assert js("return window.lookupMutations") == 0
                assert result["schema_version"] == 1
                assert [result["review"], result["thread"]] == reference.split("/")
                assert result["lifecycle"] == "open" and result["source_status"] == "available"
                assert result["original_target"]["anchor"] == "cutover"
                assert result["original_target"]["label"] == "2. Cut over"
                assert result["quoted_content"]["body"] == comment
                assert result["revision"] == result["current_revision"]
                assert result["source_path"] == str(proposal)
                assert bytes(result["source_path_bytes"]) == os.fsencode(proposal)
                print("Version 1 lookup matched the reference, Cutover target, revision, comment and canonical source.")
                js("""document.querySelector('#cutover').textContent='Replacement';
                      document.querySelector('#steps-scroll').scrollTop=300""")
                top()
                button("Reveal")
                wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Needs review'"))
                frame()
                assert js("return document.querySelector('#steps-scroll').scrollTop") == 300
                js("document.querySelector('#cutover').textContent='2. Cut over'")
                top()
                button("Reveal")
                wait_for(lambda: js("return document.querySelector('article > p:last-child')?.textContent === 'Attached'"))
                button("Resolve")
                button("Reopen")
                frame()
                assert js("return document.body.dataset.frameIdentity") == "before-thread"
                assert js("return document.querySelector('#replicate').getAttribute('aria-pressed')") == "true"
                assert js("return document.querySelector('#cutover').getAttribute('aria-pressed')") == "false"
                assert js("return document.querySelector('#replication').checkVisibility() && !document.querySelector('#switch').checkVisibility()")
                top()
                print("Cutover revealed, resolved and reopened with Replicate active in the same document.")

                button("Inspect")
                pick()
                enter_text("Keep my draft.")
                assert js("return document.activeElement === document.querySelector('textarea')")
                original_src = js("return document.querySelector('iframe').src")
                replacement = proposal.with_suffix(".new")
                replacement.write_text(proposal.read_text() + "<!-- replacement -->")
                replacement.replace(proposal)
                wait_for(lambda: js("return document.querySelector('iframe')?.src !== arguments[0]", original_src) and ready())
                assert js("return document.querySelector('textarea')?.value") == "Keep my draft."
                assert js("return document.activeElement === document.querySelector('textarea')")
                assert js("return document.body.textContent.includes('Pick a target in the current preview.')")
                assert draft_submit_disabled()
                pick()
                button("Post comment")
                wait_for(lambda: js("return document.body.textContent.includes('Keep my draft.') && !document.querySelector('textarea')?.value"))
                print("Replacement preserved the draft and accepted the new pick.")

                # A cancellation keeps the original pick usable beyond the readiness deadline.
                button("Inspect")
                pick()
                frame()
                assert js("""addEventListener('beforeunload', e => e.preventDefault(), {once:true});
                          return !dispatchEvent(new Event('beforeunload', {cancelable:true}))""")
                top()
                time.sleep(5.2)
                assert ready()
                assert js("return document.querySelector('section > p')?.textContent === '2. Cut over'")
                pick()

                # Collect authentic messages from this iframe document before replacing it.
                js("window.previewMessages = []")
                button("Reload")
                wait_for(ready)
                button("Inspect")
                pick()
                messages = js("return window.previewMessages")
                assert {"ready", "pick"}.issubset({json.loads(m)["type"] for m in messages})
                frame()
                js("document.body.dataset.sameDocument='yes'; location.hash='silent'")
                assert js("return document.body.dataset.sameDocument") == "yes"
                top()
                assert ready()
                frame()
                js("setTimeout(() => location.reload(), 0)")
                wait_for(lambda: js("return document.readyState === 'complete' && window.silentHook && document.title === 'Service migration' && !!document.querySelector('#cutover') && !document.body.dataset.sameDocument"))
                js("for (const message of arguments[0]) parent.postMessage(message, '*')", messages)
                top()
                wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Preview did not respond'"))
                assert js("return !document.querySelector('textarea')")
                button("Close")
                assert js("return !document.querySelector('iframe')")
                button("Reload")
                wait_for(ready)
                print("Silent full reload rejected previous messages and timed out. Close and Reload recovered.")
                call(prefix + "/url", {"url": preview_url})
                assert js("return document.body.textContent.includes('Open the review URL')")
                print("Direct preview opened the review URL instruction.")
                # Write through a different directory so Notify misses both saves.
                call(prefix + "/url", {"url": original_launcher})
                wait_for(ready)
                alias_dir = Path(temp) / "aliases"
                alias_dir.mkdir()
                alias = alias_dir / "proposal.html"
                os.link(proposal, alias)
                accepted = proposal.read_text()
                alias.write_text('<img src="unavailable.png">')
                assert lookup()["source_status"] == "invalid"
                wait_for(lambda: js("return document.body.textContent.includes('Invalid source')"))
                old_frame = js("return document.querySelector('iframe').src")
                alias.write_text(accepted + '<p id="hardlink-save">Changed through alias</p>')
                assert lookup()["source_status"] == "available"
                wait_for(lambda: ready() and js("return document.querySelector('iframe').src !== arguments[0]", old_frame))
                frame()
                assert js("return !!document.querySelector('#hardlink-save')")
                top()
                if args.installed:
                    copy_dir = Path(temp) / "copy"
                    copy_dir.mkdir()
                    duplicate = copy_dir / proposal.name
                    shutil.copyfile(proposal, duplicate)
                    visit(duplicate)
                    wait_for(ready)
                    assert js("return location.pathname.split('/').at(-1)") != reference.split("/")[0]
                    button("Threads")
                    assert js("return document.querySelectorAll('article').length") == 0
                    print("An equal-byte copy opened a separate review with no threads.")

                scena("stop")
                proposal.unlink()
                source_link.unlink()
                shutil.rmtree(env["XDG_RUNTIME_DIR"])
                call(prefix + "/url", {"url": original_launcher})
                wait_for(lambda: js("return document.querySelector('#recovery')?.checkVisibility()"))
                recovery = shlex.split(js("return document.querySelector('#recovery code').textContent"))
                assert recovery == ["scena", "open", "--review", reference.split("/")[0], "--no-browser"]
                reopened = scena(*recovery[1:])
                assert reopened.splitlines()[0] == "Review " + reference.split("/")[0]
                assert lookup()["source_status"] == "unavailable"
                call(prefix + "/url", {"url": reopened.splitlines()[1]})
                wait_for(ready)
                assert js("return document.body.textContent.includes('Source unavailable')")
                frame()
                click("#cutover")
                assert js("return document.querySelector('#switch').checkVisibility()")
                click("#replicate")
                top()
                button("Threads")
                def thread_state():
                    return js("""return [...document.querySelectorAll('article')].find(a =>
                        a.querySelector('code').textContent === arguments[0])?.querySelector('span').textContent""", reference)
                assert thread_state() == "Open"
                button("Resolve", reference)
                wait_for(lambda: thread_state() == "Resolved")
                assert lookup()["lifecycle"] == "resolved"
                button("Reopen", reference)
                wait_for(lambda: thread_state() == "Open")
                assert lookup()["lifecycle"] == "open"
                print("CLI reconciliation updated the live shell. Launcher recovery restored Browse and owner writes after source loss.")
                check_evidence(proposal, js, visit, pick, click, key, enter_text, button, frame, top, wait_for, lookup)
                check_rendered_geometry(Path(temp), js, visit, click, enter_text, button, frame, top, lookup)
                viewport(390, 844)
                cdp("Emulation.setEmulatedMedia", {"features": [
                    {"name": "prefers-color-scheme", "value": "dark"},
                    {"name": "prefers-reduced-motion", "value": "reduce"},
                ]})
                check_unmarked_input(Path(temp) / "unmarked-input.html", js, visit, click, key, enter_text,
                                     button, frame, top, lookup, cdp)
                check_locked_pick_resize(Path(temp), visit, js, click, button, frame, top, ready)
                cdp("Emulation.clearDeviceMetricsOverride", {})
                check_reveal_evidence(Path(temp), visit, js, click, button, enter_text, frame, top, lookup)
                check_confirmed_attachment(Path(temp), visit, js, click, button, enter_text, frame, top, ready, lookup, scena)
                boxless = Path(temp) / "boxless-navigation.html"
                boxless.write_text('<button id="start" data-scena-anchor>Start</button>'
                                   '<div style="height:140vh"></div><div id="port" style="overflow:auto;height:50px">'
                                   '<div style="height:200px"></div><a id="end" data-scena-anchor '
                                   'style="display:contents" href="#activated">Finish</a></div>')
                visit(boxless)
                wait_for(ready)
                button("Inspect")
                key("\ue015")
                frame()
                assert js("""const el=document.querySelector('#end'), range=document.createRange();
                    range.selectNodeContents(el);
                    const rect=range.getBoundingClientRect();
                    return scrollY > 0 && document.querySelector('#port').scrollTop > 0
                      && el === document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)""")
                top()
                key("\ue007")
                wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'Finish'"))
                frame()
                assert js("return location.hash === ''")
                top()
                inputs = Path(temp) / "inputs.html"
                inputs.write_text('<h2 data-scena-anchor id="first">First</h2>'
                                  '<div style="overflow:hidden;height:1px"><span style="position:relative;top:40px" '
                                  'data-scena-anchor id="clipped">Clipped</span></div>'
                                  '<div style="position:relative"><button data-scena-anchor id="covered">Covered</button>'
                                  '<i style="position:absolute;inset:0;background:black"></i></div>'
                                  '<div style="position:relative"><button data-scena-anchor id="masked">Masked</button>'
                                  '<i style="position:absolute;inset:0;background:black;pointer-events:none"></i></div>'
                                  '<div id="scroller" style="height:36px;overflow:auto"><div style="height:240px"></div>'
                                  '<button data-scena-anchor id="second">Second</button></div>'
                                  '<div style="height:200vh"></div>'
                                  '<script>for (const type of ["touchstart","touchend","click"])'
                                  'addEventListener(type, () => document.body.dataset.activated = type)</script>')
                visit(inputs)
                wait_for(ready)
                button("Inspect")

                frame()
                js("document.body.dispatchEvent(new PointerEvent('pointermove', {bubbles:true}))")
                top()
                key("\ue013")  # ArrowUp from empty space selects the last reachable anchor.
                wait_for(lambda: js("""const hint = document.querySelector('.anchor-hint');
                    return hint?.checkVisibility() && hint.textContent === 'second'"""))
                frame()
                assert js("""const scroller=document.querySelector('#scroller'), button=document.querySelector('#second');
                    const r=button.getBoundingClientRect(), viewport=scroller.getBoundingClientRect();
                    return scroller.scrollTop > 0 && r.top >= viewport.top && r.bottom <= viewport.bottom
                      && document.elementFromPoint(r.left+3,r.top+3) === button && !document.body.dataset.activated""")
                top()
                key("\ue007")
                wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'Second'"))
                frame()
                js("""document.querySelector('#second').style.clipPath='circle(50%)';
                      document.querySelector('#scroller').scrollTop=0""")
                top()
                key("\ue013")  # ArrowUp to the first anchor
                key("\ue015")  # ArrowDown to the offscreen, circle-clipped anchor
                frame()
                assert js("""const el=document.querySelector('#second'), r=el.getBoundingClientRect();
                    return document.querySelector('#scroller').scrollTop > 0
                      && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2) === el && !document.body.dataset.activated""")
                assert outlined(js, "#second", frame, top)
                top()
                key("\ue007")  # Enter
                wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'second'"))
                key("\ue00c")  # Escape
                wait_for(lambda: js("return document.activeElement?.textContent === 'Browse'"))
                button("Hide threads")
                button("Inspect")
                left, top_edge = js("const r=document.querySelector('iframe').getBoundingClientRect(); return [r.left,r.top]")
                frame()
                x, y = js("const r=document.querySelector('#first').getBoundingClientRect(); return [r.left+8,r.top+8]")
                top()

                def touch(kind, x=None, y=None):
                    points = [] if x is None else [{"x": x + left, "y": y + top_edge}]
                    call(prefix + "/goog/cdp/execute", {"cmd": "Input.dispatchTouchEvent",
                         "params": {"type": kind, "touchPoints": points}})

                frame()
                mx, my = js("const r=document.querySelector('#masked').getBoundingClientRect(); return [r.x+4,r.y+4]")
                click("#masked")
                top()
                touch("touchStart", mx, my)
                touch("touchEnd")
                assert not js("return !!document.querySelector('aside')")
                touch("touchStart", x, y)
                touch("touchCancel")
                assert not js("return !!document.querySelector('aside')")
                touch("touchStart", x, y)
                touch("touchEnd")
                wait_for(lambda: js("return document.querySelector('section > p')?.textContent === 'First'"))
                frame()
                assert not js("return document.body.dataset.activated")
                top()
                # Chromium can suppress compatibility mouse input after touch.
                # Close the composer with the keyboard before testing scrolling.
                js("document.querySelector('aside header button').focus()")
                key("\ue007")
                wait_for(lambda: js("return !document.querySelector('aside')"))
                touch("touchStart", x, y + 180)
                touch("touchMove", x, y + 40)
                touch("touchEnd")
                frame()
                wait_for(lambda: js("return scrollY > 0"))
                js("scrollTo(0,0)")
                top()
                assert not js("return !!document.querySelector('aside')")
                print("Keyboard scrolled to a button, selected it and escaped. Touch scrolled, cancelled and picked without activation.")
                routed = Path(temp) / "routed.html"
                routed.write_text("<p id='details'>Details</p><script>"
                                  "document.body.dataset.initialHash = location.hash;"
                                  "location.hash = 'details';</script>")
                visit(routed)
                wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
                call(prefix + "/frame", {"id": 0})
                assert js("return [document.body.dataset.initialHash, location.hash]") == ["", "#details"]
                call(prefix + "/frame/parent", {})
                print("Preview reached Ready after the artifact set its startup fragment.")
                fetch_fixture = Path(temp) / "fetch.html"
                fetch_fixture.write_text("<template><script>void 0</script></template>"
                                         "<script>fetch('./controls.json').catch(() => {})</script>")
                visit(fetch_fixture)
                wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent.includes('controls.json')"))
                print("The shell identified controls.json after CSP blocked the startup fetch.")
                blocked = Path(temp) / "blocked.html"
                blocked.write_text('<meta http-equiv="Content-Security-Policy" content="script-src \'none\'"><p>Fixture</p>')
                visit(blocked)
                wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Preview did not respond'"))
                assert js("return [...document.querySelectorAll('button')].some(b => b.textContent === 'Reload')")
                button("Close")
                assert js("return !document.querySelector('iframe') && document.querySelector('[role=status]').textContent === 'Preview closed'")
                print("Readiness timeout showed Reload and Close. Close removed the frame.")
                visit(routed)
                wait_for(ready)
                direct_review_url = js("return location.href")
                check_reconnect(direct_review_url, routed,
                                lambda url: call(prefix + "/url", {"url": url}), js, frame, top)
                if not args.installed:
                    check_linen(Path(temp), js, visit, click, key, enter_text, button, frame, top, ready,
                                cdp, viewport, zoom)
                if args.installed:
                    offline_dir = Path(temp) / "offline"
                    offline_dir.mkdir()
                    offline_file = offline_dir / fixture.name
                    shutil.copyfile(fixture, offline_file)
                    listener = urlsplit(direct_review_url)
                    assert listener.hostname == "127.0.0.1" and listener.port is not None

                    def listener_closed():
                        try:
                            with socket.create_connection((listener.hostname, listener.port), timeout=0.2):
                                return False
                        except ConnectionRefusedError:
                            return True

                    assert not listener_closed()
                    scena("stop")
                    owner_stopped = True
                    wait_for(listener_closed)
                    probe_url = f"http://127.0.0.1:{port}/status"
                    probe = "return fetch(arguments[0], {mode:'no-cors', cache:'no-store'}).then(() => true, () => false)"
                    call(prefix + "/url", {"url": probe_url})
                    assert js(probe, probe_url)
                    call(prefix + "/chromium/network_conditions", {"network_conditions": {
                        "offline": True, "latency": 0, "download_throughput": 0, "upload_throughput": 0}})
                    call(prefix + "/url", {"url": offline_file.as_uri()})
                    assert js("return location.href") == offline_file.as_uri()
                    call("/status")  # Confirm the host can still reach the probe endpoint.
                    assert not js(probe, probe_url)
                    browse_proposal()
                    print("Scena stopped and its loopback listener closed. The packaged proposal copy switched steps with Chromium offline.")
            finally:
                call(prefix, method="DELETE")
        finally:
            driver.terminate()
            driver.wait(timeout=10)
            if not owner_stopped:
                subprocess.run([binary, "stop"], env=env, cwd=temp, check=False)


if __name__ == "__main__":
    main()
