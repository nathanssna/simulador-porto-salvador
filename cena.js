// Junta tudo: lê o estado do Terminal (sim.js), monta as instâncias, move a câmera, cuida da luz e da interface.
// Não decide regra de operação.
(async () => {
const $ = (i) => document.getElementById(i), URLP = new URLSearchParams(location.search), calmo = matchMedia("(prefers-reduced-motion:reduce)").matches;
const lin = (h) => hex(h).map((v) => Math.pow(v / 255, 2.2)), S = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, mix = (a, b, k) => a + (b - a) * k;
const espera = () => new Promise((r) => setTimeout(r, 0)), carga = (t, p) => { $("ctxt").textContent = t; $("cbar").style.transform = `scaleX(${p})`; return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };

// ---------- montagem ----------
const cel = matchMedia("(pointer:coarse)").matches, NIVEIS = {
  alta: { sombra: 3072, sombra2: 3072, msaa: 4, espelho: 0.5, ao: true, px: 3300000, aniso: 8, chao: 4096, taa: true },
  media: { sombra: 2048, sombra2: 2048, msaa: 4, espelho: 0.36, ao: true, px: 1900000, aniso: 4, chao: 4096, taa: true },
  baixa: { sombra: 1536, sombra2: 1536, msaa: 2, espelho: 0.25, ao: false, px: 900000, aniso: 2, chao: 2048, taa: false },
}, nivel = URLP.get("q") in NIVEIS ? URLP.get("q") : cel ? "baixa" : "media";
let M, C, T;
try {
  await carga("Ligando o motor gráfico", 0.05); M = new Motor($("tela"), { ...NIVEIS[nivel] }); C = new Cenario(M);
  await carga("Pintando o terminal e as ruas", 0.15); C.texturas(); C.chao();
  await carga("Erguendo a Cidade Baixa e a Cidade Alta", 0.45); C.cidade();
  await carga("Plantando a encosta", 0.65); C.espalha(); C.iluminacao();
  await carga("Movimentando o pátio", 0.8); T = new Terminal(); await Promise.all([M.camadas("mat", "texturas/materiais_cor.jpg", 512, 512, 9, [128, 128, 128]), M.camadas("rel", "texturas/materiais_relevo.jpg", 512, 512, 9, [128, 128, 158]), M.camadas("nuvem", "texturas/nuvens.png", 1024, 256, 3, [0, 128, 0])]); if (MAPA) M.fotoAerea(C.pecas, C.malha); M.assaLuz(C.pecas, C.malha); await carga("Abrindo o porto", 0.95);
} catch (e) { $("ctxt").textContent = "Não consegui abrir o 3D. " + e.message; $("cbar").parentNode.hidden = true; console.error(e); return; }

// ---------- contêineres ----------
const MARCAS = [["#9c2129", 15], ["#c03a2c", 9], ["#d8632c", 6], ["#1d4a97", 12], ["#2c6bc0", 9], ["#1b3362", 6], ["#4d92c8", 4], ["#2c8a53", 9], ["#4ea36a", 4], ["#99a0a5", 7], ["#d9dad6", 10], ["#e39c3c", 4], ["#dab63c", 2]].flatMap(([c, n]) => { const k = hex(c), v = k[0] * 0.3 + k[1] * 0.55 + k[2] * 0.15; return Array(n).fill([k.map((q) => Math.pow((v + (q - v) * 0.8) / 255, 2.2)), 0]); }), REEFER = lin("#d9dad6");
const LAR = lin("#ff6a1c"), AZU = lin("#39aef0"), VER = lin("#2fd08a"), ROX = lin("#b07bff"), hasha = (n) => { n = Math.imul(n ^ 0x9e37, 0x85ebca6b); return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };
function veste(c) { if (c.pele) return c.pele; const m = MARCAS[(hasha(c.id) * MARCAS.length) | 0], v = Math.pow(0.8 + 0.16 * hasha(c.id + 7), 2.2); return (c.pele = { cor: (c.reefer ? REEFER : m[0]).map((k) => k * v), marca: 0, sujo: hasha(c.id + 31) }); }
let modo = "porto", foco = null, focoNavio = null;
function destaque(c) {                                        // [cor, vivo] nos modos de raio-x
  if (modo === "um" && foco) { if (c === foco) return [LAR, 1.6]; if (bloqueiam.has(c)) return [AZU, 1.4]; }
  else if (modo === "navio" && focoNavio && (c.navio === focoNavio || c.de === focoNavio)) { if (c.de === focoNavio) return c.loc.t === "navio" && c.loc.n === focoNavio ? [LAR, 1.25] : [VER, 1.3]; if (c.tipo === "imp") return c.loc.t === "navio" ? [LAR, 1.25] : [VER, 1.3]; if (c.tipo === "exp") return c.loc.t === "navio" ? [ROX, 1.3] : [AZU, 1.3]; }
  return null;
}
let bloqueiam = new Set();
function escreve(d, i, c, x, y, z, h) { const p = veste(c), e = modo === "porto" ? null : destaque(c), k = e ? e[0] : p.cor; i *= 12; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = h; d[i + 4] = p.marca; d[i + 5] = c.reefer ? 1 : 0; d[i + 6] = p.sujo; d[i + 7] = 0; d[i + 8] = k[0]; d[i + 9] = k[1]; d[i + 10] = k[2]; d[i + 11] = e ? e[1] : 0; }
const patio = M.lote("cx", 4200, {}), moveis = M.lote("cx", 420, { ref: true }), fixos = M.lote("cx", 1500, {});
let patioSujo = true, naviosSujos = new Set();
function atualizaPatio() { let n = 0; for (const q of T.quadras) for (const b of q.baias) for (let r = 0; r < G.ROWS; r++) { const p = b.pilhas[r], z = T.zFila(q, r); for (let a = 0; a < p.length && n < 4200; a++) escreve(patio.dados, n++, p[a], b.x + (hasha(p[a].id + 3) - 0.5) * 0.12, a * G.CH, z + (hasha(p[a].id + 5) - 0.5) * 0.08, 0); } T.vaz.forEach((col, i) => col.forEach((p, r) => p.forEach((c, a) => { if (n < 4200) escreve(patio.dados, n++, c, G.VAZ.x0 + i * 12.7 + (hasha(c.id + 3) - 0.5) * 0.12, a * G.CH, G.VAZ.z0 + r * 2.55, 0); }))); M.poe(patio, patio.dados, n); }
{ // vazios (reach stacker) e pátio norte: decorativo, não entra na simulação
  const r = sorteador(77); let n = 0; const bloco = (x0, z0, nx, nz, max, vazio) => { for (let i = 0; i < nx; i++) { const h0 = 1 + r() * max; for (let j = 0; j < nz; j++) { const h = Math.max(0, Math.min(max, Math.round(h0 + (r() - 0.5) * 2.4))); for (let a = 0; a < h && n < 1500; a++) escreve(fixos.dados, n++, { id: 900000 + n * 13, reefer: r() < 0.05 }, x0 + i * 12.7, a * G.CH, z0 + j * 2.55, 0); } } };
  bloco(512, 258.6, 11, 4, 5); bloco(512, 273, 11, 4, 5); bloco(518, 296, 10, 5, 5); bloco(540, 398, 7, 4, 3); bloco(540, 418, 7, 4, 3); bloco(540, 438, 6, 4, 3); bloco(284, 330, 0, 0, 0); M.poe(fixos, fixos.dados, n);
}

// ---------- peças móveis ----------
const D = MODELOS, dyn = (m, max, o = {}) => M.peca(m, { max, ref: false, ...o }), P = {
  portico: dyn(D.portico(), 9, { ref: true }), lanca: dyn(D.lanca(62), 9, { ref: true }), trole: dyn(D.trole(), 9, { ref: true }), spread: dyn(D.spreader(), 40, { ref: true }), rtg: dyn(D.rtg(), 24), trtg: dyn(D.troleRTG(), 24),
  carreta: dyn(D.carreta(), 300), plataforma: dyn(D.plataforma(), 80), cavalo: dyn(D.cavalo(), 240), carro: dyn(D.carro(), 420, { som: false }), onibus: dyn(D.onibus(), 40, { som: false }), reach: dyn(D.empilhadeira(), 6), braco: dyn(D.bracoReach(), 6), garra: dyn(D.garraReach(), 6),
  reboc: dyn(D.rebocador(), 2, { ref: true }), balsa: dyn(D.balsa(), 2, { ref: true }), lancha: dyn(D.lancha(), 6, { ref: true }), vela: dyn(D.saveiro(), 6, { ref: true }), gran: dyn(D.graneleiro(182, 30), 1, { ref: true }),
}, cabos = M.lote("seg", 700, { ref: true }), linhas = M.lote("lin", 1600), halos = M.lote("lin", 9000);
const pecas = [patio, moveis, fixos, ...Object.values(P), cabos, ...C.pecas];
class Lista { constructor(p) { this.p = p; this.n = 0; } add(x, y, z, h, cor = [1, 1, 1], vivo = 0, sx = 1, sy = 1, sz = 1, pit = 0) { if (this.n >= this.p.max) return; const d = this.p.dados, i = this.n++ * 12; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = h; d[i + 4] = sx; d[i + 5] = sy; d[i + 6] = sz; d[i + 7] = pit; d[i + 8] = cor[0]; d[i + 9] = cor[1]; d[i + 10] = cor[2]; d[i + 11] = vivo; } fim() { M.poe(this.p, this.p.dados, this.n); this.n = 0; } }
const L = Object.fromEntries(Object.entries(P).map(([k, p]) => [k, new Lista(p)])), Lcab = new Lista(cabos), Llin = new Lista(linhas), Lhal = new Lista(halos), Lmov = { n: 0 };
const cabo = (a, b, r, cor, vivo) => Lcab.add(a[0], a[1], a[2], r, cor, vivo, b[0], b[1], b[2], 0), risco = (a, b, px, cor, alfa, s = 0) => Llin.add(a[0], a[1], a[2], px, cor, alfa, b[0], b[1], b[2], s);
const PRETO = [0.02, 0.022, 0.025], CORES = { md: lin("#ece8de"), sd: lin("#ece8de"), lig: lin("#d2d5d2"), rtg: lin("#d9d6ca"), ele: lin("#565e64"), tt: lin("#4b5359") }, CAB = ["#d8d9d5", "#8d8a84", "#5b6166", "#b9b4a8", "#e6e6e2", "#3d4347"].map(lin), CARRO = ["#e9e9e6", "#c9cccd", "#2a2d30", "#8a9094", "#a3231f", "#28497a", "#5f6668", "#f2f1ea"].map(lin);
const CASCOS = ["#1d2f45", "#27303c", "#1f4450", "#2b2f3a", "#1d2f45", "#1f4450"].map(lin), LADO = Math.atan2(-0.851, 0.525), LIG = [[-40, 40], [-80, 104], [-120, 168]];
// rastro do que anda rápido: o veículo, o carro do guindaste e a carga aparecem em três posições anteriores, cada vez mais transparentes
const RASTROS = [0.47, 0.31, 0.17].map((alfa) => { const o = { som: false }, p = { plataforma: dyn(D.plataforma(), 80, o), carreta: dyn(D.carreta(), 160, o), cavalo: dyn(D.cavalo(), 160, o), trole: dyn(D.trole(), 9, o), spread: dyn(D.spreader(), 40, o), cx: M.lote("cx", 240, o) }; return { alfa, pecas: Object.values(p), cx: p.cx, n: 0, L: Object.fromEntries(Object.entries(p).filter(([k]) => k !== "cx").map(([k, q]) => [k, new Lista(q)])) }; });
const andou = new WeakMap(), volta = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
function rastro(o, y, desenhar) {                             // o: veículo ou guindaste; desenhar(rastro, posição) põe as peças
  const g = andou.get(o), p = [o.x, y, o.z, o.h ?? 0, o.hc ?? o.h ?? 0]; if (!g) { andou.set(o, [p, p]); return; }
  RASTROS.forEach((r, i) => { const t = 0.62 * (i + 1), [a, b, k] = t < 1 ? [p, g[0], t] : [g[0], g[1], t - 1], q = a.map((v, j) => mix(v, j > 2 ? volta(v, b[j]) : b[j], k)), d = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]); if (d > 1.2 && d < 90) desenhar(r, q); });
  andou.set(o, [p, g[0]]);
}
const rastroCx = (r, c, x, y, z, h) => { if (r.n < r.cx.max) escreve(r.cx.dados, r.n++, c, x, y, z, h); };
const gira = (h, x, z) => [Math.cos(h) * x - Math.sin(h) * z, Math.sin(h) * x + Math.cos(h) * z];
function desenhaPortico(ox, oz, h, esc, cor, lan, tz, ty, seg, vivo) {
  const w = (x, y, z) => { const [a, b] = gira(h, x * esc, z * esc); return [ox + a, y * esc, oz + b]; }, pit = S(lan) * 1.36, c = Math.cos(pit), s = Math.sin(pit), HL = D.HL;
  L.portico.add(ox, 0, oz, h, cor, vivo, esc, esc, esc); const a = w(0, HL, 0); L.lanca.add(a[0], a[1], a[2], h, cor, vivo, esc, esc, esc, pit);
  for (const [d, y0] of D.ESTAIS) for (const l of [-1, 1]) cabo(w(l * 2.3, y0, 9), w(l * 3.2, HL + c * 2.9 + s * d, -c * d + s * 2.9), 0.19 * esc, cor, vivo);
  const t = w(0, HL, tz); L.trole.add(t[0], t[1], t[2], h, cor, vivo, esc, esc, esc); const y = ty / esc + 2.59; L.spread.add(t[0], y * esc, t[2], h, cor, vivo);
  for (const x of [-1.9, 1.9]) for (const z of [-0.7, 0.7]) cabo(w(x, HL + 0.4, tz + z), w(x * 0.55, y + 1.7, tz + z * 0.6), 0.045, PRETO, vivo);
}

