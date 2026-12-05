# v2.3 desktop (Electron) smoke test, headless on Xvfb: starts the built Linux app (default: the arm64 unpacked build),
# connects over the DevTools protocol, runs the shared UI flow at 1366x768, then checks the files the app wrote
# (Downloads/UpoharKhata: PDF with selectable text, A4; JSON backup; card PNG), viewer page images, network blocking,
# crash-log bridge, single-instance lock. Screenshots -> test/out/v23desk/.
# Run: python3 test/desktop_v23.py [path-to-electron-executable]   (needs Xvfb + GTK libs on LD_LIBRARY_PATH)
import asyncio, os, sys, json, subprocess, time, shutil, glob
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flow_v23 import flow
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'test', 'out', 'v23desk'); os.makedirs(OUT, exist_ok=True)
EXE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ukdesk/dist/linux-arm64-unpacked/upoharkhata'
EXTRA = sys.argv[2:]   # e.g. the app folder when EXE is a plain electron binary
HOME = '/tmp/uk_testhome'
PORT = 9339
for _k in ('NO_PROXY', 'no_proxy'): os.environ[_k] = '127.0.0.1,localhost'
DISPLAY = ':79'

async def main():
    shutil.rmtree(HOME, ignore_errors=True); os.makedirs(HOME)
    xv = subprocess.Popen(['Xvfb', DISPLAY, '-screen', '0', '1920x1080x24'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    env = dict(os.environ, DISPLAY=DISPLAY, HOME=HOME, XDG_CONFIG_HOME=HOME + '/.config')
    log = open(OUT + '/electron.log', 'w')
    el = subprocess.Popen([EXE, *EXTRA, '--no-sandbox', f'--remote-debugging-port={PORT}'], env=env, stdout=log, stderr=log)
    res, errs = [], []
    try:
        for _ in range(60):
            try:
                import urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json/version', timeout=1); break
            except Exception: time.sleep(0.5)
        res.append({'step': 'app starts (Electron window)', 'ok': el.poll() is None, 'detail': EXE})
        # single instance: a second launch must exit and leave the first running
        t0 = time.time(); second = subprocess.run([EXE, *EXTRA, '--no-sandbox'], env=env, capture_output=True, timeout=30)
        res.append({'step': 'single instance (2nd launch exits)', 'ok': el.poll() is None, 'detail': f'2nd exited code {second.returncode} in {time.time()-t0:.1f}s'})
        async with async_playwright() as p:
            b = await p.chromium.connect_over_cdp(f'http://127.0.0.1:{PORT}')
            pg = None
            for _ in range(40):
                for c in b.contexts:
                    for x in c.pages:
                        if x.url.endswith('/web/index.html'): pg = x
                if pg: break
                await asyncio.sleep(0.5)
            pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            info = await pg.evaluate("({ua:navigator.userAgent, node: typeof require, proc: typeof process, d: Object.keys(window.upoharDesktop||{}).length})")
            res.append({'step': 'contextIsolation on, nodeIntegration off (no require/process in page)', 'ok': info['node'] == 'undefined' and info['proc'] == 'undefined' and info['d'] > 5, 'detail': info['ua'][-60:]})
            await flow(pg, res, OUT, 'desk', desktop=True)
            # network is blocked inside the app (the blocked request logs one console error: expected, not counted)
            n_err = len(errs)
            net = await pg.evaluate("fetch('https://example.com/').then(()=> 'reached', e=> 'blocked: '+e.message)")
            res.append({'step': 'network requests blocked (offline-only app)', 'ok': net.startswith('blocked'), 'detail': net})
            await asyncio.sleep(0.3); del errs[n_err:]
            cl = await pg.evaluate("Android.crashLog()")
            res.append({'step': 'crash-log bridge answers', 'ok': json.loads(cl).get('pending') is False, 'detail': cl[:80]})
            await b.close()
    finally:
        el.terminate()
        try: el.wait(10)
        except Exception: el.kill()
        xv.terminate(); log.close()
    # files the app wrote
    dl = os.path.join(HOME, 'Downloads', 'UpoharKhata')
    files = sorted(os.listdir(dl)) if os.path.isdir(dl) else []
    pdfs = [f for f in files if f.endswith('.pdf')]
    detail = ''
    okpdf = False
    if pdfs:
        try:
            import pypdf
            r = pypdf.PdfReader(os.path.join(dl, pdfs[0])); mb = r.pages[0].mediabox
            txt = r.pages[0].extract_text() or ''
            okpdf = len(r.pages) >= 1 and abs(float(mb.width) - 595.3) < 2 and abs(float(mb.height) - 841.9) < 2 and len(txt) > 50
            detail = f'{pdfs[0]} pages={len(r.pages)} size={float(mb.width):.1f}x{float(mb.height):.1f}pt text_chars={len(txt)} bytes={os.path.getsize(os.path.join(dl, pdfs[0]))}'
            shutil.copy(os.path.join(dl, pdfs[0]), OUT + '/desktop_report.pdf')
        except Exception as e: detail = str(e)
    res.append({'step': 'PDF file in Downloads/UpoharKhata: A4, selectable text', 'ok': okpdf, 'detail': detail})
    res.append({'step': 'JSON backup + card PNG files written', 'ok': any(f.endswith('.json') for f in files) and any(f.endswith('.png') for f in files), 'detail': ', '.join(files)})
    pv = glob.glob(os.path.join(HOME, '.config', 'UpoharKhata', 'cache', 'pv_*', '*.jpg'))
    res.append({'step': 'viewer page images rendered (2x page captures)', 'ok': len(pv) >= 1, 'detail': f'{len(pv)} jpg'})
    if pv: shutil.copy(sorted(pv)[0], OUT + '/desktop_viewer_page1.jpg')
    bad = [e for e in errs if 'favicon' not in e]
    res.append({'step': 'no JS errors / console errors', 'ok': not bad, 'detail': '; '.join(bad)[:600]})
    json.dump(res, open(f'{OUT}/results.json', 'w'), ensure_ascii=False, indent=1)
    for r in res: print(('PASS ' if r['ok'] else 'FAIL ') + r['step'] + ('  — ' + r['detail'] if r['detail'] else ''))
    print('passed', sum(r['ok'] for r in res), '/', len(res))

asyncio.run(main())
