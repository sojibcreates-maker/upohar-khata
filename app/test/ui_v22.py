# v2.2: file-save / PDF feedback UI with a mock window.Android bridge (headless Chromium).
import asyncio, os, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/web/index.html'
SH = ROOT + '/screenshots/'
MOCK = """window.__calls=[];window.Android={isAndroid:()=>true,
 savePdf:(h,n)=>{__calls.push(['savePdf',n,h.length]);}, printPdf:()=>__calls.push(['printPdf']),
 saveFile:(n,m,c)=>__calls.push(['saveFile',n,m]), saveImage:(b)=>__calls.push(['saveImage',b.length]),
 openSaved:(id)=>__calls.push(['openSaved',id]), shareSaved:(id)=>__calls.push(['shareSaved',id]),
 toast:()=>{}, syncReminders:()=>{}, isSystemDark:()=>false, setBars:()=>{}, requestNotifPermission:()=>{}};"""
async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ['bn', 'ar']:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(700)
            await pg.evaluate(f"__upohar.state().settings.onboarded=true;__upohar.state().settings.lang='{lang}';__upohar.loadDemo();__upohar.tab('home')")
            await pg.wait_for_timeout(400)
            await pg.evaluate("__upohar.act.pdf({v:__upohar.state().sel})")
            await pg.wait_for_timeout(300)
            await pg.evaluate("onNativePdfProgress({stage:'page',page:2,pages:5})")
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=SH + f'v22_pdf_progress_{lang}.png')
            calls = await pg.evaluate("__calls")
            await pg.evaluate("onNativePdf({ok:true,id:'pdf_1',kind:'pdf',name:'x.pdf',saved:true,path:'Download/UpoharKhata/'+__calls[0][1],pages:5})")
            await pg.wait_for_timeout(700)
            await pg.screenshot(path=SH + f'v22_pdf_saved_{lang}.png')
            await pg.click('#fO'); await pg.wait_for_timeout(200)
            await pg.evaluate("onNativeOpenFail({id:'pdf_1',reason:'noviewer',kind:'pdf'})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path=SH + f'v22_pdf_noviewer_{lang}.png')
            await pg.click('#fS'); await pg.wait_for_timeout(200)
            await pg.evaluate("onNativePdf({ok:false,code:'blank',error:'page 1 rendered blank'})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path=SH + f'v22_pdf_error_{lang}.png')
            await pg.click('#fP'); await pg.wait_for_timeout(200)
            await pg.evaluate("__upohar.act.exportJson()"); await pg.wait_for_timeout(200)
            await pg.evaluate("onNativeSaved({ok:true,id:'file_1',kind:'file',name:'b.json',saved:true,path:'Download/UpoharKhata/'+__calls[__calls.length-1][1]})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path=SH + f'v22_backup_saved_{lang}.png')
            await pg.evaluate("onNativeSaved({ok:true,id:'image_1',kind:'image',name:'upohar_card.png',saved:false,code:'perm',error:'perm: denied'})"); await pg.wait_for_timeout(600)
            await pg.screenshot(path=SH + f'v22_card_notsaved_{lang}.png')
            out[lang] = {'calls': await pg.evaluate("__calls"), 'errors': errs}
            await ctx.close()
        await b.close()
    print(json.dumps(out, ensure_ascii=False, indent=1))
asyncio.run(main())
