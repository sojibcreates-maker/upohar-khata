#!/usr/bin/env python3
"""v2.4 web/PWA test: served under /upohar-khata/ like GitHub Pages.
   - SEO head (title, description bn+en, keywords, canonical, hreflang bn/en/ar, OG/Twitter, JSON-LD), sitemap.xml, robots.txt, og-image
   - manifest start_url/scope resolve inside /upohar-khata/, service worker controls the page (offline cache)
   - a new deploy (changed sw.js + file) → banner "নতুন ভার্শন এসেছে — রিফ্রেশ করুন" → click → reload on the new cache, old cache gone
   - Settings → আপডেট row + sheet (web variant), no JS errors, offline reload works
   Usage: python3 web_update_v24.py"""
import os, sys, json, time, shutil, subprocess, threading, http.server, socketserver, functools, re
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(HERE)
OUTD = os.path.join(HERE, 'out', 'v24web'); os.makedirs(OUTD, exist_ok=True)
ROOT = '/tmp/uk_webtest'; shutil.rmtree(ROOT, ignore_errors=True); os.makedirs(ROOT)
SITE = os.path.join(ROOT, 'upohar-khata')
subprocess.run([sys.executable, os.path.join(APP, 'webapp', 'build_web.py'), '--out', SITE, '--no-zip'], check=True)
CHROME = '/workspace/work/pw/chromium-1148/chrome-linux/chrome'
results = []
def ok(name, cond, info=''):
    results.append((name, bool(cond), str(info)[:300])); print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(info)[:200] if info else ''), flush=True)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'max-age=600')   # like GitHub Pages
        super().end_headers()
