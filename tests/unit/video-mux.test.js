'use strict';
/* js/video-mux.js: MP4 ve WebM dosya düzeni (kutu boyları, konumlar, süreler, ana kareler). */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../js/video-mux.js');

const color = { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: false };
const chunks = Array.from({ length: 60 }, (_, i) => ({ key: i % 25 === 0, data: Uint8Array.from({ length: 5 + (i % 7) }, () => i) }));
const base = { width: 640, height: 360, fps: 25, chunks, color };

/** MP4 kutuları: { type, start, body } ; kapsayıcılar iç içe açılır. */
function boxes(b, from = 0, to = b.length, out = {}) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let o = from;
  while (o < to) {
    const n = v.getUint32(o);
    const type = String.fromCharCode(...b.subarray(o + 4, o + 8));
    assert.ok(n >= 8 && o + n <= to, `${type} kutusu sınırın içinde`);
    out[type] = { at: o + 8, end: o + n };
    if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf'].includes(type)) boxes(b, o + 8, o + n, out);
    o += n;
  }
  assert.equal(o, to, 'kutular boşluksuz');
  return out;
}

/** EBML öğeleri. */
function ebml(b, from, to) {
  const out = [];
  let o = from;
  const vint = (keep) => { let n = 1; while (!(b[o] & (0x80 >> (n - 1)))) n++; let v = keep ? b[o] : b[o] & (0xff >> n); for (let i = 1; i < n; i++) v = v * 256 + b[o + i]; o += n; return v; };
  while (o < to) {
    const at = o;
    const id = vint(true).toString(16);
    const n = vint(false);
    assert.ok(o + n <= to, `${id} öğesi sınırın içinde`);
    out.push({ id, at, from: o, to: o + n });
    o += n;
  }
  return out;
}
const uintAt = (b, e) => b.subarray(e.from, e.to).reduce((s, x) => s * 256 + x, 0);

describe('Video dosyası', () => {
  it('MP4: tablolar mdat içindeki kareleri gösterir, süre ve ana kareler doğru', () => {
    const b = M.mp4({ ...base, description: Uint8Array.from([1, 100, 0, 40, 255]) });
    const v = new DataView(b.buffer);
    const k = boxes(b);
    assert.ok(k.moov.end <= k.mdat.at - 8, 'moov önce: indirilirken de açılır');
    assert.equal(v.getUint32(k.stsz.at + 8), 60);
    const sizes = chunks.map((_, i) => v.getUint32(k.stsz.at + 12 + i * 4));
    assert.deepEqual(sizes, chunks.map((c) => c.data.length));
    let at = v.getUint32(k.stco.at + 8);
    assert.equal(at, k.mdat.at);
    sizes.forEach((n, i) => { assert.deepEqual([...b.subarray(at, at + n)], [...chunks[i].data]); at += n; });
    assert.equal(at, k.mdat.end);
    assert.deepEqual([1, 2, 3].map((i) => v.getUint32(k.stss.at + 4 + i * 4)), [1, 26, 51]);
    assert.equal(v.getUint32(k.stts.at + 8), 60);
    assert.equal(v.getUint32(k.stts.at + 12) / v.getUint32(k.mdhd.at + 12), 1 / 25);
    assert.equal(v.getUint32(k.mvhd.at + 16), 2400, 'süre (ms)');
    assert.throws(() => M.mp4(base), /başlık kaydı/);
  });

  it('WebM: kümeler ana kareyle başlar, dizin kümelerin yerini gösterir, blok zamanları doğru', () => {
    const b = M.webm({ ...base, codec: 'vp9' });
    const [head, seg] = ebml(b, 0, b.length);
    assert.equal(head.id, '1a45dfa3');
    assert.equal(seg.id, '18538067');
    const kids = ebml(b, seg.from, seg.to);
    assert.deepEqual(kids.map((e) => e.id), ['1549a966', '1654ae6b', '1c53bb6b', '1f43b675', '1f43b675', '1f43b675']);
    const clusters = kids.slice(3);
    const cues = ebml(b, kids[2].from, kids[2].to).map((c) => { const [t, p] = ebml(b, c.from, c.to); return [uintAt(b, t), uintAt(b, ebml(b, p.from, p.to)[1])]; });
    assert.deepEqual(cues, clusters.map((c, i) => [i * 1000, c.at - seg.from]));
    const times = [];
    for (const c of clusters) {
      const [t, ...blocks] = ebml(b, c.from, c.to);
      blocks.forEach((x, i) => {
        times.push(uintAt(b, t) + b[x.from + 1] * 256 + b[x.from + 2]);
        assert.equal(b[x.from + 3], i ? 0 : 0x80);
      });
    }
    assert.deepEqual(times, chunks.map((_, i) => i * 40));
  });

  it('karesiz ya da ana karesiz video yazılmaz', () => {
    assert.throws(() => M.webm({ ...base, chunks: [] }), /kare yok/);
    assert.throws(() => M.webm({ ...base, chunks: [{ key: false, data: new Uint8Array(3) }] }), /kare yok/);
    assert.throws(() => M.mp4({ ...base, fps: 0 }), /geçersiz/);
  });
});
