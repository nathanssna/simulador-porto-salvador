// Simulação do Tecon Salvador sobre o traçado real do terminal.
// Só a lógica: nada de tela aqui. cena.js lê este estado e desenha.
// Unidades: metros e segundos. x corre ao longo do cais (sul -> norte), z entra em terra, y é altura.
// Origem: canto sul do cais Água de Meninos. Cada caixa da simulação é um contêiner de 40 pés (2 TEU).

const G = {
  ROWS: 6, TIERS: 5, BL: 12.8, RW: 2.9, CH: 2.6,
  BAYCAP: 26,                          // 26 de 30: sobra espaço para remoções dentro da baia
  LANE_U: 13, LANE_L: 21, QUAY: 17,    // faixa de descarga e de embarque sob o portêiner (entre os trilhos)
  TRILHO: [3, 33], ALTO: 33,           // trilhos do portêiner e altura de viagem da carga
  DECK: 9.5,                           // altura da base dos contêineres no convés
  BERCOS: [
    { nome: "Água de Meninos", x: 190, x0: 0, x1: 375, port: [70, 190, 310] },
    { nome: "Santa Dulce dos Pobres", x: 566, x0: 360, x1: 785, port: [470, 580, 690] },
  ],
  GATE: { z: 207, lanes: [433.4, 438.6, 426.9, 444.6, 450.4, 421.6] },
  SAIDA: { x: 194, z: 240, lanes: [185.8, 191.9, 199.5] },
  SCAN: { x: 62, z: 262 },
  CONF: 40 * 60,                       // conferência, lacre e amarração na saída (calibrado para o ciclo público de 26 min)
  DEADLINE: 12 * 3600, ABERTURA: 96 * 3600,
  HORA0: 15.2,                         // hora do dia em que a simulação abre
  TRANSB: 0.26, VAZIO: 0.2,            // parte da descarga que segue em outro navio; parte do resto que viaja vazia
  // Pátio de vazios, fora do gate. col: colunas atendidas por cada reach stacker; via: rua dos caminhões; meio: onde a máquina gira
  VAZ: { x0: 518, z0: 314, nx: 10, nz: 5, alto: 5, col: [[0, 3], [6, 9]], via: 352, meio: 338, braco: 6.2, parte: 0.2 },
};

// Movimento de caminhões por hora do dia, sem agendamento: todos querem vir no meio da manhã e no meio da tarde (suposição; a média é 1)
const PROCURA = [0.3, 0.25, 0.2, 0.2, 0.3, 0.5, 0.9, 1.4, 2, 2.3, 2, 1.4, 1, 1.3, 2, 2.2, 1.7, 1.2, 0.8, 0.6, 0.5, 0.4, 0.3, 0.25];
const SAI_VAZIO = [[652, 352], [652, 462], [668, 482], [746, 480.5], [831, 477.5], [890, 474.5]];
// Quadras do pátio, encaixadas entre as vias reais. lado 1: faixa do caminhão do lado de terra; -1: do lado do mar.
const QUADRAS = [
  { nome: "A1", x0: 121, n: 7, z0: 36.5, lado: 1, uso: "exp" },
  { nome: "A2", x0: 236, n: 8, z0: 36.5, lado: 1, uso: "exp" },
  { nome: "B1", x0: 28, n: 7, z0: 89.5, lado: -1, uso: "reefer" },
  { nome: "B2", x0: 137, n: 4, z0: 89.5, lado: -1, uso: "reefer" },
  { nome: "C", x0: 28, n: 12, z0: 98.5, lado: 1, uso: "exp" },
  { nome: "D", x0: 22, n: 12, z0: 131.5, lado: 1, uso: "imp" },
  { nome: "E", x0: 5, n: 12, z0: 163.5, lado: 1, uso: "imp" },
  { nome: "F", x0: -8, n: 11, z0: 198.5, lado: 1, uso: "imp" },
  { nome: "G", x0: 240, n: 10, z0: 84.5, lado: 1, uso: "exp" },
  { nome: "H", x0: 240, n: 11, z0: 120.5, lado: 1, uso: "exp" },
  { nome: "I", x0: 240, n: 12, z0: 153.5, lado: 1, uso: "imp" },
  { nome: "J", x0: 254, n: 10, z0: 184.5, lado: 1, uso: "imp" },
];
const REFORCO = [4, 5, 10, 6, 9, 7, 8, 11, 1, 0, 2];        // ordem em que as quadras ganham o segundo RTG

// macia() troca cada quina por uma curva que usa até 45 m de cada lado, para a rua correr sem quebra. A pintura e os caminhões usam a mesma linha
function macia(p, corte = 45) {
  const o = [p[0]], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], u = d(a, b), v = d(b, c), r = Math.min(corte, u * (i > 1 ? 0.5 : 0.9), v * (i < p.length - 2 ? 0.5 : 0.9));
    for (let k = 0; k <= 10; k++) { const t = k / 10, s = 1 - t; o.push([0, 1].map((e) => s * s * (b[e] + (a[e] - b[e]) * r / u) + 2 * s * t * b[e] + t * t * (b[e] + (c[e] - b[e]) * r / v))); }
  }
  o.push(p[p.length - 1]); return o;
}
// Ruas internas: cada rua é uma linha contínua, dada por poucos pontos e arredondada por macia(). A pintura e os veículos usam a mesma linha.
// Elas ficam onde o mapa mostra vias, mas curvas, sentidos e cruzamentos são suposição do projeto.
// nos: cruzamentos por onde a rua passa, na ordem [nome, x, z aproximados]. dupla: trecho de mão dupla, de um nó a outro. O resto é mão única, nessa ordem.
const RUAS = [
  { p: [[10, 63], [356, 63]], nos: [["s0", 10, 63], ["e0", 221, 63], ["n0", 356, 63]] },                                          // volta para leste
  { p: [[356, 17], [7, 17], [9, 62], [21, 104], [8, 142], [-41, 262], [186, 262]], corte: 38, nos: [["a8", 356, 17], ["a5", 30, 17], ["a6", 9, 28.5], ["s0", 10, 63], ["s2", 17, 125], ["s3", 2, 158], ["s4", -13, 190], ["s5", -27, 225], ["s7", -16, 261], ["c3", 186, 262]], dupla: ["s0", "s5"] }, // cais e avenida oeste
  { p: [[221, 63], [212, 88], [187, 150], [185, 196], [185, 225]], nos: [["e0", 221, 63], ["e2", 198, 122], ["e3", 187, 158], ["e4", 185, 190], ["c2", 185, 207], ["e5", 185, 225]], dupla: ["e0", "e4"], mao: 2.2 }, // avenida central
  { p: [[356, 63], [377, 63], [384, 103], [401, 148], [404, 211], [340, 211], [249, 211], [237, 190], [231.2, 170], [231, 105], [221, 63]], corte: 32, nos: [["n0", 356, 63], ["n1", 386, 111], ["n2", 399, 147], ["n3", 403, 180], ["j1", 243, 203], ["w3", 232, 180], ["w2", 231, 147], ["w1", 231, 111], ["e0", 221, 63]], dupla: ["n1", "n3"] }, // avenida leste, que vira a rua da J e volta para o norte
  { p: [[386, 111], [229, 111], [202, 125], [17, 125]], nos: [["n1", 386, 111], ["w1", 231, 111], ["e2", 198, 122], ["s2", 17, 125]] }, // rua da G, que segue até a da C
  { p: [[399, 147], [231, 147]], nos: [["n2", 399, 147], ["w2", 231, 147]] },
  { p: [[452, 180], [231, 180]], nos: [["g", 452, 180], ["n3", 403, 180], ["w3", 232, 180]] },                                       // gate e rua da I
  { p: [[187, 158], [2, 158]], nos: [["e3", 187, 158], ["s3", 2, 158]] },
  { p: [[-13, 190], [185, 190]], nos: [["s4", -13, 190], ["e4", 185, 190]] },
  { p: [[185, 225], [-27, 225]], nos: [["e5", 185, 225], ["s5", -27, 225]] },
  { p: [[356, 63], [375, 63], [375, 17], [356, 17]], corte: 19, nos: [["n0", 356, 63], ["m1", 375, 45], ["a8", 356, 17]] }, // entrada do cais
  { p: [[375, 45], [375, 28.5], [340, 28.5], [9, 28.5]], corte: 15, nos: [["m1", 375, 45], ["a6", 9, 28.5]] },                        // via de trás do cais, com as vagas dos tratores
  { p: [[375, 45], [375, 28.5], [415, 28.5], [738, 28.5], [752, 33], [778, 33], [778, 8], [752, 8], [738, 17], [500, 17], [356, 17]], corte: 15, nos: [["m1", 375, 45], ["q0", 728, 17], ["a8", 356, 17]] }, // berço norte
];
const NOS = {}, VIAS = [];                                    // cruzamentos { nome: [x, z] } e trechos [de, até, 1 = mão única, pontos da curva, distância do veículo à direita do eixo]
{
  const pe = (q, l) => { let m = null; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))), p = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!m || d < m.d - 1e-9) m = { d, p, k: i - 1 + t }; } return m; };
  for (const r of RUAS) r.linha = macia(r.p, r.corte);
  for (const r of RUAS) for (const [n, x, z] of r.nos) {      // o nó é o ponto comum às ruas que passam por ele
    if (NOS[n]) continue; const ponta = (o) => o.nos[0][0] === n || o.nos.at(-1)[0] === n, l = RUAS.filter((o) => o.nos.some((k) => k[0] === n)).sort((a, b) => ponta(b) - ponta(a)).map((o) => o.linha); let q = [x, z]; for (let i = 0; i < 60; i++) for (const c of l) q = pe(q, c).p; NOS[n] = q; // a rua que acaba ali se ajusta à que passa direto
  }
  for (const r of RUAS) {
    const k = r.nos.map(([n]) => pe(NOS[n], r.linha).k), nome = r.nos.map((n) => n[0]), [d0, d1] = r.dupla ? r.dupla.map((n) => nome.indexOf(n)) : [9, 0];
    for (let i = 1; i < k.length; i++) VIAS.push([nome[i - 1], nome[i], i > d0 && i <= d1 ? 0 : 1, r.linha.filter((q, j) => j > k[i - 1] && j < k[i] && [NOS[nome[i - 1]], NOS[nome[i]]].every((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 2.5)), r.mao || 0]);
  }
}
// faixa do caminhão de cada quadra: corre no sentido da rua ao lado, de um cruzamento a outro. B1 e B2 ficam na mesma faixa
const FAIXAS = { A1: ["s0", "e0"], A2: ["e0", "n0"], B1: ["s0", "e0"], B2: ["s0", "e0"], C: ["e2", "s2"], D: ["e3", "s3"], E: ["s4", "e4"], F: ["e5", "s5"], G: ["n1", "w1"], H: ["n2", "w2"], I: ["n3", "w3"], J: ["n3", "j1"] };

// Caminho externo real: Via Expressa -> Água de Meninos -> Rua Júlio Paixão -> gate, e a volta pela Av. Eng. Oscar Pontes
const CHEGA = macia([[602, 987], [626, 1044], [596, 1057], [487, 1033], [373, 995], [291, 966], [280, 915], [295, 800], [299, 758], [330, 675], [371, 637], [461, 594], [585, 566], [566, 497], [500, 492], [464, 486], [460, 440], [466, 392], [499, 350], [474, 298], [447, 232]]);
const VOLTA = macia([[186, 262], [254, 262], [313, 276], [340, 310], [348, 355], [371, 404], [397, 462], [372, 476], [138, 420], [75, 402], [-22, 346], [-50, 385], [-90, 490], [-48, 526], [73, 532], [144, 562], [216, 601], [153, 645], [9, 730], [-61, 771], [-100, 783], [-205, 807], [-228, 822], [-276, 875]]);


const PADRAO = { intervalo: 18.5, agendado: true, portPorNavio: 3, tratores: 40, rtgs: 16, caminhoes: 35, gates: 3, estrategia: "separar" };

