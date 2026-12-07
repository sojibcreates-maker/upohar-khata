/* Thank-you card renderer (canvas → PNG). Never draws an amount. */
(function () {
  const W = 1080, H = 1350;
  const imgCache = {};
  function svgImg(key, svg) {
    if (imgCache[key]) return Promise.resolve(imgCache[key]);
    return new Promise(function (res) {
      const im = new Image();
      if (svg.indexOf('xmlns') < 0) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      im.onload = function () { imgCache[key] = im; res(im); };
      im.onerror = function () { res(null); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  function fam(lang) {
    if (lang === 'bn') return '"Tiro Bangla", "Poppins", serif';
    if (lang === 'ar') return '"Noto Naskh Arabic", "Poppins", sans-serif';
    return '"Poppins", "Tiro Bangla", sans-serif';
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/); const lines = []; let cur = '';
    words.forEach(function (w) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  let curLang = 'bn';
  function wt(w) { return curLang === 'bn' ? 400 : w; }
  function fitFont(ctx, text, weight, size, family, maxW) {
    weight = wt(weight); if (curLang === 'bn') size = Math.round(size * 1.06);
    let s = size;
    do { ctx.font = weight + ' ' + s + 'px ' + family; s -= 2; } while (ctx.measureText(text).width > maxW && s > 20);
  }
  function para(ctx, text, cx, y, maxW, lh) {
    const lines = wrap(ctx, text, maxW);
    lines.forEach(function (l, i) { ctx.fillText(l, cx, y + i * lh); });
    return y + lines.length * lh;
  }

  window.drawThankCard = async function (canvas, o) {
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    curLang = o.lang; const F = fam(o.lang); const AZ = o.lang === 'ar' ? 1.2 : 1;
    try {
      await Promise.all([
        document.fonts.load('400 40px "Tiro Bangla"'),
        document.fonts.load('700 40px "Poppins"'), document.fonts.load('500 40px "Poppins"'),
        document.fonts.load('700 40px "Noto Naskh Arabic"'), document.fonts.load('400 40px "Noto Naskh Arabic"')
      ]);
    } catch (e) {}
    const gift = await svgImg('gift', giftSVG());
    const flo = await svgImg('flo', floralSVG('#C97B84'));
    const floW = await svgImg('floW', floralSVG('#FFFFFF'));
    ctx.direction = o.lang === 'ar' ? 'rtl' : 'ltr';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const cx = W / 2;
    const ink = '#1A1A1A', ink2 = '#5E5658', rose = '#C97B84', roseD = '#B0636D';
    const st = o.style || 'standard';

    if (st === 'standard') {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FBEFF0'; rr(ctx, 36, 36, W - 72, H - 72, 48); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; rr(ctx, 60, 60, W - 120, H - 120, 40); ctx.fill();
      ctx.strokeStyle = '#E3A3AA'; ctx.lineWidth = 3; rr(ctx, 84, 84, W - 168, H - 168, 32); ctx.stroke();
      if (gift) ctx.drawImage(gift, cx - 150, 120, 300, 300);
      ctx.fillStyle = rose; fitFont(ctx, o.t.cardTitle, 700, 104, F, W - 260); ctx.fillText(o.t.cardTitle, cx, 530);
      if (flo) ctx.drawImage(flo, cx - 120, 560, 240, 80);
      ctx.fillStyle = ink; fitFont(ctx, o.dear, 700, 54, F, W - 260); ctx.fillText(o.dear, cx, 720);
      ctx.fillStyle = ink2; ctx.font = wt(400) + ' ' + Math.round(38 * AZ) + 'px ' + F;
      let y = para(ctx, o.msg, cx, 800, W - 300, 62 * AZ);
      y = Math.max(y + 40, 1080);
      ctx.fillStyle = roseD; fitFont(ctx, o.event, 700, 42, F, W - 280); ctx.fillText(o.event, cx, y);
      ctx.fillStyle = '#9A9194'; ctx.font = wt(500) + ' 32px ' + F; ctx.fillText(o.date, cx, y + 52);
      if (o.host) { ctx.fillStyle = ink2; ctx.font = wt(500) + ' 32px ' + F; ctx.fillText(o.from + ' — ' + o.host, cx, y + 112); }
    } else if (st === 'floral') {
      ctx.fillStyle = '#FBEFF0'; ctx.fillRect(0, 0, W, H);
      // corner sprigs
      if (flo) {
        [[0, 0, 0.3], [W, 0, Math.PI - 0.3], [0, H, -0.3], [W, H, Math.PI + 0.3]].forEach(function (c) {
          ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(c[2]); ctx.globalAlpha = .9; ctx.drawImage(flo, c[0] ? -40 : 40, c[1] ? -120 : 30, 420, 140); ctx.restore();
        });
      }
      ctx.fillStyle = '#FFFFFF'; ctx.shadowColor = 'rgba(170,105,113,.18)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 16;
      rr(ctx, 110, 150, W - 220, H - 300, 60); ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#F0D2D5'; ctx.lineWidth = 2; rr(ctx, 134, 174, W - 268, H - 348, 46); ctx.stroke();
      if (gift) ctx.drawImage(gift, cx - 110, 200, 220, 220);
      ctx.fillStyle = rose; fitFont(ctx, o.t.cardTitle, 700, 96, F, W - 320); ctx.fillText(o.t.cardTitle, cx, 510);
      ctx.fillStyle = ink; fitFont(ctx, o.dear, 600, 50, F, W - 320); ctx.fillText(o.dear, cx, 600);
      ctx.fillStyle = ink2; ctx.font = wt(400) + ' ' + Math.round(36 * AZ) + 'px ' + F;
      let y = para(ctx, o.msg, cx, 680, W - 360, 58 * AZ);
      if (flo) ctx.drawImage(flo, cx - 100, Math.max(y, 940) - 10, 200, 66);
      y = Math.max(y + 110, 1040);
      ctx.fillStyle = roseD; fitFont(ctx, o.event, 700, 40, F, W - 340); ctx.fillText(o.event, cx, y);
      ctx.fillStyle = '#9A9194'; ctx.font = wt(500) + ' 30px ' + F; ctx.fillText(o.date + (o.host ? '  •  ' + o.host : ''), cx, y + 50);
    } else {
      // modern
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, W, 620); g.addColorStop(0, '#E3A3AA'); g.addColorStop(1, '#C97B84');
      ctx.fillStyle = g; rr(ctx, 0, -60, W, 680, 80); ctx.fill();
      const rg = ctx.createRadialGradient(160, 40, 10, 160, 40, 520); rg.addColorStop(0, 'rgba(255,255,255,.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, 620);
      if (floW) { ctx.globalAlpha = .55; ctx.drawImage(floW, W - 470, 470, 420, 140); ctx.globalAlpha = .35; ctx.save(); ctx.translate(380, 150); ctx.rotate(Math.PI); ctx.drawImage(floW, 0, 0, 360, 120); ctx.restore(); ctx.globalAlpha = 1; }
      ctx.fillStyle = '#FFFFFF'; fitFont(ctx, o.t.cardTitle, 700, 120, F, W - 160); ctx.fillText(o.t.cardTitle, cx, 300);
      ctx.font = wt(500) + ' 46px ' + F; fitFont(ctx, o.dear, 500, 46, F, W - 160); ctx.fillText(o.dear, cx, 400);
      if (gift) {
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx, 640, 140, 0, Math.PI * 2); ctx.shadowColor = 'rgba(170,105,113,.25)'; ctx.shadowBlur = 40; ctx.fill(); ctx.shadowColor = 'transparent';
        ctx.drawImage(gift, cx - 110, 530, 220, 220);
      }
      ctx.fillStyle = ink2; ctx.font = wt(400) + ' ' + Math.round(38 * AZ) + 'px ' + F;
      let y = para(ctx, o.msg, cx, 860, W - 220, 62 * AZ);
      y = Math.max(y + 50, 1150);
      ctx.fillStyle = ink; fitFont(ctx, o.event, 700, 42, F, W - 200); ctx.fillText(o.event, cx, y);
      ctx.fillStyle = '#9A9194'; ctx.font = wt(500) + ' 30px ' + F; ctx.fillText(o.date + (o.host ? '  •  ' + o.host : ''), cx, y + 50);
      ctx.fillStyle = rose; rr(ctx, cx - 40, H - 60, 80, 8, 4); ctx.fill();
    }
    return canvas;
  };
})();
