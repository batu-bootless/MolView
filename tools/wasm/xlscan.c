/*
 * Genişletilmiş kütüphanede (27 milyon SMILES) hızlı tarama. Derleme: tools/wasm/derle.sh → electron/xl-scan.wasm
 *
 * Girdi: satır sonuyla ayrılmış kanonik SMILES metni (bir parça, ≈100.000 satır).
 *  - sub(): alt yapı ön elemesi. Sorgu, electron/xl-query.js'in çıkardığı plandır (gerekli koşullar). Elenen
 *    satır kesinlikle eşleşmez; kalanları arayüzdeki kimya motoru kesin olarak denetler.
 *  - sim(): Morgan çevreleri (yarıçap 2) ile Tanimoto benzerliği; en yüksek puanlıları kimya motoru yeniden puanlar.
 *    Pakette satır başına 8 baytlık parmak izi varsa (fp() ile hazırlanır) satırların çoğu ayrıştırılmadan elenir.
 * Bütün diziler durağandır; molekül başına bellek ayrılmaz.
 */
typedef unsigned char u8;
typedef signed char i8;
typedef unsigned short u16;
typedef unsigned int u32;
typedef unsigned long long u64;
#define EXPORT(n) __attribute__((export_name(#n)))
#define MAXA 1500 /* daha büyük moleküller elenmez, olduğu gibi denetime gider */
#define MAXB 2000
#define MAXN 16
#define MAXQ 256
#define ARO 128 /* atom türü: atom numarası, aromatikse +128 */

enum { SINGLE = 1, DOUBLE = 2, TRIPLE = 4, AROM = 8, OTHER = 16 };

/* ---------- element tablosu ---------- */
static u8 EL[27][27]; /* [ilk harf][ikinci harf (0: yok)] → atom numarası */
static const char SYM[] =
  "H HeLiBeB C N O F NeNaMgAlSiP S ClArK CaScTiV CrMnFeCoNiCuZnGaGeAsSeBrKrRbSrY ZrNbMoTcRuRhPdAgCdInSnSbTeI Xe"
  "CsBaLaCePrNdPmSmEuGdTbDyHoErTmYbLuHfTaW ReOsIrPtAuHgTlPbBiPoAtRnFrRaAcThPaU NpPuAmCmBkCfEsFmMdNoLrRfDbSgBhHsMtDsRgCnNhFlMcLvTsOg";
static u8 T1[256]; /* köşeli ayraçsız atom türü; 0: atom değil */

EXPORT(init) void init(void) {
  for (u32 i = 0; i + 1 < sizeof(SYM); i += 2) {
    u32 b = SYM[i + 1] == ' ' ? 0 : SYM[i + 1] - 'a' + 1;
    EL[SYM[i] - 'A'][b] = (u8)(i / 2 + 1);
  }
  T1['B'] = 5; T1['C'] = 6; T1['N'] = 7; T1['O'] = 8; T1['F'] = 9; T1['P'] = 15; T1['S'] = 16; T1['I'] = 53;
  T1['b'] = 5 + ARO; T1['c'] = 6 + ARO; T1['n'] = 7 + ARO; T1['o'] = 8 + ARO; T1['p'] = 15 + ARO; T1['s'] = 16 + ARO;
}

/* ---------- bellek ---------- */
extern u8 __heap_base;
static u32 cap = 0;
/* n baytlık girdi alanı (0: ayrılamadı) */
EXPORT(input) u8 *input(u32 n) {
  u32 base = ((u32)&__heap_base + 15) & ~15u;
  if (n + 64 > cap) {
    u32 have = __builtin_wasm_memory_size(0) * 65536u;
    u32 want = base + n + 64;
    if (want > have && __builtin_wasm_memory_grow(0, (want - have + 65535) / 65536) == (u32)-1) return 0;
    cap = n + 64;
  }
  return (u8 *)base;
}

/* Satır sonu: sekizer bayt taranır (girdi alanının sonunda 64 bayt pay vardır) */
static inline const u8 *eol(const u8 *s) {
  for (;;) {
    u64 v;
    __builtin_memcpy(&v, s, 8);
    u64 m = v ^ 0x0a0a0a0a0a0a0a0aull;
    m = (m - 0x0101010101010101ull) & ~m & 0x8080808080808080ull;
    if (m) return s + (__builtin_ctzll(m) >> 3);
    s += 8;
  }
}

