import asyncio, os, sys, base64
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/web/index.html'
OUT=ROOT+'/screenshots/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        async def shot(n, full=False, wait=0):
            if wait: await pg.wait_for_timeout(wait)
            await pg.screenshot(path=OUT+'v2_'+n+'.png', full_page=full)
        async def overflow(tag):
            w=await pg.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
            if w>390: errs.append(f'OVERFLOW {tag}: {w}')
        await pg.goto(URL); await pg.wait_for_timeout(900)
        await shot('onb_frame1', wait=100)      # lid closed
        await shot('onb_frame2', wait=1100)     # lid open, coins flying
        await pg.click('#onbNext'); await shot('onb_slide2_mid', wait=250)   # parallax mid-transition
        await shot('onb_slide2', wait=2900)     # notebook -> phone
        await pg.click('#onbNext'); await shot('onb_slide3', wait=1900)      # card flying to share icons
        await pg.click('#onbNext'); await shot('onb_slide4', wait=1500)
        await pg.click('.onb-skip'); await pg.wait_for_timeout(500)
        await pg.click('[data-act=langDone]'); await pg.wait_for_timeout(500)
        await pg.click('.empty [data-act=demo]'); await shot('home_bn', wait=1500)
        await overflow('home bn')
        # add entry with mobile / address
        await pg.click('.nav .plus'); await pg.wait_for_timeout(500)
        await shot('entry_bn', wait=200)
        for k in ['5','0','0','0']: await pg.click(f'.keypad [data-v="{k}"]')
        await pg.fill('#nm','হাসান মাহমুদ'); await pg.click('[data-act=method][data-v=bkash]'); await pg.wait_for_timeout(200)
        await pg.click('.more-link'); await pg.wait_for_timeout(300)
        await pg.fill('#ph','01712 345678'); await pg.dispatch_event('#ph','input')
        await pg.fill('#aA','পশ্চিমপাড়া, বাড়ি ৭'); await pg.fill('#aT','কালিয়াকৈর'); await pg.fill('#aD','গাজীপুর'); await pg.fill('#nt','মামাতো ভাই')
        await pg.evaluate("window.scrollTo(0,0)"); await shot('entry_mobile_address', wait=300)
        await overflow('entry')
        await pg.fill('#ph','+974 3344 556'); await pg.dispatch_event('#ph','input'); await pg.wait_for_timeout(100)
        await pg.evaluate("document.querySelector('.details').scrollIntoView({block:'center'})"); await shot('entry_phone_hint', wait=200)
        await pg.fill('#ph','01712 345678'); await pg.dispatch_event('#ph','input')
        await pg.click('[data-act=saveEntry]'); await pg.wait_for_timeout(900)
        # voice entry
        await pg.click('[data-act=newEntry]'); await pg.wait_for_timeout(500)
        await pg.click('[data-act=voice]'); await pg.wait_for_timeout(400)
        await pg.fill('#vTx','রহিম উদ্দিন দুই হাজার পাঁচশো টাকা বিকাশ'); await pg.dispatch_event('#vTx','input')
        await pg.evaluate("document.querySelector('.sheet').classList.add('listening')")
        await shot('voice_sheet', wait=500)
        await pg.click('#vUse'); await shot('voice_filled', wait=400)
        # duplicate warning
        await pg.fill('#nm','সানিয়া খাতুন'); await pg.dispatch_event('#nm','input'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=saveEntry]'); await shot('duplicate_warning', wait=400)
        await pg.click('[data-x=no]'); await pg.wait_for_timeout(200)
        await pg.evaluate("__upohar.tab('home')"); await pg.wait_for_timeout(300)
        # person page
        await pg.evaluate("__upohar.go('person',{key:'হাসান মাহমুদ'})"); await shot('person_address', wait=900)
        await pg.evaluate("__upohar.go('person',{key:'মারুফ হোসেন'})"); await shot('person_qatar', wait=900)
        # entry sheet + delete with undo
        await pg.evaluate("__upohar.go('list')"); await pg.wait_for_timeout(600)
        await pg.click('#listBox .row'); await shot('entry_sheet', wait=500)
        await pg.click('[data-x=del]'); await shot('undo_snackbar', wait=400)
        n1=await pg.evaluate("__upohar.state().entries.length")
        await pg.click('#snack button'); await pg.wait_for_timeout(300)
        n2=await pg.evaluate("__upohar.state().entries.length"); print('undo restore', n1, '->', n2)
        # search by address / phone
        await pg.fill('#q','গাজীপুর'); await pg.wait_for_timeout(200)
        print('search address hits', await pg.evaluate("document.querySelectorAll('#listBox .row').length"))
        await pg.fill('#q','01819'); await pg.wait_for_timeout(200)
        print('search phone hits', await pg.evaluate("document.querySelectorAll('#listBox .row').length"))
        await pg.fill('#q','')
        # stats / charts
        await pg.evaluate("__upohar.go('stats',{id:__upohar.state().sel})"); await shot('charts', wait=1800)
        await shot('charts_full', full=True)
        await overflow('stats')
        await pg.evaluate("__upohar.go('expenses',{id:__upohar.state().sel})"); await shot('expenses', wait=1300)
        await pg.click('[data-act=addExpense]'); await shot('expense_form', wait=500); await pg.evaluate("document.getElementById('scrim').click()")
        await pg.evaluate("__upohar.go('reminders')"); await shot('reminders', wait=800)
        await pg.click('[data-act=remTab][data-v=overdue]'); await shot('reminders_overdue', wait=500)
        await pg.click('[data-act=addReminder]'); await shot('reminder_form', wait=500); await pg.evaluate("document.getElementById('scrim').click()")
        # settings
        await pg.evaluate("__upohar.tab('settings')"); await shot('settings', wait=600)
        await pg.click('[data-act=pdfAny]'); await shot('pdf_pick_event', wait=500); await pg.evaluate("document.getElementById('scrim').click()")
        # thank-you card (Tiro Bangla on canvas) – never an amount
        eid=await pg.evaluate("__upohar.state().entries[0].id")
        await pg.evaluate("window.__cardReady=false;__upohar.state().settings.cardStyle='standard';__upohar.go('card',{id:'%s'})"%eid)
        await pg.wait_for_function('window.__cardReady===true'); await shot('card_bn', wait=300)
        data=await pg.evaluate("document.getElementById('cv').toDataURL('image/png')"); open(OUT+'v2_card_bn_export.png','wb').write(base64.b64decode(data.split(',')[1]))
        # dark mode
        await pg.evaluate("__upohar.act.setTheme({v:'dark'});__upohar.tab('home')"); await shot('home_dark', wait=1300)
        await pg.evaluate("__upohar.go('stats',{id:__upohar.state().sel})"); await shot('charts_dark', wait=1800)
        await pg.evaluate("__upohar.act.newEntry();__upohar.act.toggleMore()"); await shot('entry_dark', wait=600)
        await pg.evaluate("__upohar.tab('settings')"); await shot('settings_dark', wait=600)
        await pg.evaluate("__upohar.act.setTheme({v:'light'})")
        # English / Arabic
        for lang,cur in [('en','BDT'),('ar','QAR')]:
            await pg.evaluate(f"__upohar.state().settings.lang='{lang}';__upohar.state().settings.currency='{cur}';__upohar.tab('home')"); await shot(f'home_{lang}', wait=1300)
            await overflow('home '+lang)
            await pg.evaluate("__upohar.act.newEntry();__upohar.act.toggleMore()"); await shot(f'entry_{lang}', wait=600); await overflow('entry '+lang)
            await pg.evaluate("__upohar.go('stats',{id:__upohar.state().sel})"); await shot(f'charts_{lang}', wait=1800); await overflow('stats '+lang)
            await pg.evaluate("__upohar.go('person',{key:'মারুফ হোসেন'})"); await shot(f'person_{lang}', wait=800); await overflow('person '+lang)
            await pg.evaluate("__upohar.go('reminders')"); await overflow('rem '+lang)
            await pg.evaluate("__upohar.go('expenses',{id:__upohar.state().sel})"); await overflow('exp '+lang)
        await pg.evaluate("__upohar.state().settings.lang='ar';__upohar.act.newEntry();__upohar.act.voice()"); await pg.fill('#vTx','حسن محمود خمسة آلاف بيكاش'); await pg.dispatch_event('#vTx','input'); await shot('voice_ar', wait=500)
        await pg.evaluate("document.getElementById('scrim').click()")
        await pg.evaluate("__upohar.state().settings.lang='en';__upohar.act.newEntry();__upohar.act.voice()"); await pg.fill('#vTx','Hasan Mahmud five thousand taka bkash'); await pg.dispatch_event('#vTx','input'); await shot('voice_en', wait=500)
        await pg.evaluate("document.getElementById('scrim').click()")
        # all views overflow sweep in bn
        await pg.evaluate("__upohar.state().settings.lang='bn';__upohar.state().settings.currency='BDT'")
        for v in ["tab('home')","tab('events')","tab('groups')","tab('settings')","go('list')","go('reminders')"]:
            await pg.evaluate("__upohar."+v); await pg.wait_for_timeout(250); await overflow(v)
        # intro replay with reduced motion
        print('ERRORS', errs)
        await b.close()
asyncio.run(main())
