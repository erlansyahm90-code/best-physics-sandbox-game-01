"""CRASHWORKS headless harness: smoke test, screenshots, play-test.
Usage: python3 harness.py [smoke|shots|play|all]
Runs against http://localhost:8080 served by `node serve.ts` in entry-physics/.

NOTE: patchright's page.evaluate runs in an isolated JS world, so it cannot
see the page's own globals (window.__game). All JS evaluation goes through a
CDP session (Runtime.evaluate), which runs in the page's main world.
"""
import json
import sys
import time
from pathlib import Path

from patchright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8090"
ENTRY = Path("/home/hatch/workspace/makefun/entry-physics-v2")
SHOTS = [
    ("1-cover.jpg", "?shot=cover"),
    ("2-bridge.jpg", "?shot=bridge"),
    ("3-build.jpg", "?shot=build"),
    ("4-cargo.jpg", "?shot=cargo"),
]


class MainWorld:
    """Evaluate JS in the page's main world via CDP."""

    def __init__(self, page):
        self.cdp = page.context.new_cdp_session(page)

    def ev(self, expr):
        r = self.cdp.send("Runtime.evaluate", {
            "expression": expr, "returnByValue": True, "awaitPromise": True,
        })
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"].get("text", "") + " " +
                               str(r["exceptionDetails"].get("exception", {}).get("description", ""))[:400])
        return r.get("result", {}).get("value")

    def wait_true(self, expr, timeout=30):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if self.ev(expr) is True:
                return True
            time.sleep(0.25)
        raise TimeoutError(f"timed out waiting for {expr}")