function sorteador(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- geometria de caminhos ----------
const RUA = 2.5;                                             // do eixo da rua de mão dupla ao meio da faixa da direita
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
class Malha {                                                 // menor caminho sem meia-volta: o custo é por trecho de rua, não por esquina
  constructor() {
    this.ar = []; this.de = {}; this.par = {}; for (const k in NOS) this.de[k] = [];
    const un = (a, b) => { const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const junta = (l) => l.flatMap((q, i) => { if (!i) return []; const p = l[i - 1], n = Math.ceil(dist(p, q) / 6); return Array.from({ length: n }, (_, k) => [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n]); }).slice(0, -1); // retas com um ponto a cada 6 m
    const poe = (a, b, f, o) => { f = junta([NOS[a], ...f, NOS[b]]); const l = [NOS[a], ...f, NOS[b]]; let d = 0; for (let i = 1; i < l.length; i++) d += dist(l[i], l[i - 1]); const e = { a, b, d, f, o, u: un(l[0], l[1]), w: un(l.at(-2), l.at(-1)), i: this.ar.length }; this.ar.push(e); this.de[a].push(e); this.par[a + ">" + b] = e; }; // u e w: rumo na entrada e na saída do trecho
    for (const [a, b, unica, f, mao] of VIAS) { poe(a, b, f, unica ? mao : RUA); if (!unica) poe(b, a, [...f].reverse(), RUA); }
    this.tab = [];
  }
  vira(u, w) { const c = u[0] * w[0] + u[1] * w[1]; return c < -0.64 ? null : (1 - c) * 7; } // null: curva fechada demais para a carreta
  daqui(e) {
    if (this.tab[e.i]) return this.tab[e.i];
    const d = [], ant = [], ab = new Set([e]); d[e.i] = 0;
    while (ab.size) {
      let m = null; for (const x of ab) if (!m || d[x.i] < d[m.i]) m = x;
      ab.delete(m);
      for (const x of this.de[m.b]) { const v = this.vira(m.w, x.u); if (v == null) continue; const k = d[m.i] + x.d + v; if (k < (d[x.i] ?? 1e9)) { d[x.i] = k; ant[x.i] = m; ab.add(x); } }
    }
    return (this.tab[e.i] = { d, ant });
  }
  // de p até f passando pelas esquinas: sai = primeiras possíveis, ent = últimas possíveis. Devolve os nomes das esquinas.
  rota(p, sai, ent, f) {
    let m = null, custo = 1e9;
    const un = (a, b) => { const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (const a of sai) {
      const u = un(p, NOS[a]), d0 = dist(p, NOS[a]);
      if (ent.includes(a)) { const v = this.vira(u, un(NOS[a], f)); if (v != null && d0 + v + dist(NOS[a], f) < custo) { custo = d0 + v + dist(NOS[a], f); m = [a]; } }
      for (const e of this.de[a]) {
        const v = this.vira(u, e.u); if (v == null) continue; const T = this.daqui(e);
        for (const x of this.ar) if (ent.includes(x.b) && T.d[x.i] != null) {
          const w = this.vira(x.w, un(NOS[x.b], f)); if (w == null) continue;
          const k = d0 + v + e.d + T.d[x.i] + w + dist(NOS[x.b], f); if (k < custo) { custo = k; const nos = [x.b]; let y = x; while (y) { nos.unshift(y.a); y = y === e ? null : T.ant[y.i]; } m = nos; }
        }
      }
    }
    this.custo = custo; return m;
  }
  mao(a, b) { return this.par[a + ">" + b]?.o ?? 0; }          // quanto o veículo anda à direita do eixo naquele trecho
  forma(a, b) { const e = this.par[a + ">" + b]; return e ? e.f.map((c) => ({ c, o: e.o, k: 1 })) : []; }
  // pontos da viagem por essas esquinas, com as curvas de cada rua. pula e tira: sem a primeira ou a última esquina
  // ant e prox: de onde se vem e para onde se vai além dessas esquinas
  linha(nos, pula, tira, ant, prox) {
    return nos.flatMap((n, i) => { const b = nos[i + 1] ?? prox; return [...((!i && pula) || (i === nos.length - 1 && tira) ? [] : [{ c: NOS[n], o: this.mao(n, b), no: n, q: this.quina(nos[i - 1] ?? ant, n, b) }]), ...this.forma(n, nos[i + 1])]; });
  }
  // na mão única o veículo anda no meio; passa para a direita aos poucos, antes de chegar ao trecho de mão dupla, e volta depois de sair dele
  abre(L) {
    const f = (i, k) => { L[i].o = Math.max(L[i].o, L[k].o - 0.13 * dist(L[i].c, L[k].c)); };
    for (let i = 1; i < L.length; i++) if (!L[i].q) f(i, i - 1); for (let i = L.length - 2; i >= 0; i--) if (!L[i + 1].q) f(i, i + 1);
    return L;
  }
  quina(a, n, b) { const e = this.par[a + ">" + n], f = this.par[n + ">" + b]; return !!e && !!f && e.w[0] * f.u[0] + e.w[1] * f.u[1] < 0.93; }
  // até onde, antes da esquina, a pista que chega já está em cima de outra: ali um veículo parado atrapalha
  junto(a, n) {
    const e = this.par[a + ">" + n]; if (!e) return Math.max(...this.ar.filter((k) => k.b === n).map((k) => this.junto(k.a, n))); if (e.j) return e.j;
    const eixo = (k) => { const l = [NOS[k.a], ...k.f, NOS[k.b]]; return l.map((q, i) => { const p = l[Math.max(0, i - 1)], r = l[Math.min(l.length - 1, i + 1)], d = dist(p, r) || 1; return [q[0] - (r[1] - p[1]) / d * k.o, q[1] + (r[0] - p[0]) / d * k.o]; }); };
    const meu = eixo(e).reverse(), outros = this.ar.filter((k) => k !== e && k.b === n && k.a !== a).map(eixo); let s = 0, j = 7;
    for (const d of QUADRAS) { const [v, f] = FAIXAS[d.nome]; if (v !== n && f !== n) continue; const q = this.esquina(n, d.z0 + d.lado * 20), l = Math.sign(NOS[f][0] - NOS[v][0]) * (v === n ? 30 : -30); outros.push([q, [q[0] + l, q[1]], 4.6]); } // boca da faixa do caminhão
    for (let i = 1; i < meu.length && s < 26; i++) { s += dist(meu[i], meu[i - 1]); if (outros.some((l) => l.some((q, k) => k && q.length && this.reta(meu[i], l[k - 1], q) < (l[2] === 4.6 ? 4.6 : 3.8)))) j = s + 2; }
    return (e.j = j);
  }
  reta(p, a, b) { const x = b[0] - a[0], z = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1))); return Math.hypot(a[0] + x * t - p[0], a[1] + z * t - p[1]); }
  // onde a avenida que passa pela esquina n cruza a faixa que corre em z
  esquina(n, z) {
    let m = null; for (const e of this.ar) if (e.a === n || e.b === n) { const l = [NOS[e.a], ...e.f, NOS[e.b]]; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]]; if ((a[1] - z) * (b[1] - z) <= 0 && Math.abs(a[1] - b[1]) > 0.01) { const x = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); if (Math.abs(x - NOS[n][0]) < 14 && (m == null || Math.abs(x - NOS[n][0]) < Math.abs(m - NOS[n][0]))) m = x; } } }
    return [m ?? NOS[n][0], z];
  }
}
// Linha do veículo a partir de pontos { c: [x, z], o: afastamento do trecho seguinte à direita, f: "a"|"d" prende o ponto ao trecho de antes ou de depois }
const ABRE = { w3: 3.5 };                                                                                     // esquinas em que a carreta precisa abrir a curva, em metros
function tracado(E, raio = 11) {
  E = E.filter((e, i) => !i || dist(e.c, E[i - 1].c) > 0.4 || (E[i - 1].f = E[i - 1].f || e.f, false));
  // perto de uma esquina os pontos da curva da rua saem, para a conversão caber
  const rumo = (i, j) => Math.atan2(E[j].c[1] - E[i].c[1], E[j].c[0] - E[i].c[0]);
  const vira = E.filter((e, i) => i && i < E.length - 1 && !e.k && !e.f && Math.abs(giro(rumo(i - 1, i), rumo(i, i + 1))) > 0.35); if (vira.length) E = E.filter((e) => !e.k || !vira.some((q) => dist(q.c, e.c) < (ABRE[q.no] ? 18 : 14)));
  const n = E.length, U = [], O = E.map((e) => e.o || 0), P = [], idx = [0]; for (let i = 0; i < n - 1; i++) { const l = dist(E[i].c, E[i + 1].c); U.push([(E[i + 1].c[0] - E[i].c[0]) / l, (E[i + 1].c[1] - E[i].c[1]) / l]); }
  const lado = (c, u, o) => [c[0] - u[1] * o, c[1] + u[0] * o];
  for (let i = 0; i < n; i++) {
    const c = E[i].c; if (i === 0 || E[i].f === "d") { P.push(lado(c, U[i], O[i])); continue; } if (i === n - 1 || E[i].f === "a") { P.push(lado(c, U[i - 1], O[i - 1])); continue; }
    const u = U[i - 1], w = U[i], a = O[i - 1], b = O[i], x = u[0] * w[1] - u[1] * w[0], d = u[0] * w[0] + u[1] * w[1];
    if ((Math.abs(x) < 0.5 || E[i].k) && d > 0) { P.push(lado(c, w, (a + b) / 2)); continue; }
    const t = Math.max(-7, Math.min(7, -(b - a * d) / x)), q = lado(c, u, a); P.push([q[0] + u[0] * t, q[1] + u[1] * t]);
  }
  const out = [P[0]];
  let cur = P[0];
  for (let i = 1; i < n - 1; i++) {
    let a = cur, b = P[i], c = P[i + 1], volta = null; const w = ABRE[E[i].no], x = U[i - 1][0] * U[i][1] - U[i - 1][1] * U[i][0];
    if (w && x > 0.6 && dist(b, c) > 12) { b = [b[0] + U[i - 1][0] * w, b[1] + U[i - 1][1] * w]; volta = [P[i][0] + U[i][0] * 15, P[i][1] + U[i][1] * 15]; c = volta; } // conversão à direita: abre a curva antes de virar
    cur = volta || b; const fecha = () => { if (volta) out.push(volta); };
    const u = dist(a, b), v = dist(b, c), lim = (o, d) => (o.k ? Math.max(d * 0.48, d - 2.1) : d * 0.48), r = E[i].k ? Math.min(2, u * 0.3, v * 0.3) : Math.min(E[i].r || raio, lim(E[i - 1], u), lim(E[i + 1], v));
    if (r < 0.2) { out.push(b); idx.push(out.length - 1); fecha(); continue; }
    const A = [b[0] + (a[0] - b[0]) * r / u, b[1] + (a[1] - b[1]) * r / u], C = [b[0] + (c[0] - b[0]) * r / v, b[1] + (c[1] - b[1]) * r / v];
    const ux = (b[0] - a[0]) / u, uz = (b[1] - a[1]) / u, g = giro(Math.atan2(uz, ux), Math.atan2(c[1] - b[1], c[0] - b[0])), R = r / Math.tan(Math.abs(g) / 2 || 1), l = Math.sign(g), N = Math.max(2, Math.ceil(Math.abs(g) / 0.13) + 1 & ~1); // arco de círculo
    if (Math.abs(g) < 0.02) { out.push(b); idx.push(out.length - 1); fecha(); continue; }
    for (let k = 0; k <= N; k++) { const t = Math.abs(g) * k / N, p = R * Math.sin(t), q = R * (1 - Math.cos(t)) * l; out.push(k === N ? C : [A[0] + ux * p - uz * q, A[1] + uz * p + ux * q]); if (k === N / 2) idx.push(out.length - 1); }
    fecha();
  }
  out.push(P[n - 1]); idx.push(out.length - 1); return { pts: out, idx, E };
}
// Corpos vistos de cima: carreta e cavalo são dois retângulos [x, z, cos, sen, meio comprimento, meia largura]
const separa = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], c = Math.abs(a[2] * b[2] + a[3] * b[3]), s = Math.abs(a[2] * b[3] - a[3] * b[2]);
  return Math.abs(dx * a[2] + dz * a[3]) > a[4] + b[4] * c + b[5] * s || Math.abs(dz * a[2] - dx * a[3]) > a[5] + b[4] * s + b[5] * c || Math.abs(dx * b[2] + dz * b[3]) > b[4] + a[4] * c + a[5] * s || Math.abs(dz * b[2] - dx * b[3]) > b[5] + a[4] * s + a[5] * c; };
// todo veículo nasce com os mesmos campos, na mesma ordem: a simulação roda bem mais rápido assim
const VEIC = { tipo: "", id: 0, est: "", x: 0, z: 0, h: 0, hc: 0, s: 0, alvoS: 0, rs: 0, vel: 5.5, presa: 0, cede: 0, cedeu: -1e9, tr: null, corpo: null, rp: [], cx: null, cxC: null, cxR: 0, cxN: 0, esq: [], ents: null, ini: null, raio: undefined, bloq: null, trava: null, clama: null, fura: null, fim: null, pede: null, oc: null, trav: null, vez: null, volta: null, leva: null, nos: null, sPi: 0, sNo: 0, caminho: null, k: 0, em: null, dest: null, op: null, cais: null, pronto: false, cor: 0, ocioso: 0, eletrico: false, d: 0, vg: -1, noScan: false };
const batem = (p, o) => { const dx = p.x - o.x, dz = p.z - o.z; return dx * dx + dz * dz < 420 && !(separa(p.t, o.t) && separa(p.t, o.v) && separa(p.v, o.t) && separa(p.v, o.v)); };
class Rota {                                                  // linha medida; continua reta antes do começo e depois do fim
  constructor(p) { this.p = [p[0]]; this.vai = [0]; for (let i = 1; i < p.length; i++) { if (dist(p[i], this.p.at(-1)) > 0.02) this.p.push(p[i]); this.vai.push(this.p.length - 1); } if (this.p.length < 2) this.p.push([this.p[0][0] + 1, this.p[0][1]]); this.s = [0]; for (let i = 1; i < this.p.length; i++) this.s.push(this.s[i - 1] + dist(this.p[i], this.p[i - 1])); this.L = this.s.at(-1); this.i = 0; }
  static com(pre, E, raio) { const t = tracado(E, raio), R = new Rota([...pre, ...t.pts]); R.de = new Map(t.E.map((e, i) => [e, R.s[R.vai[pre.length + t.idx[i]]]])); return R; } // de: em que metro da linha cai cada ponto dado
  acha(s) { const S = this.s, n = S.length - 2; let i = this.i; while (i > 0 && S[i] > s) i--; while (i < n && S[i + 1] < s) i++; return (this.i = i); }
  em(s) { const i = this.acha(s), a = this.p[i], b = this.p[i + 1], k = (s - this.s[i]) / (this.s[i + 1] - this.s[i]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
  perto(q, s0, f = 7) { let m = s0, d = 1e9; for (let s = s0 - f; s <= s0 + f; s += 0.25) { const e = dist(this.em(s), q); if (e < d) { d = e; m = s; } } return m; }
}
// Mão direita: desloca a linha do eixo e arredonda as curvas
function asfalta(pts, mao = 1.9, raio = 9) {
  const p = pts.filter((q, i) => !i || dist(q, pts[i - 1]) > 0.6); if (p.length < 2) return p.map((q) => [...q]);
  const n = p.slice(1).map((q, i) => { const d = dist(q, p[i]); return [-(q[1] - p[i][1]) / d, (q[0] - p[i][0]) / d]; });
  const o = p.map((q, i) => {
    const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)]; let x = a[0] + b[0], z = a[1] + b[1]; const l = Math.hypot(x, z);
    if (l < 0.35) { x = b[0]; z = b[1]; } else { const k = Math.min(1.6, 2 / l) / l; x *= k; z *= k; }
    return [q[0] + x * mao, q[1] + z * mao];
  });
  const out = [o[0]];
  for (let i = 1; i < o.length - 1; i++) {
    const a = o[i - 1], b = o[i], c = o[i + 1], u = dist(a, b), v = dist(b, c), r = Math.min(raio, u * 0.48, v * 0.48);
    const A = [b[0] + (a[0] - b[0]) * r / u, b[1] + (a[1] - b[1]) * r / u], C = [b[0] + (c[0] - b[0]) * r / v, b[1] + (c[1] - b[1]) * r / v];
    for (let k = 0; k <= 5; k++) { const t = k / 5, s = 1 - t; out.push([s * s * A[0] + 2 * s * t * b[0] + t * t * C[0], s * s * A[1] + 2 * s * t * b[1] + t * t * C[1]]); }
  }
  out.push(o[o.length - 1]); return out;
}
class Trilha {                                                // linha medida por comprimento, para a fila de fora e para os navios
  constructor(p) { this.p = p; this.s = [0]; for (let i = 1; i < p.length; i++) this.s.push(this.s[i - 1] + dist(p[i], p[i - 1])); this.L = this.s[p.length - 1]; }
  em(s) {
    s = Math.max(0, Math.min(this.L - 0.001, s)); let a = 0, b = this.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; this.s[m] <= s ? (a = m) : (b = m); }
    const p = this.p[a], q = this.p[a + 1], k = (s - this.s[a]) / (this.s[a + 1] - this.s[a] || 1); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  }
  rumo(s, d = 6) { const a = this.em(s - d), b = this.em(s + d); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
}
function curva(pts, n = 24) {                                 // Catmull-Rom
  const o = []; for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); o.push([f(0), f(1)]); }
  }
  o.push(pts[pts.length - 1]); return new Trilha(o);
}
const giro = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const FILA = new Rota(asfalta(CHEGA.filter((q) => q[1] > 260), 1.9, 14)), MALHA = new Malha(), CRUZA = new Set(Object.keys(NOS).filter((k) => new Set(VIAS.flatMap(([a, b]) => (a === k ? [b] : b === k ? [a] : []))).size > 2 || Object.values(FAIXAS).some((f) => f.includes(k)))), MED = { reto: 7, fila: 22, entra: 26 }, MED_RTG = { reto: 13, fila: 27, entra: 32 };

// onde o caminhão de vazio sai da fila, em metros até o gate: na subida, antes da curva
const D_VAZIO = (() => { let m = 0, d = 1e9; for (let s = 0; s < FILA.L; s += 0.5) { const k = dist(FILA.em(s), [476, 378]); if (k < d) { d = k; m = s; } } return FILA.L - m; })();
// As duas voltas fechadas do norte do pátio, em caixas [x0, x1, z0, z1]. Se uma enche, todos esperam todos: o último a chegar aguarda fora dela
MALHA.par["s7>c3"].o = 1.9;   // na z=262 todos andam pelo meio do pórtico do scanner, 1,9 m à direita do eixo
const VOLTAS = [
  { max: 13, cx: [[217, 376, 59.5, 66.5], [352, 392, 59.5, 115], [227, 392, 107.5, 114.5], [217, 235, 59.5, 114]] },
  { max: 16, cx: [[6, 224, 59.5, 66.5], [194, 224, 59.5, 128], [14, 200, 121.5, 128.5], [5, 21, 59.5, 128]] },
];
const naVolta = (r, p) => r.cx.some((c) => p[0] > c[0] && p[0] < c[1] && p[1] > c[2] && p[1] < c[3]);
// Estacionamento dos tratores: entram por trás e saem de frente. 18 vagas entre a via do cais e a B1, as outras atrás da F, com um vão onde o scanner impede a manobra
const VAGAS_TT = 60;
function vagaTT(i) {
  if (i < 18) return { x: 20.4 + i * 4.3, z: 42.75, passo: 4.3, f: 1, zt: 28.5, re: 8, rs: 9, ent: ["m1", "a6"], rua: { zr: 63, sobe: "s0" }, sai: ["e0"] };
  return { x: i < 34 ? -3.6 + (i - 18) * 4 : 79 + (i - 34) * 4, z: 245.75, passo: 4, f: -1, zt: 262, re: 8, rs: 7, ent: ["s7", "c3"], rua: { zr: 225, sobe: "e5" }, sai: ["s5"] };
}
class Terminal {
  constructor(p = {}, seed = 7) {
    this.P = { ...PADRAO, ...p };
    this.rnd = sorteador(seed);
    this.t = -2.5 * 3600;
    this.nid = 0;
    this.cont = new Set();
    this.sujos = new Set();            // contêineres que mudaram de lugar desde o último desenho
    this.sairam = [];                  // contêineres que deixaram o terminal
    this.navios = [];
    this.movs = []; this.ciclos = []; this.esperas = [];
    this.saidasPatio = 0; this.remocoes = 0; this.hist = [];
    this.gateParado = 0; this.serie = []; this.proxAmostra = 0;
    this.criaPatio(); this.criaGuindastes(); this.criaVeiculos();
    this.proxNavio = this.t + 900; this.nNavio = 0;
    this.agenda(); this.enche();
    this.proxCam = this.t;
    while (this.t < 0) this.passo(1);
  }

