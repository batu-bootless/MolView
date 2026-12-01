/*
 * MolView çizim tahtası (Ketcher). Ana pencere bu sayfayı aynı kökenli bir iframe'de açar ve
 * window.ketcher API'sini doğrudan kullanır (getMolfile, getSmiles, setMolecule…).
 * Kimyasal hesaplar (düzenleme, temizleme, aromatiklik, SMILES/mol dönüşümü) tarayıcıda
 * Indigo (wasm) ile yapılır; sunucu ya da internet gerekmez.
 */
import { createRoot } from 'react-dom/client';
import { Editor } from 'ketcher-react';
import { StandaloneStructServiceProvider } from 'ketcher-standalone/dist/binaryWasmNoRender';
import 'ketcher-react/dist/index.css';

const structServiceProvider = new StandaloneStructServiceProvider();

// Masaüstü uygulamada anlamı olmayan düğmeler: sunucu gerektiren tanıma, kendi 3B görüntüleyicimiz var
const hidden = { hidden: true };
const buttons = {
  miew: hidden,
  recognize: hidden,
  about: hidden,
  fullscreen: hidden,
  help: hidden,
  'create-monomer': hidden,
};

function notify(type, detail) {
  try {
    window.parent.postMessage({ source: 'molview-editor', type, detail }, '*');
  } catch {
    /* üst pencere yok (tek başına açıldı) */
  }
}

createRoot(document.getElementById('root')).render(
  <Editor
    staticResourcesUrl="./"
    structServiceProvider={structServiceProvider}
    buttons={buttons}
    disableMacromoleculesEditor
    errorHandler={(message) => notify('error', String(message))}
    onInit={(ketcher) => {
      window.ketcher = ketcher;
      notify('ready');
      try {
        ketcher.editor.subscribe('change', () => notify('change'));
      } catch {
        /* eski API */
      }
    }}
  />,
);