/* ---------- molekül ---------- */
static u32 na, nb, hasH; /* hasH: açık yazılmış hidrojen atomu var */
static u8 type[MAXA];
static i8 charge[MAXA];
static u8 hcount[MAXA], deg[MAXA], ring[MAXA], iso[MAXA];
static u16 nbr[MAXA][MAXN];
static u8 nbt[MAXA][MAXN];
static u16 nbb[MAXA][MAXN]; /* bağ numarası */
static u16 parent[MAXA];
static u16 depth[MAXA];

/* Köşeli ayracın içi: s '[' sonrasını gösterir; ']' sonrasını döndürür */
static const u8 *bracket(const u8 *s, u8 *t, i8 *q, u8 *h, u8 *is) {
  *q = 0; *h = 0; *is = 0;
  while (*s >= '0' && *s <= '9') { *is = 1; s++; }
  u32 z = 0;
  if (*s >= 'A' && *s <= 'Z') {
    u32 a = *s - 'A';
    if (s[1] >= 'a' && s[1] <= 'z' && EL[a][s[1] - 'a' + 1]) { z = EL[a][s[1] - 'a' + 1]; s += 2; }
    else { z = EL[a][0]; s++; }
  } else if (*s >= 'a' && *s <= 'z') {
    u32 a = *s - 'a';
    if (s[1] >= 'a' && s[1] <= 'z' && EL[a][s[1] - 'a' + 1]) { z = EL[a][s[1] - 'a' + 1] + ARO; s += 2; }
    else { z = EL[a][0] + ARO; s++; }
  } else if (*s == '*') s++;
  *t = (u8)z;
  while (*s && *s != ']') {
    if (*s == 'H') {
      *h = 1; s++;
      if (*s >= '0' && *s <= '9') *h = *s++ - '0';
    } else if (*s == '+' || *s == '-') {
      i8 sg = *s == '+' ? 1 : -1;
      int v = 1;
      s++;
      if (*s >= '0' && *s <= '9') { v = 0; while (*s >= '0' && *s <= '9') v = v * 10 + *s++ - '0'; }
      else while (*s == '+' || *s == '-') { v++; s++; }
      *q = (i8)(sg * v);
    } else s++;
  }
  return *s ? s + 1 : s;
}

static u32 link(u32 a, u32 b, u32 bt) {
  if (deg[a] >= MAXN || deg[b] >= MAXN || nb >= MAXB) return 0;
  nbr[a][deg[a]] = (u16)b; nbt[a][deg[a]] = (u8)bt; nbb[a][deg[a]++] = (u16)nb;
  nbr[b][deg[b]] = (u16)a; nbt[b][deg[b]] = (u8)bt; nbb[b][deg[b]++] = (u16)nb;
  nb++;
  return 1;
}

