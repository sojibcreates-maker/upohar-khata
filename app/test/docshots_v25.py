# Clean screenshots for the README / Pages (no toast): app/screenshots/v25_*.png (390x844 @2x, bn, demo data, wedding in 12 days).
# The demo data is dated next year, so the year summary shot selects next year.
# Run: PLAYWRIGHT_BROWSERS_PATH=/workspace/work/pw LD_LIBRARY_PATH=/workspace/work/libs/root/usr/lib/aarch64-linux-gnu python3 test/docshots_v25.py
import asyncio, os, re
from playwright.async_api import async_playwright
T = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(T)
MOCK = re.search(r'MOCK = r"""(.*?)"""', open(T + '/features_v25.py').read(), re.S).group(1)
URL = 'file://' + ROOT + '/web/index.html'; OUT = ROOT + '/screenshots/'
SHOTS = [
 ('home_countdown_bn', "__upohar.state().sel=window.__W; __upohar.tab('home')"),
 ('settings_bn', "__upohar.tab('settings')"),
 ('guests_bn', "__upohar.go('guests',{id:window.__W})"),
 ('budget_bn', "__upohar.go('budget',{id:window.__W})"),
 ('checklist_bn', "__upohar.go('checklist',{id:window.__W})"),
 ('families_bn', "__upohar.act.families()"),
 ('year_bn', "__upohar.closeSheet(); __upohar.ui.yearSel=String(new Date().getFullYear()+1); __upohar.act.yearView()"),
]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        await ctx.add_init_script(MOCK)
        await ctx.add_init_script("localStorage.setItem('upohar_khata_v1', JSON.stringify({v:1,schema:2,settings:{lang:'bn',onboarded:true,currency:'BDT'},events:[],entries:[]}))")
        pg = await ctx.new_page(); await pg.goto(URL); await pg.wait_for_timeout(900)
        await pg.evaluate("""(()=>{__upohar.act.demo(); const st=__upohar.state(); window.__W=st.events[st.events.length-2].id; const d=new Date(); d.setDate(d.getDate()+12); __upohar.evById(window.__W).date=d.toISOString().slice(0,10); __upohar.save();})()""")
        await pg.wait_for_timeout(4500)   # let the "demo added" toast disappear
        for name, js in SHOTS:
            await pg.evaluate("()=>{" + js + "}"); await pg.wait_for_timeout(900)
            await pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.remove())")
            await pg.screenshot(path=OUT + 'v25_' + name + '.png'); print('v25_' + name)
        await b.close()
asyncio.run(main())
