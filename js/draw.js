/*
 * Çizim tahtası: vendor/ketcher/ altındaki Ketcher sayfasını aynı kökenli bir iframe'de açar.
 * Ketcher ilk kullanımda yüklenir (~17 MB, internetsiz). API: window.ketcher (ketcher-core).
 *
 *   DrawBoard.open(container)  → Promise<ketcher>
 *   DrawBoard.smiles()         → çizimin SMILES'ı ('' ise boş)
 *   DrawBoard.load(text)       → SMILES ya da mol dosyasını tahtaya yükler
 *   DrawBoard.clear()
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const SRC = 'vendor/ketcher/index.html';

  let frame = null;
  let ready = null;
  const listeners = { change: [], error: [] };
  const emit = (type, detail) => listeners[type].forEach((fn) => fn(detail));

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!frame || e.source !== frame.contentWindow || !d || d.source !== 'molview-editor') return;
    if (d.type === 'change') emit('change');
    else if (d.type === 'error') emit('error', d.detail);
  });

  function open(container) {
    if (ready) return ready;
    ready = (async () => {
      // Kurulumda çizim tahtası yoksa (derlenmemiş) anlaşılır hata
      const probe = await fetch(SRC).catch(() => null);
      if (!probe || !probe.ok) throw new Error('Çizim tahtası bu kurulumda bulunamadı (geliştirici: npm run build:editor).');
      frame = document.createElement('iframe');
      frame.className = 'draw-iframe';
      frame.title = 'Molekül çizim tahtası (Ketcher)';
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          window.removeEventListener('message', onReady);
          reject(new Error('Çizim tahtası zamanında yüklenemedi.'));
        }, 90000);
        function onReady(e) {
          if (e.source !== frame.contentWindow || !e.data || e.data.source !== 'molview-editor' || e.data.type !== 'ready') return;
          clearTimeout(timer);
          window.removeEventListener('message', onReady);
          resolve(frame.contentWindow.ketcher);
        }
        window.addEventListener('message', onReady);
      });
      frame.src = SRC;
      container.appendChild(frame);
      return loaded;
    })();
    ready.catch(() => {
      if (frame) frame.remove();
      frame = null;
      ready = null;
    });
    return ready;
  }

  async function ketcher() {
    if (!ready) throw new Error('Çizim tahtası açık değil.');
    return ready;
  }

  async function smiles() {
    const k = await ketcher();
    if (k.containsReaction && k.containsReaction()) throw new Error('Tepkimeler 3B gösterilemez; tek bir molekül çizin.');
    return String((await k.getSmiles()) || '').trim();
  }

  async function molfile() {
    return (await ketcher()).getMolfile('v2000');
  }

  async function load(text) {
    await (await ketcher()).setMolecule(String(text || ''));
  }

  async function clear() {
    await load('');
  }

  M3D.DrawBoard = {
    open,
    smiles,
    molfile,
    load,
    clear,
    isOpen: () => !!ready,
    on: (type, fn) => listeners[type] && listeners[type].push(fn),
  };
})(typeof window !== 'undefined' ? window : globalThis);