/* Bir satırı ayrıştırır. 1: tamam, 0: sığmadı/beklenmeyen yazım (satır elenmez) */
static u32 parse(const u8 *s, u32 full) {
  static u16 stack[MAXA];
  static u16 rAtom[100];
  static u8 rBond[100], rOpen[100];
  static u16 clA[MAXB], clB[MAXB];
  static u8 brk[MAXA];
  u32 sp = 0, prev = 0xffff, bond = 0, open = 0, ncl = 0;
  na = nb = hasH = 0;
  for (;;) {
    u8 c = *s;
    u32 t = T1[c];
    if (t || c == '[' || c == '*') {
      if (na >= MAXA) return 0;
      u32 a = na++;
      deg[a] = 0; ring[a] = 0;
      if (c == '[') { s = bracket(s + 1, &type[a], &charge[a], &hcount[a], &iso[a]); brk[a] = 1; if (type[a] == 1) hasH = 1; }
      else {
        s++;
        if (c == 'C' && *s == 'l') { t = 17; s++; }
        else if (c == 'B' && *s == 'r') { t = 35; s++; }
        type[a] = (u8)t; charge[a] = 0; hcount[a] = 0; iso[a] = 0; brk[a] = 0;
      }
      if (prev != 0xffff) {
        if (!bond) bond = (type[a] & type[prev] & ARO) ? AROM : SINGLE;
        if (!link(prev, a, bond)) return 0;
        parent[a] = (u16)prev; depth[a] = depth[prev] + 1;
      } else { parent[a] = 0xffff; depth[a] = 0; }
      prev = a; bond = 0;
      continue;
    }
    if ((c >= '0' && c <= '9') || c == '%') {
      u32 r;
      if (c == '%') {
        if (s[1] == '(') return 0;
        r = (s[1] - '0') * 10 + s[2] - '0'; s += 3;
      } else { r = c - '0'; s++; }
      if (r > 99 || prev == 0xffff) return 0;
      if (rOpen[r]) {
        u32 b = rAtom[r];
        u32 bt = bond ? bond : rBond[r];
        if (!bt) bt = (type[b] & type[prev] & ARO) ? AROM : SINGLE;
        if (!link(b, prev, bt)) goto bad;
        clA[ncl] = (u16)b; clB[ncl++] = (u16)prev;
        rOpen[r] = 0; open--;
      } else { rOpen[r] = 1; rAtom[r] = (u16)prev; rBond[r] = (u8)bond; open++; }
      bond = 0;
      continue;
    }
    switch (c) {
      case '(': if (sp >= MAXA) goto bad; stack[sp++] = (u16)prev; s++; break;
      case ')': if (!sp) goto bad; prev = stack[--sp]; s++; break;
      case '=': bond = DOUBLE; s++; break;
      case '#': bond = TRIPLE; s++; break;
      case ':': bond = AROM; s++; break;
      case '/': case '\\': s++; break; /* yalnız yön bilgisi */
      case '-': s++; if (*s == '>') { bond = OTHER; s++; } else bond = SINGLE; break;
      case '<': s++; if (*s == '-') s++; bond = OTHER; break;
      case '$': case '~': bond = OTHER; s++; break;
      case '.': prev = 0xffff; bond = 0; s++; break;
      case '\n': case 0: goto done;
      default: goto bad;
    }
  }
bad:
  if (open) for (u32 i = 0; i < 100; i++) rOpen[i] = 0;
  return 0;
done:
  if (open) { for (u32 i = 0; i < 100; i++) rOpen[i] = 0; return 0; }
  if (!full) return 1;
  /* halka atomları: her halka kapanışında ağaç üzerindeki yol */
  for (u32 i = 0; i < ncl; i++) {
    u32 a = clA[i], b = clB[i];
    while (a != b) {
      if (depth[a] >= depth[b]) { ring[a] = 1; a = parent[a]; }
      else { ring[b] = 1; b = parent[b]; }
      if (a == 0xffff || b == 0xffff) break;
    }
    if (a != 0xffff) ring[a] = 1;
  }
  /* örtük hidrojenler (yalnız köşeli ayraçsız atomlar) */
  for (u32 a = 0; a < na; a++) {
    if (brk[a]) continue;
    u32 v = 0, ar = 0;
    for (u32 k = 0; k < deg[a]; k++) {
      u32 t = nbt[a][k];
      if (t == AROM) { ar++; v += 1; }
      else v += t == DOUBLE ? 2 : t == TRIPLE ? 3 : 1;
    }
    if (ar) v += 1;
    u32 z = type[a] & 127, h = 0;
#define FILL(x) (v <= (x) ? (x) - v : 0)
    switch (z) {
      case 5: h = FILL(3); break;
      case 6: h = FILL(4); break;
      case 7: h = type[a] & ARO ? 0 : v <= 3 ? 3 - v : FILL(5); break;
      case 8: h = type[a] & ARO ? 0 : FILL(2); break;
      case 15: h = type[a] & ARO ? 0 : v <= 3 ? 3 - v : FILL(5); break;
      case 16: h = type[a] & ARO ? 0 : v <= 2 ? 2 - v : v <= 4 ? 4 - v : FILL(6); break;
      default: h = FILL(1);
    }
    hcount[a] = (u8)h;
  }
  return 1;
}