// ---------- navios ----------
const NV = new Map(), NOMES = ["Baía Aurora", "Maré de Março", "Vento Nordeste", "Ilha dos Frades", "Costa do Dendê", "Rio Paraguaçu"], nomeNavio = (n) => NOMES[(n.id - 1) % 6];
const formas = new Map(); // molde de cada tipo de navio é reaproveitado
function navio3D(n) {
  let v = NV.get(n); if (v) return v; const ch = n.tam + "x" + n.boca; let f = formas.get(ch);
  if (!f) { f = D.navio(n.tam, n.boca, n.baias); formas.set(ch, f); }
  const k = (n.id - 1) % 6, casco = M.peca(f, { ref: true, m: new Float32Array(16) }), cx = M.lote("cx", 2600, { ref: true, m: new Float32Array(16) }); M.poe(casco, [0, 0, 0, 0, 1, 1, 1, 0, ...CASCOS[k], 0]);
  const nm = new Molde(64); for (const s of [-1, 1]) { const z = s * (n.boca / 2 + 0.06), x = n.tam * 0.18, w = 26 * s; nm.letra([x - w, 6, z], [x + w, 6, z], [x + w, 9.6, z], [x - w, 9.6, z], 8 + k); } const nome = M.peca(nm, { uma: true, m: new Float32Array(16), som: false });
  v = { casco, cx, nome, m: null }; NV.set(n, v); pecas.push(casco, cx, nome); naviosSujos.add(n); return v;
}
function matriz(x, y, z, h, rol = 0) { const c = Math.cos(h), s = Math.sin(h), a = Math.cos(rol), b = Math.sin(rol); return new Float32Array([c, 0, s, 0, s * b, a, -c * b, 0, -s * a, b, c * a, 0, x, y, z, 1]); }
function solta(p) { const g = M.g; g.deleteVertexArray(p.v); g.deleteBuffer(p.ib); const i = pecas.indexOf(p); if (i >= 0) pecas.splice(i, 1); }
function atualizaNavio(n, v) { let k = 0; for (const b of n.baias) for (let r = 0; r < b.larg; r++) { const p = b.pilhas[r], z = (r - (b.larg - 1) / 2) * 2.55; for (let a = 0; a < p.length && k < 2600; a++) escreve(v.cx.dados, k++, p[a], b.ox, G.DECK + 3 + a * G.CH, z, 0); } M.poe(v.cx, v.cx.dados, k); }

