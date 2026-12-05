import asyncio, os, sys, subprocess
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/web/index.html'
OUT=ROOT+'/test/out/'
async def main(langs):
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={'width':390,'height':844})
        pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.evaluate("__upohar.state().settings.onboarded=true;__upohar.loadDemo();__upohar.tab('home')")
        for lang in langs:
            await pg.evaluate(f"__upohar.state().settings.lang='{lang}'")
            html=await pg.evaluate("__upohar.reportHTML(__upohar.state().sel, %r)" % ('file://'+ROOT+'/web/'))
            hp=OUT+f'report_{lang}.html'; open(hp,'w').write(html)
            rp=await ctx.new_page(); rp.on('pageerror',lambda e:errs.append(str(e)))
            await rp.goto('file://'+hp); await rp.wait_for_timeout(500)
            await rp.evaluate("document.fonts.ready")
            pdf=OUT+f'report_{lang}.pdf'
            await rp.pdf(path=pdf, prefer_css_page_size=True, print_background=True)
            await rp.close()
            subprocess.run(['pdftoppm','-png','-r','80',pdf,OUT+f'report_{lang}'])
        print('ERR',errs)
        await b.close()
asyncio.run(main(sys.argv[1:] or ['bn']))