/* ---------- alt yapı ---------- */
typedef struct {
  u32 mask[8];   /* izin verilen atom türleri (256 bit) */
  int charge;    /* 127: fark etmez */
  int h, d, x;   /* toplam H, derece, toplam bağ; −1: fark etmez */
  int r;         /* −1: fark etmez, 0: halkada değil, 1: halkada */
  int iso;       /* 1: izotop numarası yazılmış olmalı */
  int from;      /* bağlandığı önceki adım (−1: yeni parça) */
  int bond;      /* o bağın izin verilen türleri */
  int nclose;    /* halka kapatan ek bağ sayısı */
  int close[14]; /* (adım, tür) çiftleri */
} QAtom;
static QAtom Q[MAXQ];
static u32 nq, needFull, nlane;
static u64 inc[2][256], need[2]; /* hızlı sayım: 8 ayrı küme, 16 bitlik şeritler */
static u32 qmap[MAXQ];
static u8 used[MAXA];

EXPORT(qptr) QAtom *qptr(void) { return Q; }
EXPORT(incptr) u64 *incptr(void) { return &inc[0][0]; }
EXPORT(needptr) u64 *needptr(void) { return need; }
EXPORT(setq) void setq(u32 n, u32 full) { nq = n; needFull = full; nlane = need[1] ? 2 : 1; }

static inline u32 atomOk(const QAtom *q, u32 a) {
  u32 t = type[a];
  if (!(q->mask[t >> 5] >> (t & 31) & 1)) return 0;
  if (deg[a] < q->nclose + (q->from >= 0)) return 0;
  if (q->charge != 127 && q->charge != charge[a]) return 0;
  if (q->iso && !iso[a]) return 0;
  if (!needFull || hasH) return 1;
  if (q->h >= 0 && q->h != hcount[a]) return 0;
  if (q->d >= 0 && q->d != deg[a]) return 0;
  if (q->x >= 0 && q->x != deg[a] + hcount[a]) return 0;
  if (q->r >= 0 && q->r != ring[a]) return 0;
  return 1;
}

static u32 budget;
static u32 match(u32 k) {
  if (k == nq) return 1;
  if (!budget) return 1; /* çok dallanan sorgu: karar kimya motoruna kalır */
  budget--;
  const QAtom *q = &Q[k];
  u32 p = q->from >= 0 ? qmap[q->from] : 0;
  u32 n = q->from >= 0 ? deg[p] : na;
  for (u32 i = 0; i < n; i++) {
    u32 a = i;
    if (q->from >= 0) {
      if (!((q->bond | OTHER) & nbt[p][i])) continue;
      a = nbr[p][i];
    }
    if (used[a] || !atomOk(q, a)) continue;
    u32 ok = 1;
    for (int c = 0; c < q->nclose && ok; c++) {
      u32 b = qmap[q->close[2 * c]];
      ok = 0;
      for (u32 j = 0; j < deg[a]; j++)
        if (nbr[a][j] == b && ((q->close[2 * c + 1] | OTHER) & nbt[a][j])) { ok = 1; break; }
    }
    if (!ok) continue;
    used[a] = 1; qmap[k] = a;
    u32 r = match(k + 1);
    used[a] = 0;
    if (r) return 1;
  }
  return 0;
}

/* Yalnız atom türlerini sayarak eleme: yeterli atom yoksa 0. *end: satır sonu */
static inline u32 quick(const u8 *s, const u8 **end) {
  u64 a0 = 0, a1 = 0;
  const u8 *b = s;
  for (;;) {
    u8 c = *s++;
    u32 t = T1[c];
    if (t) {
      if (c == 'C' && *s == 'l') { t = 17; s++; }
      else if (c == 'B' && *s == 'r') { t = 35; s++; }
    } else if (c == '[') {
      while (*s >= '0' && *s <= '9') s++;
      u32 lo = *s | 32, a = lo - 'a';
      if (a < 26) {
        u32 ar = *s >= 'a' ? ARO : 0;
        if (s[1] >= 'a' && s[1] <= 'z' && EL[a][s[1] - 'a' + 1]) t = EL[a][s[1] - 'a' + 1] + ar;
        else t = EL[a][0] + ar;
      }
      while (*s != ']' && *s != '\n') s++;
    } else if (c == '\n') break;
    else continue;
    a0 += inc[0][t]; a1 += inc[1][t];
  }
  *end = s;
  if (s - b > 30000) return 1;
#define HI 0x8000800080008000ull
  if ((((a0 | HI) - need[0]) & HI) != HI) return 0;
  return nlane == 1 || (((a1 | HI) - need[1]) & HI) == HI;
}

