// Moldes 3D: tudo é construído por código, em metros. Veículos e navios apontam para +x.
const MODELOS = (() => {
  const { FOSCO, METAL, VIDRO, LUZ, TINTA, FOLHA, TELHA, CASCO, LUZV, CONCRETO, FAROL } = MAT;
  const AMARELO = "#e8b21c", PRETO = "#16191c", CINZA = "#8b9297", BRANCO = "#eceeea", ACO = "#c3c8ca", BORRACHA = "#1b1c1d";

  // guarda-corpo ao longo de uma linha
  function guarda(m, a, b, cor = AMARELO, passo = 3) {
    const d = V3.sub(b, a), L = Math.hypot(...d), n = Math.max(1, Math.round(L / passo));
    for (const h of [0.55, 1.1]) m.viga(V3.som(a, [0, h, 0]), V3.som(b, [0, h, 0]), 0.05, 0.05, cor);
    for (let i = 0; i <= n; i++) { const p = V3.som(a, V3.vez(d, i / n)); m.viga(p, V3.som(p, [0, 1.1, 0]), 0.05, 0.05, cor); }
  }
  function escada(m, x, z, y0, y1, cor = ACO) {               // escada em zigue-zague com patamares
    let y = y0, l = 1; while (y < y1 - 0.5) { const h = Math.min(3.4, y1 - y); for (const o of [0, 0.8]) m.viga([x + o, y, z - l * 1.7], [x + o, y + h, z + l * 1.7], 0.07, 0.22, cor); for (let i = 1; i < 6; i++) m.viga([x, y + h * i / 6, z + l * 1.7 * (i / 3 - 1)], [x + 0.8, y + h * i / 6, z + l * 1.7 * (i / 3 - 1)], 0.22, 0.04, cor); m.caixa(x + 0.4, y + h - 0.05, z + l * 2.1, 1, 0.08, 1, cor, METAL); y += h; l = -l; }
  }

  // lança: origem na articulação, estende para -z

  // ---------- veículos ----------
  const roda = (m, x, z, r = 0.5, l = 0.3) => {                 // pneu com ombro, aro claro e cubo
    const s = z < 0 ? -1 : 1, e = l / 2, N = 12, an = (R, d, cor, mat, R2, d2) => { const c = hex(cor), i0 = m.n; for (let i = 0; i <= N; i++) { const t = i / N * 6.28318, C = Math.cos(t), S = Math.sin(t), n = V3.un([C * Math.abs(d2 - d) * 2, S * Math.abs(d2 - d) * 2, s * Math.max(0, R - R2) + 1e-3 * s]); m.v([x + C * R, r + S * R, z + s * d], n, c, mat); m.v([x + C * R2, r + S * R2, z + s * d2], n, c, mat); } for (let i = 0; i < N; i++) { const k = i0 + i * 2; m.ix.push(k, k + 2, k + 3, k, k + 3, k + 1); } };
    an(r, -e, BORRACHA, FOSCO, r, e); an(r, e, "#26282a", FOSCO, r * 0.62, e + 0.03); an(r * 0.62, e + 0.03, "#c4c8c9", METAL, r * 0.40, e - 0.05); an(r * 0.40, e - 0.05, "#8b9194", METAL, r * 0.2, e + 0.08); const c = m.v([x, r, z + s * (e + 0.08)], [0, 0, s], hex("#d5d8d8"), METAL), i0 = m.n; for (let i = 0; i < 6; i++) m.v([x + Math.cos(i / 6 * 6.283) * r * 0.2, r + Math.sin(i / 6 * 6.283) * r * 0.2, z + s * (e + 0.08)], [0, 0, s], hex("#d5d8d8"), METAL); for (let i = 0; i < 6; i++) m.ix.push(c, i0 + i, i0 + (i + 1) % 6);
  };
  function carro() { const m = new Molde(64); m.caixa(0, 0.35, 0, 4.2, 0.6, 1.75, [200, 200, 200], TINTA); m.hexa([[-1.7, 0.95, -0.8], [1.1, 0.95, -0.8], [1.1, 0.95, 0.8], [-1.7, 0.95, 0.8], [-1.3, 1.5, -0.68], [0.45, 1.5, -0.68], [0.45, 1.5, 0.68], [-1.3, 1.5, 0.68]], "#1a252c", VIDRO); m.caixa(0, 0.1, 0, 3.4, 0.3, 1.7, PRETO); for (const z of [-0.6, 0.6]) { m.caixa(2.12, 0.55, z, 0.04, 0.16, 0.3, "#fff6e0", FAROL); m.caixa(-2.12, 0.6, z, 0.04, 0.14, 0.3, "#ff2413", FAROL); } return m; }
  function onibus() { const m = new Molde(64); m.caixa(0, 0.4, 0, 12, 2.7, 2.5, [200, 200, 200], TINTA); for (const s of [-1, 1]) { m.caixa(0, 1.5, s * 1.26, 11.2, 1, 0.03, "#1a252c", VIDRO); m.caixa(6.02, 0.8, s * 0.9, 0.04, 0.25, 0.4, "#fff6e0", FAROL); for (const x of [-3.6, 3.8]) roda(m, x, s * 1.1, 0.5); } m.caixa(6.01, 1.3, 0, 0.04, 1.4, 2.2, "#1a252c", VIDRO); m.caixa(-1, 3.1, 0, 3, 0.3, 1.6, BRANCO); return m; }
  function empilhadeira() {                                    // reach stacker
    const m = new Molde(); m.caixa(-0.5, 1.1, 0, 7.4, 1.2, 3.2, "#c8402a", METAL); m.caixa(-3.6, 1.2, 0, 1.6, 1.6, 3.4, "#33393d", METAL); for (const s of [-1, 1]) { roda(m, 2.4, s * 1.7, 0.95, 0.9); roda(m, -2.8, s * 1.6, 0.9, 0.6); } m.caixa(-0.6, 2.3, 0, 1.8, 1.9, 1.5, "#23323b", VIDRO); m.caixa(-0.6, 4.2, 0, 2, 0.15, 1.7, "#c8402a"); return m;
  }
  function bracoReach() { const m = new Molde(); m.viga([0, 0, 0], [0, 0, -7], 1, 0.95, "#e0a21c"); m.viga([0, 0, -6], [0, 0, -10], 0.7, 0.65, "#c98f16"); return m; } // 10 m, estica pela escala; sobe girando na base
  function garraReach() { const m = new Molde(); m.caixa(0, 0, 0, 12, 0.42, 0.8, "#e0a21c", METAL); for (const x of [-5.9, 5.9]) m.caixa(x, -0.15, 0, 0.3, 0.45, 2.4, "#e0a21c", METAL); m.caixa(0, 0.4, 0, 1.6, 0.7, 1, PRETO); return m;
  }

  // ---------- barcos. Origem no centro, na linha d'água. O porta-contêineres está em modelos_porto.js ----------
  const CONVES = 10.6;
  function casco(L, B, { conves = CONVES, popa = 0.9, soPontos = false } = {}) {
    const m = new Molde(4096), N = 44, hb = (s, k) => {
      const bd = s < 0.07 ? popa + (1 - popa) * (s / 0.07) : s > 0.8 ? 1 - ((s - 0.8) / 0.2) ** 2.4 : 1, bw = s < 0.24 ? 0.3 + 0.7 * Math.sin(s / 0.24 * Math.PI / 2) : s > 0.64 ? Math.max(0, 1 - ((s - 0.64) / 0.34) ** 1.75) : 1;
      return Math.max(0.02, bw + (bd - bw) * Math.min(1, k) ** 1.6) * B / 2;
    };
    const S = []; for (let i = 0; i <= N; i++) { const u = i / N; S.push(u < 0.5 ? u ** 1.15 * 2 ** 0.15 : 1 - (1 - u) ** 1.35 * 2 ** 0.35); }
    const topo = (s) => conves + (s > 0.86 ? Math.min(3.4, (s - 0.86) * 60) : s < 0.03 ? 1 : 1), ys = [-2.5, 0, 1.4, 3.5, 6.5, 9];
    const pt = (s, y, l) => { const k = Math.max(0, y) / conves, x = (s - 0.5) * L + (s > 0.8 ? (k - 0.55) * 9 * ((s - 0.8) / 0.2) ** 2 : 0) - (s < 0.02 ? 0 : 0); return [x, y, l * hb(s, k)]; };
    if (soPontos) return pt; const cores = [200, 200, 200];
    for (let i = 0; i < N; i++) for (const l of [-1, 1]) { const a = S[i], b = S[i + 1], ya = [...ys, topo(a)], yb = [...ys, topo(b)]; for (let j = 0; j < ya.length - 1; j++) { const q = [pt(a, ya[j], l), pt(b, yb[j], l), pt(b, yb[j + 1], l), pt(a, ya[j + 1], l)]; const n = V3.un(V3.vet(V3.sub(q[2], q[0]), V3.sub(q[3], q[1]))); m.quad(...q, cores, CASCO, l > 0 ? n : V3.vez(n, 1)); } }
    for (let j = 0; j < ys.length; j++) { const y = [...ys, topo(0)]; m.quad(pt(0, y[j], -1), pt(0, y[j], 1), pt(0, y[j + 1], 1), pt(0, y[j + 1], -1), cores, CASCO, [-1, 0, 0]); }
    for (let i = 0; i < N; i++) { const a = pt(S[i], conves, 1), b = pt(S[i + 1], conves, 1); m.quad([a[0], conves, -a[2]], [a[0], conves, a[2]], [b[0], conves, b[2]], [b[0], conves, -b[2]], "#69382c", CONCRETO, [0, 1, 0]); }
    return m;
  }
  function superestrutura(m, x, B, alto = 31, comLancha = true) {
    const y = CONVES, w = B - 7, d = 9.5, and = Math.floor((alto - 4) / 2.9);
    m.caixa(x, y, 0, d, alto - 3, w, BRANCO, METAL);
    for (let k = 1; k < and; k++) { for (const s of [-1, 1]) for (let i = 0; i < Math.floor(w / 3.1); i++) { const z = -w / 2 + 1.9 + i * 3.1; m.quad([x + s * (d / 2 + 0.03), y + k * 2.9 + 0.2, z - 0.5 * s], [x + s * (d / 2 + 0.03), y + k * 2.9 + 0.2, z + 0.5 * s], [x + s * (d / 2 + 0.03), y + k * 2.9 + 1.2, z + 0.5 * s], [x + s * (d / 2 + 0.03), y + k * 2.9 + 1.2, z - 0.5 * s], "#263845", VIDRO); } for (const s of [-1, 1]) { m.caixa(x, y + k * 2.9 - 0.45, s * (w / 2 + 0.7), d, 0.12, 1.4, "#cfd4d3", METAL); guarda(m, [x - d / 2, y + k * 2.9 - 0.4, s * (w / 2 + 1.35)], [x + d / 2, y + k * 2.9 - 0.4, s * (w / 2 + 1.35)], BRANCO, 3); for (const o of [-2.8, 0, 2.8]) m.caixa(x + o, y + k * 2.9 + 0.2, s * (w / 2 + 0.02), 0.9, 1, 0.05, "#263845", VIDRO); } }
    const p = y + alto - 3; m.caixa(x, p, 0, d + 1, 0.4, B - 0.6, BRANCO, METAL); m.caixa(x - 0.4, p + 0.4, 0, d - 1.5, 2.7, w * 0.92, BRANCO, METAL); m.caixa(x + 0.1, p + 1.3, 0, d - 2.2, 1.2, w * 0.92 + 0.16, "#1a2b36", VIDRO); m.caixa(x + 3.42, p + 1.3, 0, 0.12, 1.2, w * 0.9, "#1a2b36", VIDRO); m.caixa(x - 0.4, p + 3.1, 0, d - 0.9, 0.3, w * 0.95, "#d8dcda", METAL);
    for (const s of [-1, 1]) { guarda(m, [x + d / 2 + 0.4, p + 0.4, s * w * 0.46], [x + d / 2 + 0.4, p + 0.4, s * (B / 2 - 0.4)], BRANCO, 2); guarda(m, [x - d / 2 + 0.3, p + 3.4, s * w * 0.45], [x + d / 2 - 1.2, p + 3.4, s * w * 0.45], BRANCO, 2.5); m.caixa(x, p + 0.5, s * (B / 2 - 0.5), 0.35, 0.4, 0.3, s > 0 ? "#22ff66" : "#ff2a1a", LUZV); }
    m.viga([x - 0.5, p + 3.4, 0], [x - 0.5, p + 11, 0], 0.6, 0.6, BRANCO); m.viga([x - 0.5, p + 8, -2.6], [x - 0.5, p + 8, 2.6], 0.25, 0.25, BRANCO); m.caixa(x - 0.1, p + 6.4, 0, 0.5, 0.35, 3.6, BRANCO, METAL); m.caixa(x - 0.5, p + 9.6, 0, 0.4, 0.3, 2.4, BRANCO, METAL); m.cil([x - 1.6, p + 3.4, w * 0.3], [x - 1.6, p + 4.4, w * 0.3], 0.5, BRANCO, METAL, 8, 0.8); m.caixa(x - 0.5, p + 11, 0, 0.35, 0.35, 0.35, "#fff3d6", FAROL);
    if (comLancha) for (const s of [-1, 1]) { m.hexa([[x - 3.4, y + 9, s * (w / 2 + 1.4) - 1.2], [x + 3.4, y + 9, s * (w / 2 + 1.4) - 1.2], [x + 3.4, y + 9, s * (w / 2 + 1.4) + 1.2], [x - 3.4, y + 9, s * (w / 2 + 1.4) + 1.2], [x - 4, y + 10.4, s * (w / 2 + 1.4) - 1.4], [x + 4, y + 10.4, s * (w / 2 + 1.4) - 1.4], [x + 4, y + 10.4, s * (w / 2 + 1.4) + 1.4], [x - 4, y + 10.4, s * (w / 2 + 1.4) + 1.4]], "#f0641c", FOSCO); m.caixa(x, y + 10.4, s * (w / 2 + 1.4), 6.4, 1.3, 2.3, "#f0641c", FOSCO); }
  }
  function chamine(m, x, y, w, alt = 9) { m.hexa([[x - 3.2, y, -w / 2], [x + 2.8, y, -w / 2], [x + 2.8, y, w / 2], [x - 3.2, y, w / 2], [x - 3.2, y + alt, -w / 2 + 0.6], [x + 1.8, y + alt, -w / 2 + 0.6], [x + 1.8, y + alt, w / 2 - 0.6], [x - 3.2, y + alt, w / 2 - 0.6]], [200, 200, 200], CASCO); m.caixa(x - 0.7, y + alt - 2.2, 0, 5.3, 2.4, w - 0.9, PRETO, METAL); for (const z of [-1.4, 0, 1.4]) m.cil([x - 1, y + alt, z], [x - 1.4, y + alt + 1.8, z], 0.4, PRETO, METAL, 8); }
  function graneleiro(L, B) {
    const m = casco(L, B); for (let i = 0; i < 5; i++) { const x = L * 0.33 - i * L * 0.135; m.caixa(x, CONVES, 0, L * 0.1, 1.9, B * 0.62, "#5d6d63", METAL); m.caixa(x, CONVES + 1.9, 0, L * 0.092, 0.35, B * 0.58, "#7e8f84", METAL); }
    for (let i = 0; i < 4; i++) { const x = L * 0.33 - L * 0.0675 - i * L * 0.135; m.cil([x, CONVES, 0], [x, CONVES + 13, 0], 1.2, "#d9b06a", METAL, 10); m.caixa(x, CONVES + 13, 0, 3, 2.6, 3, "#d9b06a", METAL); m.viga([x, CONVES + 14, 0], [x + 17, CONVES + 11, 0], 0.7, 0.9, "#d9b06a"); m.viga([x, CONVES + 18, 0], [x + 17, CONVES + 11.5, 0], 0.1, 0.1, PRETO); m.viga([x, CONVES + 15, 0], [x, CONVES + 18, 0], 0.4, 0.4, "#d9b06a"); }
    superestrutura(m, -L * 0.39, B, 21); chamine(m, -L * 0.39 - 9, CONVES, B * 0.3, 14); return m;
  }
  // perfil lateral (lista x,y) esticado em z, com quinas chanfradas: cabines e cascarias sem cara de caixote
  function perfil(m, P, hw, ch, cor, mat = TINTA, zc = 0) {
    const n = P.length, cx = P.reduce((s, p) => s + p[0], 0) / n, cy = P.reduce((s, p) => s + p[1], 0) / n, D = P.map(([x, y]) => { const l = Math.hypot(cx - x, cy - y) || 1; return [x + (cx - x) / l * ch, y + (cy - y) / l * ch]; });
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], c = D[i], d = D[(i + 1) % n]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; } nx /= l; ny /= l;
      m.quad([a[0], a[1], zc - hw + ch], [b[0], b[1], zc - hw + ch], [b[0], b[1], zc + hw - ch], [a[0], a[1], zc + hw - ch], cor, mat, [nx, ny, 0]);
      for (const s of [-1, 1]) m.quad([a[0], a[1], zc + s * (hw - ch)], [b[0], b[1], zc + s * (hw - ch)], [d[0], d[1], zc + s * hw], [c[0], c[1], zc + s * hw], cor, mat, V3.un([nx, ny, s]));
    }
    for (const s of [-1, 1]) for (let i = 1; i < n - 1; i++) { const q = [D[0], D[i], D[i + 1]].map(([x, y]) => m.v([x, y, zc + s * hw], [0, 0, s], typeof cor === "string" ? hex(cor) : cor, mat)); m.ix.push(...q); }
    return m;
  }
  function rebocador() {                                        // azimutal de 30 m: proa alta e redonda, borda baixa na popa, casaria recuada
    const m = new Molde(4096), L = 30, B = 11.4, N = 30, T = [200, 200, 200], conv = (s) => 2.1 + 2.3 * Math.max(0, (s - 0.42) / 0.58) ** 1.7, meia = (s) => B / 2 * (s < 0.12 ? 0.80 + 0.20 * Math.sin(s / 0.12 * 1.5708) : s > 0.62 ? Math.sqrt(Math.max(0, 1 - ((s - 0.62) / 0.385) ** 2.3)) : 1), X = (s) => (s - 0.5) * L;
    const an = [[-1.6, 0.80, "#5b1f1c"], [0.35, 0.93, "#5b1f1c"], [0.36, 0.935, T], [1, 1, T]], P = (s, k, l) => { const f = s > 0.75 ? 1 - (1 - an[k][1]) * (1 + (s - 0.75) * 5) : an[k][1], y = k < 3 ? an[k][0] : conv(s); return [X(s) - (s > 0.8 ? (1 - an[k][1]) * (s - 0.8) * 34 : 0), y, l * meia(s) * f]; };
    for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; for (const l of [-1, 1]) {
      for (let k = 0; k < 3; k++) m.quad(P(a, k, l), P(b, k, l), P(b, k + 1, l), P(a, k + 1, l), an[k + 1][2], k === 0 ? FOSCO : TINTA);
      const w = (s, dy, e = 1) => [X(s) * 1, conv(s) + dy, l * meia(s) * e]; m.quad(w(a, 0), w(b, 0), w(b, 0.95), w(a, 0.95), T, TINTA); m.quad(w(a, 0.95), w(b, 0.95), w(b, 0.95, 0.965), w(a, 0.95, 0.965), "#e9e6da", METAL, [0, 1, 0]); m.quad(w(a, 0.05, 0.965), w(b, 0.05, 0.965), w(b, 0.95, 0.965), w(a, 0.95, 0.965), "#d8d4c6", METAL);
      m.viga(w(a, -0.35, 1.03), w(b, -0.35, 1.03), 0.55, 0.62, BORRACHA, FOSCO); }                                   // verdugo de borracha em volta
      m.quad([X(a), conv(a) + 0.05, -meia(a)], [X(b), conv(b) + 0.05, -meia(b)], [X(b), conv(b) + 0.05, meia(b)], [X(a), conv(a) + 0.05, meia(a)], "#4e6a5c", CONCRETO, [0, 1, 0]); }
    for (const [k, c] of [[0, "#5b1f1c"], [2, T]]) m.quad(P(0, k, -1), P(0, k, 1), P(0, k + 1, 1), P(0, k + 1, -1), c, TINTA);
    for (let i = -6; i <= 6; i++) { const f = i / 6.6, s = 0.62 + 0.385 * Math.pow(Math.max(0, 1 - f * f), 1 / 2.3); for (const y of [0.3, 1.5]) m.cil([X(s) - 0.15 - (y < 1 ? 1 : 0.4), y, f * B / 2], [X(s) + 0.45 - (y < 1 ? 1 : 0.4), y, f * B / 2 * 1.04], 0.62, BORRACHA, FOSCO, 7); } // defensas da proa
    const pneu = (x, l) => m.cil([x, 1.35, l * (B / 2 + 0.1)], [x, 1.35, l * (B / 2 + 0.42)], 0.62, BORRACHA, FOSCO, 9); for (let i = 0; i < 6; i++) for (const l of [-1, 1]) pneu(-11 + i * 3, l);
    // casaria, passadiço envidraçado inclinado e chaminés
    perfil(m, [[-5.2, 2.1], [6.2, 2.1], [5.6, 5.2], [-5.0, 5.2]], 3.5, 0.35, "#ece8dc", METAL); m.caixa(0.4, 5.2, 0, 11.4, 0.16, 7.6, "#d2cfc4", METAL); for (const s of [-1, 1]) { for (const x of [-3.4, -1.2, 1, 3.2]) m.cil([x, 3.9, s * 3.49], [x, 3.9, s * 3.54], 0.27, "#16232b", VIDRO, 10); m.caixa(-4.2, 2.4, s * 3.5, 0.8, 1.9, 0.05, "#8a4a2a", METAL); guarda(m, [-4.9, 5.3, s * 3.6], [5.6, 5.3, s * 3.6], "#e9e6da", 1.8); }
    perfil(m, [[-0.6, 5.3], [4.2, 5.3], [4.2, 6.2], [-0.6, 6.2]], 2.5, 0.3, "#ece8dc", METAL); const v0 = [[-0.6, -2.5], [3.3, -2.5], [4.3, -1.3], [4.3, 1.3], [3.3, 2.5], [-0.6, 2.5]], v1 = v0.map(([x, z]) => [1.7 + (x - 1.7) * 1.10, z * 1.10]);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, a = v0[i], b = v0[j], c = v1[j], d = v1[i]; m.quad([a[0], 6.2, a[1]], [b[0], 6.2, b[1]], [c[0], 7.75, c[1]], [d[0], 7.75, d[1]], "#13222c", VIDRO); m.viga([a[0], 6.2, a[1]], [d[0], 7.75, d[1]], 0.14, 0.14, "#ece8dc"); const L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.round(L2 / 1.3); for (let k = 1; k < q; k++) { const u = k / q; m.viga([a[0] + (b[0] - a[0]) * u, 6.2, a[1] + (b[1] - a[1]) * u], [d[0] + (c[0] - d[0]) * u, 7.75, d[1] + (c[1] - d[1]) * u], 0.09, 0.09, "#ece8dc"); } }
    m.caixa(1.75, 7.75, 0, 6.2, 0.28, 6.2, "#ece8dc", METAL); m.viga([1, 8, 0], [0.6, 12.6, 0], 0.26, 0.26, "#d98a2b"); m.viga([0.8, 10.6, -1.3], [0.8, 10.6, 1.3], 0.12, 0.12, "#d98a2b"); m.caixa(1.1, 11.4, 0, 0.25, 0.22, 2, BRANCO); m.caixa(0.6, 12.6, 0, 0.3, 0.3, 0.3, "#fff3d6", FAROL); m.caixa(0.8, 10.7, 1.25, 0.2, 0.2, 0.2, "#fff3d6", FAROL); for (const s of [-1, 1]) { m.cil([2.6, 8, s * 2.3], [2.6, 8.7, s * 2.3], 0.14, "#b02c20"); m.viga([2.4, 8.8, s * 2.3], [3.7, 9.15, s * 2.3], 0.2, 0.2, "#b02c20"); }
    for (const s of [-1, 1]) { perfil(m, [[-4.7, 5.2], [-2.9, 5.2], [-3.2, 8.3], [-4.5, 8.5]], 0.62, 0.18, T, TINTA, s * 2.5); m.cil([-3.8, 8.2, s * 2.5], [-3.95, 9.1, s * 2.5], 0.2, "#17191b", FOSCO, 7); }
    // guincho da proa, da popa, cabeços e bote
    m.cil([9.2, 4.0, -1.1], [9.2, 4.0, 1.1], 0.75, "#c9b46a", FOSCO, 12); for (const z of [-1.3, 1.3]) m.caixa(9.2, 3.0, z, 1.9, 1.9, 0.22, "#d98a2b", METAL); m.viga([11.4, 3.4, -1], [11.4, 5, -1], 0.3, 0.3, "#d98a2b"); m.viga([11.4, 3.4, 1], [11.4, 5, 1], 0.3, 0.3, "#d98a2b"); m.viga([11.4, 5, -1.15], [11.4, 5, 1.15], 0.3, 0.3, "#d98a2b");
    m.cil([-8, 3, -0.9], [-8, 3, 0.9], 0.6, "#3a3f43", METAL, 10); for (const z of [-1.1, 1.1]) m.caixa(-8, 2.1, z, 1.5, 1.5, 0.2, "#d98a2b", METAL); for (const s of [-1, 1]) for (const x of [-11.5, -13]) m.cil([x, 2.1, s * 2.6], [x, 2.9, s * 2.6], 0.2, "#23282b"); perfil(m, [[-3.4, 5.6], [-0.9, 5.6], [-0.5, 6.1], [-3.4, 6.1]], 0.6, 0.15, "#d9541e", FOSCO, -2.6);
    return m;
  }
  function balsa() {                                           // ferry da travessia para Itaparica
    const m = casco(72, 16, { conves: 3.4, popa: 0.8 }); m.caixa(0, 3.4, 0, 56, 4.4, 15, BRANCO, METAL); m.caixa(0, 7.8, 0, 50, 2.8, 14, BRANCO, METAL); for (const s of [-1, 1]) { for (let i = 0; i < 15; i++) { m.caixa(-23 + i * 3.3, 8.6, s * 7.02, 2.2, 1.2, 0.05, "#1a2b36", VIDRO); if (i % 2) m.caixa(-23 + i * 3.3, 4.9, s * 7.52, 1.6, 1.4, 0.05, "#1a2b36", VIDRO); } m.caixa(0, 3.6, s * 7.53, 56, 0.8, 0.05, "#1560a8"); guarda(m, [-25, 10.6, s * 6.8], [25, 10.6, s * 6.8], BRANCO, 4); }
    for (const s of [-1, 1]) { m.caixa(s * 18, 10.6, 0, 5, 2.6, 9, BRANCO, METAL); m.caixa(s * 18, 11.3, 0, 5.1, 1.1, 9.1, "#1a2b36", VIDRO); } m.caixa(0, 10.6, 0, 7, 5.5, 4, "#1560a8", METAL); m.viga([0, 16, 0], [0, 21, 0], 0.25, 0.25, BRANCO); m.caixa(-6, 10.8, 0, 16, 0.15, 12, "#e8ecea"); return m;
  }
  function lancha() { const m = casco(11, 3.4, { conves: 1.3, popa: 0.9 }); m.caixa(-0.5, 1.3, 0, 4, 1.4, 2.2, BRANCO, METAL); m.caixa(-0.3, 1.8, 0, 3.8, 0.7, 2.25, "#1a2b36", VIDRO); return m; }
  function saveiro() { const m = casco(13, 4, { conves: 1.5, popa: 0.7 }); m.viga([1, 1.4, 0], [0.4, 15, 0], 0.22, 0.22, "#6b4a2e"); m.tri([1, 2.4, 0.05], [-6, 3, 0.5], [0.5, 14.5, 0.05], "#f1ead6"); m.tri([1.4, 2, 0], [6.4, 2.2, 0.3], [0.6, 12, 0.05], "#f1ead6"); return m; }

  // ---------- ambiente ----------
  function mastro(h = 30) { const m = new Molde(); m.cil([0, 0, 0], [0, h, 0], 0.34, ACO, METAL, 8, 0.16); m.caixa(0, 0, 0, 1.4, 0.8, 1.4, "#b8bab4", CONCRETO); m.cil([0, h - 0.5, 0], [0, h - 0.3, 0], 1.5, ACO, METAL, 10); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; m.caixa(Math.cos(a) * 1.55, h - 0.95, Math.sin(a) * 1.55, 0.6, 0.45, 0.6, "#fff6e0", FAROL, a); } return m; }
  function poste() { const m = new Molde(64); m.cil([0, 0, 0], [0, 9, 0], 0.12, "#a5a9a8", METAL, 6, 0.07); m.viga([0, 9, 0], [0, 9.4, 1.8], 0.08, 0.08, "#a5a9a8"); m.caixa(0, 9.3, 2, 0.3, 0.12, 0.8, "#ffd9a0", FAROL); return m; }
  // Árvores folha a folha. De perto a malha é desenhada; de longe vira impostor (Motor.assa). Cabem numa esfera de 5,2 m centrada a 4,9 m do chão.
  function arvore(tipo) {                                       // 0 copa larga (mangueira), 1 alta e irregular, 2 guarda-sol (amendoeira, flamboyant), 3 palmeira
    const m = new Molde(8192), r = sorteador(11 + tipo * 7), TR = "#5d4a39";
    const folha = (p, n, l, w, cor) => { const t = V3.un(V3.vet(n, [r() - 0.5, r() - 0.5, r() - 0.5])), b = V3.vet(n, t), i = m.v(V3.sub(p, V3.vez(t, l)), n, cor, FOLHA); m.v(V3.som(p, V3.vez(b, w)), n, cor, FOLHA); m.v(V3.som(p, V3.vez(t, l)), n, cor, FOLHA); m.v(V3.sub(p, V3.vez(b, w)), n, cor, FOLHA); m.ix.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    if (tipo === 3) {
      let a = [0, 0, 0]; for (let k = 1; k <= 5; k++) { const b = [0.02 * k * k, k * 1.62, 0]; m.cil(a, b, 0.30 - k * 0.022, k % 2 ? "#8a7a62" : "#7d6e58", FOSCO, 6, 0.28 - k * 0.022, false); a = b; }
      for (let i = 0; i < 17; i++) { const g = i * 2.4, c = Math.cos(g), s = Math.sin(g), sobe = 1.5 - (i / 17) * 2.1, L = 3.6 + r() * 0.5; let p = a; for (let k = 1; k <= 9; k++) { const u = k / 9, q = [a[0] + c * L * u, a[1] + sobe * u - 2.1 * u * u, a[2] + s * L * u], w = 0.85 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.14)), cor = [62 + r() * 26, 92 + r() * 26, 40].map((v) => v * (0.62 + 0.38 * u)); for (const l of [-1, 1]) { const e = [q[0] - s * w * l + c * 0.35, q[1] - 0.35 * w, q[2] + c * w * l + s * 0.35]; m.quad(p, q, e, V3.mix(p, e, 0.55), cor, FOLHA, V3.un([c * 0.3 - s * l * 0.35, 0.85, s * 0.3 + c * l * 0.35])); } p = q; } } return m;
    }
    const lobos = [[[0, 6.0, 0, 2.4], [2.2, 4.6, 0.9, 1.9], [-1.8, 4.7, 1.8, 2.0], [-0.6, 4.5, -2.2, 1.9], [1.5, 5.0, -1.6, 1.8], [0.6, 4.3, 2.4, 1.6], [-2.6, 4.3, -0.5, 1.7], [2.9, 4.0, -0.6, 1.3], [-0.9, 6.9, 0.8, 1.6]], [[0, 6.9, 0, 1.9], [1.3, 5.6, 0.6, 1.6], [-1.2, 5.4, -0.8, 1.7], [0.4, 4.3, -1.6, 1.4], [-1.1, 4.1, 1.4, 1.4], [1.8, 4.1, -0.5, 1.2], [-0.2, 8.1, 0.3, 1.3], [0.2, 5.4, 1.5, 1.2]], [[0, 6.5, 0, 2.1], [2.6, 6.1, 0, 1.6], [-2.5, 5.9, 0.6, 1.7], [0.8, 6.0, 2.6, 1.6], [-0.6, 6.1, -2.6, 1.7], [1.9, 5.7, -2.0, 1.4], [-2.2, 5.5, -1.8, 1.4], [2.3, 5.6, 1.8, 1.3], [-1.7, 5.6, 2.5, 1.3]]][tipo], ach = [0.84, 0.95, 0.52][tipo], tot = lobos.reduce((a, l) => a + l[3] ** 2, 0), meio = [0, lobos.reduce((a, l) => a + l[1], 0) / lobos.length - 0.6, 0], alto = [2.2, 2.6, 3.0][tipo];
    m.cil([0, 0, 0], [0, alto, 0], 0.34, TR, FOSCO, 7, 0.24, false); lobos.forEach(([x, y, z], i) => { if (i) m.cil([0, alto - 0.3, 0], [x * 0.8, y - 0.3, z * 0.8], 0.15, TR, FOSCO, 5, 0.06, false); else m.cil([0, alto, 0], [x, y, z], 0.24, TR, FOSCO, 6, 0.1, false); });
    for (const [x, y, z, R] of lobos) { const i0 = m.n, N = 7, A = 4; for (let j = 0; j <= A; j++) for (let i = 0; i <= N; i++) { const f = j / A * Math.PI, t = i / N * 6.2832, n = [Math.sin(f) * Math.cos(t), Math.cos(f), Math.sin(f) * Math.sin(t)]; m.v([x + n[0] * R * 0.72, y + n[1] * R * 0.72 * ach, z + n[2] * R * 0.72], n, [27, 38, 20], FOLHA); } for (let j = 0; j < A; j++) for (let i = 0; i < N; i++) { const a = i0 + j * (N + 1) + i, b = a + N + 1; m.ix.push(a, a + 1, b + 1, a, b + 1, b); } } // miolo escuro
    for (const [x, y, z, R] of lobos) { const n = Math.round(1900 * R * R / tot); for (let k = 0; k < n; k++) {
      const v = 1 - 1.75 * r(), t = r() * 6.2832, h = Math.sqrt(Math.max(0, 1 - v * v)), d = [h * Math.cos(t), v, h * Math.sin(t)], f = 0.70 + 0.38 * Math.sqrt(r()), p = [x + d[0] * R * f, y + d[1] * R * f * ach, z + d[2] * R * f], fora = V3.un(V3.sub(p, meio)), nn = V3.un([d[0] * 0.65 + fora[0] * 0.55 + (r() - 0.5) * 0.7, d[1] * 0.65 + fora[1] * 0.55 + 0.12 + (r() - 0.5) * 0.7, d[2] * 0.65 + fora[2] * 0.55 + (r() - 0.5) * 0.7]);
      const luz = (0.42 + 0.58 * Math.min(1, (f - 0.7) / 0.3)) * (0.72 + 0.28 * Math.min(1, Math.max(0, d[1] + 0.6))) * (0.82 + r() * 0.34), q = r(); folha(p, nn, 0.27 + r() * 0.16, 0.13 + r() * 0.07, [(78 + q * 24) * luz, (108 + q * 14) * luz, (47 - q * 8) * luz]); } } return m;
  }
  function pedra() { const m = new Molde(64), r = sorteador(5), v = []; for (let i = 0; i < 8; i++) v.push([(i & 1 ? 1 : -1) * (0.6 + r() * 0.4), i & 4 ? 0.5 + r() * 0.4 : -0.6, (i & 2 ? 1 : -1) * (0.6 + r() * 0.4)]); return m.hexa([v[0], v[1], v[3], v[2], v[4], v[5], v[7], v[6]], "#8c8779", CONCRETO); }
  function farol(cor) { const m = new Molde(); m.cil([0, 0, 0], [0, 1.6, 0], 3, "#b5b2a6", CONCRETO, 14); m.cil([0, 1.6, 0], [0, 9, 0], 1.3, cor, METAL, 12, 0.95); m.cil([0, 9, 0], [0, 9.3, 0], 1.7, BRANCO, METAL, 12); m.cil([0, 9.3, 0], [0, 11, 0], 0.7, "#fff3c8", LUZV, 8); m.cil([0, 11, 0], [0, 12, 0], 0.95, cor, METAL, 10, 0.1); return m; }
  function elevadorLacerda(alto) {                             // torre de 72 m e passarela até a Cidade Alta
    const m = new Molde(), c = "#e9dfc6"; m.caixa(0, 0, 0, 26, 11, 22, "#e3d8bd", FOSCO); m.caixa(0, 0, 13, 9, 74, 9, c, FOSCO); for (let i = 0; i < 4; i++) m.caixa(-3.3 + i * 2.2, 11, 8.4, 0.7, 60, 0.35, "#cfc4a8", FOSCO); for (let k = 0; k < 14; k++) for (const s of [-1, 0, 1]) m.caixa(s * 2.2, 13 + k * 4.1, 8.45, 1, 2.2, 0.12, "#3a4a52", VIDRO);
    m.caixa(0, 66, 13, 12, 6.5, 12, c, FOSCO); m.caixa(0, 67.6, 13, 12.2, 2.6, 12.2, "#33434b", VIDRO); m.caixa(0, 72.5, 13, 13, 0.8, 13, "#efe7d2", FOSCO); m.caixa(0, alto - 5.2, 46, 6.4, 1, 58, c, FOSCO); m.caixa(0, alto - 4.2, 46, 6, 4, 58, c, FOSCO); m.caixa(0, alto - 3.2, 46, 6.1, 1.9, 57, "#33434b", VIDRO); m.caixa(0, alto - 0.2, 46, 6.8, 0.6, 58.6, "#efe7d2", FOSCO); m.caixa(0, 0, 40, 5, alto - 5, 5, c, FOSCO); return m;
  }
  function guaritas() {                                        // cobertura do gate IN: três faixas
    const m = new Molde(); m.caixa(8, 5.4, 0, 46, 0.7, 12, "#e4e8e6", METAL); m.caixa(8, 5.1, 6.05, 46, 1.3, 0.1, "#1f3f73", METAL); for (const x of [-13, -1, 9, 20, 30]) for (const z of [-5, 5]) m.viga([x, 0, z], [x, 5.4, z], 0.35, 0.35, CINZA); for (const x of [-8.7, -2.9, 2.9, 8.9, 14.9]) { m.caixa(x, 0, 0, 1.4, 0.2, 9, "#d8c34a", CONCRETO); m.caixa(x, 0.2, 1, 1.2, 2.5, 2.4, BRANCO, METAL); m.caixa(x, 1.2, 1, 1.24, 1, 2, "#1a2b36", VIDRO); m.viga([x, 1, -3], [x + 4.2, 1, -3], 0.1, 0.12, "#e23a24"); m.caixa(x, 4.6, 2.5, 0.8, 0.3, 0.3, "#28ff70", LUZ); } return m;
  }
  function scanner() { const m = new Molde(); for (const s of [-1, 1]) { m.caixa(0, 0, s * 3.6, 7, 6.4, 1.8, BRANCO, METAL); m.caixa(0, 2, s * 4.55, 6, 1.2, 0.06, "#e8b21c"); } m.caixa(0, 5.6, 0, 7, 1.2, 9, "#e8b21c", METAL); m.caixa(3.6, 6.8, 0, 0.3, 0.3, 0.3, "#ff9a1f", LUZV); return m; }
  const cubo = (cor, mat = CONCRETO) => { const m = new Molde(32); m.caixa(0, 0, 0, 1, 1, 1, cor, mat); return m; };
  function defensa() { const m = new Molde(64); m.cil([0, -0.4, -0.2], [0, -0.4, -1], 0.7, BORRACHA, FOSCO, 10); m.caixa(0, -2.4, -1.15, 2, 3, 0.3, "#2c3236", METAL); return m; }
  function cabeco() { const m = new Molde(64); m.cil([0, 0, 0], [0, 0.6, 0], 0.32, AMARELO, METAL, 8); m.cil([0, 0.6, 0], [0, 0.85, 0], 0.5, AMARELO, METAL, 8); return m; }
  return { carro, onibus, empilhadeira, bracoReach, garraReach, graneleiro, rebocador, balsa, lancha, saveiro, mastro, poste, arvore, pedra, farol, elevadorLacerda, guaritas, scanner, cubo, defensa, cabeco, CONVES };
})();
