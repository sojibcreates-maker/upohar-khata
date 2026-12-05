import asyncio, os, json
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/web/index.html'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # reduced motion + v1 data migration
        ctx=await b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce')
        pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        v1={"v":1,"settings":{"lang":"bn","currency":"BDT","onboarded":True},"events":[{"id":"e1","name":"পুরনো বিয়ে","type":"wedding","date":"2026-01-01"}],"entries":[{"id":"x1","eventId":"e1","name":"করিম","amount":500,"method":"cash","note":"","phone":"","item":"","date":"2026-01-01","created":1700000000000}],"given":[],"groups":[],"sel":"e1"}
        await pg.add_init_script("localStorage.setItem('upohar_khata_v1', %r)" % json.dumps(v1, ensure_ascii=False))
        await pg.goto(URL); await pg.wait_for_timeout(900)
        st=await pg.evaluate("JSON.stringify({addr:__upohar.state().entries[0].addr, rem:__upohar.state().reminders, exp:__upohar.state().expenses, hero:!!document.querySelector('.hero')})")
        print('migrated', st)
        await pg.evaluate("__upohar.go('onb')"); await pg.wait_for_timeout(600)
        await pg.screenshot(path=ROOT+'/screenshots/v2_onb_reduced_motion.png')
        # browser PDF fallback (iframe + print)
        await pg.evaluate("window.__printed=0; HTMLIFrameElement.prototype.__p=1;")
        await pg.evaluate("__upohar.tab('home'); __upohar.act.pdf({v:'e1'})"); await pg.wait_for_timeout(1500)
        print('iframe present', await pg.evaluate("document.querySelectorAll('iframe').length"))
        # voice parse API
        print(await pg.evaluate("JSON.stringify(__upohar.parseVoice('হাসান মাহমুদ পাঁচ হাজার টাকা বিকাশ'))"))
        for n in ['01711234567','+8801711234567','০১৭১১২৩৪৫৬৭','55123456','+974 5512 3456','+971501234567','+966512345678','12345','+44 7700 900123']:
            print(n, await pg.evaluate("JSON.stringify(__upohar.phoneInfo(%r))" % n))
        print('ERR', errs)
        await b.close()
asyncio.run(main())
