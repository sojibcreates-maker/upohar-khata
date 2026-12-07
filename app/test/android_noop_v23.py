# v2.3: platform.js must be a no-op inside the Android WebView (window.Android present before scripts run).
import asyncio, os
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/workspace/work/pw/chromium-1148/chrome-linux/chrome'))
        pg = await b.new_page(viewport={'width': 1000, 'height': 700}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("window.Android={savePdf:function(){window.__called='savePdf'},isSystemDark:function(){return false},shareMessage:function(){}}")
        await pg.goto('file://' + ROOT + '/web/index.html'); await pg.wait_for_timeout(800)
        await pg.evaluate("__upohar.state().settings.onboarded=true;__upohar.loadDemo();__upohar.tab('home')"); await pg.wait_for_timeout(800)
        r = await pg.evaluate("({cls:document.documentElement.className, shim:!!Android.__shim, nav:getComputedStyle(document.querySelector('.nav')).flexDirection, bottom:getComputedStyle(document.querySelector('.nav')).bottom})")
        await pg.click('.qa [data-act=pdf]'); await pg.wait_for_timeout(300)
        r['native_pdf_called'] = await pg.evaluate('window.__called||null')
        print(r, 'errors:', errs)
        ok = 'pf-android' in r['cls'] and 'pf-web' not in r['cls'] and not r['shim'] and r['nav'] == 'row' and r['native_pdf_called'] == 'savePdf' and not errs
        print('PASS' if ok else 'FAIL', 'platform.js is a no-op on Android')
        await b.close()
asyncio.run(main())
