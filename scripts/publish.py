#!/usr/bin/env python3
"""Publish উপহার খাতা (Upohar Khata) to GitHub using only the REST API (no `git push` needed).

What it does (idempotent — safe to re-run):
  1. creates the public repo <owner>/<repo> if missing (issues on, wiki/projects off)
  2. uploads the local git repo's HEAD tree to branch `main` (Git Data API; text files inline in the tree request,
     binary files as blobs) and checks the resulting tree SHA equals the local `git rev-parse HEAD^{tree}`
  3. builds a `gh-pages` tree from the web-app build directory and uploads it the same way
  4. sets description, homepage and topics (repo_meta.json), enables GitHub Pages from gh-pages:/
  5. creates release <tag> as a DRAFT, uploads every asset (uploads.github.com, streamed by curl, size-checked),
     then publishes it as latest — so the apps' updaters never see a release with missing files
  6. verifies: repo public, releases/latest == <tag> with all assets, asset download redirects, Pages URL

Auth: the Authorization header is added only when GH_TOKEN/GITHUB_TOKEN holds a real token (ghp_/github_pat_/gho_/ghs_).
Otherwise the environment is expected to inject it on api.github.com / uploads.github.com (Hark host auth).

Usage:
  python3 scripts/publish.py --assets DIR --pages DIR [--tag vX.Y] [--notes docs/release_vX.Y.md] [--title ...] [--dry-run]
  The tag defaults to v<VERSION> from app/web/js/app.js, the notes to docs/release_<tag>.md and the title to the
  notes' first '# ' heading — so a new release needs no edits to this script.
"""
import argparse, base64, json, os, subprocess, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(HERE)
API = 'https://api.github.com'
UPLOADS = 'https://uploads.github.com'
UA = 'upohar-khata-publisher/1.0'
AUTHOR = {'name': 'Md Sojib Hossain', 'email': 'sojib.hossain.career@gmail.com'}

ap = argparse.ArgumentParser()
ap.add_argument('--owner', default='sojibcreates-maker')
ap.add_argument('--repo', default='upohar-khata')
def app_version():
    try:
        import re as _re
        return _re.search(r"const VERSION = '([^']+)'", open(os.path.join(REPO_DIR, 'app', 'web', 'js', 'app.js'), encoding='utf-8').read()).group(1)
    except Exception:
        return None
ap.add_argument('--tag', default=None, help='release tag (default: v<VERSION> from app/web/js/app.js)')
ap.add_argument('--title', default=None, help="release title (default: first '# ' heading of the notes)")
ap.add_argument('--notes', default=None, help='release notes markdown (default: docs/release_<tag>.md)')
ap.add_argument('--assets', help='directory with the release files (+ SHA256SUMS.txt)')
ap.add_argument('--pages', help='web-app build directory for gh-pages')
ap.add_argument('--meta', default=os.path.join(REPO_DIR, 'repo_meta.json'))
ap.add_argument('--dry-run', action='store_true')
ap.add_argument('--skip', default='', help='comma list of steps to skip: repo,main,pages,meta,release,verify')
args = ap.parse_args()
if not args.tag:
    v = app_version()
    if not v: sys.exit('cannot read VERSION from app/web/js/app.js — pass --tag vX.Y')
    args.tag = 'v' + v
if not args.notes: args.notes = os.path.join(REPO_DIR, 'docs', 'release_%s.md' % args.tag)
if not args.title:
    h = ''
    if os.path.exists(args.notes):
        for line in open(args.notes, encoding='utf-8'):
            if line.startswith('# '): h = line[2:].strip(); break
    args.title = h or 'উপহার খাতা %s' % args.tag
SKIP = set(filter(None, args.skip.split(',')))
O, R = args.owner, args.repo
RP = '/repos/%s/%s' % (O, R)

def log(*a): print(*a, flush=True)

