// Piloto dos dois rebocadores. É só cenário: acompanha as manobras que sim.js já decidiu e não muda a operação.
// Roda no Node (testes/rebocadores.js). Tudo em metros e segundos da simulação.
// Fases: base > espera > escolta > empurra > solta > volta; na saída do navio: puxa > empurra (popa) > solta > volta.
class Rebocadores {
  static BASE = [[664, 66, 0], [704, 66, 0]];                    // bacia atrás do cais Santa Dulce; a saída é pela ponta norte
  static MEIO = 15;                                              // meio comprimento do rebocador
  constructor(mar) {
    this.mar = mar; this.P = 16; this.X0 = -500; this.Z0 = -1500; this.w = 130; this.h = 104; this.terra = new Uint8Array(this.w * this.h);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const x = this.X0 + i * this.P, z = this.Z0 + j * this.P; this.terra[j * this.w + i] = Math.max(mar(x, z), mar(x - 7, z - 7), mar(x + 7, z - 7), mar(x - 7, z + 7), mar(x + 7, z + 7)) > -17 ? 1 : 0; }
    this.zera();
  }
  zera() { this.l = Rebocadores.BASE.map(([x, z, h], i) => ({ i, x, z, h, vx: 0, vz: 0, w: 0, fase: "base", k: 0, rota: null, cabo: null, forca: 0, re: false, firme: false, ga: null, tr: 0 })); this.n = null; this.ant = null; this.navios = []; }
  // coordenadas do navio <-> mundo: a ao longo (proa +), b para o lado do mar quando atracado
  static mundo(n, a, b) { const c = Math.cos(n.h), s = Math.sin(n.h); return [n.x + c * a - s * b, n.z + s * a + c * b]; }
  static local(n, x, z) { const c = Math.cos(n.h), s = Math.sin(n.h), dx = x - n.x, dz = z - n.z; return [c * dx + s * dz, -s * dx + c * dz]; }
  livre(x, z, terra, outros, alvo) {
    if (this.mar(x, z) > -terra) return false;
    for (const n of this.navios) { const f = n === this.n ? alvo : outros, p = n === this.n ? this.pose : n, [a, b] = Rebocadores.local(p, x, z); if (Math.abs(a) < n.tam / 2 + f && Math.abs(b) < n.boca / 2 + f) return false; }
    return true;
  }
  reta(a, b, t, o, v) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(L / 8); for (let i = 1; i <= k; i++) if (!this.livre(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, t, o, v)) return false; return true; }
  // menor caminho pela água (A*), depois esticado
  acha(de, ate) {
    const { w, h, P, X0, Z0 } = this, id = (x, z) => Math.max(0, Math.min(h - 1, Math.round((z - Z0) / P))) * w + Math.max(0, Math.min(w - 1, Math.round((x - X0) / P))), oc = this.terra.slice(), px = (k) => X0 + (k % w) * P, pz = (k) => Z0 + ((k / w) | 0) * P;
    for (const n of this.navios) { const p = n === this.n ? this.pose : n, f = n === this.n ? 17 : 24, R = n.tam / 2 + 40; for (let j = Math.max(0, Math.floor((p.z - R - Z0) / P)); j < Math.min(h, (p.z + R - Z0) / P); j++) for (let i = Math.max(0, Math.floor((p.x - R - X0) / P)); i < Math.min(w, (p.x + R - X0) / P); i++) { const [a, b] = Rebocadores.local(p, X0 + i * P, Z0 + j * P); if (Math.abs(a) < n.tam / 2 + f && Math.abs(b) < n.boca / 2 + f) oc[j * w + i] = 1; } }
    const solto = (k) => { if (!oc[k]) return k; let m = k, d = 1e9; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i; if (oc[q]) continue; const e = (i - k % w) ** 2 + (j - ((k / w) | 0)) ** 2; if (e < d) { d = e; m = q; } } return m; };
    const A = solto(id(...de)), B = solto(id(...ate)), g = new Float32Array(w * h).fill(1e9), pai = new Int32Array(w * h).fill(-1), H = [], he = (k) => Math.hypot(k % w - B % w, ((k / w) | 0) - ((B / w) | 0));
    const poe = (f, k) => { let i = H.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, tira = () => { const t = H[0], u = H.pop(); if (H.length) { H[0] = u; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= H.length) break; if (a + 1 < H.length && H[a + 1][0] < H[a][0]) a++; if (H[a][0] >= H[i][0]) break; [H[a], H[i]] = [H[i], H[a]]; i = a; } } return t[1]; };
    g[A] = 0; poe(he(A), A); while (H.length) { const k = tira(); if (k === B) break; const x = k % w, y = (k / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (oc[q] || (dx && dy && (oc[y * w + X] || oc[Y * w + x]))) continue; const c = g[k] + (dx && dy ? 1.4142 : 1); if (c < g[q] - 1e-4) { g[q] = c; pai[q] = k; poe(c + he(q), q); } } }
    if (g[B] > 1e8) return null; const r = []; for (let k = B; k >= 0; k = pai[k]) r.push([px(k), pz(k)]); r.reverse(); r[0] = de.slice(); r[r.length - 1] = this.livre(ate[0], ate[1], 8, 8, 6) ? ate.slice() : r[r.length - 1];
    const o = [r[0]]; let i = 0; while (i < r.length - 1) { let j = Math.min(r.length - 1, i + 60); while (j > i + 1 && !this.reta(r[i], r[j], 13, 24, 15)) j--; o.push(r[j]); i = j; } return o;
  }
  // onde cada um deve estar, em coordenadas do navio: [a, b] em sequência, rumo relativo e se usa cabo
  posto(fase, i, n) {
    const L = n.tam, B = n.boca / 2, a = (i ? -1 : 1) * L * 0.30, m = Rebocadores.MEIO + 0.4;
    if (fase === "escolta") return i ? { p: [[-(L / 2 + 44), 0]], r: 0, cabo: [-L / 2 + 1, 0] } : { p: [[L * 0.27, B + 66], [L * 0.27, B + 24]], r: 0, cabo: null };
    if (fase === "empurra") return { p: [...(i ? [[-(L / 2 + 36), B + 34]] : []), [a, B + 44], [a, B + m]], r: -Math.PI / 2, cabo: null };
    if (fase === "puxa") return { p: [[a, B + 56], [a, B + 47]], r: -Math.PI / 2, cabo: [a, B] };
    return { p: [[a, B + 60]], r: -Math.PI / 2, cabo: null };    // solta
  }
  decide(b, n) {
    if (!n) return b.fase === "base" || b.fase === "volta" ? b.fase : b.fase === "solta" ? "solta" : b.fase === "espera" || b.fase === "escolta" ? "volta" : "solta";
    if (n.est === "chegando") return n.u < 0.70 ? (Math.hypot(n.x - 880, n.z + 480) < 760 ? "escolta" : "espera") : "empurra";
    if (n.est === "atracado") return n.tfim != null ? "puxa" : "empurra";
    return b.i && n.u > 0.17 ? "empurra" : "puxa";               // na saída a proa é puxada e a popa empurrada: o navio gira
  }
  passo(navios, dt) {
    if (!(dt > 0)) return; this.navios = navios.filter((n) => n.boca && !["previsto", "vindo", "foi"].includes(n.est));
    const serve = (n) => n.est === "chegando" || (n.est === "saindo" && n.u < 0.5) || (n.est === "atracado" && n.tfim != null) || (n === this.n && n.est === "atracado" && (this.folga += dt) < 90);
    const n = this.navios.find((o) => o === this.n && serve(o)) || this.navios.find((o) => o.est === "saindo" && serve(o)) || this.navios.find(serve) || null;
    if (n && n !== this.n) { this.n = n; this.ant = null; } if (n && n.est !== "atracado") this.folga = 0; const nv = this.n; // o último navio servido vale até soltar
    const fim = nv && { x: nv.x, z: nv.z, h: nv.h }; if (fim && !this.ant) this.ant = { ...fim }; const ini = this.ant, k = Math.max(1, Math.ceil(dt / 0.5)), e = dt / k; this.pose = ini; this.planos = 0;
    for (let q = 1; q <= k; q++) { if (fim) { const u = q / k; this.pose = { x: ini.x + (fim.x - ini.x) * u, z: ini.z + (fim.z - ini.z) * u, h: ini.h + (fim.h - ini.h) * u }; } for (const b of this.l) this.move(b, n, nv, e); }
    this.ant = fim;
  }
  move(b, n, nv, dt) {
    const R = Rebocadores, f = this.decide(b, n); if (f !== b.fase) { const de = b.fase; b.fase = f; b.k = 0; b.rota = null; b.ga = null; if (nv && f === "empurra") { const [a, c] = R.local(this.pose, b.x, b.z), p = this.posto(f, b.i, nv).p; if (de === "puxa" || (Math.abs(a - p.at(-1)[0]) < 25 && c > nv.boca / 2 + 8)) b.k = p.length - 1; } }
    let g, rumo, po = null; b.firme = false;
    if (b.fase === "base" || b.fase === "volta") { const o = R.BASE[b.i]; g = [o[0], o[1]]; rumo = o[2]; }
    else if (b.fase === "espera") { g = [1015 - b.i * 62, -395 + b.i * 34]; rumo = -2.2; }
    else { po = this.posto(b.fase, b.i, nv); g = R.mundo(this.pose, ...po.p[b.k]); rumo = this.pose.h + po.r; }
    // velocidade do próprio ponto de encontro, para acompanhar um navio andando
    const vg = b.ga && Math.hypot(g[0] - b.ga[0], g[1] - b.ga[1]) < 9 * dt ? [(g[0] - b.ga[0]) / dt, (g[1] - b.ga[1]) / dt] : [0, 0]; b.ga = g;
    const dx = g[0] - b.x, dz = g[1] - b.z, D = Math.hypot(dx, dz), dif = (a, c) => Math.atan2(Math.sin(c - a), Math.cos(c - a)), lim = (v, m) => Math.max(-m, Math.min(m, v)); let vx, vz, wd, ac = 0.35;
    const perto = D < (b.rota ? 60 : 78) && this.reta([b.x, b.z], g, 7, 8, 5);
    if (perto) {                                               // manobra fina: o casco azimutal anda para qualquer lado
      b.rota = null; const ult = po && b.k === po.p.length - 1, v = Math.min(D * 0.07, ult && b.fase !== "escolta" ? 1.1 : 2.6); vx = vg[0] + dx / (D || 1) * v; vz = vg[1] + dz / (D || 1) * v; wd = lim(dif(b.h, rumo) * 0.16, 0.055);
      if (D < 9 && po && b.k < po.p.length - 1 && (b.fase !== "escolta" || Math.abs(dif(b.h, rumo)) < 0.35)) { b.k++; b.ga = null; } b.firme = !!ult && D < 5 && Math.abs(dif(b.h, rumo)) < 0.25;
      if (b.fase === "solta" && D < 9) { b.fase = "volta"; b.ga = null; } if (b.fase === "volta" && D < 3 && Math.abs(dif(b.h, rumo)) < 0.05) b.fase = "base";
    } else {                                                   // viagem: segue a rota pela água, com raio de giro e freio
      b.tr += dt; if ((!b.rota && (b.tr > 4 || b.kr == null)) || (b.rota && (Math.hypot(g[0] - b.rg[0], g[1] - b.rg[1]) > 45 || b.tr > 45) && b.tr > 8 && this.planos < 2)) { this.planos++; const r = this.acha([b.x, b.z], g); b.tr = 0; b.rg = g; b.rota = r || b.rota || [[b.x, b.z]]; b.kr = Math.min(1, b.rota.length - 1); }
      let q = b.rota ? b.rota[b.kr] : [b.x, b.z]; while (b.rota && b.kr < b.rota.length - 1 && Math.hypot(q[0] - b.x, q[1] - b.z) < 26) q = b.rota[++b.kr];
      const er = dif(b.h, Math.atan2(q[1] - b.z, q[0] - b.x)), dq = Math.hypot(q[0] - b.x, q[1] - b.z), freio = !b.rota ? 0 : b.kr < b.rota.length - 1 ? 2.6 + dq * 0.055 : 1.2 + dq * 0.05 + Math.hypot(...vg), v = Math.min(6.4, freio) * Math.max(0.12, Math.cos(er)) ** 2; vx = Math.cos(b.h) * v; vz = Math.sin(b.h) * v; wd = lim(er * 0.35, 0.085); ac = 0.5;
      if (b.fase === "volta" && D < 60) wd = lim(er * 0.35, 0.06);
    }
    // desvio ativo: afasta do casco de qualquer navio e do outro rebocador
    if (!(po && b.k === po.p.length - 1 && perto)) for (const o of this.navios) { const p = o === this.n ? this.pose : o, [u, v] = R.local(p, b.x, b.z), f = o.boca / 2 + 19; if (Math.abs(u) < o.tam / 2 + 16 && Math.abs(v) < f) { const s = v < 0 ? -1 : 1, q = (f - Math.abs(v)) * 0.35; vx += -Math.sin(p.h) * s * q; vz += Math.cos(p.h) * s * q; ac = 1; } }
    const ou = this.l[1 - b.i], ex = b.x - ou.x, ez = b.z - ou.z, eD = Math.hypot(ex, ez); if (eD < 36 && eD > 0.1 && b.fase !== "base" && !b.firme) { vx += ex / eD * (36 - eD) * 0.2; vz += ez / eD * (36 - eD) * 0.2; }
    const ax = vx - b.vx, az = vz - b.vz, A = Math.hypot(ax, az), m = Math.min(1, ac * dt / (A || 1)); b.vx += ax * m; b.vz += az * m; b.w += lim(wd - b.w, 0.03 * dt); if (b.fase === "base") b.vx = b.vz = b.w = 0;
    let x = b.x + b.vx * dt, z = b.z + b.vz * dt; if (this.mar(x, z) > -8 && this.mar(x, z) >= this.mar(b.x, b.z)) { b.vx *= 0.3; b.vz *= 0.3; x = b.x; z = b.z; } b.x = x; b.z = z; b.h = Math.atan2(Math.sin(b.h + b.w * dt), Math.cos(b.h + b.w * dt));
    // força no hélice e cabo, só para a cena
    const vf = b.vx * Math.cos(b.h) + b.vz * Math.sin(b.h), alvoF = b.firme && nv ? (b.fase === "empurra" && nv.est !== "atracado" ? 0.85 : b.fase === "puxa" && nv.est === "saindo" ? 0.95 : 0.12) : Math.min(0.8, Math.abs(vf) / 7); b.forca += (alvoF - b.forca) * Math.min(1, dt / 6); b.re = b.fase === "puxa" && b.firme && nv.est === "saindo";
    b.cabo = po && po.cabo && D < 26 && b.k === po.p.length - 1 ? R.mundo(this.pose, ...po.cabo) : null;
  }
}
if (typeof module !== "undefined") module.exports = { Rebocadores };