def new_browser(pw):
    browser = pw.chromium.launch(
        executable_path="/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
        args=[
            "--no-sandbox",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    return browser, page, errors


def do_smoke():
    with sync_playwright() as pw:
        browser, page, errors = new_browser(pw)
        mw = MainWorld(page)
        page.goto(BASE + "/", wait_until="load")
        page.wait_for_timeout(4000)
        state = mw.ev("window.__game ? window.__game.state() : null")
        print("STATE:", json.dumps(state, indent=1) if state else "NO __game")
        webgl = mw.ev("(() => { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); })()")
        print("WEBGL2:", webgl)
        page.screenshot(path="/tmp/smoke-title.png")
        real = [e for e in errors if "favicon" not in e and "AudioContext" not in e]
        print("ERRORS:", real if real else "none")
        browser.close()
        return state is not None and not [e for e in real if e.startswith("pageerror")]


def do_shots():
    ok = True
    with sync_playwright() as pw:
        browser, page, errors = new_browser(pw)
        mw = MainWorld(page)
        for name, query in SHOTS:
            page.goto(BASE + "/" + query, wait_until="load")
            try:
                mw.wait_true("window.__shotReady === true", timeout=30)
            except Exception as e:
                print(f"SHOT {name}: __shotReady TIMEOUT: {e}")
                ok = False
                continue
            page.wait_for_timeout(400)
            out = ENTRY / "screenshots" / name
            page.screenshot(path=str(out), type="jpeg", quality=82)
            size = out.stat().st_size
            dims = mw.ev("(() => { const c = document.getElementById('game'); return [c.width, c.height]; })()")
            print(f"SHOT {name}: {size} bytes (<=262144: {size <= 262144}), canvas {dims}")
            if size > 262144:
                ok = False
        real = [e for e in errors if "favicon" not in e and "AudioContext" not in e]
        print("ERRORS:", real if real else "none")
        browser.close()
    return ok


def click_canvas(page, x, y):
    page.mouse.click(x, y)
    page.wait_for_timeout(150)


def do_play():
    """Real-input play-test: place, weld, play, each challenge win+lose, reset."""
    results = {}

    def run(fn):
        try:
            return fn()
        except Exception as e:
            return f"EXCEPTION: {e}"

    with sync_playwright() as pw:
        browser, page, errors = new_browser(pw)
        mw = MainWorld(page)

        def state():
            return mw.ev("window.__game.state()")

        def goto(url):
            page.goto(BASE + url, wait_until="load")
            page.wait_for_timeout(2500)
            mw.ev("window.__game.hud.hideTitle()")

        def wait_result(ff_seconds=6, tries=4):
            # Advance the simulation clock instead of wall-clock waiting: the
            # headless renderer runs ~3 FPS, so real-time waits would take 6x.
            for _ in range(tries):
                mw.ev(f"window.__game.ff({ff_seconds})")
                st = state()
                if st["result"]:
                    return st
                time.sleep(0.2)
            return state()

        # ---- 1. free build: place via real mouse clicks, weld, play, reset ----
        def t_free():
            goto("/?challenge=free")
            page.click(".part-btn[data-type='plank']")
            page.wait_for_timeout(200)
            sp = mw.ev("window.__game.screenPos(-3, 0.5, 0)")
            click_canvas(page, sp["x"], sp["y"])
            sp2 = mw.ev("window.__game.screenPos(-3, 0.5, 1.2)")
            click_canvas(page, sp2["x"], sp2["y"])
            st = state()
            placed = len(st["parts"])
            page.click("#tool-weld")
            sp = mw.ev("window.__game.screenPos(-3, 0.5, 0)")
            click_canvas(page, sp["x"], sp["y"])
            sp = mw.ev("window.__game.screenPos(-3, 0.5, 1.2)")
            click_canvas(page, sp["x"], sp["y"])
            st2 = state()
            mw.ev("window.__game.placeAt('crate', 4, 4, 0) ? 'placed' : 'failed'")
            placed_before_play = [(p["type"], p["x"], p["y"], p["z"]) for p in state()["parts"]]
            page.click("#btn-play")
            mw.ev("window.__game.ff(2.5)")
            st3 = state()
            crates = [p for p in st3["parts"] if p["type"] == "crate"]
            fell = bool(crates) and crates[0]["y"] < 3.5
            # reset restores the build (placed transforms), not post-play ones
            page.click("#btn-reset")
            page.wait_for_timeout(500)
            st4 = state()
            after = [(p["type"], p["x"], p["y"], p["z"]) for p in st4["parts"]]
            restored = placed_before_play == after and st4["mode"] == "build"
            return {
                "placed_via_clicks": placed, "welds": st2["welds"], "crate_fell": fell,
                "reset_restored": restored, "mode_after_reset": st4["mode"],
            }

        results["free"] = run(t_free)

        # ---- 2. crown WIN: ball into tower ----
        def t_crown_win():
            goto("/?challenge=crown")
            page.click("#btn-play")
            page.wait_for_timeout(300)
            page.click("#btn-ball")
            sp = mw.ev("window.__game.screenPos(0, 2, 0)")
            click_canvas(page, sp["x"], sp["y"])
            st = wait_result(ff_seconds=4, tries=3)
            return {"won": bool(st["result"] and st["result"]["outcome"] == "win"),
                    "result": st["result"], "crown_y": st["crown"], "used": st["usedParts"]}

        results["crown_win"] = run(t_crown_win)

        # ---- 3. crown LOSE: 3 balls far from tower ----
        def t_crown_lose():
            goto("/?challenge=crown")
            page.click("#btn-play")
            page.wait_for_timeout(300)
            for _ in range(3):
                page.click("#btn-ball")
                sp = mw.ev("window.__game.screenPos(-8, 0, -5)")
                click_canvas(page, sp["x"], sp["y"])
                mw.ev("window.__game.ff(2)")
            st = wait_result(ff_seconds=14, tries=2)
            return {"lost": bool(st["result"] and st["result"]["outcome"] == "lose"),
                    "result": st["result"]}

        results["crown_lose"] = run(t_crown_lose)

        # ---- 4. bridge WIN: build deck, roll ----
        def t_bridge_win():
            goto("/?challenge=bridge")
            mw.ev("""(() => {
              const g = window.__game;
              const rows = [-0.4, 0, 0.4], centres = [-2.6, -0.1, 2.4];
              const deck = [];
              for (const z of rows) for (const x of centres) deck.push(g.placeAt('plank', x, 0.06, z));
              for (let r = 0; r < 3; r++) { g.weldParts(deck[r*3], deck[r*3+1]); g.weldParts(deck[r*3+1], deck[r*3+2]); }
              g.weldParts(deck[0], deck[3]); g.weldParts(deck[1], deck[4]); g.weldParts(deck[2], deck[5]);
              g.weldParts(deck[3], deck[6]); g.weldParts(deck[4], deck[7]); g.weldParts(deck[5], deck[8]);
            })()""")
            page.click("#btn-play")
            page.wait_for_timeout(300)
            page.click("#btn-roll")
            st = wait_result(ff_seconds=6, tries=3)
            return {"won": bool(st["result"] and st["result"]["outcome"] == "win"),
                    "result": st["result"], "cart": st["cart"]}

        results["bridge_win"] = run(t_bridge_win)

        # ---- 5. bridge LOSE: roll with no bridge ----
        def t_bridge_lose():
            goto("/?challenge=bridge")
            page.click("#btn-play")
            page.wait_for_timeout(300)
            page.click("#btn-roll")
            st = wait_result(ff_seconds=6, tries=2)
            return {"lost": bool(st["result"] and st["result"]["outcome"] == "lose"),
                    "result": st["result"], "cart": st["cart"]}

        results["bridge_lose"] = run(t_bridge_lose)

        # ---- 6. cargo WIN: cage + swing ----
        def t_cargo_win():
            goto("/?challenge=cargo")
            mw.ev("""(() => {
              const g = window.__game;
              const w1 = g.placeAt('crate', 1.35, 0.35, 0), w2 = g.placeAt('crate', 1.35, 1.05, 0);
              const w3 = g.placeAt('crate', -1.35, 0.35, 0), w4 = g.placeAt('crate', -1.35, 1.05, 0);
              const s1 = g.placeAt('crate', 0, 0.35, 0.95), s2 = g.placeAt('crate', 0, 0.35, -0.95);
              const roof = g.placeAt('plank', 0, 1.85, 0);
              g.weldParts(w1, w2); g.weldParts(w3, w4);
              g.weldParts(w1, s1); g.weldParts(w2, roof); g.weldParts(w4, roof);
            })()""")
            page.click("#btn-play")
            page.wait_for_timeout(300)
            page.click("#btn-swing")
            st = wait_result(ff_seconds=6, tries=2)
            return {"won": bool(st["result"] and st["result"]["outcome"] == "win"),
                    "result": st["result"], "egg": st["egg"]}

        results["cargo_win"] = run(t_cargo_win)

        # ---- 7. cargo LOSE: swing with no cage ----
        def t_cargo_lose():
            goto("/?challenge=cargo")
            page.click("#btn-play")
            page.wait_for_timeout(300)
            page.click("#btn-swing")
            st = wait_result(ff_seconds=6, tries=2)
            return {"lost": bool(st["result"] and st["result"]["outcome"] == "lose"),
                    "result": st["result"], "egg": st["egg"]}

        results["cargo_lose"] = run(t_cargo_lose)

        real = [e for e in errors if "favicon" not in e and "AudioContext" not in e]
        print("ERRORS:", real if real else "none")
        browser.close()

    print(json.dumps(results, indent=1))
    return results


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode == "smoke":
        print("SMOKE:", "PASS" if do_smoke() else "FAIL")
    elif mode == "shots":
        print("SHOTS:", "PASS" if do_shots() else "CHECK")
    elif mode == "play":
        do_play()
    else:
        print("SMOKE:", "PASS" if do_smoke() else "FAIL")
        print("SHOTS:", "PASS" if do_shots() else "CHECK")
        do_play()
