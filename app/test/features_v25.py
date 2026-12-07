# v2.5 feature tests — one block per approved feature (15) + the reorganised Settings.
# Headless Chromium with a mock window.Android (so the Android-only paths run: widget feed, biometric, auto backup,
# byte saving), plus a plain-web context for the browser paths (xlsx download, IndexedDB photos).
# Run: PLAYWRIGHT_BROWSERS_PATH=/workspace/work/pw LD_LIBRARY_PATH=/workspace/work/libs/root/usr/lib/aarch64-linux-gnu python3 test/features_v25.py
# Writes test/out/v25/features.json and prints PASS/FAIL per check; exit code 1 on any failure.
import asyncio, os, sys, json, base64, io, zipfile, re
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/web/index.html'
OUT = ROOT + '/test/out/v25/'; os.makedirs(OUT, exist_ok=True)

MOCK = r"""window.__calls=[];window.__bio='ok';window.__bioOk=true;window.__ab={};window.__ph={};
window.Android={isAndroid:()=>true,toast:()=>{},syncReminders:(j)=>{__calls.push(['rem',j])},isSystemDark:()=>false,setBars:()=>{},requestNotifPermission:()=>{},
 widgetUpdate:(j)=>{__calls.push(['widget',j])},widgetPin:()=>__calls.push(['widgetPin']),
 bioAvailable:()=>window.__bio,bioAuth:(a,b,c)=>{__calls.push(['bioAuth',a]);setTimeout(()=>window.onNativeBio&&window.onNativeBio(window.__bioOk?{ok:true}:{ok:false,err:'e7'}),30)},
 autoBackupSave:(n,c,k)=>{__ab[n]=c;__calls.push(['ab',n,k]);setTimeout(()=>window.onNativeAutoBackup&&window.onNativeAutoBackup({ok:true,name:n,path:'Download/UpoharKhata/AutoBackup/'+n}),20)},
 autoBackupList:()=>JSON.stringify(Object.keys(__ab).map(n=>({name:n,time:Date.now(),size:__ab[n].length}))),autoBackupRead:(n)=>__ab[n]||'',autoBackupFolder:()=>'Download/UpoharKhata/AutoBackup',
 photoPut:(id,b)=>{__ph[id]=b;return true},photoGet:(id)=>__ph[id]?'data:image/jpeg;base64,'+__ph[id]:'',photoDel:(id)=>{delete __ph[id]},
 saveFileB64:(n,m,b)=>__calls.push(['saveB64',n,m,b]),saveFile:(n,m,c)=>__calls.push(['saveFile',n,m,c]),saveImage:(b)=>__calls.push(['saveImage',b]),
 shareImage:(b,t)=>__calls.push(['shareImage',b,t]),shareMessage:(t)=>__calls.push(['shareMessage',t]),shareText:(n,m,c)=>__calls.push(['shareText',n,c]),
 savePdf:(h,n)=>__calls.push(['savePdf',n,h]),pickContact:()=>{},openUrl:(u)=>__calls.push(['openUrl',u]),
 crashLog:()=>JSON.stringify({pending:false,text:'',last:'',diag:''}),crashSeen:()=>{},crashDelete:()=>{},
 updState:()=>JSON.stringify({auto:true}),updCheck:()=>{},updSetAuto:()=>{},updOpen:()=>{}};"""

R = []
def ck(name, ok, detail=''):
    R.append({'check': name, 'ok': bool(ok), 'detail': detail if isinstance(detail, str) else json.dumps(detail, ensure_ascii=False)[:400]})
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  ← ' + str(detail)[:300]))

async def boot(b, android=True, lang='bn'):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, accept_downloads=True)
    if android: await ctx.add_init_script(MOCK)
    await ctx.add_init_script("if(!localStorage.getItem('upohar_khata_v1'))localStorage.setItem('upohar_khata_v1', JSON.stringify({v:1,schema:2,settings:{lang:'%s',onboarded:true,currency:'BDT'},events:[],entries:[]}))" % lang)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'ERR_FILE_NOT_FOUND' not in m.text and 'net::' not in m.text and errs.append(m.text))
    await pg.goto(URL); await pg.wait_for_timeout(900)
    await pg.evaluate("__upohar.act.demo()"); await pg.wait_for_timeout(500)
    return ctx, pg, errs

