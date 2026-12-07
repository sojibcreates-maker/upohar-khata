import asyncio, os, sys, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT + '/test')
from ai_cases import HELD_OUT, HELD_OFF
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        await pg.goto('file://' + ROOT + '/web/index.html'); await pg.wait_for_timeout(400)
        await pg.click('.onb-skip'); await pg.wait_for_timeout(200); await pg.click('[data-act=langDone]'); await pg.wait_for_timeout(200); await pg.click('.empty [data-act=demo]'); await pg.wait_for_timeout(300)
        qs = [q for q, _ in HELD_OUT] + HELD_OFF
        res = await pg.evaluate("qs => qs.map(q => { const r = __aiAsk(q); return [r.kind, r.id, r.score||0]; })", qs)
        ok = 0
        for (q, e), r in zip(HELD_OUT, res):
            if r[1] == e: ok += 1
            else: print('MISS', q, e, r)
        oo = 0
        for q, r in zip(HELD_OFF, res[len(HELD_OUT):]):
            if r[0] == 'refuse': oo += 1
            else: print('MISS-OFF', q, r)
        print(json.dumps({'held_out': len(HELD_OUT), 'ok': ok, 'acc': round(ok / len(HELD_OUT) * 100, 1), 'held_off': len(HELD_OFF), 'refused': oo}))
        await b.close()
asyncio.run(main())