TOKEN = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN') or ''
REAL_TOKEN = TOKEN.startswith(('ghp_', 'github_pat_', 'gho_', 'ghs_', 'ghu_'))

def req(method, url, data=None, headers=None, ok=(200, 201, 202, 204), raw=False, tries=4):
    if url.startswith('/'): url = API + url
    h = {'User-Agent': UA, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
    if REAL_TOKEN: h['Authorization'] = 'Bearer ' + TOKEN
    if headers: h.update(headers)
    body = None
    if data is not None and not isinstance(data, (bytes, bytearray)):
        body = json.dumps(data).encode(); h['Content-Type'] = 'application/json'
    elif data is not None: body = data
    for i in range(tries):
        r = urllib.request.Request(url, data=body, method=method, headers=h)
        try:
            with urllib.request.urlopen(r, timeout=180) as resp:
                b = resp.read()
                if raw: return resp.status, b, dict(resp.headers)
                return resp.status, (json.loads(b) if b else None)
        except urllib.error.HTTPError as e:
            b = e.read()
            if e.code in ok: return e.code, (json.loads(b) if b and not raw else b)
            retry_after = e.headers.get('Retry-After')
            msg = b[:400].decode('utf-8', 'replace')
            if e.code in (403, 429) and ('secondary rate' in msg.lower() or retry_after) and i < tries - 1:
                wait = int(retry_after or 60); log('  rate limited, waiting %ss' % wait); time.sleep(wait); continue
            if e.code >= 500 and i < tries - 1: time.sleep(3 * (i + 1)); continue
            return e.code, msg
        except Exception as e:
            if i < tries - 1: time.sleep(3 * (i + 1)); continue
            return 0, str(e)

def must(res, what):
    code, body = res
    if code not in (200, 201, 202, 204):
        log('ERROR %s: HTTP %s %s' % (what, code, body if isinstance(body, str) else json.dumps(body)[:400])); sys.exit(1)
    return body

def git(*a, env=None, cwd=REPO_DIR):
    e = dict(os.environ); e.update(env or {})
    return subprocess.run(['git'] + list(a), cwd=cwd, env=e, check=True, capture_output=True, text=True).stdout

def index_entries(env=None):
    out = []
    for line in git('ls-files', '-s', '-z', env=env).split('\0'):
        if not line: continue
        meta, path = line.split('\t', 1)
        mode, sha, _stage = meta.split()
        out.append((mode, sha, path))
    return out

def blob_bytes(sha):
    return subprocess.run(['git', 'cat-file', 'blob', sha], cwd=REPO_DIR, check=True, capture_output=True).stdout

def upload_tree(entries, label):
    """entries: [(mode, sha, path)] → remote tree sha (text inline, binary as blobs)."""
    tree, n_blob, n_inline, size = [], 0, 0, 0
    for mode, sha, path in entries:
        data = blob_bytes(sha); size += len(data)
        text = None
        if len(data) < 900_000 and b'\0' not in data:
            try: text = data.decode('utf-8')
            except UnicodeDecodeError: text = None
        if text is not None and text.encode('utf-8') == data:
            tree.append({'path': path, 'mode': mode, 'type': 'blob', 'content': text}); n_inline += 1
        else:
            if args.dry_run: rsha = sha
            else:
                b = must(req('POST', RP + '/git/blobs', {'content': base64.b64encode(data).decode(), 'encoding': 'base64'}), 'blob ' + path)
                rsha = b['sha']
                if rsha != sha: log('ERROR blob sha mismatch for', path); sys.exit(1)
                time.sleep(0.8)           # stay far below the content-creation secondary rate limit
            tree.append({'path': path, 'mode': mode, 'type': 'blob', 'sha': rsha}); n_blob += 1
    log('  %s: %d files (%d inline text, %d binary blobs), %.1f MB' % (label, len(entries), n_inline, n_blob, size / 1048576))
    if args.dry_run: return None
    t = must(req('POST', RP + '/git/trees', {'tree': tree}), 'tree ' + label)
    return t['sha']

def set_ref(branch, commit_sha):
    code, _ = req('GET', RP + '/git/ref/heads/' + branch, ok=(200,))
    if code == 200: must(req('PATCH', RP + '/git/refs/heads/' + branch, {'sha': commit_sha, 'force': True}), 'update ref ' + branch)
    else: must(req('POST', RP + '/git/refs', {'ref': 'refs/heads/' + branch, 'sha': commit_sha}), 'create ref ' + branch)

def commit(tree_sha, message):
    now = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    a = dict(AUTHOR, date=now)
    return must(req('POST', RP + '/git/commits', {'message': message, 'tree': tree_sha, 'parents': [], 'author': a, 'committer': a}), 'commit')['sha']

meta = json.load(open(args.meta, encoding='utf-8'))
log('== Upohar Khata publisher %s ==  target %s/%s  tag %s' % ('(DRY RUN)' if args.dry_run else '', O, R, args.tag))
log('auth header from env: %s' % ('yes' if REAL_TOKEN else 'no (host-injected)'))

# ---------- preflight (also the whole dry run) ----------
entries = index_entries()
paths = [p for _, _, p in entries]
bad = [p for p in paths if p.endswith(('.keystore', '.jks', '.p12', '.pem', '.key')) or 'local.properties' in p or 'node_modules/' in p]
if bad: log('ERROR secrets/build junk tracked:', bad); sys.exit(1)
for _, sha, p in entries:
    d = blob_bytes(sha)
    for pat in (b'ghp_', b'github_pat_', b'-----BEGIN PRIVATE KEY', b'-----BEGIN RSA PRIVATE KEY', b'AKIA'):
        if pat in d and not p.startswith('scripts/'): log('ERROR possible secret %r in %s' % (pat, p)); sys.exit(1)
log('main: %d tracked files, HEAD tree %s' % (len(entries), git('rev-parse', 'HEAD^{tree}').strip()))

assets = []
if args.assets:
    for f in sorted(os.listdir(args.assets)):
        p = os.path.join(args.assets, f)
        if os.path.isfile(p) and not f.startswith('.'): assets.append(p)
    names = [os.path.basename(a) for a in assets]
    sums = open(os.path.join(args.assets, 'SHA256SUMS.txt')).read() if 'SHA256SUMS.txt' in names else ''
    missing = [n for n in names if n != 'SHA256SUMS.txt' and n not in sums]
    if missing: log('ERROR not in SHA256SUMS.txt:', missing); sys.exit(1)
    for a in assets: log('  asset %-42s %8.1f MB' % (os.path.basename(a), os.path.getsize(a) / 1048576))
    big = [a for a in assets if os.path.getsize(a) >= 2 * 1024 ** 3]
    if big: log('ERROR asset over 2 GB:', big); sys.exit(1)

pages_entries = None
if args.pages:
    idx = os.path.join('/tmp', 'upohar_ghpages.idx')
    if os.path.exists(idx): os.remove(idx)
    env = {'GIT_INDEX_FILE': idx}
    git('--work-tree=' + os.path.abspath(args.pages), 'add', '-A', '-f', '.', env=env)
    pages_tree_local = git('write-tree', env=env).strip()
    pages_entries = index_entries(env=env)
    log('gh-pages: %d files from %s, tree %s' % (len(pages_entries), args.pages, pages_tree_local))
    if not any(p == 'index.html' for _, _, p in pages_entries): log('ERROR no index.html in pages dir'); sys.exit(1)

if args.dry_run:
    upload_tree(entries, 'main (plan)')
    if pages_entries: upload_tree(pages_entries, 'gh-pages (plan)')
    log('meta: description %d chars, homepage %s, %d topics' % (len(meta['description']), meta['homepage'], len(meta['topics'])))
    code, body = req('GET', '/user')
    log('GET /user → %s %s' % (code, body.get('login') if isinstance(body, dict) else body))
    code, body = req('GET', RP)
    log('GET %s → %s (%s)' % (RP, code, 'exists' if code == 200 else 'will be created'))
    log('DRY RUN OK — nothing was changed.')
    sys.exit(0)

# ---------- 1. repo ----------
if 'repo' not in SKIP:
    code, body = req('GET', RP, ok=(200,))
    if code != 200:
        log('creating repo …')
        must(req('POST', '/user/repos', {'name': R, 'description': meta['description'], 'homepage': meta['homepage'], 'private': False,
                                         'has_issues': True, 'has_wiki': False, 'has_projects': False, 'auto_init': False}), 'create repo')
        time.sleep(3)
    else: log('repo exists (private=%s)' % body.get('private'))
    # Git Data API refuses an empty repository: seed it once with the Contents API (this commit is replaced below)
    code, _ = req('GET', RP + '/commits?per_page=1', ok=(200,))
    if code != 200:
        must(req('PUT', RP + '/contents/README.md', {'message': 'init', 'content': base64.b64encode(b'# upohar-khata\n').decode(), 'branch': 'main'}), 'seed')
        time.sleep(2)

# ---------- 2. main ----------
if 'main' not in SKIP:
    log('uploading main …')
    tsha = upload_tree(entries, 'main')
    local = git('rev-parse', 'HEAD^{tree}').strip()
    if tsha != local: log('ERROR remote tree %s != local %s' % (tsha, local)); sys.exit(1)
    log('  tree matches local HEAD^{tree} ✓')
    msg = git('log', '-1', '--format=%B').strip() or 'উপহার খাতা %s' % args.tag
    c = commit(tsha, msg); set_ref('main', c)
    must(req('PATCH', RP, {'default_branch': 'main'}), 'default branch')
    log('  main → %s' % c)

# ---------- 3. gh-pages ----------
if 'pages' not in SKIP and pages_entries:
    log('uploading gh-pages …')
    tsha = upload_tree(pages_entries, 'gh-pages')
    if tsha != pages_tree_local: log('ERROR gh-pages tree mismatch'); sys.exit(1)
    c = commit(tsha, 'Deploy web app %s' % args.tag); set_ref('gh-pages', c)
    log('  gh-pages → %s' % c)
    code, body = req('POST', RP + '/pages', {'source': {'branch': 'gh-pages', 'path': '/'}}, ok=(201, 409))
    if code == 409: code, body = req('PUT', RP + '/pages', {'source': {'branch': 'gh-pages', 'path': '/'}, 'https_enforced': True}, ok=(204,))
    log('  pages: HTTP %s' % code)
    req('PUT', RP + '/pages', {'https_enforced': True}, ok=(204, 400, 404, 409))
    req('POST', RP + '/pages/builds', ok=(201, 202, 403, 404))

# ---------- 4. meta ----------
if 'meta' not in SKIP:
    must(req('PATCH', RP, {'description': meta['description'], 'homepage': meta['homepage'], 'has_issues': True, 'has_wiki': False, 'has_projects': False}), 'repo meta')
    must(req('PUT', RP + '/topics', {'names': meta['topics']}), 'topics')
    log('meta + %d topics set' % len(meta['topics']))

# ---------- 5. release ----------
if 'release' not in SKIP and assets:
    notes = open(args.notes, encoding='utf-8').read() if os.path.exists(args.notes) else ''
    code, rel = req('GET', RP + '/releases/tags/' + args.tag, ok=(200,))
    if code != 200:
        # a draft with this tag may already exist (drafts are not returned by /tags/)
        drafts = [r for r in (must(req('GET', RP + '/releases?per_page=50'), 'list releases') or []) if r.get('tag_name') == args.tag]
        rel = drafts[0] if drafts else must(req('POST', RP + '/releases', {'tag_name': args.tag, 'target_commitish': 'main', 'name': args.title,
                                                                              'body': notes, 'draft': True, 'prerelease': False}), 'create release')
    else:
        rel = must(req('PATCH', RP + '/releases/%d' % rel['id'], {'name': args.title, 'body': notes}), 'update release')
    rid = rel['id']; log('release id %s (draft=%s)' % (rid, rel.get('draft')))
    existing = {a['name']: a for a in must(req('GET', RP + '/releases/%d/assets?per_page=100' % rid), 'assets')}
    for a in assets:
        name, size = os.path.basename(a), os.path.getsize(a)
        ex = existing.get(name)
        if ex and ex.get('size') == size and ex.get('state') == 'uploaded': log('  = %s (already uploaded)' % name); continue
        if ex: must(req('DELETE', RP + '/releases/assets/%d' % ex['id']), 'delete old asset')
        for attempt in range(3):
            log('  ↑ %s (%.1f MB)…' % (name, size / 1048576))
            cmd = ['curl', '-sS', '--fail-with-body', '-X', 'POST', '-H', 'User-Agent: ' + UA, '-H', 'Accept: application/vnd.github+json',
                   '-H', 'Content-Type: application/octet-stream', '--data-binary', '@' + a, '--max-time', '1800',
                   '%s%s/releases/%d/assets?name=%s' % (UPLOADS, RP, rid, urllib.request.quote(name))]
            if REAL_TOKEN: cmd[3:3] = ['-H', 'Authorization: Bearer ' + TOKEN]
            p = subprocess.run(cmd, capture_output=True, text=True)
            try: j = json.loads(p.stdout)
            except Exception: j = {}
            if p.returncode == 0 and j.get('size') == size and j.get('state') == 'uploaded': log('    ok'); break
            log('    failed (%s): %s %s' % (p.returncode, p.stdout[:300], p.stderr[:300]))
            # clean a half-uploaded asset before retrying
            for x in must(req('GET', RP + '/releases/%d/assets?per_page=100' % rid), 'assets'):
                if x['name'] == name: req('DELETE', RP + '/releases/assets/%d' % x['id'])
            time.sleep(5)
        else:
            log('ERROR could not upload', name); sys.exit(1)
    must(req('PATCH', RP + '/releases/%d' % rid, {'draft': False, 'prerelease': False, 'make_latest': 'true', 'name': args.title, 'body': notes}), 'publish release')
    log('release published')

# ---------- 6. verify ----------
if 'verify' not in SKIP:
    ok = True
    code, r = req('GET', RP)
    log('verify repo: HTTP %s private=%s default=%s' % (code, r.get('private') if isinstance(r, dict) else '?', r.get('default_branch') if isinstance(r, dict) else '?'))
    ok &= code == 200 and not r.get('private')
    code, lat = req('GET', RP + '/releases/latest')
    names = sorted(a['name'] for a in lat.get('assets', [])) if isinstance(lat, dict) else []
    log('verify releases/latest: %s tag=%s assets=%d' % (code, lat.get('tag_name') if isinstance(lat, dict) else '?', len(names)))
    ok &= code == 200 and lat.get('tag_name') == args.tag
    want = sorted(os.path.basename(a) for a in assets)
    if assets and names != want: log('  asset list differs:', set(want) ^ set(names)); ok = False
    if isinstance(lat, dict):
        for a in lat.get('assets', [])[:3]:
            u = a['browser_download_url']
            p = subprocess.run(['curl', '-sS', '-o', '/dev/null', '-r', '0-1023', '-L', '-w', '%{http_code} %{url_effective}', u], capture_output=True, text=True)
            log('  download %s → %s' % (a['name'], p.stdout[:160])); ok &= p.stdout.startswith('206') or p.stdout.startswith('200')
    code, pg = req('GET', RP + '/pages', ok=(200,))
    log('verify pages config: %s %s' % (code, pg.get('html_url') if isinstance(pg, dict) else pg))
    log('VERIFY %s' % ('OK' if ok else 'FAILED'))
    sys.exit(0 if ok else 2)
