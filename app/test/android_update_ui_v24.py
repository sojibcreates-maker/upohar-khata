#!/usr/bin/env python3
"""v2.4 Android update UI with a mock window.Android bridge (the Java side is covered by test/jvm/UpdateCheckerTest.java).
   Checks: banner "নতুন আপডেট এসেছে — v২.৫" + "আপডেট ডাউনলোড" → updOpen(); Settings → আপডেট sheet with changelog, auto switch →
   updSetAuto(false/true) + requestNotifPermission(); "এখনই চেক করুন" → updCheck() → onNativeUpdate(state) refreshes; up-to-date state
   shows no banner; dismiss hides the banner for that version; Arabic RTL rendering. Screens → test/out/v24android/."""
import os, sys, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(os.path.dirname(HERE), 'web')
OUTD = os.path.join(HERE, 'out', 'v24android'); os.makedirs(OUTD, exist_ok=True)
CHROME = '/workspace/work/pw/chromium-1148/chrome-linux/chrome'
res = []
def ok(n, c, i=''): res.append((n, bool(c), str(i)[:200])); print(('PASS ' if c else 'FAIL ') + n + (' — ' + str(i)[:160] if i else ''), flush=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
srv = TS(('127.0.0.1', 0), functools.partial(Q, directory=WEB)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
MOCK = r"""
window.__calls = [];
window.__updState = {current:'2.4', auto:true, lastCheck: Date.now()-3600e3, phase:'available', kind:'android', error:'',
  latest:{version:'2.5', tag:'v2.5', page:'https://github.com/sojibcreates-maker/upohar-khata/releases/tag/v2.5', apk:'https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5.apk',
  notes:'## নতুন\n- রিমাইন্ডারে পুনরাবৃত্তি\n- PDF আরও দ্রুত\n- ছোটখাটো সমস্যার সমাধান'}};
window.Android = {
  isAndroid(){return true}, toast(m){__calls.push(['toast',m])}, isSystemDark(){return false}, setBars(){}, syncReminders(){}, crashLog(){return '{}'},
  requestNotifPermission(){__calls.push(['notifPerm'])}, openUrl(u){__calls.push(['openUrl',u])},
  updState(){ return JSON.stringify(__updState) }, updOpen(){ __calls.push(['updOpen']) },
  updSetAuto(b){ __calls.push(['updSetAuto', b]); __updState.auto = b },
  updCheck(){ __calls.push(['updCheck']); setTimeout(() => window.onNativeUpdate(Object.assign({}, __updState, {phase:'available', lastCheck: Date.now()})), 300) }
};
localStorage.setItem('upohar_khata_v1', JSON.stringify({v:1, schema:2, settings:{lang:'%LANG%', currency:'BDT', arDigits:true, onboarded:true, theme:'light', recentRels:[], pdfStyle:'print'}, events:[], entries:[], given:[], groups:[], reminders:[], expenses:[], sel:null}));
"""
errors = []
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for lang in ('bn', 'ar'):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        ctx.add_init_script(MOCK.replace('%LANG%', lang))
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('http://127.0.0.1:%d/index.html' % PORT); pg.wait_for_timeout(1500)
        ok('[%s] platform = android, update kind android' % lang, pg.evaluate("() => document.documentElement.classList.contains('pf-android') && window.UpoharUpdate.kind === 'android'"))
        bar = pg.evaluate("() => (document.getElementById('updBar') || {}).innerText || ''")
        if lang == 'bn':
            ok('[bn] banner text + button', 'নতুন আপডেট এসেছে — v২.৫' in bar and 'আপডেট ডাউনলোড' in bar, bar.replace('\n', ' | '))
        else:
            ok('[ar] banner text', 'تحديث جديد متاح' in bar and 'تنزيل التحديث' in bar, bar.replace('\n', ' | '))
        pg.screenshot(path=os.path.join(OUTD, 'banner_%s.png' % lang))
        pg.click('#updBar .ub-btn'); pg.wait_for_timeout(200)
        ok('[%s] download button → updOpen()' % lang, ['updOpen'] in pg.evaluate('() => __calls'))
        pg.evaluate("() => window.__upohar.tab('settings')"); pg.wait_for_timeout(400)
        pg.click('[data-act=updates]'); pg.wait_for_timeout(400)
        sh = pg.evaluate("() => document.getElementById('updSheetBox').innerText")
        ok('[%s] sheet has changelog lines' % lang, 'PDF আরও দ্রুত' in sh and 'রিমাইন্ডারে পুনরাবৃত্তি' in sh)
        pg.screenshot(path=os.path.join(OUTD, 'sheet_%s.png' % lang))
        pg.click('[data-u=auto]'); pg.wait_for_timeout(200)
        pg.click('[data-u=auto]'); pg.wait_for_timeout(200)
        calls = pg.evaluate('() => __calls')
        ok('[%s] auto switch → updSetAuto(false) then (true) + notif permission' % lang, ['updSetAuto', False] in calls and ['updSetAuto', True] in calls and ['notifPerm'] in calls, calls)
        pg.click('[data-u=check]'); pg.wait_for_timeout(700)
        ok('[%s] check now → updCheck() → onNativeUpdate refresh' % lang, ['updCheck'] in pg.evaluate('() => __calls') and pg.evaluate("() => window.UpoharUpdate.state().phase") == 'available')
        pg.evaluate("() => window.__upohar.closeSheet()")
        # dismiss
        pg.click('#updBar .ub-x'); pg.wait_for_timeout(200)
        pg.reload(); pg.wait_for_timeout(1200)
        ok('[%s] dismissed banner stays hidden for v2.5' % lang, pg.evaluate("() => !document.getElementById('updBar')"))
        # up to date
        pg.evaluate("() => window.onNativeUpdate({current:'2.4', auto:true, lastCheck: Date.now(), phase:'uptodate', latest:{version:'2.4', notes:'', page:''}})")
        pg.wait_for_timeout(200)
        ok('[%s] up to date → no banner, row says latest' % lang, pg.evaluate("() => !document.getElementById('updBar')") and ('সর্বশেষ' in pg.evaluate("() => window.UpoharUpdate.rowText()") or 'أحدث' in pg.evaluate("() => window.UpoharUpdate.rowText()")))
        ctx.close()
    ok('no JS errors', not errors, errors[:3])
    br.close()
srv.shutdown()
json.dump(res, open(os.path.join(OUTD, 'results.json'), 'w'), ensure_ascii=False, indent=1)
f = [r for r in res if not r[1]]; print('\n%d/%d passed' % (len(res) - len(f), len(res))); sys.exit(1 if f else 0)