// ---------- figurantes: carros, ônibus, barcos ----------
const REACH = [{ x: 498, z: 274, h: 1.57, y: 5 }, { x: 522, z: 432, h: 0, y: 5 }]; // reach stackers paradas
const FIG = { carros: [], barcos: [] };
{
  const r = sorteador(12), vias = C.D.ruas.filter(({ c: [w] }) => w >= 100).map(({ c: [w, f], p }) => ({ t: new Trilha(p), w: w / 10, uma: f & 1 })).filter((v) => v.t.L > 30 && v.t.p.some((q) => Math.hypot(q[0] - 300, q[1] - 300) < 1700)), tot = vias.reduce((s, v) => s + v.t.L, 0);
  for (let i = 0; i < 380; i++) { let k = r() * tot, v = vias[0]; for (v of vias) { if ((k -= v.t.L) < 0) break; } FIG.carros.push({ v, s: r() * v.t.L, vel: 7 + r() * 8, ida: v.uma || r() < 0.5, l: r(), cor: CARRO[(r() * 8) | 0], bus: r() < 0.09 }); }
  FIG.barcos.push({ t: curva([[846, 170], [800, -60], [500, -760], [-900, -2600], [-3600, -6200], [-5200, -9000]]), s: 700, vel: 8, tipo: "balsa", L: 72, B: 16 }, { t: curva([[-5200, -9200], [-3300, -6000], [-700, -2700], [640, -820], [880, -80], [866, 160]]), s: 3800, vel: 8, tipo: "balsa", L: 72, B: 16 });
  for (let i = 0; i < 5; i++) { const x = -1900 + r() * 2400, z = -1100 - r() * 1300, d = 260 + r() * 420; FIG.barcos.push({ t: curva([[x, z], [x + d, z - d * 0.5], [x + d * 1.7, z + d * 0.4], [x + d * 0.8, z + d * 0.7], [x, z]]), s: r() * 900, vel: i % 2 ? 9 : 2.2, tipo: i % 2 ? "lancha" : "vela", L: i % 2 ? 11 : 13, B: 4, volta: 1 }); }
}
const REB = new Rebocadores((x, z) => C.mar(x, z));

// ---------- luz: posição do sol em Salvador (13° S) ----------
const HORA0 = G.HORA0, CEUS = [ // altura do sol, zênite, horizonte, horizonte do sol, cor do sol, chão, exposição
  [-90, [.005, .012, .034], [.020, .034, .070], [.022, .035, .072], [.20, .27, .44], [.010, .014, .025], 2.0], [-14, [.007, .015, .042], [.028, .036, .078], [.07, .055, .08], [.16, .22, .36], [.011, .015, .027], 1.95], [-6, [.030, .060, .19], [.17, .16, .28], [1.0, .42, .20], [0, 0, 0], [.03, .035, .06], 1.75],
  [-1, [.060, .12, .34], [.30, .22, .30], [1.55, .42, .11], [1.2, .32, .07], [.06, .05, .06], 1.35], [4, [.080, .17, .47], [.42, .33, .36], [1.75, .60, .17], [7.4, 2.7, .80], [.10, .08, .07], 1.06], [14, [.13, .32, .84], [.86, .98, 1.08], [1.6, 1.2, .82], [9.6, 6.2, 3.5], [.19, .165, .135], .92], [35, [.10, .33, .95], [.78, 1.12, 1.38], [1.35, 1.5, 1.55], [11.4, 9.0, 6.4], [.24, .22, .18], .82], [90, [.085, .31, .98], [.80, 1.15, 1.45], [1.1, 1.4, 1.6], [10.2, 9.0, 7.4], [.34, .32, .27], .80]];
const LZ = { modo: "tarde", h: HORA0, tempo: 0, nuvens: 0.52 }, FIXAS = { manha: 8.2, tarde: 15.6, poente: 17.62, noite: 20.5 };
function luz(hora, raio) {
  const d = -0.17, f = -0.2262, H = (hora - 12) * Math.PI / 12, e = -Math.cos(d) * Math.sin(H), n = Math.cos(f) * Math.sin(d) - Math.sin(f) * Math.cos(d) * Math.cos(H), u = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H), UX = 0.33116, UY = 0.94358;
  let dir = V3.un([e * UX + n * UY, u, e * UY - n * UX]); const a = Math.asin(u) * 57.296; let i = 0; while (i < CEUS.length - 2 && CEUS[i + 1][0] < a) i++; const A = CEUS[i], B = CEUS[i + 1], k = Math.max(0, Math.min(1, (a - A[0]) / (B[0] - A[0]))), m = (j) => V3.mix(A[j], B[j], k), lua = V3.un([0.45, 0.8, -0.35]);
  const noite = 1 - S((a + 7) / 11), sol = a < -8 ? lua : dir, som = a < -8 ? lua : V3.un([dir[0], Math.max(0.055, dir[1]), dir[2]]);
  return { sol, solSombra: som, corSol: m(4), ceuA: m(1), ceuH: m(2), ceuS: m(3), ambC: m(5), noite, raio, tempo: LZ.tempo, nuvens: LZ.nuvens, nevoa: 0.000022, nevoa2: 0.00004, exposicao: mix(mix(A[6], B[6], k) * (1 + 0.75 * Math.exp(-(((sol[1] - 0.06) / 0.11) ** 2)) * (1 - noite)), 1.5, raio), saturacao: mix(1.04, 1.05, raio), limiar: mix(3.4, 0.75, Math.max(noite, raio)) };
}

// ---------- câmera ----------
const cam = { a: [580, 16, -21], d: 230, g: -0.75, p: 0.62, fov: 0.68 }, alvo = { ...cam, a: [...cam.a] };
const PLANOS = [ // passeio automático: [alvo, distância, giro, inclinação] de -> para
  [[[580, 16, -21], 230, -0.75, 0.62], [[555, 16, -16], 200, -1.0, 0.56], 17], [[[520, 14, -12], 175, -1.25, 0.52], [[455, 14, -8], 150, -1.05, 0.48], 17], [[[300, 6, 90], 300, -1.75, 0.60], [[340, 6, 100], 270, -1.45, 0.56], 17], [[[560, 16, -4], 95, -0.55, 0.44], [[490, 18, -2], 88, -0.85, 0.42], 15],
  [[[150, 4, 120], 150, 2.3, 0.50], [[250, 4, 130], 135, 1.95, 0.46], 15], [[[330, 6, 120], 540, -1.2, 0.66], [[330, 6, 110], 470, -1.45, 0.62], 18], [[[700, 12, -24], 120, -2.5, 0.44], [[630, 14, -20], 110, -2.15, 0.46], 15], [[[430, 3, 200], 105, 0.9, 0.46], [[400, 3, 170], 115, 0.6, 0.48], 14]];
let auto = !calmo && !URLP.has("fixa"), plano = 0, tPlano = 0, corte = 0;
const poseCam = (c) => { const k = Math.cos(c.p), dx = k * Math.cos(c.g), dy = Math.sin(c.p), dz = k * Math.sin(c.g), cabe = (a, v, l) => (Math.abs(v) < 1e-5 ? 1e9 : ((v > 0 ? l[1] : l[0]) - a) / v); // a câmera não sai da região do porto
  c = { ...c, d: Math.max(10, Math.min(c.d, cabe(c.a[0], dx, VISTA.x), cabe(c.a[2], dz, VISTA.z), cabe(c.a[1], dy, [-20, VISTA.y]))) }; const o = [c.a[0] + c.d * k * Math.cos(c.g), c.a[1] + c.d * Math.sin(c.p), c.a[2] + c.d * k * Math.sin(c.g)], ch = C.alt(o[0], o[2]) + 2.2; if (o[1] < ch) o[1] = ch; return { olho: o, alvo: c.a, fov: c.fov }; };
