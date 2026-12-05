# v2.3: success sheet (খুলুন / প্রিন্ট / শেয়ার), in-app PDF viewer (swipe, pinch/double-tap zoom, fallbacks),
# crash-report sheet at launch + Settings row, PDF style option — headless Chromium with a mock window.Android (bn + ar).
import asyncio, os, json, base64
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/web/index.html'
SH = ROOT + '/screenshots/'
V = ROOT + '/test/out/v23/'
pages = ['file://' + V + f'print_bn_p{i}.jpg' for i in range(1, 7)]
pages[2] = 'file://' + V + 'missing_p3.jpg'   # forces the onerror → pdfPageData fallback
p3 = 'data:image/jpeg;base64,' + base64.b64encode(open(V + 'print_bn_p3.jpg', 'rb').read()).decode()
CRASH = "উপহার খাতা crash report\\nApp: 2.2 (4)\\nAndroid: 13 (API 33)\\nDevice: samsung SM-A145F\\nTime: 2026-12-04 10:01:22 +0300\\nThread: main\\njava.lang.IllegalStateException: demo\\n\\tat com.upohar.khata.MainActivity.capturePage(MainActivity.java:480)"
MOCK = """window.__calls=[];window.__crash=%s;window.Android={isAndroid:()=>true,
 savePdf:(h,n)=>{__calls.push(['savePdf',n,h.length]);}, printPdf:()=>__calls.push(['printPdf']), printSaved:(id)=>__calls.push(['printSaved',id]),
 saveFile:(n,m,c)=>__calls.push(['saveFile',n,m]), saveImage:(b)=>__calls.push(['saveImage',b.length]),
 openSaved:(id)=>__calls.push(['openSaved',id]), shareSaved:(id)=>__calls.push(['shareSaved',id]), shareText:(n,m,c)=>__calls.push(['shareText',n,m,c.length]),
 pdfPages:(id)=>{__calls.push(['pdfPages',id]); return JSON.stringify(id==='gone'?{ok:false,pages:[]}:{ok:true,name:'রাকিবের বিয়ে_হিসাব_20261204_1020.pdf',pages:%s});},
 pdfPageData:(id,i)=>{__calls.push(['pdfPageData',id,i]); return i===2?%s:'';},
 crashLog:()=>JSON.stringify(window.__crash), crashSeen:()=>{__calls.push(['crashSeen']);window.__crash={pending:false,text:'',last:window.__crash.text,diag:''};}, crashDelete:()=>{__calls.push(['crashDelete']);window.__crash={pending:false,text:'',last:'',diag:''};},
 toast:()=>{}, syncReminders:()=>{}, isSystemDark:()=>false, setBars:()=>{}, requestNotifPermission:()=>{}};"""
