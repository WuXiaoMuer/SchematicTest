"""Optional offline UI smoke test. Requires Playwright and Edge or Chromium."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


root = Path(__file__).resolve().parents[1]


def generate(path, *args):
    with path.open("wb") as output:
        subprocess.run(["node", "st.js", *args], cwd=root, stdout=output, check=True)
    return path


with TemporaryDirectory() as directory, sync_playwright() as pw:
    work = Path(directory)
    rules = generate(work / "rules.json", "init")
    base = generate(work / "base.json", "snapshot", "examples/board.net", rules)
    missing = generate(work / "missing.json", "demo", "missing")
    report = generate(work / "review.html", "report", missing, rules, base)
    channel = os.environ.get("ST_BROWSER", "msedge" if os.name == "nt" else None)
    browser = pw.chromium.launch(channel=channel)
    page = browser.new_page(offline=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(report.as_uri())
    search = page.locator("#search")
    results = page.locator("#list summary b")
    for width in (1440, 390):
        page.set_viewport_size({"width": width, "height": 900})
        for ref, count in (("c2", 6), ("C1", 1)):
            search.fill(ref)
            ids = results.all_text_contents()
            assert len(ids) == count and ids[0] == "VBUS.BYPASS", ids
            page.locator(f'#list details[open] button[data-ref="{ref.upper()}"]').click()
            assert page.locator("#refs").input_value() == ref.upper()
            assert ("已删除" in page.locator("#inspect").inner_text()) == (ref == "c2")
        search.fill("unknown-ref")
        assert results.count() == 0
        search.fill("")
        assert results.count() == 6
    assert not errors, errors
    page.goto((root / "watch.html").as_uri())
    page.wait_for_function("document.querySelector('video').readyState >= 1", timeout=5000)
    video = page.locator("video")
    assert abs(video.evaluate("v=>v.duration") - 87) < .2
    chapters = page.locator("#chapters button")
    starts = [0, 6, 13, 19, 26, 32, 39, 45, 51, 57, 64, 71, 79]
    assert chapters.count() == len(starts)
    for width in (1440, 960, 390, 320):
        page.set_viewport_size({"width": width, "height": 920})
        assert page.evaluate("document.documentElement.scrollWidth") <= width
        for i in range(len(starts)) if width == 1440 else (0, 10, 12):
            chapters.nth(i).click()
            page.wait_for_function("""start => {
              const v=document.querySelector('video');
              return !v.paused && !v.seeking && v.currentTime>=start && v.currentTime<start+3
            }""", arg=starts[i], timeout=4000)
            video.evaluate("v=>v.pause()")
            assert chapters.nth(i).get_attribute("aria-current") == "step"
            assert not page.locator("#status").inner_text()
    assert not errors, errors
    print("Verified 13 MP4 chapters, playback past the first minute and responsive layout.")
    browser.close()
print("Desktop and mobile searches locate both baseline C2 and current C1.")
