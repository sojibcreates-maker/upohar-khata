# v2.3 web app (PWA) test: serves <project>/webapp_build over http://localhost, runs the shared UI flow in headless Chromium
# (1366x768), then checks the service worker + offline reload, the manifest, and a phone-width run. Screenshots -> test/out/v23web/.
# Run: LD_LIBRARY_PATH=/workspace/work/libs/root/usr/lib/aarch64-linux-gnu python3 test/web_v23.py
import asyncio, os, sys, json, subprocess, time
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flow_v23 import flow
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.dirname(ROOT)
SITE = os.path.join(PROJ, 'webapp_build')
OUT = os.path.join(ROOT, 'test', 'out', 'v23web'); os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get('CHROME', '/workspace/work/pw/chromium-1148/chrome-linux/chrome')
PORT = 8791

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', SITE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    res, errs = [], []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME)
            ctx = await b.new_context(viewport={'width': 1366, 'height': 768}, accept_downloads=True, service_workers='allow')
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            await pg.goto(f'http://localhost:{PORT}/index.html')
            await flow(pg, res, OUT, 'web', desktop=False)
            # manifest + SW
            man = await pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())")
            res.append({'step': 'manifest valid (name, icons 192+512, standalone)', 'ok': man.get('display') == 'standalone' and {'192x192', '512x512'} <= {i['sizes'] for i in man['icons']}, 'detail': man.get('short_name')})
            await pg.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=20000)
            cached = await pg.evaluate("caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.keys())))).then(a=>a.flat().map(r=>new URL(r.url).pathname))")
            need = ['/fonts/TiroBangla-Regular.ttf', '/js/app.js', '/js/platform.js', '/css/desktop.css', '/index.html']
            res.append({'step': 'service worker precached all assets incl. fonts', 'ok': all(n in cached for n in need), 'detail': f'{len(cached)} files'})
            # offline reload
            n_before = await pg.evaluate('__upohar.state().entries.length')
            await ctx.set_offline(True)
            srv.kill(); srv = None
            await pg.reload(); await pg.wait_for_function('window.__upohar && document.querySelector("#app").children.length>0', timeout=20000)
            await pg.wait_for_timeout(1200)
            off = await pg.evaluate("({n:__upohar.state().entries.length, font:document.fonts.check('16px \"Tiro Bangla\"'), title:document.title})")
            res.append({'step': 'works offline after first load (server stopped + offline)', 'ok': off['n'] == n_before and off['font'], 'detail': json.dumps(off, ensure_ascii=False)})
            await pg.screenshot(path=f'{OUT}/web_offline_reload.png')
            # PDF again while offline (fonts come from the SW cache)
            await pg.evaluate("(()=>{window.__r2=null; window.onNativePdf=function(r){window.__r2=r}; Android.savePdf(__upohar.reportHTML(__upohar.state().sel,''),'offline.pdf')})()")
            await pg.wait_for_function('window.__r2', timeout=60000)
            r2 = await pg.evaluate('window.__r2')
            res.append({'step': 'PDF works offline', 'ok': r2.get('ok'), 'detail': str(r2.get('pages'))})
            # PDF bytes for inspection
            b64 = await pg.evaluate("""async()=>{const r=UpoharPlatform.registry[window.__r2.id]; const u=new Uint8Array(await r.blob.arrayBuffer()); let s=''; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s)}""")
            import base64; open(f'{OUT}/web_report.pdf', 'wb').write(base64.b64decode(b64))
            await ctx.close()
            # phone width (mobile emulation)
            mctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            mp = await mctx.new_page(); mp.on('pageerror', lambda e: errs.append('pageerror(m): ' + str(e)))
            srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', SITE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
            await mp.goto(f'http://localhost:{PORT}/index.html'); await mp.wait_for_timeout(800)
            await mp.evaluate("__upohar.state().settings.onboarded=true;__upohar.loadDemo();__upohar.tab('home')"); await mp.wait_for_timeout(1200)
            await mp.screenshot(path=f'{OUT}/web_mobile_home.png')
            await mp.evaluate("__upohar.state().settings.lang='ar';__upohar.tab('home')"); await mp.wait_for_timeout(900)
            await mp.screenshot(path=f'{OUT}/web_mobile_home_ar.png')
            ovf = await mp.evaluate('document.documentElement.scrollWidth - innerWidth')
            res.append({'step': 'mobile width (390) Arabic: no overflow', 'ok': ovf <= 1, 'detail': str(ovf)})
            await b.close()
    finally:
        if srv: srv.kill()
    bad = [e for e in errs if 'favicon' not in e]
    res.append({'step': 'no JS errors / console errors', 'ok': not bad, 'detail': '; '.join(bad)[:600]})
    json.dump(res, open(f'{OUT}/results.json', 'w'), ensure_ascii=False, indent=1)
    for r in res: print(('PASS ' if r['ok'] else 'FAIL ') + r['step'] + ('  — ' + r['detail'] if r['detail'] else ''))
    print('passed', sum(r['ok'] for r in res), '/', len(res))

asyncio.run(main())