/* len baytlık metni tarar; geçen satırların [başlangıç, uzunluk, satır] üçlülerini out'a yazar, sayıyı döndürür */
EXPORT(sub) u32 sub(const u8 *s, u32 len, u32 *out, u32 max) {
  const u8 *e = s + len, *base = s;
  u32 row = 0, n = 0;
  while (s < e && n < max) {
    const u8 *end;
    if (quick(s, &end)) {
      u32 ok = 1;
      if (parse(s, needFull)) { budget = 20000; ok = na >= nq && match(0); }
      if (ok) { out[3 * n] = (u32)(s - base); out[3 * n + 1] = (u32)(end - s - 1); out[3 * n + 2] = row; n++; }
    }
    s = end; row++;
  }
  return n;
}

/* ---------- benzerlik ---------- */
#define TAB 8192
#define TBITS 13
static u32 fkey[TAB], fst[TAB]; /* molekülün çevreleri (damgalı küme) */
static u32 stamp = 0;
static u32 qkey[1024], qst[1024]; /* sorgunun çevreleri */
static u32 nqf; /* sorgudaki farklı çevre sayısı */
/* Üst sınır tablosu: atom özeti (yarıçap 0 ya da 1) → sorguda bu merkezin çevresindeki daha büyük çevre sayısı.
 * Merkezin özeti molekülde yoksa o çevreler de ortak olamaz. */
static u32 wkey[2048], wval[2048], wst[2048], wseen[2048];
static u32 inv[MAXA], nxt[MAXA];
static u8 dead[MAXA];
static u32 cen0[2 * MAXA], cen1[2 * MAXA]; /* sorgu çıkarılırken çevre merkezleri */
static u64 env[MAXA][4], env2[MAXA][4];
static u32 envSt[TAB], envAt[TAB];
static u64 envList[2 * MAXA][4];
static u32 envInv[2 * MAXA];

static inline u32 mix(u32 h, u32 v) {
  h ^= v * 0xcc9e2d51u; h = (h << 13) | (h >> 19); h = h * 5 + 0xe6546b64u;
  return h ^ (h >> 15);
}
static inline u32 addf(u32 f) { /* yeni çevre mi */
  u32 i = (f * 0x9e3779b1u) >> (32 - TBITS);
  while (fst[i] == stamp) { if (fkey[i] == f) return 0; i = (i + 1) & (TAB - 1); }
  fst[i] = stamp; fkey[i] = f;
  return 1;
}
static inline u32 inQ(u32 f) {
  u32 i = (f * 0x9e3779b1u) >> 22;
  while (qst[i]) { if (qkey[i] == f) return 1; i = (i + 1) & 1023; }
  return 0;
}

static void wadd(u32 key, u32 v) {
  u32 i = (key * 0x9e3779b1u) >> 21;
  while (wst[i] && wkey[i] != key) i = (i + 1) & 2047;
  if (!wst[i]) { wst[i] = 1; wkey[i] = key; wval[i] = 0; wseen[i] = 0; }
  wval[i] += v;
}
static inline u32 wget(u32 key) { /* molekül başına bir kez sayılır */
  u32 i = (key * 0x9e3779b1u) >> 21;
  while (wst[i]) {
    if (wkey[i] == key) { if (wseen[i] == stamp) return 0; wseen[i] = stamp; return wval[i]; }
    i = (i + 1) & 2047;
  }
  return 0;
}

/* Ayrıştırılmış molekülün çevrelerini çıkarır. common/total: sorguyla ortak ve toplam farklı çevre.
 * lim > 0 ise en çok ulaşılabilecek benzerlik lim'in (binde) altına düşünce 0 döner. */