async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ['bn', 'ar']:
            res = {'checks': {}}
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
            crash = {'pending': True, 'text': CRASH.replace('\\n', '\n').replace('\\t', '\t'), 'last': '', 'diag': '2026-12-04 10:01:20  PDF failed: render — WebView renderer gone'}
            await ctx.add_init_script(MOCK % (json.dumps(crash, ensure_ascii=False), json.dumps(pages), json.dumps(p3)))
            await ctx.add_init_script("localStorage.setItem('upohar_khata_v1', JSON.stringify({v:1,schema:2,settings:{lang:'%s',onboarded:true,currency:'BDT'},events:[],entries:[]}))" % lang)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: m.type == 'error' and 'ERR_FILE_NOT_FOUND' not in m.text and errs.append(m.text))
            await pg.goto(URL); await pg.wait_for_timeout(1500)
            # 1) crash sheet at launch
            res['checks']['crash_sheet_on_launch'] = await pg.evaluate("!!document.querySelector('.crash-pre')")
            await pg.screenshot(path=SH + f'v23_crash_sheet_{lang}.png')
            await pg.click('#cSh'); await pg.click('#cOk'); await pg.wait_for_timeout(200)
            await pg.evaluate("__upohar.loadDemo();__upohar.tab('home')"); await pg.wait_for_timeout(300)
            # 2) PDF success sheet
            await pg.evaluate("__upohar.act.pdf({v:__upohar.state().sel})"); await pg.wait_for_timeout(200)
            await pg.evaluate("onNativePdf({ok:true,id:'pdf_1',kind:'pdf',name:'রাকিবের বিয়ে_হিসাব_20261204_1020.pdf',saved:true,path:'Download/UpoharKhata/রাকিবের বিয়ে_হিসাব_20261204_1020.pdf',pages:6})")
            await pg.wait_for_timeout(600)
            res['checks']['success_buttons'] = await pg.evaluate("['#fS','#fPr','#fO'].map(s=>!!document.querySelector(s))")
            res['checks']['success_btn_overflow'] = await pg.evaluate("[...document.querySelectorAll('.btn-row.three .btn')].some(b=>b.scrollWidth>b.clientWidth+1)")
            await pg.screenshot(path=SH + f'v23_pdf_saved_{lang}.png')
            await pg.click('#fPr'); await pg.wait_for_timeout(200)
            await pg.evaluate("onNativePdf({ok:true,id:'pdf_1',kind:'pdf',name:'x.pdf',saved:true,path:'Download/UpoharKhata/x.pdf',pages:6})"); await pg.wait_for_timeout(500)
            # 3) খুলুন → in-app viewer
            await pg.click('#fO'); await pg.wait_for_timeout(900)
            res['checks']['viewer_open'] = await pg.evaluate("!!document.getElementById('pdfViewer')")
            res['checks']['p1_loaded'] = await pg.evaluate("(()=>{const i=document.querySelector('.pv-img');return i.complete&&i.naturalWidth})()")
            await pg.screenshot(path=SH + f'v23_viewer_p1_{lang}.png')
            # swipe left with a real pointer gesture
            st = await pg.evaluate("(()=>{const r=document.getElementById('pvStage').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
            await pg.mouse.move(st[0] + 120, st[1]); await pg.mouse.down()
            for k in range(8): await pg.mouse.move(st[0] + 120 - k * 30, st[1])
            await pg.mouse.up(); await pg.wait_for_timeout(500)
            res['checks']['swipe_to_page2'] = await pg.evaluate("__pv.cur()") == 1
            await pg.evaluate("__pv.go(2)"); await pg.wait_for_timeout(900)
            res['checks']['p3_fallback_data_url'] = await pg.evaluate("(()=>{const i=document.querySelectorAll('.pv-img')[2];return i.src.startsWith('data:image/jpeg')&&i.naturalWidth>0})()")
            await pg.evaluate("__pv.go(1)"); await pg.wait_for_timeout(500)
            # double-tap zoom
            await pg.mouse.click(st[0], st[1] - 120); await pg.wait_for_timeout(80); await pg.mouse.click(st[0], st[1] - 120); await pg.wait_for_timeout(500)
            res['checks']['double_tap_zoom'] = await pg.evaluate("document.querySelectorAll('.pv-img')[1].style.transform")
            await pg.screenshot(path=SH + f'v23_viewer_zoom_{lang}.png')
            await pg.click('#pvExt'); await pg.click('#pvSh'); await pg.click('#pvPr')
            res['checks']['back_closes_viewer'] = await pg.evaluate("appBack()"); await pg.wait_for_timeout(400)
            res['checks']['viewer_closed'] = await pg.evaluate("!document.getElementById('pdfViewer')")
            # 4) pages gone → external viewer fallback
            await pg.evaluate("onNativePdf({ok:true,id:'gone',kind:'pdf',name:'old.pdf',saved:true,path:'Download/UpoharKhata/old.pdf',pages:2})"); await pg.wait_for_timeout(400)
            await pg.click('#fO'); await pg.wait_for_timeout(300)
            # 5) settings: PDF style + crash row
            await pg.evaluate("__upohar.tab('settings')"); await pg.wait_for_timeout(500)
            await pg.evaluate("document.querySelector('.pdf-style-seg').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
            res['checks']['style_default'] = await pg.evaluate("document.querySelector('.pdf-style-seg .on').dataset.v")
            await pg.screenshot(path=SH + f'v23_settings_{lang}.png')
            await pg.click('[data-act=setPdfStyle][data-v=color]'); await pg.wait_for_timeout(200)
            res['checks']['style_saved'] = await pg.evaluate("JSON.parse(localStorage.getItem('upohar_khata_v1')).settings.pdfStyle")
            res['checks']['report_uses_style'] = await pg.evaluate("__upohar.reportHTML(__upohar.state().sel,'').includes('linear-gradient(135deg')")
            await pg.click('[data-act=setPdfStyle][data-v=print]'); await pg.wait_for_timeout(200)
            await pg.click('[data-act=crashReport]'); await pg.wait_for_timeout(500)
            await pg.screenshot(path=SH + f'v23_crash_settings_{lang}.png')
            await pg.click('#cOk'); await pg.wait_for_timeout(300)
            await pg.click('[data-act=crashReport]'); await pg.wait_for_timeout(400)
            res['checks']['crash_none_after_delete'] = await pg.evaluate("!document.querySelector('.crash-pre')")
            res['checks']['hscroll'] = await pg.evaluate("document.documentElement.scrollWidth>innerWidth")
            res['calls'] = [c[:3] for c in await pg.evaluate("__calls")]
            res['errors'] = errs
            out[lang] = res
            await ctx.close()
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))
asyncio.run(main())
