# v2.5 screenshot + layout sweep: every v2.5 screen/sheet in bn, en, ar (RTL), bn dark, ar dark and bn large text (1.3×).
# Checks per screen: page-level horizontal overflow, elements sticking out of the viewport (outside scroll containers),
# text clipped inside buttons/rows/chips, raw i18n keys on screen, Bangla glyphs not in Tiro Bangla, RTL direction, JS errors.
# Screens -> test/out/v25/shots/<mode>_<screen>.png, results -> test/out/v25/shots.json
# Run: PLAYWRIGHT_BROWSERS_PATH=/workspace/work/pw LD_LIBRARY_PATH=/workspace/work/libs/root/usr/lib/aarch64-linux-gnu python3 test/shots_v25.py [mode ...]
import asyncio, os, sys, json
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from features_v25 import MOCK
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/web/index.html'
OUT = ROOT + '/test/out/v25/shots/'; os.makedirs(OUT, exist_ok=True)
MODES = {'bn': ('bn', 'light', 1), 'en': ('en', 'light', 1), 'ar': ('ar', 'light', 1), 'bn-dark': ('bn', 'dark', 1), 'ar-dark': ('ar', 'dark', 1), 'bn-large': ('bn', 'light', 1.3)}

CHECK = r"""(mode)=>{
 const W=document.documentElement.clientWidth, out={};
 const vis=e=>{const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'};
 const inScroll=e=>{for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement){const o=getComputedStyle(a).overflowX; if(o==='auto'||o==='scroll'||o==='hidden'||o==='clip')return true;}return false};
 const fixedAnc=e=>{for(let a=e;a&&a!==document.body;a=a.parentElement){if(getComputedStyle(a).position==='fixed')return a}return null};
 out.pageOverflow=document.documentElement.scrollWidth>W+1;
 const roots=[...document.querySelectorAll('#app .view, .scrim .sheet')].filter(vis);
 const stick=[];
 roots.forEach(R=>R.querySelectorAll('*').forEach(e=>{ if(!vis(e)||inScroll(e)) return; const r=e.getBoundingClientRect(); if(r.right>W+1||r.left<-1) stick.push((e.className&&e.className.baseVal!==undefined?'svg':e.className)+'@'+Math.round(r.left)+'..'+Math.round(r.right)); }));
 out.sticking=stick.slice(0,6);
 const clip=[];
 roots.forEach(R=>R.querySelectorAll('button, .chip, .r-t, .r-s, .s-t, h1, h2, h3, h4, .tag, .pill, small, b, label span').forEach(e=>{ if(!vis(e)) return; const cs=getComputedStyle(e);
   if(cs.textOverflow==='ellipsis') return; if(e.scrollWidth>e.clientWidth+2 && (cs.overflowX==='hidden'||cs.overflow==='hidden') && e.clientWidth>0) clip.push((e.textContent||'').trim().slice(0,30)); }));
 out.clipped=clip.slice(0,6);
 const txt=roots.map(r=>r.innerText).join('\n');
 const K=window.I18N.bn; out.rawKeys=[...new Set((txt.match(/\b[a-z]+[A-Z_][A-Za-z0-9_]*\b/g)||[]).filter(w=>w in K || /^(ck|rs|xf|ac|m|e|t|st|th|ps)_[a-z]/.test(w)))].slice(0,6);
 const bad=[]; roots.forEach(R=>R.querySelectorAll('*').forEach(e=>{ if(!vis(e)) return; const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(''); if(!/[\u0980-\u09FF]/.test(own)) return; const ff=getComputedStyle(e).fontFamily; if(!/Tiro Bangla/.test(ff)) bad.push(ff.slice(0,40)+':'+own.trim().slice(0,12)); }));
 out.nonTiroBangla=bad.slice(0,4);
 out.dir=document.documentElement.dir;
 return out;}"""

