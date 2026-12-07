"""Runs the v2.5 খাতা AI eval set (test/ai_eval_v25.py) inside the real app with the demo khata loaded.
Usage: python3 test/ai_eval_run.py [web_dir] [out.json]   (default: app/web) — prints accuracy, writes JSON.
Also checks that no eval question is word-for-word (after the engine's normalisation) a KB paraphrase."""
import asyncio, os, sys, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'test'))
import importlib; _m = importlib.import_module(os.environ.get('AI_EVAL', 'ai_eval_v25')); EVAL, OFF = _m.EVAL, _m.OFF
WEB = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, 'web')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'test/out/ai_eval_v25.json')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + WEB + '/index.html'); await pg.wait_for_timeout(500)
        await pg.click('.onb-skip'); await pg.wait_for_timeout(200); await pg.click('[data-act=langDone]'); await pg.wait_for_timeout(200)
        await pg.click('.empty [data-act=demo]'); await pg.wait_for_timeout(400)
        qs = [q for q, _ in EVAL] + OFF
        res = await pg.evaluate("qs => qs.map(q => { let r; try { r = __aiAsk(q); } catch (e) { r = {kind:'error', id:'error:'+e, text:''}; } return {kind: r.kind, id: r.id, lang: r.lang, score: r.score || null, text: (r.text||'').slice(0,140)}; })", qs)
        overlap = await pg.evaluate("""qs => { if (!window.KhataAI || !KhataAI.paraphraseSet) return -1; const S = KhataAI.paraphraseSet(); return qs.filter(q => S.has(KhataAI.norm(q))); }""", [q for q, _ in EVAL])
        info = await pg.evaluate("() => window.KhataAI ? (KhataAI.stats ? KhataAI.stats() : {entries: KhataAI.size}) : null")
        ok = 0; rows = []; miss = []
        for (q, exp), r in zip(EVAL, res[:len(EVAL)]):
            good = r['id'] in exp if isinstance(exp, tuple) else r['id'] == exp; ok += good
            rows.append({'q': q, 'expected': list(exp) if isinstance(exp, tuple) else exp, 'got': r['id'], 'kind': r['kind'], 'score': r['score'], 'ok': good, 'answer': r['text']})
            if not good: miss.append((q, exp, r['kind'] + ':' + str(r['id']), r['score']))
        oo = 0
        for q, r in zip(OFF, res[len(EVAL):]):
            good = r['kind'] == 'refuse'; oo += good
            rows.append({'q': q, 'expected': 'refuse', 'got': r['kind'] + ':' + str(r['id']), 'ok': good})
            if not good: miss.append((q, 'refuse', r['kind'] + ':' + str(r['id']), r['score']))
        tot = len(EVAL) + len(OFF)
        summary = {'web': WEB, 'in_scope': len(EVAL), 'in_scope_ok': ok, 'in_scope_acc': round(ok / len(EVAL) * 100, 1), 'off_topic': len(OFF), 'off_topic_refused': oo,
                   'off_topic_acc': round(oo / len(OFF) * 100, 1), 'overall_acc': round((ok + oo) / tot * 100, 1), 'total_queries': tot, 'kb_overlap': overlap, 'engine': info, 'js_errors': errs}
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        json.dump({'summary': summary, 'results': rows}, open(OUT, 'w'), ensure_ascii=False, indent=1)
        print(json.dumps(summary, ensure_ascii=False))
        if '-v' in sys.argv:
            for m in miss: print('MISS', m)
        await b.close()
asyncio.run(main())