  // ---------- montagem ----------
  criaPatio() {
    this.quadras = QUADRAS.map((d, id) => {
      const s = d.lado, q = { ...d, id, reefer: d.uso === "reefer", zs: d.z0 + s * 20, zb: d.z0 + s * 26.5, zc: d.z0 + s * 9, baias: [] };
      const [v, e] = FAIXAS[d.nome];
      for (let b = 0; b < d.n; b++) { const x = d.x0 + G.BL * (b + 0.5); q.baias.push({ q, b, x, pilhas: Array.from({ length: G.ROWS }, () => []), n: 0, res: 0, tag: null }); }
      // faixa do caminhão: mão única, no mesmo sentido do lado da rua que encosta nela
      q.pista = { q, med: MED_RTG, z: q.zs, zr: q.zb, d: Math.sign(NOS[e][0] - NOS[v][0]), sobe: v, desce: e, oc: [] };
      return q;
    });
    this.quadras.forEach((q, i, l) => { q.pista = l.find((o) => o.pista.z === q.pista.z && o.pista.sobe === q.pista.sobe).pista; });
    const cais = (z, k) => ({ med: MED, z, zr: G.QUAY, d: -1, sobe: k ? "q0" : "a8", desce: k ? "a8" : "a5", oc: [] }); this.cais = G.BERCOS.map((b, k) => ({ U: cais(G.LANE_U, k), L: cais(G.LANE_L, k) }));
    this.pistas = [...new Set(this.quadras.map((q) => q.pista)), ...this.cais.flatMap((c) => [c.U, c.L])];
    this.nBaias = this.quadras.reduce((s, q) => s + q.n, 0);
  }
  zFila(q, r) { return q.z0 + q.lado * G.RW * (r + 0.5); }
  criaGuindastes() {
    this.port = [];
    G.BERCOS.forEach((b, k) => b.port.forEach((x) => this.port.push({ tipo: "port", id: this.port.length, berco: k, x, z: 18, y: G.ALTO, lanca: 1, v: { x: 0.75, z: 3.4, y: 1.7 }, prog: [], seg: null, fila: [], tarefas: [], navio: null })));
    this.rtg = [];
    const dois = new Set(REFORCO.slice(0, Math.max(0, this.P.rtgs - QUADRAS.length)));
    this.quadras.forEach((q) => {
      const meio = q.n >> 1, faixas = dois.has(q.id) ? [[0, meio - 1], [meio, q.n - 1]] : [[0, q.n - 1]];
      for (const [lo, hi] of faixas) this.rtg.push({ tipo: "rtg", id: this.rtg.length, q, lo, hi, x: q.baias[(lo + hi) >> 1].x, z: q.zc, y: 16, v: { x: 2, z: 1.2, y: 0.8 }, prog: [], seg: null, fila: [], atual: null });
    });
  }
  criaVeiculos() { this.tt = []; this.cam = []; this.filaGate = []; this.filaScan = []; this.paraScan = 0; this.vagas = []; this.gates = Array(6).fill(null); this.ajustaTT(); }
  ajustaTT() {
    while (this.tt.length < this.P.tratores) {
      const i = this.tt.length, v = { ...VEIC, rp: [], esq: [], tipo: "tt", id: i, eletrico: i < 12, h: Math.PI / 2, vel: 5.5, est: "livre", ocioso: 0, em: { t: "pat" }, caminho: [] };
      const g = vagaTT(v.vg = this.vagaLivre()); v.tr = new Rota([[g.x, g.z - 20 * g.f], [g.x, g.z + 20 * g.f]]); v.tr.tt = true; v.s = v.alvoS = 20; this.pose(v); this.tt.push(v);
    }
    for (let i = this.tt.length - 1; i >= 0 && this.tt.length > this.P.tratores; i--) if (this.tt[i].est === "livre" && !this.tt[i].oc) { this.tt[i].est = "foi"; this.tt.splice(i, 1); }
  }
  // próximos navios, com horário previsto. Longo curso e cabotagem se alternam.
  agenda() {
    while (this.proxNavio < this.t + G.ABERTURA) {
      const longo = this.nNavio % 2 === 0, r = this.rnd;
      const tam = longo ? [300, 334, 366, 294][this.nNavio / 2 % 4 | 0] : [212, 232, 218][this.nNavio % 3];
      this.navios.push({
        id: ++this.nNavio, longo, tam, boca: longo ? (tam > 350 ? 48 : tam > 320 ? 46 : 40) : 32, est: "previsto", eta: this.proxNavio,
        U: Math.round((longo ? 440 : 280) * (0.9 + r() * 0.2)), E: Math.round((longo ? 410 : 262) * (0.9 + r() * 0.2)),
        baias: [], desc: 0, emb: 0, x: -2600, z: -2600, h: 0.3, cor: this.nNavio % 6, mod: longo ? (this.nNavio >> 1) % 4 : 4 + (this.nNavio % 3),
      });
      this.proxNavio += this.nNavio === 1 ? 2.8 * 3600 : this.P.intervalo * 3600 * (0.85 + r() * 0.3);
    }
  }
  carga(frio) { const vazio = this.rnd() < G.VAZIO; return { vazio, reefer: !vazio && this.rnd() < frio }; }
  novoCont(o) {
    const c = { id: ++this.nid, cod: "SSA " + String(100000 + ((this.nid * 7919) % 900000)), reefer: false, tom: (this.rnd() * 9) | 0, etapa: 0, ...o };
    this.cont.add(c); this.sujos.add(c); return c;
  }
  enche() {
    const teto = this.nBaias * G.BAYCAP * 0.8; let usado = 950;        // o pátio nunca começa lotado
    for (const n of this.navios) {
      const falta = n.eta - this.t, f = falta < 24 * 3600 ? 1 : Math.max(0, 1 - (falta - 24 * 3600) / (72 * 3600));
      for (let i = 0; i < Math.round(n.E * f) && usado < teto; i++, usado++) this.poe(this.novoCont({ tipo: "exp", navio: n, ...(this.rnd() < G.TRANSB ? { trb: true } : this.carga(0.2)), etapa: 2 }));
    }
    for (let i = 0; i < 950; i++) this.poe(this.novoCont({ tipo: "imp", navio: null, ...this.carga(0.04), etapa: 3 }));
    this.encheVazios();
  }
  poe(c) {
    const b = this.escolheBaia(c, 400);
    this.empilha(c, b, this.fileiraBaixa(b));
  }

  // ---------- pátio ----------
  altura(b, r) { return b.pilhas[r].length; }
  fileiraBaixa(b, menos = -1, h = b.pilhas.map((p) => p.length)) {
    let m = -1; for (let r = 0; r < G.ROWS; r++) if (r !== menos && h[r] < G.TIERS && (m < 0 || h[r] < h[m])) m = r;
    return m;
  }
  empilha(c, b, r) { b.pilhas[r].push(c); b.n++; c.loc = { t: "patio", b, r }; c.casa = b; this.sujos.add(c); if (b.tag == null) b.tag = this.tag(c); }
  tira(c) { const { b, r } = c.loc; b.pilhas[r].splice(b.pilhas[r].indexOf(c), 1); b.n--; if (!b.n && !b.res) b.tag = null; }
  sobe(c) { return c.tipo === "exp" || !!c.dest; }                // vai embarcar: exportação ou transbordo
  tag(c) { return c.dest ? c.dest.id : c.tipo === "imp" ? "imp" : c.navio.id; }
  acima(c) { if (c.loc.t !== "patio") return []; const p = c.loc.b.pilhas[c.loc.r]; return p.slice(p.indexOf(c) + 1); }

  // Onde guardar: reefer só na quadra com tomada; exportação perto do cais, junto do mesmo navio; importação perto do gate.
  escolheBaia(c, x) {
    const sep = this.P.estrategia === "separar", tag = this.tag(c), sobe = this.sobe(c);
    let melhor = null, nota = 1e9;
    for (let volta = 0; volta < 2 && !melhor; volta++)
      for (const q of this.quadras) {
        if (q.reefer !== !!c.reefer && !(volta && !c.reefer)) continue;
        if (!volta && sep && !c.reefer && sobe !== (q.uso === "exp")) continue;
        const anda = c.loc && c.loc.t !== "patio" && c.loc.t !== "navio"; // só interessa se houver caminho livre agora
        for (const b of q.baias) {
          if (b.n + b.res >= G.BAYCAP) continue;
          let s = this.rnd() * (sep ? 0.5 : 6) + (sep ? Math.abs(b.x - x) / 260 + this.rtgDe(q, b.b).fila.length * 0.25 + q.pista.oc.length * 0.1 : 0);
          if (sep && sobe) s += b.tag === tag ? -3 : b.tag == null ? 0 : 4;
          if (sep && !sobe) s += (b.n + b.res) / 13 + (b.tag != null && b.tag !== "imp" ? 3 : 0);
          if (s < nota && (!anda || this.cabe(q.pista, b.x))) { nota = s; melhor = b; }
        }
      }
    if (!melhor) for (const q of this.quadras) for (const b of q.baias) if (!melhor || b.n + b.res < melhor.n + melhor.res) melhor = b; // pátio lotado: vai onde couber
    return melhor;
  }
  rtgDe(q, b) { return this.rtg.find((g) => g.q === q && b >= g.lo && b <= g.hi); }

