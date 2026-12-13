/*
 * Laboratuvar protokollerinin kalıcı deposu: userData/protokoller.json
 * { version, protocols:[…], runs:{id: run} }. Yazma geçici dosya + yeniden adlandırma ile yapılır
 * (yarıda kalan yazım dosyayı bozmaz). Paylaşım dosyası (.molprotokol) içe aktarımı da buradadır.
 */
'use strict';
const fs = require('fs/promises');
const path = require('path');

const MAX_BYTES = 20 * 1024 * 1024;

function register({ ipcMain, app, dialog, getWin, log = () => {} }) {
  const file = () => path.join(app.getPath('userData'), 'protokoller.json');
  let queue = Promise.resolve();

  async function load() {
    try {
      const text = await fs.readFile(file(), 'utf8');
      const j = JSON.parse(text);
      return { protocols: Array.isArray(j.protocols) ? j.protocols : null, runs: j.runs && typeof j.runs === 'object' ? j.runs : {} };
    } catch (e) {
      if (e && e.code !== 'ENOENT') log(`protokoller okunamadı: ${e.message}`);
      return { protocols: null, runs: {} };
    }
  }
  function save(data) {
    const body = JSON.stringify({ version: 1, saved: new Date().toISOString(), protocols: Array.isArray(data && data.protocols) ? data.protocols : [], runs: (data && data.runs) || {} });
    if (body.length > MAX_BYTES) throw new Error('Protokol verisi çok büyük.');
    queue = queue.then(async () => {
      const f = file();
      const tmp = `${f}.${process.pid}.tmp`;
      await fs.writeFile(tmp, body, 'utf8');
      await fs.rename(tmp, f);
    }).catch((e) => { log(`protokoller yazılamadı: ${e.message}`); throw e; });
    return queue.then(() => true);
  }

  ipcMain.handle('protocols:load', () => load());
  ipcMain.handle('protocols:save', (_e, data) => save(data));
  ipcMain.handle('protocols:import', async () => {
    const r = await dialog.showOpenDialog(getWin(), {
      title: 'Protokol içe aktar',
      properties: ['openFile'],
      filters: [{ name: 'Protokol dosyası', extensions: ['molprotokol', 'json'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const st = await fs.stat(r.filePaths[0]);
    if (st.size > MAX_BYTES) throw new Error('Dosya çok büyük.');
    return { name: path.basename(r.filePaths[0]), text: await fs.readFile(r.filePaths[0], 'utf8') };
  });
  return { load, save };
}

module.exports = { register };
