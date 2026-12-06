"""Exercise the built Scena binary with Chromium and ChromeDriver on Linux."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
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


def main():
    with tempfile.TemporaryDirectory() as temp:
        env = dict(os.environ, SCENA_PROFILE=temp + "/scena")
        binary = ROOT / "target/debug/scena"

        def open_artifact(source):
            output = subprocess.check_output(
                [binary, "open", "--no-browser", source], env=env, cwd=temp, text=True
            )
            return output.splitlines()[1]

        driver = subprocess.Popen(
            ["chromedriver", "--port=0"], stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True,
        )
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
                             "--user-data-dir=" + temp + "/browser"]
                }
            }}})
            prefix = "/session/" + session["sessionId"]

            def js(script):
                return call(prefix + "/execute/sync", {"script": script, "args": []})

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

            try:
                print("Chromium", session["capabilities"]["browserVersion"])
                call(prefix + "/goog/cdp/execute", {"cmd": "Emulation.setEmulatedMedia",
                     "params": {"features": [{"name": "prefers-color-scheme", "value": "dark"}]}})
                visit(ROOT / "poc/proposal.html")
                wait_for(lambda: js("return document.querySelector('[role=status]')?.textContent === 'Ready'"))
                assert js("return document.querySelector('iframe').getAttribute('sandbox')") == "allow-scripts"
                assert js("return matchMedia('(prefers-color-scheme: dark)').matches")
                preview_url = js("return document.querySelector('iframe').src")
                call(prefix + "/frame", {"id": 0})
                assert js("return matchMedia('(prefers-color-scheme: dark)').matches")
                for button, section, expected in [
                    ("cutover", "switch", "Route new traffic to the replacement service."),
                    ("replicate", "replication", "Replicate traffic to the new service."),
                ]:
                    click("#" + button)
                    assert js(f"return document.getElementById('{button}').getAttribute('aria-pressed')") == "true"
                    assert js(f"return document.getElementById('{section}').checkVisibility()")
                    assert js(f"return document.getElementById('{section}').textContent") == expected
                    print(button, "pressed;", expected)
                call(prefix + "/url", {"url": preview_url})
                assert js("return document.body.textContent.includes('Open the review URL')")
                print("Direct preview opened the review URL instruction.")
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
                click("button:last-child")
                assert js("return !document.querySelector('iframe') && document.querySelector('[role=status]').textContent === 'Preview closed'")
                print("Readiness timeout showed Reload and Close. Close removed the frame.")
            finally:
                call(prefix, method="DELETE")
        finally:
            driver.terminate()
            driver.wait(timeout=10)
            subprocess.run([binary, "stop"], env=env, check=False)


if __name__ == "__main__":
    main()