  // ---------- caminhos ----------
  // Tudo anda sobre uma linha (v.tr) medida em metros: v.s é onde está o centro da carreta e v.alvoS onde deve parar.
  // Eixo da carreta e pino-rei ficam sobre a linha, e o cavalo aponta para a frente dela.
  ocupa(R, s, m = 0.12, f = 0) {                                // f: folga à frente
    const A = R.em(s - 4.2), K = R.em(s + 5.3), h = Math.atan2(K[1] - A[1], K[0] - A[0]), c = Math.cos(h), n = Math.sin(h), x = K[0] - c * 5.3, z = K[1] - n * 5.3;
    if (R.tt) { const a = 7.4 + m + f / 2, t = [x + c * f / 2, z + n * f / 2, c, n, a, 1.3 + m]; return { x, z, h, hc: h, s, t, v: t }; } // trator de pátio: uma plataforma só
    const F = R.em(s + 8.6), hc = Math.atan2(F[1] - K[1], F[0] - K[0]), cc = Math.cos(hc), sc = Math.sin(hc), a = 1.5 + f / 2;
    return { x, z, h, hc, s, t: [x, z, c, n, 6 + m, 1.22 + m], v: [K[0] + cc * a, K[1] + sc * a, cc, sc, 2.9 + m + f / 2, 1.22 + m] };
  }
  pose(v) { const p = v.corpo = this.ocupa(v.tr, v.s); v.h = p.h; v.hc = p.hc; v.x = p.x; v.z = p.z; }
  rastro(v) { const o = [], R = v.tr; for (let s = 16; s > 0.5; s -= 1) o.push(R.em(v.s - s)); return o; }
  // põe o veículo numa linha nova que começa onde ele está. E: pontos de tracado(); m marca onde parar
  segue(v, E, fim, raio) {
    const pre = this.rastro(v), m = E.find((e) => e.m); v.tr = Rota.com(pre, E, raio); v.tr.tt = v.tipo === "tt"; v.ini = pre; v.ents = E; v.raio = raio;
    v.s = v.tr.s[v.tr.vai[pre.length]]; v.alvoS = m ? v.tr.de.get(m) : v.tr.L - 0.01; v.fim = fim; v.est = "andando"; v.volta = null; v.pede = null; this.parte(v);
    const q = v.esq[0]; if (q && q[2] && q[0] < v.s + 22) q[0] = v.s + 10.45; // parado: só começa a sair quando couber inteiro na rua
  }
  // trecho que cada cruzamento ocupa, em metros da linha: [início, fim, saída de vaga ou de faixa]
  parte(v) {
    v.esq = v.ents.filter((e) => (e.z || CRUZA.has(e.no)) && v.tr.de.get(e) > v.s - 12).map((e) => { const s = v.tr.de.get(e); const i = v.ents.indexOf(e), a = !e.z && v.ents.slice(0, i).findLast((k) => k.no); return [s - (e.z ? 5 : MALHA.junto(a?.no, e.no)), s + (e.o > 1 && !e.z ? 30 : 24), e.z]; });
    v.rp = []; v.rs = v.s + 10.4; v.bloq = v.clama = v.trava = null; v.presa = 0; v.caminho = v.tr.p; v.k = v.tr.acha(v.s) + 1;
  }
  // de onde o veículo sai: faixa de serviço, vaga ou gate. pre(proximaEsquina) dá os pontos até a rua
  origem(v) {
    if (v.oc) return this.daPista(v.oc.pi, v.tr.em(v.s)[0]);
    if (v.tipo === "tt" && v.est === "livre") { const g = vagaTT(v.vg), I = [g.x, g.rua.zr]; return { p: I, sai: g.sai, rua: g.rua, perto: 44, pre: () => ({ E: [{ c: [g.x, g.z] }, { c: I, z: 1, r: g.rs }] }) }; }
    const q = v.tr.em(v.s), I = [v.tr.em(v.s + 9)[0], NOS.g[1]]; return { p: I, sai: ["n3"], gate: true, pre: () => ({ E: [{ c: q }, { c: I, z: 1 }] }) };
  }
  daPista(pi, x) {
    const d = pi.d, n = NOS[pi.desce], X = x + (pi.med.reto + 10) * d;
    return { pi, x, rua: pi, perto: 2 * (pi.med.reto + 10) + 20, p: [x, pi.zr], sai: [pi.desce], pre: (prox) => {
      const reto = !prox || (MALHA.par[pi.desce + ">" + prox]?.u[0] ?? d) * d > 0.8, falta = (n[0] - x) * d;
      if (reto || falta >= pi.med.reto + 10 + 15) return { ant: pi.sobe, pula: reto && falta < pi.med.reto + 10 + 7, passa: (e) => !e.k || (e.c[0] - X) * d > 5, E: [{ c: [x, pi.z] }, { c: [x + pi.med.reto * d, pi.z] }, { c: [X, pi.zr], f: "d", z: 1 }], forma: MALHA.forma(pi.sobe, pi.desce), trav: pi.q && [x + (pi.med.reto - 6.4) * d, x + (pi.med.reto + 8.1) * d] };
      return { pula: true, trav: pi.q && falta < 26 && [x + 3.2 * d, x + 12 * d], E: [{ c: [x, pi.z] }, { c: MALHA.esquina(pi.desce, pi.z), o: MALHA.mao(pi.desce, prox), no: pi.desce, z: 1 }] };
    } };
  }
  ruaDe(pi) { return (MALHA.de[pi.sobe].find((e) => Math.abs(NOS[e.b][1] - pi.zr) < 14 && (NOS[e.b][0] - NOS[pi.sobe][0]) * pi.d > 40) || { u: [0] }).u[0]; } // rumo da rua no começo da faixa
  chegaPista(pi, x, nos, p0) {
    const d = pi.d, n = NOS[pi.sobe], X = x - (pi.med.reto + 10) * d, reto = (nos.length > 1 ? MALHA.par[nos.at(-2) + ">" + pi.sobe].w[0] : Math.sign(n[0] - p0[0]) * (Math.abs(n[1] - p0[1]) < 3)) * d > 0.8 && this.ruaDe(pi) * d > 0.8, vem = (x - n[0]) * d, fim = [{ c: [x, pi.z], m: 1 }, { c: [x + 20 * d, pi.z] }];
    if (!nos.length || reto || vem >= pi.med.reto + 10 + 15) return { prox: pi.desce, tira: nos.length && reto && vem < pi.med.reto + 10 + 7, passa: (e) => !e.k || (X - e.c[0]) * d > 5, E: [{ c: [X, pi.zr], f: "a", corte: 1 }, { c: [x - pi.med.reto * d, pi.z] }, ...fim], forma: nos.length ? MALHA.forma(pi.sobe, pi.desce) : [], trav: pi.q && [x - (pi.med.reto + 8.1) * d, x - (pi.med.reto - 6.4) * d] };
    const q = MALHA.esquina(pi.sobe, pi.z); if (Math.abs(q[1] - n[1]) > 15) return { prox: pi.desce, E: [{ c: q, z: 1 }, ...fim], forma: MALHA.forma(pi.sobe, pi.desce), passa: (e) => !e.k || (pi.z - e.c[1]) * Math.sign(pi.z - n[1]) > 12 }; // J: a avenida passa pela esquina bem antes da faixa
    return { tira: true, E: [{ c: pi.sobe === "n3" ? [q[0], q[1] + 0.9] : q, no: pi.sobe, z: 1 }, ...fim] };
  }
  // junta saída, ruas e chegada numa lista só de pontos
  viagem(pre, nos, c = {}) {
    const k = c.tira && pre.pula && nos.length === 1 ? [] : MALHA.linha(nos, pre.pula, c.tira, pre.ant, c.prox), perto = (f, e, n) => !f || !e.k || (n && dist(e.c, n) > 40) || f(e), a = nos[0] && NOS[nos[0]], b = nos.length && NOS[nos.at(-1)];
    return [...pre.E, ...MALHA.abre([...(nos.length ? (pre.forma?.filter(pre.passa) ?? []) : []), ...k.filter((e) => perto(pre.pula && pre.passa, e, a) && perto(c.tira && c.passa, e, b)), ...(c.forma?.filter(c.passa) ?? [])]), ...(c.E || [])];
  }
  // monta a viagem até a faixa pi. A parada exata só é decidida perto da entrada, quando se sabe quem está na frente
  vaiPista(v, pi, alvo, cb) {
    if (v.oc && v.oc.pi === pi && !v.oc.sai) { const f = (alvo - v.tr.em(v.s)[0]) * pi.d; if (f > -0.5 && f < 70) { v.oc.alvo = alvo; v.est = "andando"; cb(); return; } }
    const dv = v.volta && this.desvia(v), o = dv || this.origem(v), direto = o.rua && o.rua.zr === pi.zr && o.rua.sobe === pi.sobe && (alvo - o.p[0]) * pi.d > o.perto && !pi.espera?.length && this.lugar(v, pi, alvo) === alvo * pi.d; // na mesma rua, só sai se a baia estiver livre
    const nos = direto ? [] : MALHA.rota(o.p, o.sai, [pi.sobe], [alvo, pi.zr]); if (!nos) throw new Error(`sem caminho de ${o.p} (${o.sai}) para ${pi.sobe}`);
    const pre = o.pre(nos[1]), monta = (x) => { const c = this.chegaPista(pi, x, nos, o.p); return { E: this.viagem(pre, nos, c), trav: c.trav }; };
    const m = monta(alvo); if (dv) { this.troca(v, m.E); v.fim = v.volta = null; } else { this.segue(v, m.E, null); this.saindo(v, o, pre); }
    const eN = v.ents.findLast((e) => e.no === pi.sobe); v.sNo = !nos.length ? v.s + 2 * (pi.med.reto + 10) + 18 : eN ? v.tr.de.get(eN) : v.tr.de.get(v.ents.find((e) => e.corte)) + 8; v.sPi = o.gate ? v.tr.de.get(v.ents[1]) - 16 : this.antes(v, v.sNo - 20); // quem sai do gate espera ainda na cabine, para não fechar a saída dos outros
    this.cabeu = null; v.alvoS = Math.max(v.s, v.sPi); v.pede = { pi, alvo, monta, cb }; if (direto) { v.pede.avisou = true; this.entraFaixa(v, alvo * pi.d); cb(); }
  }
  // ponto de espera: recua até não tapar nenhum cruzamento
  antes(v, s) { for (let i = v.esq.length - 1; i >= 0; i--) if (s < v.esq[i][1] - 12 && s > v.esq[i][0] - 11) s = v.esq[i][0] - 11; return s; }
  saindo(v, o, pre) { v.trav = pre.trav ? [{ pi: o.pi, x: pre.trav, s: v.s + 0.05, f: v.s + o.pi.med.reto + 19 }] : []; if (v.oc) { v.oc.sai = true; v.oc.fimS = v.s + o.pi.med.reto + 21 + (pre.pula ? 14 : 0); } }
  // pede lugar na faixa: atrás de quem já está nela, ou direto na baia se a frente estiver livre
  pedeFaixa(v, dt) {
    const { pi, monta, cb } = v.pede, d = pi.d, p = v.pede; if (v.s < v.sPi - 10) return;
    if (!p.avisou) { p.avisou = true; cb(true); (pi.espera ??= []).push(v); } const alvo = p.alvo;
    if (v.oc && !(v.oc.sai && v.alvoS - v.s < 0.1)) return; const falta = (w) => (w.sNo ?? w.s) - w.s, um = pi.espera.reduce((a, w) => (falta(w) < falta(a) ? w : a)); if (um !== v) { v.bloq = { o: um, t: "v" }; return; } // um de cada vez, do mais perto ao mais longe
    let S = this.lugar(v, pi, alvo);
    if (S == null) for (const o of pi.oc) if (!o.dentro && !o.sai && o.v !== v && (this.atras(o.v, v) ? falta(o.v) > falta(v) + 2 : o.v.s <= o.v.sPi + 1 && falta(o.v) > falta(v) + 14) && falta(o.v) > 24 && !this.rtg.some((g) => g.atual?.v === o.v)) { // o lugar era de quem vem atrás de mim: troca a vez
      const w = o.v; pi.oc.splice(pi.oc.indexOf(o), 1); w.oc = null; w.trav = w.trav?.filter((t) => !t.ent); w.pede = o.pede; pi.espera.push(w); w.alvoS = w.sPi = Math.max(w.sPi, w.s + 3); S = this.lugar(v, pi, alvo); break;
    }
    if (S == null) { v.bloq = { o: pi.oc.reduce((a, o) => (!a || o.x * d < a.x * d ? o : a), null)?.v, t: "v" }; return; }
    pi.espera.splice(pi.espera.indexOf(v), 1); this.entraFaixa(v, S);
  }
  atras(w, v) { for (let n = 0, u = w; u && n < 12; n++) { u = u.bloq?.o; if (u === v) return true; } return false; } // w está preso na fila atrás de v
  // onde dá para parar na faixa: a baia pedida ou o fim da fila que estiver na frente dela
  lugar(v, pi, alvo) {
    return this.encaixa(pi, alvo * pi.d, pi.oc.filter((o) => o.v !== v).map((o) => ({ s: (o.sai ? o.v.x : o.x) * pi.d, vao: o.sai || o.dentro ? pi.med.fila : pi.med.entra })), Math.abs(v.tr.em(v.s)[1] - pi.zr) > 6);
  }
  encaixa(pi, S, oc, longe) {
    const ini = NOS[pi.sobe][0] * pi.d, alvo = S;
    for (let volta = 0, mudou = true; mudou && volta < 14; volta++) { mudou = false; for (const o of oc) if (o.s < S + o.vao && ((longe && S - ini < 30) || o.s > S - pi.med.entra) && o.s - o.vao < S - 0.01) { S = o.s - o.vao; mudou = true; } }
    return S - ini < (S === alvo ? 8 : pi.sobe === "n3" ? 27 : 17.5) ? null : S; // a fila não pode tapar a esquina
  }
  // Ninguém parte para uma faixa sem lugar garantido, mesmo que os outros cheguem na pior ordem: a espera é no gate, na vaga ou no cais, nunca na rua
  // (na primeira baia da faixa só cabe um: o seguinte pode partir quando o guindaste já está atendendo quem está nela)
  cabe(pi, alvo) {
    const c = (this.cabeu ??= new Map()), k = this.pistas.indexOf(pi) * 10000 + Math.round(alvo * 2); if (c.has(k)) return c.get(k);
    const d = pi.d, oc = [], vem = [alvo * d], ponta = pi.q && (alvo - NOS[pi.sobe][0]) * d < 40; for (const o of pi.oc) if (!(ponta && o.v.tipo === "cam" && !o.sai && o.x === o.alvo && this.rtg.some((g) => g.atual?.v === o.v && g.atual.pronto))) oc.push({ s: (o.sai ? o.v.x : o.x) * d, vao: pi.med.fila }); for (const l of [this.tt, this.cam]) for (const v of l) if (v.pede?.pi === pi) vem.push(v.pede.alvo * d);
    let ok = !pi.q || vem.length < 3; // no máximo um esperando na rua, além de quem já tem lugar
    if (ok) for (const x of vem.sort((a, b) => a - b)) { const S = this.encaixa(pi, x, oc, true); if (S == null) { ok = false; break; } oc.push({ s: S, vao: pi.med.fila }); }
    c.set(k, ok); return ok;
  }
  entraFaixa(v, S) {
    const { pi, alvo, monta } = v.pede, d = pi.d;
    const x = S * d, m = monta(x);
    const sv = v.s; this.troca(v, m.E); v.sNo += v.s - sv; if (m.trav) { const sc = v.tr.de.get(m.E.find((e) => e.corte)); v.trav = [...v.trav.filter((t) => t.f > v.s && !t.ent), { pi, x: m.trav, s: sc - 9, f: sc + 16.8, ent: true }]; }
    v.oc = { v, pi, x, alvo, x0: x, s0: v.tr.de.get(m.E.find((e) => e.m)), dentro: false, sai: false, pede: v.pede }; const eN = m.E.findLast((e) => e.no === pi.sobe) || m.E.find((e) => e.corte); v.sNo = eN ? v.tr.de.get(eN) + (eN.no ? 0 : 8) : v.oc.s0 - 20; v.alvoS = v.oc.s0; pi.oc.push(v.oc); v.pede = null; this.cabeu = null;
  }
  // refaz a linha mantendo o começo: a parte já percorrida é a mesma
  troca(v, E) {
    const R = Rota.com(v.ini, E, v.raio), a = v.tr, s0 = v.s, rs = v.rs, rp = v.rp; v.s = R.perto(a.em(s0), s0, 5); R.tt = a.tt; v.tr = R; v.ents = E; this.parte(v);
    let k = 10.4; while (k + 0.5 < rs - s0 && dist(R.em(v.s + k + 0.5), a.em(s0 + k + 0.5)) < 0.3) k += 0.5; // o trecho igual continua reservado
    v.rs = v.s + k; v.rp = rp.filter((p) => p.s <= s0 + k + 0.1).map((p) => ({ ...p, s: p.s + v.s - s0 }));
  }
  // quem está em cada faixa avança até a sua baia ou até encostar em quem está na frente
  passoPista(pi) {
    const d = pi.d, L = pi.oc; L.sort((a, b) => b.x * d - a.x * d); let ant = null, antQ = null;
    for (let i = 0; i < L.length; i++) {
      const o = L[i], v = o.v; if (o.sai) { if (v.s > o.fimS || Math.abs(v.z - pi.z) > 3.6) { L.splice(i--, 1); if (v.oc === o) v.oc = null; continue; } ant = v.x * d; antQ = null; continue; }
      if (!o.dentro && v.s > o.s0 - 3) o.dentro = true;
      let lim = o.alvo * d; if (ant != null) lim = Math.min(lim, ant - pi.med.fila);
      const atual = o.x * d, quer = antQ == null ? o.alvo * d : Math.min(o.alvo * d, antQ - pi.med.fila); antQ = quer;
      if (o.dentro && lim > atual + 0.01) o.x = lim * d;
      else if (o.dentro && quer < atual - 0.3 && (!i || L[i - 1].v.x * d > v.x * d)) { const u = L[i + 1], tras = u ? (u.sai ? u.v.x : u.dentro ? Math.max(u.x * d, u.v.x * d) * d : u.x) * d + pi.med.fila : -1e9; o.x = Math.min(atual, Math.max(quer, tras)) * d; } // o portêiner voltou uma baia: a fila recua, a começar pelo último
      if (Math.abs(o.x - o.alvo) < 0.02) o.x = o.alvo;
      v.alvoS = o.s0 + (o.x - o.x0) * d; ant = o.x * d; if (!o.dentro) ant = Math.min(ant, o.x0 * d - pi.med.entra + pi.med.fila);
    }
  }
  naBaia(v) { const o = v.oc; return !!o && !o.sai && o.x === o.alvo && Math.abs(v.s - v.alvoS) < 0.08; }
  // travessia da linha de pernas do RTG: o caminhão só entra se nenhuma perna está no vão, e o RTG não entra enquanto ele passa
  livreRTG(t) {
    const a = Math.min(...t.x), b = Math.max(...t.x);
    for (const g of this.rtg) { if (g.q.pista !== t.pi) continue; if (g.prog[0]?.lado && this.cruzando(g, g.prog[0].x)) g.prog = []; let lo = g.x, hi = g.x; for (const c of g.prog) if (c.x != null) { lo = Math.min(lo, c.x); hi = Math.max(hi, c.x); }
      if (lo - 6.1 < b && hi + 6.1 > a) { if (!g.prog.length) { const x0 = g.q.x0 + 6.4, x1 = g.q.x0 + g.q.n * G.BL - 6.4, op = [a - 6.6, b + 6.6].filter((x) => x >= x0 && x <= x1 && !this.cruzando(g, x)).sort((p, q) => Math.abs(p - g.x) - Math.abs(q - g.x)); if (op.length) g.prog.push({ y: 16, x: op[0], lado: true }); } return false; } }
    return true;
  }
  cruzando(g, x) { for (const l of [this.tt, this.cam]) for (const v of l) if (v.trav?.length) for (const t of v.trav) if (t.ok && t.pi === g.q.pista) { const a = Math.min(...t.x), b = Math.max(...t.x), antes = g.x - 6.3 < b && g.x + 6.3 > a; if (!antes && x - 6.3 < b && x + 6.3 > a) return true; } return false; }
  // cada um reserva o espaço que vai varrer nos próximos metros, e quem reservou primeiro passa primeiro
  // quem espera há mais de 20 s num cruzamento tem a vez: os outros não entram, a não ser que já estejam nele
  cedeVez(v, p, o, n0) { if (o.presa % 90 > 65) return null; return o.clama.some((q) => batem(q, p)) && !o.clama.some((q) => batem(q, v.corpo) || v.rp.some((r, i) => i < n0 && batem(q, r))) ? "q" : null; }
  caixa(v) { const c = v.corpo; if (v.cxC === c && v.cxR === v.rs && v.cxN === v.rp.length) return; v.cxC = c; v.cxR = v.rs; v.cxN = v.rp.length; let a = c.x, b = c.x, m = c.z, n = c.z; for (const p of v.rp) { if (p.x < a) a = p.x; if (p.x > b) b = p.x; if (p.z < m) m = p.z; if (p.z > n) n = p.z; } v.cx = [a - 21, b + 21, m - 21, n + 21]; } // área que o veículo ocupa ou reservou
  impede(p, o) { if (batem(p, o.corpo)) return "c"; if (o.rp) for (const r of o.rp) if (batem(p, r)) return "r"; return null; }
  anda(v, dt, todos) {
    const R = v.tr, d = v.alvoS - v.s;
    if (Math.abs(d) < 0.02) { v.s = v.alvoS; if (v.rp.length || v.rs > v.s + 10.5) { v.rp = []; v.rs = v.s + 10.4; } v.bloq = v.pede && v.bloq?.t === "v" ? v.bloq : null; if (v.fim) this.chegou(v); else if (v.oc && !v.oc.sai && !v.pede && v.est === "andando") v.est = v.tipo === "tt" ? "cais" : "rtg"; return; }
    if (v.est !== "andando" && v.oc) v.est = "andando";
    if (d < 0) {                                               // ré: devagar, olhando para trás
      let livre = true; for (const o of todos) if (o !== v && o !== v.fura && Math.abs(o.x - v.x) < 26 && Math.abs(o.z - v.z) < 26) { const p = this.ocupa(R, v.s - 1.5, 0.2); if (batem(p, o.corpo) && !batem(v.corpo, o.corpo)) { livre = false; this.travou(v, o, "c", dt); break; } }
      if (livre) { v.bloq = null; v.presa = 0; v.s = Math.max(v.alvoS, v.s - Math.min(-d, 1.9 * dt)); this.pose(v); v.rs = v.s + 10.4; } if (v.leva) this.sujos.add(v.leva); if (v.s <= v.alvoS + 0.02 && v.fim) this.chegou(v); return;
    }
    if (v.cede > 0) v.cede -= dt; const teto = v.alvoS + 10.4; let fim = Math.min(teto, v.s + 10.4 + 9), preso = false, tudo = 0;
    while (v.esq.length && v.esq[0][0] < v.s + 10.3) v.esq.shift();
    if (v.esq.length && fim > v.esq[0][0]) { tudo = v.esq[0][1]; for (let i = 1; i < v.esq.length && v.esq[i][0] < tudo; i++) tudo = v.esq[i][1]; tudo = Math.min(teto, tudo); if (v.rs >= tudo - 0.01) tudo = 0; else fim = Math.max(fim, tudo); } // só entra no cruzamento se der para sair dele
    if (tudo && tudo > v.rs && this.voltaCheia(v, tudo)) { v.presa += dt; v.bloq = { t: "volta" }; fim = v.rs; preso = true; }
    const e = v.trava; v.trava = null; // continua preso ao mesmo veículo, que não saiu do lugar: nem precisa refazer a conta
    if (e && e.o.est !== "foi" && v.rs < fim && !(v.cede > 0) && e.rs === v.rs && e.o.s === e.os && e.o.rs === e.ors && e.o.tr === e.tr && e.o.rp.length === e.n && v.fura !== e.o) { this.travou(v, e.o, e.w, dt); preso = true; v.trava = e; }
    else if (v.rs < fim && !(v.cede > 0)) {
      const K = v.corpo, al = fim - v.s + 6, perto = []; for (const o of todos) if (o !== v && o !== v.fura) { const c = o.cx; if (c && ((K.x + al > c[0] && K.x - al < c[1] && K.z + al > c[2] && K.z - al < c[3]) || o.clama)) perto.push(o); }
      const rs0 = v.rs, n0 = v.rp.length, corte = tudo ? v.esq[0][0] : 0;
      while (v.rs < fim) {
        const s = Math.min(fim, v.rs + 0.7), t = v.trav && v.trav.find((k) => !k.ok && s > k.s + 10.4); if (t) { if (this.livreRTG(t)) t.ok = true; else { preso = true; v.bloq = { t: "rtg" }; v.clama = null; break; } }
        const p = R.tt ? this.ocupa(R, s - 10.4, 0.13, 0.4) : this.ocupa(R, s - 10.4, 0.15, 0.9); let w = null, quem = null;
        for (const o of perto) if (((p.x > o.cx[0] && p.x < o.cx[1] && p.z > o.cx[2] && p.z < o.cx[3]) || o.clama) && (w = this.impede(p, o) || (o.clama && o.presa > 20 && o.presa > v.presa && this.cedeVez(v, p, o, n0)))) { quem = o; break; }
        if (w) { this.travou(v, quem, w, dt); preso = true; if (w !== "q") v.trava = { o: quem, w, os: quem.s, rs: 0, ors: quem.rs, tr: quem.tr, n: quem.rp.length }; break; }
        v.rs = s; p.s = s; v.rp.push(p);
      }
      if (preso && tudo && v.rs > corte && v.rs < fim) { v.rs = Math.max(rs0, corte); while (v.rp.length > n0 && v.rp.at(-1).s > v.rs) v.rp.pop();
        if (!v.clama && v.presa > 15) { v.clama = []; for (let s = corte; s < fim; s += 2.5) v.clama.push(this.ocupa(R, s - 10.4, 0.15)); } }
    }
    if (v.trava && v.trava !== e) v.trava.rs = v.rs;
    // parado antes da faixa do RTG: devolve a passagem, senão o RTG e a fila esperam um pelo outro
    if (preso && v.presa > 20 && v.trav) for (const t of v.trav) if (t.ok && !t.ent && v.s <= t.s + 0.3) { t.ok = false; v.trava = null; if (v.rs > t.s + 10.4) { v.rs = t.s + 10.4; while (v.rp.length && v.rp.at(-1).s > v.rs) v.rp.pop(); } }
    if (!preso) { v.bloq = v.clama = null; v.presa = 0; }
    const folga = v.rs - v.s - 10.4, curva = Math.abs(giro(v.h, v.hc)), max = v.vel * (v.leva ? 1 : 1.12) * (1 - Math.min(0.5, curva * 0.9)); let n = Math.min(max, folga / 1.3 + 0.25, d / 1.1 + 0.25) * dt; n = Math.min(n, Math.max(0, folga), d);
    if (n > 0.3 * dt) { v.presa = 0; v.clama = null; }
    if (n > 0) { v.s += n; this.pose(v); v.k = R.i + 1; while (v.rp.length && v.rp[0].s < v.s + 10.4) v.rp.shift(); if (v.leva && n > 0.0005) this.sujos.add(v.leva); }
    if (v.trav?.length && v.trav.some((t) => v.s > t.f)) v.trav = v.trav.filter((t) => v.s <= t.f);
    if (v.fura && dist([v.x, v.z], [v.fura.x, v.fura.z]) > 24) v.fura = null;
    if (v.alvoS - v.s < 0.02 && v.fim) this.chegou(v);
  }
  voltaCheia(v, s) {
    return VOLTAS.some((r, i) => {
      if (naVolta(r, [v.x, v.z]) || !naVolta(r, v.tr.em(s - 10))) return false;
      if (this.tVolta !== this.t) { this.tVolta = this.t; this.nVolta = VOLTAS.map((k) => { let n = 0; for (const l of [this.tt, this.cam]) for (const o of l) if (naVolta(k, [o.x, o.z])) n++; return n; }); }
      return this.nVolta[i] >= r.max + (v.presa > 60 ? 4 : 0);
    });
  }
  // Último recurso, a cada 10 s: ninguém fica travado para sempre. Segue quem espera por quem, inclusive por dentro do RTG (a fila atrás
  // de um caminhão que só será atendido depois dela). Roda fechada e parada há 60 s, ou veículo parado há 15 min: um passa por dentro do outro
  vigia() {
    if (this.t < (this.proxVigia ?? 0)) return; this.proxVigia = this.t + 10; const todos = [...this.tt, ...this.cam], chama = new Map();
    for (const g of this.rtg) if (g.atual?.v && !g.atual.pronto) for (const j of g.fila) chama.set(j.v, g.atual.v);
    for (const v of todos) if (v.sV === undefined || Math.abs(v.s - v.sV) > 0.3 || v.est !== "andando") { v.sV = v.s; v.tV = this.t; }
    const espera = (v) => (v.est === "andando" && v.bloq?.o) || chama.get(v) || null, parado = (v) => this.t - v.tV;
    const passa = (v) => { v.fura = v.bloq.o; v.trava = null; v.presa = 0; v.tV = this.t; this.furos = (this.furos || 0) + 1; };
    const visto = new Set();
    for (const v of todos) {
      if (v.est !== "andando" || v.bloq?.t !== "c" || v.fura || visto.has(v) || parado(v) < 60) continue;
      const roda = []; let u = v; while (u && !roda.includes(u)) { roda.push(u); u = espera(u); }
      if (u) { const anel = roda.slice(roda.indexOf(u)); if (anel.every((k) => k.est !== "andando" || parado(k) >= 60)) { const c = anel.find((k) => k.est === "andando" && k.bloq?.t === "c" && !k.fura); if (c) { passa(c); for (const k of roda) visto.add(k); continue; } } }
      if (parado(v) > 900 && !(v.bloq.o.est === "andando" && v.bloq.o.bloq?.t === "c" && parado(v.bloq.o) > 60)) passa(v); // só o primeiro da fila
    }
  }
  chegou(v) { const f = v.fim; v.fim = null; v.est = "parado"; v.rp = []; v.bloq = null; v.presa = 0; f(); }
  // dois ou mais esperando uns pelos outros: primeiro alguém abre mão da reserva; em último caso passa
  travou(v, o, w, dt) {
    v.bloq = { o, t: w }; v.presa += dt; if (v.presa < 6) return;
    let u = v, n = 0; const roda = []; while (u?.bloq?.o && n++ < 60) { roda.push(u); u = u.bloq.o; if (u === v) break; } if (u !== v || !roda.length) return;
    const f = roda.find((k) => k.bloq.t === "q"); if (f) { f.bloq.o.clama = null; f.bloq.o.presa = 0; return; }
    const r = roda.find((k) => k.bloq.t === "r" && !(this.t - k.bloq.o.cedeu < 60)); if (r) { const c = r.bloq.o; if (c !== r) { c.cedeu = this.t; c.rp = []; c.rs = c.s + 10.4; c.cede = 5; } v.presa = 3; return; }
    if (v.presa > 20) { const c = roda.find((k) => k.bloq.t === "c"); if (c) { c.fura = c.bloq.o; c.presa = 0; this.furos = (this.furos || 0) + 1; this.noFuro?.(roda); } }
  }
  vaiBaia(v, b, job) { v.em = { t: "quadra", b }; this.vaiPista(v, b.q.pista, b.x, () => this.chamaRTG(b, job)); }
  baiaPort(p) { const j = p.tarefas[0]; return j && p.navio ? this.posNavio(p.navio, j.b, j.r, 0).x : p.x; } // onde o portêiner trabalha agora
  // Os tratores não se ultrapassam no cais. Quem vem para a operação seguinte do portêiner vem "adiantado", e os adiantados de um
  // berço ficam todos na mesma faixa: assim a outra sempre escoa e uma não trava a outra
  adiantados(p, op, mais = 0) {
    let n = mais; for (const v of this.tt) if (v.dest === p && v.op === op) n++;
    let k = 0; const L = p.tarefas; while (k < L.length && L[k].op === op) k++;
    return n - k + (op === "L" && p.naMao ? 1 : 0);
  }
  podeVir(p, op) {
    const a = this.adiantados(p, op, 1); if (a <= 0) return true; const pi = this.cais[p.berco][op];
    if (a > Math.min(3, Math.floor((Math.abs(this.baiaPort(p) - NOS[pi.sobe][0]) - 17.5) / pi.med.fila))) return false; const outra = op === "U" ? "L" : "U";
    return !this.port.some((q) => q.berco === p.berco && q.tarefas.length && this.adiantados(q, outra) > 0);
  }
  cabeCais(p, op) { return this.cabe(this.cais[p.berco][op], this.baiaPort(p)); }
  vaiCais(v, p, op) { v.cais = p; this.vaiPista(v, this.cais[p.berco][op], this.baiaPort(p), () => { v.em = { t: "cais" }; p.fila.push(v); }); }
  // a primeira vaga desocupada: as de perto do cais vêm antes, menos as que têm portêiner na frente, agora ou nas próximas baias
  vagaLivre() {
    const dono = (o, k) => o.vg === k && (o.volta || (o.est === "livre" && o.em.t === "pat")), perto = (o, k) => { const g = vagaTT(k); return o.vg === k && Math.abs(o.x - g.x) + Math.abs(o.z - g.z) < 14; };
    const X = (this.port || []).flatMap((p) => [p.x, ...p.tarefas.slice(0, 25).map((j) => this.posNavio(p.navio, j.b, j.r, 0).x)]);
    for (let volta = 0; volta < 2; volta++) for (let k = 0; k < VAGAS_TT; k++) if ((k > 17 || volta || !X.some((x) => Math.abs(x - vagaTT(k).x) < 18)) && !this.tt.some((o) => dono(o, k) || (!volta && perto(o, k)))) return k;
    return 0;
  }
  estaciona(v) {
    const o = this.origem(v); v.vg = this.vagaLivre(); const g = vagaTT(v.vg), nos = MALHA.rota(o.p, o.sai, [g.ent[0]], [g.x, g.zt]), pre = o.pre(nos[1]), d = Math.sign(NOS[g.ent[1]][0] - NOS[g.ent[0]][0]);
    this.segue(v, this.viagem(pre, nos, { prox: g.ent[1], forma: MALHA.forma(...g.ent), passa: (e) => (g.x - e.c[0]) * d > 13, E: [{ c: [g.x, g.zt], z: 1, r: g.re }, { c: [g.x, g.z], m: 1 }, { c: [g.x, g.z + 20 * g.f] }] }), () => { v.est = "livre"; v.em = { t: "pat" }; v.ocioso = 0; v.volta = null; });
    v.volta = true; this.saindo(v, o, pre);
  }
  // trator voltando vazio pode ser chamado no caminho, a partir da próxima esquina
  desvia(v, soVe) {
    if (!v.volta || v.oc) return false; const E = v.ents;
    for (let i = 1; i < E.length; i++) if (E[i].no && E[i].no !== "s7" && !(E[i].no === "s5" && E.some((e) => e.no === "s4"))) { const s = v.tr.de.get(E[i]); if (!(s > v.s + 26)) continue; if (soVe) return true; const n = E[i].no, a = E[i - 1].c, c = E[i].c, l = dist(a, c); return { p: [NOS[n][0] - (c[0] - a[0]) / l * 10, NOS[n][1] - (c[1] - a[1]) / l * 10], sai: [n], pre: (prox) => ({ E: [...E.slice(0, i), { ...E[i], o: MALHA.mao(n, prox) }], pula: true }) }; }
    return false;
  }
  previsao(o, d) {                                             // só para desenhar o caminho que falta
    const a = this.daPista(o.pi, o.x), nos = d.saida ? MALHA.rota(a.p, a.sai, ["c2"], [186, 240]) : MALHA.rota(a.p, a.sai, [d.pi.sobe], [d.x, d.pi.zr]); if (!nos) return null;
    return tracado(this.viagem(a.pre(nos[1]), nos, d.saida ? { E: [{ c: [G.SAIDA.lanes[0], G.SAIDA.z] }] } : this.chegaPista(d.pi, d.x, nos, a.p))).pts;
  }

