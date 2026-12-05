#!/usr/bin/env python3
"""v2.4 desktop updater smoke test (Linux arm64 AppImage, mocked GitHub Releases on 127.0.0.1).
   1. copies the built 2.4 AppImage to a temp dir (this is $APPIMAGE for the run)
   2. a local server plays api.github.com: /api/latest → release v2.5 whose AppImage asset is the 2.4 image + a marker
      (so the replaced file is provably the downloaded one), plus SHA256SUMS.txt; also a tampered-checksum mode
   3. starts the AppImage (Xvfb, APPIMAGE_EXTRACT_AND_RUN=1, isolated HOME) with UPOHAR_UPDATE_API pointing at the mock
   4. via DevTools: banner shows download progress → "আপডেট রেডি — রিস্টার্ট করুন"; renderer still cannot reach the network
   5. clicks "রিস্টার্ট": file at $APPIMAGE must now hash to the v2.5 asset, and a new process runs from it with --updated=2.5
   6. checksum-mismatch run: nothing replaced, banner never says ready, diag log records the mismatch
   Usage: python3 desktop_update_v24.py <UpoharKhata-2.4-Linux-arm64.AppImage>"""
import os, sys, json, time, shutil, hashlib, threading, subprocess, signal, http.server, socketserver, urllib.request
from playwright.sync_api import sync_playwright
os.environ['NO_PROXY'] = os.environ['no_proxy'] = '127.0.0.1,localhost'
for _k in ('http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'all_proxy'): os.environ.pop(_k, None)

SRC = os.path.abspath(sys.argv[1])
OUTD = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'v24desk'); os.makedirs(OUTD, exist_ok=True)
W = '/tmp/uk_uptest'; shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
LD = '/tmp/gtkroot/usr/lib/aarch64-linux-gnu:/workspace/work/libs/root/usr/lib/aarch64-linux-gnu'
results = []
def ok(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(info) if info else ''), flush=True)
def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()

# --- assets ---
NAME = 'UpoharKhata-2.5-Linux-arm64.AppImage'
asset = os.path.join(W, 'srv', NAME); os.makedirs(os.path.dirname(asset))
shutil.copy(SRC, asset)
with open(asset, 'ab') as f: f.write(b'\n#UPOHAR-TEST-RELEASE-2.5\n')
ASSET_SHA = sha(asset)
STATE = {'api': 0, 'dl': 0, 'bad': False, 'log': []}

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        STATE['log'].append(self.path)
        port = self.server.server_address[1]
        if self.path.startswith('/api/latest'):
            STATE['api'] += 1
            body = json.dumps({'tag_name': 'v2.5', 'name': 'v2.5', 'draft': False, 'prerelease': False,
                               'html_url': 'https://github.com/sojibcreates-maker/upohar-khata/releases/tag/v2.5',
                               'body': '## নতুন\n- টেস্ট আপডেট\n- স্বয়ংক্রিয় ডাউনলোড', 'published_at': '2026-12-05T00:00:00Z',
                               'assets': [{'name': n, 'size': os.path.getsize(os.path.join(W, 'srv', n)) if os.path.exists(os.path.join(W, 'srv', n)) else 0,
                                           'browser_download_url': 'http://127.0.0.1:%d/dl/%s' % (port, n)} for n in (NAME, 'SHA256SUMS.txt')]}).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
        if self.path.startswith('/dl/SHA256SUMS.txt'):
            h = ('0' * 64) if STATE['bad'] else ASSET_SHA
            body = ('%s  %s\n%s  UpoharKhata-2.5.apk\n' % (h, NAME, 'a' * 64)).encode()
            self.send_response(200); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
        if self.path.startswith('/dl/' + NAME):
            STATE['dl'] += 1
            size = os.path.getsize(asset)
            self.send_response(200); self.send_header('Content-Type', 'application/octet-stream'); self.send_header('Content-Length', str(size)); self.end_headers()
            with open(asset, 'rb') as f:
                while True:
                    b = f.read(1 << 20)
                    if not b: break
                    try: self.wfile.write(b)
                    except BrokenPipeError: return
                    time.sleep(0.01)          # ~100 MB/s cap so the progress banner is visible
            return
        self.send_response(404); self.end_headers()

