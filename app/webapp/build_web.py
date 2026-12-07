#!/usr/bin/env python3
"""Build the installable offline web app (PWA) from ../web into <project>/webapp_build and zip it.
   v2.4: GitHub Pages ready (https://sojibcreates-maker.github.io/upohar-khata/ — every path is relative, so it works under
   the /upohar-khata/ sub-path and on any other host), SEO head (title, bn+en description, keywords, canonical, hreflang
   bn/en/ar, Open Graph / Twitter card, JSON-LD SoftwareApplication), sitemap.xml, robots.txt, og-image.png, .nojekyll,
   and a service worker that waits for "রিফ্রেশ" before a new deploy takes over (js/update.js shows the banner).
   Adds: manifest.webmanifest, sw.js (precaches every app file incl. fonts, cache-first), icons. No CDN, no network use.
   Usage: python3 build_web.py [--out DIR] [--zip FILE] [--no-zip]"""
import os, sys, shutil, hashlib, json, zipfile, argparse
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
PROJ = os.path.dirname(APP)
SRC = os.path.join(APP, 'web')
import re as _re
VERSION = _re.search(r"const VERSION = '([^']+)'", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'js', 'app.js'), encoding='utf-8').read()).group(1)  # follows app.js
SITE = 'https://sojibcreates-maker.github.io/upohar-khata/'
REPO = 'https://github.com/sojibcreates-maker/upohar-khata'

ap = argparse.ArgumentParser()
ap.add_argument('--out', default=os.path.join(PROJ, 'webapp_build'))
ap.add_argument('--zip', default=os.path.join(PROJ, 'UpoharKhata-%s-WebApp.zip' % VERSION))
ap.add_argument('--no-zip', action='store_true')
args = ap.parse_args()
OUT, ZIP = args.out, args.zip

shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(SRC, OUT)

# icons
os.makedirs(os.path.join(OUT, 'icons'), exist_ok=True)
ic = Image.open(os.path.join(APP, 'icon_512.png')).convert('RGBA')
for s in (192, 512):
    ic.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, 'icons', f'icon-{s}.png'), optimize=True)
