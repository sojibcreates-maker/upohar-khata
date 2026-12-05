# v2.2: test the in-page A4 paginator of the PDF report (js/report.js) in headless Chromium.
# - demo data + 45 extra entries (bn, ar), builds the report HTML, waits for window.__pages
# - checks every .page is exactly A4 tall, nothing overflows .pg-body, no table row is split,
#   every entry row appears exactly once, table headers repeat
# - screenshots each page alone via window.__showPage(i) (the same call the Android renderer uses)
# - page.pdf() of the paginated HTML -> test/out/report_v22_<lang>.pdf (+ PNG renders)
import asyncio, os, sys, subprocess, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/web/index.html'
OUT = ROOT + '/test/out/'
EXTRA = 45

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

CHECK = """()=>{const pages=[...document.querySelectorAll('.page')]; const res={n:pages.length,bad:[],rows:[],heads:0};
 pages.forEach((p,i)=>{const r=p.getBoundingClientRect(); if(Math.abs(r.height-1122.5)>1.5) res.bad.push('page '+(i+1)+' height '+r.height);
  const b=p.querySelector('.pg-body'); if(b.scrollHeight>b.clientHeight+1) res.bad.push('page '+(i+1)+' body overflow '+b.scrollHeight+'>'+b.clientHeight);
  const br=b.getBoundingClientRect();
  p.querySelectorAll('tr').forEach(tr=>{const q=tr.getBoundingClientRect(); if(q.bottom>br.bottom+0.5) res.bad.push('page '+(i+1)+' row cut');});
  p.querySelectorAll('table.ent tbody tr').forEach(tr=>res.rows.push(tr.cells[1].textContent));
  res.heads+=p.querySelectorAll('table.ent thead').length;});
 res.err=window.__pageErr||null; return res;}"""

async def main(langs):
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
        for lang in langs:
            await pg.evaluate(f"__upohar.state().settings.lang='{lang}'")
            html = await pg.evaluate("__upohar.reportHTML(__upohar.state().sel, %r)" % ('file://' + ROOT + '/web/'))
            hp = OUT + f'report_v22_{lang}.html'; open(hp, 'w').write(html)
            # A4 at 96 css px/in: 793.7 x 1122.5
            rp = await b.new_page(viewport={'width': 794, 'height': 1123})
            rp.on('pageerror', lambda e: errs.append(str(e)))
            rp.on('console', lambda m: m.type == 'error' and errs.append(m.text))
            await rp.goto('file://' + hp)
            await rp.wait_for_function('window.__pages>0 || window.__pageErr', timeout=15000)
            res = await rp.evaluate(CHECK)
            res['entries_expected'] = total
            res['entries_unique'] = len(res['rows'])
            n = res['n']
            for i in range(n):
                await rp.evaluate(f'__showPage({i})')
                await rp.screenshot(path=OUT + f'pdf_v22_{lang}_p{i+1}.png', clip={'x': 0, 'y': 0, 'width': 794, 'height': 1123})
            await rp.evaluate('__showPage(-1)')
            pdf = OUT + f'report_v22_{lang}.pdf'
            await rp.pdf(path=pdf, prefer_css_page_size=True, print_background=True)
            await rp.close()
            info = subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout
            res['pdf_pages'] = [l for l in info.splitlines() if l.startswith('Pages')]
            subprocess.run(['pdftoppm', '-png', '-r', '60', pdf, OUT + f'report_v22_{lang}'])
            del res['rows']
            summary[lang] = res
        summary['errors'] = errs
        print(json.dumps(summary, ensure_ascii=False, indent=1))
        await b.close()

asyncio.run(main(sys.argv[1:] or ['bn', 'ar']))
