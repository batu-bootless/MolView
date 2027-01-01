/*
 * Serbest enerji yorumlayıcısı (saf): yalnız hesaplanmış sonuçtan cümle kurar. Her cümlenin türü ve kanıtı vardır:
 *
 *   interpret(r, { unit, k, cfg }) → [{ kind:'gözlem'|'sınır'|'olasılık', text, evidence:[{ k, v }], go:{ tab, basin, pair } }]
 *
 * Kurallar: her sayı sonuçtan gelir; kestirici, değişkenler ve sıcaklık yazılır; gözlem ile olasılık (hipotez) ayrılır.
 * Yapmadıkları: mekanizma uydurmak, bağlanma gücü çıkarmak, geçiş durumu ya da yakınsama ilan etmek, kaynak göstermek.
 * prompt(r, …): aynı kanıt listesini yapay zekâ asistanına verecek metin; model bu listenin dışına çıkmaması için uyarılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const LOC = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const tr = (s) => (M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const f = (v, d = 1) => (num(v) ? (Number(v.toFixed(d)) + 0).toLocaleString(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const pct = (v) => { const s = f(100 * v, v < 0.1 ? 1 : 0); return LOC() === 'en-US' ? `${s}%` : `%${s}`; };
  const at = (r, p) => p.map((v, i) => `${r.axes[i].label} = ${f(v, Math.max(0, Math.min(3, Math.ceil(-Math.log10(r.axes[i].width)) + 1)))}${r.axes[i].unit ? ` ${r.axes[i].unit}` : ''}`).join(', ');

  /** Güvenilirlik özeti: düşük / orta / yüksek değil, hangi denetimin geçtiği. "Yakınsadı" denmez. */
  function checks(r) {
    const L = []; const kT = r.kT; const add = (id, name, ok, value, rule) => L.push({ id, name, ok, value, rule });
    if (r.block) add('neff', 'Bağımsız örnek sayısı', r.block.nEff >= 50, `≈ ${Math.max(1, Math.round(r.block.nEff)).toLocaleString(LOC())}`, 'en az 50');
    if (r.ess != null) add('ess', 'Etkin örnek (ağırlıklar)', r.ess >= 100, Math.round(r.ess).toLocaleString(LOC()), 'en az 100');
    if (r.halves && num(r.halves.rms)) add('halves', 'İki yarının farkı (RMS)', r.halves.rms <= kT, `${f(r.halves.rms, 2)} kJ/mol`, `kT = ${f(kT, 2)} kJ/mol altında`);
    if (r.halves) add('cover', 'Yalnız bir yarıda görülen alan', r.halves.onlyOne <= 0.25, pct(r.halves.onlyOne), 'en çok %25');
    if (r.transitions) add('trans', 'Havzalar arası geçiş', r.transitions.events >= 10, String(r.transitions.events), 'en az 10');
    if (r.replicas) { const m = Math.max(...r.replicas.map((q) => (num(q.rms) ? q.rms : Infinity))); add('reps', 'Yinelemeler arası en büyük fark (RMS)', m <= 2 * kT, Number.isFinite(m) ? `${f(m, 2)} kJ/mol` : 'karşılaştırılamadı', '2 kT altında'); }
    if (r.robust && r.basins.length) { const ok = r.robust.every((q) => q.found >= q.tried - 1); add('bins', 'Aralık sayısına duyarlılık', ok, r.robust.map((q, i) => `${r.basins[i].name}: ${q.found}/${q.tried}`).join(' · '), 'havzalar en az 3/4 ızgarada yeniden bulunmalı'); }
    const o = r.windows && r.windows.overlap; if (o) add('overlap', 'En zayıf pencere örtüşmesi', o.connected && o.weakest >= 0.05, o.connected ? pct(o.weakest) : 'kopuk', 'en az %5');
    if (r.hillSeries && num(r.diagnostics && r.diagnostics.heightRatio)) add('height', 'Son tepelerin yüksekliği / ilkler', r.diagnostics.heightRatio <= 0.3, pct(r.diagnostics.heightRatio), 'en çok %30');
    return L;
  }

  function interpret(r, { unit = 'kJ/mol', k = 1 } = {}) {
    const L = []; const U = (v, d = 1) => `${f(v * k, d)} ${unit}`; const kT = r.kT; const base = [{ k: 'Yöntem', v: r.methodName }, { k: 'Sıcaklık', v: `${f(r.T, 0)} K` }, { k: 'Değişkenler', v: r.axes.map((a) => a.label + (a.unit ? ` (${a.unit})` : '')).join(' × ') }];
    const add = (kind, text, evidence, go = null) => L.push({ kind, text, evidence, go });
    const B = r.basins; const boot = (i) => (r.boot && r.boot.dG && r.boot.dG[i]) || null;
    if (!B.length) { add('sınır', 'Ayırt edilebilir bir minimum bulunmadı.', [...base, { k: 'En küçük derinlik', v: U(r.minDepth) }]); return L; }
    const g = B[0]; const ef = (b) => [...base, { k: 'Havza', v: b.name }, { k: 'Konum', v: at(r, b.at) }, { k: 'Pay', v: pct(b.population) }, ...(b.frames ? [{ k: 'Kare sayısı', v: Math.round(b.frames).toLocaleString(LOC()) }] : [])];
    add('gözlem', `En kararlı havza ${g.name}: ${at(r, g.at)}. Olasılığın ${pct(g.population)} kadarını taşıyor.`, ef(g), { basin: 0 });
    if (B.length === 1) add('gözlem', 'Bu değişkenlerle tek havza ayırt ediliyor.', [...base, { k: 'En küçük derinlik', v: U(r.minDepth) }, ...(r.islands ? [{ k: 'Havza sayılmayan küçük ada', v: String(r.islands) }] : [])], { basin: 0 });
    for (const b of B.slice(1, 5)) { const c = boot(b.id); const ci = c ? ` (%95 aralık ${f(c.lo * k)} – ${f(c.hi * k)})` : ''; const same = c ? c.lo <= 0 && c.hi >= 0 : Math.abs(b.dG) < kT; add('gözlem', `${b.name} havzası ${g.name} havzasından ${U(b.dG)}${ci} yukarıda; payı ${pct(b.population)}.${same ? ' Bu fark belirsizliğin ya da ısıl enerjinin içinde; hangisinin daha kararlı olduğu bu veriden söylenemez.' : ''}`, [...ef(b), { k: 'ΔG', v: `${U(b.dG, 2)} = −kT ln(p_${b.name}/p_${g.name})` }, ...(c ? [{ k: 'Belirsizlik', v: `± ${U(c.sd, 2)} (blok önyükleme, ${r.boot.n} kopya, blok ${r.boot.block} kare)` }] : [{ k: 'Belirsizlik', v: 'verilmedi' }]), { k: 'kT', v: U(kT, 2) }], { basin: b.id }); }
    const P = (r.pairs || []).filter((p) => p.a === 0).slice(0, 4);
    for (const p of P) {
      const A = B[p.a].name; const C = B[p.b].name; if (p.barrier == null) { add('sınır', `${A} ile ${C} arasında örneklenmiş bir yol yok; engel yüksekliği bu veriden belirlenemez.`, [...base, { k: 'Yol', v: 'örneklenen aralıklar bağlantısız' }], { pair: [p.a, p.b] }); continue; }
      const thin = num(p.thin) && p.thin < 5; add('gözlem', `${A} → ${C} için seçilen değişkenler üzerindeki en düşük geçit ${U(p.barrier)}, geri yönde ${U(p.reverse)}.${thin ? ` Geçit noktası yalnız ${Math.round(p.thin)} kareyle örneklenmiş; gerçek engel daha yüksek ya da alçak olabilir.` : ''}`, [...base, { k: 'Geçit', v: at(r, p.top) }, { k: 'İleri / geri', v: `${U(p.barrier, 2)} / ${U(p.reverse, 2)}` }, ...(num(p.thin) ? [{ k: 'Geçitteki kare sayısı', v: String(Math.round(p.thin)) }] : []), { k: 'Yol tanımı', v: 'ızgara üzerinde en yüksek noktası en alçak olan yol' }], { pair: [p.a, p.b] });
    }
    const T = r.transitions; if (T && T.list.length) { const q = T.list.slice().sort((a, b) => b.count - a.count)[0]; add('gözlem', `Yörüngede havzalar arasında ${T.events} geçiş var${q.tau ? `; en sık görülen ${B[q.from].name} → ${B[q.to].name}, ortalama bekleme ${f(q.tau, q.tau < 10 ? 1 : 0)} ps` : ''}.`, [...base, { k: 'Sayım', v: T.list.slice(0, 6).map((e) => `${B[e.from].name}→${B[e.to].name}: ${e.count}`).join(' · ') }, { k: 'Çekirdek ölçütü', v: `minimumdan ${U(T.coreCut, 1)} içinde` }, ...(q.tau ? [{ k: '%95 aralık', v: `${f(q.tauLo, 1)} – ${f(q.tauHi, 1)} ps (Poisson)` }] : [{ k: 'Zaman', v: 'karelerin zamanı yok; hız verilmedi' }])], { tab: 'paths' }); }
    for (const c of checks(r).filter((q) => !q.ok)) add('sınır', { neff: `Kareler birbirine çok bağlı; bağımsız örnek sayısı ${c.value}. Paylar ve farklar kaba kestirim sayılmalı.`, ess: `Ağırlıklar az sayıda kareye yığılıyor (etkin örnek ${c.value}).`, halves: `Yörüngenin iki yarısı farklı yüzey veriyor (${c.value}); sonuç örnekleme süresine bağlı.`, cover: `Yüzeyin ${c.value} kadarı yörüngenin yalnız bir yarısında görülüyor; örnekleme sürüyor olabilir.`, trans: `Havzalar arasında yalnız ${c.value} geçiş gözlendi; ΔG değerleri başlangıç yapısına bağlı kalmış olabilir.`, reps: `Yinelemeler birbirinden ${c.value} ayrılıyor.`, bins: `Havzaların bir bölümü aralık sayısı değişince kayboluyor (${c.value}).`, overlap: `Şemsiye pencerelerinin örtüşmesi zayıf (${c.value}).`, height: `Son tepelerin yüksekliği ilklerin ${c.value} kadarı; sapma durulmamış.` }[c.id], [...base, { k: c.name, v: c.value }, { k: 'Ölçüt', v: c.rule }], { tab: 'trust' });
    if (r.smooth) add('sınır', `Gösterilen yüzey düzleştirilmiş (σ = ${f(r.smooth, 1)} aralık); değerler ham yüzeyden biraz farklıdır.`, [...base, { k: 'Düzleştirme', v: `Gauss, σ = ${f(r.smooth, 1)} aralık` }], { tab: 'trust' });
    // Olasılıklar: yalnız verinin izin verdiği genel yorumlar; adıyla "olasılık" olarak işaretlenir
    const near = B.slice(1).filter((b) => num(b.dG) && b.dG < 2 * kT); const big = P.filter((p) => p.barrier != null && p.barrier > 4 * kT);
    if (near.length) add('olasılık', `${[g, ...near].map((b) => b.name).join(', ')} enerjice yakın; molekül bu koşulda birden çok biçim arasında gidip geliyor olabilir. Yapıların gerçekten farklı olduğunu temsilci karelerden doğrulayın.`, [...base, { k: 'Enerjisi 2 kT içinde olan havzalar', v: near.map((b) => `${b.name}: ${U(b.dG)}`).join(' · ') }, { k: '2 kT', v: U(2 * kT) }], { tab: 'basins' });
    if (big.length) add('olasılık', `${B[big[0].a].name} → ${B[big[0].b].name} geçidi ısıl enerjinin yaklaşık ${f(big[0].barrier / kT, 0)} katı; bu geçiş yavaş olabilir. Gerçek hız, seçilen değişkenlerin dışında kalan hareketlere de bağlıdır.`, [...base, { k: 'Geçit / kT', v: f(big[0].barrier / kT, 1) }], { pair: [big[0].a, big[0].b] });
    add('sınır', 'Bu yüzey seçilen değişkenlere bağlıdır: başka değişkenler yeni havzalar ayırabilir ya da engeli değiştirebilir. Yüzeyden bağlanma gücü ya da tepkime düzeneği çıkarılamaz.', base);
    return L;
  }

  /** Asistana verilecek metin: kanıt listesi ve sınırlar. */
  function prompt(r, o = {}) {
    const L = interpret(r, o);
    return [tr('Aşağıda bir serbest enerji yüzeyi çözümlemesinin hesaplanmış sonuçları var. Yalnız bu sayılara dayanarak kısa bir yorum yaz.'), tr('Kurallar: listede olmayan sayı, kaynak, mekanizma ya da bağlanma gücü yazma. Yakınsadı deme. Gözlem ile varsayımı ayrı başlıkta ver. Eksik bilgi varsa eksik olduğunu söyle.'), '', `${tr('Veri kümesi')}: ${r.name}`, ...L.map((q, i) => `${i + 1}. [${tr(q.kind)}] ${tr(q.text)}\n   ${tr('Kanıt')}: ${q.evidence.map((e) => `${tr(e.k)}: ${tr(e.v)}`).join('; ')}`)].join('\n');
  }

  M3D.FelInterpret = { interpret, checks, prompt };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelInterpret;
})(typeof window !== 'undefined' ? window : globalThis);
