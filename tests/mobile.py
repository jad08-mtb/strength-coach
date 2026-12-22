"""Run python3 tests/mobile.py with Playwright and system Chromium installed."""
import json
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright


def exercise(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.set_default_timeout(4000)
    page.add_init_script("Date.now = () => 1800000000000 + Number(sessionStorage.offset || 0)")
    page.goto(url)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.reload()

    def click(label):
        page.get_by_text(label, exact=True).first.click()

    def read(selector):
        return page.locator(selector).inner_text()

    def advance(seconds):
        page.evaluate("""ms => {
            sessionStorage.offset = Number(sessionStorage.offset || 0) + ms
            document.dispatchEvent(new Event('visibilitychange'))
        }""", seconds * 1000)

    def export():
        with page.expect_download() as download:
            click("Export results")
        return json.loads(download.value.path().read_text())

    old = {"title": "Old", "date": "2025-01-02", "notes": "keep",
           "exercises": [{"name": "Row", "rest": 50, "sets": [
               {"weight": "50", "reps": "5", "actualWeight": "55",
                "actualReps": "6", "done": True}]}]}
    page.evaluate("""w => localStorage.setItem('strength-coach-v1',
        JSON.stringify({workout:w, history:[w]}))""", old)
    page.reload()
    assert read("#complete") == "Mark incomplete"
    click("Records")
    assert "55 lb × 6" in read("body")
    plan = {"title": "Strength A", "exercises": [
        {"name": "Squat", "rest": 90, "cues": "Brace", "sets": [{"weight": 95, "reps": 5}]},
        {"name": "Press", "sets": [{"weight": 45, "reps": 8}, {"weight": 50, "reps": 6}]}]}
    click("Import")
    page.fill("#paste", json.dumps(plan))
    click("Load workout")
    assert "Brace" in read("#training")
    for width, height in [(320, 640), (390, 844), (375, 812)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("""document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector('.actions').getBoundingClientRect().bottom <=
            document.querySelector('nav').getBoundingClientRect().top""")
    page.get_by_label("Actual reps").fill("5")
    click("Complete set")
    assert page.input_value("#exercise") == "1"
    assert read("#count") == "1 / 3 sets"
    advance(12)
    assert read("#restTime") == "1:18" and read("#elapsed") == "0:12"
    page.click("#pauseRest")
    page.click("#work")
    click("+15s")
    advance(100)
    page.reload()
    assert read("#elapsed") == "0:12" and read("#restTime") == "1:33"
    page.click("#work")
    page.click("#pauseRest")
    advance(30)
    page.reload()
    assert read("#elapsed") == "0:42" and read("#restTime") == "1:03"

    session = page.context.new_cdp_session(page)

    def swipe(start, end):
        for kind, x in [("touchStart", start), ("touchMove", end), ("touchEnd", None)]:
            session.send("Input.dispatchTouchEvent", {
                "type": kind, "touchPoints": [] if x is None else [{"x": x, "y": 280}]})

    swipe(60, 300)
    assert read("#complete") == "Mark incomplete"
    page.get_by_label("Actual weight").fill("105")
    swipe(300, 60)
    assert page.input_value("#exercise") == "1"
    page.get_by_label("Next set").click()
    assert "Set 2 of 2" in read("#training")
    page.get_by_label("Previous set").click()
    assert "Set 1 of 2" in read("#training")
    page.select_option("#exercise", "0")
    assert page.get_by_label("Actual weight").input_value() == "105"
    click("Mark incomplete")
    assert read("#count") == "0 / 3 sets"
    click("Complete set")
    click("Skip")
    assert read("#restTime") == "0:00"
    page.click("summary")
    page.fill("#notes", "Felt strong")
    assert export()["durationSeconds"] == 42
    page.context.set_offline(True)
    page.goto(url + "index.html")
    advance(3600)
    assert read("#elapsed") == "1:00:42"
    assert page.input_value("#notes") == "Felt strong"
    click("Finish workout")
    advance(100)
    result = export()
    assert result["durationSeconds"] == 3642 and result["notes"] == "Felt strong"
    assert page.evaluate("JSON.parse(localStorage['strength-coach-v1']).history[1]") == old
    click("Records")
    assert "105 lb × 5" in read("body")
    click("Import")
    page.set_input_files("#file", {"name": "plan.json", "mimeType": "application/json",
                                   "buffer": json.dumps(plan).encode()})
    click("Start")
    advance(5)
    assert read("#elapsed") == "0:05"
    assert not errors, errors


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parents[1])
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        browser = pw.chromium.launch(executable_path=which("chromium"))
        exercise(browser.new_page(is_mobile=True, has_touch=True))
        browser.close()
        server.shutdown()
        print("Mobile workout checks passed")
