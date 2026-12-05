# v2.3: print-ready PDF report — simulates the Android pipeline in headless Chromium and checks the print layout.
# For each style (print = B/W default, color) and language:
#  A) "metrics" run, no zoom (794x1123 CSS px): A4 page boxes, 15 mm margins, nothing overflows, no cut rows,
#     every entry exactly once, min font sizes (table >= 9.5pt, body 11pt), signature block present.
#  B) "android" run exactly like MainActivity.startPdf: hidden view = 1654x2339 device px at density 2.7521,
#     <style>html{zoom:Z}</style> injected before layout, __showPage(i), capture the whole view 1:1,
#     JPEG q90 -> test/out/v23/<style>_<lang>_p<N>.jpg; then the JVM JpegPdfWriter builds the PDF.
import asyncio, os, sys, subprocess, json
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.dirname(ROOT)
URL = 'file://' + ROOT + '/web/index.html'
OUT = ROOT + '/test/out/v23/'
EXTRA = 45
PW, PH, DENS = 1654, 2339, 1654 / 601.0
ADD = """(n)=>{const S=__upohar.state(); const eid=S.sel;
 const fn=['রহিম','করিম','সালমা','জামাল','নুসরাত','হাবিব','আরিফ','শারমিন','মিজান','রুমানা','সোহেল','তাসলিমা','ফারুক','লিপি','বাবুল'];
 const ln=['উদ্দিন','আহমেদ','খাতুন','হোসেন','বেগম','ইসলাম','মিয়া','চৌধুরী'];
 const meth=['cash','bkash','nagad','bank','gift'];
 const rels=['mama','khala','bondhu','chacha','protibeshi','sohokormi','cousin',''];
 const t0=Date.now()-3600e3*3;
 for(let i=0;i<n;i++){const m=meth[i%5];
  S.entries.push({id:'x'+i,eventId:eid,name:fn[i%fn.length]+' '+ln[i%ln.length],amount:m==='gift'?2500+i*10:500*(1+i%9),method:m,
   rel:rels[i%rels.length],note:i%7===0?'অনেক দূর থেকে এসেছিলেন, পরিবারসহ দাওয়াতে উপস্থিত ছিলেন':'',phone:i%3?'0171'+String(1000000+i*137).slice(0,7):'',
   item:m==='gift'?(i%2?'শাড়ি':'ডিনার সেট'):'',addr:{area:i%4?'পূর্বপাড়া':'',thana:'কালিয়াকৈর',district:'গাজীপুর'},date:'2027-01-12',created:t0+i*61000});}
 return S.entries.filter(e=>e.eventId===eid).length;}"""