  // ---------- guindastes: cada um executa uma lista de comandos ----------
  roda(m, dt) {
    while (m.prog.length) {
      const c = m.prog[0];
      if (c.faz) { m.prog.shift(); c.faz(); continue; }
      if (c.ate) { if (!c.ate()) return; m.prog.shift(); continue; }
      if (c.espera != null) { c.espera -= dt; if (c.espera > 0) return; m.prog.shift(); return; }
      let ok = true;
      if (c.h != null) { const d = giro(m.h, c.h), n = m.v.h * dt; if (Math.abs(d) > n) { m.h += Math.sign(d) * n; return; } m.h = c.h; } // só a reach stacker gira
      for (const e of ["x", "z", "y"]) {
        if (c[e] == null) continue;
        const d = c[e] - m[e], s = m.v[e] * dt;
        let n = Math.abs(d) <= s ? c[e] : m[e] + Math.sign(d) * s;
        if (e === "x" && m.tipo === "port" && n !== m.x)      // portêineres vizinhos não se cruzam
          for (const o of this.port) if (o !== m && o.berco === m.berco && Math.abs(n - o.x) < 24 && Math.abs(n - o.x) < Math.abs(m.x - o.x)) n = m.x;
        if (e === "x" && m.tipo === "rtg" && n !== m.x && this.cruzando(m, n)) n = m.x; // espera o caminhão acabar de entrar ou sair da faixa
        m[e] = n; if (n !== c[e]) ok = false;
      }
      if (!ok) return;
      m.prog.shift(); return;
    }
  }
  pega(m, c) { m.seg = c; c.loc = { t: "maq", m }; this.sujos.add(c); }
  poeVeic(m, v) { const c = m.seg; m.seg = null; v.leva = c; c.loc = { t: "veic", v }; this.sujos.add(c); }

