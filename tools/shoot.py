"""Run a JS snippet against a built page in headless Chrome and save screenshots.
usage: python3 tools/shoot.py page.html script.py"""
import sys, asyncio, pathlib
from playwright.async_api import async_playwright

ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]

async def launch(p):
    return await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)

async def main():
    page_path = pathlib.Path(sys.argv[1]).resolve()
    code = pathlib.Path(sys.argv[2]).read_text()
    async with async_playwright() as p:
        b = await launch(p)
        page = await b.new_page(viewport={"width": 1200, "height": 900})
        logs = []
        page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
        page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        await page.goto(page_path.as_uri())
        env = {"page": page, "logs": logs}
        exec("async def run(page, logs):\n" + "\n".join("    " + l for l in code.splitlines()), env)
        try:
            await env["run"](page, logs)
        finally:
            for l in logs[:60]:
                print(l[:600])
            await b.close()

asyncio.run(main())
