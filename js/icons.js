/* inline SVG icons & illustrations */
(function () {
  const P = {
    home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z"/>',
    homeFill: '<path fill="currentColor" stroke="none" d="M12 3 3 10.4V20a1.5 1.5 0 0 0 1.5 1.5H9.5v-6.5h5v6.5h5A1.5 1.5 0 0 0 21 20v-9.6z"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    group: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2c2.4.1 4 1.6 4.5 4.3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    print: '<path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8.5" rx="2"/><path d="M7 13.5h10V21H7z"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 20V9M7 13.5l5-5 5 5M5 4h14"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v.01M18 14.5v.01"/>',
    bkash: '<path d="M4 6.5 14.5 4 11 10l9.5-2.5L9 20l2.5-7.5L4 14z"/>',
    nagad: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7.5v9M8.5 10.5c0-1.7 1.6-3 3.5-3s3.5 1.3 3.5 3"/><path d="M17 3h4v4"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5M4.5 10v8M9 10v8M15 10v8M19.5 10v8M3 20.5h18"/>',
    gift: '<rect x="3.5" y="9" width="17" height="4" rx="1"/><path d="M5 13v7.5h14V13M12 9v11.5M12 9c-1.5-3.5-6-4-6-1.5S10 9 12 9zM12 9c1.5-3.5 6-4 6-1.5S14 9 12 9z"/>',
    phone: '<path d="M5 4h3.5l1.5 4-2 1.3a11 11 0 0 0 6.7 6.7L16 14l4 1.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
    coins: '<ellipse cx="9" cy="7" rx="5.5" ry="2.5"/><path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7"/><path d="M9.5 16.5c.9.3 2 .5 3 .5 3 0 5.5-1.1 5.5-2.5v-4M14.5 11.2c2.1.2 3.5 1 3.5 2"/><path d="M3.5 11v4c0 1.4 2.5 2.5 5.5 2.5"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
    backspace: '<path d="M9 5h11v14H9l-6-7z"/><path d="m12.5 9.5 5 5M17.5 9.5l-5 5"/>',
    more: '<circle cx="12" cy="6" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="18" r="1.2"/>',
    sliders: '<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="2" fill="#fff"/><circle cx="15" cy="12" r="2" fill="#fff"/><circle cx="8" cy="18" r="2" fill="#fff"/>',
    pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    contact: '<circle cx="10" cy="8.5" r="3.6"/><path d="M3.5 20c.7-3.8 3.3-5.8 6.5-5.8 1.4 0 2.7.4 3.8 1.1M18 13.5v6M15 16.5h6"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 15.5h6M9 19h3"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="12" rx="2.5"/><path d="M16 14h1.5"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    wa: '<path d="M4 20l1.3-4A8.3 8.3 0 1 1 8.4 19z"/><path d="M9 9.2c0 3 2.6 5.8 5.8 5.8l1.2-1.2-1.8-1-.9.7c-1-.4-2.2-1.6-2.6-2.6l.7-.9-1-1.8z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    undo: '<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    sparkle: '<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z"/><path d="M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/>',
    send: '<path d="M4.5 12 20 4.5 15.5 20l-3.2-6.3z"/><path d="m12.3 13.7 3.4-3.4"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>',
    chat: '<path d="M4.5 18.5V7a2.5 2.5 0 0 1 2.5-2.5h10A2.5 2.5 0 0 1 19.5 7v7a2.5 2.5 0 0 1-2.5 2.5H8.5z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.5 0-.9.7-1.5 1.7-1.5h2.2a3.8 3.8 0 0 0 3.8-3.9C20.5 6.9 16.7 3.5 12 3.5z"/><circle cx="7.6" cy="11" r="1.1"/><circle cx="10" cy="7.4" r="1.1"/><circle cx="14.4" cy="7.4" r="1.1"/>',
    pen: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14 8l3 3"/>',
    shield: '<path d="M12 3.2 5 6v5.5c0 4.3 3 7.7 7 9.3 4-1.6 7-5 7-9.3V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    finger: '<path d="M7.5 19.5c1-1.8 1.5-4 1.5-6.5a3 3 0 0 1 6 0c0 1.3-.1 2.6-.4 3.8"/><path d="M12 13c0 3.2-.8 5.7-2.2 7.5"/><path d="M5 16.5c.6-1.2 1-2.4 1-3.5a6 6 0 0 1 12 0c0 2.6-.3 4.6-1 6.6"/><path d="M6.6 6.6A7.9 7.9 0 0 1 12 4.5c2 0 3.9.7 5.3 2"/>',
    archive: '<rect x="3.5" y="4" width="17" height="4.5" rx="1.2"/><path d="M5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5M10 12.5h4"/>',
    refresh: '<path d="M20 11.5A8 8 0 0 0 5.6 7M4 12.5A8 8 0 0 0 18.4 17"/><path d="M5.2 3.5v3.8H9M18.8 20.5v-3.8H15"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
    camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.6-2.2h5.4L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z"/><circle cx="12" cy="13" r="3.4"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="9.5" r="1.7"/><path d="m4 17 5-4.5 4 3.5 2.5-2 4.5 3.8"/>',
    checklist: '<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="m3.5 6.5 1.5 1.5 2.5-3M3.5 12l1.5 1.5 2.5-3M3.5 17.5l1.5 1.5 2.5-3"/>',
    family: '<circle cx="7.5" cy="7" r="2.5"/><circle cx="16.5" cy="7" r="2.5"/><circle cx="12" cy="13" r="2"/><path d="M3 19c.4-3 2.2-5 4.5-5M21 19c-.4-3-2.2-5-4.5-5M8.5 20c.4-2 1.8-3.3 3.5-3.3s3.1 1.3 3.5 3.3"/>',
    store: '<path d="M4 9.5 5.5 4.5h13L20 9.5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 9.5z"/><path d="M5.5 12v8h13v-8M10 20v-4.5h4V20"/>',
    hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11M7.5 3.5c0 4.5 4.5 5.5 4.5 8.5s-4.5 4-4.5 8.5M16.5 3.5c0 4.5-4.5 5.5-4.5 8.5s4.5 4 4.5 8.5"/>',
    textsize: '<path d="M3.5 18.5 8 6.5l4.5 12M5.2 14.5h5.6M14 18.5l3-8 3 8M15 16h4"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
    key: '<circle cx="8" cy="15" r="3.8"/><path d="m10.8 12.3 7.7-7.8M16 7l2.5 2.5M14 9l2 2"/>',
    swap: '<path d="M7 4.5 3.5 8 7 11.5M3.5 8h13M17 12.5l3.5 3.5-3.5 3.5M20.5 16h-13"/>',
    star: '<path d="m12 3.8 2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.6l-5 2.6 1-5.6-4.1-3.9 5.6-.7z"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5"/><path d="M15 5.2a3 3 0 0 1 0 5.6M17 14.3c1.9.6 3.2 2.2 3.5 4.7"/>',
    bulb: '<path d="M9 17.5h6M10 20.5h4M12 3.5a5.8 5.8 0 0 0-3.4 10.5c.6.5.9 1.1.9 1.8v1.7h5v-1.7c0-.7.3-1.3.9-1.8A5.8 5.8 0 0 0 12 3.5z"/>',
    widget: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="3.5" y="13" width="17" height="7.5" rx="2"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9h10M7 13h6"/><path d="M15.5 16.5c.6-1 2.4-1 2.4.4 0 1-1.4 1.6-2.4 2.3"/>'
  };
  window.ic = function (name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[name] || '') + '</svg>';
  };
  window.METHOD_ICON = { cash: 'cash', bkash: 'bkash', nagad: 'nagad', bank: 'bank', gift: 'gift' };

  window.floralSVG = function (color, cls) {
    color = color || '#C97B84';
    return '<svg class="' + (cls || '') + '" viewBox="0 0 120 40" fill="none" stroke="' + color + '" stroke-width="1.3" stroke-linecap="round">' +
      '<path d="M6 30c18-2 32-10 52-12s38 4 56-6"/>' +
      '<path d="M30 25c-2-6 2-11 6-12-1 5-2 9-6 12zM30 25c5-3 10-2 12 1-5 1-8 1-12-1z"/>' +
      '<path d="M62 18c-3-5 0-11 4-12 0 5-1 9-4 12zM62 18c5-1 9 1 10 5-5 0-8-1-10-5z"/>' +
      '<g transform="translate(98 14)"><circle r="2.2"/><path d="M0-2.2C-2-7 2-8 2.5-4.5M2.2 0C7-2 8 2 4.5 2.5M0 2.2C2 7-2 8-2.5 4.5M-2.2 0C-7 2-8-2-4.5-2.5"/></g>' +
      '<path d="M84 14c1-4 4-6 7-6"/><circle cx="14" cy="29" r="1.4"/></svg>';
  };

  window.giftSVG = function (cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 240 240" fill="none">' +
      '<defs><linearGradient id="gbx" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D98F98"/><stop offset="1" stop-color="#B5646E"/></linearGradient>' +
      '<linearGradient id="glid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E8A9B0"/><stop offset="1" stop-color="#C97B84"/></linearGradient>' +
      '<linearGradient id="grb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBE3E3"/><stop offset="1" stop-color="#F2C5C5"/></linearGradient>' +
      '<radialGradient id="gsh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#C97B84" stop-opacity=".25"/><stop offset="1" stop-color="#C97B84" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="120" cy="206" rx="78" ry="12" fill="url(#gsh)"/>' +
      '<g stroke="#C97B84" stroke-width="1.6" stroke-linecap="round" opacity=".85">' +
      '<path d="M20 178c20-4 36-14 50-28"/><path d="M38 172c-6-6-4-14 2-17 1 7 0 12-2 17zM52 164c-7-3-8-11-4-15 3 6 4 10 4 15z"/><circle cx="26" cy="166" r="3"/>' +
      '<path d="M222 150c-18 2-32-6-44-18"/><path d="M204 148c4-7 12-8 16-4-6 3-11 4-16 4zM192 140c2-8 9-11 14-8-5 4-9 6-14 8z"/><g transform="translate(214 132)"><circle r="3"/><path d="M0-3c-2-6 3-7 3-3M3 0c6-2 7 3 3 3M0 3c2 6-3 7-3 3M-3 0c-6 2-7-3-3-3"/></g></g>' +
      '<path d="M58 104h124v84a12 12 0 0 1-12 12H70a12 12 0 0 1-12-12z" fill="url(#gbx)"/>' +
      '<path d="M50 84a10 10 0 0 1 10-10h120a10 10 0 0 1 10 10v20a6 6 0 0 1-6 6H56a6 6 0 0 1-6-6z" fill="url(#glid)"/>' +
      '<path d="M108 74h24v126h-24z" fill="url(#grb)"/>' +
      '<path d="M108 110h24" stroke="#D99AA2" stroke-width="2" opacity=".5"/>' +
      '<path d="M120 74c-10-22-40-34-46-18-5 14 26 20 46 18z" fill="url(#grb)" stroke="#E6B3B8" stroke-width="1.5"/>' +
      '<path d="M120 74c10-22 40-34 46-18 5 14-26 20-46 18z" fill="url(#grb)" stroke="#E6B3B8" stroke-width="1.5"/>' +
      '<path d="M114 78c-8 10-14 22-12 30M126 78c8 10 14 22 12 30" stroke="#F2C5C5" stroke-width="7" stroke-linecap="round"/>' +
      '<ellipse cx="120" cy="74" rx="11" ry="9" fill="#F6D3D3" stroke="#E6B3B8" stroke-width="1.5"/>' +
      '<path d="M66 116c2 30 2 58 0 76" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".18"/></svg>';
  };

  window.keypadArt = function () {
    let k = '';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) k += '<rect x="' + (52 + c * 46) + '" y="' + (98 + r * 30) + '" width="36" height="22" rx="8" fill="' + ((r * 3 + c) % 4 ? '#FBEFF0' : '#F7E4E6') + '"/>';
    return '<svg viewBox="0 0 240 240"><rect x="36" y="22" width="168" height="206" rx="30" fill="#fff" stroke="#F0E4E5" stroke-width="2"/>' +
      '<text x="120" y="76" text-anchor="middle" font-family="Poppins" font-weight="700" font-size="34" fill="#1A1A1A">৳ 5,000</text>' + k +
      '<circle cx="196" cy="40" r="20" fill="#C97B84"/><path d="M188 40l6 6 10-11" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  };
  window.cardArt = function () {
    return '<svg viewBox="0 0 240 240"><rect x="46" y="30" width="148" height="186" rx="18" fill="#FBEFF0" transform="rotate(-6 120 123)"/>' +
      '<rect x="46" y="28" width="148" height="186" rx="18" fill="#fff" stroke="#F0E4E5" stroke-width="2"/>' +
      '<g stroke="#C97B84" stroke-width="1.4" fill="none" stroke-linecap="round"><path d="M62 52c14 0 24-6 34-14"/><path d="M76 49c-2-5 1-9 5-10 0 4-2 7-5 10z"/><path d="M178 190c-14 0-24 6-34 14"/><path d="M164 193c2 5-1 9-5 10 0-4 2-7 5-10z"/></g>' +
      '<text x="120" y="112" text-anchor="middle" font-family="Poppins" font-weight="700" font-size="26" fill="#C97B84">Thank you</text>' +
      '<rect x="74" y="128" width="92" height="7" rx="3.5" fill="#F7E4E6"/><rect x="84" y="144" width="72" height="7" rx="3.5" fill="#F7E4E6"/><rect x="94" y="160" width="52" height="7" rx="3.5" fill="#F7E4E6"/>' +
      '<circle cx="186" cy="60" r="22" fill="#C97B84"/><g stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"><circle cx="193" cy="52" r="3.5"/><circle cx="179" cy="60" r="3.5"/><circle cx="193" cy="68" r="3.5"/><path d="M182 58l8-4M182 62l8 4"/></g></svg>';
  };
  window.groupArt = function () {
    return '<svg viewBox="0 0 240 240"><rect x="30" y="40" width="180" height="160" rx="28" fill="#fff" stroke="#F0E4E5" stroke-width="2"/>' +
      '<rect x="50" y="64" width="140" height="12" rx="6" fill="#FBEFF0"/><rect x="50" y="64" width="96" height="12" rx="6" fill="#C97B84"/>' +
      [0, 1, 2].map(function (i) {
        const y = 100 + i * 32;
        return '<circle cx="64" cy="' + (y + 10) + '" r="11" fill="#F7E4E6"/><rect x="84" y="' + (y + 4) + '" width="60" height="10" rx="5" fill="#F0E4E5"/>' +
          '<rect x="152" y="' + y + '" width="40" height="20" rx="10" fill="' + (i < 2 ? '#E8F3EC' : '#FBEFF0') + '"/>' +
          (i < 2 ? '<path d="M164 ' + (y + 10) + 'l4 4 8-8" stroke="#3E7D57" stroke-width="2.2" fill="none" stroke-linecap="round"/>' : '');
      }).join('') + '</svg>';
  };
})();