static u32 morgan(u32 *common, u32 *total, u32 lim, u32 *list, u32 wq) {
  static u32 inv0[MAXA];
  u32 c = 0, n = 0, more = 0;
  if (++stamp == 0) { for (u32 i = 0; i < TAB; i++) fst[i] = envSt[i] = 0; stamp = 1; }
  u32 W = (nb + 63) >> 6;
  u32 big = W > 4 || na > 1000;
  for (u32 a = 0; a < na; a++) {
    u32 z = type[a] & 127;
    u32 h = mix(mix(mix(mix(mix(0x3c6ef372u, z), deg[a] + hcount[a]), hcount[a]), (u32)(charge[a] + 16)), iso[a] * 2 + ring[a]);
    inv[a] = h; dead[a] = 0;
    if (wq) inv0[a] = h;
    if (!big) for (u32 w = 0; w < W; w++) env[a][w] = 0;
    if (addf(h)) { if (list) list[n] = h; n++; if (inQ(h)) { c++; more += wget(h); } }
  }
  if (lim) { /* üst sınır: kalan çevrelerin hepsi ortak olsa bile */
    if ((c + more) * 1000 < lim * (nqf + n - c)) return 0;
  }
  u32 ne = 0;
  more = 0;
  for (u32 r = 1; r <= 2; r++) {
    u32 first = ne;
    for (u32 a = 0; a < na; a++) {
      if (dead[a]) { nxt[a] = inv[a]; continue; }
      u32 d = deg[a];
      if (!d) { dead[a] = 1; nxt[a] = inv[a]; continue; }
      /* komşular sıradan bağımsız: (bağ, komşu) özetleri sıralanır */
      u32 v[MAXN];
      for (u32 k = 0; k < d; k++) {
        u32 x = mix(nbt[a][k], inv[nbr[a][k]]);
        u32 j = k;
        while (j && v[j - 1] > x) { v[j] = v[j - 1]; j--; }
        v[j] = x;
      }
      u32 h = mix(0x1b873593u + r, inv[a]);
      for (u32 k = 0; k < d; k++) h = mix(h, v[k]);
      nxt[a] = h;
      if (r == 1 && lim) more += wget(h);
      if (big) { if (addf(h)) { if (list) list[n] = h; n++; c += inQ(h); } continue; }
      for (u32 w = 0; w < W; w++) env2[a][w] = env[a][w];
      for (u32 k = 0; k < d; k++) {
        u32 b = nbb[a][k], o = nbr[a][k];
        env2[a][b >> 6] |= 1ull << (b & 63);
        for (u32 w = 0; w < W; w++) env2[a][w] |= env[o][w];
      }
      /* aynı bağ kümesini kapsayan çevre yinelenir: atılır (aynı katmanda küçük özet kalır) */
      u64 key = 0;
      for (u32 w = 0; w < W; w++) key = (key ^ env2[a][w]) * 0x9e3779b97f4a7c15ull;
      u32 i = (u32)(key >> (64 - TBITS)), hit = 0;
      while (envSt[i] == stamp) {
        u32 at = envAt[i], same = 1;
        for (u32 w = 0; w < W; w++) if (envList[at][w] != env2[a][w]) { same = 0; break; }
        if (same) { hit = 1; if (at >= first && h < envInv[at]) envInv[at] = h; break; }
        i = (i + 1) & (TAB - 1);
      }
      if (hit) { dead[a] = 1; continue; }
      envSt[i] = stamp; envAt[i] = ne;
      for (u32 w = 0; w < W; w++) envList[ne][w] = env2[a][w];
      if (wq) { cen0[ne] = inv0[a]; cen1[ne] = r == 2 ? inv[a] : 0; }
      envInv[ne++] = h;
    }
    if (!big) {
      for (u32 k = first; k < ne; k++) { u32 h = envInv[k]; if (addf(h)) { if (list) list[n] = h; n++; c += inQ(h); } }
      for (u32 a = 0; a < na; a++) for (u32 w = 0; w < W; w++) env[a][w] = env2[a][w];
    }
    for (u32 a = 0; a < na; a++) inv[a] = nxt[a];
    if (wq && !big) for (u32 k = first; k < ne; k++) { wadd(cen0[k], 1); if (r == 2) wadd(cen1[k], 1); }
    if (lim && r == 1 && (c + more) * 1000 < lim * (nqf + n - c)) return 0;
  }
  *common = c; *total = n;
  return 1;
}

/* ---------- parmak izi ---------- */
/* Satır başına 8 bayt: 56 bitlik çevre damgası + farklı çevre sayısı (255'te durur). Taramada,
 * molekül ayrıştırılmadan ortak çevre sayısına üst sınır verir; elenen satır kesinlikle eşiğin altındadır. */