function manual() { if (auto) { auto = false; document.body.classList.remove("auto"); } $("auto").hidden = modo === "um"; }
function limita() { alvo.d = Math.max(14, Math.min(MAPA ? 560 : 900, alvo.d)); alvo.p = Math.max(MAPA ? mix(0.22, 0.46, Math.min(1, alvo.d / 220)) : 0.03, Math.min(1.5, alvo.p)); alvo.a[0] = Math.max(-320, Math.min(960, alvo.a[0])); alvo.a[2] = Math.max(-460, Math.min(350, alvo.a[2])); alvo.a[1] = Math.max(-1, Math.min(160, alvo.a[1])); }
{
  const t = $("tela"), dedos = new Map(); let mexeu = 0, d0 = 0, m0 = null;
  const desl = (dx, dy) => { const k = alvo.d * cam.fov / t.clientHeight * 1.05, c = Math.cos(alvo.g), s = Math.sin(alvo.g), f = dy * k / Math.max(0.35, Math.sin(alvo.p)); alvo.a[0] += s * dx * k - c * f; alvo.a[2] += -c * dx * k - s * f; };
  t.addEventListener("contextmenu", (e) => e.preventDefault());
  t.addEventListener("pointerdown", (e) => { t.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) mexeu = 0; d0 = 0; t.focus({ preventScroll: true }); });
  t.addEventListener("pointermove", (e) => {
    const a = dedos.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]); mexeu += Math.abs(dx) + Math.abs(dy); if (mexeu < 5) return; manual();
    if (dedos.size === 2) { const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (d0) { alvo.d *= d0 / d; if (modo !== "um") desl(m[0] - m0[0], m[1] - m0[1]); } d0 = d; m0 = m; }
    else if (e.buttons & 2 || e.shiftKey) { if (modo !== "um") desl(dx, dy); } else { alvo.g += dx * 0.0052; alvo.p += dy * 0.0042; } limita();
  });
  const sobe = (e) => { if (!dedos.delete(e.pointerId)) return; d0 = 0; if (mexeu < 5 && e.type === "pointerup" && e.button === 0) clica(e.clientX, e.clientY); }; t.addEventListener("pointerup", sobe); t.addEventListener("pointercancel", sobe);
  t.addEventListener("wheel", (e) => { e.preventDefault(); manual(); const f = Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016); if (f < 1 && modo !== "um") { const r = raio3D(e.clientX, e.clientY), k = r.d[1] < -0.02 ? -r.o[1] / r.d[1] : 0; if (k > 0 && k < 3000) { const u = 1 - f; alvo.a[0] += (r.o[0] + r.d[0] * k - alvo.a[0]) * u; alvo.a[2] += (r.o[2] + r.d[2] * k - alvo.a[2]) * u; } } alvo.d *= f; limita(); }, { passive: false });
}
const teclas = new Set(); addEventListener("keydown", (e) => { if (e.target.tagName === "INPUT") return; const k = e.key.toLowerCase(); if (k === " ") { if (e.target.tagName === "BUTTON") return; e.preventDefault(); pausa(!parado); } else if (k === "escape") { painel(null); } else if ("wasdqe".includes(k) && !e.ctrlKey && !e.metaKey) teclas.add(k); }); addEventListener("keyup", (e) => teclas.delete(e.key.toLowerCase())); addEventListener("blur", () => teclas.clear());
function raio3D(x, y) { const t = $("tela"), n = [x / t.clientWidth * 2 - 1, 1 - y / t.clientHeight * 2], a = M4.ap(M.VPi, [...n, -1]), b = M4.ap(M.VPi, [...n, 1]); return { o: a.slice(0, 3), d: V3.un(V3.sub(b, a).slice(0, 3)) }; }
function acerta(r, x, y, z, h) { const c = Math.cos(h), s = Math.sin(h), o = [r.o[0] - x, r.o[1] - y - 1.3, r.o[2] - z], a = [c * o[0] + s * o[2], o[1], -s * o[0] + c * o[2]], d = [c * r.d[0] + s * r.d[2], r.d[1], -s * r.d[0] + c * r.d[2]], e = [6.1, 1.3, 1.22]; let t0 = 0, t1 = 1e9; for (let i = 0; i < 3; i++) { const k = 1 / d[i], p = (-e[i] - a[i]) * k, q = (e[i] - a[i]) * k; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } return t0 < t1 ? t0 : null; }
function clica(x, y) {
  const r = raio3D(x, y); let m = null, d = 1e9; for (const c of T.cont) { if (c.loc.t === "navio" && c.loc.n.est === "previsto") continue; const p = T.pos(c), k = acerta(r, p.x, p.y, p.z, p.h); if (k != null && k < d) { d = k; m = c; } }
  if (!m) return; if (m.tipo === "tra") { if (modo === "navio") { focoNavio = m.navio; } else { focoNavio = m.navio; muda("navio"); } suja(); return; } segue(m);
}

// ---------- modos ----------
function suja() { patioSujo = true; for (const n of NV.keys()) naviosSujos.add(n); }
function candidato() { // alguém prestes a ser movido, de preferência com outro em cima
  const op = T.port.filter((p) => p.tarefas.length > 4), fila = op.flatMap((p) => p.tarefas.slice(1, 7).filter((t) => t.op === "U" && t.c && t.c.loc.t === "navio").map((t) => t.c)); const o = fila.filter((c) => c !== foco), com = o.filter((c) => T.sobre(c).length); const l = com.length ? com : o; if (l.length) return l[(Math.random() * Math.min(l.length, 6)) | 0];
  const e = [...T.cont].filter((c) => c !== foco && (c.loc.t === "veic" || c.loc.t === "maq")); return e[(Math.random() * e.length) | 0] || [...T.cont].find((c) => c.tipo === "imp" && c.loc.t === "patio");
}
function segue(c) { foco = c; if (modo !== "um") muda("um"); else suja(); }
function navioAtivo() { return T.navios.find((n) => n.est === "atracado" && n.port?.some((p) => p.tarefas.length)) || T.navios.find((n) => n.est === "atracado") || T.navios.find((n) => ["chegando", "saindo", "fundeio", "vindo"].includes(n.est)); }
function muda(m) {
  const antes = modo; modo = m; document.body.dataset.modo = m; document.querySelectorAll("[data-m]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m)); auto = false; document.body.classList.remove("auto");
  if (m === "um") { if (!foco || foco.foi) foco = candidato(); alvo.d = 95; alvo.p = 0.5; if (antes === "porto") alvo.g = -2.2; } else foco = null;
  if (m === "navio") { if (!focoNavio || focoNavio.est === "foi" || antes === "porto") focoNavio = focoNavio && antes === "porto" && focoNavio.est !== "foi" && focoNavio.baias.length ? focoNavio : navioAtivo(); const n = focoNavio; if (n) Object.assign(alvo, { a: [mix(n.x, 250, 0.35), 8, 70], d: 470, g: -1.95, p: 0.72 }); }
  if (m === "porto" && antes !== "porto") { focoNavio = null; Object.assign(alvo, { a: [470, 12, -4], d: 200, g: -1.25, p: 0.52 }); } $("auto").hidden = m === "um"; suja(); textos(true);
}
$("auto").onclick = () => { if (modo !== "porto") muda("porto"); auto = true; tPlano = 0; plano = (plano + 1) % PLANOS.length; $("auto").hidden = true; document.body.classList.add("auto"); };
document.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { focoNavio = null; muda(b.dataset.m); })); $("prox").onclick = () => { segue(candidato()); };

// ---------- tempo ----------
let vel = "auto", ritmo = 60, parado = false; // "auto": de longe o tempo corre a 150×, de perto freia até 6×, para dar para acompanhar
const ritmoAlvo = () => (vel !== "auto" ? vel : modo === "um" ? 20 : Math.max(6, Math.min(150, 150 * Math.pow(cam.d / 175, 1.35))));
function pausa(v) { parado = v; $("pausa").setAttribute("aria-label", v ? "Continuar" : "Pausar"); $("pausa").classList.toggle("parado", v); }
$("pausa").onclick = () => pausa(!parado); document.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { vel = b.dataset.v === "auto" ? "auto" : +b.dataset.v; if (vel !== "auto") ritmo = vel; pausa(false); document.querySelectorAll("[data-v]").forEach((o) => o.setAttribute("aria-pressed", o === b)); }));
document.querySelectorAll("[data-luz]").forEach((b) => (b.onclick = () => { LZ.modo = b.dataset.luz; document.querySelectorAll("[data-luz]").forEach((o) => o.setAttribute("aria-pressed", o === b)); }));
const horaSim = () => (((T.t / 3600 + HORA0) % 24) + 24) % 24;

