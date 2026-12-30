// Tudo que não se mexe: chão pintado, relevo, cidade, vegetação, quebra-mar, marcos e iluminação.
// Geometria real em dados/salvador.js; cores, telhados e detalhes de pintura são escolha visual.
// Por onde a câmera pode andar: x, z e altura. O fundo é montado para ser visto daqui, por isso pode ser mais leve.
// com MAPA a cidade não é desenhada em 3D: vira foto aérea no chão (Motor.fotoAerea). Só fica em 3D o que está dentro de PORTO. ?cidade volta ao 3D
const MAPA = !new URLSearchParams(location.search).has("cidade"), PORTO = { x: [-260, 760], z: [-200, 440] }, noPorto = (x, z) => x > PORTO.x[0] && x < PORTO.x[1] && z > PORTO.z[0] && z < PORTO.z[1];
const VISTA = { x: [-820, 1420], z: [-1000, 620], y: 520 };
class Cenario {
  constructor(motor) { this.M = motor; this.pecas = []; this.luzes = []; this.r = sorteador(42); this.D = this.le(SALVADOR); }

  // ---------- dados ----------
  le(S) {
    const by = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), i16 = (s) => new Int16Array(by(s).buffer);
    const abre = (s, cab) => { const a = i16(s), o = []; for (let i = 0; i < a.length;) { const n = a[i++], c = []; for (let k = 0; k < cab; k++) c.push(a[i++]); const p = []; for (let k = 0; k < n; k++) p.push([a[i++] / 8, a[i++] / 8]); o.push({ c, p }); } return o; };
    return { ...S, relevo: i16(S.relevo), sdf: new Int8Array(by(S.sdf).buffer), predios: abre(S.predios, 2), ruas: abre(S.ruas, 2), verde: abre(S.verde, 1), costa: abre(S.costa, 0).map((o) => o.p), trilhos: abre(S.trilhos, 0).map((o) => o.p) };
  }
  alt(x, z) {
    const [X0, X1, Z0, Z1] = this.D.caixa, R = this.D.passoRelevo, [w, h] = this.D.nRelevo, u = Math.max(0, Math.min(w - 1.001, (x - X0) / R)), v = Math.max(0, Math.min(h - 1.001, (z - Z0) / R)), i = u | 0, j = v | 0, a = u - i, b = v - j, d = this.D.relevo, k = j * w + i;
    return ((d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + w] * (1 - a) + d[k + w + 1] * a) * b) / 100;
  }
  vista(a, nx, nz) { const [x0, x1] = VISTA.x, [z0, z1] = VISTA.z; return Math.max((x0 - a[0]) * nx, (x1 - a[0]) * nx) + Math.max((z0 - a[1]) * nz, (z1 - a[1]) * nz) > 0; } // alguma posição da câmera vê esta parede?
  // árvores a menos de uns 75 m usam a malha folha a folha; o resto é impostor. A troca é por árvore, com o mesmo molde dos dois lados
  detalha(olho) {
    if (this.olhoArv && Math.hypot(olho[0] - this.olhoArv[0], olho[1] - this.olhoArv[1], olho[2] - this.olhoArv[2]) < 3) return; this.olhoArv = [...olho];
    const q = this.arvPerto.map(() => 0);
    for (const b of this.bosques) {
      if (Math.hypot(b.x - olho[0], b.y - olho[1], b.z - olho[2]) - b.raio > 85) { if (!b.cheio) { b.cheio = true; this.M.poe(b.p, b.d); } continue; }
      b.cheio = false; let n = 0; const s = b.p.dados;
      for (let o = 0; o < b.d.length; o += 12) { const t = b.d[o + 11], p = this.arvPerto[t], perto = q[t] < p.max && Math.hypot(b.d[o] - olho[0], b.d[o + 1] + 5 - olho[1], b.d[o + 2] - olho[2]) < 68 + 14 * ((o * 0.0515) % 1), l = perto ? p.dados : s, k = (perto ? q[t]++ : n++) * 12; for (let e = 0; e < 12; e++) l[k + e] = b.d[o + e]; if (perto) l[k + 11] = 0; }
      this.M.poe(b.p, s, n);
    }
    this.arvPerto.forEach((p, t) => { if (q[t] || p.n) this.M.poe(p, p.dados, q[t]); });
  }
  longeVista(x, z) { return Math.hypot(Math.max(VISTA.x[0] - x, 0, x - VISTA.x[1]), Math.max(VISTA.z[0] - z, 0, z - VISTA.z[1])); }
  inclina(x, z) { return Math.hypot(this.alt(x + 14, z) - this.alt(x - 14, z), this.alt(x, z + 14) - this.alt(x, z - 14)) / 28; }
  mar(x, z) { const [X0, , Z0] = this.D.caixa, R = this.D.passoMar, [w, h] = this.D.nSdf, i = Math.round((x - X0) / R), j = Math.round((z - Z0) / R); return i < 0 || j < 0 || i >= w || j >= h ? (z < 0 ? -127 : 127) : this.D.sdf[j * w + i]; }

  // contorno fechado de terra, unindo os trechos de linha de costa
  terra() {
    const seg = this.D.costa.map((p) => p.slice()), cad = [], junto = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.6;
    while (seg.length) { let c = seg.pop(), foi = true; while (foi) { foi = false; for (let i = 0; i < seg.length; i++) { const s = seg[i]; if (junto(c[c.length - 1], s[0])) c = c.concat(s.slice(1)); else if (junto(s[s.length - 1], c[0])) c = s.concat(c.slice(1)); else continue; seg.splice(i, 1); foi = true; break; } } cad.push(c); }
    const [X0, X1, Z0, Z1] = this.D.caixa, comp = (c) => c.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - c[i - 1][0], p[1] - c[i - 1][1]) : 0), 0);
    cad.sort((a, b) => comp(b) - comp(a)); this.cadeias = cad; const pol = [];
    for (const c of cad) { if (junto(c[0], c[c.length - 1])) pol.push(c); }
    const abertos = cad.filter((c) => !junto(c[0], c[c.length - 1])); if (abertos.length) { let m = abertos[0]; if (m[0][0] < m[m.length - 1][0]) m = m.slice().reverse(); pol.push([...m, [X0 - 60, Z1 + 60], [X1 + 60, Z1 + 60], [X1 + 60, Z0 - 60]]); }
    this.D.forte.forEach((f) => pol.push(f)); return pol;
  }

  // ---------- pintura do chão ----------
  tela(x0, z0, x1, z1, w) {
    const k = w / (x1 - x0), cv = document.createElement("canvas"); cv.width = w; cv.height = Math.round((z1 - z0) * k); const g = cv.getContext("2d"); g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
    return { cv, g, r: new Float32Array([x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)]), cx: [x0, z0, x1, z1], k };
  }
  linha(g, p, w, cor) { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke(); }
  seta(g, x, z, h, cor) { g.save(); g.translate(x, z); g.rotate(h); g.fillStyle = cor; g.beginPath(); for (const [a, b] of [[2.4, 0], [0, -0.9], [0, -0.25], [-2.6, -0.25], [-2.6, 0.25], [0, 0.25], [0, 0.9]]) g.lineTo(a, b); g.fill(); g.restore(); }
  area(g, p, cor) { g.fillStyle = cor; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill(); }
  manchas(g, n, [x0, z0, x1, z1], cores, a, b, f = 0.4) { const r = this.r; for (let i = 0; i < n; i++) { g.globalAlpha = r() * f; g.fillStyle = cores[(r() * cores.length) | 0]; g.beginPath(); g.ellipse(x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), a + r() * b, (a + r() * b) * (0.3 + r() * 0.7), r() * 3, 0, 6.3); g.fill(); } g.globalAlpha = 1; }
  cidadeChao(t, fino) {
    const { g, cx } = t, D = this.D, vis = (p, f = 30) => p.some((q) => q[0] > cx[0] - f && q[0] < cx[2] + f && q[1] > cx[1] - f && q[1] < cx[3] + f);
    g.lineJoin = g.lineCap = "round"; g.fillStyle = "#7d786a"; g.fillRect(cx[0], cx[1], cx[2] - cx[0], cx[3] - cx[1]);
    this.manchas(g, fino ? 500 : 2200, cx, ["#958b76", "#5c6a45", "#6b6558", "#857e6d", "#53623f", "#4c5c3a"], fino ? 6 : 10, fino ? 26 : 50, 0.5);
    { // encosta e fundos de lote: o relevo real diz onde é íngreme, e ali a mata toma conta
      const r = sorteador(33), V = ["#43533a", "#4d5e40", "#3d4d34", "#5a6a48", "#68724f"], P = 15; for (let x = Math.max(this.D.caixa[0], cx[0] - 20); x < cx[2] + 20; x += P) for (let z = Math.max(this.D.caixa[2], cx[1] - 20); z < cx[3] + 20; z += P) { const d = this.inclina(x, z), a = d > 0.10 ? Math.min(1, (d - 0.10) * 5 + 0.25) : z > 480 || x > 1000 ? 0.16 : 0; if (r() > a + 0.05) continue; g.globalAlpha = 0.45 + 0.5 * Math.min(1, d * 3); g.fillStyle = V[(r() * 5) | 0]; g.beginPath(); g.ellipse(x + r() * P, z + r() * P, 9 + r() * 9, 6 + r() * 7, r() * 3, 0, 6.3); g.fill(); } g.globalAlpha = 1; }
    for (const { c: [k], p } of D.verde) if (vis(p, 200)) this.area(g, p, k === 1 ? "#44543a" : k === 2 ? "#667a4a" : "#d9c89c");
    for (const { c: [k], p } of D.verde) if (k === 1 && vis(p, 200)) this.linha(g, p, 5, "#44543a");
    for (const { c: [w], p } of D.ruas) if (w >= 50 && vis(p, 100)) this.linha(g, p, w / 10 + 3.4, "#a39f93");
    for (const { c: [w], p } of D.ruas) if (vis(p, 100)) this.linha(g, p, Math.max(w / 10, 2), w < 30 ? "#a59d8b" : w >= 100 ? "#55585a" : "#606263");
    if (fino) { g.lineCap = "butt"; for (const { c: [w, f], p } of D.ruas) if (w >= 80 && vis(p)) { g.setLineDash(f & 1 ? [4, 6] : [4, 3]); this.linha(g, p, 0.35, "rgba(235,230,210,.75)"); } g.setLineDash([]); g.lineCap = "round"; }
    for (const p of D.trilhos) if (vis(p)) { this.linha(g, p, 3.4, "#776b5c"); if (fino) this.linha(g, p, 1.5, "#4c4740"); }
    if (fino) for (const { c: [, a], p } of D.predios) if (vis(p, 0)) { g.save(); g.globalAlpha = 0.33; g.translate(1.2, 1.2); this.area(g, p, "#1c2024"); g.restore(); }
  }
  terminalChao(t) {
    const { g } = t, r = this.r, A = [-170, -6, 800, 480], asf = "#4c4f50", br = "rgba(238,236,224,.86)", am = "#e0ad26";
    // pátio inteiro do Tecon e áreas vizinhas do porto
    const lote = [[-20, 4], [-142, 205], [-160, 238], [-64, 262], [-20, 268], [119, 266], [119, 398], [400, 459], [452, 472], [664, 464], [664, 372], [704, 300], [720, 239], [582, 236], [480, 236], [456, 206], [404, 120], [362, 0], [785, 0], [785, 44], [742, 44], [742, 37], [392, 37], [392, 47], [380, 47], [404, 120]];
    this.area(g, lote.slice(0, 18), "#6c6d67"); this.area(g, [[362, 0], [785, 0], [785, 44], [742, 44], [742, 37], [392, 37], [392, 47], [378, 47]], "#a3a299");
    this.manchas(g, 1500, A, ["#83847c", "#5a5b56", "#79756a", "#525451"], 3, 16, 0.26);
    // avental do cais em placas de concreto
    this.area(g, [[0, 0], [785, 0], [785, 36], [0, 36]], "#96958b"); g.strokeStyle = "rgba(70,70,64,.35)"; g.lineWidth = 0.14; g.beginPath(); for (let x = 0; x < 785; x += 7.5) { g.moveTo(x, 0); g.lineTo(x, 36); } for (let z = 0; z <= 36; z += 6) { g.moveTo(0, z); g.lineTo(785, z); } g.stroke();
    this.area(g, [[-18, 4], [-142, 204], [-108, 226], [18, 20]], "#a19f94"); this.manchas(g, 420, [0, 0, 785, 36], ["#55544e", "#c3c1b5", "#6e6a5f"], 1, 6, 0.28);
    // vias internas
    const terra = (l) => l.filter((q) => q[1] > 30), ruas = VIAS.map(([a, b, u, meio, mao]) => ({ a, b, u, mao, l: terra([NOS[a], ...meio, NOS[b]]) })).filter((v) => v.l.length > 1), esquinas = [];
    // esquinas: a curva que o caminhão faz de uma rua para a outra, com a mesma conta de sim.js
    for (const p of MALHA.ar) for (const q of MALHA.de[p.b]) if (q.b !== p.a) esquinas.push(terra(tracado(MALHA.abre(MALHA.linha([p.a, p.b, q.b]))).pts));
    for (const x of G.GATE.lanes) esquinas.push(tracado([{ c: [x + (x < 440 ? 9 : 3), 240] }, { c: [x, 222] }, { c: [x, NOS.g[1]] }, { c: [x - 34, NOS.g[1]] }]).pts);
    g.lineJoin = g.lineCap = "round"; for (const [folga, cor] of [[0.55, "rgba(222,220,206,.8)"], [0, asf]]) { // primeiro a faixa de borda, depois o asfalto
      for (const v of ruas) this.linha(g, v.l, (v.u ? 7.6 : 9.4) + folga, cor);
      for (const l of esquinas) this.linha(g, l, 5.2 + folga, cor);
      this.linha(g, [NOS.e5, [186, 262], [170, 275]], 7.6 + folga, cor); this.linha(g, CHEGA.filter((q) => q[1] < 500), 9 + folga, cor); this.linha(g, macia([[480, 372], [497, 353.5], [516, 352], [652, 352], [652, 462], [668, 482]], 24), 7 + folga, cor); this.linha(g, VOLTA.slice(0, VOLTA.findIndex((q) => q[0] < -40)), 9 + folga, cor);
    }
    this.area(g, [[134, 268], [202, 268], [202, 402], [134, 390]], "#5e6162");
    this.manchas(g, 900, A, ["#2f3234", "#7c7e7b", "#3e4040"], 1.5, 8, 0.16);
    // marcas de pneu
    g.globalAlpha = 0.16; for (let i = 0; i < 150; i++) { const z = 10 + r() * 20, x = r() * 700; this.linha(g, [[x, z], [x + 30 + r() * 90, z + r() * 2 - 1]], 0.5, "#1f2020"); } for (const q of QUADRAS) for (let i = 0; i < 14; i++) { const x = q.x0 + r() * q.n * G.BL, z = q.z0 + q.lado * (19 + r() * 2.4); this.linha(g, [[x, z], [x + 12 + r() * 40, z]], 0.5, "#1f2020"); } g.globalAlpha = 1;
    // eixos pontilhados
    g.lineCap = "butt"; g.setLineDash([3, 4]); for (const v of ruas) if (!v.u) this.linha(g, v.l, 0.22, br); g.setLineDash([]);
    // setas nas ruas de mão única
    for (const v of ruas) if (v.u) {
      let d = 0; const L = v.l.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - v.l[i][0], q[1] - v.l[i][1]), 0), n = Math.max(1, Math.round(L / 55)), alvo = Array.from({ length: n }, (_, i) => L * (i + 0.5) / n);
      if (L > 25) v.l.slice(1).forEach((q, i) => { const p = v.l[i], u = Math.hypot(q[0] - p[0], q[1] - p[1]); while (alvo.length && alvo[0] <= d + u) { const k = (alvo.shift() - d) / u; this.seta(g, p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, Math.atan2(q[1] - p[1], q[0] - p[0]), br); } d += u; });
    }
    // trilhos dos portêineres, faixas de trabalho e borda do cais
    for (const z of G.TRILHO) { this.linha(g, [[2, z], [783, z]], 1.5, "#7a7b76"); this.linha(g, [[2, z], [783, z]], 0.32, "#35383a"); this.linha(g, [[2, z - 1], [783, z - 1]], 0.16, am); this.linha(g, [[2, z + 1], [783, z + 1]], 0.16, am); }
    for (const z of [9, 11.2, 14.9, 19.1, 22.9, 26.4, 30.6]) this.linha(g, [[4, z], [781, z]], 0.2, z === 26.4 ? am : br); this.linha(g, [[0, 0.6], [785, 0.6]], 1.1, am); g.setLineDash([1.6, 1.6]); this.linha(g, [[0, 0.6], [785, 0.6]], 1.1, "#24282a"); g.setLineDash([]);
    for (let x = 60; x < 740; x += 75) { this.seta(g, x, 17, Math.PI, br); this.seta(g, x, 28.5, x < 375 ? Math.PI : 0, br); }
    // quadras: vagas pintadas, pista do RTG, faixa do caminhão, numeração
    for (const q of QUADRAS) {
      const x1 = q.x0 + q.n * G.BL, zz = (d) => q.z0 + q.lado * d, faixa = (a, b, c) => { g.fillStyle = c; g.fillRect(q.x0 - 3, Math.min(zz(a), zz(b)), x1 - q.x0 + 6, Math.abs(b - a)); };
      faixa(-0.4, 17.8, q.reefer || q.uso === "reefer" ? "#7f949b" : "#85867f"); faixa(-2.1, -0.7, "#b0afa5"); faixa(21.5, 22.9, "#b0afa5"); faixa(18.1, 21.4, "#676b6c");
      g.strokeStyle = br; g.lineWidth = 0.13; for (let b = 0; b < q.n; b++) for (let i = 0; i < G.ROWS; i++) g.strokeRect(q.x0 + b * G.BL + 0.35, Math.min(zz(i * G.RW + 0.18), zz(i * G.RW + G.RW - 0.18)), 12.1, G.RW - 0.36);
      this.linha(g, [[q.x0, zz(18.1)], [x1, zz(18.1)]], 0.22, am); this.linha(g, [[q.x0, zz(21.4)], [x1, zz(21.4)]], 0.22, am);
      g.fillStyle = am; g.font = "700 3.4px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(q.nome, q.x0 - 5, zz(9)); g.font = "700 1.6px Arial"; for (let b = 0; b < q.n; b++) g.fillText(String(b * 2 + 1).padStart(2, "0"), q.x0 + (b + 0.5) * G.BL, zz(19.8));
    }
    // vagas dos tratores e da conferência
    g.strokeStyle = br; g.lineWidth = 0.18; for (let i = 0; i < VAGAS_TT; i++) { const v = vagaTT(i); for (const s of [-0.5, 0.5]) { const x = v.x + s * v.passo; g.beginPath(); g.moveTo(x, v.z - 7.6); g.lineTo(x, v.z + 7.6); g.stroke(); } }
    for (let i = 0; i <= 28; i++) for (const x of [145.6, 177.4]) { g.beginPath(); g.moveTo(x, 275.1 + i * 3.8); g.lineTo(x + 17, 275.1 + i * 3.8); g.stroke(); }
    // pátio de vazios e pátio norte
    for (const [x0, z0, x1, z1] of [[500, 256, 658, 284], [506, 292, 656, 330], [528, 392, 634, 452]]) { g.fillStyle = "#7d7f79"; g.fillRect(x0, z0, x1 - x0, z1 - z0); g.strokeStyle = am; g.lineWidth = 0.25; g.strokeRect(x0, z0, x1 - x0, z1 - z0); }
    g.fillStyle = am; g.font = "700 5px Arial"; g.fillText("VAZIOS", 488, 270); g.fillStyle = br; g.font = "700 3px Arial"; g.fillText("GATE IN", 440, 228); g.fillText("GATE OUT", 194, 256);
    for (const x of [530, 590, 640]) this.seta(g, x, 352, 0, br); this.seta(g, 652, 410, Math.PI / 2, br); g.fillStyle = am; g.font = "700 3px Arial"; g.fillText("VAZIOS", 566, 341);
    for (const x of G.GATE.lanes) this.linha(g, [[x - 2, 203.5], [x + 2, 203.5]], 0.5, br); this.manchas(g, 700, A, ["#1e2021", "#262220"], 0.3, 1.4, 0.3);
  }
  chao() {
    const M = this.M, pol = this.terra(), [X0, X1, Z0, Z1] = this.D.caixa, corta = (t) => { t.g.globalCompositeOperation = "destination-in"; t.g.beginPath(); for (const p of pol) { p.forEach((q, i) => (i ? t.g.lineTo(q[0], q[1]) : t.g.moveTo(q[0], q[1]))); t.g.closePath(); } t.g.fill("nonzero"); t.g.globalCompositeOperation = "source-over"; };
    const W = Math.min(M.N.chao, M.g.getParameter(M.g.MAX_TEXTURE_SIZE));
    const t0 = this.tela(-170, -6, 800, 480, W), t1 = this.tela(-1100, -140, 1500, 1180, W), t2 = this.tela(X0, Z0, X1, Z1, W);
    this.cidadeChao(t2, false); this.cidadeChao(t1, true); this.cidadeChao(t0, true); this.terminalChao(t0);
    { const k = t1.g; k.drawImage(t0.cv, -170, -6, 970, 486); t2.g.drawImage(t0.cv, -170, -6, 970, 486); }
    for (const t of [t0, t1, t2]) corta(t);
    M.texs.t0 = M.textura({ fonte: t0.cv, premul: true, mip: true }); M.texs.t1 = M.textura({ fonte: t1.cv, premul: true, mip: true }); M.texs.t2 = M.textura({ fonte: t2.cv, premul: true, mip: true });
    for (const t of [t0, t1, t2]) t.cv.width = t.cv.height = 1;
    // malha do relevo, com borda estendida até o horizonte
    const g = M.g, R = this.D.passoRelevo, xs = [X0 - 9000, X0 - 1500], zs = [Z0 - 1500]; for (let x = X0; x <= X1; x += R) xs.push(x); xs.push(X1 + 1500, X1 + 9000); for (let z = Z0; z <= Z1; z += R) zs.push(z); zs.push(Z1 + 1500, Z1 + 9000);
    const v = new Float32Array(xs.length * zs.length * 6), ix = []; let k = 0; for (const z of zs) for (const x of xs) { const n = V3.un([this.alt(x - R, z) - this.alt(x + R, z), 2 * R, this.alt(x, z - R) - this.alt(x, z + R)]); const f = Math.max(X0 - x, x - X1, Z0 - z, z - Z1) > R ? 1 : 0; v[k++] = x; v[k++] = f ? (z > Z0 && x > X0 ? 26 + 16 * Math.sin(x * 0.0017 + z * 0.0006) : 4) : this.alt(x, z); v[k++] = z; if (f) { n[0] = n[2] = 0; n[1] = 1; } v[k++] = n[0]; v[k++] = n[1]; v[k++] = n[2]; }
    const w = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; if (this.mar(Math.max(X0, Math.min(X1, x)), Math.max(Z0, Math.min(Z1, z))) < -40) continue; const a = j * w + i; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const va = g.createVertexArray(); g.bindVertexArray(va); M.buffer(v); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 24, 12); const ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), g.STATIC_DRAW); g.bindVertexArray(null);
    this.malha = { v: va, n: ix.length, r: { 0: t0.r, 1: t1.r, 2: t2.r } };
    const s = this.D.sdf, c = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) c[i] = s[i] + 128; const [sw, sh] = this.D.nSdf; M.texs.costa = M.textura({ dados: c, w: sw, h: sh, fmt: "r" }); this.rCosta = new Float32Array([X0, Z0, 1 / (sw * this.D.passoMar), 1 / (sh * this.D.passoMar)]);
  }

  // ---------- texturas de apoio ----------
  texturas() {
    const M = this.M, r = sorteador(9), N = 256, base = (f) => { const g = new Float32Array(f * f).map(() => r()); return (x, y) => { x = x * f / N; y = y * f / N; const i = x | 0, j = y | 0, u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, s) => g[(s % f) * f + (p % f)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
    const fbm = (o) => { const c = o.map(([f, p]) => [base(f), p]); return (x, y) => c.reduce((s, [q, p]) => s + q(x, y) * p, 0); };
    const A = fbm([[4, .42], [8, .27], [16, .16], [32, .09], [64, .06]]), B = fbm([[16, .3], [32, .3], [64, .25], [128, .15]]), C = fbm([[3, .5], [6, .3], [12, .2]]), d = new Uint8Array(N * N * 4), est = (v) => Math.max(0, Math.min(255, ((v - 0.5) * 1.9 + 0.5) * 255));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = est(A(x, y)); d[i + 1] = est(B(x, y)); d[i + 2] = est(C(x, y)); d[i + 3] = 255; }
    M.texs.ruido = M.textura({ dados: d, w: N, h: N, mip: true, repete: true });
    // ondas: soma de senoides periódicas; rg = inclinação, b = altura
    const on = []; for (let i = 0; i < 46; i++) { const f = 2 + r() * 26, a = -0.7 + (r() - 0.5) * 2.1, kx = Math.round(f * Math.cos(a)), kz = Math.round(f * Math.sin(a)); if (kx || kz) on.push([kx, kz, r() * 6.28, 1 / Math.pow(Math.hypot(kx, kz), 1.15)]); }
    const H = new Float32Array(N * N); let mx = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0; for (const [a, b, f, k] of on) { const s = Math.sin((a * x + b * y) / N * 6.28318 + f); h += k * (1 - Math.abs(s)) * 2 - k; } H[y * N + x] = h; mx = Math.max(mx, Math.abs(h)); }
    const e = new Uint8Array(N * N * 4), hh = (x, y) => H[((y + N) % N) * N + (x + N) % N] / mx, cl = (v) => Math.max(0, Math.min(255, v)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; e[i] = cl(128 + (hh(x + 1, y) - hh(x - 1, y)) * 620); e[i + 1] = cl(128 + (hh(x, y + 1) - hh(x, y - 1)) * 620); e[i + 2] = cl(128 + hh(x, y) * 127); e[i + 3] = 255; }
    M.texs.onda = M.textura({ dados: e, w: N, h: N, mip: true, repete: true });
    // letreiros: empresas fictícias e nomes de navios
    const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 2048; const g = cv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 1024, 2048); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    LETREIROS.forEach(([t, f], i) => { let s = 96; g.font = f.replace("#", s); const w = g.measureText(t).width; if (w > 960) g.font = f.replace("#", (s * 960 / w) | 0); g.fillText(t, 512, i * 128 + 68); }); M.texs.atlas = M.textura({ fonte: cv, mip: true }); M.texs.branco = M.textura({ dados: new Uint8Array([255, 255, 255, 255]), w: 1, h: 1 });
  }

  // ---------- cidade ----------
  triangula(p) {                                              // recorte de orelhas; p em sentido anti-horário
    const n = p.length, ix = [...Array(n).keys()], o = []; const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guarda = 0;
    while (ix.length > 3 && guarda++ < 400) { let ok = false; for (let i = 0; i < ix.length; i++) { const a = ix[(i + ix.length - 1) % ix.length], b = ix[i], c = ix[(i + 1) % ix.length]; if (cr(p[a], p[b], p[c]) <= 1e-6) continue; let livre = true; for (const k of ix) if (k !== a && k !== b && k !== c && cr(p[a], p[b], p[k]) >= 0 && cr(p[b], p[c], p[k]) >= 0 && cr(p[c], p[a], p[k]) >= 0) { livre = false; break; } if (livre) { o.push([a, b, c]); ix.splice(i, 1); ok = true; break; } } if (!ok) break; }
    if (ix.length === 3) o.push(ix); return o;
  }
  cidade() {
    const M = this.M, cel = new Map(), r = sorteador(3), PAREDE = ["#e8dcc4", "#d9b48f", "#c98f6c", "#efe9dc", "#b9c3c0", "#d8c78d", "#b77f62", "#e3cfc0", "#c7b8a6", "#a9b7a0", "#d7d3c8", "#c4a58a", "#e2b65c", "#8fb3b5", "#d98f6a", "#ecd9d0", "#9bb48f", "#f1ece0"].map(hex), TIJOLO = ["#94664e", "#8a5c47", "#9c7058", "#80594a"].map(hex), TELHAS = ["#94604a", "#86523f", "#9d705a", "#79503f", "#a07a64"].map(hex), LAJE = ["#a5a39a", "#8f8e88", "#b9b6ab", "#7d7f7e", "#c9c6bb"].map(hex), METALICO = ["#b9c0c1", "#9fa8aa", "#c9cdca", "#8c9698", "#d3d5d0"].map(hex);
    const fora = (x, z) => (x > -4 && x < 346 && z > -5 && z < 75) || (x > 412 && x < 428 && z > 196 && z < 216) || Math.hypot(x - 194, z - 240.5) < 4 || Math.hypot(x + 1455, z + 565) < 130;   // galpõezinhos sob pátio e gate são refeitos pela cena
    for (const { c: [tipo, a10], p: bruto } of this.D.predios) {
      let p = bruto, A = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; } if (A < 0) p = p.slice().reverse(); A = Math.abs(A) / 2;
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length; if (fora(cx, cz)) continue;
      const longe = this.longeVista(cx, cz) > 450; if (longe && p.length > 5) { const q = p.filter((a, i) => { const b = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2 > 5; }); if (q.length > 3) p = q; } // de longe, recortes miúdos do contorno não aparecem
      const dp = noPorto(cx, cz), k = dp ? "porto" : Math.floor(cx / 600) + "," + Math.floor(cz / 600); let c = cel.get(k); if (!c) cel.set(k, (c = { dp, m: new Molde(4096, true), x: 0, z: 0, n: 0, h: 0 }));
      let h = a10 / 10; const silo = cx > -160 && cx < -90 && cz > 280 && cz < 350; if (silo) h = 36;
      const y = Math.min(...p.map((q) => this.alt(q[0], q[1]))) - 0.4, t = y + h, m = c.m; c.x += cx; c.z += cz; c.n++; c.h = Math.max(c.h, t);
      let par = PAREDE[(r() * PAREDE.length) | 0]; if (tipo === 1) par = V3.mix(par, [225, 222, 212], 0.6); if (tipo === 2) par = [[205, 205, 196], [188, 192, 190], [214, 206, 188]][(r() * 3) | 0]; if (tipo === 3) par = [240, 236, 222]; if (tipo === 4) par = [196, 184, 158]; if (silo) par = [214, 208, 192];
      // acabamento da fachada: 0 casa pintada, 1 tijolo aparente, 2 prédio comum, 3 prédio com varandas, 4 escritório, 5 sobrado antigo
      const mat = tipo === 2 || tipo === 4 || silo ? MAT.CONCRETO : MAT.PREDIO, n = p.length, antigo = cz < 700 && cx < 300 && cx > -2300, morro = this.alt(cx, cz) > 14;
      const est = tipo === 3 ? 5 : h > 16 ? (r() < 0.5 ? 3 : r() < (tipo === 1 && !morro ? 0.5 : 0.8) ? 2 : 4) : tipo === 1 ? (r() < 0.3 ? 4 : 2) : antigo && h > 6 && r() < 0.55 ? 5 : A < 420 && r() < (morro || cz > 900 ? 0.30 : 0.10) ? 1 : h > 9.5 ? 2 : 0, sd = est * 16 + ((r() * 16) | 0);
      if (est === 1) par = TIJOLO[(r() * 4) | 0]; else if (est === 3 || est === 4) par = V3.mix(par, [228, 226, 218], 0.65);
      const l1 = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), l2 = n > 2 ? Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) : 0, telhado = n === 4 && !silo && ((tipo === 0 && A < 700 && h < 17 && r() < (est === 1 ? 0.35 : 0.72)) || tipo === 2 || tipo === 3), mureta = !telhado && tipo !== 4 && !silo ? (h > 16 ? 1.1 : 0.6) : 0, tp = t + mureta;
      for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05 || !this.vista(a, (b[1] - a[1]) / l, -(b[0] - a[0]) / l)) continue; const H = tp - y; m.face([a[0], y, a[1]], [b[0], y, b[1]], [b[0], tp, b[1]], [a[0], tp, a[1]], par, mat, [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], [[0, 0], [l, 0], [l, H], [0, H]], l, H, sd); }
      if (telhado) {
        const q = l1 >= l2 ? p : [p[1], p[2], p[3], p[0]], L = Math.min(l1, l2), C = Math.max(l1, l2), inc = tipo === 2 ? 0.22 : 0.48, sobe = L * inc / 2, e = (u, v, k) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k], b = tipo === 2 ? 0.25 : 0.45; // beiral
        const cor = tipo === 2 ? METALICO[(r() * 5) | 0] : r() < 0.86 || tipo === 3 ? TELHAS[(r() * 5) | 0] : LAJE[(r() * 5) | 0], ms = tipo === 2 ? 1 : 0, quatro = tipo === 0 && L > 5 && r() < 0.38, kl = b / L, kc = b / C, Y = (u, h2) => [u[0], h2, u[1]];
        const pt = (u, v) => e(e(q[0], q[1], u), e(q[3], q[2], u), v), e0 = pt(-kc, -kl), e1 = pt(1 + kc, -kl), e2 = pt(1 + kc, 1 + kl), e3 = pt(-kc, 1 + kl), rec = quatro ? Math.min(0.45, L * 0.5 / C) : -kc, m0 = pt(rec, 0.5), m1 = pt(1 - rec, 0.5), yb = t - b * inc, yc = t + sobe, S = Math.hypot(L / 2 + b, sobe + b * inc), cc = C + 2 * b, r0 = (rec + kc) * C;
        const agua = (a, b2, c2, d2, cp, u0, u1) => m.face(Y(a, yb), Y(b2, yb), Y(c2, yc), Y(d2, yc), cor, MAT.TELHA, null, [[0, S], [cp, S], [u1, 0], [u0, 0]], cp, S, ms);
        agua(e0, e1, m1, m0, cc, r0, cc - r0); agua(e2, e3, m0, m1, cc, r0, cc - r0);
        if (quatro) { agua(e1, e2, m1, m1, L + 2 * b, L / 2 + b, L / 2 + b); agua(e3, e0, m0, m0, L + 2 * b, L / 2 + b, L / 2 + b); }
        else if (!longe) { const c0 = pt(0, 0.5), c1 = pt(1, 0.5); m.tri(Y(q[1], t), Y(q[2], t), Y(c1, yc), par, MAT.CONCRETO); m.tri(Y(q[3], t), Y(q[0], t), Y(c0, yc), par, MAT.CONCRETO); }
        if (tipo === 3 && A > 250) for (const s of [0.12, 0.88]) { const o = e(q[0], q[3], s), d = e(o, e(q[1], q[2], s), 0.06); m.caixa(d[0], y, d[1], 5, h + 9, 5, par, MAT.CONCRETO); m.caixa(d[0], t + 9, d[1], 5.6, 0.5, 5.6, [236, 230, 214], MAT.CONCRETO); m.cil([d[0], t + 9.5, d[1]], [d[0], t + 14, d[1]], 2.7, [222, 214, 196], MAT.CONCRETO, 8, 0.2); }
      } else {
        const cor = tipo === 2 ? METALICO[(r() * 5) | 0] : tipo === 0 && r() < 0.2 ? TELHAS[(r() * 5) | 0] : LAJE[(r() * 5) | 0], i0 = m.n; for (const q of p) m.v([q[0], t, q[1]], [0, 1, 0], cor, MAT.CONCRETO); for (const [a, b, d] of this.triangula(p)) m.ix.push(i0 + a, i0 + d, i0 + b);
        if (h > 16 && A > 90) { m.caixa(cx, t, cz, 4 + r() * 2.5, 3.6, 3.5 + r() * 2, par, MAT.CONCRETO, Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0])); m.caixa(cx + 0.5, t + 3.6, cz, 2.6, 1.5, 2.6, [196, 196, 190], MAT.CONCRETO, 0.3); }
        else if (A > 30 && tipo !== 4 && !silo && this.longeVista(cx, cz) < 650 && r() < 0.5) { const o = [cx + (r() - 0.5) * 2, cz + (r() - 0.5) * 2]; m.caixa(o[0], t, o[1], 1.7, 1.3, 1.7, par, MAT.CONCRETO, r()); m.cil([o[0], t + 1.3, o[1]], [o[0], t + 2.5, o[1]], 0.72, r() < 0.7 ? [46, 98, 158] : [150, 152, 148], MAT.CONCRETO, 6, 0.85); } // caixa d'água
      }
    }
    for (const c of cel.values()) { const x = c.x / c.n, z = c.z / c.n; this.pecas.push(M.peca(c.m, { uma: true, esfera: [x, 20, z, 520 + c.h], som: Math.hypot(x - 300, z - 300) < 1500, longe: true, foto: MAPA && !c.dp, oculta: MAPA && !c.dp })); c.m = null; }
  }

  // ---------- vegetação, pedras, costa e marcos ----------
  espalha() {
    const M = this.M, r = sorteador(21), arv = [], pal = [], livre = new Set(), por = (l, x, z, s) => { const y = this.alt(x, z); const c = COPA[(r() * COPA.length) | 0], v = 0.8 + r() * 0.4; l.push([x, y - 0.2, z, r() * 6.28, s * (0.85 + r() * 0.35), s * (0.8 + r() * 0.5), s * (0.85 + r() * 0.35), 0, c[0] * v, c[1] * v, c[2] * v, l === pal ? 3 : Math.floor((((x * 0.137 + z * 0.071) % 1) + 1) % 1 * 3)]); }, flor = () => r() < 0.005;
    const COPA = [[0.80, 0.84, 0.62], [0.95, 0.97, 0.80], [1.10, 1.05, 0.85], [1.45, 1.22, 0.85], [0.70, 0.86, 0.80], [1.20, 1.18, 0.72], [0.85, 0.92, 0.66]];
    const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; };
    for (const { c: [k], p } of this.D.verde) {
      if (k === 3) continue; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, A = 0; p.forEach((q, i) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); const b = p[(i + 1) % p.length]; A += q[0] * b[1] - b[0] * q[1]; }); A = Math.abs(A) / 2;
      const d = Math.hypot((x0 + x1) / 2 - 200, (z0 + z1) / 2 - 300), n = Math.min(2600, A / (k === 1 ? (d < 1300 ? 34 : 165) : d < 1300 ? 220 : 700)); for (let i = 0; i < n * 1.5; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (dentro(p, x, z)) por(r() < 0.05 ? pal : arv, x, z, (k === 1 ? 0.95 + r() * 0.85 : 0.8 + r() * 0.5) * (d < 1300 ? 1 : 1.85)); }
    }
    { // mata da encosta e árvores de quintal: só onde não há prédio, rua nem terminal
      const [X0, X1, Z0, Z1] = this.D.caixa, P = 4, w = Math.ceil((X1 - X0) / P), h = Math.ceil((Z1 - Z0) / P), oc = new Uint8Array(w * h), marca = (a, b, c, d) => { for (let j = Math.max(0, Math.floor((c - Z0) / P)); j <= Math.min(h - 1, Math.floor((d - Z0) / P)); j++) oc.fill(1, j * w + Math.max(0, Math.floor((a - X0) / P)), j * w + Math.min(w, Math.floor((b - X0) / P) + 1)); };
      for (const { p } of this.D.predios) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } marca(a - 1, b + 1, c - 1, d + 1); }
      for (const { c: [l], p } of this.D.ruas) { const m = Math.max(l / 20, 1.5) + 1.2; for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let s = 0; s <= L; s += 3) { const x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * s / (L || 1), z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * s / (L || 1); marca(x - m, x + m, z - m, z + m); } } }
      marca(-220, 1010, -60, 480); for (const { c: [k], p } of this.D.verde) if (k === 3) for (const q of p) marca(q[0] - 25, q[0] + 25, q[1] - 25, q[1] + 25);
      for (let x = X0 + 5; x < X1 - 10; x += 9) for (let z = Z0 + 5; z < Z1 - 10; z += 9) { const a = x + r() * 8, b = z + r() * 8; if (oc[Math.floor((b - Z0) / P) * w + Math.floor((a - X0) / P)] || this.mar(a, b) < 14) continue; const d = this.inclina(a, b), perto = this.longeVista(a, b) < 700; if (r() < (d > 0.13 ? 0.80 : 0.10) * (perto ? 1 : 0.25)) por(r() < 0.04 ? pal : arv, a, b, d > 0.13 ? (0.8 + r() * 0.8) * (perto ? 1 : 1.85) : (0.5 + r() * 0.55) * (perto ? 1 : 1.6)); }
    }
    for (const a of arv) if (flor()) { a[8] = 3.6; a[9] = 0.55; a[10] = 0.5; a[11] = 2; } // flamboyant florido
    for (const { c: [w], p } of this.D.ruas) { if (w < 60 || w === 150) continue; for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let s = r() * 60; s < L; s += 34 + r() * 60) { const u = s / L, l = r() < 0.5 ? 1 : -1, x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u - (p[i][1] - p[i - 1][1]) / L * l * (w / 20 + 2), z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u + (p[i][0] - p[i - 1][0]) / L * l * (w / 20 + 2); if (this.mar(x, z) < 10 || (x > -150 && x < 720 && z < 470) || r() < 0.4) continue; por(r() < 0.12 ? pal : arv, x, z, 0.6 + r() * 0.45); } } }
    const moldes = [0, 1, 2, 3].map(MODELOS.arvore), cel = new Map(); M.assa(moldes); this.arvPerto = moldes.map((q) => M.peca(q, { max: 240 })); this.pecas.push(...this.arvPerto);
    for (const l of [arv, pal]) { const fica = l.filter((a) => !noPorto(a[0], a[2])); l.length = 0; for (const a of fica) l.push(a); } // dentro do porto não há árvores
    for (const a of [...arv, ...pal]) { const k = Math.floor(a[0] / 330) + "," + Math.floor(a[2] / 330) + (noPorto(a[0], a[2]) ? "p" : ""); (cel.get(k) || cel.set(k, []).get(k)).push(a); }
    this.nArvores = arv.length + pal.length; this.bosques = [];
    for (const l of cel.values()) {
      const foto = MAPA && !noPorto(l[0][0], l[0][2]), x = l.reduce((s, a) => s + a[0], 0) / l.length, z = l.reduce((s, a) => s + a[2], 0) / l.length, y = l.reduce((s, a) => s + a[1], 0) / l.length + 5, raio = Math.max(...l.map((a) => Math.hypot(a[0] - x, a[1] + 5 - y, a[2] - z))) + 12, d = new Float32Array(l.flat());
      const p = M.lote("imp", l.length, { esfera: [x, y, z, raio], som: Math.hypot(x - 300, z - 300) < 1200, longe: true, foto, oculta: foto }); M.poe(p, d); this.pecas.push(p); if (!foto) this.bosques.push({ p, x, y, z, raio, d, cheio: true });
    }
    // quebra-mar e enrocamento
    const m = new Molde(2048), pd = []; for (const l of this.D.quebraMar) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], P = (q, d, y) => [q[0] + n[0] * d, y, q[1] + n[1] * d]; if (a[0] < -2900 || a[0] > 3900) continue; m.quad(P(a, -2.6, 0.7), P(b, -2.6, 0.7), P(b, 2.6, 0.7), P(a, 2.6, 0.7), "#a19d90", MAT.CONCRETO, [0, 1, 0]); for (const s of [-1, 1]) m.quad(P(a, s * 2.6, 0.7), P(b, s * 2.6, 0.7), P(b, s * 11, -4.5), P(a, s * 11, -4.5), "#77736a", MAT.CONCRETO); for (let d = 0; d < L; d += 1.7) for (const s of [-1, 1]) { const o = s * (2.8 + r() * 5.4), e = r() * 0.9 + 0.6, u = d / L; pd.push([a[0] + (b[0] - a[0]) * u + n[0] * o, 0.5 - (Math.abs(o) - 2.6) * 0.62, a[1] + (b[1] - a[1]) * u + n[1] * o, r() * 6, e, e, e * 0.8, r() * 0.7, 1, 1, 1, 0]); } }
    // costa: parede de cais, defensas e cabeços
    const T = (c) => "#9a988d"; for (const c of this.cadeias) for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2 || a[0] < -3190 && b[0] < -3190) continue; const ya = this.alt(...a), yb = this.alt(...b); m.quad([a[0], -5, a[1]], [b[0], -5, b[1]], [b[0], yb + 0.02, b[1]], [a[0], ya + 0.02, a[1]], T(), MAT.CONCRETO); const nat = (a[0] > 400 && a[0] < 800 && a[1] > 60) || a[0] > 800; if (nat && a[0] < 1500) for (let d = 0; d < L; d += 1.6) { const u = d / L, e = 0.5 + r() * 0.8; pd.push([a[0] + (b[0] - a[0]) * u + r() * 3 - 1.5, -2.6 + r() * 2.2, a[1] + (b[1] - a[1]) * u + r() * 3 - 1.5, r() * 6, e, e, e, r() * 0.7, 1, 1, 1, 0]); } }
    { // Forte São Marcelo: muralha circular e torreão, sobre a ilha do mapa
      const c = [-1455, -565], n = 40, A = (i, k, y) => [c[0] + Math.cos(i / n * 6.28318) * k, y, c[1] + Math.sin(i / n * 6.28318) * k]; const pd2 = "#d6c8a6", ch = "#bfb08c";
      for (let i = 0; i < n; i++) { const j = i + 1; m.quad(A(i, 45, -1), A(j, 45, -1), A(j, 42.5, 8.5), A(i, 42.5, 8.5), "#cbbd9a", MAT.CONCRETO); m.quad(A(i, 42.5, 8.5), A(j, 42.5, 8.5), A(j, 34, 8.5), A(i, 34, 8.5), ch, MAT.CONCRETO, [0, 1, 0]); m.quad(A(i, 34, 8.5), A(j, 34, 8.5), A(j, 34, 1), A(i, 34, 1), pd2, MAT.CONCRETO); if (i % 2) { const p = A(i + 0.5, 42, 0); m.caixa(p[0], 8.5, p[2], 1.6, 1.3, 3.2, pd2, MAT.CONCRETO, i / n * 6.28318); } if (i % 5 === 0) { const p = A(i + 0.5, 33.9, 0); m.caixa(p[0], 1, p[2], 0.4, 3, 2, "#4a4338", MAT.FOSCO, (i + 0.5) / n * 6.28318); } }
      m.cil([c[0], 0, c[1]], [c[0], 12.5, c[1]], 17, pd2, MAT.CONCRETO, 28, 16.2); m.cil([c[0], 12.5, c[1]], [c[0], 13.6, c[1]], 16.9, "#e4d9bd", MAT.CONCRETO, 28); m.cil([c[0], 13, c[1]], [c[0], 18, c[1]], 4, "#e8dfc6", MAT.CONCRETO, 12); m.cil([c[0], 18, c[1]], [c[0], 20.5, c[1]], 4.3, "#a4583a", MAT.TELHA, 12, 0.3); m.viga([c[0], 20, c[1]], [c[0], 30, c[1]], 0.15, 0.15, "#d8dcda", MAT.METAL);
    }
    for (const f of this.D.forte) { const n = f.length, c = [f.reduce((s, q) => s + q[0], 0) / n, f.reduce((s, q) => s + q[1], 0) / n]; for (let i = 0; i < n; i++) { const a = f[i], b = f[(i + 1) % n], e = (q, k) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k], Y = (q, y) => [q[0], y, q[1]], a2 = e(a, 0.93), b2 = e(b, 0.93), a3 = e(a, 0.86), b3 = e(b, 0.86); m.quad(Y(a, -5), Y(b, -5), Y(b, -1), Y(a, -1), "#8a8272", MAT.CONCRETO); m.quad(Y(a, -1), Y(b, -1), Y(b2, 7), Y(a2, 7), "#cdbf9f", MAT.CONCRETO); m.quad(Y(a2, 7), Y(b2, 7), Y(b3, 7), Y(a3, 7), "#d8ccb0", MAT.CONCRETO); m.quad(Y(a3, 7), Y(b3, 7), Y(b3, 4.4), Y(a3, 4.4), "#c4b594", MAT.CONCRETO); m.tri(Y(a3, 4.4), Y(b3, 4.4), [c[0], 4.4, c[1]], "#b9ab8c", MAT.CONCRETO); } m.cil([c[0], 4, c[1]], [c[0], 12, c[1]], 15, "#d9cdae", MAT.CONCRETO, 22, 14.4); m.cil([c[0], 12, c[1]], [c[0], 16, c[1]], 4, "#e8dfc6", MAT.CONCRETO, 12, 3.4); m.cil([c[0], 16, c[1]], [c[0], 18, c[1]], 3.8, "#a4583a", MAT.TELHA, 12, 0.2); }
    // muro do porto
    const muro = [[-160, 238], [-64, 262], [-30, 300], [34, 367], [70, 392], [200, 420], [330, 446], [398, 462]], muro2 = [[430, 476], [643, 467]], muro3 = [[661, 466.2], [664, 466], [667, 376], [704, 300], [722, 246]]; for (const l of [muro, muro2, muro3]) for (let i = 1; i < l.length; i++) m.viga([l[i - 1][0], 1.3, l[i - 1][1]], [l[i][0], 1.3, l[i][1]], 0.25, 2.6, "#5b8d90", MAT.CONCRETO);
    this.pecas.push(M.peca(m, { uma: true, ref: true })); const pp = M.peca(MODELOS.pedra(), { max: pd.length, som: false }); M.poe(pp, pd.flat()); this.pecas.push(pp);
    const df = [], cb = []; for (let x = 6; x < 785; x += 12) df.push([x, 0, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0]); const lig = Math.atan2(200, -124); for (let i = 1; i < 20; i++) df.push([-18 - 124 * i / 20, 0, 4 + 200 * i / 20, lig - Math.PI, 1, 1, 1, 0, 1, 1, 1, 0]); for (let x = 12; x < 780; x += 20) cb.push([x, 0, 1.6, 0, 1, 1, 1, 0, 1, 1, 1, 0]);
    const p1 = M.peca(MODELOS.defensa(), { max: df.length, ref: true }), p2 = M.peca(MODELOS.cabeco(), { max: cb.length }); M.poe(p1, df.flat()); M.poe(p2, cb.flat()); this.pecas.push(p1, p2);
    // marcos
    const um = (md, x, y, z, h = 0, o = {}) => { const q = M.peca(md, o); M.poe(q, [x, y, z, h, 1, 1, 1, 0, 1, 1, 1, 0]); this.pecas.push(q); return q; };
    um(MODELOS.elevadorLacerda(this.alt(-1727, 120) - this.alt(-1727, 30)), -1727, this.alt(-1727, 30), 30, 0, { esfera: [-1727, 40, 50, 100] }); this.D.farois.forEach(([x, z], i) => um(MODELOS.farol(i % 2 ? "#c3301f" : "#1f7a46"), x, 0.4, z, 0, { ref: true }));
    um(MODELOS.guaritas(), 432.7, 0, G.GATE.z); um(MODELOS.scanner(), G.SCAN.x, 0, G.SCAN.z + 1.9); { const c = new Molde(); for (const x of [-8, 8]) { c.caixa(x + 3.4, 0, 0, 1.3, 2.6, 2.4, "#eceeea", MAT.METAL); c.viga([x - 2.6, 1, -2], [x + 2.6, 1, -2], 0.1, 0.12, "#e23a24"); } c.caixa(0, 5, 0, 24, 0.6, 9, "#e4e8e6", MAT.METAL); for (const x of [-11.4, 0, 11.4]) c.viga([x, 0, 0], [x, 5, 0], 0.35, 0.35, "#8b9297"); um(c, G.SAIDA.x, 0, G.SAIDA.z); }
    // Itaparica e ilhas no horizonte
    const it = new Molde(1024); for (const [x0, x1, z, h, s] of [[-9000, 9500, -13200, 62, 4], [10200, 14500, -11800, 48, 9], [-3500, 2500, -14800, 95, 14]]) { const n = 90, H = (i) => { const u = i / n; return h * Math.min(1, u * 9, (1 - u) * 9) * (0.45 + 0.3 * Math.sin(u * 11 + s) + 0.18 * Math.sin(u * 31 + s * 2) + 0.1 * Math.sin(u * 77)); }; for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; it.quad([a, -3, z], [b, -3, z], [b, Math.max(2, H(i + 1)), z - 500], [a, Math.max(2, H(i)), z - 500], [62, 84, 52], MAT.FOSCO, [0, 0.7, 0.7]); } } this.pecas.push(M.peca(it, { uma: true, som: false }));
  }

  // ---------- luz da noite ----------
  iluminacao() {
    const M = this.M, W = 1300, H = 650, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; g.setTransform(0.5, 0, 0, 0.5, 450, 80);
    const poca = (x, z, r, c, f) => { const q = g.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, `rgba(${c},${f})`); q.addColorStop(0.35, `rgba(${c},${f * 0.55})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, z - r, 2 * r, 2 * r); }, F = "255,0,0", S = "0,255,0";
    const MASTROS = [[30, 94], [122, 94], [217, 98], [352, 50], [20, 146], [170, 94], [198, 152], [6, 195], [100, 195], [-18, 236], [70, 268], [220, 131], [310, 116.3], [373, 98], [320, 151.1], [410, 150], [330, 217.5], [405, 218], [470, 250], [500, 288], [585, 288], [662, 290], [585, 364], [520, 420], [640, 420], [262, 300], [212, 330], [132, 330], [350, 400], [-60, 150], [-110, 215]];
    for (const [x, z] of MASTROS) { poca(x, z, 95, F, 0.62); this.luzes.push([x, 29.4, z, 6.5, 5, 4.7, 4, 0]); } for (let x = 20; x < 780; x += 38) { poca(x, 18, 46, F, 0.42); poca(x, -22, 58, F, 0.30); }
    const m = M.peca(MODELOS.mastro(30), { max: MASTROS.length }); M.poe(m, MASTROS.flatMap(([x, z]) => [x, 0, z, 0, 1, 1, 1, 0, 1, 1, 1, 0])); this.pecas.push(m);
    const ps = []; const r = sorteador(8); for (const { c: [w], p } of this.D.ruas) { if (w < 60) continue; const passo = w >= 100 ? 34 : 46; let resto = r() * passo; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = resto; for (; s < L; s += passo) { const u = s / L, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, o = w / 20 + 1, x = a[0] + (b[0] - a[0]) * u + nx * o, z = a[1] + (b[1] - a[1]) * u + nz * o; if (x > -20 && x < 400 && z < 262) continue; const y = this.alt(x, z), d = Math.hypot(x - 300, z - 200); if (d > 1500 && r() < 0.55) continue; if (x > -900 && x < 1700 && z < 1140) poca(x, z, 26, S, 0.5); this.luzes.push([x, y + 9, z, d > 1200 ? 4.2 : 2.6, 2.6, 1.35, 0.5, 0]); if (d < 1100) ps.push([x, y, z, Math.atan2(nz, nx) + Math.PI / 2, 1, 1, 1, 0, 1, 1, 1, 0]); } resto = s - L; } }
    const po = M.peca(MODELOS.poste(), { max: ps.length, som: false }); M.poe(po, ps.flat()); this.pecas.push(po); M.texs.pocas = M.textura({ fonte: cv });
    this.D.farois.forEach(([x, z], i) => this.luzes.push([x, 10.6, z, 9, i % 2 ? 8 : 0.4, i % 2 ? 0.5 : 7, i % 2 ? 0.3 : 1.5, 1]));
  }
}
const LETREIROS = [["BAÍA LINE", "700 #px Arial"], ["ATLÂNTICA", "italic 700 #px Georgia"], ["MARÉ SUL", "700 #px Verdana"], ["ITAPARICA", "900 #px Arial"], ["DENDÊ", "700 #px Georgia"], ["RECÔNCAVO", "700 #px Arial Narrow, Arial"], ["KIRIMURÊ", "700 #px Trebuchet MS, Arial"], ["CABOTA", "900 #px Verdana"], ["BAÍA AURORA", "700 #px Arial"], ["MARÉ DE MARÇO", "700 #px Arial"], ["VENTO NORDESTE", "700 #px Arial"], ["ILHA DOS FRADES", "700 #px Arial"], ["COSTA DO DENDÊ", "700 #px Arial"], ["RIO PARAGUAÇU", "700 #px Arial"], ["ALTO MAR", "700 #px Arial"], ["SALVADOR", "700 #px Arial"]];
