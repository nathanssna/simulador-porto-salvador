// Guindastes, caminhões e navios no estilo da referência do autor (referencia/porto-raio-x.html): poucas formas, grandes e limpas.
// Substituem as peças de mesmo nome de modelos.js. As contas ficam nos eixos da referência (x ao longo do cais, y para terra, z para cima)
// e Peca troca y com z ao gravar no molde.
(() => {
  const BR = "#ece8de", CL = "#e4e5e1", CZ = "#8b9296", ES = "#2a2e31", VD = "#10181d", AM = "#e6ad1c", GC = "#d4d6d2", TINTO = [200, 200, 200];
  const TIPO = [MAT.METAL, MAT.TINTA, MAT.VIDRO, MAT.LUZ, MAT.CASCO, MAT.FOSCO];   // 0 pintura, 1 cor da instância, 2 vidro, 3 luz, 4 casco, 5 fosco
  const prende = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, suave = (a, b, v) => { const k = prende((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  class Peca {
    constructor(troca) { this.m = new Molde(4096); this.troca = troca || ((p) => [p[0], p[2], p[1]]); }
    tri(a, b, c, t, cor, na, nb, nc) { if (!na) na = nb = nc = V3.un(V3.vet(V3.sub(b, a), V3.sub(c, a))); const m = this.m, k = t === 1 || t === 4 ? TINTO : typeof cor === "string" ? hex(cor) : cor, d = (n) => { const o = this.troca([0, 0, 0], 1), p = this.troca(n, 1); return V3.un(V3.sub(p, o)); }, i = m.v(this.troca(a), d(na), k, TIPO[t]); m.v(this.troca(b), d(nb), k, TIPO[t]); m.v(this.troca(c), d(nc), k, TIPO[t]); m.ix.push(i, i + 1, i + 2); return this; }
    quad(a, b, c, d, t, cor) { const n = V3.un(V3.vet(V3.sub(b, a), V3.sub(c, a))), o = this.troca([0, 0, 0]); this.m.quad(this.troca(a), this.troca(b), this.troca(c), this.troca(d), t === 1 || t === 4 ? TINTO : cor, TIPO[t], V3.un(V3.sub(this.troca(n), o))); return this; }
    hex(p, t, cor, sem = 0) { const f = (i, j, k, l) => this.quad(p[i], p[j], p[k], p[l], t, cor); if (!(sem & 1)) f(3, 2, 1, 0); if (!(sem & 2)) f(4, 5, 6, 7); f(0, 1, 5, 4); f(1, 2, 6, 5); f(2, 3, 7, 6); f(3, 0, 4, 7); return this; }
    caixa(x, y, z, w, d, h, t, cor, sem = 0) { const a = w / 2, b = d / 2, c = h / 2; return this.hex([[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y + b, z - c], [x - a, y + b, z - c], [x - a, y - b, z + c], [x + a, y - b, z + c], [x + a, y + b, z + c], [x - a, y + b, z + c]], t, cor, sem); }
    viga(a, b, w, h, t, cor) { const d = V3.un(V3.sub(b, a)), l = V3.un(V3.vet(d, Math.abs(d[2]) > 0.98 ? [1, 0, 0] : [0, 0, 1])), c = V3.vet(l, d), e = (p, i, j) => V3.som(p, V3.som(V3.vez(l, i * w / 2), V3.vez(c, j * h / 2))); return this.hex([e(a, -1, -1), e(a, 1, -1), e(b, 1, -1), e(b, -1, -1), e(a, -1, 1), e(a, 1, 1), e(b, 1, 1), e(b, -1, 1)], t, cor); }
    cil(a, b, r, r2, n, t, cor) { const o = this.troca, k = typeof cor === "string" ? cor : TINTO; this.m.cil(o(a), o(b), r, k, TIPO[t], n, r2); return this; }
    corrimao(p, h, cor, e = 0.08, passo = 4) { for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.round(Math.hypot(...V3.sub(b, a)) / passo)), s = [0, 0, h]; this.viga(V3.som(a, s), V3.som(b, s), e, e, 0, cor); for (let k = 0; k <= n; k++) { const q = V3.som(a, V3.vez(V3.sub(b, a), k / n)); this.viga(q, V3.som(q, s), e, e, 0, cor); } } return this; }
  }

  // ---------- portêiner: mar em y negativo, trilhos em 3 e 33. A lança é peça à parte, porque sobe ----------
  const HL = 42, ALCANCE = 62;
  function longarina(o, a, b, dz = 0) {
    for (const m of [-3.2, 3.2]) {
      const n = Math.round((b - a) / 3.8), p = (b - a) / n, u = Math.sign(m); o.caixa(m, (a + b) / 2, 44.6 - dz, 0.6, b - a, 0.5, 1); o.caixa(m, (a + b) / 2, 42.35 - dz, 0.65, b - a, 0.55, 1);
      for (let i = 0; i < n; i++) { const f = a + i * p; o.viga([m, f, 42.5 - dz], [m, f + p / 2, 44.5 - dz], 0.32, 0.32, 1); o.viga([m, f + p / 2, 44.5 - dz], [m, f + p, 42.5 - dz], 0.32, 0.32, 1); }
      o.caixa(m + u * 1.2, (a + b) / 2, 42.7 - dz, 0.95, b - a, 0.1, 0, CZ); o.corrimao([[m + u * 1.65, a + 0.3, 42.75 - dz], [m + u * 1.65, b - 0.3, 42.75 - dz]], 1.1, GC, 0.09, 5);
    }
    for (let m = a + 0.6; m <= b; m += 7) o.caixa(0, m, 44.5 - dz, 6.2, 0.5, 0.6, 1);
  }
  function portico() {
    const o = new Peca();
    for (const a of [3, 33]) {
      for (const b of [-8, 8]) { o.caixa(b, a, 21, 1.7, 1.5, 35, 1); o.caixa(b, a, 4.2, 2.1, 1.9, 1.6, 1); o.caixa(b, a, 2.2, 6.2, 0.8, 0.7, 1); for (const r of [-1.9, 1.9]) { o.caixa(b + r, a, 1.45, 3, 0.9, 0.7, 0, AM); o.caixa(b + r, a, 0.55, 2.4, 0.5, 1, 5, ES); } }
      o.caixa(0, a, 5.2, 14.6, 1.3, 1.8, 1); o.caixa(0, a, 38.4, 17.6, 1.4, 2.1, 1); o.viga([-7.4, a, 25], [-0.2, a, 37.4], 0.6, 0.6, 1); o.viga([7.4, a, 25], [0.2, a, 37.4], 0.6, 0.6, 1);
    }
    for (const a of [-8, 8]) { const s = Math.sign(a) * 0.7; o.caixa(a, 18, 17, 1.2, 28.6, 1.8, 1); o.caixa(a, 18, 38.4, 1.2, 30, 1.7, 1); o.viga([a, 4, 18], [a, 32, 37.4], 0.7, 0.7, 1); o.corrimao([[a + s, 4, 17.9], [a + s, 32, 17.9]], 1.1, GC, 0.08, 4); }
    longarina(o, -2.4, 52);
    for (const a of [-1, 1]) { o.viga([a * 5.2, 3, 39.4], [a * 2.3, 9, 65], 1.05, 1.05, 1); o.viga([a * 5.2, 32.5, 39.4], [a * 2.3, 10, 65], 0.8, 0.8, 1); o.viga([a * 2.3, 10, 64.8], [a * 3.2, 47, 44.9], 0.38, 0.38, 1); }
    for (const [z, w] of [[65, 5.8], [57, 7.2], [48.5, 9]]) o.caixa(0, mix(3, 9, (z - 39.4) / 25.6), z, w, 0.75, 0.85, 1);
    o.caixa(0, 9.5, 66, 5.4, 2.6, 0.4, 0, CZ); o.caixa(0, 41, 48.2, 8.4, 13, 4.8, 1); o.caixa(0, 41, 50.8, 8.9, 13.5, 0.3, 0, "#9a9d9c"); for (const a of [36.5, 39.5, 42.5, 45.5]) for (const b of [-1, 1]) o.caixa(b * 4.22, a, 48.4, 0.06, 1.5, 1, 2, VD); o.caixa(1.8, 41, 51.3, 2, 3, 1, 0, CZ);
    for (let i = 0, b = 3; b < 37; b += 3.4, i++) o.viga([-10, i % 2 ? 29 : 25, b], [-10, i % 2 ? 25 : 29, b + 3.4], 0.9, 0.14, 0, CZ); for (const a of [23.6, 30.4]) o.caixa(-10, a, 20, 0.2, 0.2, 36, 1); for (let a = 6; a < 38; a += 8) o.caixa(-9, 30.4, a, 1.6, 0.2, 0.2, 1);
    o.cil([9.2, 33, 8.5], [9.9, 33, 8.5], 1.9, 1.9, 14, 5, ES); for (const a of [8, 28]) for (const b of [-1, 1]) o.caixa(b * 4.6, a, 42.1, 0.7, 0.5, 0.35, 3, "#ffedcc"); o.caixa(0, 9.5, 66.6, 0.4, 0.4, 0.5, 3, "#ff2a1a"); return o.m;
  }
  function lanca(comp = ALCANCE) { const o = new Peca(); longarina(o, -comp, -3, HL); o.caixa(0, -comp - 0.2, 43.3 - HL, 8, 0.5, 1.2, 1); for (const a of [-0.85, -0.55, -0.25]) for (const b of [-1, 1]) o.caixa(b * 4.6, comp * a, 42.1 - HL, 0.7, 0.5, 0.35, 3, "#ffedcc"); return o.m; }
  function trole() { const o = new Peca(), h = HL; o.caixa(0, 0, 42.2 - h, 7.2, 5, 0.5, 0, AM); o.caixa(0, 0, 42.9 - h, 4.6, 3.4, 0.9, 5, ES); o.caixa(2.7, -3.8, 41 - h, 0.2, 0.2, 2, 0, CL); o.caixa(2.7, -3.6, 39.2 - h, 2.1, 2.5, 2.5, 0, CL); o.caixa(2.7, -4.87, 39.1 - h, 1.9, 0.08, 1.7, 2, VD); for (const x of [1.63, 3.77]) o.caixa(x, -3.8, 39.2 - h, 0.06, 1.7, 1.3, 2, VD); return o.m; }
  function spreader() { const o = new Peca(); for (const r of [-0.4, 0.4]) o.caixa(0, r, 0.32, 11.89, 0.18, 0.3, 0, AM); for (const r of [-1, 1]) o.caixa(r * 5.975, 0, 0.28, 0.26, 2.44, 0.36, 0, AM); o.caixa(0, 0, 0.65, 3.2, 1.7, 0.35, 5, ES); o.caixa(0, 0, 1.1, 3.4, 1.4, 0.55, 0, AM); return o.m; }

  // ---------- RTG: vão de -10,4 a 13,2 (z do simulador), pernas a 4,2 do centro da baia ----------
  const VAO = 23.6, MEIO = 1.4, deita = (p) => [p[1], p[2], MEIO + p[0]];
  function rtg() {
    const o = new Peca(deita), V = VAO / 2, r = "#d9d6ca", H = 21.3;
    for (const i of [-V, V]) {
      for (const x of [-4.2, 4.2]) { o.caixa(i, x, H / 2 + 0.6, 0.85, 0.95, H - 2.8, 1); o.caixa(i, x, 1.55, 0.9, 3.4, 0.7, 0, AM); for (const a of [-1, 1]) { const y = x + a; o.cil([i - 0.3, y, 0.72], [i + 0.3, y, 0.72], 0.72, 0.72, 14, 5, "#17191b"); o.cil([i - 0.33, y, 0.72], [i + 0.33, y, 0.72], 0.3, 0.3, 10, 0, "#7d8386"); } }
      o.caixa(i, 0, 2.5, 0.95, 11.4, 1.1, 0, "#3a4147"); o.caixa(i, 0, H - 1.1, 1, 9.6, 1.1, 1); o.viga([i, -3.9, 13], [i, 0, H - 1.5], 0.36, 0.36, 1); o.viga([i, 3.9, 13], [i, 0, H - 1.5], 0.36, 0.36, 1);
    }
    for (const i of [-3, 3]) { o.caixa(0, i, H, VAO + 0.8, 0.85, 1.7, 1); o.caixa(0, i * 1.42, H - 0.5, VAO + 0.6, 0.8, 0.1, 0, CZ); o.corrimao([[-V - 0.2, i * 1.55, H - 0.45], [V + 0.2, i * 1.55, H - 0.45]], 1.1, GC, 0.08, 5); } for (const i of [-V - 0.2, V + 0.2]) o.caixa(i, 0, H, 0.8, 6.8, 1.5, 1);
    o.caixa(-V - 1, 0, 4.6, 1.5, 4.2, 2.6, 0, CL); for (const i of [-V + 3, V - 3]) for (const x of [-4.8, 4.8]) o.caixa(i, x, H - 0.7, 0.5, 0.4, 0.3, 3, "#ffedcc"); return o.m;
  }
  function troleRTG() { const o = new Peca(); o.caixa(0, 0, 0.1, 6.8, 4, 0.45, 0, AM); o.caixa(0, 0, 0.9, 4.2, 3.2, 1.2, 0, CL); o.caixa(-2.6, 2.4, -1.5, 1.8, 1.8, 2.2, 0, CL); o.caixa(-2.6, 3.32, -1.4, 1.6, 0.06, 1.5, 2, VD); o.caixa(-3.52, 2.4, -1.3, 0.06, 1.4, 1.2, 2, VD); return o.m; }

  // ---------- veículos, iguais aos da referência. O caminhão dela é uma peça só; aqui o corte fica no pino-rei, para a carreta dobrar na curva ----------
  // carreta e plataforma: origem no centro do contêiner. cavalo: no pino-rei, 5,3 m à frente
  function carreta() { const o = new Peca(); o.caixa(0, 0, 1.25, 12.6, 1.2, 0.4, 5, ES); for (const x of [-3.4, -4.7]) for (const r of [-1, 1]) o.caixa(x, r, 0.5, 0.95, 0.42, 0.95, 5, "#17191b"); return o.m; }
  function cavalo() { const o = new Peca(), d = -4.3; o.caixa(6.35 + d, 0, 2.35, 2.1, 2.44, 2.5, 1); o.caixa(5.9 + d, 0, 3.8, 1.3, 2.3, 0.5, 1); o.caixa(7.42 + d, 0, 2.85, 0.05, 2.2, 0.95, 2, VD); for (const x of [6.4, 3.7, 2.5]) for (const r of [-1, 1]) o.caixa(x + d, r, 0.5, 0.95, 0.42, 0.95, 5, "#17191b"); return o.m; }
  function plataforma() {                                       // veículo do cais; altura ajustada para o contêiner assentar a 1,5 m
    const o = new Peca((p) => [p[0], p[2] * 0.85, p[1]]); o.caixa(0, 0, 1.05, 14, 2.2, 0.55, 5, ES); o.caixa(0, 0, 1.52, 13.4, 2.9, 0.42, 1);
    for (const e of [-1, 1]) { o.caixa(e * 6.75, 0, 1.12, 1.1, 2.9, 1.25, 0, "#dcddd8"); o.caixa(e * 7.32, 0, 1.05, 0.06, 2, 0.22, 3, "#fff2d9"); for (const i of [3.2, 5]) for (const x of [-1.15, 1.15]) o.caixa(e * i, x, 0.52, 1, 0.45, 1, 5, "#17191b"); o.caixa(e * 6.1, 0, 1.74, 0.18, 2.3, 0.06, 5, ES); for (const i of [-1.4, 1.4]) o.caixa(e * 5.6, i, 1.86, 0.5, 0.14, 0.34, 0, AM); o.caixa(e * 2, 0, 1.735, 3, 0.9, 0.03, 5, "#9fa3a2"); } return o.m;
  }

  // ---------- navio: casco da referência, com as baias e a casaria onde a simulação manda. l corre da proa (0) para a popa (L); z = 0 é o convés ----------
  const CONVES = 10.6, tosa = (l) => 5.6 * Math.pow(1 - prende(l / 24), 1.35);
  function meia(t, o, r, n) { const e = prende(-n / 17), i = suave(0, 0.55, e), x = mix(0, 7.5, Math.pow(prende(-n / 9), 0.85)) * (n < -10 ? mix(1, 0.75, suave(-10, -14, n)) : 1), a = mix(0.115, 0.27, i) * t, b = prende((r - x) / a), m = (t - r) / t, u = mix(0.02, 0.24, suave(0.25, 0.95, e)), E = mix(0.84, 0.12, suave(0.3, 0.9, e)); let R = Math.pow(Math.sin(b * Math.PI / 2), mix(0.62, 0.95, i)); if (m < u + 0.075) R *= mix(E, 1, Math.sqrt(suave(0, u + 0.075, m))); return R * o / 2 * (e > 0.8 ? mix(1, 0.55, suave(0.8, 1, e)) : 1); }
  function navio(t, o, posicoes) {
    const i = new Peca((p) => [t / 2 - p[0], CONVES + p[2], p[1]]), xs = [0, -1.6, -3.6, -6, -8.6, -11.5, -14], a = []; for (let l = 0; l <= 13; l++) a.push(Math.pow(l / 13, 1.6) * t * 0.3); for (let l = 1; l <= 5; l++) a.push(t * (0.3 + 0.46 * l / 5)); for (let l = 1; l <= 8; l++) a.push(t * (0.76 + 0.24 * l / 8));
    const pt = (l, M) => { const w = tosa(l), A = mix(0, 7.5, Math.pow(prende(-M / 9), 0.85)), S = Math.max(l, 0) + A * (1 - prende(l / 30)); return [S, meia(t, o, S, M), M === 0 ? w : M < -4 ? M : M + w * (1 + M / 4)]; }, m = a.map((l) => xs.map((M) => pt(l, M))), E = (l) => [l[0], -l[1], l[2]];
    const u = m.map((l, M) => l.map((w, A) => { const S = m[Math.min(M + 1, m.length - 1)][A], D = m[Math.max(M - 1, 0)][A], q = l[Math.min(A + 1, l.length - 1)], Z = l[Math.max(A - 1, 0)], H = V3.un(V3.vet(V3.sub(S, D), V3.sub(Z, q))); return H[1] < 0 ? V3.vez(H, -1) : H; }));
    for (let l = 0; l + 1 < a.length; l++) for (let M = 0; M + 1 < xs.length; M++) { const w = m[l][M], A = m[l + 1][M], S = m[l + 1][M + 1], D = m[l][M + 1], q = u[l][M], Z = u[l + 1][M], H = u[l + 1][M + 1], Q = u[l][M + 1]; i.tri(w, S, A, 4, CL, q, H, Z); i.tri(w, D, S, 4, CL, q, Q, H); i.tri(E(w), E(A), E(S), 4, CL, E(q), E(Z), E(H)); i.tri(E(w), E(S), E(D), 4, CL, E(q), E(H), E(Q)); }
    { const l = m.at(-1); for (let M = 0; M + 1 < xs.length; M++) i.quad(E(l[M]), E(l[M + 1]), l[M + 1], l[M], 4, CL); }
    const y = (l) => meia(t, o, l, 0), nC = Math.ceil(t / 6); for (let S = 0; S < nC; S++) { const D = mix(0.05, t, S / nC), q = mix(0.05, t, (S + 1) / nC), Z = tosa(D) * 0.9, H = tosa(q) * 0.9; i.quad([D, -y(D), Z], [q, -y(q), H], [q, y(q), H], [D, y(D), Z], 5, "#74483f"); }
    // tampas dos porões e andaimes de peação
    const P = posicoes.map((p) => ({ l: t / 2 - p.ox, n: p.larg })).sort((a, b) => a.l - b.l), T = (n) => Math.min(o / 2 - 0.9, n * 2.55 / 2 + 0.2); let vao = null; for (let k = 1; k < P.length; k++) if (P[k].l - P[k - 1].l > 20) vao = (P[k].l + P[k - 1].l) / 2;
    for (const p of P) { i.caixa(p.l, 0, 0.75, 12.3, 2 * T(p.n), 1.5, 0, "#5b4a42", 1); i.caixa(p.l, 0, 1.68, 12.35, 2 * T(p.n) - 0.3, 0.4, 0, "#66726c", 1); }
    const quadro = (M, n) => { const w = T(n); for (const A of [4.6, 7.4]) i.caixa(M, 0, A, 0.62, 2 * w + 1.2, 0.2, 0, "#858c90"); for (let A = 0; A <= n; A += 3) i.caixa(M, (Math.min(A, n) - n / 2) * 2.55, 3.7, 0.28, 0.2, 7.4, 0, "#858c90"); for (const A of [-1, 1]) i.caixa(M, A * (w + 0.45), 4.2, 0.62, 0.5, 8.4, 0, "#858c90"); };
    P.forEach((p, k) => { const an = P[k - 1]; if (!an || p.l - an.l > 20) quadro(p.l - 7.3, p.n); quadro(p.l + 7.3, Math.max(p.n, P[k + 1] && P[k + 1].l - p.l < 20 ? P[k + 1].n : 0)); });
    // borda falsa, espelho de popa, mastro de proa e guinchos
    for (const l of [-1, 1]) for (const [x0, n, p, h] of [[0.05, 7, 2.5, 1.2], [17, 26, (t - 17.2) / 26, 1.5]]) for (let M = 0; M < n; M++) { const w = x0 + M * p, A = w + p, k = x0 < 1 ? 0.9 : 1; i.quad([w, l * y(w), tosa(w) * k], [A, l * y(A), tosa(A) * k], [A, l * (y(A) + 0.03), tosa(A) + h], [w, l * (y(w) + 0.03), tosa(w) + h], 4, CL); }
    i.quad([t, -y(t), 0], [t, y(t), 0], [t, y(t), 1.5], [t, -y(t), 1.5], 4, CL); i.caixa(8, 0, 7.5, 0.5, 0.5, 11, 0, CL); i.caixa(8, 0, 10, 0.25, 3, 0.25, 0, CL); for (const l of [-2.6, 2.6]) { i.caixa(10, l, 2.6, 1.6, 2.6, 1.2, 0, "#3c6b52"); i.caixa(t - 5, l * 2.4, 0.7, 1.6, 2.6, 1.2, 0, "#3c6b52"); }
    // casaria, passadiço, chaminé e baleeiras
    const alto = o > 44 ? 38 : o > 34 ? 33 : 26, U = Math.round((alto - 4) / 2.75), v = vao != null ? vao - 3.2 : P.at(-1).l + 14.5, d = o * 0.8, g = 5.1, z = U * 2.75;
    for (let l = 0; l < U; l++) { const M = d * (l < 2 ? 1 : 0.93), w = l * 2.75; i.caixa(v, 0, w + 1.375, 2 * g, M, 2.75, 0, CL, 3); i.caixa(v, 0, w + 2.75, 2 * g + 0.5, M + 0.5, 0.16, 0, "#c9cbc8"); if (l) { for (let A = -M / 2 + 2; A < M / 2 - 1.4; A += 3.1) for (const S of [-1, 1]) i.caixa(v + S * (g + 0.01), A, w + 1.5, 0.06, 1.5, 0.8, 2, VD); for (let A = -g + 1.6; A < g - 1; A += 2.6) for (const S of [-1, 1]) i.caixa(v + A, S * (M / 2 + 0.01), w + 1.5, 1.3, 0.06, 0.8, 2, VD); } }
    i.caixa(v - 0.6, 0, z + 0.06, 9.5, o + 1.2, 0.16, 0, "#9a9d9c"); i.caixa(v - 0.6, 0, z + 1.7, 7.4, o * 0.62, 3.3, 0, CL); i.caixa(v - 0.6, 0, z + 1.95, 7.48, o * 0.6, 1.6, 2, VD, 3); i.caixa(v - 0.6, 0, z + 1.95, 6.6, o * 0.624, 1.6, 2, VD, 3); for (const l of [-1, 1]) i.caixa(v - 2, l * (o / 2 - 0.6), z + 0.75, 3.4, 1.9, 1.3, 0, CL);
    i.caixa(v - 0.6, 0, z + 3.42, 8.2, o * 0.66, 0.2, 0, CL); i.caixa(v, 0, z + 7, 0.6, 0.6, 8, 0, CL); for (const [l, M] of [[6, 5], [8.4, 3.4]]) i.caixa(v, 0, z + l, 0.3, M, 0.3, 0, CL);
    const c = v + g + 3.4; i.caixa(c, 0, (z - 7) / 2, 5, 9, z - 7, 0, CL); i.hex([[c - 2.6, -3.2, z - 7], [c + 2.6, -3.2, z - 7], [c + 2.6, 3.2, z - 7], [c - 2.6, 3.2, z - 7], [c - 1.9, -2.6, z + 3], [c + 2.3, -2.6, z + 3], [c + 2.3, 2.6, z + 3], [c - 1.9, 2.6, z + 3]], 1); i.caixa(c + 0.2, 0, z + 3.3, 4, 5.1, 0.9, 5, "#17191b");
    for (const l of [-1, 1]) { const q = l * (d / 2 + 1); i.hex([[v - 3.2, q - 1.1, 5.6], [v + 3.2, q - 1.1, 5.6], [v + 3.2, q + 1.1, 5.6], [v - 3.2, q + 1.1, 5.6], [v - 2.6, q - 0.8, 8], [v + 2.6, q - 0.8, 8], [v + 2.6, q + 0.8, 8], [v - 2.6, q + 0.8, 8]], 0, "#ee5f1c"); } return i.m;
  }
  // estais da lança: distância na lança, altura do topo
  Object.assign(MODELOS, { portico, lanca, trole, spreader, rtg, troleRTG, carreta, cavalo, plataforma, navio, HL, ESTAIS: [[27, 64.8], [56, 64.8]] });
})();
