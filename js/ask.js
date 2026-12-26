/*
 * Küçük onay penceresi: M3D.Ask.confirm(metin, { baslik, onay, vazgec, uyari }) → Promise<boolean>
 * Kipli (modal) açılır; arka plandaki işlem kullanıcı yanıtlayana kadar bekler.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);

  function confirm(text, o = {}) {
    const doc = root.document;
    if (!doc || !doc.body) return Promise.resolve(false);
    const dlg = doc.createElement('dialog');
    dlg.className = `export-dialog ask-dialog${o.uyari ? ' warn' : ''}`;
    const h2 = doc.createElement('h2');
    h2.textContent = T(o.baslik || 'Onay');
    const p = doc.createElement('p');
    p.className = 'ask-text';
    p.dataset.noi18n = 'true';
    p.textContent = String(text || '');
    const row = doc.createElement('div');
    row.className = 'shot-actions';
    const no = doc.createElement('button');
    no.type = 'button'; no.className = 'btn ghost small'; no.id = 'ask-no'; no.textContent = T(o.vazgec || 'Vazgeç');
    const yes = doc.createElement('button');
    yes.type = 'button'; yes.className = `btn ${o.uyari ? 'danger' : 'primary'} small`; yes.id = 'ask-yes'; yes.textContent = T(o.onay || 'Evet');
    const space = doc.createElement('span');
    space.className = 'nw-space';
    row.append(no, space, yes);
    dlg.append(h2, p, row);
    doc.body.append(dlg);
    return new Promise((res) => {
      const done = (v) => { try { dlg.close(); } catch { /* kapalı */ } dlg.remove(); res(v); };
      no.addEventListener('click', () => done(false));
      yes.addEventListener('click', () => done(true));
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
      dlg.showModal();
      yes.focus();
    });
  }

  M3D.Ask = { confirm };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Ask;
})(typeof window !== 'undefined' ? window : globalThis);