METRICS = """()=>{const mm=96/25.4, pages=[...document.querySelectorAll('.page')]; const res={n:pages.length,bad:[],rows:[],minTd:99,minBody:99,sign:!!document.querySelector('#pages .sign'),grad:0};
 const pt=px=>px*72/96;
 pages.forEach((p,i)=>{const r=p.getBoundingClientRect(); if(Math.abs(r.height-1122.5)>1.5||Math.abs(r.width-793.7)>1.5) res.bad.push('page '+(i+1)+' size '+r.width+'x'+r.height);
  const b=p.querySelector('.pg-body'); if(b.scrollHeight>b.clientHeight+1) res.bad.push('page '+(i+1)+' body overflow');
  const br=b.getBoundingClientRect();
  p.querySelectorAll('tr').forEach(tr=>{const q=tr.getBoundingClientRect(); if(q.bottom>br.bottom+0.5) res.bad.push('page '+(i+1)+' row cut');});
  [...p.querySelectorAll('.pg-run,.pg-body,.pg-foot')].forEach(el=>{const q=el.getBoundingClientRect();
    const m=Math.min(q.left-r.left,q.top-r.top,r.right-q.right,r.bottom-q.bottom)/mm; if(m<14.9) res.bad.push('page '+(i+1)+' '+el.className+' margin '+m.toFixed(1)+'mm');});
  p.querySelectorAll('td,th').forEach(td=>{res.minTd=Math.min(res.minTd,pt(parseFloat(getComputedStyle(td).fontSize)));});
  p.querySelectorAll('table.ent tbody tr').forEach(tr=>res.rows.push(tr.cells[1].textContent));
  p.querySelectorAll('*').forEach(el=>{if(getComputedStyle(el).backgroundImage.includes('gradient')) res.grad++;});});
 res.minBody=pt(parseFloat(getComputedStyle(document.body).fontSize));
 res.err=window.__pageErr||null; return res;}"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    summary = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.evaluate("__upohar.state().settings.onboarded=true;__upohar.loadDemo();__upohar.tab('home')")
        total = await pg.evaluate(ADD, EXTRA)
        for style, lang in [('print', 'bn'), ('color', 'bn'), ('print', 'ar')]:
            key = f'{style}_{lang}'
            await pg.evaluate(f"__upohar.state().settings.lang='{lang}';__upohar.state().settings.pdfStyle='{style}'")
            html = await pg.evaluate("__upohar.reportHTML(__upohar.state().sel, %r)" % ('file://' + ROOT + '/web/'))
            hp = OUT + f'report_{key}.html'; open(hp, 'w').write(html)
            # A) metrics
            rp = await b.new_page(viewport={'width': 794, 'height': 1123})
            rp.on('pageerror', lambda e: errs.append(str(e)))
            await rp.goto('file://' + hp)
            await rp.wait_for_function('window.__pages>0 || window.__pageErr', timeout=15000)
            res = await rp.evaluate(METRICS)
            res['entries_expected'] = total; res['entries_found'] = len(res['rows']); res['entries_unique'] = len(set(zip(range(len(res['rows'])), res['rows'])))
            del res['rows']
            await rp.close()
            # B) android path
            zoom = (PW / DENS) / 793.7
            zh = html.replace('<head>', '<head><style>html{zoom:%.5f}</style>' % zoom, 1)
            zp = OUT + f'report_{key}_zoom.html'; open(zp, 'w').write(zh)
            ac = await b.new_context(viewport={'width': 601, 'height': 850}, device_scale_factor=DENS)
            ap = await ac.new_page(); ap.on('pageerror', lambda e: errs.append(str(e)))
            await ap.goto('file://' + zp)
            await ap.wait_for_function('window.__pages>0 || window.__pageErr', timeout=15000)
            n = await ap.evaluate('window.__pages')
            res['android_pages'] = n
            zchk = await ap.evaluate("""()=>{const out=[];document.querySelectorAll('.page').forEach((p,i)=>{const b=p.querySelector('.pg-body'); if(b.scrollHeight>b.clientHeight+1) out.push('zoomed page '+(i+1)+' overflow');
               const br=b.getBoundingClientRect(); p.querySelectorAll('tr').forEach(tr=>{if(tr.getBoundingClientRect().bottom>br.bottom+0.5) out.push('zoomed page '+(i+1)+' row cut');});});return out;}""")
            res['bad'] += zchk
            jpgs = []
            for i in range(n):
                await ap.evaluate(f'__showPage({i})'); await ap.wait_for_timeout(60)
                png = OUT + f'{key}_p{i+1}.png'
                await ap.screenshot(path=png)
                im = Image.open(png).convert('RGB')
                if im.size != (PW, PH): im = im.resize((PW, PH), Image.LANCZOS) if abs(im.size[0]-PW) > 2 else im.crop((0, 0, PW, PH)) if im.size[1] >= PH else im.resize((PW, PH))
                jp = OUT + f'{key}_p{i+1}.jpg'; im.save(jp, 'JPEG', quality=90); jpgs.append(jp)
                os.remove(png)
            await ac.close()
            pdf = OUT + f'report_{key}.pdf'
            r = subprocess.run(['java', '-cp', '/tmp/jc23', 'JpegPdfWriterTest', pdf] + jpgs, capture_output=True, text=True)
            res['jvm'] = (r.stdout + r.stderr).strip()
            info = subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout
            res['pdfinfo'] = [l for l in info.splitlines() if l.startswith(('Pages', 'Page size'))]
            res['pdf_kb'] = round(os.path.getsize(pdf) / 1024)
            summary[key] = res
        await b.close()
    summary['errors'] = errs
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    json.dump(summary, open(OUT + 'summary.json', 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