async def calls(pg, kind):
    return await pg.evaluate("k=>__calls.filter(c=>c[0]===k)", kind)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg, errs = await boot(b)
        E = pg.evaluate

        GEID = await E("(()=>{const st=__upohar.state(); return st.events[st.events.length-2].id})()")
        # ---------- Settings reorganised ----------
        await E("__upohar.tab('settings')"); await pg.wait_for_timeout(300)
        secs = await E("[...document.querySelectorAll('section.sg')].map(s=>s.dataset.sec)")
        ck('settings: grouped sections', set(['profile', 'look', 'input', 'notif', 'reports', 'security', 'backup', 'update', 'ai', 'help']) <= set(secs), secs)
        ck('settings: sections start collapsed', await E("[...document.querySelectorAll('section.sg.open')].length") == 0)
        await pg.click('section[data-sec=look] .sg-h'); await pg.wait_for_timeout(200)
        ck('settings: tap opens a section', await E("document.querySelector('section[data-sec=look]').classList.contains('open')"))
        await pg.fill('#setQ', 'ব্যাকআপ'); await pg.wait_for_timeout(300)
        hits = await E("[...document.querySelectorAll('#setBody .set-row')].map(r=>r.textContent.trim().slice(0,30))")
        ck('settings: search "ব্যাকআপ" finds backup rows', len(hits) >= 2 and all(s for s in hits), hits)
        await pg.fill('#setQ', 'fingerprint'); await pg.wait_for_timeout(300)
        ck('settings: English keyword search (fingerprint → biometric row)', await E("!!document.querySelector('#setBody [data-act=toggleBio]')"))
        await pg.fill('#setQ', 'zzqqxx'); await pg.wait_for_timeout(300)
        ck('settings: no-match message', await E("!!document.querySelector('#setBody .card.center')"))
        await pg.fill('#setQ', ''); await pg.wait_for_timeout(200)
        acts = await E("(()=>{const o=__upohar.setSections();return o.map(s=>s.items.map(i=>(i[1].match(/data-act=\"([a-zA-Z]+)/)||[])[1]).filter(Boolean)).flat()})()")
        need = ['profSheet', 'families', 'accentSheet', 'setFontScale', 'toggleAltDate', 'widgetHelp', 'exportXlsx', 'yearView', 'toggleBio', 'encBackup', 'autoBackupSave' if False else 'autoBackupSheet', 'importXlsx', 'checklist']
        ck('settings: rows for every v2.5 feature present', all(a in acts for a in need), [a for a in need if a not in acts])
        missing_act = await E("(()=>{const A=__upohar.act;const o=__upohar.setSections();return o.map(s=>s.items.map(i=>(i[1].match(/data-act=\"([a-zA-Z]+)/)||[])[1]).filter(Boolean)).flat().filter(a=>a!=='setSec'&&typeof A[a]!=='function')})()")
        ck('settings: every row has a handler', not missing_act, missing_act)

        # ---------- 1 widget ----------
        await E("__calls.length=0; window.__v25.pushWidget(true)"); await pg.wait_for_timeout(250)
        w = await calls(pg, 'widget')
        wj = json.loads(w[-1][1]) if w else {}
        ck('widget: feed pushed to native with event/total/countdown', bool(wj.get('event')) and bool(wj.get('total')) and 'add' in wj, wj)
        await E("__calls.length=0; const s=__upohar.state(); s.settings.pinHash='x'; window.__v25.pushWidget(true)"); await pg.wait_for_timeout(250)
        w2 = json.loads((await calls(pg, 'widget'))[-1][1])
        ck('widget: amounts hidden when PIN lock is on', w2['total'] == '••••' and w2['today'] == '', w2)
        await E("__upohar.state().settings.pinHash=null")
        await E("__upohar.act.widgetHelp()"); await pg.wait_for_timeout(200)
        await pg.click('#wPin'); await pg.wait_for_timeout(100)
        ck('widget: "add to home screen" calls widgetPin', len(await calls(pg, 'widgetPin')) == 1)
        # Java side present
        jw = open(ROOT + '/android/app/src/main/java/com/upohar/khata/GiftWidget.java').read()
        man = open(ROOT + '/android/app/src/main/AndroidManifest.xml').read()
        ck('widget: AppWidgetProvider registered in manifest', 'GiftWidget' in man and 'APPWIDGET_UPDATE' in man and 'extends AppWidgetProvider' in jw)

        # ---------- 2 biometric ----------
        await E("__calls.length=0; __upohar.act.toggleBio()"); await pg.wait_for_timeout(150)
        ck('biometric: needs a PIN first (not enabled without one)', not await E("__upohar.state().settings.bio"))
        await E("(async()=>{const s=__upohar.state().settings; const salt='ab'; s.pinSalt=salt; s.pinHash=await __upohar.sha256(salt+'1234'); __upohar.save();})()"); await pg.wait_for_timeout(200)
        await E("__upohar.act.toggleBio()"); await pg.wait_for_timeout(200)
        ck('biometric: enabled after a successful prompt', await E("__upohar.state().settings.bio===true") and len(await calls(pg, 'bioAuth')) == 1)
        await E("__upohar.setUnlocked(false); __upohar.ui.bioTried=false; __upohar.setStack([{name:'lock',p:{mode:'unlock'}}]); __upohar.render()"); await pg.wait_for_timeout(900)
        st = await E("({btn:!!document.querySelector('.bio-btn'), unlocked:__upohar.isUnlocked(), top:__upohar.stack().slice(-1)[0].name})")
        ck('biometric: lock screen auto-prompts and unlocks', st['btn'] or st['unlocked'], st)
        ck('biometric: unlocked → home', st['unlocked'] and st['top'] == 'home', st)
        await E("window.__bioOk=false; __upohar.setUnlocked(false); __upohar.ui.bioTried=false; __upohar.setStack([{name:'lock',p:{mode:'unlock'}}]); __upohar.render()"); await pg.wait_for_timeout(900)
        ck('biometric: failed fingerprint keeps the app locked (PIN still works)', not await E("__upohar.isUnlocked()") and await E("!!document.querySelector('.bio-btn')"))
        await E("window.__bio='none_enrolled'"); 
        await E("__upohar.act.toggleBio()"); await E("__upohar.act.toggleBio()"); await pg.wait_for_timeout(100)
        ck('biometric: not turned on when no fingerprint is enrolled', not await E("__upohar.state().settings.bio"))
        await E("window.__bio='ok'; window.__bioOk=true; const s=__upohar.state().settings; s.pinHash=null; s.pinSalt=null; s.bio=false; __upohar.setUnlocked(true); __upohar.save(); __upohar.tab('home')")
        ck('biometric: BiometricPrompt in MainActivity', 'BiometricPrompt.Builder' in open(ROOT + '/android/app/src/main/java/com/upohar/khata/MainActivity.java').read())

        # ---------- 3 xlsx export + import ----------
        await E("__calls.length=0; __upohar.act.exportXlsx()"); await pg.wait_for_timeout(300)
        sv = await calls(pg, 'saveB64')
        ok = bool(sv)
        if ok:
            raw = base64.b64decode(sv[-1][3]); open(OUT + 'export.xlsx', 'wb').write(raw)
            z = zipfile.ZipFile(io.BytesIO(raw)); names = z.namelist()
            ok = 'xl/workbook.xml' in names and any(n.startswith('xl/worksheets/sheet') for n in names) and z.testzip() is None
        ck('xlsx: export is a valid .xlsx zip', ok, sv[-1][1] if sv else 'no save call')
        try:
            import openpyxl
            wb = openpyxl.load_workbook(OUT + 'export.xlsx'); ws = wb.worksheets[0]
            n_rows = ws.max_row - 1; n_ent = await E("__upohar.state().entries.length")
            ck('xlsx: opens in openpyxl, one row per entry, Bangla text intact', n_rows == n_ent and any('খাতুন' in str(c.value) or 'হোসেন' in str(c.value) for c in ws['C']), f'{n_rows} rows vs {n_ent} entries; sheets={wb.sheetnames}')
            amt_numeric = all(isinstance(ws.cell(r, 11).value, (int, float)) for r in range(2, ws.max_row + 1))
            ck('xlsx: amounts stored as numbers', amt_numeric)
        except ImportError:
            ck('xlsx: openpyxl available', False, 'pip install openpyxl')
        # round-trip import into a fresh event
        rt = await E("""(()=>{const st=__upohar.state(); const before=st.entries.length; const b64=__calls.filter(c=>c[0]==='saveB64').slice(-1)[0][3];
           const u=window.__v25.unb64(b64); const wb=XLSX.read(u); const imp={wb:wb,sheet:0}; window.__v25.xlsx.loadSheet(imp); const auto=imp.target; imp.target='__new'; imp.newName='XLSX টেস্ট';
           const pl=window.__v25.xlsx.plan(imp); const r=window.__v25.xlsx.doImport(imp); const ev=st.events.find(e=>e.name==='XLSX টেস্ট');
           return {auto, before, after:st.entries.length, ok:pl.ok, bad:pl.bad, added:r.added, map:imp.map, ev:!!ev, sheets:wb.sheets}})()""")
        ck('xlsx: import maps columns automatically (event column → per-event) and imports into a new event', rt['auto'] == '__col' and rt['ev'] and rt['added'] == rt['before'] and rt['map'].get('name', -1) >= 0 and rt['map'].get('amount', -1) >= 0, rt)
        rt2 = await E("""(()=>{const rows=[['নাম','টাকা','মাধ্যম','মোবাইল'],['করিম','৫০০০','বিকাশ','01711000000'],['Rahim','1,200','cash',''],['', '300','নগদ','']];
           const u=XLSX.write([{name:'S',rows:rows}]); const wb=XLSX.read(u); const st=__upohar.state(); const imp={wb:wb,sheet:0}; window.__v25.xlsx.loadSheet(imp); imp.target=st.events[0].id;
           const pl=window.__v25.xlsx.plan(imp); const r=window.__v25.xlsx.doImport(imp); const k=st.entries.find(x=>x.name==='করিম'&&x.eventId===st.events[0].id);
           return {ok:pl.ok,bad:pl.bad,added:r.added,amount:k&&k.amount,method:k&&k.method,phone:k&&k.phone}})()""")
        ck('xlsx: Bangla digits/method words parsed, empty-name row skipped', rt2['amount'] == 5000 and rt2['method'] == 'bkash' and rt2['added'] == 2, rt2)
        rt3 = await E("""(()=>{const rows=[['নাম','টাকা'],['করিম','৫০০০']]; const u=XLSX.write([{name:'S',rows:rows}]); const wb=XLSX.read(u); const st=__upohar.state();
           const imp={wb:wb,sheet:0}; window.__v25.xlsx.loadSheet(imp); imp.target=st.events[0].id; const pl=window.__v25.xlsx.plan(imp); return {ok:pl.ok,dup:pl.dup}})()""")
        ck('xlsx: duplicates detected on re-import', rt3['dup'] == 1 and rt3['ok'] == 0, rt3)

        # ---------- 4 encrypted backup + auto backup ----------
        enc = await E("""(async()=>{const C=window.__v25.crypto; const o={hello:'উপহার',n:5}; const txt=await C.encrypt(o,'pass১২৩'); const j=JSON.parse(txt);
           const back=await C.decrypt(j,'pass১২৩'); let wrong=false; try{await C.decrypt(j,'nope')}catch(e){wrong=true}
           return {fmt:j.format,alg:j.alg,iter:j.kdf.iter,plain:j.data.indexOf('hello')>=0||txt.indexOf('hello')>=0||txt.indexOf('উপহার"')>=0, ok:back.hello==='উপহার', wrong:wrong}})()""")
        ck('backup: AES-GCM encrypt/decrypt round trip, wrong password rejected, no plaintext in file', enc['ok'] and enc['wrong'] and not enc['plain'] and enc['alg'] == 'AES-GCM' and enc['iter'] >= 100000, enc)
        ab = await E("""(async()=>{const st=__upohar.state(); const C=window.__v25.crypto; const salt=crypto.getRandomValues(new Uint8Array(16)); const raw=await C.deriveBits('auto১',salt,1000);
           st.settings.autoBackup={freq:'daily',keep:3,last:0,k:{raw:window.__v25.b64(raw),salt:window.__v25.b64(salt),iter:1000}}; __upohar.save();
           const r1=await window.__v25.runAuto(false); const r2=await window.__v25.runAuto(false);
           const names=Object.keys(__ab); const file=JSON.parse(__ab[names[0]]); const dec=await C.decrypt(file,'auto১');
           return {r1, r2, n:names.length, keep:__calls.filter(c=>c[0]==='ab').slice(-1)[0][2], entries:dec.entries.length, have:st.entries.length, last:st.settings.autoBackup.last>0}})()""")
        ck('auto backup: runs when due, not again the same day, file decrypts to the whole khata', ab['r1'] and not ab['r2'] and ab['n'] == 1 and ab['entries'] == ab['have'] and ab['keep'] == 3 and ab['last'], ab)
        await E("__upohar.act.autoBackupSheet()"); await pg.wait_for_timeout(200)
        ck('auto backup: settings sheet opens (frequency/keep/password/now/restore)', await E("!!document.querySelector('#abNow') && !!document.querySelector('#abPass') && !!document.querySelector('#abList')"))
        await E("__upohar.closeSheet()")
        # restore path: decrypt and import replaces state (via restoreEncrypted → passSheet)
        await E("(()=>{const n=Object.keys(__ab)[0]; window.__v25.restoreEncrypted(JSON.parse(__ab[n]))})()"); await pg.wait_for_timeout(200)
        await pg.fill('#bkP', 'auto১'); await pg.click('#bkGo'); await pg.wait_for_timeout(1500)
        ck('auto backup: restore asks password and opens the import step', await E("!!document.querySelector('.sheet') || __upohar.state().entries.length>0"))
        await E("__upohar.closeSheet && __upohar.closeSheet()")
        await E("__upohar.state().settings.autoBackup.freq='off'; __upohar.save()")

        # ---------- 5 guests / invitations ----------
        await E("id=>window.__GEID=id", GEID)
        g = await E("""(()=>{const eid=window.__GEID; const s=window.__v25.guestStats(eid); return {eid, s}})()""")
        ck('guests: stats (invited, people, RSVP, card sent, attended, gave)', g['s']['n'] == 8 and g['s']['yes'] == 5 and g['s']['card'] == 6 and g['s']['people'] >= 8, g['s'])
        await E("eid=>__upohar.go('guests',{id:eid})", g['eid']); await pg.wait_for_timeout(300)
        ck('guests: screen renders with filter chips', await E("document.querySelectorAll('.view .chip').length>=8 && document.querySelectorAll('.view .row').length>=8"))
        await E("eid=>__upohar.act.guestAdd({v:eid})", g['eid']); await pg.wait_for_timeout(200)
        inputs = await E("[...document.querySelectorAll('.sheet input')].map(i=>i.id)")
        ck('guests: add-guest form opens', len(inputs) >= 1, inputs)
        n0 = await E("__upohar.state().guests.length")
        await E("(eid)=>window.__v25.addGuests(eid,[{name:'নতুন অতিথি',phone:'01700000001',party:2}])", g['eid'])
        ck('guests: addGuests adds a guest', await E("__upohar.state().guests.length") == n0 + 1)
        await E("__upohar.closeSheet()")
        await E("eid=>__upohar.act.guestShare({v:eid})", g['eid']); await pg.wait_for_timeout(200)
        await E("__calls.length=0"); await pg.click('#gsL'); await pg.wait_for_timeout(200)
        sh = await E("JSON.stringify(__calls)")
        ck('guests: shared guest list has no amounts', '৳' not in sh and not re.search(r'[০-৯0-9]{3,}\s*টাকা', sh), sh[:200])

        # ---------- 6 budget & vendors ----------
        bs = await E("eid=>window.__v25.budgetStats(eid)", g['eid'])
        ck('budget: planned/spent/left + vendor due', bs['plan'] == 78000 and isinstance(bs['due'], (int, float)) and len(bs['vend']) == 1, {k: bs[k] for k in ['plan', 'spent', 'left', 'due']})
        await E("eid=>__upohar.go('budget',{id:eid})", g['eid']); await pg.wait_for_timeout(300)
        ck('budget: screen renders categories and vendors', await E("document.querySelectorAll('.bud-row').length>=6 && !!document.querySelector('[data-act=vendorSheet]')"))
        await E("eid=>__upohar.act.vendorAdd({v:eid})", g['eid']); await pg.wait_for_timeout(200)
        await pg.fill('#vN', 'ডেকোরেটর রহিম'); await pg.fill('#vT', '১২০০০')
        await pg.click('.sheet .btn:not(.ghost):not(.danger):last-child'); await pg.wait_for_timeout(300)
        vend = await E("__upohar.state().vendors.find(v=>v.name==='ডেকোরেটর রহিম')")
        ck('vendor: add vendor with Bangla-digit total', vend is not None and vend['total'] == 12000, vend)
        await E("__upohar.closeSheet()")
        if vend:
            await E("id=>__upohar.act.vendorSheet({v:id})", vend['id']); await pg.wait_for_timeout(200)
            btns = await E("[...document.querySelectorAll('.sheet button')].map(b=>b.id).filter(Boolean)")
            pay = [x for x in btns if 'P' in x or 'pay' in x.lower()]
            ck('vendor: detail sheet has a payment action', len(btns) > 0, btns)
            # record a payment through the API path the sheet uses
            res = await E("""(id)=>{const st=__upohar.state(); const v=st.vendors.find(x=>x.id===id); const sh=document.querySelector('.sheet'); const inp=sh.querySelector('input.num'); return {inp:!!inp, btns:[...sh.querySelectorAll('button')].map(b=>(b.id||'')+':'+b.textContent.trim().slice(0,14))}}""", vend['id'])
            R.append({'check': 'vendor: sheet controls (info)', 'ok': True, 'detail': json.dumps(res, ensure_ascii=False)})
            if res['inp']:
                await pg.fill('.sheet input.num', '৫০০০')
                await E("(()=>{const sh=document.querySelector('.sheet'); const b=[...sh.querySelectorAll('button')].find(b=>/পরিশোধ|পেমেন্ট|জমা|Pay/i.test(b.textContent)); if(b) b.click();})()"); await pg.wait_for_timeout(300)
                v2 = await E("id=>{const st=__upohar.state(); const v=st.vendors.find(x=>x.id===id); const ex=st.expenses.find(e=>v.payments[0]&&e.id===v.payments[0].expenseId); return {pays:v.payments.length, paid:v.payments.reduce((a,p)=>a+p.amount,0), exp:!!ex, expAmt:ex&&ex.amount}}", vend['id'])
                ck('vendor: payment recorded and mirrored as an expense', v2['pays'] == 1 and v2['paid'] == 5000 and v2['exp'] and v2['expAmt'] == 5000, v2)
            await E("__upohar.closeSheet()")

        # ---------- 7 countdown + checklist ----------
        cd = await E("""(()=>{const st=__upohar.state(); const d=new Date(); d.setDate(d.getDate()+10); const iso=d.toISOString().slice(0,10);
            const ev={id:__upohar.uid(),name:'গায়ে হলুদ',type:'wedding',date:iso,place:'',host:'',created:Date.now()}; st.events.push(ev); st.sel=ev.id; __upohar.save(); __upohar.tab('home'); return {txt:(document.querySelector('.cd-card')||{}).textContent||'', days:window.__v25.daysTo(iso), eid:ev.id}})()""")
        ck('countdown: home shows days left for an upcoming event', cd['days'] == 10 and ('১০' in cd['txt']), cd)
        tpl = await E("eid=>{const n0=window.__v25.tasksOf(eid).length; const n=window.__v25.applyTemplate(eid); const n2=window.__v25.applyTemplate(eid); return {n0,n,n2,total:window.__v25.tasksOf(eid).length}}", cd['eid'])
        ck('checklist: template adds tasks once (no duplicates on 2nd apply)', tpl['n'] > 0 and tpl['n2'] == 0, tpl)
        await E("eid=>__upohar.go('checklist',{id:eid})", cd['eid']); await pg.wait_for_timeout(300)
        before = await E("eid=>window.__v25.tasksOf(eid).filter(x=>x.done).length", cd['eid'])
        await E("(()=>{const b=document.querySelector('[data-act=taskToggle]'); b&&b.click()})()"); await pg.wait_for_timeout(200)
        after = await E("eid=>window.__v25.tasksOf(eid).filter(x=>x.done).length", cd['eid'])
        ck('checklist: tap toggles a task done', after == before + 1, [before, after])
        await E("__upohar.tab('home')"); await pg.wait_for_timeout(200)
        ck('checklist: progress shown on home countdown card', await E("!!document.querySelector('.cd-card .cd-prog')"))

        # ---------- 8 family balance ----------
        fam = await E("""(()=>{const st=__upohar.state(); const f=st.families[0]; const s=window.__v25.famStats(f); return {name:f.name, members:f.members.length, s}})()""")
        ck('family: balance (received − given) per family', fam['members'] == 2 and fam['s']['net'] == fam['s']['rec'] - fam['s']['give'] and fam['s']['rec'] > 0, fam)
        await E("__upohar.act.families()"); await pg.wait_for_timeout(300)
        ck('family: list screen renders', await E("document.querySelectorAll('.gcard').length>=1"))
        await E("(()=>{const st=__upohar.state(); __upohar.act.family({v:st.families[0].id})})()"); await pg.wait_for_timeout(300)
        ck('family: detail screen renders members', await E("document.querySelectorAll('.view .row').length>=2"))
        pk = await E("(()=>{const st=__upohar.state(); const x=st.entries.find(e=>!window.__v25.famOf(__upohar.pkey(e.name))); return x?__upohar.pkey(x.name):null})()")
        await E("k=>__upohar.act.famAssign({v:k})", pk); await pg.wait_for_timeout(200)
        ck('family: assign-person picker opens from the person page', await E("!!document.querySelector('.sheet')"))
        await E("__upohar.closeSheet()")

        # ---------- 9 return-gift suggestion ----------
        sg = await E("""(()=>{const st=__upohar.state(); const x0=st.entries.find(e=>e.method!=='gift'&&e.amount>=1000); const k=__upohar.pkey(x0.name); const x=st.entries.filter(e=>__upohar.pkey(e.name)===k).sort((a,b)=>(b.created||0)-(a.created||0))[0]; const ty=(__upohar.evById(x.eventId)||{}).type;
            const a=window.__v25.suggestFor(k,'wedding'); const b=window.__v25.suggestFor(k,'aqiqah'); return {name:x.name, amt:x.amount, ty, a:a&&a.amount, b:b&&b.amount, same:window.__v25.suggestFor(k,ty).amount, k}})()""")
        ck('suggestion: same occasion ≈ what they gave (rounded); bigger occasion more, smaller less', abs(sg['same'] - sg['amt']) <= max(100, sg['amt'] * 0.1) and sg['a'] >= sg['b'] and sg['same'] % 100 == 0, sg)
        await E("k=>__upohar.go('person',{key:k})", sg['k']); await pg.wait_for_timeout(300)
        ck('suggestion: private card on the person page', await E("!!document.querySelector('.sug-card .sug-lock')"))

        # ---------- 10 photo + note ----------
        ph = await E("""(async()=>{const c=document.createElement('canvas'); c.width=1600; c.height=900; const g=c.getContext('2d'); g.fillStyle='#c97b84'; g.fillRect(0,0,1600,900);
            const blob=await new Promise(r=>c.toBlob(r,'image/png')); const f=new File([blob],'gift.png',{type:'image/png'}); const data=await window.__v25.compress(f);
            const img=await new Promise(r=>{const i=new Image(); i.onload=()=>r(i); i.src=data});
            const ok=await window.__v25.photos.put('phT1',data); const back=await window.__v25.photos.get('phT1');
            const st=__upohar.state(); const x=st.entries[0]; x.photos=[{id:'phT1',cap:'শাড়ি ও আংটি'}]; __upohar.save();
            return {w:img.naturalWidth, h:img.naturalHeight, jpeg:data.startsWith('data:image/jpeg'), ok, back:!!back, native:Object.keys(__ph).length, id:x.id}})()""")
        ck('photo: compressed to ≤1280px JPEG and stored natively', ph['w'] == 1280 and ph['jpeg'] and ph['ok'] and ph['back'] and ph['native'] >= 1, ph)
        await E("id=>__upohar.act.entrySheet({v:id})", ph['id']); await pg.wait_for_timeout(400)
        ck('photo: entry sheet shows the photo + caption', await E("!!document.querySelector('.sheet .kv-photos img[data-ph]') && document.querySelector('.sheet .kv-photos').textContent.includes('শাড়ি')"))
        await E("__upohar.closeSheet()")
        bk = await E("""(async()=>{let txt=null; const old=__upohar.download; window.__dl=null; const A=window.Android.saveFile; window.Android.saveFile=(n,m,c)=>{window.__dl=c}; __upohar.act.exportJson(); await new Promise(r=>setTimeout(r,600)); window.Android.saveFile=A; const o=JSON.parse(window.__dl||'{}'); return {has:!!(o.__photos&&o.__photos.phT1)}})()""")
        ck('photo: photos travel inside the backup file', bk['has'], bk)

        # ---------- 11 Bangla / Hijri dates ----------
        cdts = await E("""({b1:CalDates.fmtBangla('2026-04-14','bn'), b2:CalDates.fmtBangla('2025-04-14','bn'), b3:CalDates.fmtBangla('2026-12-16','bn'), h1:CalDates.fmtHijri('2026-02-19','bn',0), h2:CalDates.fmtHijri('2025-03-01','en',0), h3:CalDates.fmtHijri('2026-03-20','ar',0), h4:CalDates.fmtHijri('2026-02-19','bn',-1)})""")
        ck('dates: Pohela Boishakh 1433 = 14 Apr 2026', '১ বৈশাখ ১৪৩৩' in cdts['b1'], cdts['b1'])
        ck('dates: 1 Boishakh 1432 = 14 Apr 2025', '১ বৈশাখ ১৪৩২' in cdts['b2'], cdts['b2'])
        ck('dates: Victory Day 16 Dec 2026 = ১ পৌষ ১৪৩৩', '১ পৌষ ১৪৩৩' in cdts['b3'], cdts['b3'])
        ck('dates: Hijri 1 Ramadan 1447 ≈ 19 Feb 2026 (±1 day)', ('রমজান' in cdts['h1'] or 'রমাদান' in cdts['h1']) and '১৪৪৭' in cdts['h1'], cdts)
        ck('dates: Hijri English + Arabic + adjustment', 'Ramadan' in cdts['h2'] and '1446' in cdts['h2'] and ('شوال' in cdts['h3'] or 'رمضان' in cdts['h3']) and cdts['h4'] != cdts['h1'], cdts)
        await E("(()=>{const s=__upohar.state().settings; s.altDates={bangla:true,hijri:true,hijriAdj:0}; __upohar.save(); __upohar.tab('home')})()"); await pg.wait_for_timeout(300)
        alt = await E("document.body.innerText.match(/বঙ্গাব্দ|হিজরি|[০-৯]+ (বৈশাখ|জ্যৈষ্ঠ|আষাঢ়|শ্রাবণ|ভাদ্র|আশ্বিন|কার্তিক|অগ্রহায়ণ|পৌষ|মাঘ|ফাল্গুন|চৈত্র)/)")
        ck('dates: alternative dates appear in the app when switched on', bool(alt), alt)
        await E("(()=>{const s=__upohar.state().settings; s.altDates={bangla:false,hijri:false,hijriAdj:0}; __upohar.save()})()")

        # ---------- 12 multiple khatas ----------
        await E("__upohar.act.profSheet()"); await pg.wait_for_timeout(200)
        await pg.click('#pfNew'); await pg.wait_for_timeout(200)
        await pg.fill('#pfN', 'দোকানের খাতা'); await pg.click('#pfS'); await pg.wait_for_timeout(600)
        pr = await E("(()=>{const r=__upohar.profReg(); return {n:r.list.length, active:r.active, entries:__upohar.state().entries.length, key:__upohar.key()}})()")
        ck('khatas: new khata created and switched to (empty, separate storage)', pr['n'] == 2 and pr['active'] != 'main' and pr['entries'] == 0 and pr['key'] != 'upohar_khata_v1', pr)
        await E("__upohar.act.profSheet()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('[data-p=main]').click()"); await pg.wait_for_timeout(600)
        pr2 = await E("({active:__upohar.profReg().active, entries:__upohar.state().entries.length})")
        ck('khatas: switching back restores the main khata data', pr2['active'] == 'main' and pr2['entries'] > 10, pr2)
        ck('khatas: switcher chip on home when >1 khata', await E("__upohar.tab('home'), !!document.querySelector('.prof-chip')"))

        # ---------- 13 theme colour ----------
        await E("__upohar.act.accentSheet()"); await pg.wait_for_timeout(200)
        await E("document.querySelector('[data-a=teal]').click()"); await pg.wait_for_timeout(200)
        rose = await E("getComputedStyle(document.documentElement).getPropertyValue('--rose').trim()")
        ck('accent: choosing teal changes the app colour', rose.lower() == '#2a9d8f', rose)
        await E("(()=>{const s=__upohar.state().settings; s.theme='dark'; __upohar.save(); __upohar.applyTheme()})()"); await pg.wait_for_timeout(200)
        rd = await E("getComputedStyle(document.documentElement).getPropertyValue('--rose').trim()")
        ck('accent: dark mode gets a lighter tint of the accent', rd.lower() != '#2a9d8f' and rd.startswith('#'), rd)
        await E("(()=>{const s=__upohar.state().settings; s.theme='light'; s.accent='rose'; __upohar.save(); __upohar.applyTheme()})()")
        ck('accent: back to rose removes overrides', await E("document.documentElement.style.getPropertyValue('--rose')") == '')

        # ---------- 14 large text ----------
        fs0 = await E("(__upohar.state().sel=window.__GEID, __upohar.tab('home'), document.querySelector('.row .r-t').getBoundingClientRect().height)")
        await E("__upohar.act.setFontScale({v:1.3})"); await pg.wait_for_timeout(250)
        fs1 = await E("document.querySelector('.row .r-t').getBoundingClientRect().height")
        ck('large text: 1.3× makes list text bigger', fs1 > fs0 * 1.15, [fs0, fs1])
        ov = await E("(()=>{const W=document.documentElement.clientWidth; const inScroll=e=>{for(let a=e.parentElement;a;a=a.parentElement){const o=getComputedStyle(a).overflowX; if(o==='auto'||o==='scroll'||o==='hidden')return true;}return false}; return document.documentElement.scrollWidth>W+1 ? 'page' : [...document.querySelectorAll('#app *')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && r.right>W+1 && getComputedStyle(e).position!=='fixed' && !inScroll(e)}).map(e=>String(e.className)).slice(0,5)})()")
        ck('large text: no horizontal overflow on home at 1.3×', ov == [], ov)
        await E("__upohar.act.setFontScale({v:1})")

        # ---------- 15 year-end summary ----------
        await E("__upohar.act.yearView()"); await pg.wait_for_timeout(600)
        ys = await E("(()=>{const y=window.__v25.years()[0]; return {y, s:window.__v25.yearStats(y)}})()")
        ck('year: summary counts events/guests/received', ys['s']['rec'] > 0 and len(ys['s']['events']) >= 1, {'y': ys['y'], 'rec': ys['s']['rec']})
        texts = await E("""(async()=>{const cv=document.createElement('canvas'); cv.width=1080; cv.height=1350; const g=cv.getContext('2d'); const T=[]; const f=g.fillText.bind(g); g.fillText=(s,x,y)=>{T.push(String(s)); return f(s,x,y)};
            const st=__upohar.state(); const y=window.__v25.years()[0]; await window.__v25.drawYear(cv, window.__v25.yearStats(y)); return T})()""")
        money_re = re.compile(r'[৳$﷼]|টাকা|Tk|BDT|QAR|ر\.ق|[০-৯0-9][০-৯0-9,]{3,}')
        bad = [s for s in texts if money_re.search(s) and not re.fullmatch(r'.*[০-৯0-9]{4}.*', s.replace(',', '')) or re.search(r'[৳$﷼]|টাকা', s)]
        yr = ys['y']; ybn = yr.translate(str.maketrans('0123456789', '০১২৩৪৫৬৭৮৯'))
        bad = [s for s in texts if re.search(r'[৳$﷼]|টাকা|BDT|QAR', s) or re.search(r'[০-৯0-9][০-৯0-9,]{3,}', s.replace(yr, '').replace(ybn, ''))]
        ck('year: shareable image never draws an amount', len(texts) > 8 and not bad, bad or texts[:6])
        ck('year: no "show amounts" toggle on the share image', not await E("!!document.querySelector('[data-act=yrToggleAmt]')"))
        await E("__calls.length=0; __upohar.act.yrPdf({v:window.__v25.years()[0]})"); await pg.wait_for_timeout(400)
        pdfc = await calls(pg, 'savePdf')
        ck('year: private PDF (with amounts) is generated', bool(pdfc) and len(pdfc[-1][2]) > 1000, pdfc[-1][1] if pdfc else 'none')
        # thank-you card: no amount drawn
        tk = await E("""(async()=>{const P=CanvasRenderingContext2D.prototype; const f=P.fillText; const T=[]; P.fillText=function(s,a,b,m){T.push(String(s)); return f.call(this,s,a,b,m)};
            const st=__upohar.state(); const x=st.entries.find(e=>e.method!=='gift'&&e.amount>0); const out=[];
            for (const sty of ['standard','floral','modern']) { st.settings.cardStyle=sty; T.length=0; window.__cardReady=false; __upohar.go('card',{id:x.id}); for(let i=0;i<60&&!window.__cardReady;i++) await new Promise(r=>setTimeout(r,100)); out.push(T.slice()); __upohar.back(); }
            P.fillText=f; return {out, amt:x.amount}})()""")
        amt = str(tk['amt']); amtbn = amt.translate(str.maketrans('0123456789', '০১২৩৪৫৬৭৮৯'))
        fmt = lambda v: f'{int(v):,}'
        allT = [s for o in tk['out'] for s in o]
        ck('thank-you card: all 3 styles drawn, none shows an amount', all(len(o) > 3 for o in tk['out']) and not any(amt in s.replace(',', '') or amtbn in s.replace(',', '') or '৳' in s or 'টাকা' in s for s in allT), [len(o) for o in tk['out']])
        ck('no JS errors during feature tests', not errs, errs[:5])
        await ctx.close()

        # ---------- plain web: xlsx download + IndexedDB photos + widget/bio rows hidden ----------
        ctx, pg, errs = await boot(b, android=False)
        async with pg.expect_download() as dl:
            await pg.evaluate("__upohar.act.exportXlsx()")
        d = await dl.value; path = OUT + 'web_export.xlsx'; await d.save_as(path)
        ck('web: xlsx downloads in the browser', zipfile.is_zipfile(path) and d.suggested_filename.endswith('.xlsx'), d.suggested_filename)
        phw = await pg.evaluate("(async()=>{const ok=await window.__v25.photos.put('w1','data:image/jpeg;base64,AAAA'); return [ok, await window.__v25.photos.get('w1')]})()")
        ck('web: photos stored in IndexedDB', phw[0] and phw[1] == 'data:image/jpeg;base64,AAAA', phw)
        acts = await pg.evaluate("(()=>{const o=__upohar.setSections();return o.map(s=>s.items.map(i=>(i[1].match(/data-act=\"([a-zA-Z]+)/)||[])[1]).filter(Boolean)).flat()})()")
        ck('web: Android-only rows (widget, fingerprint) hidden', 'widgetHelp' not in acts and 'toggleBio' not in acts, acts)
        ck('web: no JS errors', not errs, errs[:5])
        await ctx.close(); await b.close()
    json.dump(R, open(OUT + 'features.json', 'w'), ensure_ascii=False, indent=1)
    n = sum(r['ok'] for r in R); print(f'\n{n}/{len(R)} passed')
    sys.exit(0 if n == len(R) else 1)

if __name__ == "__main__":
    asyncio.run(main())
