"""Runs the Khata AI test set inside the real app (headless Chromium) with demo data loaded.
Usage: PLAYWRIGHT_BROWSERS_PATH=... python3 test/ai_test.py  -> prints accuracy, writes test/out/ai_results.json"""
import asyncio, os, sys, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'test'))
from ai_cases import IN_SCOPE, OFF_TOPIC
URL = 'file://' + ROOT + '/web/index.html'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(500)
        await pg.click('.onb-skip'); await pg.wait_for_timeout(300)
        await pg.click('[data-act=langDone]'); await pg.wait_for_timeout(300)
        await pg.click('.empty [data-act=demo]'); await pg.wait_for_timeout(400)
        qs = [q for q, _ in IN_SCOPE] + OFF_TOPIC
        res = await pg.evaluate("qs => qs.map(q => { const r = window.__aiAsk(q); return {kind: r.kind, id: r.id, lang: r.lang, score: r.score || null, text: r.text}; })", qs)
        ok_in = 0; fails = []
        out = []
        for (q, exp), r in zip(IN_SCOPE, res[:len(IN_SCOPE)]):
            good = r['id'] == exp
            ok_in += good
            out.append({'q': q, 'expected': exp, 'got': r['id'], 'kind': r['kind'], 'lang': r['lang'], 'score': r['score'], 'ok': good, 'answer': r['text'][:160]})
            if not good: fails.append((q, exp, r['id'], r['kind'], r['score']))
        ok_off = 0
        for q, r in zip(OFF_TOPIC, res[len(IN_SCOPE):]):
            good = r['kind'] == 'refuse'
            ok_off += good
            out.append({'q': q, 'expected': 'refuse', 'got': r['kind'] + ':' + r['id'], 'score': r['score'], 'ok': good, 'answer': r['text'][:160]})
            if not good: fails.append((q, 'refuse', r['id'], r['kind'], r['score']))
        os.makedirs(ROOT + '/test/out', exist_ok=True)
        summary = {'in_scope': len(IN_SCOPE), 'in_scope_ok': ok_in, 'in_scope_acc': round(ok_in / len(IN_SCOPE) * 100, 1),
                   'off_topic': len(OFF_TOPIC), 'off_topic_refused': ok_off, 'off_topic_acc': round(ok_off / len(OFF_TOPIC) * 100, 1), 'js_errors': errs}
        json.dump({'summary': summary, 'results': out}, open(ROOT + '/test/out/ai_results.json', 'w'), ensure_ascii=False, indent=1)
        print(json.dumps(summary, ensure_ascii=False))
        for f in fails: print('FAIL', f)
        await b.close()
asyncio.run(main())
