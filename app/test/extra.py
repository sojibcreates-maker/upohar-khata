import asyncio,base64,os
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=ROOT+'/screenshots/'
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2)).new_page()
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file://'+ROOT+'/web/index.html'); await pg.wait_for_timeout(800)
        await pg.evaluate("__upohar.state().settings.onboarded=true;__upohar.loadDemo();__upohar.tab('home')"); await pg.wait_for_timeout(400)
        await pg.click('.nav .plus'); await pg.click('[data-act=method][data-v=gift]'); await pg.wait_for_timeout(200)
        await pg.fill('#nm','Karim Uddin'); await pg.fill('#it','রুপার থালা'); await pg.click('[data-act=toggleMore]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT+'24_entry_gift.png')
        await pg.click('[data-act=saveEntry]'); await pg.wait_for_timeout(500)
        await pg.click('[data-act=card]'); await pg.wait_for_function('window.__cardReady===true'); await pg.wait_for_timeout(300)
        await pg.evaluate("__upohar.state().settings.lang='ar'"); await pg.evaluate("__upohar.render()"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=cardStyle][data-v=modern]'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=OUT+'25_card_ar.png')
        await pg.evaluate("__upohar.state().settings.lang='en';__upohar.render()"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=cardStyle][data-v=standard]'); await pg.wait_for_timeout(800)
        d=await pg.evaluate("document.getElementById('cv').toDataURL()"); open(OUT+'card_standard_en_export.png','wb').write(base64.b64decode(d.split(',')[1]))
        await pg.evaluate("__upohar.state().settings.lang='bn';__upohar.tab('home')"); await pg.wait_for_timeout(300)
        await pg.click('.chip.add'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'26_new_event_sheet.png')
        print(errs)
        await b.close()
asyncio.run(m())
