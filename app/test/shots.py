import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/web/index.html'
OUT=ROOT+'/screenshots/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        pg=await ctx.new_page()
        errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=OUT+'01_onboarding.png')
        await pg.click('#onbNext'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=OUT+'02_onboarding_2.png')
        await pg.click('.onb-skip'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=OUT+'03_language.png')
        await pg.click('[data-act=langDone]'); await pg.wait_for_timeout(700)
        await pg.screenshot(path=OUT+'04_home_empty.png')
        await pg.click('.empty [data-act=demo]'); await pg.wait_for_timeout(1300)
        await pg.screenshot(path=OUT+'05_home_demo.png')
        await pg.screenshot(path=OUT+'05b_home_demo_full.png',full_page=True)
        # add entry
        await pg.click('.nav .plus'); await pg.wait_for_timeout(500)
        for k in ['5','0','0','0']:
            await pg.click(f'.keypad [data-v="{k}"]')
        await pg.fill('#nm','সান'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT+'06_add_entry_suggest.png')
        await pg.fill('#nm','হাসান মাহমুদ'); await pg.click('[data-act=method][data-v=bkash]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT+'07_add_entry.png')
        await pg.click('[data-act=saveEntry]'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'08_success.png')
        await pg.click('[data-act=card]'); await pg.wait_for_function('window.__cardReady===true'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT+'09_card_standard.png')
        for st in ['floral','modern']:
            await pg.click(f'[data-act=cardStyle][data-v={st}]'); await pg.wait_for_timeout(700)
            await pg.screenshot(path=OUT+f'10_card_{st}.png')
        # export card png itself
        data=await pg.evaluate("document.getElementById('cv').toDataURL('image/png')")
        import base64; open(OUT+'card_modern_export.png','wb').write(base64.b64decode(data.split(',')[1]))
        await pg.click('[data-act=cardStyle][data-v=floral]'); await pg.wait_for_timeout(700)
        data=await pg.evaluate("document.getElementById('cv').toDataURL('image/png')")
        open(OUT+'card_floral_export.png','wb').write(base64.b64decode(data.split(',')[1]))
        # list
        await pg.evaluate("__upohar.tab('home')"); await pg.wait_for_timeout(300)
        await pg.evaluate("__upohar.go('list')"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'11_list.png')
        # groups
        await pg.evaluate("__upohar.tab('groups')"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'12_groups.png')
        await pg.click('.gcard'); await pg.wait_for_timeout(1000)
        await pg.screenshot(path=OUT+'13_group_detail.png')
        # events & people
        await pg.evaluate("__upohar.tab('events')"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'14_events.png')
        await pg.click('[data-act=evTab][data-v=people]'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'15_people.png')
        await pg.evaluate("__upohar.go('person',{key:'সানিয়া খাতুন'})"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'16_person.png')
        # settings
        await pg.evaluate("__upohar.tab('settings')"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'17_settings.png')
        # english
        await pg.evaluate("__upohar.state().settings.lang='en';__upohar.tab('home')"); await pg.wait_for_timeout(1000)
        await pg.screenshot(path=OUT+'18_home_en.png')
        # arabic
        await pg.evaluate("__upohar.state().settings.lang='ar';__upohar.state().settings.currency='QAR';__upohar.tab('home')"); await pg.wait_for_timeout(1000)
        await pg.screenshot(path=OUT+'19_home_ar_rtl.png')
        await pg.evaluate("__upohar.go('entry')") if False else None
        await pg.click('.nav .plus'); await pg.wait_for_timeout(500)
        for k in ['2','5','0']: await pg.click(f'.keypad [data-v="{k}"]')
        await pg.screenshot(path=OUT+'20_entry_ar.png')
        await pg.evaluate("__upohar.tab('groups')"); await pg.wait_for_timeout(300); await pg.click('.gcard'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'21_group_ar.png')
        await pg.evaluate("__upohar.tab('settings')"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'22_settings_ar.png')
        # pin
        await pg.evaluate("__upohar.state().settings.lang='bn';__upohar.state().settings.currency='BDT';__upohar.tab('settings')")
        await pg.click('[data-act=togglePin]'); await pg.wait_for_timeout(300)
        for _ in range(2):
            for k in '1234': await pg.click(f'[data-act=pinKey][data-v="{k}"]')
            await pg.wait_for_timeout(400)
        await pg.reload(); await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'23_pin_lock.png')
        for k in '1234': await pg.click(f'[data-act=pinKey][data-v="{k}"]')
        await pg.wait_for_timeout(700)
        ok=await pg.evaluate("!!document.querySelector('.hero')")
        print('unlock ok', ok)
        # back handling
        await pg.evaluate("__upohar.go('list')"); r=await pg.evaluate("appBack()"); print('appBack from list', r)
        r=await pg.evaluate("appBack()"); print('appBack at home', r)
        # overflow check
        for lang in ['bn','en','ar']:
            await pg.evaluate(f"__upohar.state().settings.lang='{lang}';__upohar.tab('home')"); await pg.wait_for_timeout(300)
            w=await pg.evaluate("document.documentElement.scrollWidth"); print(lang,'scrollWidth',w)
        print('ERRORS',errs)
        await b.close()
asyncio.run(main())