def maskable(s):   # full-bleed background, artwork inside the 80% safe zone
    bg = Image.new('RGBA', (s, s), (247, 228, 230, 255)); a = ic.resize((int(s * .86),) * 2, Image.LANCZOS)
    bg.alpha_composite(a, ((s - a.width) // 2, (s - a.height) // 2)); return bg
maskable(512).save(os.path.join(OUT, 'icons', 'maskable-512.png'), optimize=True)
maskable(192).save(os.path.join(OUT, 'icons', 'maskable-192.png'), optimize=True)
maskable(180).convert('RGB').save(os.path.join(OUT, 'icons', 'apple-touch-icon.png'))
ic.resize((32, 32), Image.LANCZOS).save(os.path.join(OUT, 'favicon.ico'), sizes=[(16, 16), (32, 32)])

# Open Graph / Twitter image 1200x630 (Bangla shaped with libraqm)
def og_image(path):
    W, H = 1200, 630
    im = Image.new('RGB', (W, H), (251, 239, 240))
    d = ImageDraw.Draw(im)
    for y in range(H):   # soft vertical gradient blush → white
        k = y / H; d.line([(0, y), (W, y)], fill=(int(247 + 6 * k), int(228 + 22 * k), int(230 + 20 * k)))
    d.ellipse((-160, 380, 360, 900), fill=(240, 205, 210)); d.ellipse((900, -200, 1400, 260), fill=(243, 214, 218))
    F = os.path.join(SRC, 'fonts')
    bn = lambda s: ImageFont.truetype(os.path.join(F, 'TiroBangla-Regular.ttf'), s, layout_engine=ImageFont.Layout.RAQM)
    la = lambda s, w='SemiBold': ImageFont.truetype(os.path.join(F, 'Poppins-%s.ttf' % w), s)
    icon = ic.resize((132, 132), Image.LANCZOS)
    im.paste(icon, (70, 70), icon)
    rose, ink, ink2 = (176, 99, 109), (58, 36, 40), (110, 84, 88)
    d.text((70, 222), 'উপহার খাতা', font=bn(92), fill=rose)
    d.text((72, 346), 'বিয়ের উপহার ও চাঁদার হিসাব', font=bn(44), fill=ink)
    d.text((72, 420), 'Wedding Gift Money Tracker', font=la(38), fill=ink)
    d.text((72, 478), 'Offline · Android · Windows · macOS · Linux · Web', font=la(24, 'Medium'), fill=ink2)
    d.text((72, 540), 'Free & open source · github.com/sojibcreates-maker/upohar-khata', font=la(19, 'Regular'), fill=ink2)
    shot = os.path.join(APP, 'screenshots', '05_home_demo.png')
    if os.path.exists(shot):
        ph = Image.open(shot).convert('RGB'); ph = ph.resize((int(ph.width * 560 / ph.height), 560), Image.LANCZOS)
        x, y = W - ph.width - 70, 36
        sh = Image.new('L', (ph.width + 60, ph.height + 60), 0); ImageDraw.Draw(sh).rounded_rectangle((30, 36, ph.width + 30, ph.height + 30), 40, fill=110)
        im.paste((150, 100, 105), (x - 30, y - 30), sh.filter(ImageFilter.GaussianBlur(16)))
        m = Image.new('L', ph.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, ph.width - 1, ph.height - 1), 34, fill=255)
        im.paste(ph, (x, y), m)
    im.save(path, optimize=True)
og_image(os.path.join(OUT, 'og-image.png'))

manifest = {
    "name": "উপহার খাতা — Upohar Khata", "short_name": "উপহার খাতা", "id": "./?app=com.upohar.khata",
    "description": "বিয়ের উপহার ও চাঁদার হিসাব — অফলাইন, সব তথ্য শুধু আপনার ডিভাইসে। Wedding gift & contribution money tracker, works offline.",
    "lang": "bn", "dir": "auto", "start_url": "./index.html", "scope": "./", "display": "standalone",
    "background_color": "#FBF7F7", "theme_color": "#C97B84", "orientation": "any", "categories": ["finance", "productivity", "lifestyle"],
    "icons": [
        {"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "icons/maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable"},
        {"src": "icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]
}
json.dump(manifest, open(os.path.join(OUT, 'manifest.webmanifest'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# index.html: SEO head + noscript content for crawlers
TITLE = 'উপহার খাতা – বিয়ের উপহার ও চাঁদার হিসাব | Upohar Khata – Wedding Gift Money Tracker'
DESC = ('বিয়ে, আকিকা, জন্মদিনের উপহার ও অফিসের চাঁদার হিসাব রাখার ফ্রি অফলাইন অ্যাপ — কে কত টাকা দিল, বিকাশ/নগদ/ক্যাশ, PDF রিপোর্ট, ধন্যবাদ কার্ড। '
        'Free offline wedding gift & contribution money tracker (Bangla, English, Arabic): log gifts, PDF reports, thank-you cards. Data stays on your device.')
KEYWORDS = ('উপহার খাতা, বিয়ের উপহার হিসাব, চাঁদা হিসাব, উপহারের তালিকা, বিয়ের খাতা, upohar khata, wedding gift tracker, gift money tracker, '
            'wedding gift list app, bangla app, bangladesh, chanda hisab, offline expense tracker, bengali wedding, aqiqah gift')
ld = {
    "@context": "https://schema.org", "@type": "SoftwareApplication",
    "name": "উপহার খাতা (Upohar Khata)", "alternateName": ["Upohar Khata", "Wedding Gift Money Tracker", "বিয়ের উপহার ও চাঁদা হিসাব"],
    "applicationCategory": "FinanceApplication", "operatingSystem": "Android, Windows, macOS, Linux, Web",
    "softwareVersion": VERSION, "inLanguage": ["bn", "en", "ar"], "url": SITE, "downloadUrl": REPO + "/releases/latest",
    "image": SITE + "og-image.png", "screenshot": SITE + "og-image.png", "description": DESC, "isAccessibleForFree": True,
    "license": "https://opensource.org/licenses/MIT",
    "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
    "author": {"@type": "Person", "name": "Md Sojib Hossain", "url": "https://github.com/sojibcreates-maker", "sameAs": ["https://www.facebook.com/hossain.sojibs", "https://github.com/sojibcreates-maker"]}
}
def a(s): return s.replace('&', '&amp;').replace('"', '&quot;')
tags = ('<meta name="description" content="%s">\n' % a(DESC) +
        '<meta name="keywords" content="%s">\n' % a(KEYWORDS) +
        '<meta name="author" content="Md Sojib Hossain">\n<meta name="robots" content="index,follow">\n'
        '<link rel="canonical" href="%s">\n' % SITE +
        '<link rel="alternate" hreflang="bn" href="%s">\n<link rel="alternate" hreflang="en" href="%s?lang=en">\n'
        '<link rel="alternate" hreflang="ar" href="%s?lang=ar">\n<link rel="alternate" hreflang="x-default" href="%s">\n' % (SITE, SITE, SITE, SITE) +
        '<meta property="og:type" content="website">\n<meta property="og:site_name" content="উপহার খাতা – Upohar Khata">\n'
        '<meta property="og:title" content="%s">\n<meta property="og:description" content="%s">\n' % (a(TITLE), a(DESC)) +
        '<meta property="og:url" content="%s">\n<meta property="og:image" content="%sog-image.png">\n' % (SITE, SITE) +
        '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
        '<meta property="og:image:alt" content="উপহার খাতা – Wedding Gift Money Tracker">\n'
        '<meta property="og:locale" content="bn_BD">\n<meta property="og:locale:alternate" content="en_US">\n<meta property="og:locale:alternate" content="ar_AR">\n'
        '<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="%s">\n' % a(TITLE) +
        '<meta name="twitter:description" content="%s">\n<meta name="twitter:image" content="%sog-image.png">\n' % (a(DESC), SITE) +
        '<script type="application/ld+json">%s</script>\n' % json.dumps(ld, ensure_ascii=False) +
        '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="favicon.ico" sizes="any">\n'
        '<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">\n<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n'
        '<meta name="apple-mobile-web-app-title" content="উপহার খাতা">\n')
NOSCRIPT = ('<noscript><div style="max-width:640px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6">'
            '<h1>উপহার খাতা – বিয়ের উপহার ও চাঁদার হিসাব</h1><h2>Upohar Khata – Wedding Gift Money Tracker</h2>'
            '<p>বিয়ে, আকিকা, জন্মদিনসহ যেকোনো অনুষ্ঠানের উপহার আর অফিস/বন্ধুদের চাঁদার হিসাব রাখার ফ্রি অফলাইন অ্যাপ। '
            'Free, offline gift and contribution ledger in Bangla, English and Arabic. Your data stays on your device.</p>'
            '<p>এই ওয়েব অ্যাপ চালাতে JavaScript চালু করুন। Android, Windows, macOS ও Linux অ্যাপ: '
            '<a href="%s/releases/latest">GitHub Releases</a>.</p></div></noscript>\n' % REPO)
p = os.path.join(OUT, 'index.html'); h = open(p, encoding='utf-8').read()
h = h.replace('<title>উপহার খাতা</title>', tags + '<title>%s</title>' % TITLE, 1)
h = h.replace('<div id="app"></div>', '<div id="app"></div>\n' + NOSCRIPT, 1)
assert TITLE in h and 'noscript' in h
open(p, 'w', encoding='utf-8').write(h)

# sitemap / robots / Pages
open(os.path.join(OUT, 'sitemap.xml'), 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
    + ''.join('  <url><loc>%s</loc>%s<changefreq>monthly</changefreq><priority>%s</priority></url>\n' % (
        u, ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (l, SITE + q) for l, q in (('bn', ''), ('en', '?lang=en'), ('ar', '?lang=ar'), ('x-default', ''))), pr)
        for u, pr in ((SITE, '1.0'), (SITE + '?lang=en', '0.8'), (SITE + '?lang=ar', '0.6')))
    + '</urlset>\n')
open(os.path.join(OUT, 'robots.txt'), 'w').write('User-agent: *\nAllow: /\n\nSitemap: %ssitemap.xml\n' % SITE)
open(os.path.join(OUT, '.nojekyll'), 'w').write('')
open(os.path.join(OUT, 'version.json'), 'w').write(json.dumps({'version': VERSION}) + '\n')

# service worker: precache every app file; version = hash of all contents
SKIP = {'sw.js', 'sitemap.xml', 'robots.txt', '.nojekyll', 'og-image.png', 'README.txt', 'version.json'}
files, hsh = [], hashlib.sha256()
for root, _, fs in os.walk(OUT):
    for f in sorted(fs):
        rel = os.path.relpath(os.path.join(root, f), OUT).replace(os.sep, '/')
        if rel in SKIP or rel.endswith('OFL.txt'): continue
        files.append(rel); hsh.update(rel.encode()); hsh.update(open(os.path.join(root, f), 'rb').read())
files.sort()
sw = open(os.path.join(HERE, 'sw.template.js'), encoding='utf-8').read()
sw = sw.replace('__CACHE__', 'upohar-khata-%s-%s' % (VERSION, hsh.hexdigest()[:10])).replace('__FILES__', json.dumps(['./'] + files, ensure_ascii=False, indent=0))
open(os.path.join(OUT, 'sw.js'), 'w', encoding='utf-8').write(sw)

open(os.path.join(OUT, 'README.txt'), 'w', encoding='utf-8').write(
    'উপহার খাতা (Upohar Khata) %s — web app\n\nLive: %s\nSource & downloads: %s\n\n'
    'Static files only. Host this folder on any HTTPS static host (GitHub Pages, Netlify, Cloudflare Pages, nginx...). All paths are relative.\n'
    'Service worker + install need https:// (or http://localhost). Opening index.html from disk works too, but without offline cache / install.\n'
    'No server, no account, no sync: data stays in the browser (localStorage) on each device. Use Settings → Backup to move data.\n' % (VERSION, SITE, REPO))

if not args.no_zip:
    if os.path.exists(ZIP): os.remove(ZIP)
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, _, fs in os.walk(OUT):
            for f in fs:
                full = os.path.join(root, f); z.write(full, os.path.join('UpoharKhata-WebApp', os.path.relpath(full, OUT)))
    print('zip', ZIP, os.path.getsize(ZIP))
print('files', len(files), 'cache', sw.split("'")[1] if "'" in sw else '')