class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
srv = TS(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/upohar-khata/' % PORT
errors = []
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE); page.wait_for_timeout(1500)
    h = page.content()
    ok('title has Bangla + English keywords', 'উপহার খাতা' in page.title() and 'Wedding Gift' in page.title(), page.title())
    desc = page.get_attribute('meta[name=description]', 'content') or ''
    ok('meta description bn + en', 'বিয়ে' in desc and 'wedding gift' in desc.lower(), len(desc))
    ok('keywords meta', 'upohar khata' in (page.get_attribute('meta[name=keywords]', 'content') or ''))
    ok('canonical = Pages URL', page.get_attribute('link[rel=canonical]', 'href') == 'https://sojibcreates-maker.github.io/upohar-khata/')
    hl = page.eval_on_selector_all('link[rel=alternate][hreflang]', 'els => els.map(e => e.hreflang)')
    ok('hreflang bn/en/ar/x-default', set(hl) == {'bn', 'en', 'ar', 'x-default'}, hl)
    ok('og:image + twitter card', (page.get_attribute('meta[property="og:image"]', 'content') or '').endswith('/og-image.png') and page.get_attribute('meta[name="twitter:card"]', 'content') == 'summary_large_image')
    ld = json.loads(page.eval_on_selector('script[type="application/ld+json"]', 'e => e.textContent'))
    ok('JSON-LD SoftwareApplication', ld.get('@type') == 'SoftwareApplication' and ld.get('softwareVersion') == '2.4' and ld['offers']['price'] == '0', ld.get('operatingSystem'))
    for f in ('sitemap.xml', 'robots.txt', 'og-image.png', 'manifest.webmanifest', 'version.json'):
        r = page.request.get(BASE + f); ok('%s served (200)' % f, r.status == 200, r.status)
    ok('robots points at sitemap', 'Sitemap: https://sojibcreates-maker.github.io/upohar-khata/sitemap.xml' in page.request.get(BASE + 'robots.txt').text())
    man = page.request.get(BASE + 'manifest.webmanifest').json()
    ok('manifest start_url/scope relative (→ /upohar-khata/)', man['start_url'] == './index.html' and man['scope'] == './')
    page.wait_for_function('navigator.serviceWorker.controller !== null || true')
    page.reload(); page.wait_for_timeout(1500)
    ctrl = page.evaluate('() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL')
    ok('service worker controls page under /upohar-khata/', bool(ctrl) and ctrl.endswith('/upohar-khata/sw.js'), ctrl)
    keys1 = page.evaluate('() => caches.keys()')
    ok('one app cache', len([k for k in keys1 if k.startswith('upohar-khata-2.4-')]) == 1, keys1)
    # ?lang=en picks English before onboarding
    p2 = ctx.new_page(); p2.goto(BASE + '?lang=en'); p2.wait_for_timeout(1200)
    ok('?lang=en → English UI', p2.evaluate("() => window.__upohar.state().settings.lang") == 'en'); p2.close()
    # onboard + Settings → আপডেট
    page.evaluate("() => { const S = window.__upohar.state(); S.settings.onboarded = true; S.settings.lang = 'bn'; localStorage.setItem('upohar_khata_v1', JSON.stringify(S)); }")
    page.reload(); page.wait_for_timeout(1200)
    page.evaluate("() => window.__upohar.tab('settings')"); page.wait_for_timeout(500)
    row = page.evaluate("() => { const b = document.querySelector('[data-act=updates]'); return b ? b.innerText : ''; }")
    ok('Settings has আপডেট row with version', 'আপডেট' in row and 'v২.৪' in row, row.replace('\n', ' | '))
    page.click('[data-act=updates]'); page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(OUTD, 'web_sheet.png'))
    sh = page.evaluate("() => (document.getElementById('updSheetBox') || {}).innerText || ''")
    ok('web sheet: current version + এখনই চেক করুন', 'v২.৪' in sh and 'এখনই চেক করুন' in sh, sh.replace('\n', ' | ')[:160])
    page.click('[data-u=check]'); page.wait_for_timeout(2500)
    ok('check with no new deploy → up to date', 'সর্বশেষ সংস্করণ' in page.evaluate("() => (document.getElementById('updSheetBox') || {}).innerText || ''"))
    page.evaluate("() => window.__upohar.closeSheet()")
    ok('no banner while nothing new', page.evaluate("() => !document.getElementById('updBar')"))
    # ---- new deploy ----
    sw = open(os.path.join(SITE, 'sw.js'), encoding='utf-8').read()
    m = re.search(r"const CACHE = '([^']+)'", sw); old = m.group(1); new = old[:-4] + 'beef'
    open(os.path.join(SITE, 'sw.js'), 'w', encoding='utf-8').write(sw.replace(old, new))
    open(os.path.join(SITE, 'version.json'), 'w').write('{"version": "2.4.1-test"}\n')
    page.evaluate("() => window.UpoharUpdate.check()")
    t0 = time.time(); txt = ''
    while time.time() - t0 < 20:
        txt = page.evaluate("() => { const b = document.getElementById('updBar'); return b ? b.innerText : ''; }")
        if 'নতুন ভার্শন' in txt: break
        time.sleep(0.3)
    ok('banner "নতুন ভার্শন এসেছে — রিফ্রেশ করুন"', 'নতুন ভার্শন এসেছে' in txt and 'রিফ্রেশ' in txt, txt.replace('\n', ' | '))
    page.screenshot(path=os.path.join(OUTD, 'web_banner.png'))
    ok('old worker still in control until refresh', page.evaluate("() => caches.keys()").count(old) == 1)
    with page.expect_navigation(timeout=15000):
        page.click('#updBar .ub-btn')
    page.wait_for_timeout(2000)
    keys2 = page.evaluate('() => caches.keys()')
    ok('after refresh: new cache active, old deleted', new in keys2 and old not in keys2, keys2)
    ok('banner gone after refresh', page.evaluate("() => !document.getElementById('updBar')"))
    # offline reload
    ctx.set_offline(True); page.reload(); page.wait_for_timeout(1500)
    ok('offline reload still renders the app', page.evaluate("() => !!document.querySelector('#app .view')"))
    ctx.set_offline(False)
    # dark + en screenshot of the banner style (desktop-wide)
    w = br.new_page(viewport={'width': 1280, 'height': 800})
    w.goto(BASE); w.wait_for_timeout(1200)
    w.evaluate("() => window.UpoharUpdate._setWaiting({postMessage(){}})"); w.wait_for_timeout(400)
    w.screenshot(path=os.path.join(OUTD, 'web_banner_wide.png'))
    ok('no JS errors', not errors, errors[:3])
    br.close()
srv.shutdown()
json.dump(results, open(os.path.join(OUTD, 'results.json'), 'w'), ensure_ascii=False, indent=1)
f = [r for r in results if not r[1]]
print('\n%d/%d passed' % (len(results) - len(f), len(results)))
sys.exit(1 if f else 0)