// ---------- painéis ----------
function painel(q) { const l = $("lado"), igual = !l.hidden && l.dataset.q === q; l.hidden = !q || igual; l.dataset.q = q || ""; for (const k of ["cen", "sob"]) { $(k).hidden = k !== q; $("b" + k).setAttribute("aria-expanded", !l.hidden && k === q); } if (!l.hidden) l.scrollTop = 0; }
$("bcen").onclick = () => painel("cen"); $("bsob").onclick = () => painel("sob"); $("fecha").onclick = () => painel(null);
const UN = { intervalo: (v) => `${String(v).replace(".", ",")} h`, portPorNavio: (v) => v, tratores: (v) => v, rtgs: (v) => v, caminhoes: (v) => v, gates: (v) => v }, PRE = { hoje: [{ ...PADRAO }, "Operação perto dos números públicos do terminal."], cheio: [{ ...PADRAO, intervalo: 10, caminhoes: 58, tratores: 60, rtgs: 23, gates: 5 }, "Quase o dobro de navios e caminhões, com mais tratores, RTGs e faixas."], mistura: [{ ...PADRAO, estrategia: "misturar" }, "Cada caixa vai para qualquer vaga livre. Repare nas remoções."], queda: [null, "O gate parou por 2 horas. Avance o tempo e veja a fila crescer na Via Expressa."] };
function recomeca(p) { for (const [n, v] of NV) { solta(v.casco); solta(v.cx); solta(v.nome); } NV.clear(); foco = focoNavio = null; T = new Terminal(p); REB.zera(); if (modo !== "porto") muda("porto"); suja(); }
function mostra() { for (const k in UN) { $("r-" + k).value = T.P[k]; $("o-" + k).textContent = UN[k](T.P[k]); } $("agendado").checked = T.P.agendado; }
$("agendado").onchange = (e) => T.muda("agendado", e.target.checked);
for (const k in UN) { $("r-" + k).oninput = (e) => { $("o-" + k).textContent = UN[k](+e.target.value); if (k !== "rtgs") T.muda(k, +e.target.value); }; } $("r-rtgs").onchange = (e) => { recomeca({ ...T.P, rtgs: +e.target.value }); mostra(); };
document.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { const [p, t] = PRE[b.dataset.p]; $("pnota").textContent = t; if (p) recomeca(p); else T.gateParado = 7200; mostra(); })); mostra();
function grafico(cv, dados, cor, f, rot) { const w = cv.clientWidth, h = cv.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!w) return; if (cv.width !== w * k) { cv.width = w * k; cv.height = h * k; } const g = cv.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); if (dados.length < 2) { return; } const mx = Math.max(f, ...dados) * 1.12, X = (i) => i / (dados.length - 1) * (w - 34), Y = (v) => h - 3 - v / mx * (h - 8); g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - 2.5); g.lineTo(w, h - 2.5); g.stroke(); g.beginPath(); dados.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.strokeStyle = cor; g.lineWidth = 2; g.lineJoin = "round"; g.stroke(); const u = dados.at(-1); g.fillStyle = cor; g.beginPath(); g.arc(X(dados.length - 1), Y(u), 3, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "600 12px system-ui,sans-serif"; g.fillText(rot(u), w - 27, Math.max(11, Math.min(h - 6, Y(u) + 4))); }

