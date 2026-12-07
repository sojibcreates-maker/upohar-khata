/* Animated onboarding illustrations (inline SVG, CSS transform/opacity animation) */
(function () {
  'use strict';
  const FONT = 'font-family="Poppins, \'Tiro Bangla\', \'Noto Naskh Arabic\', sans-serif"';
  function coin(sym) {
    return '<circle r="12" fill="#EFC27A" stroke="#D49A4C" stroke-width="2"/><circle r="8" fill="none" stroke="#F8DDA8" stroke-width="1.4"/><text y="4.5" text-anchor="middle" font-size="12" fill="#9A6526" ' + FONT + '>' + sym + '</text>';
  }
  const heart = '<path d="M0 6C-9-1-10-8-5-10c3-1 5 1 5 3 0-2 2-4 5-3 5 2 4 9-5 16z" fill="#E3A3AA" stroke="#C97B84" stroke-width="1.2"/>';
  function spark(x, y, s, d) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path class="o-tw" style="animation-delay:' + d + 's" d="M0-8C1-2 2-1 8 0 2 1 1 2 0 8-1 2-2 1-8 0-2-1-1-2 0-8z" fill="#E3A3AA"/></g>'; }

  window.onbGift = function (sym) {
    const fl = [[-46, 0, 'c', .0], [40, 0, 'h', .25], [-14, 0, 'h', .5], [22, 0, 'c', .7], [-34, 0, 'h', .95], [52, 0, 'c', 1.1]];
    return '<svg viewBox="0 0 260 260" class="oart"><defs>' +
      '<linearGradient id="ob1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DE98A0"/><stop offset="1" stop-color="#B5646E"/></linearGradient>' +
      '<linearGradient id="ob2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EDB3B9"/><stop offset="1" stop-color="#C97B84"/></linearGradient>' +
      '<linearGradient id="ob3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1F1"/><stop offset="1" stop-color="#F4CBCB"/></linearGradient>' +
      '<radialGradient id="ob4"><stop offset="0" stop-color="#FFE9C9" stop-opacity=".95"/><stop offset="1" stop-color="#FFE9C9" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="130" cy="128" r="104" fill="#FBEFF0"/>' +
      '<ellipse class="o-shadow" cx="130" cy="226" rx="70" ry="9" fill="#C97B84" opacity=".16"/>' +
      '<circle class="o-glow" cx="130" cy="122" r="64" fill="url(#ob4)"/>' +
      fl.map(function (f, i) { return '<g transform="translate(' + (130 + f[1]) + ' 128)"><g class="o-fly" style="--dx:' + f[0] + 'px;animation-delay:' + f[3] + 's">' + (f[2] === 'c' ? coin(sym) : heart) + '</g></g>'; }).join('') +
      '<path d="M72 134h116v76a12 12 0 0 1-12 12H84a12 12 0 0 1-12-12z" fill="url(#ob1)"/>' +
      '<path d="M120 134h20v88h-20z" fill="url(#ob3)"/><path d="M80 142c2 26 2 50 0 70" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".16"/>' +
      '<g class="o-lid"><path d="M62 112a9 9 0 0 1 9-9h118a9 9 0 0 1 9 9v18a5 5 0 0 1-5 5H67a5 5 0 0 1-5-5z" fill="url(#ob2)"/><path d="M120 103h20v32h-20z" fill="url(#ob3)"/>' +
      '<g class="o-bow"><path d="M130 103c-10-20-38-30-44-15-4 12 24 18 44 15z" fill="url(#ob3)" stroke="#E6B3B8" stroke-width="1.6"/><path d="M130 103c10-20 38-30 44-15 4 12-24 18-44 15z" fill="url(#ob3)" stroke="#E6B3B8" stroke-width="1.6"/>' +
      '<ellipse cx="130" cy="103" rx="10" ry="8" fill="#F6D3D3" stroke="#E6B3B8" stroke-width="1.6"/></g></g>' +
      spark(52, 70, 1, 0) + spark(212, 92, .8, .6) + spark(200, 196, .6, 1.2) + spark(58, 178, .55, .9) + '</svg>';
  };

  window.onbNotebook = function (amt) {
    let keys = '';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const i = r * 3 + c; keys += '<rect class="o-key" style="animation-delay:' + (2.9 + (i * 7 % 12) * 0.12).toFixed(2) + 's" x="' + (96 + c * 24) + '" y="' + (114 + r * 19) + '" width="20" height="14" rx="5"/>'; }
    let lines = ''; for (let i = 0; i < 7; i++) lines += '<path d="M92 ' + (78 + i * 18) + 'h82" stroke="#F0DADD" stroke-width="1.4"/>';
    let rings = ''; for (let i = 0; i < 8; i++) rings += '<circle cx="76" cy="' + (62 + i * 20) + '" r="4.2" fill="#fff" stroke="#C97B84" stroke-width="1.8"/>';
    return '<svg viewBox="0 0 260 260" class="oart"><circle cx="130" cy="128" r="104" fill="#FBEFF0"/><ellipse class="o-shadow" cx="130" cy="232" rx="62" ry="8" fill="#C97B84" opacity=".16"/>' +
      '<g class="o-nb"><rect x="68" y="40" width="124" height="180" rx="12" fill="#fff" stroke="#EBD5D8" stroke-width="2"/><rect x="68" y="40" width="16" height="180" rx="6" fill="#F7E4E6"/>' + rings + lines +
      '<path d="M96 76c8-4 14 4 22 0s12-4 18 0M96 94c10-3 18 3 28 0M96 112c6-3 12 3 20 0s10-2 16 0M96 130c9-3 15 3 24 0" stroke="#C97B84" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<g transform="rotate(32 170 170)"><rect x="164" y="120" width="10" height="70" rx="3" fill="#E3A3AA"/><path d="M164 190l5 12 5-12z" fill="#8E5A63"/></g></g>' +
      '<g class="o-ph"><rect x="82" y="30" width="96" height="198" rx="22" fill="#fff" stroke="#EBD5D8" stroke-width="2.5"/><rect x="114" y="38" width="32" height="6" rx="3" fill="#F0E4E5"/>' +
      '<text x="130" y="88" text-anchor="middle" font-size="19" fill="#1A1A1A" ' + FONT + '>' + amt + '</text><rect x="104" y="96" width="52" height="4" rx="2" fill="#F7E4E6"/>' + keys +
      '<g transform="translate(130 208)"><circle class="o-ring" r="11" fill="none" stroke="#C97B84" stroke-width="2"/><circle class="o-ring o-ring2" r="11" fill="none" stroke="#C97B84" stroke-width="2"/>' +
      '<circle r="11" fill="#C97B84"/><rect x="-3" y="-7" width="6" height="10" rx="3" fill="#fff"/><path d="M-5.5 0a5.5 5.5 0 0 0 11 0M0 5.5v3" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></g>' +
      '</svg>';
  };

  window.onbCard = function (word) {
    return '<svg viewBox="0 0 260 260" class="oart"><circle cx="130" cy="128" r="104" fill="#FBEFF0"/>' +
      '<path class="o-trail" d="M82 150C100 70 160 50 196 76" fill="none" stroke="#E3A3AA" stroke-width="2.2" stroke-dasharray="2 7" stroke-linecap="round"/>' +
      '<rect x="40" y="132" width="78" height="100" rx="16" fill="#fff" stroke="#EBD5D8" stroke-width="2.5"/><rect x="66" y="139" width="26" height="5" rx="2.5" fill="#F0E4E5"/>' +
      '<g class="o-card"><rect x="50" y="118" width="58" height="74" rx="9" fill="#fff" stroke="#E3A3AA" stroke-width="2"/><rect x="55" y="123" width="48" height="64" rx="6" fill="none" stroke="#F4D6D9" stroke-width="1"/>' +
      '<g transform="translate(79 142) scale(.9)">' + heart + '</g><text x="79" y="171" text-anchor="middle" font-size="10.5" fill="#B0636D" ' + FONT + '>' + word + '</text><rect x="64" y="177" width="30" height="3" rx="1.5" fill="#F7E4E6"/></g>' +
      '<g transform="translate(206 72)"><g class="o-pop" style="animation-delay:0s"><circle r="19" fill="#25D366"/><path d="M-8 8l2-6a9 9 0 1 1 4 4z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M-3-3c0 3 3 6 6 6l1.5-1.5-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2z" fill="#fff"/></g></g>' +
      '<g transform="translate(222 128)"><g class="o-pop" style="animation-delay:.12s"><circle r="17" fill="#7C5CFF"/><path d="M-9 0c0-5.5 4-9 9-9s9 3.5 9 9-4 9-9 9l-4 2v-3.5c-3-1.5-5-4.2-5-7.5z" fill="#fff"/><path d="M-5 2l3.5-4 2.5 2 3.5-2-3.5 4-2.5-2z" fill="#7C5CFF"/></g></g>' +
      '<g transform="translate(200 182)"><g class="o-pop" style="animation-delay:.24s"><circle r="16" fill="#1E9BF0"/><text y="5" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" font-family="Poppins, sans-serif">imo</text></g></g>' +
      spark(232, 50, .6, .2) + spark(176, 214, .5, .8) + spark(36, 92, .7, 1.3) + '</svg>';
  };

  window.onbGroup = function () {
    function row(i) {
      const y = 104 + i * 30;
      return '<circle cx="74" cy="' + y + '" r="10" fill="#F7E4E6"/><path d="M68 ' + (y + 6) + 'c1-4 3-5 6-5s5 1 6 5" stroke="#C97B84" stroke-width="1.6" fill="none"/><circle cx="74" cy="' + (y - 3) + '" r="3" fill="#C97B84"/>' +
        '<rect x="92" y="' + (y - 5) + '" width="56" height="9" rx="4.5" fill="#F0E4E5"/>' +
        '<g transform="translate(166 ' + y + ')"><g class="o-chk" style="animation-delay:' + (0.5 + i * 0.45) + 's"><circle r="9" fill="#E8F3EC"/><path d="M-4 0l3 3 5-6" stroke="#3E7D57" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g></g>';
    }
    let bars = ''; [22, 36, 28, 48].forEach(function (h, i) { bars += '<rect class="o-bar" style="animation-delay:' + (0.3 + i * 0.15) + 's" x="' + (176 + i * 13) + '" y="' + (226 - h) + '" width="9" height="' + h + '" rx="3" fill="' + (i === 3 ? '#C97B84' : '#E3A3AA') + '"/>'; });
    return '<svg viewBox="0 0 260 260" class="oart"><circle cx="130" cy="128" r="104" fill="#FBEFF0"/>' +
      '<rect x="46" y="44" width="150" height="160" rx="22" fill="#fff" stroke="#EBD5D8" stroke-width="2"/>' +
      '<rect x="62" y="62" width="118" height="10" rx="5" fill="#FBEFF0"/><rect class="o-prog" x="62" y="62" width="118" height="10" rx="5" fill="#C97B84"/>' +
      row(0) + row(1) + row(2) +
      '<g class="o-float"><rect x="168" y="168" width="64" height="66" rx="12" fill="#fff" stroke="#EBD5D8" stroke-width="2"/>' + bars + '</g>' +
      '<g class="o-float o-float2"><path d="M18 150h28l10 10v40H18z" fill="#fff" stroke="#E3A3AA" stroke-width="2" stroke-linejoin="round"/><path d="M46 150v10h10" fill="none" stroke="#E3A3AA" stroke-width="2"/>' +
      '<rect x="22" y="176" width="30" height="13" rx="4" fill="#C97B84"/><text x="37" y="186" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff" font-family="Poppins, sans-serif">PDF</text></g>' +
      spark(214, 60, .7, .3) + spark(40, 70, .55, 1) + '</svg>';
  };
})();
