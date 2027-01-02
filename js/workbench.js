/*
 * Çalışma tezgâhı: üst çubuğun altındaki sekmeli araç şeridi (hızlı erişim, sekmeler, adları yazan gruplar, protein ve
 * kristal için bağlam sekmesi), parça ve element seçicileri, bağ/açı/dihedral kutusu ve alttaki durum çubuğu. Düzenleme işlemlerini js/builder-ui.js yapar; burada yalnız denetimler vardır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const nf = (v, d) => (en() ? v.toFixed(d) : v.toFixed(d).replace('.', ','));
  const BU = () => M3D.BuilderUI;

  /* ---------- simgeler (24×24, çizgi) ---------- */
  const ICON = {
    new: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M12.5 11v6M9.5 14h6"/>',
    open: '<path d="M3 18.5V6a1.5 1.5 0 0 1 1.5-1.5H9l2 2.5h7A1.5 1.5 0 0 1 19.5 8.500V10"/><path d="M3 18.5 6 10h15.500l-3 8.500z"/>',
    save: '<path d="M5 4h11l3.5 3.500V20H5z"/><path d="M8.5 4v5h6V4M8.5 20v-6h7v6"/>',
    export: '<path d="M12 4v11m0 0-4-4m4 4 4-4M4.5 19.500h15"/>',
    undo: '<path d="M9 7 4.5 11.5 9 16"/><path d="M4.5 11.500H14a5 5 0 0 1 0 10h-2"/>',
    redo: '<path d="m15 7 4.5 4.500L15 16"/><path d="M19.5 11.500H10a5 5 0 0 0 0 10h2"/>',
    select: '<path d="m6 3.5 12.5 7.5-5.5 1.5-2.5 5.500z"/><path d="m13 13 4.5 6.5"/>',
    box: '<path d="M4 4h11v11H4z" stroke-dasharray="2.6 2.2"/><path d="m13 12.500 7.5 3-3.200 1.200-1.300 3.300z" fill="currentColor"/>',
    ring: '<path d="m12 3.5 7.4 4.250v8.500L12 20.500l-7.4-4.250v-8.500z"/><circle cx="12" cy="12" r="4.3"/>',
    group: '<path d="M3 17.5 8.5 14l5.5 3.5"/><path d="M8.5 14V8.5"/><circle cx="8.5" cy="6" r="2.3"/><path d="M17 14.500v6M14 17.500h6" transform="translate(1 -7)"/>',
    diagram: '<path d="m12 7.500 4 2.300v4.500l-4 2.300-4-2.300V9.800z"/><path d="M12 7.500V4M16 14.300l3.500 2M8 14.300l-3.500 2" stroke-dasharray="1.800 1.600"/><rect x="9" y="1.500" width="6" height="3" rx="1"/><rect x="17" y="16" width="6" height="3.500" rx="1"/><rect x="1" y="16" width="6" height="3.500" rx="1"/>',
    residue: '<path d="M3 15c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/><path d="M6 8.500V5M12 21v-2.500M18 8.500V5"/>',
    bond: '<circle cx="5.5" cy="17.5" r="2.5"/><circle cx="18.5" cy="6.5" r="2.5"/><path d="m7.5 15.8 9-7.6"/><path d="m5 10 4-3.500M5 10V7.300M5 10h2.7"/>',
    angle: '<circle cx="5" cy="6" r="2"/><circle cx="7" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M5.4 8l1.3 8M9 18h8"/><path d="M6.3 12.500a5.5 5.5 0 0 1 6 5.2"/>',
    dihedral: '<circle cx="4.5" cy="5" r="2"/><circle cx="8.5" cy="13.5" r="2"/><circle cx="15.5" cy="13.5" r="2"/><circle cx="19.5" cy="5" r="2"/><path d="m5.4 6.8 2.3 5M10.5 13.500h3M16.3 11.800l2.3-5"/><path d="M8.5 19.500c2 1.3 5 1.3 7 0m0 0-.3-2.300m.3 2.3-2.3.2"/>',
    addh: '<path d="M4 6v12M12 6v12M4 12h8M16 12h5M18.5 9.500v5"/>',
    delete: '<circle cx="10" cy="11" r="6"/><path d="M15.5 16.5 20.5 21.500M20.5 16.500l-5 5"/>',
    clean: '<path d="M14.5 3.5 9 12.5"/><path d="M6.5 12.500h7l2 8H4.500z"/><path d="M8 20.500v-3M11.5 20.500v-3"/><path d="M18.5 5v3M17 6.500h3M19.5 11v2"/>',
    sym: '<path d="M12 3v18" stroke-dasharray="2.5 2"/><path d="M9 6.5 3.5 17.500H9zM15 6.500l5.5 11H15z"/>',
    measure: '<path d="m3.5 15.5 12-12 5 5-12 12z"/><path d="m7 12 2 2M10 9l3 3M13 6l2 2"/>',
    style: '<circle cx="7" cy="16.5" r="3.5"/><circle cx="17" cy="7.5" r="3.5" fill="currentColor" fill-opacity="0.25"/><path d="m9.700 14.200 4.600-4.400"/>',
    color: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.600 0 2-1 1.600-2.200-.5-1.500.3-2.800 1.900-2.800h2a3 3 0 0 0 3-3c0-5-3.800-9-8.500-9z"/><circle cx="8" cy="10" r="1" fill="currentColor"/><circle cx="12.500" cy="7.500" r="1" fill="currentColor"/><circle cx="16.500" cy="10.500" r="1" fill="currentColor"/>',
    label: '<path d="M4 5.500h9l7 6.500-7 6.500H4z"/><path d="M7.500 14.500 9.500 9l2 5.500M8.200 12.800h2.600"/>',
    surface: '<path d="M4 13c0-5 3-8.500 7-8.500 3 0 3.500 2 5.500 3s4 2.500 4 6-3 6.500-7.500 6.500S4 18 4 13z"/><path d="M4.500 13.500c3-2 5 1 8 .5s4-3 7.500-2.500" stroke-dasharray="2 2"/>',
    mode: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" fill-opacity="0.35"/><path d="M12 4v16"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="3"/>',
    zoom: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.300 15.300 5.200 5.200M10.500 7.800v5.400M7.800 10.500h5.400"/>',
    look: '<path d="M12 13V4m0 9 7 4.500M12 13l-7 4.500"/><path d="m10.300 5.700 1.700-1.700 1.700 1.700M17.700 19l1.300-1.500-.8-2M6.300 19 5 17.500l.8-2"/>',
    views: '<path d="M3.500 7.500h4l1.500-2.500h6l1.500 2.500h4V19h-17z"/><circle cx="12" cy="13" r="3.500"/>',
    spin: '<path d="M4.500 12c0-2.200 3.400-4 7.500-4s7.500 1.800 7.500 4-3.400 4-7.500 4"/><path d="m14 13.500-2.500 2.500 2.500 2.500"/><path d="M12 3.500v3M12 18.500v2" opacity="0.6"/>',
    symel: '<path d="M12 2.500v19" stroke-dasharray="3 2"/><path d="m5 9 9-3 5 9-9 3z" fill="currentColor" fill-opacity="0.15"/><circle cx="12" cy="12" r="1.300" fill="currentColor"/>',
    spectrum2: '<path d="M3 19h18"/><path d="M4 19V9"/><path d="M8 19V5"/><path d="M12 19v-8"/><path d="M16 19V7"/><path d="M20 19v-5"/><circle cx="8" cy="3.200" r="1.400"/>',
    builder: '<path d="M3 20.5h18"/><path d="M5 20.5v-6h4v6"/><path d="M10.5 20.5V9h4v11.500"/><circle cx="17.500" cy="6.500" r="2.200"/><path d="M17.500 8.700v11.800"/>',
    pka: '<path d="M4 19.5h16"/><path d="M6 19.5V8.5a2.5 2.5 0 0 1 5 0v11"/><path d="M13.5 13.5h6"/><path d="M16.5 10.5v6"/>',
    steric: '<circle cx="12" cy="13" r="7.500" stroke-dasharray="2.600 2"/><circle cx="12" cy="13" r="2"/><circle cx="16" cy="9" r="3" fill="currentColor" fill-opacity="0.25"/><circle cx="8" cy="8.500" r="2.500" fill="currentColor" fill-opacity="0.25"/>',
    crystal: '<path d="m12 3 7.500 4.300v9.400L12 21l-7.500-4.300V7.300z"/><path d="M12 12v9M12 12l7.500-4.700M12 12 4.500 7.300"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/>',
    shape: '<path d="m12 3 8 7-3 9H7l-3-9z"/><path d="M12 3v9m0 0 8-2m-8 2-8-2m8 2 5 7m-5-7-5 7"/>',
    newman: '<circle cx="12" cy="12" r="5.500"/><path d="M12 12V3.500M12 12l-7 4M12 12l7 4M9.300 7.200 7 3.500M17.500 12h4M9.300 16.800 7 20.500"/>',
    multi: '<rect x="3.500" y="5" width="8" height="14" rx="1.500"/><rect x="12.500" y="5" width="8" height="14" rx="1.500"/>',
    profile: '<path d="M4 4v16h16"/><path d="M6.500 15h2.500l2.500-8H14l2 5h3.500"/>',
    script: '<path d="M8 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H8"/><path d="M16 4.5h1.5A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5H16"/><path d="m10.5 9.5-2 2.5 2 2.5M13.5 9.5l2 2.5-2 2.5"/>',
    totable: '<rect x="3.500" y="5" width="12" height="13" rx="1.500"/><path d="M3.500 9.500h12M3.500 13.700h12M9.500 5v13M20 9v7m0 0-2.300-2.300M20 16l2.300-2.300" transform="translate(-1 0)"/>',
    image: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="m4.500 17 5-5 3.500 3.500 2.500-2.500 4 4"/><circle cx="15.500" cy="9.500" r="1.400"/>',
    movie: '<rect x="3.500" y="6" width="12" height="12" rx="2"/><path d="m15.500 10.500 5-3v9l-5-3z"/>',
    more: '<path d="m6 6 6 6-6 6M12 6l6 6-6 6"/>',
    plib: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M9.500 4.500v15"/><path d="M5.500 8h2M5.500 11h2M5.500 14h2"/>',
    pinfo: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M14.500 4.500v15"/><path d="M16.500 8h2M16.500 11h2M16.500 14h2"/>',
    ptree: '<path d="M5 4v14.500h4M5 10h4"/><rect x="9" y="7.500" width="11" height="5" rx="1.200"/><rect x="9" y="16" width="11" height="5" rx="1.200"/><rect x="3" y="3" width="8" height="3" rx="1"/>',
    pcube: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9z"/><path d="M12 12v9M12 12l8-4.500M12 12 4 7.500"/>',
    compute: '<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>',
    lastresult: '<path d="M4 4v16h16"/><path d="m7 15 3.500-5 3 3 5-7"/>',
    job_sp: '<path d="M4 20h16"/><circle cx="12" cy="11" r="3" fill="currentColor"/><path d="M12 3v2.500M12 16.500V19M4 11h2.500M17.500 11H20"/>',
    job_opt: '<path d="M4 5c2 10 5 13.500 8 13.500S18 15 20 5"/><circle cx="12" cy="16" r="2.200" fill="currentColor"/>',
    job_optfreq: '<path d="M3 12h2.500l2-6 3.500 13 3.500-13 2.500 6H21"/>',
    job_td: '<path d="M4 4v16h16"/><path d="M6 17c3 0 3-9 5.500-9S14 15 16 15s2 2 4 2"/>',
    job_nmr: '<path d="M3 19h18"/><path d="M6 19v-6M9 19V6M11 19V9M15 19V4M18 19v-8"/>',
    job_ts: '<path d="M3 18c4 0 5-12 9-12s4 8 9 8"/><circle cx="12" cy="6" r="2" fill="currentColor"/>',
    job_conformers: '<path d="m4 8 4-3 4 3 4-3 4 3"/><path d="m4 14 4-3 4 3 4 3 4-3" stroke-dasharray="2.400 2"/><path d="m4 20 4-3 4 3 4-3 4 3" opacity="0.55"/>',
    fel: '<path d="M3 7c2.500 0 2.500 11 6 11s2.500-7 5-7 2 4 3.500 4S19 9 21 9"/><path d="M3 21h18M3 3v18"/>',
    dock: '<path d="M4 6c0 9 3 13 8 13s8-4 8-13h-4c0 4-1 6-4 6s-4-2-4-6z"/><circle cx="12" cy="5.500" r="2.500" fill="currentColor"/>',
    calcs: '<rect x="4" y="4" width="16" height="4.500" rx="1.200"/><rect x="4" y="10" width="16" height="4.500" rx="1.200"/><rect x="4" y="16" width="16" height="4.500" rx="1.200"/>',
    calctable: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 9.500h17M3.500 14.500h17M10 4.500v15"/>',
    kinetics: '<path d="M4 4v16h16"/><path d="M6 7c2 8 5 10 13 10"/><path d="M6 17c4 0 5-9 13-9" stroke-dasharray="2.400 2"/>',
    calcimport: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M12.500 9v7m0 0-3-3m3 3 3-3"/>',
    convert: '<path d="M4 8h13m0 0-3.500-3.500M17 8l-3.500 3.500"/><path d="M20 16H7m0 0 3.500-3.500M7 16l3.500 3.500"/>',
    table: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 9.500h17M9 9.500v10M15 9.500v10M3.500 14.500h17"/>',
    report: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M9.500 12h6M9.500 15.500h6M14 3.500V8h4"/>',
    protocol: '<path d="M9.500 3.500h5M10.500 3.500v5.200l-5 8.800a2 2 0 0 0 1.800 3h9.400a2 2 0 0 0 1.800-3l-5-8.800V3.500"/><path d="M8 14.500h8"/>',
    water: '<path d="M12 3.500c4 5 6 7.800 6 11a6 6 0 0 1-12 0c0-3.200 2-6 6-11z"/><path d="M9.500 15a2.500 2.500 0 0 0 2.500 2.500"/>',
    predict: '<path d="M12 3.500v17M5 7l14 0"/><path d="m5 7-2.500 6.500h5zM19 7l-2.500 6.500h5z"/><path d="M8 20.500h8"/>',
    safety: '<path d="m12 3.500 7.500 3v5.500c0 4.500-3 7.300-7.500 8.500-4.500-1.200-7.500-4-7.500-8.500V6.500z"/><path d="m9 12 2.200 2.200L15.200 10"/>',
    mass: '<path d="M3 19.500h18"/><path d="M5.500 19.500v-4M8.500 19.500v-8M12 19.500v-15M15 19.500v-6M18.500 19.500v-10"/>',
    mirror: '<path d="M12 3v18" stroke-dasharray="2.500 2"/><path d="M9 7 4 12l5 5zM15 7l5 5-5 5z"/>',
    get: '<path d="M12 3.500v10m0 0-4-4m4 4 4-4"/><path d="M4 15.500v4h16v-4"/>',
    recent: '<path d="M3 18.500V6a1.500 1.500 0 0 1 1.500-1.500H9l2 2.500h6.500A1.500 1.500 0 0 1 19 8.500V10"/><circle cx="16" cy="16" r="5"/><path d="M16 13.500V16l1.800 1.200"/>',
    share: '<circle cx="6" cy="12" r="2.500"/><circle cx="17" cy="5.500" r="2.500"/><circle cx="17" cy="18.500" r="2.500"/><path d="m8.200 10.800 6.600-4M8.200 13.200l6.600 4"/>',
    saveas: '<path d="M4 4h10l3 3v4M4 4v15h6"/><path d="M7.500 4v4h5V4M13 20.500l.8-3 5.700-5.700 2.200 2.200-5.700 5.700z"/>',
    docs: '<rect x="8" y="3.500" width="11.500" height="14" rx="1.500"/><path d="M5 7v13.500h11"/><path d="M11 7.500h5.500M11 11h5.500"/>',
    close: '<path d="M7 3.500h7l4 4v13H7z"/><path d="m10 11.500 5 5M15 11.500l-5 5"/>',
    all: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="9.500" cy="10" r="2.200" fill="currentColor"/><circle cx="14.500" cy="14.500" r="2.200" fill="currentColor"/>',
    none: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="m9 9 6 6M15 9l-6 6" stroke-width="2.200"/>',
    invert: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M8 8h8v8H8z"/><path d="M8 8h8L8 16z" fill="currentColor"/>',
    grouping: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M12 8v8M8 12h8"/>',
    expsel: '<path d="M4 8V4h4M16 4h4v4M8 20H4v-4"/><circle cx="11" cy="11" r="2.500" fill="currentColor"/><path d="M17.500 13v7m0 0-2.700-2.700m2.700 2.700 2.700-2.700"/>',
    up: '<path d="M12 20V5m0 0-5.500 5.500M12 5l5.500 5.500"/>',
    find: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.300 15.300 5.200 5.200"/>',
    move: '<path d="M12 3v18M3 12h18"/><path d="m9.500 5.500 2.500-2.500 2.500 2.500M9.500 18.500 12 21l2.500-2.500M5.500 9.500 3 12l2.500 2.500M18.500 9.500 21 12l-2.500 2.500"/>',
    twist: '<path d="M4 5c5 0 11 14 16 14M4 19c5 0 11-14 16-14"/><path d="M6.500 8.500v7M17.500 8.500v7" opacity="0.6"/>',
    add: '<circle cx="8" cy="8.500" r="3"/><circle cx="15.500" cy="6" r="2.300"/><circle cx="6.500" cy="17" r="2.300"/><path d="M10.800 7.500 13.300 6.700M7.500 11.400l-.6 3.300"/><path d="M17 13v8M13 17h8" stroke-width="2.200"/>',
    minimize: '<path d="M4 5c1.500 9 4.500 13 8 13s6.500-4 8-13"/><path d="M12 5v8m0 0-2.700-2.700M12 13l2.700-2.700"/>',
    store: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="9" cy="10.500" r="2.300"/><circle cx="14.500" cy="13.500" r="2.300"/><path d="m11 11.700 1.500.8"/>',
    simadd: '<circle cx="12" cy="12" r="3"/><path d="M12 4v2.500M12 17.500V20M4 12h2.500M17.500 12H20M6.300 6.300 8 8M16 16l1.700 1.700M6.300 17.700 8 16M16 8l1.700-1.700"/>',
    play: '<path d="M7 4.500v15l12-7.500z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.500"/>',
    note: '<path d="M4 4.500h16v11h-9l-4 4v-4H4z"/><path d="M8 8.500h8M8 11.500h5"/>',
    news: '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M6.500 8.500h5v4h-5zM14 8.500h4M14 11h4M6.500 15.500H18"/>',
    charge: '<circle cx="9" cy="14" r="5.500"/><path d="M6.500 14h5M9 11.500v5"/><path d="M16 6h5M18.500 3.500v5"/>',
    remh: '<path d="M4 6v12M12 6v12M4 12h8M16 12h5"/>',
    bloom: '<circle cx="12" cy="12" r="3.500" fill="currentColor"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200"/>',
    dof: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="8" stroke-dasharray="1.500 3"/>',
    floor: '<path d="M7 7h10l4 11H3z"/><path d="M5.300 12h13.400M12 7v11M9.300 7 7 18M14.700 7 17 18"/>',
    shadow: '<circle cx="11" cy="9" r="5"/><ellipse cx="13" cy="18.500" rx="7" ry="2" fill="currentColor" fill-opacity="0.35" stroke="none"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v2.700M12 17.800v2.700M3.500 12h2.700M17.800 12h2.700M6 6l1.900 1.900M16.100 16.100 18 18M6 18l1.900-1.900M16.100 7.900 18 6"/>',
    show: '<rect x="3.500" y="5" width="17" height="11.500" rx="1.500"/><path d="M12 16.500V20M8 20.500h8"/><path d="m10.500 8.300 4 2.500-4 2.500z" fill="currentColor"/>',
    appear: '<rect x="4" y="4.500" width="16" height="15" rx="2"/><path d="M12 4.500h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-6z" fill="currentColor" fill-opacity="0.45"/>',
    vanish: '<rect x="4" y="4.500" width="16" height="15" rx="2"/><path d="M12 4.500H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h6z" fill="currentColor" fill-opacity="0.45"/>',
    rock: '<path d="M5 15a8 8 0 0 1 14 0"/><path d="M5 15v-4M5 15h4M19 15v-4M19 15h-4"/><circle cx="12" cy="18" r="1.500" fill="currentColor"/>',
    orbit: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="m17 6.500 2.500 1.500L17 9.600"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.400"/>',
    path: '<path d="M4 18c4 0 3-12 8-12s4 12 8 12"/><circle cx="4" cy="18" r="1.700" fill="currentColor"/><circle cx="20" cy="18" r="1.700" fill="currentColor"/>',
    phist: '<path d="M4 6h9M4 11h9M4 16h6"/><path d="M20 9a5 5 0 1 0 0 7M20 5.500V9h-3.500"/>',
    passets: '<path d="M7 3.500h8l4 4v11H7z"/><path d="M4 7v14h11"/>',
    pinsp: '<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="1.800" fill="currentColor"/><circle cx="15" cy="12" r="1.800" fill="currentColor"/><circle cx="8" cy="18" r="1.800" fill="currentColor"/>',
    panim: '<rect x="3.500" y="9" width="17" height="11" rx="1.500"/><path d="m3.500 9 1-4.500 16-1.500.5 3.500zM8.500 4.200l1.500 3.500M13 3.700l1.500 3.500"/>',
    strips: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M6.500 9v6M17.500 9v6M9 7h6"/>',
    scale: '<path d="M4 16v-3h16v3M8 13v1.500M12 13v2M16 13v1.500"/><path d="m9.500 9.500 2.500-6 2.500 6M10.300 7.500h3.400"/>',
    help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.700a2.500 2.500 0 1 1 3.600 2.200c-.8.400-1.100.9-1.100 1.800"/><circle cx="12" cy="16.700" r=".6" fill="currentColor"/>',
    keys: '<rect x="3" y="6.500" width="18" height="11" rx="1.500"/><path d="M6.500 10h.01M10 10h.01M13.500 10h.01M17 10h.01M8 14h8"/>',
    tip: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.7.600 1 1.300 1 2.100h5c0-.8.300-1.500 1-2.100A6 6 0 0 0 12 3z"/>',
    feedback: '<path d="M4 5h16v10H11l-4 4v-4H4z"/><path d="M8 9h8M8 11.500h5"/>',
    law: '<path d="M7 3.500h7l4 4v13H7z"/><circle cx="12.500" cy="12" r="2.500"/><path d="m11 14.200-1 4 2.500-1.300 2.500 1.300-1-4"/>',
    coords: '<path d="M7 17V5M7 17h12M7 17l-3.500 3.500"/><path d="m5 7 2-2 2 2M17 15l2 2-2 2"/><circle cx="13.500" cy="10.500" r="1.800" fill="currentColor"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

  const doc = root.document;
  function h(tag, attrs = {}, ...kids) {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((x) => x != null));
    return n;
  }

  /* ---------- parça küçük resmi ---------- */
  const HET = { N: '#1d4ed8', O: '#c81e1e', S: '#8a6d00', F: '#15803d', Cl: '#15803d', Br: '#9a3412', I: '#6d28d9', P: '#c2410c', B: '#b45309', Si: '#8a6d3b' };
  const SUBS = '₀₁₂₃₄₅₆₇₈₉';
  const sub = (n) => (n > 1 ? String(n).replace(/\d/g, (d) => SUBS[d]) : '');
  /** Parçanın 3B koordinatlarını en geniş göründüğü düzleme izdüşürüp çizgi formülü çizer; mavi nokta bağlanma yeridir. */
  function sketch(f, W = 64, H = 48) {
    const at = f.atoms;
    const nb = at.map(() => []);
    for (const [a, b] of f.bonds) { nb[a].push(b); nb[b].push(a); }
    const heavy = at.map((a, i) => i).filter((i) => at[i][0] !== 'H');
    const nH = (i) => nb[i].filter((j) => at[j][0] === 'H' && j !== f.leaving).length;
    if (heavy.length === 1) {
      const e = at[heavy[0]][0];
      const n = nH(heavy[0]);
      return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M6 ${H / 2}H20" stroke="#5b687d" stroke-width="1.8"/><circle cx="6" cy="${H / 2}" r="3" fill="#2563eb"/><text x="23" y="${H / 2 + 5}" font-size="15" font-weight="600" fill="${HET[e] || '#16202f'}">${e}${n ? `H${sub(n)}` : ''}</text></svg>`;
    }
    const pts = heavy.map((i) => at[i].slice(1));
    const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    const rel = (i) => [0, 1, 2].map((k) => at[i][k + 1] - c[k]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const spread = (d) => heavy.reduce((s, i) => s + dot(rel(i), d) ** 2, 0);
    let normal = [0, 0, 1];
    let best = Infinity;
    for (let k = 0; k < 200; k++) {
      const z = 1 - (k + 0.5) / 200;
      const r = Math.sqrt(1 - z * z);
      const d = [r * Math.cos(2.399963 * k), r * Math.sin(2.399963 * k), z];
      const s = spread(d);
      if (s < best) { best = s; normal = d; }
    }
    const ref = Math.abs(normal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
    const e1 = unit(cross(normal, ref));
    const e2 = cross(normal, e1);
    let ux = e1;
    let uy = e2;
    best = -1;
    for (let k = 0; k < 36; k++) {
      const t = (k * Math.PI) / 36;
      const d = e1.map((x, i) => x * Math.cos(t) + e2[i] * Math.sin(t));
      const s = spread(d);
      if (s > best + 1e-9) { best = s; ux = d; uy = e1.map((x, i) => -x * Math.sin(t) + e2[i] * Math.cos(t)); }
    }
    const show = [...heavy, f.leaving].filter((i) => i != null && at[i]);
    if (dot(rel(f.leaving), ux) > 0) { ux = ux.map((x) => -x); uy = uy.map((x) => -x); } // bağlanma yeri solda
    const xy = new Map(show.map((i) => [i, [dot(rel(i), ux), -dot(rel(i), uy)]]));
    const xs = [...xy.values()].map((p) => p[0]);
    const ys = [...xy.values()].map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs) || 1;
    const hh = Math.max(...ys) - Math.min(...ys) || 1;
    const s = Math.min((W - 16) / w, (H - 14) / hh, 15);
    const mx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const my = (Math.max(...ys) + Math.min(...ys)) / 2;
    const P = (i) => { const p = xy.get(i); return [W / 2 + (p[0] - mx) * s, H / 2 + (p[1] - my) * s]; };
    const n1 = (v) => v.toFixed(1);
    let out = '';
    for (const [a, b, o] of f.bonds) {
      if (!xy.has(a) || !xy.has(b)) continue;
      const [x1, y1] = P(a);
      const [x2, y2] = P(b);
      const L = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ox = (-(y2 - y1) / L) * 1.7;
      const oy = ((x2 - x1) / L) * 1.7;
      for (const k of o === 2 ? [-1, 1] : o === 3 ? [-1.5, 0, 1.5] : [0]) out += `M${n1(x1 + ox * k)} ${n1(y1 + oy * k)}L${n1(x2 + ox * k)} ${n1(y2 + oy * k)}`;
    }
    let tx = '';
    for (const i of heavy) {
      const e = at[i][0];
      if (e === 'C') continue;
      const [x, y] = P(i);
      const k = nH(i);
      const lab = `${e}${k ? `H${sub(k)}` : ''}`;
      tx += `<rect x="${n1(x - 3.6 * lab.length)}" y="${n1(y - 5)}" width="${n1(7.2 * lab.length)}" height="10" fill="#fff"/><text x="${n1(x)}" y="${n1(y + 3.5)}" font-size="10" font-weight="600" text-anchor="middle" fill="${HET[e] || '#16202f'}">${lab}</text>`;
    }
    const [lx, ly] = P(f.leaving);
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${out}" stroke="#39465a" stroke-width="1.3" fill="none" stroke-linecap="round"/>${tx}<circle cx="${n1(lx)}" cy="${n1(ly)}" r="2.8" fill="#2563eb"/></svg>`;
  }

  /* ---------- durum ---------- */
  let ctx = null;
  let strip = null;
  let pop = null;
  let popFor = null;
  let ic = null;
  let hint = null;
  let bar = null;
  const btns = {};
  const pickedFrag = { ring: 'benz', group: 'me', residue: 'ala' }; // her seçicide son seçilen parça
  let fragKind = null; // etkin parça aracını hangi düğme açtı
  let jobs = { running: 0, queued: 0 };
  let current = null;

  const GROUPS = { ring: ['ring'], group: ['func', 'ligand', 'user'], residue: ['amino', 'nucleo'] };
  const TITLES = { ring: 'Halkalar', group: 'Gruplar ve ligandlar', residue: 'Amino asitler ve nükleozitler' };

  /**
   * Şerit düğmesi. o: { title, name (düğmenin altındaki kısa ad), run, menu, tool, glyph, icon, size: 'lg' }
   * Adı olan düğme simge + ad olarak çizilir; şerit daralınca grup yalnız simgeye iner (.sm).
   */
  function button(key, o) {
    const b = h('button', { type: 'button', class: `ts-btn${o.name ? ' has-name' : ''}${o.cls ? ` ${o.cls}` : ''}`, id: `ts-${key}`, title: o.title, 'aria-label': o.label || o.title, 'aria-haspopup': o.menu ? 'dialog' : null, 'aria-pressed': o.tool ? 'false' : null, onclick: o.run });
    b.innerHTML = `<span class="ts-ic">${o.glyph ? `<span class="ts-glyph" data-noi18n>${o.glyph}</span>` : svg(o.icon || key)}</span>${o.name ? '<span class="ts-name"></span>' : ''}${o.menu ? '<svg class="ts-caret" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 3.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' : ''}`;
    if (o.name) b.querySelector('.ts-name').textContent = o.name;
    btns[key] = b;
    return b;
  }

  /* ---------- sekmeler ---------- */
  const PREF = 'molview.serit';
  function prefs(patch) {
    let p = {};
    try { p = JSON.parse(root.localStorage.getItem(PREF) || '{}') || {}; } catch { /* bozuk kayıt: varsayılan */ }
    if (!patch) return p;
    p = { ...p, ...patch };
    try { root.localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* depolama kapalı ya da dolu */ }
    return p;
  }
  let body = null; // grupların durduğu satır
  let tabbar = null;
  const panels = {};
  const tabs = {};
  let tab = 'home';

  /** Şerit sekmesi açar. Küçültülmüş şeritte gruplar sahnenin üstünde geçici açılır. */
  function showTab(id, { focus = false, peek = true } = {}) {
    if (!panels[id] || tabs[id].hidden) return;
    const was = tab;
    tab = id;
    for (const k of Object.keys(panels)) {
      panels[k].hidden = k !== id;
      tabs[k].setAttribute('aria-selected', String(k === id));
      tabs[k].tabIndex = k === id ? 0 : -1;
    }
    if (was !== id) closePop();
    if (strip.classList.contains('rb-min')) strip.classList.toggle('rb-peek', peek);
    panels[id].append(btns.more.closest('.ts-group'));
    foldW = -1;
    fold();
    if (focus) tabs[id].focus();
  }
  /** Düğmenin bulunduğu sekmeyi öne getirir (menü, palet ve kısayoldan açılan seçiciler için). */
  function reveal(b) {
    const p = b.closest('.rb-panel');
    if (p && p.dataset.rb !== tab) showTab(p.dataset.rb);
    else if (strip.classList.contains('rb-min')) { strip.classList.add('rb-peek'); foldW = -1; fold(); }
  }
  function minimize(on) {
    strip.classList.toggle('rb-min', on);
    strip.classList.remove('rb-peek');
    const m = strip.querySelector('#rb-min');
    m.setAttribute('aria-expanded', String(!on));
    m.title = T(on ? 'Şeridi aç (Ctrl+F1)' : 'Şeridi küçült (Ctrl+F1)');
    m.setAttribute('aria-label', T(on ? 'Şeridi aç' : 'Şeridi küçült'));
    prefs({ min: on && !(M3D.Panels && M3D.Panels.holds('ribbon')) }); // geçici küçültme saklanmaz
    foldW = -1;
    fold();
  }
  /** Açılır/kapanır pencere bölümleri (Görünüm sekmesindeki "Paneller"). */
  const PANES = {
    lib: { get: () => (root.matchMedia('(max-width: 1180px)').matches ? doc.body.classList.contains('lib-open') : !doc.body.classList.contains('lib-collapsed')), run: () => ctx.run('toggle-library') },
    info: { get: () => !doc.body.classList.contains('info-collapsed'), run: () => ctx.run('toggle-info') },
    tree: { get: () => M3D.Panels.isOpen('doc'), run: () => M3D.Panels.toggle('doc') },
    cube: { get: () => !!(M3D.ViewCube && M3D.ViewCube.isShown()), run: () => M3D.ViewCube && M3D.ViewCube.toggle() },
    insp: { get: () => M3D.Panels.isOpen('insp'), run: () => M3D.Panels.toggle('insp') },
    hist: { get: () => M3D.Panels.isOpen('hist'), run: () => M3D.Panels.toggle('hist') },
    assets: { get: () => M3D.Panels.isOpen('assets'), run: () => M3D.Panels.toggle('assets') },
    anim: { get: () => M3D.Panels.isOpen('anim'), run: () => M3D.Panels.toggle('anim') },
    strips: { get: () => !!(M3D.StageTools && M3D.StageTools.shown('strips')), run: () => M3D.StageTools.toggle('strips') },
    quick: { get: () => !!(M3D.StageTools && M3D.StageTools.shown('quick')), run: () => M3D.StageTools.toggle('quick') },
    filter: { get: () => !!(M3D.StageTools && M3D.StageTools.shown('filter')), run: () => M3D.StageTools.toggle('filter') },
    scale: { get: () => !!(fx() && fx().opts.scale), run: () => fx() && fx().set({ scale: !fx().opts.scale }) },
    bloom: { get: () => !!(fx() && fx().opts.bloom), run: () => fxToggle('bloom') },
    dof: { get: () => !!(fx() && fx().opts.dof), run: () => fxToggle('dof') },
    grid: { get: () => !!(fx() && fx().on('grid')), run: () => fxToggle('grid') },
    shadow: { get: () => !!(fx() && fx().on('shadow')), run: () => fxToggle('shadow') },
  };
  const fx = () => M3D.viewer && M3D.viewer.rfx;
  function fxToggle(k) {
    const f = fx();
    if (!f) return;
    if (!f.available) { ctx.toast(T(f.reason), 'error'); return; }
    if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d');
    f.set({ [k]: !f.on(k) });
    sync();
  }

  function build() {
    const act = (a) => () => ctx.run(a);
    const tool = (name) => () => useTool(name);
    const g = (label, ...kids) => h('div', { class: 'ts-group', role: 'group', 'aria-label': label }, h('div', { class: 'ts-row' }, ...kids), h('span', { class: 'ts-cap', 'aria-hidden': 'true', text: label }));
    const card = (sel, none) => () => { const c = doc.querySelector(sel); if (!c || c.hidden) ctx.toast(T(none), 'info'); else openCard(sel); };
    const pane = (k, name, title, icon) => button(`p-${k}`, { name, title, icon, tool: true, run: () => { PANES[k].run(); sync(); } });
    const click = (sel) => () => { const b = doc.querySelector(sel); ctx.showPanel(); if (b) b.click(); };
    // Kristal kartındaki denetimi şeritten kullanır; kart açılır ki ayarı (olasılık, hkl, tekrar) görünsün
    const crystal = (sel, none) => () => {
      const b = doc.querySelector(sel);
      if (!b) { ctx.toast(T(none), 'info'); return; }
      openCard('#crystal-card');
      b.click();
    };
    const analysis = (k) => () => { openCard('#protein-card'); click(`#pa-tabs [data-pa="${k}"]`)(); };
    const set = (patch) => () => { if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); ctx.update(typeof patch === 'function' ? patch() : patch); };

    const qat = h('div', { class: 'rb-qat', role: 'group', 'aria-label': 'Hızlı erişim' },
      button('new', { title: 'Yeni molekül: seçili parça ya da elementle boş sahnede başla', run: () => startNew() }),
      button('open', { title: 'Yapı dosyası ya da proje aç (Ctrl+O)', run: act('open') }),
      button('save', { title: 'Projeyi kaydet (Ctrl+S)', run: act('save-project') }),
      button('undo', { title: 'Geri al (Ctrl+Z)', run: () => (M3D.History ? M3D.History.undo() : BU().undo()) }),
      button('redo', { title: 'Yinele (Ctrl+Y)', run: () => (M3D.History ? M3D.History.redo() : BU().redo()) }));

    /** Üst üste üç (ya da iki) küçük satır: simge + ad. */
    const col = (...kids) => h('div', { class: `ts-stack${kids.length < 3 ? ' two' : ''}` }, ...kids);
    const anim = (fn, ...a) => () => { M3D.Panels.show('anim'); if (M3D.AnimUI) M3D.AnimUI[fn](...a); };
    const move = (m) => () => { if (!current) { ctx.toast(T('Önce bir molekül açın.'), 'error'); return; } if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); M3D.MoveTool.toggle(m); };
    const pick = (c, ...a) => () => { if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); M3D.Selection.run(c, ...a); };

    const TABS = [
      ['home', 'Ana sayfa', [
        g('Belgeler',
          button('h-new', { name: 'Yeni', icon: 'new', title: 'Yeni molekül: seçili parça ya da elementle boş sahnede başla', run: () => startNew() }),
          col(button('h-get', { name: 'Getir', icon: 'get', title: 'Getir: ad, SMILES ya da protein koduyla yapı ara ve aç (/)', run: act('focus-search') }),
            button('h-open', { name: 'Aç', icon: 'open', title: 'Yapı dosyası ya da proje aç (Ctrl+O)', run: act('open') }),
            button('h-recent', { name: 'Son açılanlar', icon: 'recent', title: 'Son açılan yapılar', menu: true, run: () => openPop('h-recent') })),
          col(button('h-share', { name: 'Paylaş', icon: 'share', title: 'Paylaş: PNG, STL, GLB, PDF, yapı dosyası ya da proje olarak dışa aktar (Ctrl+Shift+E)', run: act('export-dialog') }),
            button('h-save', { name: 'Kaydet', icon: 'save', title: 'Projeyi kaydet (Ctrl+S)', run: act('save-project') }),
            button('h-saveas', { name: 'Farklı kaydet', icon: 'saveas', title: 'Projeyi başka bir dosyaya kaydet', run: act('save-project-as') })),
          button('h-docs', { name: 'Belgeler', icon: 'docs', title: 'Açık belgeler', menu: true, run: () => openPop('h-docs') }),
          button('h-close', { name: 'Kapat', icon: 'close', title: 'Etkin belgeyi kapat (Ctrl+W)', run: act('tab:close') })),
        g('Seç',
          button('select', { name: 'Seç', title: 'Seç: atoma tıklayınca süzgece göre seçilir; Ctrl ekler, Alt çıkarır (Esc)', tool: true, run: () => { M3D.MoveTool.set(null); useTool('select'); } }),
          col(button('h-all', { name: 'Tümünü seç', icon: 'all', title: 'Görünen bütün atomları seç (Ctrl+A)', run: pick('all') }),
            button('h-none', { name: 'Seçimi kaldır', icon: 'none', title: 'Seçimi kaldır (Esc)', run: pick('none') })),
          col(button('h-group', { name: 'Grupla', icon: 'grouping', title: 'Seçili atomlardan adlı bir grup oluştur (Ctrl+G)', run: act('sel-group') }),
            button('h-exp', { name: 'Dışa aktar', icon: 'expsel', title: 'Yalnız seçili atomları dosyaya kaydet', run: act('sel-export') })),
          button('h-find', { name: 'Bul', icon: 'find', title: 'Belgede ara: ad ya da sorgu (zincir A, kalıntı 3-20, 5 Å ligand)', run: act('tree-find') })),
        g('Düzenle',
          button('move', { name: 'Taşı', title: 'Taşı: seçili atomları oklarla taşı, halkalarla döndür (seçim yoksa bütün yapı)', tool: true, run: move('move') }),
          button('twist', { name: 'Bük', title: 'Bük: dönebilen bağın ortasındaki tutamağı sürükleyerek burulma açısını değiştir', tool: true, run: move('twist') }),
          button('h-add', { name: 'Ekle', icon: 'add', title: 'Element, halka, grup, kalıntı ya da ek yapı ekle', menu: true, run: () => openPop('h-add') }),
          button('delete', { name: 'Sil', title: 'Sil: seçili atomları siler; seçim yoksa tıklanan atomu ve hidrojenlerini siler', tool: true, run: () => { if (BU()._sel().length && usable()) BU().deleteSel(); else useTool('delete'); } }),
          col(button('label', { name: 'Etiket', title: 'Atom etiketleri', menu: true, run: () => openPop('label') }),
            button('measure', { name: 'Ölç', title: 'Mesafe, açı ya da dihedral ölç', menu: true, run: () => openPop('measure') }))),
        g('Benzetim',
          button('clean', { name: 'İyileştir', icon: 'minimize', title: 'Düzelt: yapıyı kuvvet alanıyla iyileştirir', run: () => edit(() => BU().clean()) }),
          button('h-store', { name: 'Konumu sakla', icon: 'store', title: 'Atomların şu anki konumunu konformasyon olarak belgeye ekle', run: act('conf-store') }),
          col(button('sim-add', { name: 'Benzetici', icon: 'simadd', title: 'Benzetici: canlı dinamik ya da canlı iyileştirme, sıcaklık ve hız', menu: true, run: () => openPop('sim-add') }),
            button('sim-run', { name: 'Başlat', icon: 'play', title: 'Canlı benzetimi başlat; atomu tutup çekebilirsiniz (görsel benzetim)', run: () => { if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); M3D.LiveSim.start(); } }),
            button('sim-stop', { name: 'Durdu', icon: 'stop', title: 'Canlı benzetimi durdur ve son konumu yapıya yaz', tool: true, run: () => M3D.LiveSim.stop() }))),
        g('Diyagram ve not', col(
          button('h-diagram', { name: 'Diyagram', icon: 'diagram', title: 'Etkileşim diyagramı: seçili ligandın (seçim yoksa bütün ligandların) çevresiyle etkileşimlerini 2B çiz', run: act('diagram') }),
          button('h-note', { name: 'Not ekle', icon: 'note', title: 'Seçili atomlara sahnede görünen bir not iliştir', menu: true, run: () => openPop('h-note') }))),
        g('Yenilikler', button('h-news', { name: 'Yenilikler', icon: 'news', title: 'Bu sürümde neler yeni', run: act('news') })),
        g('Sık kullanılanlar',
          col(button('f-ribbon', { name: 'Kurdele', icon: 'residue', title: 'Proteini kurdele olarak göster', run: act('fav-ribbon') }),
            button('f-site', { name: 'Bağlanma cebi', icon: 'steric', title: 'Ligandın 5 Å çevresindeki kalıntıları seç ve göster', run: act('fav-site') }),
            button('f-rec', { name: 'Reseptör', icon: 'surface', title: 'Proteinin bütün atomlarını (ligand ve su dışında) seç', run: act('fav-receptor') }))),
      ]],
      ['edit', 'Düzenle', [
        g('Yapı ekle',
          button('element', { name: 'Element', glyph: 'C', title: 'Element: atomu seçtiğiniz elemente çevirir', menu: true, tool: true, run: () => openPop('element') }),
          button('ring', { name: 'Halka', title: 'Halka ekle', menu: true, tool: true, run: () => openPop('ring') }),
          button('group', { name: 'Grup', title: 'Fonksiyonel grup ya da ligand ekle', menu: true, tool: true, run: () => openPop('group') }),
          button('residue', { name: 'Kalıntı', title: 'Amino asit ya da nükleozit ekle', menu: true, tool: true, run: () => openPop('residue') }),
          button('builder', { name: 'Yapı kurucular', title: 'Yapı kurucular: polimer zinciri, dilim (yüzey) ve adsorpsiyon, çözücü kutusu', run: act('builder-card') })),
        g('Atom',
          button('addh', { name: 'H ekle', title: 'Eksik hidrojenleri tamamla', run: () => edit(() => BU().hydrogens(true)) }),
          button('remh', { name: 'H çıkar', title: 'Hidrojenleri çıkar', run: () => edit(() => BU().hydrogens(false)) }),
          button('charge', { name: 'Yük', title: 'Seçili atomların biçimsel yükü', menu: true, run: () => openPop('charge') })),
        g('Geometri',
          button('bond', { name: 'Bağ', title: 'Bağ: iki atom seçip uzunluğu ve bağ derecesini değiştir', tool: true, run: tool('bond') }),
          button('angle', { name: 'Açı', title: 'Açı: üç atom seçip açıyı değiştir', tool: true, run: tool('angle') }),
          button('dihedral', { name: 'Dihedral', title: 'Dihedral: dört atom seçip burulma açısını değiştir', tool: true, run: tool('dihedral') }),
          button('mirror', { name: 'Ayna görüntüsü', title: 'Molekülün ayna görüntüsünü al', run: act('mirror') }),
          button('coords', { name: 'Koordinatlar', title: 'Kartezyen koordinatlar ve Z-matrisi', run: act('coord-tables') })),
        g('Seçim',
          button('box', { name: 'Alan seç', title: 'Dikdörtgenle seç: sürükleyerek atom seçer (Shift ekler, Ctrl çıkarır)', tool: true, run: () => useTool('box') }),
          col(button('s-up', { name: 'Üst düzey', icon: 'up', title: 'Seçimi genişlet: atom → halka ya da kalıntı → zincir → molekül', run: pick('up') }),
            button('s-link', { name: 'Bağlı atomlar', icon: 'bond', title: 'Seçime bağlı komşu atomları ekle', run: pick('linked') }),
            button('s-inv', { name: 'Tersini seç', icon: 'invert', title: 'Seçili olmayan atomları seç', run: pick('invert') })),
          col(button('s-mol', { name: 'Molekül', icon: 'group', title: 'Seçili atomların bulunduğu molekülün tamamını seç', run: pick('molecule') }),
            button('s-sim', { name: 'Benzer atomlar', icon: 'multi', title: 'Aynı element ve aynı komşulukta olan atomları seç', run: pick('similar') }),
            button('s-near', { name: '5 Å içindekiler', icon: 'steric', title: 'Seçimin 5 Å çevresindeki atomları seç', run: pick('near', 5) }))),
      ]],
      ['view', 'Görselleştirme', [
        g('Gösterim',
          button('style', { name: 'Stil', title: 'Gösterim biçimi: top-çubuk, çubuk, tel, dolu küre, kurdele', menu: true, run: () => openPop('style') }),
          button('color', { name: 'Renk', title: 'Renklendirme ve zemin', menu: true, run: () => openPop('color') }),
          button('surface', { name: 'Yüzey', title: 'Moleküler yüzey', menu: true, run: () => openPop('surface') })),
        g('İşleme',
          pane('bloom', 'Parlama', 'Parlama (bloom): en parlak yerler çevresine ışık yayar', 'bloom'),
          pane('dof', 'Alan derinliği', 'Alan derinliği: odağın önü ve arkası bulanıklaşır', 'dof'),
          col(pane('grid', 'Zemin ızgarası', 'Zemin ızgarasını göster ya da gizle', 'floor'),
            pane('shadow', 'Gölge', 'Zemine düşen gölgeyi göster ya da gizle', 'shadow'),
            button('rfx', { name: 'İşleme ayarları', icon: 'gear', title: 'İşleme ayarları: parlama eşiği ve gücü, odak, ızgara, gölge', run: act('settings:isleme') })),
          button('mode', { name: 'Kip', title: 'Görünüm kipi: yumuşak gölge, ana çizgi, yayın, izdüşüm, stereo', menu: true, run: () => openPop('mode') })),
        g('Bakış',
          button('fit', { name: 'Sığdır', title: 'Bütün yapıyı ekrana sığdır (R)', run: act('reset') }),
          button('zoom', { name: 'Yakınlaş', title: 'Yakınlaş: seçime, çizilen alana, liganda', menu: true, run: () => openPop('zoom') }),
          button('look', { name: 'Yön', title: 'Eksen boyunca bak', menu: true, run: () => openPop('look') }),
          button('views', { name: 'Kayıtlı', title: 'Kayıtlı görünümler', menu: true, run: () => openPop('views') }),
          button('spin', { name: 'Döndür', title: 'Kendi çevresinde döndür (Boşluk)', tool: true, run: act('spin') })),
        g('Karşılaştır',
          button('multi', { name: 'Yan yana', title: 'Yan yana görünüm: yapıları birlikte döndürerek karşılaştır', run: act('multi-view') }),
          button('newman', { name: 'Newman', title: 'Newman izdüşümü: iki ya da dört atom seçin', run: act('newman') })),
        g('Kaydet',
          button('image', { name: 'Görüntü', title: 'Görüntü olarak kaydet', run: act('save-image') }),
          button('export', { name: 'Dışa aktar', title: 'Dışa aktar (Ctrl+Shift+E)', run: act('export-dialog') })),
      ]],
      ['anim', 'Animasyon', [
        g('Sunum',
          button('a-new', { name: 'Yeni sunum', icon: 'show', title: 'Belgeye yeni bir sunum ekle', run: anim('add') }),
          button('a-play', { name: 'Oynat', icon: 'play', title: 'Sunumu oynat ya da durdur (Animatörde Boşluk)', run: anim('toggle') }),
          pane('anim', 'Animatör', 'Animatör panelini göster ya da gizle (Alt+7)', 'panim')),
        g('Yapı efektleri',
          button('a-appear', { name: 'Belir', icon: 'appear', title: 'Seçimi yavaşça görünür yapar', run: anim('effect', 'appear') }),
          button('a-vanish', { name: 'Kaybol', icon: 'vanish', title: 'Seçimi yavaşça görünmez yapar', run: anim('effect', 'disappear') }),
          button('a-rotate', { name: 'Döndür', icon: 'orbit', title: 'Seçimi bir eksen çevresinde döndürür', run: anim('effect', 'rotate') }),
          button('a-rock', { name: 'Salla', icon: 'rock', title: 'Seçimi ileri geri sallar', run: anim('effect', 'rock') }),
          button('a-assemble', { name: 'Birleştir', icon: 'shape', title: 'Parçalar dışarıdan gelip yapıyı oluşturur', run: anim('effect', 'assemble') })),
        g('Kamera',
          button('a-cam', { name: 'Kamera taşı', icon: 'camera', title: 'Kamera anahtar kareler arasında yol alır', run: anim('effect', 'camMove') }),
          button('a-orbit', { name: 'Yörünge', icon: 'spin', title: 'Kamera yapının çevresinde döner', run: anim('effect', 'camOrbit') })),
        g('Yol',
          button('a-path', { name: 'Yol al', icon: 'path', title: 'Yol al: konformasyonlardan, çok modelli dosyadan ya da biten hesaptan', menu: true, run: () => openPop('a-path') })),
        g('Kayıt',
          button('a-export', { name: 'Sunumu kaydet', icon: 'movie', title: 'Sunumu MP4, WebM, GIF ya da kare kare görüntü olarak kaydet', run: anim('exportDialog') }),
          button('movie', { name: 'Döndürme videosu', icon: 'spin', title: 'Döndürme ya da görünüm turu videosu', run: act('movie') })),
      ]],
      ['bio', 'Biyoloji', [
        g('Protein gösterimi',
          button('m-cartoon', { name: 'Kurdele', icon: 'residue', title: 'Kurdele gösterimi', run: set({ rep: 'cartoon' }) }),
          button('m-side', { name: 'Yan zincir', icon: 'group', title: 'Kurdele ve yan zincirler', run: set({ rep: 'cartoon-sc' }) }),
          button('m-trace', { name: 'Omurga izi', icon: 'profile', title: 'Omurga izi gösterimi', run: set({ rep: 'trace' }) })),
        g('Protein rengi',
          button('m-ss', { name: 'İkincil yapı', icon: 'color', title: 'İkincil yapıya göre renklendir', run: set({ color: 'ss' }) }),
          button('m-chain', { name: 'Zincir', icon: 'multi', title: 'Zincire göre renklendir', run: set({ color: 'chain' }) }),
          button('m-hydro', { name: 'Hidrofobiklik', icon: 'surface', title: 'Hidrofobikliğe göre renklendir', run: set({ color: 'hydro' }) })),
        g('Göster',
          button('m-lig', { name: 'Ligand', icon: 'ring', title: 'Ligandları göster ya da gizle', tool: true, run: set(() => ({ ligands: !ctx.state().ligands })) }),
          button('m-water', { name: 'Su', icon: 'water', title: 'Su moleküllerini göster ya da gizle', tool: true, run: set(() => ({ showWater: !ctx.state().showWater })) }),
          button('m-pocket', { name: 'Cep', icon: 'steric', title: 'Ligand cebini göster ya da gizle', tool: true, run: set(() => ({ pocket: !ctx.state().pocket })) })),
        g('Protein çözümleme',
          button('m-seq', { name: 'Dizi', icon: 'totable', title: 'Amino asit dizisi', run: analysis('seq') }),
          button('m-ix', { name: 'Etkileşim', icon: 'bond', title: 'Etkileşimler: hidrojen bağları ve tuz köprüleri', run: analysis('ix') }),
          button('m-diagram', { name: 'Diyagram', icon: 'diagram', title: 'Etkileşim diyagramı: ligandın çevresiyle etkileşimlerini 2B çiz, düzenle, kaydet', run: act('diagram') }),
          button('m-rama', { name: 'Ramachandran', icon: 'spectrum2', title: 'Ramachandran grafiği', run: analysis('rama') }),
          button('m-find', { name: 'Cep ara', icon: 'zoom', title: 'Bağlanma cebi araması', run: analysis('pocket') })),
        g('Yerleştirme',
          button('dock', { name: 'Yerleştirme', title: 'Yerleştirme: ligandı protein cebine yerleştir', run: () => ctx.setView('dock') })),
        g('Benzetim çözümleme',
          button('fel-bio', { name: 'Serbest enerji', icon: 'fel', title: 'Serbest enerji yüzeyi: sahnedeki molekülün havzaları, engelleri ve temsilci yapıları; dosya gerekmez', run: () => ctx.setView('fel') })),
      ]],
      ['compute', 'Hesaplama', [
        g('Hesap',
          button('compute', { name: 'Hesapla', cls: 'ts-main', title: 'Hesapla: açık molekül için hesap kur ve çalıştır', run: act('calc-setup') }),
          button('lastresult', { name: 'Sonuç', title: 'Son hesap sonucunu aç', run: act('calc-results') })),
        g('Yeni hesap',
          ...[['sp', 'Tek nokta', 'Tek nokta enerji'], ['opt', 'İyileştir', 'Geometri iyileştirme'], ['optfreq', 'Frekans', 'İyileştirme ve frekans'], ['td', 'UV-Vis', 'Uyarılmış durumlar (UV-Vis)'], ['nmr', 'NMR', 'NMR perdelemesi ve kimyasal kayma'], ['ts', 'Geçiş durumu', 'Geçiş durumu araması'], ['conformers', 'Konformer', 'Konformer araması']]
            .map(([k, name, title]) => button(`job-${k}`, { name, title, icon: `job_${k}`, run: act(`calc-job:${k}`) }))),
        g('Sonuçlar',
          button('calcs', { name: 'Tüm hesaplar', title: 'Bütün hesapların listesi', run: act('calc-all') }),
          button('calctable', { name: 'Sonuç tablosu', title: 'İşler arası sonuç tablosu', run: act('calc-table') }),
          button('fel', { name: 'Serbest enerji', title: 'Serbest enerji yüzeyi: sahnedeki molekülün havzaları, engelleri ve temsilci yapıları; dosya gerekmez', run: () => ctx.setView('fel') }),
          button('kinetics', { name: 'Hız ve kinetik', title: 'Kinetik: hız sabiti, tünelleme ve kinetik model', run: act('calc-kinetics') })),
        g('Dosya',
          button('calcimport', { name: 'İçe aktar', title: 'Harici hesap dosyasını içe aktar', run: act('calc-import') }),
          button('convert', { name: 'Dönüştür', title: 'Biçim dönüştürücü', run: act('calc-convert') })),
      ]],
      ['apps', 'Uygulamalar', [
        g('Yapı çözümleme',
          button('sym', { name: 'Simetri', title: 'Simetri: nokta grubu ve simetrileştirme', run: () => openCard('#sym-card') }),
          button('symel', { name: 'Simetri öğeleri', title: 'Simetri öğeleri: eksenleri, düzlemleri ve merkezi 3B\'de göster', run: () => openCard('#sym-card') }),
          button('shape', { name: 'Halka ve çokyüzlü', title: 'Halkalar, düzlemler ve eşgüdüm çokyüzlüleri', run: () => openCard('#shape-card') }),
          button('steric', { name: 'Sterik', title: 'Sterik çözümleme: gömülü hacim, sterik harita, koni açısı, Sterimol', run: () => openCard('#steric-card') })),
        g('Kimya',
          button('pka', { name: 'pKa ve tautomer', title: 'pKa ve tautomer: iyonlaşabilir merkezler, pH\'a göre yük ve mikro-tür dağılımı, tautomer sıralaması', run: act('pka-card') }),
          button('predict', { name: 'ADMET', title: 'Tahmini zararlılık ve ADMET', run: card('#predict-card', 'Bu yapı için tahmin yok.') }),
          button('safety', { name: 'Güvenlik', title: 'Güvenlik ve mevzuat', run: card('#safety-card', 'Bu yapı için güvenlik kaydı yok.') }),
          button('drug', { name: 'İlaç bilgileri', title: 'İlaç ve tıbbi bilgiler: endikasyon, sınıf, uyarılar, geliştirme aşaması, klinik çalışma sayıları', run: card('#drug-card', 'Bu yapı için ilaç bilgisi kartı yok.') })),
        g('Spektrum',
          button('spectrum2', { name: 'Ham spektrum', title: 'Ham spektrum ve doğrulama: ölçülen NMR verisini işler, tepe ve integral listesi çıkarır, yapıyla karşılaştırıp puanlar', run: act('nmr-card') }),
          button('mass', { name: 'Kütle', title: 'Kütle spektrumu ve analitik hesaplayıcılar', run: card('#analytics-card', 'Önce bir molekül açın.') }),
          button('measured', { name: 'Ölçülmüş spektrumlar', title: 'Ölçülmüş spektrumlar: yayımlanmış NMR, kütle, IR, Raman ve UV kayıtları, görselleri ve tepe listeleri', run: card('#spectra-card', 'Bu yapı için spektrum kartı yok.') })),
        g('Tablo',
          button('table', { name: 'Tablo aç', title: 'Toplu molekül analizi: CSV/Excel/SDF içe aktar, özellik hesapla, süz', run: () => ctx.setView('table') }),
          button('totable', { name: 'Tabloya kaydet', title: 'Molekülün hesaplanan değerlerini tabloya kaydet', run: act('info-to-table') })),
        g('Belge',
          button('report', { name: 'Rapor', title: 'Proje raporu ve çalışma notu', run: act('view-report') }),
          button('protocol', { name: 'Protokol', title: 'Laboratuvar protokolleri', run: () => ctx.setView('protocol') })),
        g('Betikler',
          button('script', { name: 'Betik', title: 'Betik konsolu: küçük betiklerle uygulamayı sür, eklentileri çalıştır', run: act('script-console') })),
      ]],
      ['iface', 'Arayüz', [
        g('Paneller',
          pane('tree', 'Belge', 'Belge ağacını göster ya da gizle (Alt+1)', 'ptree'),
          pane('lib', 'Kütüphane', 'Kütüphane panelini göster ya da gizle (Ctrl+L)', 'plib'),
          pane('insp', 'Denetçi', 'Denetçiyi göster ya da gizle (Alt+2)', 'pinsp'),
          pane('info', 'Bilgi', 'Bilgi panelini göster ya da gizle (Ctrl+Shift+L)', 'pinfo'),
          pane('hist', 'Geçmiş', 'Geçmiş panelini göster ya da gizle (Alt+3)', 'phist'),
          pane('assets', 'Varlıklar', 'Varlıklar panelini göster ya da gizle (Alt+4)', 'passets'),
          button('p-anim2', { name: 'Animatör', icon: 'panim', title: 'Animatör panelini göster ya da gizle (Alt+7)', tool: true, run: () => { PANES.anim.run(); sync(); } })),
        g('Sahne',
          pane('cube', 'Yön küpü', 'Yön küpünü göster ya da gizle', 'pcube'),
          col(pane('filter', 'Seçim süzgeci', 'Seçim süzgeci çubuğunu göster ya da gizle', 'select'),
            pane('quick', 'Hızlı erişim', 'Hızlı erişim çubuğunu göster ya da gizle', 'simadd'),
            pane('strips', 'Yan şeritler', 'Sahnenin iki yanındaki araç şeritlerini göster ya da gizle (sağ tık: düğme ekle, çıkar)', 'strips')),
          pane('scale', 'Ölçek', 'Ölçek çubuğunu göster ya da gizle', 'scale')),
        g('Ayarlar',
          button('settings', { name: 'Ayarlar', icon: 'gear', title: 'Ayarlar (Ctrl+,)', run: act('settings') }),
          button('dockreset', { name: 'Düzeni sıfırla', icon: 'multi', title: 'Panelleri ve şeritleri ilk haline getir', run: act('layout-reset') })),
      ]],
      ['help', 'Yardım', [
        g('Yardım',
          button('keys', { name: 'Kısayollar', title: 'Klavye kısayolları (F1)', run: act('shortcuts') }),
          button('guide', { name: 'Hesap rehberi', icon: 'help', title: 'Hesap ekranı rehberi', run: act('calc-guide') }),
          button('tips', { name: 'İpuçları', icon: 'tip', title: 'Sahnede ipucu kartını göster', run: act('tips') })),
        g('Uygulama',
          button('news2', { name: 'Yenilikler', icon: 'news', title: 'Bu sürümde neler yeni', run: act('news') }),
          button('licenses', { name: 'Lisanslar', icon: 'law', title: 'Kullanılan yazılım ve verilerin lisansları', run: act('licenses') }),
          button('feedback', { name: 'Geri bildirim', title: 'Hata bildir ya da öneri gönder (tarayıcıda açılır)', run: act('feedback') })),
      ]],
      ['crystal', 'Kristal', [
        g('Kristal',
          button('crystal', { name: 'Birim hücre', title: 'Kristal: birim hücre, ısıl elipsoit, Miller düzlemi, toz deseni', run: () => (doc.querySelector('#crystal-card').hidden ? ctx.toast('Bu araçlar için bir kristal yapı (CIF) açın.', 'error') : openCard('#crystal-card')) }),
          button('x-fill', { name: 'Hücreyi doldur', icon: 'cube', title: 'Simetriyi uygulayıp hücreyi karttaki tekrar sayısıyla doldurur ve yeni sekmede açar', run: crystal('#cr-super') }),
          button('x-poly', { name: 'Çokyüzlü', icon: 'shape', title: 'Eşgüdüm çokyüzlüleri', run: () => openCard('#shape-card') })),
        g('Kristal gösterimi',
          button('x-ell', { name: 'Elipsoit', icon: 'steric', title: 'Isıl elipsoitleri göster ya da gizle', run: crystal('#cr-ell', 'Bu dosyada ısıl titreşim değerleri yok.') }),
          button('x-hkl', { name: 'Miller düzlemi', icon: 'mirror', title: 'Kartta yazan (hkl) indisli örgü düzlemini sahneye ekler', run: crystal('#cr-plane') })),
        g('Kristal çözümleme',
          button('x-xrd', { name: 'Toz deseni', icon: 'spectrum2', title: 'Hesaplanan toz kırınım deseni', run: crystal('#cr-powder') }),
          button('x-hirsh', { name: 'Temas yüzeyi', icon: 'surface', title: 'Hirshfeld yüzeyi: komşu moleküllerle temaslar, parmak izi grafiği, boşluklar', run: crystal('#cr-hirshfeld') }),
          button('x-slab', { name: 'Yüzey dilimi', icon: 'builder', title: 'Dilim (yüzey) ve adsorpsiyon kurucu', run: act('builder-card') })),
      ], 'crystal'],
    ];

    tabbar = h('div', { class: 'rb-tabs', role: 'tablist', 'aria-label': 'Şerit sekmeleri' });
    body = h('div', { class: 'rb-body' });
    for (const [id, name, groups, when] of TABS) {
      tabs[id] = h('button', { type: 'button', role: 'tab', class: `rb-tab${when ? ' rb-ctx' : ''}`, id: `rb-tab-${id}`, 'aria-controls': `rb-${id}`, 'aria-selected': 'false', tabindex: '-1', hidden: !!when, text: name });
      tabs[id].addEventListener('click', () => {
        if (id === tab && strip.classList.contains('rb-peek')) { strip.classList.remove('rb-peek'); return; }
        showTab(id);
      });
      tabs[id].addEventListener('dblclick', () => minimize(!strip.classList.contains('rb-min')));
      panels[id] = h('div', { class: 'rb-panel', role: 'tabpanel', id: `rb-${id}`, 'data-rb': id, 'aria-labelledby': `rb-tab-${id}`, hidden: true }, ...groups);
      tabbar.append(tabs[id]);
      body.append(panels[id]);
    }
    tabbar.addEventListener('keydown', (e) => {
      const list = Object.keys(tabs).filter((k) => !tabs[k].hidden);
      const i = list.indexOf(tab);
      const to = { ArrowRight: list[(i + 1) % list.length], ArrowLeft: list[(i - 1 + list.length) % list.length], Home: list[0], End: list[list.length - 1] }[e.key];
      if (!to || !e.target.closest('[role="tab"]')) return;
      e.preventDefault();
      showTab(to, { focus: true });
    });
    body.addEventListener('contextmenu', (e) => { const k = M3D.Workbench.keyOf(e.target); if (k && k !== 'more' && M3D.StageTools) { e.preventDefault(); M3D.StageTools.pinMenu(k, e); } });
    const more = h('div', { class: 'ts-group ts-more', hidden: true }, h('div', { class: 'ts-row' }, button('more', { title: 'Sığmayan araçlar', menu: true, run: () => openPop('more') })));
    const min = h('button', { type: 'button', class: 'rb-ico', id: 'rb-min', html: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14.500 6-6 6 6"/></svg>', onclick: () => minimize(!strip.classList.contains('rb-min')) });
    const tail = h('div', { class: 'rb-tail' });
    const find = doc.getElementById('open-palette'); // komut arama kutusu sekme satırının sağında
    tail.append(h('button', { type: 'button', class: 'rb-fb', id: 'rb-feedback', title: 'Hata bildir ya da öneri gönder (tarayıcıda açılır)', onclick: act('feedback') }, h('i', { html: svg('feedback') }), h('span', { text: 'Geri bildirim' })));
    if (find) tail.append(find);
    tail.append(min);
    views = doc.getElementById('rb-views'); // Tablo, Yerleştirme, Serbest enerji, ADMET, Hesap: Yardım sekmesinin yanında
    mid = h('div', { class: 'rb-mid' }, tabbar);
    if (views) mid.append(views);
    mid.addEventListener('wheel', (e) => { if (e.deltaX || mid.scrollWidth <= mid.clientWidth + 1) return; e.preventDefault(); mid.scrollLeft += e.deltaY; }, { passive: false });
    spill = h('button', { type: 'button', class: 'rb-ico', id: 'rb-over', title: 'Sığmayan sekmeler ve ekranlar', 'aria-label': 'Sığmayan sekmeler ve ekranlar', 'aria-haspopup': 'menu', hidden: true, text: '»', onclick: overMenu });
    tail.prepend(spill);
    strip.append(h('div', { class: 'rb-head' }, qat, mid, tail), body);
    panels.home.append(more);
    if (root.ResizeObserver) new root.ResizeObserver(() => { fold(); fitHead(); }).observe(strip);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fitHead);
    showTab('home', { peek: false });
    minimize(!!prefs().min);
  }

  /* Sekme satırı: sığmadıkça sırayla arama kutusu simgeye iner, geri bildirim yazısı kalkar, aralar daralır; yine sığmazsa satır kayar ve "»" menüsü açılır */
  let mid = null;
  let views = null;
  let spill = null;
  const clipped = () => {
    const r = mid.getBoundingClientRect();
    return [...mid.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); });
  };
  function overMenu() {
    const r = spill.getBoundingClientRect();
    M3D.ctxMenu(r.left, r.bottom + 2, clipped().map((b) => ({ label: b.textContent, run: () => { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); b.click(); } })));
  }
  function fitHead() {
    if (!mid || !strip.clientWidth) return;
    const wide = () => mid.scrollWidth > mid.clientWidth + 1;
    spill.hidden = true;
    strip.classList.remove('rb-t1', 'rb-t2', 'rb-t3', 'rb-t4');
    for (const k of ['rb-t1', 'rb-t2', 'rb-t3', 'rb-t4']) if (wide()) strip.classList.add(k);
    spill.hidden = !wide();
  }

  /* Dar pencerede sağdan başlayarak önce düğme adları kalkar (yalnız simge), yetmezse düğmeler "»" menüsüne geçer */
  let folded = [];
  let foldW = -1;
  function fold() {
    const W = strip.clientWidth;
    if (!W || W === foldW) return;
    foldW = W;
    closePop();
    const panel = panels[tab];
    const more = btns.more.closest('.ts-group');
    const groups = [...panel.querySelectorAll('.ts-group:not(.ts-more)')];
    const all = groups.flatMap((g) => [...g.querySelectorAll('.ts-btn')]);
    for (const b of all) b.hidden = false;
    for (const g of groups) { g.hidden = false; g.classList.remove('sm'); }
    more.hidden = true;
    folded = [];
    if (!panel.clientWidth) return; // küçültülmüş şerit
    const over = () => panel.scrollWidth > panel.clientWidth + 1;
    for (let i = groups.length - 1; i >= 0 && over(); i--) groups[i].classList.add('sm');
    if (!over()) return;
    more.hidden = false;
    for (let i = all.length - 1; i > 0 && over(); i--) {
      all[i].hidden = true;
      folded.unshift(all[i]);
      const own = all[i].closest('.ts-group');
      if (own.querySelectorAll('.ts-btn:not([hidden])').length === 0) own.hidden = true;
    }
  }

  /* ---------- araçlar ---------- */
  const usable = () => {
    if (current && current.info && current.info.isMacro) { ctx.toast(T('Kurucu araçları küçük moleküllerde çalışır; önce bir molekül açın ya da Yeni molekül deyin.'), 'error'); return false; }
    return true;
  };
  function useTool(name, o) {
    closePop();
    if (M3D.MoveTool && M3D.MoveTool.on) M3D.MoveTool.set(null);
    if (name === 'box') {
      if (ctx.view() !== '3d' && ctx.view() !== 'split') ctx.setView('3d');
      const card = doc.getElementById('build-card');
      if (BU().boxSelect() && card && !card.open) openCard('#build-card');
      return;
    }
    if (ctx.view() !== '3d' && ctx.view() !== 'split' && name !== 'select') ctx.setView('3d');
    if (name !== 'select' && !current) { BU().startWith(o || {}); }
    if (!BU().setTool(BU().tool === name && !o ? 'select' : name, o)) return;
    if (name !== 'fragment') fragKind = null;
    sync();
  }
  /** Araçtan çıkar; dikdörtgen seçimde seçilen atomlar kalır. */
  const leave = () => { if (M3D.LiveSim && M3D.LiveSim.on) M3D.LiveSim.stop(); else if (M3D.MoveTool && M3D.MoveTool.on) M3D.MoveTool.set(null); else if (BU().boxing) BU().boxSelect(false); else useTool('select'); };
  /** Seçime bağlı olmayan düzenleme (H tamamla, temizle): düzenleme kipi açık değilse de çalışır. */
  function edit(fn) {
    if (!current) { ctx.toast(T('Önce bir molekül açın.'), 'error'); return; }
    if (usable()) fn();
  }
  function startNew() {
    closePop();
    if (ctx.view() !== '3d' && ctx.view() !== 'split') ctx.setView('3d');
    const t = BU().tool;
    const opt = t === 'fragment' && fragKind ? { frag: pickedFrag[fragKind] } : { el: BU().element === 'H' ? 'C' : BU().element };
    if (ctx.fresh) ctx.fresh(() => BU().startWith(opt)); else BU().startWith(opt); // yeni molekül yeni sekmede
    ctx.toast(T('Yeni molekül hazır. Halka, grup ya da element seçip bir hidrojene tıklayarak büyütün.'), 'info');
  }
  function openCard(sel) {
    ctx.showPanel();
    const c = doc.querySelector(sel);
    if (!c) return;
    c.open = true;
    c.scrollIntoView({ block: 'start', behavior: 'smooth' });
    c.classList.add('flash');
    setTimeout(() => c.classList.remove('flash'), 1200);
  }

  /* ---------- açılır seçiciler ---------- */
  function closePop() {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    if (popFor) popFor.setAttribute('aria-expanded', 'false');
    popFor = null;
  }
  function openPop(kind, from = null) {
    const b = from || btns[kind];
    if (popFor === b) { closePop(); return; }
    closePop();
    if (kind !== 'more' && !from) reveal(b);
    if ((kind === 'element' || GROUPS[kind]) && !usable()) return;
    pop.textContent = '';
    pop.className = `ts-pop ts-pop-${kind}`;
    if (kind === 'element') fillElements();
    else if (kind === 'measure') fillMeasure();
    else if (kind === 'more') fillMore();
    else if (GROUPS[kind]) fillFrags(kind);
    else if (LOCAL[kind]) LOCAL[kind]();
    else ctx.menu(kind, pop, { h, close: closePop, item });
    pop.hidden = false;
    popFor = b;
    b.setAttribute('aria-expanded', 'true');
    place();
    const first = pop.querySelector('[aria-pressed="true"], [aria-checked="true"], button');
    if (first) first.focus({ preventScroll: true });
  }
  /** Açık seçiciyi düğmesinin altına yerleştirir (düğme "»" içindeyse onun altına). */
  function place() {
    const own = popFor.closest('.ts-group');
    const r = (popFor.hidden || (own && own.hidden) ? btns.more : popFor).getBoundingClientRect();
    const low = r.bottom + 6 + pop.offsetHeight > root.innerHeight - 6;
    pop.style.top = `${Math.round(low ? Math.max(6, Math.min(r.top - pop.offsetHeight - 6, root.innerHeight - pop.offsetHeight - 6)) : r.bottom + 6)}px`;
    pop.style.left = `${Math.round(Math.max(8, Math.min(r.left, root.innerWidth - pop.offsetWidth - 8)))}px`;
  }
  /** Menü satırı. checked verilirse seçim işareti gösterir. */
  function item(label, run, o = {}) {
    return h('button', { type: 'button', class: `ts-item${o.muted ? ' muted' : ''}${o.checked != null ? ' ts-check' : ''}`, role: o.checked != null ? (o.radio ? 'radio' : 'checkbox') : null, 'aria-checked': o.checked != null ? String(!!o.checked) : null, disabled: !!o.disabled, title: o.title, ...(o.attrs || {}), onclick: (e) => { if (!o.keep) closePop(); run(e); } },
      h('span', { text: label }), o.key ? h('kbd', { 'data-noi18n': true, text: o.key }) : null);
  }
  function fillMore() {
    pop.setAttribute('aria-label', T('Sığmayan araçlar'));
    for (const b of folded) {
      const it = h('button', { type: 'button', class: 'ts-item ts-more-item', disabled: b.disabled, 'aria-pressed': b.getAttribute('aria-pressed'), onclick: () => { closePop(); b.click(); } });
      const ic2 = b.querySelector('.ts-ic > svg');
      it.innerHTML = ic2 ? ic2.outerHTML : `<span class="ts-glyph" data-noi18n>${b.querySelector('.ts-glyph').textContent}</span>`;
      it.append(h('span', { text: b.title.split(/: | \(/)[0] }));
      pop.append(it);
    }
  }
  function fillElements() {
    const names = (M3D.CHEM && M3D.CHEM.ELEMENT_NAMES) || {};
    pop.setAttribute('aria-label', T('Element seç'));
    const blocks = (i, col) => (col < 2 ? 's' : col >= 12 ? 'p' : 'd');
    const grid = h('div', { class: 'ts-pt', 'data-noi18n': true });
    BU().PT.forEach((e, i) => {
      if (!e) { grid.append(h('span')); return; }
      grid.append(h('button', { type: 'button', 'data-el': e, 'data-block': blocks(i, i % 18), title: T(names[e] || e), 'aria-pressed': String(BU().tool === 'element' && BU().element === e), text: e, onclick: () => useTool('element', { el: e }) }));
    });
    pop.append(h('p', { class: 'ts-pop-h', text: 'Element seçin, sonra değiştirmek istediğiniz atoma tıklayın' }), grid);
  }
  function fillFrags(kind) {
    pop.setAttribute('aria-label', T(TITLES[kind]));
    const all = BU().fragments();
    pop.append(h('p', { class: 'ts-pop-h', text: 'Parçayı seçin, sonra bağlanacağı hidrojene tıklayın' }));
    const box = h('div', { class: 'ts-frags' });
    for (const id of GROUPS[kind]) {
      const g = all.find((x) => x.id === id);
      if (!g || !g.items.length) continue;
      if (GROUPS[kind].length > 1) box.append(h('h4', { 'data-noi18n': true, text: BU().fragName(g) }));
      const grid = h('div', { class: 'ts-frag-grid' });
      for (const f of g.items) {
        const b = h('button', { type: 'button', class: 'ts-frag', 'data-frag': f.id, 'data-noi18n': true, title: BU().fragName(f), 'aria-pressed': String(BU().tool === 'fragment' && pickedFrag[kind] === f.id), onclick: () => { pickedFrag[kind] = f.id; fragKind = kind; useTool('fragment', { frag: f.id }); } });
        b.innerHTML = sketch(f);
        b.append(h('span', { text: BU().fragName(f) }));
        grid.append(b);
      }
      box.append(grid);
    }
    pop.append(box);
  }
  function fillMeasure() {
    pop.setAttribute('aria-label', T('Ölçüm türü'));
    for (const [k, t] of [['distance', 'Mesafe (iki atom)'], ['angle', 'Açı (üç atom)'], ['dihedral', 'Dihedral (dört atom)']]) {
      pop.append(h('button', { type: 'button', class: 'ts-item', text: t, onclick: () => { closePop(); if (BU().tool !== 'select') useTool('select'); ctx.measure(k); } }));
    }
    pop.append(h('button', { type: 'button', class: 'ts-item muted', text: 'Ölçümleri temizle', onclick: () => { closePop(); ctx.measure(null); } }));
  }

  /* ---------- Ana sayfa seçicileri ---------- */
  const LOCAL = {
    'h-recent': () => {
      pop.setAttribute('aria-label', T('Son açılanlar'));
      const list = ctx.recent();
      if (!list.length) pop.append(h('p', { class: 'ts-pop-h', text: 'Henüz yapı açılmadı.' }));
      for (const r of list) pop.append(h('button', { type: 'button', class: 'ts-item', 'data-noi18n': true, text: r.label, onclick: () => { closePop(); ctx.load(r.query, r.label); } }));
    },
    'h-docs': () => {
      pop.setAttribute('aria-label', T('Açık belgeler'));
      for (const d of ctx.docs()) pop.append(item(d.title, () => d.open(), { checked: d.active, radio: true, attrs: { 'data-noi18n': true } }));
      pop.append(h('hr', { class: 'ts-hr' }), item('Yeni sekme', () => ctx.run('tab:new'), { key: 'Ctrl+T' }), item('Kapatılan sekmeyi geri aç', () => ctx.run('tab:reopen'), { key: 'Ctrl+Shift+T' }));
    },
    'h-add': () => {
      pop.setAttribute('aria-label', T('Ekle'));
      for (const [k, t] of [['element', 'Element…'], ['ring', 'Halka…'], ['group', 'Fonksiyonel grup ya da ligand…'], ['residue', 'Amino asit ya da nükleozit…']]) pop.append(item(t, () => { const b = btns['h-add']; openPop(k, popHost(b)); }, { keep: false }));
      pop.append(h('hr', { class: 'ts-hr' }), item('Varlıklar panelinden ekle', () => M3D.Panels.show('assets'), { key: 'Alt+4' }), item('Ek yapı: adla ya da kodla', () => ctx.run('focus-search')));
    },
    'sim-add': () => {
      pop.setAttribute('aria-label', T('Benzetici'));
      const S = M3D.LiveSim;
      const num = (k, label, min, max, step, unit) => h('label', { class: 'ts-field' }, h('span', { text: label }), h('input', { type: 'number', id: `sim-${k}`, min, max, step, value: String(S.opts[k]), onchange: (e) => S.set({ [k]: Number(e.target.value) }) }), h('span', { class: 'muted', 'data-noi18n': true, text: unit }));
      pop.append(h('p', { class: 'ts-pop-h', text: 'Görsel benzetim: hareketi göstermek içindir, enerji ve özellik için Hesap ekranını kullanın.' }),
        item('Canlı dinamik (sıcaklık denetimli)', () => { S.set({ mode: 'md' }); }, { checked: S.opts.mode === 'md', radio: true }),
        item('Canlı iyileştirme', () => { S.set({ mode: 'min' }); }, { checked: S.opts.mode === 'min', radio: true }),
        num('T', 'Sıcaklık', 0, 2000, 10, 'K'), num('speed', 'Hız', 1, 40, 1, 'fs/kare'),
        h('button', { type: 'button', class: 'btn primary small', text: 'Başlat', onclick: () => { closePop(); btns['sim-run'].click(); } }));
    },
    'h-note': () => {
      pop.setAttribute('aria-label', T('Not ekle'));
      if (!current) { pop.append(h('p', { class: 'ts-pop-h', text: 'Önce bir molekül açın.' })); return; }
      const inp = h('input', { type: 'text', id: 'note-text', class: 'dk-in', maxlength: '200', placeholder: T('Not metni'), 'aria-label': T('Not metni') });
      let color = '#17806a';
      const dots = h('div', { class: 'ts-dots', role: 'radiogroup', 'aria-label': T('Renk') }, ...['#17806a', '#1d4ed8', '#b42318', '#b45309', '#6d28d9', '#334155'].map((c) => h('button', { type: 'button', role: 'radio', class: 'ts-dot', style: `background:${c}`, 'aria-label': c, 'data-noi18n': true, 'aria-checked': String(c === color), onclick: (e) => { color = c; for (const d of dots.children) d.setAttribute('aria-checked', String(d === e.target)); } })));
      const ok = () => { if (!inp.value.trim()) { inp.focus(); return; } closePop(); ctx.note(inp.value.trim(), color); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
      const n = BU()._sel().length;
      pop.append(h('p', { class: 'ts-pop-h', 'data-noi18n': true, text: n ? `${T('Seçili atomlara iliştirilir')}: ${n}` : T('Seçim yok: not yapının ortasına konur.') }), inp, dots, h('button', { type: 'button', class: 'btn primary small', id: 'note-ok', text: 'Ekle', onclick: ok }));
      setTimeout(() => inp.focus(), 0);
    },
    charge: () => {
      pop.setAttribute('aria-label', T('Biçimsel yük'));
      if (!BU()._sel().length) { pop.append(h('p', { class: 'ts-pop-h', text: 'Önce atom seçin.' })); return; }
      pop.append(h('div', { class: 'seg ts-charge', role: 'group', 'data-noi18n': true }, ...[-3, -2, -1, 0, 1, 2, 3].map((q) => h('button', { type: 'button', 'data-q': String(q), text: q === 0 ? '0' : `${q > 0 ? '+' : '−'}${Math.abs(q)}`, onclick: () => { closePop(); edit(() => BU().setCharge(q)); } }))));
    },
    'a-path': () => {
      pop.setAttribute('aria-label', T('Yol al'));
      for (const p of ctx.paths ? ctx.paths() : []) pop.append(item(p.name, p.run, { disabled: !!p.off, title: p.off ? T(p.off) : null }));
    },
  };
  /** Bir seçiciden ötekine geçerken yeni seçici aynı düğmenin altında açılır. */
  function popHost(b) { return b; }

  /* ---------- bağ / açı / dihedral kutusu ---------- */
  const IC = {
    bond: { title: 'Bağ', unit: 'Å', min: 0.6, max: 4, step: 0.01, d: 3 },
    angle: { title: 'Açı', unit: '°', min: 1, max: 179, step: 0.5, d: 1 },
    dihedral: { title: 'Dihedral', unit: '°', min: -180, max: 180, step: 1, d: 1 },
  };
  let icKey = '';
  let icStart = 0;
  let icRaf = 0;
  function syncIc() {
    const g = BU().geometry();
    if (!g) { ic.hidden = true; icKey = ''; return; }
    const c = IC[g.kind];
    const key = `${g.kind}:${g.names.join('-')}`;
    if (key !== icKey) {
      icKey = key;
      icStart = g.value;
      const range = h('input', { type: 'range', id: 'ic-range', min: c.min, max: c.max, step: c.step, 'aria-label': `${T(c.title)} (${c.unit})` });
      const num = h('input', { type: 'number', id: 'ic-num', min: c.min, max: c.max, step: c.step, 'aria-label': `${T(c.title)} (${c.unit})` });
      const set = (v, keep) => BU().setGeometry(Math.max(c.min, Math.min(c.max, v)), keep);
      range.addEventListener('input', () => {
        num.value = Number(range.value).toFixed(c.d);
        if (icRaf) return;
        icRaf = root.requestAnimationFrame(() => { icRaf = 0; if (range.isConnected) set(Number(range.value), false); });
      });
      range.addEventListener('change', () => { if (icRaf) { root.cancelAnimationFrame(icRaf); icRaf = 0; } set(Number(range.value), true); });
      num.addEventListener('change', () => { const v = Number(num.value); if (Number.isFinite(v)) set(v, true); });
      ic.textContent = '';
      ic.append(
        h('div', { class: 'ic-head' }, h('b', { text: c.title }), h('span', { class: 'mono', 'data-noi18n': true, text: g.names.join(' – ') }),
          h('button', { type: 'button', class: 'icon-btn small', title: 'Kapat', 'aria-label': 'Kapat', text: '✕', onclick: () => useTool('select') })));
      if (g.kind === 'bond') {
        ic.append(h('div', { class: 'seg ic-orders', role: 'group', 'aria-label': 'Bağ derecesi' }, ...[[0, 'Yok'], [1, 'Tek'], [2, 'İkili'], [3, 'Üçlü'], [4, 'Aromatik']].map(([o, t]) => h('button', { type: 'button', 'data-o': String(o), text: t, onclick: () => BU().bondOrder(o) }))));
      }
      ic.append(h('div', { class: 'ic-row' }, range, num, h('span', { class: 'muted', 'data-noi18n': true, text: c.unit })),
        h('div', { class: 'ic-foot' }, h('span', { class: 'muted', id: 'ic-was' }), h('button', { type: 'button', class: 'btn ghost small', text: 'İlk değer', onclick: () => set(icStart, true) }), h('button', { type: 'button', class: 'btn primary small', text: 'Tamam', onclick: () => useTool('select') })));
      ic.querySelector('#ic-was').textContent = `${T('İlk değer')}: ${nf(icStart, c.d)} ${c.unit}`;
      ic.hidden = false;
    }
    ic.querySelector('#ic-range').value = String(g.value);
    const num = ic.querySelector('#ic-num');
    if (doc.activeElement !== num) num.value = g.value.toFixed(c.d);
    for (const b of ic.querySelectorAll('[data-o]')) b.setAttribute('aria-pressed', String(Number(b.dataset.o) === g.order));
  }

  /* ---------- durum çubuğu ---------- */
  const SPIN = ['', 'singlet', 'dublet', 'triplet'];
  function elementOf(e) { const s = String(e || '').replace(/[^A-Za-z]/g, ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
  function renderBar() {
    const left = bar.querySelector('.sb-info');
    left.textContent = '';
    const item = (t, cls = '', o = {}) => left.append(h('span', { class: `sb-item ${cls}`, 'data-noi18n': true, ...o, text: o.html ? null : t }));
    if (!current) { item(T('Molekül yok'), 'muted'); } else {
      const { info } = current;
      const atoms = ctx.atoms();
      item(ctx.title(), 'sb-name');
      if (info.isMacro) {
        item(`${atoms.length.toLocaleString(en() ? 'en-US' : 'tr-TR')} ${T('atom')}`);
        if (info.residueCount) item(`${info.residueCount} ${T('kalıntı')}`);
        if (info.chains) item(`${info.chains.length} ${T('zincir')}`);
      } else {
        const Z = (M3D.CalcData && M3D.CalcData.Z) || {};
        const q = ctx.charge();
        const ne = atoms.reduce((s, a) => s + (Z[elementOf(a.elem)] || 0), 0) - q;
        item(`${atoms.length} ${T('atom')}`);
        if (ne > 0) item(`${ne} ${T('elektron')}`);
        item(`${q === 0 ? T('nötr') : `${T('yük')} ${q > 0 ? '+' : '−'}${Math.abs(q)}`}, ${T(SPIN[ne % 2 === 0 ? 1 : 2])}`);
        const s = BU() && BU().symmetry();
        if (s) item('', '', { html: `${T('nokta grubu')} ${s.html}`, title: T('Simetri: nokta grubu') });
      }
    }
    const n = jobs.running + jobs.queued;
    const j = bar.querySelector('#sb-jobs');
    j.hidden = !n;
    if (n) j.querySelector('span').textContent = jobs.running ? `${jobs.running} hesap sürüyor${jobs.queued ? `, ${jobs.queued} sırada` : ''}` : `${jobs.queued} hesap sırada`;
  }

  /* ---------- durum çubuğu iletisi: üzerine gelinen komutun açıklaması, yoksa son işlem ---------- */
  let last = '';
  let over = null;
  function message(t) { const e = bar.querySelector('#sb-msg'); if (e && e.textContent !== t) { e.textContent = t; e.title = t; } }
  function messages() {
    last = T('Hazır');
    message(last);
    const of = (e) => { const b = e.target && e.target.closest ? e.target.closest('button[title], select[title], input[title], [role="option"][title], .ts-btn') : null; return b && !b.closest('dialog, #sb-msg') ? b : null; };
    const text = (b) => { const n = b.querySelector('.ts-name'); const t = (b.title || b.getAttribute('aria-label') || '').trim(); return n && t && !t.startsWith(n.textContent) ? `${n.textContent}: ${t}` : t; };
    doc.addEventListener('pointerover', (e) => { const b = of(e); if (b === over) return; over = b; message(b ? text(b) : last); });
    doc.documentElement.addEventListener('pointerleave', () => { over = null; message(last); });
    if (M3D.History) M3D.History.onChange(() => { const r = M3D.History.rows; const c = r[M3D.History.at]; last = c ? T(c.name) : T('Hazır'); if (!over) message(last); });
  }

  /* ---------- bağlam sekmeleri ve durum çubuğu anahtarları ---------- */
  /** Kristal sekmesi yalnız kristal yapı açıkken görünür; protein araçları protein yoksa pasiftir. */
  function syncTabs() {
    const cr = doc.querySelector('#crystal-card');
    const macro = !!(current && current.info && current.info.isMacro);
    for (const k of Object.keys(btns)) if (k.startsWith('m-') || k.startsWith('f-')) btns[k].disabled = !macro;
    const show = { crystal: !!(current && cr && !cr.hidden) };
    for (const [k, on] of Object.entries(show)) {
      if (tabs[k].hidden === on) { tabs[k].hidden = !on; fitHead(); }
      if (!on && tab === k) showTab('home', { peek: false });
    }
  }
  // Durum çubuğunun sağındaki hızlı gösterim anahtarları
  const TOGGLES = [
    ['h', 'H', 'Hidrojenleri göster ya da gizle', (s) => s.showH, (s) => ({ showH: !s.showH })],
    ['lab', 'Etiket', 'Atom etiketlerini göster ya da gizle', (s) => s.labels && s.labels !== 'none', (s) => ({ labels: s.labels && s.labels !== 'none' ? 'none' : 'number' })],
    ['surf', 'Yüzey', 'Moleküler yüzeyi göster ya da gizle', (s) => s.surface && s.surface !== 'none', (s) => ({ surface: s.surface && s.surface !== 'none' ? 'none' : 'VDW' })],
    ['axes', 'Eksen', 'Koordinat eksenlerini göster ya da gizle', (s) => s.axes, (s) => ({ axes: !s.axes })],
    ['fog', 'Derinlik', 'Derinlik sisini aç ya da kapat', (s) => s.fog > 0, (s) => ({ fog: s.fog > 0 ? 0 : 60 })],
    ['ortho', 'Ortografik', 'Ortografik izdüşüme geç ya da perspektife dön', (s) => s.ortho, (s) => ({ ortho: !s.ortho })],
  ];
  function buildToggles() {
    return h('div', { class: 'sb-toggles', role: 'group', 'aria-label': 'Hızlı gösterim' },
      ...TOGGLES.map(([k, name, title, , next]) => h('button', { type: 'button', class: 'sb-tg', id: `sb-${k}`, title, 'aria-pressed': 'false', text: name, onclick: () => { if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); ctx.update(next(ctx.state())); } })));
  }
  function syncToggles(st) {
    for (const [k, , , on] of TOGGLES) { const b = bar.querySelector(`#sb-${k}`); if (b) { b.setAttribute('aria-pressed', String(!!on(st))); b.disabled = !current || (k === 'h' && !!current.info && !current.info.hasH); } }
  }

  /* ---------- eşitleme ---------- */
  function hintText() {
    const t = BU().tool;
    const mv = M3D.MoveTool ? M3D.MoveTool.on : null;
    if (M3D.LiveSim && M3D.LiveSim.on) return T('Benzetim sürüyor: atomu tutup çekebilirsiniz');
    if (mv === 'move') return T('Oku sürükleyin: taşır · halkayı sürükleyin: döndürür · Shift yakalamayı kapatır');
    if (mv === 'twist') return T('Dönebilen bağın ortasındaki tutamağı sürükleyin');
    if (BU().boxing) return T('Sürükleyerek seçin · Shift ekler, Ctrl çıkarır · sağ tuş döndürür');
    if (t === 'element') return `${T('Element')}: ${BU().element} · ${T('değiştirilecek atoma tıklayın')}`;
    if (t === 'fragment') { const f = BU().fragment(pickedFrag[fragKind || 'group']); return `${f ? BU().fragName(f) : T('Parça')} · ${T('bağlanacağı hidrojene tıklayın')}`; }
    if (t === 'delete') return T('Silinecek atoma tıklayın');
    const n = BU()._sel().length;
    if (t === 'bond') return `${T('Bağın iki atomuna tıklayın')} (${n}/2)`;
    if (t === 'angle') return `${T('Açının üç atomuna sırayla tıklayın')} (${n}/3)`;
    if (t === 'dihedral') return `${T('Dihedralin dört atomuna sırayla tıklayın')} (${n}/4)`;
    return '';
  }
  function sync() {
    if (!strip) return;
    const t = BU().tool;
    const mv = M3D.MoveTool ? M3D.MoveTool.on : null;
    const sim = !!(M3D.LiveSim && M3D.LiveSim.on);
    const on = { move: mv === 'move', twist: mv === 'twist', 'sim-stop': !sim, select: t === 'select' && !BU().boxing && !mv, box: BU().boxing, element: t === 'element', bond: t === 'bond', angle: t === 'angle', dihedral: t === 'dihedral', delete: t === 'delete' };
    for (const k of ['ring', 'group', 'residue']) on[k] = t === 'fragment' && fragKind === k;
    for (const [k, v] of Object.entries(on)) if (btns[k]) btns[k].setAttribute('aria-pressed', String(!!v));
    btns.element.querySelector('.ts-glyph').textContent = BU().element;
    btns.undo.disabled = !(M3D.History ? M3D.History.canUndo : BU().history().undo);
    btns.redo.disabled = !(M3D.History ? M3D.History.canRedo : BU().history().redo);
    btns['sim-run'].disabled = sim || !current;
    btns['sim-stop'].querySelector('.ts-name').textContent = T(sim ? 'Durdur' : 'Durdu');
    btns['h-docs'].dataset.count = String(ctx.docs ? ctx.docs().length : 0);
    if (M3D.StageTools) M3D.StageTools.sync();
    if (ctx.spinning) btns.spin.setAttribute('aria-pressed', String(!!ctx.spinning()));
    for (const k of Object.keys(PANES)) if (btns[`p-${k}`]) btns[`p-${k}`].setAttribute('aria-pressed', String(PANES[k].get()));
    btns['p-anim2'].setAttribute('aria-pressed', String(PANES.anim.get()));
    const st = ctx.state ? ctx.state() : {};
    for (const [k, key] of [['m-lig', 'ligands'], ['m-water', 'showWater'], ['m-pocket', 'pocket']]) btns[k].setAttribute('aria-pressed', String(!!st[key]));
    syncTabs();
    syncToggles(st);
    const text = hintText();
    hint.hidden = !text;
    hint.querySelector('span').textContent = text;
    syncIc();
    renderBar();
  }

  /**
   * o: { run(eylem), toast, view(), setView(v), atoms(), title(), charge(), measure(kind|null), showPanel() }
   */
  function init(o) {
    ctx = o;
    strip = doc.getElementById('toolstrip');
    bar = doc.getElementById('statusbar');
    if (!strip || !bar || !BU()) { strip = null; return; }
    pop = h('div', { class: 'ts-pop', role: 'dialog', hidden: true });
    doc.body.append(pop);
    const stage = doc.getElementById('stage');
    ic = h('div', { class: 'ic-pop', id: 'ic-pop', role: 'dialog', 'aria-label': 'Geometriyi değiştir', hidden: true });
    hint = h('div', { class: 'tool-hint', id: 'tool-hint', role: 'status', hidden: true }, h('span', { 'data-noi18n': true }), h('kbd', { text: 'Esc' }), h('button', { type: 'button', class: 'link-btn', text: 'Bırak', onclick: leave }));
    stage.append(ic, hint);
    build();
    bar.append(h('span', { class: 'sb-msg', id: 'sb-msg', role: 'status', 'aria-live': 'off', 'data-noi18n': true }), h('div', { class: 'sb-info' }), h('span', { class: 'sb-space' }),
      h('button', { type: 'button', class: 'sb-jobs', id: 'sb-jobs', title: 'Hesap penceresini aç', hidden: true, onclick: () => ctx.run('view-calc') }, h('i', { class: 'sb-spin', 'aria-hidden': 'true' }), h('span')), buildToggles());
    messages();
    BU().onChange(sync);
    doc.addEventListener('pointerdown', (e) => {
      if (pop.hidden || pop.contains(e.target) || (popFor && popFor.contains(e.target))) return;
      closePop();
    }, true);
    // Küçültülmüş şerit: geçici açılan gruplar dışarı tıklanınca kapanır
    doc.addEventListener('pointerdown', (e) => {
      if (strip.classList.contains('rb-peek') && !strip.contains(e.target) && !pop.contains(e.target)) strip.classList.remove('rb-peek');
    }, true);
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'F1' && (e.ctrlKey || e.metaKey) && !doc.querySelector('dialog[open]')) { e.preventDefault(); minimize(!strip.classList.contains('rb-min')); return; }
      if (e.key !== 'Escape' || doc.querySelector('dialog[open]')) return;
      if (!pop.hidden) { const b = popFor; closePop(); if (b) b.focus(); } else if (BU().boxing || BU().tool !== 'select' || (M3D.LiveSim && M3D.LiveSim.on)) leave();
      else if (BU()._sel().length && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) BU().select([]);
    });
    root.addEventListener('resize', closePop);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { foldW = -1; fold(); });
    if (root.MutationObserver) {
      const watch = new root.MutationObserver(() => sync());
      const cr = doc.querySelector('#crystal-card');
      if (cr) watch.observe(cr, { attributes: true, attributeFilter: ['hidden'] });
      watch.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
    }
    sync();
  }

  M3D.Workbench = {
    init,
    update(cur) { current = cur || null; if (strip) sync(); },
    jobs(j) { jobs = { running: j.running || 0, queued: j.queued || 0 }; if (strip) renderBar(); },
    /** Menüden gelen araç eylemleri: tool:bond, pick:ring, edit:clean … */
    action(a) {
      if (!strip) return false;
      const [k, v] = String(a).split(':');
      if (k === 'tool') useTool(v);
      else if (k === 'pick') openPop(v);
      else if (k === 'edit') {
        if (v === 'new') startNew();
        else if (v === 'addh') edit(() => BU().hydrogens(true));
        else if (v === 'remh') edit(() => BU().hydrogens(false));
        else if (v === 'clean') edit(() => BU().clean());
        else if (v === 'sym') openCard('#sym-card');
        else if (v === 'card') openCard('#build-card');
        else return false;
      } else if (k === 'card') openCard(`#${v}`);
      else return false;
      return true;
    },
    sync() { if (strip) sync(); },
    fold: (on) => { if (strip) minimize(on); },
    folded: () => !strip || strip.classList.contains('rb-min'),
    /** Şerit düğmesini başka yerden çalıştırır (sahne şeritleri): menü o düğmenin yanında açılır. */
    press(key, from) { const b = btns[key]; if (!b || b.disabled) return; if (b.getAttribute('aria-haspopup')) openPop(key, from); else b.click(); },
    tool(key) { const b = btns[key]; if (!b) return null; const n = b.querySelector('.ts-name'); return { key, title: b.title, name: n ? n.textContent : b.title, disabled: b.disabled, pressed: b.getAttribute('aria-pressed'), html: b.querySelector('.ts-ic').innerHTML, menu: !!b.getAttribute('aria-haspopup') }; },
    use: (name, o) => useTool(name, o),
    /** Durum çubuğunun solundaki son işlem iletisi. */
    message(t) { last = String(t || ''); if (bar && !over) message(last); },
    keyOf: (el) => { const b = el && el.closest ? el.closest('.rb-body .ts-btn') : null; return b ? b.id.slice(3) : null; },
    icon: (k) => svg(k),
    closePop: () => closePop(),
    /** Şerit sekmesi: 'home' | 'edit' | 'view' | 'anim' | 'bio' | 'compute' | 'apps' | 'iface' | 'help' | 'crystal' */
    tab(id) { if (strip && id) showTab(id); return tab; },
    _sketch: sketch,
  };
})(typeof window !== 'undefined' ? window : globalThis);
