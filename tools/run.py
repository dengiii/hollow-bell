"""Headless playtest runner.
usage: python3 tools/run.py index.html script.py [WxH] [mobile]
The script body runs inside an async function with these helpers in scope:
  page, logs, key(code, hold=0.08), tap(sel), js(expr), snap(name), wait(ms), until(expr, timeout=20),
  G (evaluates `window.hollowBell.game` expressions) e.g. await G('mode')"""
import sys, asyncio, pathlib, json
from playwright.async_api import async_playwright

ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]

async def main():
    page_path = pathlib.Path(sys.argv[1]).resolve()
    code = pathlib.Path(sys.argv[2]).read_text()
    vp = sys.argv[3] if len(sys.argv) > 3 else "1200x900"
    mobile = len(sys.argv) > 4 and sys.argv[4] == "mobile"
    w, h = [int(x) for x in vp.split("x")]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile, device_scale_factor=1)
        page = await ctx.new_page()
        logs = []
        def on_console(m):
            t = m.text
            if "GPU stall" in t or "GL Driver Message" in t: return
            logs.append(f"[{m.type}] {t}")
        page.on("console", on_console)
        page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        await page.goto(page_path.as_uri())
        async def key(code, hold=0.08):
            await page.keyboard.down(code); await asyncio.sleep(hold); await page.keyboard.up(code); await asyncio.sleep(0.06)
        async def js(expr): return await page.evaluate(expr)
        async def G(expr): return await page.evaluate("() => { const g = window.hollowBell.game, ui = window.hollowBell.ui; return (" + expr + "); }")
        async def snap(name): await page.screenshot(path=f"/tmp/shots/{name}.png")
        async def wait(ms): await page.wait_for_timeout(ms)
        async def until(expr, timeout=20):
            for _ in range(int(timeout * 5)):
                if await G(expr): return True
                await asyncio.sleep(0.2)
            return False
        async def tap(sel):
            await page.locator(sel).first.click(timeout=3000)
        env = dict(page=page, logs=logs, key=key, js=js, G=G, snap=snap, wait=wait, until=until, tap=tap, json=json, asyncio=asyncio)
        exec("async def run():\n" + "\n".join("    " + l for l in code.splitlines()), env)
        try:
            await env["run"]()
        except Exception as e:
            import traceback; traceback.print_exc()
        finally:
            for l in logs[:80]: print(l[:700])
            await b.close()

asyncio.run(main())
