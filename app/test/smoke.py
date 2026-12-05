import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/web/index.html'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/s1.png')
        await pg.wait_for_timeout(1300)
        await pg.screenshot(path='/tmp/s2.png')
        await pg.evaluate("__upohar.state().settings.onboarded=true;__upohar.loadDemo();__upohar.tab('home')"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/s3.png')
        for v in ["__upohar.go('stats',{id:__upohar.state().sel})","__upohar.go('expenses',{id:__upohar.state().sel})","__upohar.go('reminders')","__upohar.go('person',{key:'মারুফ হোসেন'})","__upohar.act.newEntry();__upohar.act.toggleMore()"]:
            await pg.evaluate(v); await pg.wait_for_timeout(1500)
            n=str(len(v))
            await pg.screenshot(path=f'/tmp/v_{n}.png')
        print('ERR',errs)
        await b.close()
asyncio.run(main())