  // RTG: atende quem espera há mais tempo; trator do navio tem preferência
  passoRTG(g, dt) {
    if (g.atual?.v) g.atual.pronto = this.naBaia(g.atual.v);
    if (!g.prog.length) {
      g.atual = null; let m = null, nota = -1;                 // só chama quem já tem o caminho livre até a baia; quem está mais à frente libera a faixa, e quem para na última baia, com a frente quase na avenida, é atendido antes
      for (const j of g.fila) { const o = j.v.oc; if (!o || o.sai || o.pi !== g.q.pista || o.x !== o.alvo || !(o.dentro || (j.v.sNo - j.v.s < 14 && j.v.presa < 15))) continue; const s = this.t - j.t + (j.v.tipo === "tt" ? 300 : 0) + (this.naBaia(j.v) ? 200 : 0) + (Math.abs(j.b.x - NOS[o.pi.desce][0]) < 18 || Math.abs(j.b.x - NOS[o.pi.sobe][0]) < 20 ? 500 : 0); if (s > nota) { nota = s; m = j; } }
      if (m) { g.fila.splice(g.fila.indexOf(m), 1); g.atual = m; m.pronto = false; m.tipo === "entra" ? this.guarda(g, m) : this.busca(g, m); }
    }
    this.roda(g, dt);
  }
  guarda(g, j) {
    const r = this.fileiraBaixa(j.b), z = this.zFila(g.q, r), h = j.b.pilhas[r].length * G.CH;
    g.prog.push({ y: 16 }, { x: j.b.x, z: g.q.zs }, { ate: () => j.pronto }, { y: 1.5 }, { espera: 10 },
      { faz: () => { const c = j.v.leva; j.v.leva = null; this.pega(g, c); j.solto = true; j.feito(); } },
      { y: 16 }, { z }, { y: h }, { espera: 6 },
      { faz: () => { const c = g.seg; g.seg = null; j.b.res--; this.empilha(c, j.b, r); if (c.dest) { c.tipo = "exp"; c.navio = c.dest; c.dest = null; } c.etapa = c.tipo === "imp" ? 3 : 2; c.destino = null; } }, { y: 16 });
  }
  busca(g, j) {
    const c = j.c, b = c.loc.b, r0 = c.loc.r, h = b.pilhas.map((p) => p.length), rz = (r) => this.zFila(g.q, r);
    const cima = this.acima(c).reverse(); this.saidasPatio++; this.remocoes += cima.length;
    this.hist.push({ t: this.t, r: cima.length });
    g.prog.push({ y: 16 });
    for (const k of cima) {                                    // remoção: tira de cima para alcançar o de baixo
      const r = this.fileiraBaixa(b, r0, h); h[r0]--; const hz = h[r] * G.CH; h[r]++;
      g.prog.push({ x: b.x, z: rz(r0) }, { y: h[r0] * G.CH }, { espera: 7 }, { faz: () => { this.tira(k); this.pega(g, k); } }, { y: 16 }, { z: rz(r) }, { y: hz }, { espera: 5 }, { faz: () => { g.seg = null; this.empilha(k, b, r); } }, { y: 16 });
    }
    g.prog.push({ x: b.x, z: rz(r0) }, { y: (h[r0] - 1) * G.CH }, { espera: 7 }, { faz: () => { this.tira(c); this.pega(g, c); } }, { y: 16 }, { z: g.q.zs },
      { ate: () => j.pronto }, { y: 1.5 }, { espera: 9 }, { faz: () => { this.poeVeic(g, j.v); j.solto = true; j.feito(); } }, { y: 16 });
  }
  chamaRTG(b, job) { job.t = this.t; job.b = b; this.rtgDe(b.q, b.b).fila.push(job); }

  // ---------- navio ----------
  montaNavio(n) {
    const nb = Math.floor((n.tam - 62) / 14.6), nr = Math.floor(n.boca / 2.6);
    n.nr = nr;
    for (let i = 0; i < nb; i++) {
      const f = i < 3 ? i + 3 : nr, ox = n.tam / 2 - 32 - i * 14.6 - (i > nb * 0.72 ? 15 : 0); // proa afina; vão da ponte de comando
      const larg = i === 0 ? nr - 4 : i === 1 ? nr - 2 : nr, b = { ox, larg, pilhas: [] };
      for (let r = 0; r < larg; r++) {
        const p = [], k = 2 + ((this.rnd() * 2.4) | 0) + (i > 1 && i < nb - 1 ? 1 : 0);
        for (let a = 0; a < k; a++) { const c = this.novoCont({ tipo: "tra", navio: n }); c.loc = { t: "navio", n, b, r }; p.push(c); }
        b.pilhas.push(p);
      }
      n.baias.push(b);
    }
    // atraca com a proa ao sul: a baia da proa já é a mais ao sul
    // plano: cada zona do navio tem baias com carga a descer; o embarque ocupa o espaço que abriu. O que está na popa segue viagem:
    // ali a baia fica no começo da faixa do cais, onde só cabe um trator, e a fila voltaria para o pátio
    n.k = Math.min(this.P.portPorNavio, 3);
    n.planos = []; const porZona = nb / n.k; let falta = n.U;
    for (let z = 0; z < n.k; z++) {
      const bs = n.baias.slice(Math.round(z * porZona), Math.round((z + 1) * porZona)); let meta = Math.round(falta / (n.k - z)); falta -= meta;
      const cap = bs.map(() => 0); let i = 0, giros = 0;
      while (meta > 0 && giros++ < 400) { const j = i++ % bs.length; const max = bs[j].ox < -112 ? 0 : bs[j].pilhas.reduce((s, p) => s + p.length, 0); if (cap[j] < max) { const q = Math.min(meta, 4, max - cap[j]); cap[j] += q; meta -= q; } }
      n.planos.push(bs.map((b, j) => {
        const ord = []; const h = b.pilhas.map((p) => p.length);
        for (let q = 0; q < cap[j]; q++) { let m = -1; for (let r = 0; r < b.larg; r++) if (h[r] > 0 && (m < 0 || h[r] > h[m])) m = r; const c = b.pilhas[m][--h[m]]; c.tipo = "imp"; Object.assign(c, this.rnd() < G.TRANSB ? { trb: true, reefer: this.rnd() < 0.04 } : this.carga(0.04)); c.etapa = 0; ord.push({ op: "U", b, r: m, c }); }
        return ord;
      }));
    }
    n.U = n.planos.flat(2).length;
  }
  atraca(n) {
    const B = this.port.filter((p) => p.berco === n.berco), usa = n.k === 3 ? B : n.k === 2 ? [B[0], B[2]] : [B[1]];
    n.exp = [...this.cont].filter((c) => c.tipo === "exp" && c.navio === n && c.loc.t === "patio" && !c.pedido);
    for (const o of n.planos.flat(2)) if (o.c.trb) this.reserva(o.c, n);
    n.E = Math.min(n.exp.length, n.U); let e = n.E, total = n.U; n.t0 = this.t;
    usa.forEach((p, z) => {                                   // proa ao sul: a primeira zona de baias é a mais ao sul
      p.navio = n; p.tarefas = [];
      for (const ord of n.planos[z].slice().reverse()) {       // o portêiner avança no mesmo sentido dos tratores
        const l = Math.round((e * ord.length) / Math.max(1, total)); e -= l; total -= ord.length;
        p.tarefas.push(...ord, ...ord.slice(-l || ord.length).reverse().map((o) => ({ op: "L", b: o.b, r: o.r })).slice(0, l));
      }
    });
    n.port = usa;
  }
  // reservas de um navio: n.rec conta todas, n.trb só as que chegam por outro navio
  conta(n) { if (n.rec == null) { n.rec = n.trb = 0; for (const c of this.cont) if (c.dest === n || (c.tipo === "exp" && c.navio === n)) { n.rec++; if (c.trb) n.trb++; } } return n; }
  // transbordo: já desce com o próximo navio marcado, de preferência do outro tipo (longo curso alimenta cabotagem e vice-versa)
  reserva(c, de) {
    const l = this.navios.filter((o) => o.est === "previsto" && o !== de && o.eta - this.t > G.DEADLINE && this.conta(o).rec < o.E), n = l.find((o) => o.longo !== de.longo && o.trb < o.E * 0.45) || l[0] || this.navios.findLast((o) => o.est === "previsto");
    if (!n) { c.trb = false; return; } this.conta(n); n.rec++; n.trb++; c.dest = n; c.de = de;
  }
  passoNavio(n, dt) {
    const pose = (x, z, h) => { n.x = x; n.z = z; n.h = h; }, S = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
    const cais = -(n.boca / 2 + 1.6), bx = G.BERCOS[n.berco]?.x;
    if (n.est === "previsto") {
      if (this.t >= n.eta - 1500) { if (!n.baias.length) this.montaNavio(n); const i = this.navios.filter((o) => o.est === "fundeio" || o.est === "vindo").length; n.tr = curva([[-3200, -3400], [-1900, -2300], [-700 - i * 420, -1500 - i * 330]]); n.est = "vindo"; }
      else return;
    }
    if (n.est === "vindo") {
      const u = 1 - (n.eta - this.t) / 1500, s = n.tr.L * Math.min(1, u); pose(...n.tr.em(s), n.tr.rumo(s, 40));
      if (u >= 1) { n.est = "fundeio"; n.tf = this.t; } return;
    }
    if (n.est === "fundeio") {
      const livre = [0, 1].filter((b) => !this.navios.some((o) => o.berco === b && o.est !== "foi")), pref = n.longo ? 1 : 0, b = livre.includes(pref) ? pref : livre[0];
      if (b != null && !this.navios.some((o) => o.est === "chegando" || o.est === "saindo")) {   // uma manobra por vez no canal
        n.berco = b; n.est = "chegando"; n.u = 0; const x = G.BERCOS[b].x;
        n.tr = curva([[n.x, n.z], [n.x + 420, n.z + 260], [500, -1130], [1010, -800], [1090, -470], [930, -230], [Math.min(780, x + 190), -118], [x, -112]]); n.h0 = n.h; this.esperas.push((this.t - n.tf) / 60);
      }
      return;
    }
    if (n.est === "chegando") {
      n.u += dt / 2700; const u = Math.min(1, n.u);
      if (u < 0.8) {
        const k = u / 0.8, s = n.tr.L * (k < 0.7 ? k * 1.22 : 0.854 + 0.146 * (1 - (1 - (k - 0.7) / 0.3) ** 2)); const r = n.tr.rumo(s, 90), fim = S((k - 0.8) / 0.2);
        const alvo = r + giro(r, Math.PI) * fim; n.h += giro(n.h, alvo) * Math.min(1, dt / 40); n.h = n.h; [n.x, n.z] = n.tr.em(s); n.vel = k < 0.9 ? 1 : 0.3;
      } else { n.h += giro(n.h, Math.PI) * Math.min(1, dt / 60); pose(bx, -112 + (cais + 112) * S((u - 0.8) / 0.2), n.h); n.vel = 0; }
      if (u >= 1) { n.est = "atracado"; pose(bx, cais, Math.PI); this.atraca(n); }
    } else if (n.est === "atracado") {
      if (n.port.every((p) => !p.tarefas.length && !p.prog.length)) { n.tfim ??= this.t; if (this.t - n.tfim > 900 && !this.navios.some((o) => o !== n && (o.est === "chegando" || o.est === "saindo"))) { n.port.forEach((p) => (p.navio = null)); n.est = "saindo"; n.u = 0; n.tr = null; this.rola(n); } }
    } else if (n.est === "saindo") {                          // rebocadores afastam, giram na bacia de evolução e o navio sai pelo norte
      n.u += dt / 3300; const u = n.u, gx = 690, gz = -330;
      if (u < 0.15) pose(bx, cais + (-135 - cais) * S(u / 0.15), Math.PI);
      else if (u < 0.5) { const k = (u - 0.15) / 0.35, m = S(k * 1.6), g = S((k - 0.35) / 0.65); pose(bx + (gx - bx) * m, -135 + (gz + 135) * S(k), Math.PI + Math.PI * g); n.vel = 0.2; }
      else { n.tr ??= curva([[gx, gz], [gx + 240, gz - 60], [980, -760], [560, -1330], [-700, -1900], [-2300, -2700], [-3400, -3600]]); const k = (u - 0.5) / 0.5, s = n.tr.L * k ** 1.35; const r = n.tr.rumo(s, 90); n.h += giro(n.h, r) * Math.min(1, dt / 45); [n.x, n.z] = n.tr.em(s); n.vel = 1; }
      if (u >= 1) { n.est = "foi"; for (const b of n.baias) for (const p of b.pilhas) for (const c of p) this.some(c); }
    }
  }
  rola(n) {                                                    // quem perdeu o navio embarca no próximo
    const px = this.navios.find((o) => o.est === "previsto"); if (!px) return;
    for (const c of this.cont) {
      if (c.dest === n) { c.dest = px; if (px.rec != null) { px.rec++; px.trb++; } }
      if (c.tipo === "exp" && c.navio === n && c.loc.t !== "navio") { c.navio = px; c.pedido = false; if (px.rec != null) { px.rec++; if (c.trb) px.trb++; } }
    }
  }
  some(c) { c.foi = true; this.cont.delete(c); this.sairam.push(c); }
  posNavio(n, b, r, a) {
    const oz = (r - (b.larg - 1) / 2) * 2.55, s = Math.sin(n.h), k = Math.cos(n.h);
    return { x: n.x + k * b.ox - s * oz, z: n.z + s * b.ox + k * oz, y: G.DECK + a * G.CH, h: n.h };
  }

