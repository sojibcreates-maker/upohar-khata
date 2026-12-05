"""v2.1 screenshots + checks (390x844 @2x): developer page (bn light / bn dark / ar RTL), settings entry,
relation picker, Khata AI chat (bn data answer, ar), stats by relation; overflow + JS-error checks on every main screen."""
import asyncio, os, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/web/index.html'
OUT = ROOT + '/screenshots/'
KEY = 'upohar_khata_v1'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs = []; notes = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        async def overflow(tag):
            w = await pg.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
            if w > 390: errs.append(f'OVERFLOW {tag}: {w}')
        async def setting(**kw):
            await pg.evaluate("([k, kw]) => { const d = JSON.parse(localStorage.getItem(k)); Object.assign(d.settings, kw); localStorage.setItem(k, JSON.stringify(d)); }", [KEY, kw])
            await pg.reload(); await pg.wait_for_timeout(700)
        async def tap(sel, wait=450):
            await pg.click(sel); await pg.wait_for_timeout(wait)
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await tap('.onb-skip'); await tap('[data-act=langDone]'); await tap('.empty [data-act=demo]', 1200)
        await setting(theme='light')
        # home with AI button
        await pg.wait_for_timeout(900); await pg.screenshot(path=OUT + 'v21_home_ai_fab.png'); await overflow('home')
        # settings entry
        await tap('.nav [data-v=settings]', 700)
        await pg.evaluate("document.querySelector('.dev-row').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'v21_settings_entry.png'); await overflow('settings')
        # developer page, Bangla light
        await tap('.dev-row', 1600)
        await pg.screenshot(path=OUT + 'v21_dev_bn.png', full_page=True); await overflow('dev bn')
        img = await pg.evaluate("(() => { const i = document.querySelector('.dev-ring img'); return {ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth}; })()")
        notes.append({'avatar_loaded': img})
        # link targets
        notes.append({'links': await pg.evaluate("Array.from(document.querySelectorAll('[data-act=openLink]')).map(b => b.dataset.v)")})
        # dark
        await setting(theme='dark'); await pg.wait_for_timeout(300)
        await pg.evaluate("window.scrollTo(0,0)")
        await tap('.nav [data-v=settings]', 600); await tap('.dev-row', 1600)
        await pg.screenshot(path=OUT + 'v21_dev_dark.png', full_page=True); await overflow('dev dark')
        # Arabic RTL (light)
        await setting(theme='light', lang='ar')
        await tap('.nav [data-v=settings]', 600); await tap('.dev-row', 1600)
        await pg.screenshot(path=OUT + 'v21_dev_ar.png', full_page=True); await overflow('dev ar')
        notes.append({'dir_ar': await pg.evaluate("document.documentElement.dir")})
        # Arabic AI chat
        await tap('[data-act=back]', 500); await tap('[data-act=ai]', 700)
        for q in ['كم المجموع في المناسبة؟', 'كيف أعمل نسخة احتياطية؟']:
            await pg.fill('#aiIn', q); await tap('#aiSend', 1500)
        await pg.screenshot(path=OUT + 'v21_ai_chat_ar.png'); await overflow('ai ar')
        # Bangla AI chat with data answers
        await setting(lang='bn')
        await tap('.ai-fab', 700)
        for q in ['রাকিবের বিয়েতে মোট কত টাকা?', 'মামাদের কাছ থেকে কত পেয়েছি?']:
            await pg.fill('#aiIn', q); await tap('#aiSend', 1500)
        await pg.screenshot(path=OUT + 'v21_ai_chat_bn.png'); await overflow('ai bn')
        await pg.fill('#aiIn', 'আজকের আবহাওয়া কেমন?'); await tap('#aiSend', 1500)
        await pg.fill('#aiIn', 'হাসান মাহমুদ ৫০০০ টাকা বিকাশ মামাতো ভাই'); await tap('#aiSend', 1500)
        await pg.screenshot(path=OUT + 'v21_ai_chat_bn_action.png'); await overflow('ai bn 2')
        await pg.evaluate("(() => { const c = document.querySelectorAll('.ai-chip.act'); c[c.length-1].click(); })()"); await pg.wait_for_timeout(700)
        notes.append({'entry_from_ai': await pg.evaluate("({name: document.getElementById('nm') && document.getElementById('nm').value, rel: document.getElementById('relPill') && document.getElementById('relPill').innerText})")})
        # relation picker
        await tap('#relPill', 600)
        await pg.screenshot(path=OUT + 'v21_relation_picker.png'); await overflow('relpicker')
        await pg.fill('#relQ', 'মামা'); await pg.wait_for_timeout(300)
        notes.append({'rel_search_mama': await pg.evaluate("Array.from(document.querySelectorAll('#relBox .rel-c')).map(b => b.innerText)")})
        await pg.click('#relBox .rel-c >> nth=0'); await pg.wait_for_timeout(400)
        notes.append({'rel_after_pick': await pg.evaluate("document.getElementById('relPill').innerText")})
        # custom relation
        await tap('#relPill', 500); await tap('[data-x=custom]', 300); await pg.fill('#relCv', 'দূরসম্পর্কের ভাই'); await tap('#relCok', 400)
        notes.append({'rel_custom': await pg.evaluate("document.getElementById('relPill').innerText")})
        await tap('[data-act=back]', 500)
        # regression sweep: every main screen in bn light, bn dark, ar
        for lang, theme in [('bn', 'light'), ('bn', 'dark'), ('ar', 'light')]:
            await setting(lang=lang, theme=theme)
            for nav in ['home', 'events', 'groups', 'settings']:
                await tap(f'.nav [data-v={nav}]', 500); await overflow(f'{nav} {lang} {theme}')
            await tap('.nav [data-v=home]', 500)
            await pg.evaluate("document.querySelector('[data-act=stats]') && document.querySelector('[data-act=stats]').click()"); await pg.wait_for_timeout(1300)
            await overflow(f'stats {lang} {theme}')
            if lang == 'bn' and theme == 'light':
                await pg.evaluate("(() => { const h = Array.from(document.querySelectorAll('.ch-card h3')).find(x => x.textContent.indexOf('সম্পর্ক') >= 0); if (h) h.parentElement.scrollIntoView({block:'center'}); })()")
                await pg.wait_for_timeout(1000); await pg.screenshot(path=OUT + 'v21_stats_relation.png')
            await tap('.nav [data-v=home]' if await pg.query_selector('.nav') else '[data-act=back]', 500)
            await tap('.nav .plus', 600); await overflow(f'entry {lang} {theme}')
            await tap('#relPill', 500); await overflow(f'relpicker {lang} {theme}')
            await pg.keyboard.press('Escape'); await pg.evaluate("document.querySelector('.scrim') && document.querySelector('.scrim').click()"); await pg.wait_for_timeout(400)
            await tap('[data-act=back]', 500)
            await pg.evaluate("document.querySelector('[data-act=seeAll], [data-act=list], [data-act=go][data-v=list]') && document.querySelector('[data-act=seeAll], [data-act=list], [data-act=go][data-v=list]').click()"); await pg.wait_for_timeout(700)
            await overflow(f'list {lang} {theme}')
            await pg.evaluate("document.querySelector('.row[data-act=entrySheet]') && document.querySelector('.row[data-act=entrySheet]').click()"); await pg.wait_for_timeout(600)
            await overflow(f'entrySheet {lang} {theme}')
            await pg.evaluate("document.querySelector('[data-x=person]') && document.querySelector('[data-x=person]').click()"); await pg.wait_for_timeout(700)
            await overflow(f'person {lang} {theme}')
            if lang == 'bn' and theme == 'light': await pg.screenshot(path=OUT + 'v21_person_rel.png')
            await tap('.nav [data-v=home]' if await pg.query_selector('.nav') else '[data-act=back]', 400)
        print(json.dumps({'errors': errs, 'notes': notes}, ensure_ascii=False, indent=1))
        await b.close()
asyncio.run(main())
