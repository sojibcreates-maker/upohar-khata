# v2.3 desktop/web: one UI flow shared by web_v23.py (headless Chromium + webapp_build over http) and desktop_v23.py
# (the Electron app over CDP). Each step appends (name, ok, detail) to `res`.
import json

NAME = 'পরীক্ষা অতিথি'

async def wait_ok(pg, expr, ms=60000):
    await pg.wait_for_function(expr, timeout=ms)

async def flow(pg, res, shots, tag, desktop=False, wide=(1366, 768), narrow=(400, 820)):
    def ok(name, cond, detail=''):
        res.append({'step': name, 'ok': bool(cond), 'detail': detail})
    async def shot(name):
        p = f'{shots}/{tag}_{name}.png'; await pg.screenshot(path=p); return p
    await pg.set_viewport_size({'width': wide[0], 'height': wide[1]})
    await pg.wait_for_function('window.__upohar && document.querySelector("#app").children.length > 0', timeout=20000)
    kind = await pg.evaluate('window.UpoharPlatform && UpoharPlatform.kind')
    ok('platform detected', kind == ('desktop' if desktop else 'web'), kind)
    ok('bridge shim installed', await pg.evaluate('!!(window.Android && Android.__shim)'))
    await pg.wait_for_timeout(1200)
    await shot('onboarding_wide')
    await pg.evaluate("__upohar.state().settings.onboarded=true;__upohar.state().settings.lang='bn';__upohar.loadDemo();__upohar.tab('home')")
    await pg.wait_for_timeout(1200)
    fonts = await pg.evaluate("document.fonts.check('16px \"Tiro Bangla\"')")
    ok('Tiro Bangla loaded', fonts)
    await shot('home_bn_wide')
    # --- add an entry through the UI (nav + button, name, keypad, method, save) ---
    n0 = await pg.evaluate('__upohar.state().entries.length')
    await pg.click('.nav .plus'); await pg.wait_for_selector('#nm')
    await pg.fill('#nm', NAME)
    for k in '2500':
        await pg.click(f'.keypad [data-act=key][data-v="{k}"]')
    await pg.click('.mchips [data-act=method][data-v=bkash]')
    await shot('entry_wide')
    await pg.click('[data-act=saveEntry]')
    await pg.wait_for_timeout(900)
    got = await pg.evaluate(f"__upohar.state().entries.filter(e=>e.name==={json.dumps(NAME)}).map(e=>[e.amount,e.method])")
    n1 = await pg.evaluate('__upohar.state().entries.length')
    ok('add entry via UI', n1 == n0 + 1 and got == [[2500, 'bkash']], f'{n0}->{n1} {got}')
    stored = await pg.evaluate(f"(localStorage.getItem('upohar_khata_v1')||'').indexOf({json.dumps(NAME)})>=0")
    ok('entry persisted to localStorage', stored)
    await pg.evaluate("__upohar.tab('home')"); await pg.wait_for_timeout(700)
    # --- PDF ---
    await pg.evaluate("(()=>{const o=window.onNativePdf; window.__pdfRes=null; window.onNativePdf=function(r){window.__pdfRes=r; o(r);};})()")
    await pg.click('.qa [data-act=pdf]')
    await wait_ok(pg, 'window.__pdfRes', 90000)
    r = await pg.evaluate('window.__pdfRes')
    ok('PDF generated', r and r.get('ok') and r.get('pages', 0) >= 1, json.dumps({k: r.get(k) for k in ('ok', 'name', 'path', 'pages', 'size', 'code', 'error')}, ensure_ascii=False))
    await pg.wait_for_timeout(500)
    await shot('pdf_saved_sheet')
    has3 = await pg.evaluate("!!(document.querySelector('#fO')&&document.querySelector('#fPr')&&document.querySelector('#fS'))")
    ok('saved sheet: open / print / share', has3)
    await pg.click('#fO'); await pg.wait_for_timeout(1500)
    vis = await pg.evaluate("(()=>{const v=document.getElementById('pdfViewer'); if(!v) return null; const im=v.querySelector('.pv-img'); return {imgs:v.querySelectorAll('.pv-img').length, w: im&&im.naturalWidth, h: im&&im.naturalHeight};})()")
    ok('in-app PDF viewer shows pages', vis and vis['imgs'] >= 1 and (vis['w'] or 0) > 1000, json.dumps(vis))
    await shot('pdf_viewer')
    await pg.evaluate('window.__closePdfViewer && __closePdfViewer()'); await pg.wait_for_timeout(400)
    # --- backup JSON + card PNG through the save path ---
    await pg.evaluate("(()=>{const o=window.onNativeSaved; window.__saved=[]; window.onNativeSaved=function(r){window.__saved.push(r); o(r);};})()")
    await pg.evaluate("__upohar.act.exportJson()"); await wait_ok(pg, 'window.__saved.length>=1', 15000)
    await pg.evaluate("document.querySelectorAll('.scrim').forEach(s=>s.remove())")
    eid = await pg.evaluate(f"__upohar.state().entries.find(e=>e.name==={json.dumps(NAME)}).id")
    await pg.evaluate(f"__upohar.go('card',{{id:{json.dumps(eid)}}})"); await pg.wait_for_timeout(900)
    await shot('card_wide')
    await pg.evaluate("__upohar.act.saveCard()"); await wait_ok(pg, 'window.__saved.length>=2', 15000)
    sv = await pg.evaluate('window.__saved')
    ok('JSON backup saved', sv[0].get('ok') and sv[0].get('saved'), json.dumps(sv[0], ensure_ascii=False))
    ok('card PNG saved', sv[1].get('ok') and sv[1].get('kind') == 'image', json.dumps(sv[1], ensure_ascii=False))
    await pg.evaluate("document.querySelectorAll('.scrim').forEach(s=>s.remove())")
    # --- print path: report HTML paginates in the print host ---
    if not desktop:
        await pg.evaluate("window.print=function(){}; Android.printPdf()")
        await pg.wait_for_timeout(2500)
        pp = await pg.evaluate("(()=>{const f=[...document.querySelectorAll('iframe')].pop(); return f&&f.contentWindow? f.contentWindow.__pages||0 : 0})()")
        ok('print path: paginated report ready in print frame', pp >= 1, str(pp))
    # --- other screens ---
    for v, name in [("__upohar.go('stats',{id:__upohar.state().sel})", 'stats'), ("__upohar.go('ai')", 'ai'), ("__upohar.go('dev')", 'dev'), ("__upohar.tab('settings')", 'settings')]:
        await pg.evaluate(v); await pg.wait_for_timeout(1000); await shot(name + '_wide')
    devtxt = await pg.evaluate("(()=>{__upohar.go('dev'); return document.body.innerText})()")
    ok('developer page: no phone / workplace', '+974' not in devtxt and 'Diplomatic' not in devtxt and '7141' not in devtxt)
    # --- voice / contacts handling ---
    await pg.evaluate("__upohar.tab('home')"); await pg.wait_for_timeout(300)
    await pg.click('.nav .plus'); await pg.wait_for_selector('#nm')
    vc = await pg.evaluate("({novoice:document.documentElement.classList.contains('pf-novoice'), nocontacts:document.documentElement.classList.contains('pf-nocontacts'), contactBtnVisible: !!(document.querySelector('[data-act=pickContact]')||{}).offsetParent})")
    await pg.click('[data-act=voice]'); await pg.wait_for_timeout(700)
    vtxt = await pg.evaluate("(document.getElementById('vStatus')||{}).textContent||''")
    await shot('voice_sheet')
    ok('voice/contacts: hidden with a note where unsupported', (not vc['nocontacts'] or not vc['contactBtnVisible']) and (not vc['novoice'] or 'লিখে' in vtxt), json.dumps(vc) + ' ' + vtxt[:80])
    await pg.evaluate("document.querySelectorAll('.scrim').forEach(s=>s.remove()); __upohar.tab('home')")
    # --- Arabic RTL + dark ---
    await pg.evaluate("__upohar.state().settings.lang='ar';__upohar.tab('home')"); await pg.wait_for_timeout(1000)
    rtl = await pg.evaluate("document.documentElement.dir")
    ovf = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
    ok('Arabic RTL', rtl == 'rtl' and ovf <= 1, f'dir={rtl} overflow={ovf}')
    await shot('home_ar_wide')
    await pg.evaluate("__upohar.state().settings.theme='dark';__upohar.applyTheme();__upohar.state().settings.lang='bn';__upohar.tab('home')"); await pg.wait_for_timeout(900)
    await shot('home_dark_wide')
    await pg.evaluate("__upohar.state().settings.theme='light';__upohar.applyTheme();__upohar.tab('home')")
    # --- narrow (phone-width) ---
    await pg.set_viewport_size({'width': narrow[0], 'height': narrow[1]}); await pg.wait_for_timeout(700)
    ovf2 = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
    ok('narrow width: no horizontal overflow', ovf2 <= 1, str(ovf2))
    await shot('home_narrow')
    await pg.set_viewport_size({'width': 1000, 'height': 720}); await pg.wait_for_timeout(600)
    await shot('home_1000')
    await pg.set_viewport_size({'width': wide[0], 'height': wide[1]})
    return r
