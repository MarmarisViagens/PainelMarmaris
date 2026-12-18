"""Regression: waiting conversations must not start until Apply is clicked."""
import asyncio
import json
import os
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context(viewport={"width": 1280, "height": 1800})
        page = await context.new_page()
        if os.environ.get("LOVABLE_BROWSER_AUTH_STATUS") == "injected":
            storage_key = os.environ["LOVABLE_BROWSER_SUPABASE_STORAGE_KEY"]
            session_json = os.environ["LOVABLE_BROWSER_SUPABASE_SESSION_JSON"]
            cookies = json.loads(os.environ.get("LOVABLE_BROWSER_SUPABASE_COOKIES_JSON") or "[]")
        else:
            with open(os.path.expanduser("~/.cache/lovable-auth/session.json")) as file:
                minted = json.load(file)
            storage_key = minted["storage_key"]
            session_json = json.dumps(minted["session"])
            cookies = minted.get("cookies") or []
        if cookies:
            await context.add_cookies([{**cookie, "url": "http://localhost:8080"} for cookie in cookies])
        await page.goto("http://localhost:8080")
        await page.evaluate("([k,v]) => localStorage.setItem(k,v)", [storage_key, session_json])
        requests = []
        page.on("request", lambda request: requests.append(request.post_data or ""))
        await page.goto("http://localhost:8080/dashboard")
        await page.get_by_role("button", name="Funil de Vendas", exact=True).click()
        section = page.locator('section[aria-labelledby="waiting-title"]')
        field = section.get_by_label("Conversas iniciadas a partir de")
        await field.wait_for()
        await page.wait_for_timeout(1500)
        assert await field.input_value() == ""
        assert await section.get_by_role("status").count() == 0
        assert not any('since' in body for body in requests), "Query started before choosing date"
        await field.fill("2026-11-03")
        await page.wait_for_timeout(1000)
        assert not any('since' in body for body in requests), "Query started before Apply"
        assert await section.get_by_role("status").count() == 0
        await section.get_by_role("button", name="Aplicar", exact=True).click()
        await section.get_by_role("status").wait_for()
        await page.wait_for_timeout(500)
        assert any('since' in body and '2026-11-03' in body for body in requests), "Apply did not submit selected date"
        print("PASS: no query on opening or editing date; Apply submits 2026-11-03.")
        await browser.close()

asyncio.run(main())