class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
srv = TS(('127.0.0.1', 0), H); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

xvfb = subprocess.Popen(['Xvfb', ':79', '-screen', '0', '1280x860x24', '-nolisten', 'tcp'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)

def launch(img, home, dbg):
    env = dict(os.environ, DISPLAY=':79', HOME=home, XDG_CONFIG_HOME=os.path.join(home, '.config'), LD_LIBRARY_PATH=LD,
               APPIMAGE_EXTRACT_AND_RUN='1', TMPDIR=os.path.join(home, 'tmp'), NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost',
               UPOHAR_UPDATE_API='http://127.0.0.1:%d/api/latest' % PORT, UPOHAR_UPDATE_WEB='http://127.0.0.1:%d/web/latest' % PORT,
               UPOHAR_UPDATE_DELAY_MS='1500', ELECTRON_DISABLE_GPU='1')
    for k in ('http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'all_proxy'): env.pop(k, None)
    os.makedirs(env['TMPDIR'], exist_ok=True)
    return subprocess.Popen([img, '--remote-debugging-port=%d' % dbg, '--disable-gpu'], env=env, stdout=open(os.path.join(home, 'out.log'), 'ab'), stderr=subprocess.STDOUT, start_new_session=True)

def wait_cdp(port, t=60):
    t0 = time.time()
    while time.time() - t0 < t:
        try:
            j = json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:%d/json/version' % port, timeout=2)); return j
        except Exception: time.sleep(0.5)
    return None

def page_of(pw, port):
    b = pw.chromium.connect_over_cdp('http://127.0.0.1:%d' % port)
    for _ in range(40):
        for c in b.contexts:
            for p in c.pages:
                if p.url.startswith('file:') and 'index.html' in p.url: return b, p
        time.sleep(0.5)
    raise RuntimeError('no app page')

def kill_matching(sub):
    me = os.getpid()
    for line in subprocess.run(['ps', '-eo', 'pid=,args='], capture_output=True, text=True).stdout.splitlines():
        pid, _, args = line.strip().partition(' ')
        if sub in args and int(pid) != me:
            try: os.kill(int(pid), signal.SIGKILL)
            except Exception: pass

def kill_tree(p):
    try: os.killpg(p.pid, signal.SIGKILL)
    except Exception: pass

procs = []
try:
    with sync_playwright() as pw:
        # ---------------- run 1: good checksum ----------------
        home = os.path.join(W, 'home1'); os.makedirs(home)
        appdir = os.path.join(W, 'apps'); os.makedirs(appdir)
        img = os.path.join(appdir, 'UpoharKhata-2.4-Linux-arm64.AppImage'); shutil.copy(SRC, img); os.chmod(img, 0o755)
        before = sha(img)
        p1 = launch(img, home, 9341); procs.append(p1)
        ok('app started (DevTools up)', wait_cdp(9341, 90) is not None)
        b, page = page_of(pw, 9341)
        page.evaluate("() => { const S = window.__upohar.state(); S.settings.onboarded = true; localStorage.setItem('upohar_khata_v1', JSON.stringify(S)); }")
        page.reload(); page.wait_for_timeout(1500)
        saw_progress, ready, t0 = False, False, time.time()
        while time.time() - t0 < 180:
            txt = page.evaluate("() => { const b = document.getElementById('updBar'); return b ? b.innerText : ''; }")
            if 'ডাউনলোড হচ্ছে' in txt and not saw_progress:
                saw_progress = True; page.screenshot(path=os.path.join(OUTD, 'banner_downloading.png'))
            if 'রেডি' in txt: ready = True; break
            time.sleep(0.3)
        ok('banner showed download progress', saw_progress)
        ok('banner says "আপডেট রেডি — রিস্টার্ট করুন"', ready, txt.replace('\n', ' | '))
        page.screenshot(path=os.path.join(OUTD, 'banner_ready.png'))
        ok('mock API was called', STATE['api'] >= 1, STATE['api'])
        ok('asset downloaded once', STATE['dl'] == 1, STATE['dl'])
        staged = os.path.join(appdir, '.' + NAME + '.update')
        ok('verified update staged next to $APPIMAGE', os.path.exists(staged) and sha(staged) == ASSET_SHA)
        ok('$APPIMAGE untouched before restart', sha(img) == before)
        st = page.evaluate("() => window.UpoharUpdate.state()")
        ok('state: phase ready, v2.5, kind appimage, not manual', st.get('phase') == 'ready' and st['latest']['version'] == '2.5' and st.get('kind') == 'appimage' and not st.get('manual'), {k: st.get(k) for k in ('phase', 'kind', 'manual')})
        # renderer is still offline
        blocked = page.evaluate("() => fetch('https://api.github.com/').then(() => 'reached', e => 'blocked:' + e.message)")
        ok('renderer network still blocked', blocked.startswith('blocked'), blocked)
        # settings sheet
        page.evaluate("() => window.UpoharUpdate.openSheet()"); page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUTD, 'sheet_ready.png'))
        sheet = page.evaluate("() => (document.getElementById('updSheetBox') || {}).innerText || ''")
        ok('settings sheet shows current v২.৪, latest v২.৫, changelog, check button', 'v২.৪' in sheet and 'v২.৫' in sheet and 'টেস্ট আপডেট' in sheet and 'এখনই চেক করুন' in sheet, sheet[:200].replace('\n', ' | '))
        page.evaluate("() => window.__upohar.closeSheet()")
        # restart → replace + relaunch
        page.click('#updBar .ub-btn')
        t0 = time.time(); replaced = False
        while time.time() - t0 < 30:
            if os.path.exists(img) and sha(img) == ASSET_SHA: replaced = True; break
            time.sleep(0.3)
        ok('file at $APPIMAGE replaced with the downloaded v2.5 asset', replaced)
        ok('staged file consumed', not os.path.exists(staged))
        ok('replaced AppImage is executable', os.access(img, os.X_OK))
        relaunched = False; t0 = time.time()
        while time.time() - t0 < 60:
            ps = subprocess.run(['ps', '-eo', 'pid,args'], capture_output=True, text=True).stdout
            if '--updated=2.5' in ps: relaunched = True; break
            time.sleep(0.5)
        ok('app relaunched from $APPIMAGE with --updated=2.5', relaunched)
        try: b.close()
        except Exception: pass
        time.sleep(4)
        kill_matching('updated=2.5'); kill_matching('remote-debugging-port=934')
        kill_tree(p1); time.sleep(1)

        # ---------------- run 2: tampered checksum ----------------
        STATE['bad'] = True; STATE['dl'] = 0
        home2 = os.path.join(W, 'home2'); os.makedirs(home2)
        app2 = os.path.join(W, 'apps2'); os.makedirs(app2)
        img2 = os.path.join(app2, 'UpoharKhata-2.4-Linux-arm64.AppImage'); shutil.copy(SRC, img2); os.chmod(img2, 0o755)
        b2s = sha(img2)
        p2 = launch(img2, home2, 9342); procs.append(p2)
        wait_cdp(9342, 90)
        b2, page2 = page_of(pw, 9342)
        t0 = time.time(); phase = ''
        while time.time() - t0 < 120:
            phase = page2.evaluate("() => window.UpoharUpdate ? window.UpoharUpdate.state().phase : ''")
            if STATE['dl'] >= 1 and phase in ('error', 'ready'): break
            time.sleep(0.5)
        diag = ''
        try: diag = open(os.path.join(home2, '.config', 'UpoharKhata', 'diag_log.txt'), encoding='utf-8').read()
        except Exception: pass
        ok('tampered SHA256SUMS → phase error (not ready)', phase == 'error', phase)
        ok('diag log records checksum mismatch', 'checksum mismatch' in diag)
        ok('nothing replaced, no staged file left', sha(img2) == b2s and not [f for f in os.listdir(app2) if f.startswith('.')])
        try: b2.close()
        except Exception: pass
        kill_tree(p2)
finally:
    for p in procs: kill_tree(p)
    kill_matching('/tmp/uk_uptest')
    xvfb.kill(); srv.shutdown()

json.dump({'results': results, 'server_paths': STATE['log'][:40]}, open(os.path.join(OUTD, 'results.json'), 'w'), ensure_ascii=False, indent=1)
fails = [r for r in results if not r[1]]
print('\n%d/%d passed' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