  // Portêiner: descarrega no trator que espera, ou embarca o que o trator trouxe
  passoPort(p, dt) {
    const quer = p.navio && p.navio.est === "atracado" ? 0 : 1;           // lança sobe quando não há navio
    if (p.lanca !== quer) { p.lanca += Math.sign(quer - p.lanca) * dt / 260; if (Math.abs(p.lanca - quer) < dt / 200) p.lanca = quer; if (quer && !p.prog.length) { p.z += Math.sign(18 - p.z) * Math.min(Math.abs(18 - p.z), 3 * dt); p.y += Math.sign(G.ALTO - p.y) * Math.min(Math.abs(G.ALTO - p.y), dt); } if (!quer && p.lanca > 0) return; }
    for (const v of p.fila) { if (v.oc) v.oc.alvo = this.baiaPort(p); v.pronto = this.naBaia(v); }
    if (!p.prog.length && p.tarefas.length && !(this.cheio && p.tarefas[0].op === "U")) {
      const j = p.tarefas[0], n = p.navio, vez = () => p.fila.find((v) => v.op === j.op && v.pronto);
      const pil = j.b.pilhas[j.r], topo = this.posNavio(n, j.b, j.r, j.op === "U" ? pil.length - 1 : pil.length);
      if (j.op === "U") {
        let v; p.prog.push({ y: G.ALTO }, { x: topo.x, z: topo.z }, { y: topo.y }, { espera: 24 },
          { faz: () => { const c = pil.pop(); this.pega(p, c); c.etapa = 1; } }, { y: G.ALTO }, { z: G.LANE_U }, { y: 9 }, { ate: () => (v = vez()) }, { y: 1.5 }, { espera: 18 },
          { faz: () => { const c = p.seg; this.poeVeic(p, v); c.etapa = 2; n.desc++; this.fimPort(p); this.ttLeva(p, v, c); } }, { y: 9 });
      } else {
        let v; p.prog.push({ y: G.ALTO }, { x: topo.x, z: G.LANE_L }, { ate: () => (v = vez()) }, { y: 1.5 }, { espera: 18 },
          { faz: () => { const c = v.leva; v.leva = null; this.pega(p, c); p.naMao = true; c.etapa = 4; p.fila.splice(p.fila.indexOf(v), 1); this.livre(v, { t: "cais" }); } }, { y: G.ALTO }, { z: topo.z }, { y: topo.y }, { espera: 24 },
          { faz: () => { const c = p.seg; p.seg = null; pil.push(c); c.loc = { t: "navio", n, b: j.b, r: j.r }; c.etapa = 5; c.tFim = this.t; this.sujos.add(c); n.emb++; this.fimPort(p); } });
      }
    }
    this.roda(p, dt);
  }
  fimPort(p) { p.naMao = false; p.tarefas.shift(); this.movs.push(this.t); }
  livre(v, em) { v.cais = v.tVez = null; v.est = "livre"; v.em = em; v.ocioso = 0; v.op = null; v.dest = null; }
  ttLeva(p, v, c) {
    if (p.fila.includes(v)) p.fila.splice(p.fila.indexOf(v), 1);
    const b = c.previsto && c.previsto.n + c.previsto.res < G.BAYCAP && this.cabe(c.previsto.q.pista, c.previsto.x) ? c.previsto : this.escolheBaia(c, v.x);
    if (!this.cabe(b.q.pista, b.x)) { v.vez = () => this.ttLeva(p, v, c); return; } // pátio sem lugar para mais um: espera no cais
    v.vez = null; b.res++; if (b.tag == null) b.tag = this.tag(c);
    v.dest = v.cais = null; v.op = null; c.destino = b;
    this.vaiBaia(v, b, { tipo: "entra", v, feito: () => this.livre(v, { t: "quadra", b }) });
  }
  // despacho: quantos tratores cada portêiner precisa ter a caminho
  despacha() {
    const ativos = this.port.filter((p) => p.tarefas.length); if (!ativos.length) return;
    const janela = Math.max(1, Math.min(6, Math.floor(this.tt.length / ativos.length)));
    const livres = this.tt.filter((v) => v.est === "livre" || v.volta); if (!livres.length) return;
    for (let i = 0; i < janela; i++) for (const p of ativos) {
      if (i >= p.tarefas.length) continue;
      const pre = p.tarefas.slice(0, i + 1), op = p.tarefas[i].op, precisa = Math.min(op === "L" ? 6 : 4, pre.filter((j) => j.op === op).length) - (op === "L" && p.naMao ? 1 : 0), tem = this.tt.reduce((s, v) => s + (v.dest === p && v.op === op), 0);
      if (tem >= precisa || !this.podeVir(p, op) || (op === "U" && !this.cabeCais(p, op))) continue;
      let c = null; if (op === "L") { c = this.escolheExp(p.navio); if (!c) { if (!tem) for (const e of p.navio.exp) if (!e.pedido && e.loc.t === "patio") e.loc.b.q.pista.guarda = this.t + 20; continue; } } // portêiner sem nenhum trator: os caminhões cedem a faixa
      const ax = c ? c.loc.b.x : p.x; let v = null, d = 1e9;
      for (const o of livres) { if (o.dest || (o.est !== "livre" && !(o.volta && this.desvia(o, true)))) continue; const pi = c ? c.loc.b.q.pista : null, k = Math.abs(o.x - ax) + Math.abs(o.z - (c ? c.loc.b.q.zb : 20)) + (o.oc && o.oc.pi === pi && (ax - o.x) * pi.d < 0 ? 350 : 0) + (o.est === "livre" ? 0 : 60); if (k < d) { d = k; v = o; } }
      if (!v) return;
      v.dest = p; v.op = op;
      const noCais = () => { const vez = v.tVez ??= this.t; if (!this.tt.some((o) => o !== v && o.vez && o.dest === p && o.op === op && o.tVez < vez) && this.cabeCais(p, op) && (!v.volta || this.desvia(v, true))) { v.vez = v.tVez = null; this.vaiCais(v, p, op); } else v.vez = noCais; }; // cais cheio: espera na baia do pátio
      if (op === "U") noCais();
      else { c.pedido = true; const b = c.loc.b; this.vaiBaia(v, b, { tipo: "sai", v, c, feito: () => { c.etapa = 3; noCais(); } }); }
    }
  }
  escolheExp(n) {
    let m = null, nota = 1e9; const faltam = new Map(); for (const c of n.exp) if (!c.pedido && c.loc.t === "patio") faltam.set(c.loc.b, (faltam.get(c.loc.b) || 0) + 1); // esvazia por igual, e antes as baias do começo da faixa, onde só cabe um trator por vez
    const sep = this.P.estrategia === "separar";
    for (const c of n.exp) { if (c.pedido || c.loc.t !== "patio" || !this.cabe(c.loc.b.q.pista, c.loc.b.x)) continue; const s = sep ? this.acima(c).filter((k) => !k.pedido).length + c.loc.b.q.pista.oc.length * 0.7 - faltam.get(c.loc.b) * (0.3 + 0.6 / Math.max(1, Math.abs(c.loc.b.x - NOS[c.loc.b.q.pista.sobe][0]) / 27)) : this.rnd(); if (s < nota) { nota = s; m = c; } }
    return m;
  }

  // ---------- caminhões ----------
  hora() { return (((this.t / 3600 + G.HORA0) % 24) + 24) % 24; }
  // com hora marcada as chegadas se espalham pelo dia; sem ela, seguem a procura
  proximo() { const m = 3600 / Math.max(1, this.P.caminhoes); return this.P.agendado ? m * (0.6 + 0.8 * this.rnd()) : m / PROCURA[this.hora() | 0] * (0.35 + 1.3 * this.rnd()); }
  chegaCaminhao() {
    if ((this.filaGate.at(-1)?.d ?? 0) + 19 > FILA.L - 5) return; // via de acesso cheia: o caminhão nem chega a entrar na cena
    const v = { ...VEIC, rp: [], esq: [], tipo: "cam", id: ++this.nid, cor: (this.rnd() * 6) | 0, vel: 5.5, h: Math.PI, est: "fila", d: Math.min(FILA.L - 5, Math.max(1700, (this.filaGate.at(-1)?.d ?? 0) + 19)), tFila: this.t, caminho: [] };
    if (this.P.agendado) v.hora = Math.floor(this.hora() + (this.rnd() < 0.7 ? 0.2 : this.rnd() < 0.5 ? 1 : -1) + 24) % 24; // janela de 1 h; aceita até 1 h antes e 2 h depois
    if (this.rnd() < G.VAZ.parte && this.cam.filter((k) => k.dep).length < 5) { this.pedeVazio(v); this.poeFila(v); this.filaGate.push(v); this.cam.push(v); return; }
    // entrega de exportação só até 12 h antes do navio (deadline), deixando lugar para o transbordo
    const alvo = this.rnd() < 0.5 && !this.cheio && this.navios.filter((n) => n.est === "previsto" && n.eta - this.t > G.DEADLINE && this.conta(n).rec - n.trb < n.E * (1 - G.TRANSB))[0];
    if (alvo) { alvo.rec++; const c = this.novoCont({ tipo: "exp", navio: alvo, ...this.carga(0.2) }); v.leva = c; c.loc = { t: "veic", v }; v.op = "entrega"; }
    else {                                                       // retirada agendada: o caminhão já vem com o contêiner definido
      v.op = "retira"; const lista = [...this.cont].filter((c) => c.tipo === "imp" && c.loc.t === "patio" && !c.pedido);
      if (lista.length) { v.quer = lista[Math.floor(this.rnd() ** 1.6 * lista.length)]; v.quer.pedido = true; }
    }
    this.poeFila(v); this.filaGate.push(v); this.cam.push(v);
  }
  poeFila(v) {
    v.tr = FILA; v.s = FILA.L - v.d; this.pose(v); if (v.leva) this.sujos.add(v.leva);
  }
  passoGate(dt) {
    if (this.t >= this.proxCam) { this.chegaCaminhao(); this.proxCam = this.t + this.proximo(); }
    this.filaGate.forEach((v, i) => { let a = i ? this.filaGate[i - 1].d + 17.6 : 0; if (a > D_VAZIO - 44 && a < D_VAZIO && v.d >= D_VAZIO) a = D_VAZIO; if (v.dep) a = Math.max(a, D_VAZIO); // não para na entrada do pátio de vazios
      const u = this.ultimo; if (!i && u && u.est === "andando" && dist([u.x, u.z], [v.x, v.z]) < 18.5) a = v.d; const w = this.desviou; if (w && v.d > D_VAZIO - 8 && v.d < D_VAZIO + 40) { if (w.est === "foi" || w.x > 512) this.desviou = null; else if (dist([w.x, w.z], [v.x, v.z]) < 21) a = v.d; } if (v.d > a) { v.d = Math.max(a, v.d - v.vel * dt * (v.d - a > 60 ? 1.9 : 0.9)); } this.poeFila(v); });
    this.saiProVazio();
    if (this.gateParado > 0) { this.gateParado -= dt; return; }
    for (let i = 0; i < this.P.gates; i++) {
      const v = this.gates[i], x = G.GATE.lanes[i];
      if (v) { if (v.est === "gate" && (v.ocr -= dt) <= 0) { if (this.entra(v) !== false) this.gates[i] = null; } continue; }
      const f = this.filaGate[0]; if (!f || f.d > 0.5 || (this.ultimo && dist([this.ultimo.x, this.ultimo.z], [x, G.GATE.z]) < 17)) continue;
      this.filaGate.shift(); f.espera = (this.t - f.tFila) / 60; this.gates[i] = f; this.ultimo = f; f.tr = new Rota(FILA.p.slice(-60)); f.s = f.tr.L;
      this.segue(f, [{ c: FILA.em(FILA.L) }, { c: [x + (x < 440 ? 9 : 3), 236] }, { c: [x, x === 433.4 ? 227 : 223] }, { c: [x, G.GATE.z], m: 1 }, { c: [x, G.GATE.z - 16] }], () => { f.est = "gate"; f.ocr = 45 + this.rnd() * 60; });
    }
  }
  entra(v) {
    v.tIn ??= this.t; let b;
    if (v.op === "entrega") { const c = v.leva; b = this.escolheBaia(c, 440); if (b.q.pista.guarda > this.t || !this.cabe(b.q.pista, b.x)) return false; c.etapa = 1; c.destino = b; b.res++; if (b.tag == null) b.tag = this.tag(c); }
    else {
      if (!v.quer) return this.vaiEmbora(v, null);
      b = v.quer.casa ?? v.quer.loc.b; if (b.q.pista.guarda > this.t || !this.cabe(b.q.pista, b.x)) return false;                           // "casa" guarda a baia mesmo durante uma remoção
    }
    this.vaiBaia(v, b, v.op === "entrega" ? { tipo: "entra", v, feito: () => this.vaiEmbora(v, b) } : { tipo: "sai", v, c: v.quer, feito: () => { v.leva.etapa = 4; this.vaiEmbora(v, b); } });
  }
  // saída: (scanner) -> gate OUT -> vaga de conferência -> avenida
  vaiEmbora(v, b) {
    if (b && v.leva && !v.leva.vazio && this.rnd() < 0.15) this.paraScan++; // sorteio de 15% das retiradas. Vai um de cada vez: com o scanner ocupado, o sorteado é o próximo a sair do pátio
    const scan = b && v.leva && this.paraScan > 0 && !this.cam.some((k) => k.noScan); if (scan) { this.paraScan--; v.noScan = true; } const o = this.origem(v), nos = MALHA.rota(o.p, o.sai, [scan ? "s7" : "c2"], scan ? [G.SCAN.x, 262] : [186, 240]), pre = o.pre(nos[1]);
    const E = (x) => this.viagem(pre, nos, { prox: scan && "c3", E: scan ? [{ c: [G.SCAN.x, 262], o: 1.9, m: 1 }, { c: [G.SCAN.x + 20, 262] }] : [{ c: [x, 231] }, { c: [x, G.SAIDA.z], m: 1 }, { c: [x, G.SAIDA.z + 20] }] });
    this.segue(v, E(G.SAIDA.lanes[0]), scan ? () => { v.est = "scanner"; v.scan = 120; this.filaScan.push(v); } : null); v.em = { t: "rua" }; this.saindo(v, o, pre);
    if (!scan) { v.sPi = this.antes(v, v.tr.de.get(v.ents.find((e) => e.no === "c2")) - 13); v.alvoS = v.sPi; v.faixa = E; }
  }
  // vagas da conferência: entra pelo corredor do meio, para e sai de frente pelo corredor de fora
  vagaConf(i) { const z = 277 + (i >> 1) * 3.8; return i % 2 ? { x: 156, z, d: -1, fora: 135.4 } : { x: 184, z, d: 1, fora: 204.6 }; }
  confere(v) {
    const livre = (r) => { for (let i = r; i < 56; i += 2) if (!this.vagas[i]) return i; return null; }, i = livre(0) ?? livre(1); if (i == null) return false;
    this.vagas[i] = v; v.nv = i; const d = this.vagaConf(i), [x, z] = v.tr.em(v.s);
    const E = v.doScan ? [{ c: [x, 262], o: 1.9 }, { c: [170, 262], z: 1 }] : [{ c: [x, z] }, { c: [x, 251] }, { c: [177.5, 263], z: 1 }, { c: [170, 271] }];
    this.segue(v, [...E, { c: [170, d.z], r: 8, z: 1 }, { c: [d.x, d.z], m: 1 }, { c: [d.x + 12 * d.d, d.z] }], () => { v.est = "confere"; v.ocr = G.CONF * (0.7 + 0.6 * this.rnd()); }); return true;
  }
  passoCaminhoes(dt) {
    for (const v of this.filaScan) if ((v.scan -= dt) <= 0) { v.doScan = true; this.segue(v, [{ c: [G.SCAN.x, 262], o: 1.9 }, { c: [112, 262], o: 1.9, m: 1 }, { c: [130, 262] }], () => { v.noScan = false; v.est = "saida"; v.ocr = 35; }); }
    this.filaScan = this.filaScan.filter((v) => v.scan > 0);
    for (const v of this.cam) {
      if (v.faixa && v.est === "andando" && v.s > v.sPi - 20) { // escolhe a cabine livre do gate OUT
        const x = G.SAIDA.lanes.find((l) => !this.cam.some((o) => o !== v && o.lane === l)); if (x == null) { v.bloq = null; continue; }
        v.lane = x; this.troca(v, v.faixa(x)); v.faixa = null; v.alvoS = v.tr.de.get(v.ents.find((e) => e.m)); v.fim = () => { v.est = "saida"; v.ocr = 35; };
      }
      if (v.lane && v.passou && dist([v.x, v.z], [v.lane, G.SAIDA.z]) > 19) v.lane = v.passou = null;
      if (v.est === "saida" && (v.ocr -= dt) <= 0) { v.passou = true; if (!v.leva) this.fimCam(v); else this.confere(v); }
      else if (v.est === "confere" && (v.ocr -= dt) <= 0) { const d = this.vagaConf(v.nv), i = v.nv; this.fimCam(v, [{ c: [d.x, d.z] }, { c: [d.fora, d.z], r: 8, z: 1 }, { c: [d.fora, 262], o: RUA, z: 1 }, ...(d.d < 0 ? [{ c: [177.5, 262], o: RUA, z: 1 }] : [])]); v.nvSai = i; }
      if (v.nvSai != null && dist([v.x, v.z], [this.vagaConf(v.nvSai).x, this.vagaConf(v.nvSai).z]) > 20) { this.vagas[v.nvSai] = null; v.nvSai = null; }
    }
    if (this.cam.some((v) => v.est === "foi")) this.cam = this.cam.filter((v) => v.est !== "foi");
  }