#define FPBITS 56
static u32 LANE[7][256]; /* damganın her baytı → o baytın bitlerine düşen sorgu çevresi sayısı */
static inline u32 bitOf(u32 h) { return (u32)(((u64)(u32)(h * 0x85ebca6bu) * FPBITS) >> 32); }

/* Parçadaki her satır için parmak izi yazar (okunamayan satır: sıfır). out: 8 × satır sayısı bayt. */
EXPORT(fp) u32 fp(const u8 *s, u32 len, u8 *out) {
  static u32 list[3 * MAXA];
  const u8 *e = s + len;
  u32 row = 0;
  while (s < e) {
    const u8 *end = eol(s);
    u32 c, n;
    u64 v = 0;
    if (parse(s, 1) && morgan(&c, &n, 0, list, 0)) {
      for (u32 k = 0; k < n; k++) v |= 1ull << bitOf(list[k]);
      v = (v & ((1ull << FPBITS) - 1)) | ((u64)(n > 255 ? 255 : n) << FPBITS);
    }
    __builtin_memcpy(out + 8 * row, &v, 8);
    s = end + 1; row++;
  }
  return row;
}

/* Sorgu SMILES'ı girdi alanının başında; farklı çevre sayısını döndürür (0: okunamadı) */
EXPORT(simq) u32 simq(const u8 *s) {
  static u32 list[3 * MAXA];
  u32 c, n;
  for (u32 i = 0; i < 1024; i++) qst[i] = 0;
  for (u32 i = 0; i < 2048; i++) wst[i] = 0;
  nqf = 0;
  if (!parse(s, 1) || na > 300 || nb > 256) return 0;
  morgan(&c, &n, 0, list, 1);
  u32 w[FPBITS];
  for (u32 b = 0; b < FPBITS; b++) w[b] = 0;
  for (u32 k = 0; k < n; k++) {
    u32 i = (list[k] * 0x9e3779b1u) >> 22;
    while (qst[i]) i = (i + 1) & 1023;
    qst[i] = 1; qkey[i] = list[k];
    w[bitOf(list[k])]++;
  }
  for (u32 i = 0; i < 7; i++)
    for (u32 b = 0; b < 256; b++) {
      u32 sum = 0;
      for (u32 j = 0; j < 8; j++) if (b & (1u << j)) sum += w[8 * i + j];
      LANE[i][b] = sum;
    }
  nqf = n;
  return n;
}
/* Benzerliği (binde) lim ve üstü olan satırlar: [başlangıç, uzunluk, satır, puan].
 * fps: satır başına 8 baytlık parmak izi (0: yok, bütün satırlar ayrıştırılır). */
EXPORT(sim) u32 sim(const u8 *s, u32 len, u32 *out, u32 max, u32 lim, const u8 *fps) {
  const u8 *e = s + len, *base = s;
  u32 row = 0, n = 0;
  while (s < e && n < max) {
    const u8 *end = eol(s);
    u32 c, t, go = 1;
    if (fps) { /* damgadan üst sınır: ortak çevre sayısı en çok cb, farklı çevre sayısı en az tb */
      u64 v;
      __builtin_memcpy(&v, fps + 8 * row, 8);
      u32 cb = 0;
      for (u32 i = 0; i < 7; i++) cb += LANE[i][(u32)(v >> (8 * i)) & 255];
      if (cb > nqf) cb = nqf;
      u32 tb = (u32)(v >> FPBITS);
      if (tb < cb) tb = cb;
      go = cb * 1000 >= lim * (nqf + tb - cb);
    }
    /* molekül çok küçükse yeterli ortak çevresi olamaz: harf sayısı atom sayısından az olamaz */
    if (go && (u64)3 * (end - s) * 1000 >= (u64)lim * nqf && parse(s, 1) && morgan(&c, &t, lim, 0, 0)) {
      u32 sc = c * 1000 / (nqf + t - c);
      if (sc >= lim) { out[4 * n] = (u32)(s - base); out[4 * n + 1] = (u32)(end - s); out[4 * n + 2] = row; out[4 * n + 3] = sc; n++; }
    }
    s = end + 1; row++;
  }
  return n;
}