// ---------- textos ----------
const PASSOS = { imp: ["No navio", "Portêiner", "Trator de pátio", "No pátio", "Caminhão", "Fora do porto"], exp: ["Chegou no caminhão", "Entrou no gate", "No pátio", "Trator de pátio", "Portêiner", "A bordo"], trb: ["No navio", "Portêiner", "Trator de pátio", "No pátio", "Trator de pátio", "Portêiner", "Outro navio"], vaz: ["Devolvido vazio", "Pátio de vazios", "Vai buscar carga"] }, num = (v) => Math.round(v).toLocaleString("pt-BR"), pl = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
function frase(c) {
  const l = c.loc, imp = c.tipo === "imp", n = bloqueiam.size;
  if (c.tipo === "vaz") return c.foi ? "Foi embora para ser carregado." : l.t === "vaz" ? `No pátio de vazios, à espera de uma carga.${n ? ` ${n} em cima.` : ""}` : l.t === "maq" ? "A reach stacker movimenta o vazio." : c.etapa === 2 ? "O caminhão leva o vazio para ser carregado." : l.v.est === "vazio" ? "Espera a reach stacker." : "Caminhão devolve o contêiner vazio.";
  if (c.dest && !c.foi) { const o = nomeNavio(c.dest); if (l.t === "navio") return `Desce aqui e segue no ${o}.`; if (l.t === "maq" && l.m.tipo === "port") return `Transbordo: segue depois no ${o}.`; } if (c.foi) return imp ? "Saiu do porto pela Avenida Engenheiro Oscar Pontes." : "Seguiu viagem com o navio.";
  if (l.t === "navio") return imp ? (n ? `${pl(n, "contêiner sai antes", "contêineres saem antes")} dele.` : "O portêiner vem buscar.") : `Embarcou no ${nomeNavio(l.n)}.`; if (l.t === "maq") return l.m.tipo === "port" ? (imp ? "O portêiner leva do navio para o trator." : "O portêiner põe a bordo.") : bloqueiam.size ? "Mudou de pilha para liberar outro." : c.destino ? `O RTG guarda na quadra ${l.m.q.nome}.` : "O RTG entrega ao veículo."; 
  if (l.t === "veic") { if (l.v.tipo === "tt") return imp ? `Trator a caminho da quadra ${c.destino?.q.nome ?? ""}.` : "Trator a caminho do cais."; return { fila: "Na fila da Via Expressa para o gate.", gate: "Leitura no gate de entrada.", confere: "Conferência, lacre e amarração.", scanner: "Passando pelo scanner.", saida: "No gate de saída." }[l.v.est] || (imp ? "O caminhão leva para fora do porto." : `Caminhão a caminho da quadra ${c.destino?.q.nome ?? ""}.`); }
  return imp ? `Na quadra ${l.b.q.nome}, à espera do caminhão.${n ? ` ${n} em cima.` : ""}` : `Na quadra ${l.b.q.nome}, à espera do ${c.navio ? nomeNavio(c.navio) : "navio"}.${n ? ` ${n} em cima.` : ""}`;
}
let tTexto = 0;
function textos(ja) {
  const h = horaSim(), dia = Math.floor((T.t / 3600 + HORA0) / 24) + 1; $("hora").textContent = `Dia ${dia}, ${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor(h * 60 % 60)).padStart(2, "0")}`; const k = T.numeros(), ti = $("tit"), su = $("sub"), pa = $("passos"), le = $("legenda");
  $("prox").hidden = pa.hidden = modo !== "um"; le.hidden = modo !== "navio"; $("kpis").hidden = modo !== "porto";
  if (modo === "porto") {
    const n = navioAtivo(); if (n && n.est === "atracado" && n.port) { const f = Math.max(0, n.U - n.desc), e = Math.max(0, n.E - n.emb); ti.textContent = f ? `${pl(f, "contêiner", "contêineres")} para descer do ${nomeNavio(n)}` : e ? `${pl(e, "contêiner", "contêineres")} para embarcar no ${nomeNavio(n)}` : `${nomeNavio(n)} pronto para zarpar`; su.textContent = `Cais ${G.BERCOS[n.berco].nome}`; }
    else if (n) { ti.textContent = { chegando: `${nomeNavio(n)} em manobra de atracação`, saindo: `${nomeNavio(n)} deixa o porto`, fundeio: `${nomeNavio(n)} espera berço`, vindo: `${nomeNavio(n)} entra na baía` }[n.est]; su.textContent = "Baía de Todos os Santos"; } else { const p = T.navios.find((o) => o.est === "previsto"); ti.textContent = "Cais livre"; su.textContent = p ? `Próximo navio em ${num((p.eta - T.t) / 60)} min` : ""; }
    $("k1").textContent = num(k.mph); $("k2").textContent = num(k.patio * 100) + "%"; $("k3").textContent = num(k.ciclo) + " min"; $("k4").textContent = num(k.fila);
  } else if (modo === "um" && foco) { ti.textContent = frase(foco); su.textContent = `${foco.cod}, ${foco.trb ? "transbordo" : foco.tipo === "imp" ? "importação" : foco.tipo === "exp" ? "exportação" : foco.tipo === "vaz" ? "vazio" : "em trânsito"}${foco.reefer ? ", refrigerado" : foco.vazio && foco.tipo !== "vaz" ? ", vazio" : ""}${foco.loc.t === "veic" && foco.loc.v.hora != null ? `, hora marcada: ${foco.loc.v.hora}h` : ""}`; const tp = foco.trb ? "trb" : foco.tipo, aqui = foco.etapa + (foco.trb && foco.tipo === "exp" ? 1 : 0), l = PASSOS[tp] || []; if (pa.childElementCount !== l.length || pa.dataset.t !== tp) { pa.dataset.t = tp; pa.replaceChildren(...l.map((t) => Object.assign(document.createElement("li"), { textContent: t }))); } [...pa.children].forEach((e, i) => { e.className = i < aqui ? "foi" : i === aqui ? "aqui" : ""; }); }
  else if (modo === "navio" && focoNavio) { const n = focoNavio; ti.textContent = nomeNavio(n); su.textContent = `${n.longo ? "Longo curso" : "Cabotagem"}, ${n.tam} m${n.berco != null ? `, cais ${G.BERCOS[n.berco].nome}` : ""}`; $("l1").textContent = num(Math.max(0, n.U - n.desc)); $("l2").textContent = num(n.desc); $("l3").textContent = num(Math.max(0, n.E - n.emb)); $("l4").textContent = num(n.emb); }
  if (!$("lado").hidden && !$("cen").hidden) { const s = T.serie; grafico($("g1"), s.map((v) => v.mph), "#ff8a3d", 60, num); grafico($("g2"), s.map((v) => v.fila), "#5cc3f5", 6, num); grafico($("g3"), s.map((v) => v.patio * 100), "#5fd6a0", 100, (v) => num(v) + "%"); $("leitura").textContent = T.gateParado > 0 ? `Gate parado por mais ${num(T.gateParado / 60)} min, com ${pl(k.fila, "caminhão", "caminhões")} na fila.` : k.patio > 0.8 ? "Pátio quase cheio: sobra pouco espaço para remoções e a descarga pode esperar." : k.fundeio ? `${pl(k.fundeio, "navio espera", "navios esperam")} berço na baía.` : k.ttLivre === 0 ? "Todos os tratores estão ocupados: o portêiner pode ficar esperando." : k.fila > 5 ? "O gate não acompanha a chegada de caminhões." : `Operação folgada: ${k.ttLivre} de ${T.tt.length} tratores livres e ${k.remocao.toFixed(1).replace(".", ",")} remoção por saída do pátio.`; }
}
// etiquetas presas a pontos do mundo
const etq = (id, p, borda) => { const e = $(id); if (!p) { e.classList.remove("on"); return; } const q = M4.ap(M.VP, p), W = innerWidth, Hh = innerHeight, atras = q[3] < 0; let x = (q[0] * 0.5 + 0.5) * W, y = (0.5 - q[1] * 0.5) * Hh, f = atras || x < 60 || x > W - 60 || y < 90 || y > Hh - 200; if (f) { if (!borda) { e.classList.remove("on"); return; } if (atras) { x = W - x; y = Hh; } x = Math.max(90, Math.min(W - 90, x)); y = Math.max(100, Math.min(Hh - 230, y)); } e.classList.add("on"); e.classList.toggle("fora", f); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
const LUGARES = [["Cais Água de Meninos", 190, 2, 0], ["Cais Santa Dulce dos Pobres", 580, 2, 0], ["Cais de Ligação", -80, 2, 104], ["Gate de entrada", 432, 9, 207], ["Gate de saída", 194, 8, 240], ["Pátio de vazios", 580, 15, 290], ["Quebra-mar", -100, 4, -505], ["Forte São Marcelo", -1455, 22, -565], ["Elevador Lacerda", -1727, 82, 44], ["Mercado Modelo", -1610, 16, -60], ["Igreja do Bonfim", 3715, 62, -1262], ["Terminal do ferryboat", 850, 14, 260], ["Feira de São Joaquim", 1150, 14, 260], ["Ilha de Itaparica", 0, 70, -13200], ["Água de Meninos", 560, 30, 690], ["Cidade Alta", -900, 95, 700]];
let nomes = false; $("bnom").onclick = () => { nomes = !nomes; $("bnom").setAttribute("aria-pressed", nomes); $("nomes").hidden = !nomes; }; const elN = LUGARES.map(([t]) => { const e = document.createElement("span"); e.textContent = t; $("nomes").append(e); return e; });
function lugares() { if (!nomes) return; const oc = []; LUGARES.forEach(([, x, y, z], i) => { const q = M4.ap(M.VP, [x, y, z]), e = elN[i], X = (q[0] * 0.5 + 0.5) * innerWidth, Y = (0.5 - q[1] * 0.5) * innerHeight, ok = q[3] > 0 && X > 40 && X < innerWidth - 40 && Y > 70 && Y < innerHeight - 170 && !oc.some((o) => Math.abs(o[0] - X) < 150 && Math.abs(o[1] - Y) < 26); if (ok) oc.push([X, Y]); e.style.opacity = ok ? 1 : 0; if (ok) e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`; }); }

// ---------- quadro ----------
let raio = 0, tFig = 0, olhoAt = [0, 0, 0]; const barcos = { a: new Float32Array(32), b: new Float32Array(32) };
function caixaLinha(x, y, z, h, px, cor, alfa, folga = 0.12) { const X = 6.1 + folga, Z = 1.22 + folga, q = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([a, b]) => { const g = gira(h, a, b); return [x + g[0], z + g[1]]; }), y0 = y - folga * 0.5, y1 = y + 2.59 + folga; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; risco([a[0], y0, a[1]], [b[0], y0, b[1]], px, cor, alfa); risco([a[0], y1, a[1]], [b[0], y1, b[1]], px, cor, alfa); risco([a[0], y0, a[1]], [a[0], y1, a[1]], px, cor, alfa); } }
// fora da vista, com folga para a sombra ainda aparecer
function fora(x, y, z, r) { if (!M.VP) return false; for (const q of vista) if (q[0] * x + q[1] * y + q[2] * z + q[3] < -r) return true; return false; }
let vista = [];
function monta(dt, dtSim = 0) {
  if (M.VP) vista = M.planos(M.VP);
  REB.passo(T.navios, dtSim);
  // quem se mexeu desde o último quadro
  for (const c of T.sujos) { if (c.loc.t === "patio" || c.loc.t === "vaz") patioSujo = true; else if (c.loc.t === "navio") naviosSujos.add(c.loc.n); else { patioSujo = patioSujo || c.eraPatio; if (c.nav) naviosSujos.add(c.nav); } if (c.loc.t === "maq") { patioSujo = true; if (c.loc.m.navio) naviosSujos.add(c.loc.m.navio); } } T.sujos.clear(); T.sairam.length = 0;
  if (foco) { const b = new Set(foco.foi ? [] : T.sobre(foco)); if (b.size !== bloqueiam.size || [...b].some((c) => !bloqueiam.has(c))) { bloqueiam = b; suja(); } } else if (bloqueiam.size) bloqueiam = new Set();
  if (patioSujo) { atualizaPatio(); patioSujo = false; }
  let nb = 0; barcos.a.fill(0); const esteira = (x, z, L2, B, h, f, onda = 1) => { if (nb >= 8 || f < 0.03) return; barcos.a.set([x, z, L2, f], nb * 4); barcos.b.set([Math.cos(h), Math.sin(h), B, onda], nb * 4); nb++; };
  for (const [n, v] of NV) if (n.est === "foi" || !T.navios.includes(n)) { solta(v.casco); solta(v.cx); solta(v.nome); NV.delete(n); if (focoNavio === n) { focoNavio = null; if (modo === "navio") muda("porto"); } }
  for (const n of T.navios) { if (n.est === "previsto" || !n.baias.length) continue; const v = navio3D(n), t = LZ.tempo, par = n.est === "atracado" ? 0.35 : 1, m = matriz(n.x, -3 + Math.sin(t * 0.5 + n.id) * 0.09 * par, n.z, n.h, Math.sin(t * 0.37 + n.id * 2) * 0.0035 * par); for (const p of [v.casco, v.cx, v.nome]) p.m = m; const viv = modo === "navio" && n === focoNavio ? 1 : 0; if (v.casco.dados[11] !== viv) { v.casco.dados[11] = viv; M.poe(v.casco, v.casco.dados, 1); } if (naviosSujos.has(n)) atualizaNavio(n, v); if (n.est !== "atracado" && n.est !== "fundeio") esteira(n.x, n.z, n.tam, n.boca, n.h, n.est === "vindo" ? 0.9 : (n.vel ?? 0) * 0.8); } naviosSujos.clear();
  // contêineres em movimento
  const corre = dtSim > 0 && modo === "porto"; let nm = 0; const mv = (c) => { if (nm >= 420) return; const p = T.pos(c); escreve(moveis.dados, nm++, c, p.x, p.y + (c.loc.t === "veic" ? C.alt(p.x, p.z) : 0), p.z, p.h); };
  const crf = foco && foco.loc.t === "maq" ? foco.loc.m : null, gnav = modo === "navio" && focoNavio?.port;
  for (const p of T.port) { if (p.seg) mv(p.seg); const alvoG = crf === p || (foco && modo === "um" && foco.loc.t === "navio" && p.navio === foco.loc.n && p.tarefas.slice(0, 12).some((t) => t.c === foco)) || (gnav && gnav.includes(p)); desenhaPortico(p.x, 0, 0, 1, p.berco ? CORES.sd : CORES.md, p.lanca, p.z, p.y, p.seg, alvoG ? 1 : 0); if (corre) rastro(p, p.y, (r, q) => { r.L.trole.add(q[0], D.HL, q[2], 0, CORES.sd); r.L.spread.add(q[0], q[1] + 2.59, q[2], 0, CORES.sd); if (p.seg) { const c = T.pos(p.seg); rastroCx(r, p.seg, c.x + q[0] - p.x, c.y + q[1] - p.y, c.z + q[2] - p.z, c.h); } }); }
  for (const [x, z] of LIG) desenhaPortico(x, z, LADO, 0.8, CORES.lig, 1, 14, 26, null, 0);
  for (const g of T.rtg) { if (g.seg) mv(g.seg); const s = g.q.lado, h = s > 0 ? 0 : Math.PI, y = g.y + 2.59, vv = crf === g || (foco && modo === "um" && g.atual && (g.atual.c === foco || g.atual.v?.leva === foco)) ? 1 : 0; L.rtg.add(g.x, 0, g.q.zc, h, CORES.rtg, vv); L.trtg.add(g.x, 21.4 + 0.9, g.z, h, CORES.rtg, vv); L.spread.add(g.x, y, g.z, 0, CORES.rtg, vv); if (corre) rastro(g, g.y, (r, q) => { r.L.spread.add(q[0], q[1] + 2.59, q[2], 0, CORES.rtg); if (g.seg) { const c = T.pos(g.seg); rastroCx(r, g.seg, c.x + q[0] - g.x, c.y + q[1] - g.y, c.z + q[2] - g.z, c.h); } }); for (const a of [-1.8, 1.8]) for (const b of [-0.6, 0.6]) cabo([g.x + a, 22.4, g.z + b], [g.x + a * 0.55, y + 1.7, g.z + b], 0.045, PRETO, vv); }
  const carro = (v) => { const y = C.alt(v.x, v.z), hc = v.hc ?? v.h, kx = v.x + Math.cos(v.h) * 5.3, kz = v.z + Math.sin(v.h) * 5.3, vv = foco && v.leva === foco ? 1 : 0; if (v.leva) mv(v.leva); if (corre) rastro(v, y, (r, q) => { if (v.tipo === "tt") r.L.plataforma.add(q[0], q[1], q[2], q[3], v.eletrico ? CORES.ele : CORES.tt); else { r.L.carreta.add(q[0], q[1], q[2], q[3]); r.L.cavalo.add(q[0] + Math.cos(q[3]) * 5.3, q[1], q[2] + Math.sin(q[3]) * 5.3, q[4], CAB[(hasha(v.id) * CAB.length) | 0]); } if (v.leva) rastroCx(r, v.leva, q[0], q[1] + 1.5, q[2], q[3]); }); if (fora(v.x, 2, v.z, 34)) return; if (v.tipo === "tt") { L.plataforma.add(v.x, y, v.z, v.h, v.eletrico ? CORES.ele : CORES.tt, vv); return; } L.carreta.add(v.x, y, v.z, v.h, undefined, vv); L.cavalo.add(kx, y, kz, hc, CAB[(hasha(v.id) * CAB.length) | 0], vv); };
  for (const v of T.tt) { if (v.em?.t === "pat" && v.est === "livre" && v.hc == null) { v.h = v.hc = Math.PI / 2; } carro(v); } for (const v of T.cam) carro(v); M.poe(moveis, moveis.dados, nm);
  // figurantes
  tFig += dt; for (const c of FIG.carros) { c.s += (c.ida ? 1 : -1) * c.vel * dt; const Lc = c.v.t.L; if (c.s > Lc) c.s -= Lc; if (c.s < 0) c.s += Lc; const [x, z] = c.v.t.em(c.s), h = c.v.t.rumo(c.s, 3) + (c.ida ? 0 : Math.PI), o = c.v.uma ? (c.l < 0.5 ? -1 : 1) * c.v.w * 0.22 : c.v.w * 0.24, X = x - Math.sin(h) * o, Z = z + Math.cos(h) * o; if (fora(X, 2, Z, 20)) continue; (c.bus ? L.onibus : L.carro).add(X, C.alt(X, Z) + 0.03, Z, h, c.bus ? CARRO[c.l < 0.5 ? 5 : 0] : c.cor); }
  for (const b of FIG.barcos) { b.s += b.vel * dt; if (b.s > b.t.L) b.s = 0; const [x, z] = b.t.em(b.s), h = b.t.rumo(b.s, 12), y = -3 + Math.sin(LZ.tempo * 0.9 + x) * 0.12; L[b.tipo].add(x, y, z, h, CASCOS[b.L % 5]); if (b.vel > 4) esteira(x, z, b.L, b.B, h, 0.7); }
  for (const g of T.reach) { if (g.seg) mv(g.seg); }
  for (const g of [...T.reach, ...REACH]) {                    // máquina, lança que estica e garra
    const vv = foco && (g.seg === foco) ? 1 : 0, c = Math.cos(g.h), s = Math.sin(g.h), dx = 3 + G.VAZ.braco, dy = g.y + 3.2 - 3.2; L.reach.add(g.x, 0, g.z, g.h, undefined, vv);
    L.braco.add(g.x - c * 3, 3.2, g.z - s * 3, g.h + Math.PI / 2, undefined, vv, 1, 1, Math.hypot(dx, dy) / 10, Math.atan2(dy, dx)); L.garra.add(g.x + c * G.VAZ.braco, g.y + 2.6, g.z + s * G.VAZ.braco, g.h + Math.PI / 2, undefined, vv);
  }
  L.gran.add(-80 - 0.851 * 17.5, -3, 104 - 0.525 * 17.5, Math.atan2(0.851, -0.525), CASCOS[3]);
  for (const r of REB.l) {                                     // rebocadores: posição vem do piloto (rebocadores.js)
    const v = Math.hypot(r.vx, r.vz), b = Math.sin(LZ.tempo * 0.9 + r.i * 2) * 0.10, adern = Math.max(-0.09, Math.min(0.09, r.w * v * 0.22)) + Math.sin(LZ.tempo * 1.1 + r.i) * 0.012 + (r.firme && r.forca > 0.5 ? Math.sin(LZ.tempo * 2.3 + r.i) * 0.012 : 0), c = Math.cos(r.h), s = Math.sin(r.h);
    L.reboc.add(r.x, -3 + b, r.z, r.h, [CASCOS[0], CASCOS[3]][r.i], 0, 1, 1, 1, adern);
    if (r.firme && r.forca > 0.3) esteira(r.x + (r.re ? c * 6 : 0), r.z + (r.re ? s * 6 : 0), 26, 13, r.re ? r.h + Math.PI : r.h, r.forca, 0); else if (v > 1) esteira(r.x, r.z, 29, 11, r.h, Math.min(0.85, v / 6.5), Math.min(1, v / 6));
    if (r.cabo) { // cabo de reboque: esticado quando puxa, com barriga quando folgado
      const A = [r.x + c * 11, 1.1 + b, r.z + s * 11], n = REB.n, B = [r.cabo[0], 8.6, r.cabo[1]], folga = r.re ? 0.5 : 3.4; let p = A; for (let k = 1; k <= 8; k++) { const u = k / 8, q = [mix(A[0], B[0], u), mix(A[1], B[1], u) - folga * 4 * u * (1 - u), mix(A[2], B[2], u)]; cabo(p, q, 0.09, [0.62, 0.50, 0.22], 0); p = q; } }
  }
  for (const k in L) L[k].fim(); Lcab.fim(); for (const r of RASTROS) { for (const k in r.L) r.L[k].fim(); M.poe(r.cx, r.cx.dados, r.n); r.n = 0; }
  // linhas do raio-x
  if (modo === "um" && foco && !foco.foi) { const { P: pt, fim } = T.trajeto(foco), p = T.pos(foco); let s = 0; for (let i = 1; i < pt.length; i++) { const a = pt[i - 1], b = pt[i], l = Math.hypot(...V3.sub(b, a)); if (l < 0.05) continue; risco(a, b, 2.6, LAR, -0.95 * raio, s); s += l; } caixaLinha(p.x, p.y, p.z, p.h, 2, LAR, raio, 0.25); if (fim) caixaLinha(fim.x, fim.y, fim.z, fim.h, 1.8, LAR, -0.9 * raio, 0.15); for (const c of bloqueiam) { const q = T.pos(c); caixaLinha(q.x, q.y, q.z, q.h, 1.6, AZU, raio); } const bl = [...bloqueiam].at(-1), q = bl && T.pos(bl); etq("e-eu", [p.x, p.y + 3, p.z]); etq("e-des", fim && Math.hypot(fim.x - p.x, fim.z - p.z) > 14 ? [fim.x, fim.y + 3, fim.z] : null, true); etq("e-blo", q && [q.x, q.y + 3, q.z]); }
  else for (const i of ["e-eu", "e-des", "e-blo"]) etq(i, null); Llin.fim();
  // luzes que piscam ou andam
  for (const h of C.luzes) Lhal.add(h[0], h[1], h[2], h[3], [h[4], h[5], h[6]], h[7]); for (const p of T.port) for (const x of [-6, 6]) for (const z of [4, 31]) Lhal.add(p.x + x, 14, z, 3.4, [4, 3.7, 3]); for (const v of [...T.tt, ...T.cam]) if (v.est === "andando" || v.est === "fila") Lhal.add(v.x + Math.cos(v.hc ?? v.h) * 10.2, C.alt(v.x, v.z) + 1.2, v.z + Math.sin(v.hc ?? v.h) * 10.2, 1.3, [3, 2.7, 2.2]); for (const n of T.navios) if (NV.has(n)) Lhal.add(n.x, 44, n.z, 4, [3, 2.8, 2.2]); Lhal.fim();
}
const raf = { ult: 0, med: 16, n: 0, tot: 0, g: 1, quando: 0, espera: 8000, subiu: 0 }, DEGRAUS = M.N.taa ? [[1, 1, 1], [0.85, 1, 1], [0.76, 1, 1], [0.7, 1, 1]] : [[1, 4, 1], [0.9, 4, 1], [0.8, 4, 1], [0.8, 2, 1], [0.7, 2, 1], [0.62, 2, 1], [0.55, 2, 0]], base = { msaa: M.N.msaa, ao: M.N.ao }; // [nitidez, suavização de bordas, oclusão]
function degrau(k) { raf.g = Math.min(DEGRAUS.length - 1, k); raf.n = 0; const [e, s, a] = DEGRAUS[raf.g]; M.escala = e; M.N.msaa = Math.min(base.msaa, s); M.N.ao = base.ao && !!a; }
if (!URLP.has("nitidez")) degrau(1);
function quadro(ag) {
  requestAnimationFrame(quadro); if (document.hidden) { raf.ult = ag; return; } const ms = Math.min(100, ag - raf.ult || 16), dt = Math.min(0.05, ms / 1000); raf.ult = ag; if (!calmo || !parado) LZ.tempo += dt;
  ritmo += (ritmoAlvo() - ritmo) * (1 - Math.exp(-dt * 2.2)); const antesSim = T.t; if (!parado) { let r = dt * ritmo; const p = ritmo > 60 ? 1 : 0.25; while (r > 1e-6) { const k = Math.min(r, p); T.passo(k); r -= k; } }
  // hora da luz: persegue o relógio ou o horário escolhido
  const h = LZ.modo === "relogio" ? horaSim() : FIXAS[LZ.modo]; let dh = ((h - LZ.h + 36) % 24) - 12; LZ.h = (LZ.h + dh * Math.min(1, dt * (Math.abs(dh) < 0.2 ? 6 : 1.7)) + 24) % 24;
  raio += Math.sign((modo === "porto" ? 0 : 1) - raio) * Math.min(Math.abs((modo === "porto" ? 0 : 1) - raio), dt * 1.8);
  if (teclas.size) { manual(); const v = alvo.d * 0.75 * dt, c = Math.cos(alvo.g), s = Math.sin(alvo.g), a = alvo.a; if (modo !== "um") { if (teclas.has("w")) { a[0] -= c * v; a[2] -= s * v; } if (teclas.has("s")) { a[0] += c * v; a[2] += s * v; } if (teclas.has("a")) { a[0] -= s * v; a[2] += c * v; } if (teclas.has("d")) { a[0] += s * v; a[2] -= c * v; } } if (teclas.has("e")) a[1] += v * 0.6; if (teclas.has("q")) a[1] -= v * 0.6; limita(); }
  if (modo === "um" && foco) { if (!foco.foi) { const p = T.pos(foco); alvo.a = [p.x, p.y + 1.5 + C.alt(p.x, p.z), p.z]; if (foco.loc.t === "navio" || foco.loc.t === "maq") alvo.a[2] += 0; } }
  if (auto && modo === "porto") { const [a, b, dur] = PLANOS[plano]; tPlano += dt / dur; const k = S(tPlano * 0.86 + 0.07); alvo.a = V3.mix(a[0], b[0], k); alvo.d = mix(a[1], b[1], k); alvo.g = mix(a[2], b[2], k); alvo.p = mix(a[3], b[3], k); const f = Math.min(1, tPlano * dur / 0.7, (1 - tPlano) * dur / 0.7); $("veu").style.opacity = plano || tPlano > 0.5 || raf.tot > 900 ? 1 - S(f) : 0; if (tPlano >= 1) { tPlano = 0; plano = (plano + 1) % PLANOS.length; } Object.assign(cam, { d: alvo.d, g: alvo.g, p: alvo.p, a: [...alvo.a] }); }
  else { $("veu").style.opacity = 0; const k = 1 - Math.exp(-dt * (modo === "um" ? 4.5 : 9)); for (let i = 0; i < 3; i++) cam.a[i] += (alvo.a[i] - cam.a[i]) * k; const q = 1 - Math.exp(-dt * 7); cam.d += (alvo.d - cam.d) * q; cam.g += (alvo.g - cam.g) * q; cam.p += (alvo.p - cam.p) * q; }
  const pc = poseCam(cam), f = V3.sub(pc.alvo, pc.olho), fl = Math.hypot(f[0], f[2]) || 1; olhoAt = pc.olho; pc.foco = [cam.a[0] - f[0] / fl * cam.d * 0.12, 0, cam.a[2] - f[2] / fl * cam.d * 0.12];
  C.detalha(pc.olho);
  monta(dt, T.t - antesSim); M.quadro(pc, luz(LZ.h, S(raio)), { pecas, terra: C.malha, costa: C.rCosta, barcos, linhas, halos, rastros: RASTROS }); lugares();
  if (ag - tTexto > 180) { tTexto = ag; textos(); }
  // nitidez se adapta à placa
  raf.tot++; raf.med += (ms - raf.med) * 0.06; if (raf.n === 0) raf.lentos = raf.muito = 0; if (ms > 20) raf.lentos++; if (ms > 38) raf.muito++; // conta quadros atrasados: um engasgo só não derruba a nitidez
  if (++raf.n >= 60 && raf.tot > 120 && !URLP.has("nitidez")) { // desce um degrau se perde quadros; sobe com cautela e desiste por mais tempo a cada tentativa ruim
    const atraso = raf.lentos / raf.n, serio = raf.muito / raf.n; raf.n = 0;
    if (atraso > 0.14 && raf.g < DEGRAUS.length - 1) { if (raf.subiu && ag - raf.subiu < 9000) raf.espera = Math.min(120000, raf.espera * 2.5); raf.subiu = 0; degrau(raf.g + (serio > 0.4 ? 2 : 1)); raf.quando = ag; }
    else if (atraso < 0.04 && raf.g > 0 && ag - raf.quando > raf.espera) { degrau(raf.g - 1); raf.quando = raf.subiu = ag; } }
}
Object.assign(globalThis, { APP: { get T() { return T; }, M, C, REB, cam, alvo, LZ, muda, segue, candidato, raf, set auto(v) { auto = v; }, get vel() { return vel; }, set vel(v) { vel = v; }, set modoVel(v) { vel = v; } } });
$("auto").hidden = auto; if (auto) document.body.classList.add("auto"); monta(0.016); textos(true); for (const v of T.tt) v.hc ??= v.h; requestAnimationFrame((t) => { raf.ult = t; quadro(t); $("carga").classList.add("foi"); setTimeout(() => $("carga").remove(), 1200); });
})();