  fimCam(v, antes) {
    this.ciclos.push((this.t - v.tIn) / 60); if (this.ciclos.length > 40) this.ciclos.shift();
    if (v.leva) v.leva.etapa = 5; const [x, z] = v.tr.em(v.s);
    this.segue(v, [...(antes || [{ c: [x, z] }, { c: [x, 262], o: RUA, z: 1 }]), ...VOLTA.slice(1).map((c) => ({ c, o: RUA }))], () => { v.est = "foi"; if (v.leva) this.some(v.leva); }, 12);
  }

  // ---------- pátio de vazios ----------
  // O caminhão sai da fila antes do gate, para ao lado da reach stacker e vai embora pela avenida. Uns devolvem vazio, outros buscam um para encher.
  encheVazios() {
    const V = G.VAZ; this.vaz = Array.from({ length: V.nx }, () => Array.from({ length: V.nz }, () => [])); this.desviou = null;
    this.vaz.forEach((col, i) => { let n = Math.round(V.nz * V.alto * (0.45 + this.rnd() * 0.3)); for (const [r, p] of col.entries()) while (p.length < V.alto && n-- > 0) this.guardaVazio(this.novoCont({ tipo: "vaz", vazio: true, etapa: 1 }), i, r); });
    this.reach = V.col.map(([a, b], id) => ({ tipo: "reach", id, lo: a, hi: b, x: V.x0 + (a + b) / 2 * 12.7, z: V.meio, y: 6, h: -Math.PI / 2, v: { x: 2.6, z: 1.9, y: 0.5, h: 0.22 }, prog: [], seg: null, fila: [], atual: null }));
  }
  guardaVazio(c, i, r) { this.vaz[i][r].push(c); c.loc = { t: "vaz", i, r }; this.sujos.add(c); }
  nVaz(i) { return this.vaz[i].reduce((s, p) => s + p.length, 0); }
  pedeVazio(v) {
    const V = G.VAZ, cols = V.col.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)), tot = cols.reduce((s, i) => s + this.nVaz(i), 0) / (cols.length * V.nz * V.alto);
    const conta = (i, op) => this.cam.filter((k) => k.dep && k.col === i && k.op === op).length, traz = this.rnd() < 1 - tot;   // pátio cheio: mais gente busca do que devolve
    const g = this.reach.reduce((a, b) => (b.fila.length < a.fila.length || (b.fila.length === a.fila.length && this.rnd() < 0.5) ? b : a)), l = cols.filter((i) => i >= g.lo && i <= g.hi), saldo = (i) => this.nVaz(i) + (traz ? conta(i, "devolve") : -conta(i, "busca"));
    v.dep = g; v.op = traz ? "devolve" : "busca"; v.col = l.reduce((a, b) => ((traz ? saldo(b) < saldo(a) : saldo(b) > saldo(a)) ? b : a));
    if (traz) { const c = this.novoCont({ tipo: "vaz", vazio: true, etapa: 0 }); v.leva = c; c.loc = { t: "veic", v }; }
  }
  saiProVazio() {
    const k = this.filaGate.findIndex((v) => v.dep && v.d <= D_VAZIO + 0.1); if (k < 0 || (this.desviou && dist([this.desviou.x, this.desviou.z], [this.filaGate[k].x, this.filaGate[k].z]) < 24)) return; const v = this.filaGate[k], x = G.VAZ.x0 + v.col * 12.7, z = G.VAZ.via;
    this.filaGate.splice(k, 1); this.desviou = v; v.tr = new Rota(FILA.p); v.s = FILA.L - v.d; const [a, b] = FILA.em(v.s);
    this.segue(v, [{ c: [a, b] }, { c: [497, 353.5], r: 22 }, { c: [516, z], r: 18 }, { c: [x, z], m: 1 }, { c: [x + 20, z] }], () => { v.est = "vazio"; v.dep.fila.push(v); });
  }
  passoReach(g, dt) {
    if (!g.prog.length) {
      g.atual = g.fila.shift() || null; const v = g.atual, V = G.VAZ;
      if (v) {
        const x = V.x0 + v.col * 12.7, col = this.vaz[v.col], cima = V.via - V.braco, para = (z, y) => ({ z, y }), sul = { h: Math.PI / 2 }, norte = { h: -Math.PI / 2 }, longe = Math.abs(x - g.x) > 0.5;
        g.prog.push({ z: V.meio, y: 6 }); if (longe) g.prog.push({ h: x > g.x ? 0 : Math.PI }, { x });
        const vai = () => { this.segue(v, [{ c: [v.x, V.via] }, ...SAI_VAZIO.map((c) => ({ c, r: 14 }))], () => { v.est = "foi"; if (v.leva) this.some(v.leva); }); };
        if (v.op === "devolve") {
          let r, y; g.prog.push(sul, { y: 3.2 }, { z: cima }, { y: 1.5 }, { espera: 14 }, { faz: () => { const c = v.leva; v.leva = null; this.pega(g, c); vai(); } }, { y: 4 }, { z: V.meio }, norte,
            { faz: () => { r = col.findIndex((p) => p.length < V.alto); if (r < 0) r = V.nz - 1; y = col[r].length * G.CH; const z = V.z0 + r * 2.55 + V.braco; g.prog.splice(1, 0, para(z + 3.2, y + 0.7), { z }, { y }, { espera: 9 }, { faz: () => { const c = g.seg; g.seg = null; this.guardaVazio(c, v.col, r); c.etapa = 1; } }, { y: y + 0.8 }, { z: V.meio }); } });
        } else {
          const r = col.findLastIndex((p) => p.length); if (r < 0) { g.prog = []; vai(); return; } const y = (col[r].length - 1) * G.CH, z = V.z0 + r * 2.55 + V.braco;
          g.prog.push(norte, para(z + 3.2, y + 0.8), { z }, { y }, { espera: 12 }, { faz: () => this.pega(g, col[r].pop()) }, { y: y + 0.8 }, { z: V.meio }, sul, { y: 3.2 }, { z: cima }, { y: 1.5 }, { espera: 12 }, { faz: () => { this.poeVeic(g, v); v.leva.etapa = 2; vai(); } }, { y: 4 }, { z: V.meio });
        }
      } else if (Math.abs(g.y - 6) > 0.1) g.prog.push({ y: 6 });
    }
    this.roda(g, dt); if (g.seg) this.sujos.add(g.seg);
  }

  // ---------- relógio ----------
  passo(dt) {
    this.t += dt;
    this.agenda();
    if (!(this.t < this.proxUso)) { this.proxUso = this.t + 10; this.uso = 0; for (const q of this.quadras) for (const b of q.baias) this.uso += b.n + b.res; }
    this.cheio = this.uso > this.nBaias * G.BAYCAP * 0.97;        // sem espaço seguro: descarga e entregas esperam
    for (const n of this.navios) this.passoNavio(n, dt);
    if (this.navios[0]?.est === "foi" || this.navios.some((n) => n.est === "foi")) this.navios = this.navios.filter((n) => n.est !== "foi");
    this.despacha();
    for (const p of this.port) this.passoPort(p, dt);
    for (const g of this.rtg) this.passoRTG(g, dt);
    for (const g of this.reach) this.passoReach(g, dt);
    this.passoGate(dt);
    for (const pi of this.pistas) if (pi.oc.length) this.passoPista(pi);
    const todos = [...this.tt, ...this.cam];
    this.cabeu = null; for (const v of this.tt) if (v.vez) v.vez();
    for (const v of todos) { if (v.pede) this.pedeFaixa(v, dt); if (v.est === "andando" || v.oc) this.anda(v, dt, todos); this.caixa(v); }
    for (const v of this.tt) if (v.est === "livre" && v.em.t !== "pat" && (v.ocioso += dt) > 3) this.estaciona(v); // sem serviço, desocupa a faixa
    this.passoCaminhoes(dt); this.vigia();
    if (this.t >= this.proxAmostra) {                          // histórico para os gráficos: um ponto a cada 10 min
      this.proxAmostra = Math.max(this.proxAmostra + 600, this.t); const k = this.numeros(); this.serie.push({ t: this.t, mph: k.mph, fila: k.fila, patio: k.patio }); if (this.serie.length > 145) this.serie.shift();
    }
    while (this.movs[0] < this.t - 3600) this.movs.shift();
    while (this.hist[0]?.t < this.t - 4 * 3600) this.hist.shift();
  }

  muda(k, v) {
    this.P[k] = v;
    if (k === "tratores") this.ajustaTT();
    if (k === "caminhoes" || k === "agendado") this.proxCam = Math.min(this.proxCam, this.t + this.proximo());
    if (k === "intervalo") { let e = null; for (const n of this.navios) if (n.est === "previsto") { n.eta = e == null ? Math.min(n.eta, this.t + v * 3600) : e + v * 3600; e = n.eta; } if (e != null) this.proxNavio = e + v * 3600; }
  }
  pos(c) {
    const l = c.loc;
    if (l.t === "patio") return { x: l.b.x, z: this.zFila(l.b.q, l.r), y: l.b.pilhas[l.r].indexOf(c) * G.CH, h: 0 };
    if (l.t === "vaz") return { x: G.VAZ.x0 + l.i * 12.7, z: G.VAZ.z0 + l.r * 2.55, y: this.vaz[l.i][l.r].indexOf(c) * G.CH, h: 0 };
    if (l.t === "maq" && l.m.tipo === "reach") return { x: l.m.x + Math.cos(l.m.h) * G.VAZ.braco, z: l.m.z + Math.sin(l.m.h) * G.VAZ.braco, y: l.m.y, h: l.m.h + Math.PI / 2 };
    if (l.t === "maq") return { x: l.m.x, z: l.m.z, y: l.m.y, h: 0 };
    if (l.t === "veic") return { x: l.v.x, z: l.v.z, y: 1.5, h: l.v.h };
    return this.posNavio(l.n, l.b, l.r, l.b.pilhas[l.r].indexOf(c));
  }
  // Caminho que ainda falta para um contêiner, em pontos [x, y, z]. É previsão: usa as mesmas regras da operação.
  trajeto(c) {
    const o = this.pos(c), P = [[o.x, o.y + 1.3, o.z]], l = c.loc, chao = (pts) => pts.forEach((q) => P.push([q[0], 2.8, q[1]])), imp = c.tipo === "imp"; let fim = null;
    const guarda = (b) => {                                    // da faixa do caminhão até a vaga
      const r = this.fileiraBaixa(b), z = this.zFila(b.q, Math.max(0, r)), y = b.pilhas[Math.max(0, r)].length * G.CH; P.push([b.x, 2.8, b.q.zs], [b.x, 17.3, b.q.zs], [b.x, 17.3, z], [b.x, y + 1.3, z]); fim = { x: b.x, y, z, h: 0 };
    };
    const aBordo = (p) => { const n = p.navio, j = p.tarefas.find((t) => t.op === "L"), q = n && j ? this.posNavio(n, j.b, j.r, j.b.pilhas[j.r].length) : null, x = q ? q.x : p.x; P.push([x, 2.8, G.LANE_L], [x, G.ALTO + 1.3, G.LANE_L]); if (q) { P.push([x, G.ALTO + 1.3, q.z], [x, q.y + 1.3, q.z]); fim = q; } };
    const chaoDe = (o, d) => { const l = this.previsao(o, d); if (l) chao(l); };
    const saida = (b) => { P.push([b.x, 17.3, b.q.zs], [b.x, 2.8, b.q.zs]); chaoDe({ pi: b.q.pista, x: b.x }, { saida: 1 }); fim = { x: G.SAIDA.lanes[0], y: 1.5, z: G.SAIDA.z, h: Math.PI / 2 }; };
    if (c.tipo === "vaz") { if (l.t === "veic") chao(l.v.caminho.slice(l.v.k)); return { P, fim: null }; }
    if (imp && (l.t === "navio" || (l.t === "maq" && l.m.tipo === "port"))) {
      const b = (c.previsto ??= this.escolheBaia(c, o.x)); P.push([o.x, G.ALTO + 1.3, o.z], [o.x, G.ALTO + 1.3, G.LANE_U], [o.x, 2.8, G.LANE_U]);
      chaoDe({ pi: this.cais[o.x < 351 ? 0 : 1].U, x: o.x }, { pi: b.q.pista, x: b.x }); guarda(b);
    } else if (l.t === "veic") {
      chao(l.v.caminho.slice(l.v.k)); if (c.destino) guarda(c.destino); else if (l.v.dest) aBordo(l.v.dest); else fim = P.length > 1 ? { x: P.at(-1)[0], y: 1.5, z: P.at(-1)[2], h: 0 } : null;
    } else if (l.t === "maq") {
      const g = l.m; if (g.tipo === "port") { const j = g.tarefas[0]; if (j && g.navio) { const q = this.posNavio(g.navio, j.b, j.r, j.b.pilhas[j.r].length); P.push([q.x, G.ALTO + 1.3, o.z], [q.x, G.ALTO + 1.3, q.z], [q.x, q.y + 1.3, q.z]); fim = q; } }
      else if (c.destino) guarda(c.destino); else if (imp) saida(c.casa); else P.push([o.x, 17.3, o.z], [o.x, 17.3, g.q.zs], [o.x, 2.8, g.q.zs]);
    } else if (l.t === "patio") {
      P.push([o.x, 17.3, o.z]);
      if (imp) saida(l.b); else { const n = c.navio, p = n && n.port ? n.port.reduce((a, q) => (Math.abs(q.x - o.x) < Math.abs(a.x - o.x) ? q : a)) : null; P.push([l.b.x, 17.3, l.b.q.zs], [l.b.x, 2.8, l.b.q.zs]); if (p) { chaoDe({ pi: l.b.q.pista, x: l.b.x }, { pi: this.cais[p.berco].L, x: p.x }); aBordo(p); } }
    }
    return { P, fim };
  }
  sobre(c) {                                                   // quem precisa sair antes
    if (c.loc.t === "patio") return this.acima(c); if (c.loc.t === "vaz") { const p = this.vaz[c.loc.i][c.loc.r]; return p.slice(p.indexOf(c) + 1); } if (c.loc.t !== "navio") return []; const p = c.loc.b.pilhas[c.loc.r]; return p.slice(p.indexOf(c) + 1);
  }
  numeros() {
    const n = this.quadras.reduce((s, q) => s + q.baias.reduce((a, b) => a + b.n, 0), 0), md = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    return {
      mph: this.movs.length, patio: n / (this.nBaias * G.ROWS * G.TIERS), noPatio: n, ciclo: md(this.ciclos), fila: this.filaGate.filter((v, i) => v.d < 18 * i + 60).length,
      remocao: this.hist.length ? this.hist.reduce((s, h) => s + h.r, 0) / this.hist.length : 0, fundeio: this.navios.filter((o) => o.est === "fundeio").length,
      ttLivre: this.tt.filter((v) => v.est === "livre").length,
    };
  }
}
if (typeof module !== "undefined") module.exports = { RUAS, macia, vagaTT, VAGAS_TT, Terminal, G, MALHA, ABRE, tracado, Rota, batem, PADRAO, QUADRAS, NOS, VIAS, CHEGA, VOLTA, FILA, sorteador, giro, asfalta, Trilha, curva };