SCREENS = [
 ('home', "__upohar.state().sel=window.__W; __upohar.tab('home')"),
 ('settings', "__upohar.tab('settings')"),
 ('settings_open', "__upohar.ui.setOpen={profile:1,look:1,input:1,notif:1,reports:1,security:1,backup:1,update:1,ai:1,help:1}; __upohar.tab('settings')"),
 ('settings_search', "__upohar.ui.setOpen={}; __upohar.ui.setQ='backup'; __upohar.tab('settings')"),
 ('guests', "__upohar.ui.setQ=''; __upohar.go('guests',{id:window.__W})"),
 ('guest_form', "__upohar.act.guestAdd({v:window.__W})"),
 ('budget', "__upohar.closeSheet(); __upohar.go('budget',{id:window.__W})"),
 ('vendor', "__upohar.act.vendorSheet({v:__upohar.state().vendors[0].id})"),
 ('checklist', "__upohar.closeSheet(); __upohar.go('checklist',{id:window.__W})"),
 ('families', "__upohar.act.families()"),
 ('family', "__upohar.act.family({v:__upohar.state().families[0].id})"),
 ('person', "__upohar.go('person',{key:__upohar.pkey(__upohar.state().entries.find(e=>e.method!=='gift'&&e.amount>=2000).name)})"),
 ('year', "__upohar.act.yearView()"),
 ('entry_photo', "__upohar.tab('home'); __upohar.act.entrySheet({v:__upohar.state().entries[0].id})"),
 ('entry_form_photo', "__upohar.closeSheet(); __upohar.ui.draft=null; __upohar.act.entrySheet({v:__upohar.state().entries[0].id}); document.querySelector('.sheet [data-x=edit]').click()"),
 ('accent', "__upohar.closeSheet(); __upohar.tab('settings'); __upohar.act.accentSheet()"),
 ('khatas', "__upohar.closeSheet(); __upohar.act.profSheet()"),
 ('autobackup', "__upohar.closeSheet(); __upohar.act.autoBackupSheet()"),
 ('enc_backup', "__upohar.closeSheet(); __upohar.act.encBackup()"),
 ('xlsx_import', "__upohar.closeSheet(); (()=>{const rows=[['নাম','টাকা','মাধ্যম','মোবাইল','সম্পর্ক'],['করিম','৫০০০','বিকাশ','01711000000','মামা'],['Rahim','1200','cash','','friend']]; window.__v25.xlsxImport(XLSX.write([{name:'S',rows}]),'list.xlsx')})()"),
 ('widget_help', "__upohar.closeSheet(); __upohar.act.widgetHelp()"),
 ('lock_bio', "__upohar.closeSheet(); window.__bioOk=false; const s=__upohar.state().settings; s.pinSalt='ab'; s.pinHash='x'; s.bio=true; __upohar.setUnlocked(false); __upohar.ui.bioTried=true; __upohar.setStack([{name:'lock',p:{mode:'unlock'}}]); __upohar.render()"),
 ('stats', "const s=__upohar.state().settings; s.pinHash=null; s.bio=false; __upohar.setUnlocked(true); __upohar.tab('stats')"),
 ('ai', "__upohar.go('ai')"),
]

async def run_mode(b, mode, res):
    lang, theme, fs = MODES[mode]
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    await ctx.add_init_script(MOCK)
    await ctx.add_init_script("localStorage.setItem('upohar_khata_v1', JSON.stringify({v:1,schema:2,settings:{lang:'%s',onboarded:true,currency:'BDT',theme:'%s',fontScale:%s},events:[],entries:[]}))" % (lang, theme, fs))
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(900)
    await pg.evaluate("""(()=>{__upohar.act.demo(); const st=__upohar.state(); window.__W=st.events[st.events.length-2].id; const d=new Date(); d.setDate(d.getDate()+12); __upohar.evById(window.__W).date=d.toISOString().slice(0,10);
       st.settings.altDates={bangla:true,hijri:true,hijriAdj:0}; const s2=__upohar.profReg(); localStorage.setItem('upohar_profiles', JSON.stringify({list:[{id:'main',name:''},{id:'p2',name:'দোকানের খাতা'}],active:'main'}));
       const c=document.createElement('canvas'); c.width=320; c.height=240; const g=c.getContext('2d'); g.fillStyle='#e8b4bc'; g.fillRect(0,0,320,240); g.fillStyle='#fff'; g.font='60px serif'; g.fillText('🎁',120,140);
       window.__ph['phS']=c.toDataURL('image/jpeg').split(',')[1]; st.entries[0].photos=[{id:'phS',cap:'সোনার আংটি'}]; __upohar.save();})()""")
    await pg.wait_for_timeout(400)
    for name, js in SCREENS:
        try:
            await pg.evaluate("()=>{" + js + "}"); await pg.wait_for_timeout(650)
            r = await pg.evaluate(CHECK, mode)
        except Exception as e:
            r = {'error': str(e)[:200]}
        await pg.screenshot(path=f'{OUT}{mode}_{name}.png')
        ok = not r.get('error') and not r.get('pageOverflow') and not r.get('sticking') and not r.get('clipped') and not r.get('rawKeys') and not r.get('nonTiroBangla') and (r.get('dir') == ('rtl' if lang == 'ar' else 'ltr'))
        res.append({'mode': mode, 'screen': name, 'ok': ok, **r})
        if not ok: print('FAIL', mode, name, json.dumps(r, ensure_ascii=False)[:400])
    res.append({'mode': mode, 'screen': 'js_errors', 'ok': not errs, 'errors': errs[:5]})
    if errs: print('JSERR', mode, errs[:3])
    await ctx.close()

async def main():
    modes = sys.argv[1:] or list(MODES)
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for m in modes: await run_mode(b, m, res)
        await b.close()
    prev = []
    fn = OUT + '../shots.json'
    if os.path.exists(fn) and sys.argv[1:]: prev = [r for r in json.load(open(fn)) if r['mode'] not in modes]
    json.dump(prev + res, open(fn, 'w'), ensure_ascii=False, indent=1)
    n = sum(r['ok'] for r in res); print(f'{n}/{len(res)} ok for {modes}')

asyncio.run(main())
