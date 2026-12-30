// Motor gráfico em WebGL2 puro, sem bibliotecas. Não sabe nada de porto: recebe moldes, instâncias e luz, e desenha.
// Passos por quadro: sombras (2 cascatas) -> reflexo da água -> cena em HDR com MSAA -> oclusão -> brilho -> tela.

const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  orto(r, n, f) { const o = new Float32Array(16); o[0] = 1 / r; o[5] = 1 / r; o[10] = 2 / (n - f); o[14] = (f + n) / (n - f); o[15] = 1; return o; },
  olha(e, a, u = [0, 1, 0]) {
    const z = V3.un(V3.sub(e, a)), x = V3.un(V3.vet(u, z)), y = V3.vet(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V3.esc(x, e), -V3.esc(y, e), -V3.esc(z, e), 1]);
  },
  inv(m) {
    const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G2 = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p, t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G2);
    return new Float32Array([(f * L - g * K + h * J) * t, (c * K - b * L - d * J) * t, (o * F - p * E + q * D) * t, (k * E - j * F - l * D) * t, (g * I - e * L - h * H) * t, (a * L - c * I + d * H) * t, (p * C - n * F - q * B) * t, (i * F - k * C + l * B) * t, (e * K - f * I + h * G2) * t, (b * I - a * K - d * G2) * t, (n * E - o * C + q * A) * t, (j * C - i * E - l * A) * t, (f * H - e * J - g * G2) * t, (a * J - b * H + c * G2) * t, (o * B - n * D - p * A) * t, (i * D - j * B + k * A) * t]);
  },
  ap(m, p) { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; },
};
const V3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], som: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vez: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  esc: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vet: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  un: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, k) => a.map((v, i) => v + (b[i] - v) * k),
};
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

// Materiais: número guardado no alfa da cor de cada vértice
const MAT = { FOSCO: 0, METAL: 1, VIDRO: 2, LUZ: 3, TINTA: 4, FOLHA: 5, PREDIO: 6, TELHA: 7, CASCO: 8, LETRA: 9, LUZV: 10, CONCRETO: 11, FAROL: 12 };

// ---------- moldes: geometria com índice, 20 bytes por vértice ----------
class Molde {
  constructor(cap = 512, parede = false) { this.f = new Float32Array(cap * 10); this.ix = []; this.n = 0; this.sd = 0; this.e = parede ? [] : null; this.at = null; }
  // parede ou água de telhado com medidas próprias: a,b embaixo, c,d em cima; e = [[u,v] x4], comprimento, altura e código do acabamento
  face(a, b, c, d, cor, m, nn, e, L, H, sd) { const i = this.n; this.quad(a, b, c, d, cor, m, nn); if (this.e) for (let k = 0; k < 4; k++) this.e[i + k] = [e[k][0], e[k][1], L, H, sd]; return this; }
  v(p, n, c, m) {
    let i = this.n * 10; if (i + 10 > this.f.length) { const f = new Float32Array(this.f.length * 2); f.set(this.f); this.f = f; } const f = this.f;
    f[i] = p[0]; f[i + 1] = p[1]; f[i + 2] = p[2]; f[i + 3] = n[0]; f[i + 4] = n[1]; f[i + 5] = n[2]; f[i + 6] = c[0]; f[i + 7] = c[1]; f[i + 8] = c[2]; f[i + 9] = m; return this.n++;
  }
  tri(a, b, c, cor, m = 0) { cor = typeof cor === "string" ? hex(cor) : cor; const n = V3.un(V3.vet(V3.sub(b, a), V3.sub(c, a))), i = this.v(a, n, cor, m); this.v(b, n, cor, m); this.v(c, n, cor, m); this.ix.push(i, i + 1, i + 2); return this; }
  quad(a, b, c, d, cor, m = 0, nn = null) { cor = typeof cor === "string" ? hex(cor) : cor; const n = nn || V3.un(V3.vet(V3.sub(c, a), V3.sub(d, b))), i = this.v(a, n, cor, m); this.v(b, n, cor, m); this.v(c, n, cor, m); this.v(d, n, cor, m); this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3); return this; }
  // oito cantos: base 0-3 (sentido horário visto de cima), topo 4-7
  hexa(p, cor, m = 0, pula = 0) {
    if (!(pula & 1)) this.quad(p[0], p[1], p[2], p[3], cor, m); if (!(pula & 2)) this.quad(p[7], p[6], p[5], p[4], cor, m);
    this.quad(p[4], p[5], p[1], p[0], cor, m); this.quad(p[5], p[6], p[2], p[1], cor, m); this.quad(p[6], p[7], p[3], p[2], cor, m); return this.quad(p[7], p[4], p[0], p[3], cor, m);
  }
  caixa(x, y, z, w, h, d, cor, m = 0, ry = 0) {               // y é a base
    const c = Math.cos(ry), s = Math.sin(ry), k = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]);
    return this.hexa([...k.map((q) => [q[0], y, q[1]]), ...k.map((q) => [q[0], y + h, q[1]])], cor, m);
  }
  viga(a, b, l, h, cor, m = 1) {                              // barra de seção retangular entre dois pontos
    const d = V3.un(V3.sub(b, a)); let lado = V3.un(V3.vet(Math.abs(d[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0], d)), cima = V3.vet(d, lado); lado = V3.vez(lado, l / 2); cima = V3.vez(cima, h / 2);
    const q = (p) => [V3.sub(V3.sub(p, lado), cima), V3.sub(V3.som(p, lado), cima), V3.som(V3.som(p, lado), cima), V3.som(V3.sub(p, lado), cima)], A = q(a), B = q(b);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], cor, m); }
    this.quad(A[3], A[2], A[1], A[0], cor, m); return this.quad(B[0], B[1], B[2], B[3], cor, m);
  }
  cil(a, b, r, cor, m = 1, n = 10, r2 = r, tampa = true) {
    cor = typeof cor === "string" ? hex(cor) : cor; const d = V3.un(V3.sub(b, a)), u = V3.un(V3.vet(Math.abs(d[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0], d)), w = V3.vet(d, u), i0 = this.n;
    for (let i = 0; i <= n; i++) { const t = i / n * 2 * Math.PI, e = V3.som(V3.vez(u, Math.cos(t)), V3.vez(w, Math.sin(t))); this.v(V3.som(a, V3.vez(e, r)), e, cor, m); this.v(V3.som(b, V3.vez(e, r2)), e, cor, m); }
    for (let i = 0; i < n; i++) { const k = i0 + i * 2; this.ix.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    if (tampa) for (const [p, rr, s] of [[a, r, -1], [b, r2, 1]]) { if (rr < 0.01) continue; const c = this.v(p, V3.vez(d, s), cor, m); for (let i = 0; i <= n; i++) { const t = i / n * 2 * Math.PI, e = V3.som(V3.vez(u, Math.cos(t)), V3.vez(w, Math.sin(t))); this.v(V3.som(p, V3.vez(e, rr)), V3.vez(d, s), cor, m); } for (let i = 1; i <= n; i++) this.ix.push(c, c + i, c + i + 1); }
    return this;
  }
  // letreiro: retângulo com texto do atlas. u,v (0..255) vão nos canais r,g; a linha do atlas em b
  letra(a, b, c, d, linha) { const n = V3.un(V3.vet(V3.sub(c, a), V3.sub(d, b))), i = this.v(a, n, [0, 255, linha], 9); this.v(b, n, [255, 255, linha], 9); this.v(c, n, [255, 0, linha], 9); this.v(d, n, [0, 0, linha], 9); this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3); return this; }
  dados() {
    const b = new ArrayBuffer(this.n * 20), f = new Float32Array(b), s = new Int8Array(b), u = new Uint8Array(b);
    for (let i = 0; i < this.n; i++) { const k = i * 10, o = i * 20; f[i * 5] = this.f[k]; f[i * 5 + 1] = this.f[k + 1]; f[i * 5 + 2] = this.f[k + 2]; for (let j = 0; j < 3; j++) { s[o + 12 + j] = Math.round(this.f[k + 3 + j] * 127); u[o + 16 + j] = this.f[k + 6 + j]; } u[o + 19] = this.f[k + 9]; }
    if (this.sd) for (let i = 0; i < this.n; i++) s[i * 20 + 15] = this.sd;
    let ex = null; if (this.e) { ex = new Int16Array(this.n * 4); this.e.forEach((q, i) => { for (let k = 0; k < 4; k++) ex[i * 4 + k] = Math.max(-32767, Math.min(32767, Math.round(q[k] * 16))); s[i * 20 + 15] = q[4]; }); }
    return { b, ex, ix: new Uint32Array(this.ix) };
  }
}

// ---------- shaders ----------
const CAB = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;precision highp sampler2DArray;
layout(std140) uniform Q{mat4 VP,VPi,S0,S1;vec4 olho,sol,corSol,ceuA,ceuH,ceuS,ambC,som,tela,nev;mat4 S2;};
#define TEMPO olho.w
#define RAIO sol.w
#define NOITE corSol.w
#define REFL som.w
// com suavização temporal: FASE é o quadro (0 a 15) e SEMMS vale 1 sem MSAA; sem ela, FASE é -1
#define FASE nev.z
#define SEMMS nev.w
// NIT: tamanho da imagem desenhada sobre o da tela. O detalhe some pelo pixel da tela, não pelo da imagem reduzida, porque a suavização temporal recupera o resto
#define NIT ceuS.w
`;
// camadas de texturas/materiais_*.jpg, na ordem de ferramentas/prepara_texturas.py
const CAMADA = { CONCRETO: 0, ASFALTO: 1, TERRA: 2, CONTEINER: 3, FERRUGEM: 4, REBOCO: 5, TELHA: 6, GRAMA: 7, CHAPA: 8 };
const LUZ = `
uniform sampler2DArray uMat,uRel,uNuvem;
// material fotografado: a cor é variação sobre a cor pintada (média 1) e o relevo inclina a normal pelo sentido das coordenadas u,v
vec3 fotoCor(vec2 u,float cam){vec3 c=texture(uMat,vec3(u,cam)).rgb*2.;return c*c;}
void foto(inout vec3 a,inout vec3 n,inout float br,vec3 p,vec2 u,float cam,float k,float rel){a*=mix(vec3(1.),fotoCor(u,cam),k);vec3 r=texture(uRel,vec3(u,cam)).xyz;vec2 m=(r.xy*2.-1.)*k*rel,dx=dFdx(u),dy=dFdy(u);
 vec3 a1=cross(dFdy(p),n),a2=cross(n,dFdx(p)),T=a1*dx.x+a2*dy.x,B=a1*dx.y+a2*dy.y;n=normalize(n+(T*m.x-B*m.y)*inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)));br*=mix(1.,exp2((.62-r.z)*3.5),k);}
// nuvens tiradas de fotos do céu: x densidade, y brilho, z estrelas. Camadas: dia, tarde, noite
vec3 ceuFoto(vec3 d,float cam,float lod){vec2 q=vec2(atan(d.z,d.x)*.15915494+.41+TEMPO*.00002,1.-asin(clamp(d.y,0.,1.))*.63661977);vec2 T=vec2(1024.,256.)*exp2(-lod),p=q*T+.5,i=floor(p),f=p-i;p=i+f*f*f*(f*(f*6.-15.)+10.);q=(p-.5)/T;q.y=clamp(q.y,.004,.996);return textureLod(uNuvem,vec3(q,cam),lod).xyz;}
uniform sampler2DShadow uS0,uS1,uS2;uniform sampler2D uRuido,uPocas;
float q2(float a){return a*a;}
float hh(vec2 p){p=fract(p*vec2(.1031,.1137));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec3 ceu(vec3 d,float disco){float y=max(d.y,0.),s=dot(normalize(d.xz+1e-5),normalize(sol.xz+1e-5)),w=pow(.5+.5*s,3.);
 vec3 h=mix(ceuH.rgb,ceuS.rgb,w*(1.-NOITE*.6)),m=mix(h,ceuA.rgb,.42);vec3 c=mix(h,m,smoothstep(0.,.14,y));c=mix(c,ceuA.rgb,smoothstep(.04,.62,y));
 float k=max(dot(d,sol.xyz),0.);return c+corSol.rgb*(pow(k,24.)*.035+pow(k,350.)*.35+disco*(pow(k,2600.)*2.2+smoothstep(.99984,.99997,k)*60.));}
vec3 nevoa(vec3 c,vec3 p){vec3 d=p-olho.xyz;float l=length(d);d/=l;float dens=nev.x*(1.+1.4*exp(-max(p.y,0.)*.02));vec3 e=exp(-l*dens*vec3(.72,.92,1.25)-q2(l*nev.y));float w=.5+.5*dot(normalize(d.xz+1e-5),normalize(sol.xz+1e-5));vec3 h=mix(ceuH.rgb,ceuS.rgb,w*w*w*(1.-NOITE*.6));return c*e+mix(h,ceuA.rgb,.05)*(1.-e);}
float grao(){return fract(52.98*fract(dot(gl_FragCoord.xy+5.588238*max(FASE,0.),vec2(.06711056,.00583715))));}
float amostra(sampler2DShadow s,vec3 q,float r){if(FASE>=0.){float g=grao()*6.2832;vec2 v=vec2(cos(g),sin(g))*r*1.1;return .5*(texture(s,vec3(q.xy+v,q.z))+texture(s,vec3(q.xy-v*.55,q.z)));}float k=texture(s,q);k+=texture(s,vec3(q.xy+r*vec2(.9,.4),q.z));k+=texture(s,vec3(q.xy+r*vec2(-.4,.9),q.z));k+=texture(s,vec3(q.xy+r*vec2(-.9,-.4),q.z));k+=texture(s,vec3(q.xy+r*vec2(.4,-.9),q.z));return k*.2;}
float sombra(vec3 p,vec3 n){if(REFL>.5)return 1.;vec3 lo=p-olho.xyz;if(dot(lo,lo)>1.21e6){vec3 g=(S2*vec4(p+n*som.z*1.2,1.)).xyz*.5+.5;return all(lessThan(abs(g.xy-.5),vec2(.495)))?texture(uS2,vec3(g.xy,g.z-.0006)):1.;}vec3 q=(S0*vec4(p+n*som.x*1.4,1.)).xyz*.5+.5;vec2 e=abs(q.xy-.5);
 float d=max(e.x,e.y);if(d<.485){float a=amostra(uS0,vec3(q.xy,q.z-.0004),1.3/tela.z);if(d<.44)return a;vec3 g=(S1*vec4(p+n*som.y*1.5,1.)).xyz*.5+.5;return mix(a,texture(uS1,vec3(g.xy,g.z-.0007)),(d-.44)/.045);}
 q=(S1*vec4(p+n*som.y*1.5,1.)).xyz*.5+.5;vec2 b=abs(q.xy-.5);float m=max(b.x,b.y),lg=1.;
 if(m>.46){vec3 g=(S2*vec4(p+n*som.z*1.2,1.)).xyz*.5+.5;if(all(lessThan(abs(g.xy-.5),vec2(.495))))lg=texture(uS2,vec3(g.xy,g.z-.0006));if(m>.495)return lg;}
 float r=.8/tela.w;if(FASE>=0.){float g=grao()*6.2832;vec2 v=vec2(cos(g),sin(g))*r;return mix(.5*(texture(uS1,vec3(q.xy+v,q.z-.0007))+texture(uS1,vec3(q.xy-v*.6,q.z-.0007))),lg,smoothstep(.46,.495,m));}float k=texture(uS1,vec3(q.xy+r*vec2(.8,.3),q.z-.0007))+texture(uS1,vec3(q.xy+r*vec2(-.7,.5),q.z-.0007))+texture(uS1,vec3(q.xy+r*vec2(0.,-.9),q.z-.0007));return mix(k/3.,lg,smoothstep(.46,.495,m));}
vec3 ambiente(vec3 n){vec3 cima=mix(ceuA.rgb,ceuH.rgb,.40)*.52,lado=ceuH.rgb*.32+ceuS.rgb*.10*max(0.,dot(n.xz,normalize(sol.xz+1e-5)));return mix(ambC.rgb,cima,n.y*.5+.5)+lado*(1.-abs(n.y))*.55;}
// luz pré-calculada (Motor.assaLuz): quanto céu o chão enxerga entre os prédios e a cor que ele rebate. Não depende do sol, então vale a qualquer hora
uniform sampler2D uChao,uAltura;
vec3 ambienteEm(vec3 n,vec3 p){vec2 q=(p.xz+n.xz*1.8-vec2(-900.,-160.))/vec2(2600.,1300.),e=min(q,1.-q);if(REFL>.5||min(e.x,e.y)<=0.)return ambiente(n);
 vec4 g=textureLod(uChao,q,0.);float s=clamp((p.y-textureLod(uAltura,q,0.).r)/26.,0.,1.),v=mix(.18,1.,mix(g.a,1.,s*(2.-s)));vec3 k=g.rgb*g.rgb*(corSol.rgb*max(sol.y,0.)*.318*(.25+.65*g.a)+ambiente(vec3(0.,1.,0.))*g.a)*(1.-.45*s);
 vec3 cima=mix(ceuA.rgb,ceuH.rgb,.40)*.52,lado=ceuH.rgb*.32+ceuS.rgb*.10*max(0.,dot(n.xz,normalize(sol.xz+1e-5)));vec3 r=mix(k+ambC.rgb*.25,cima*v,n.y*.5+.5)+(lado*v+k*.35)*(1.-abs(n.y))*.55;return mix(ambiente(n),r,smoothstep(0.,.03,min(e.x,e.y)));}
// refletores do porto (r) e postes da cidade (g)
vec3 pocas(vec3 p,vec3 n){if(NOITE<.01)return vec3(0.);vec2 u=(p.xz-vec2(-900.,-160.))/vec2(2600.,1300.);if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return vec3(0.);vec2 t=texture(uPocas,u+n.xz*.003).rg;t*=t;
 float a=(.55+.45*max(n.y,0.))*NOITE;return a*(t.r*vec3(1.05,1.,.86)*exp(-max(p.y-6.,0.)*.022)*1.25+t.g*vec3(1.25,.66,.26)*exp(-max(p.y,0.)*.07)*1.1);}
vec3 brdf(vec3 a,vec3 n,vec3 V,vec3 p,float f0,float br,float sh){vec3 h=normalize(V+sol.xyz);float nl=max(dot(n,sol.xyz),0.),fr=pow(1.-max(dot(n,V),0.),5.);
 vec3 c=a*(corSol.rgb*nl*sh*.318+ambienteEm(n,p)+pocas(p,n));c+=corSol.rgb*nl*sh*(f0+(1.-f0)*fr*.3)*pow(max(dot(n,h),0.),br)*(br+8.)*.02;
 if(REFL<.5&&br>45.){vec3 r=reflect(-V,n);r.y=abs(r.y);c+=ceu(r,0.)*(f0+(1.-f0)*fr)*min(1.,br*.006);}return c;}
vec3 raiox(vec3 c,vec3 a,vec3 n,vec3 p,float vivo){if(RAIO<.001)return c;float l=dot(a,vec3(.3,.5,.2));vec3 f=vec3(.009,.024,.040)+vec3(.075,.16,.235)*l*(.30+.70*max(n.y,0.)+.30*abs(n.x));float d=length(p-olho.xyz);f=mix(vec3(.004,.012,.022),f,exp(-d*.0011));
 vec3 v=a*(.75+.5*max(n.y,0.)+.25*abs(n.z))*1.15;return mix(c,mix(f,v,vivo),RAIO);}
`;
const VERT_OBJ = CAB + `
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;layout(location=2)in vec4 aC;
layout(location=3)in vec4 iA;layout(location=4)in vec4 iB;layout(location=5)in vec4 iC;
layout(location=6)in vec4 aE;
uniform mat4 uM;uniform float uPasso;out vec3 vP,vN,vL;flat out vec4 vC;flat out vec4 vT;out vec2 vU,vE;flat out vec3 vLH;
mat3 giro(float a){float c=cos(a),s=sin(a);return mat3(c,0.,s,0.,1.,0.,-s,0.,c);}
void main(){vec3 l=aP*iB.xyz,n=aN.xyz/iB.xyz;float c=cos(iB.w),s=sin(iB.w);l=vec3(l.x,c*l.y-s*l.z,s*l.y+c*l.z);n=vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);
 mat3 g=giro(iA.w);vec3 p=(uM*vec4(g*l+iA.xyz,1.)).xyz;float mt=floor(aC.a*255.+.5);
 if(mt==5.&&uPasso<.5)p.xz+=sin(TEMPO*1.3+p.xz*.21)*.10*aP.y*.12;
 vP=p;vN=mat3(uM)*(g*n);vL=aP;vC=vec4(aC.rgb,mt);vT=iC;vU=aC.rg;vE=aE.xy*.0625;vLH=vec3(aE.zw*.0625,floor(aN.w*127.+.5));gl_Position=VP*vec4(p,1.);}`;
const FRAG_OBJ = CAB + LUZ + `
in vec3 vP,vN,vL;flat in vec4 vC;flat in vec4 vT;in vec2 vU,vE;flat in vec3 vLH;out vec4 o;uniform sampler2D uAtlas;
float faixa(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
void main(){float fw=length(fwidth(vP))*NIT;if(REFL>.5&&vP.y<-3.02)discard;vec3 n=normalize(vN),V=normalize(olho.xyz-vP);if(dot(n,V)<0.)n=-n;float m=vC.a;vec3 a=pow(vC.rgb,vec3(2.2));float f0=.04,br=18.,vivo=min(vT.a,1.);
 if(m==4.||m==8.)a=vT.rgb;
 if(m==9.){float t=texture(uAtlas,vec2(vU.x,(vU.y*.92+.04+vC.b*255.)/16.)).r;if(t<.5)discard;a=vec3(.85);}
 vec3 e=vec3(0.);float d=length(vP-olho.xyz);float pf=1.-smoothstep(.03,.14,fw);vec3 gl=abs(cross(dFdx(vL),dFdy(vL)));vec2 ul=gl.y>max(gl.x,gl.z)?vL.xz:gl.x>gl.z?vL.zy*vec2(1.,-1.):vL.xy*vec2(1.,-1.);
 if(m==8.){float w=vP.y+3.;a=w<1.5?vec3(.15,.035,.028):a*(.94+.12*texture(uRuido,vec2(vP.x+vP.z,vP.y*3.)*.02).r);br=30.;f0=.045;}
 else if(m==1.||m==4.){br=36.;f0=.05;a*=.94+.12*texture(uRuido,(vP.xz+vP.yy)*.06).r;}
 else if(m==11.){float k=texture(uRuido,vP.xz*.03+vP.y*.05).r;a*=.75+.5*k;if(vP.y<-.6)a*=mix(.38,1.,smoothstep(-2.6,-.9,vP.y+k*.6));if(pf>0.){vec3 gw=abs(vN);foto(a,n,br,vP,(gw.y>max(gw.x,gw.z)?vP.xz:gw.x>gw.z?vP.zy:vP.xy)*.33,0.,pf,1.);}}
 else if(m==7.){float k=texture(uRuido,vP.xz*.021).r;
  if(vLH.y>.1){vec2 q=vE;float metal=step(.5,vLH.z),f1=1.-smoothstep(.04,.14,fw),f2=1.-smoothstep(.25,1.1,fw),v=texture(uRuido,vP.xz*.09).g; // u ao longo da cumeeira, v descendo a água
   a*=.74+.5*k;a=mix(a,a*vec3(.50,.47,.46),(1.-metal)*.75*smoothstep(.52,.85,v)*(.5+.5*f2));float pt=pf*(1.-metal);if(pt>0.)foto(a,n,br,vP,q*.235,6.,pt,1.);a*=1.-.40*f1*(1.-pt)*(.5+.5*sin(q.x*mix(28.,14.,metal)));f1*=1.-pt;a*=1.-.13*f2*step(.5,fract(q.x*1.05));a*=1.-.22*f1*(1.-metal)*(1.-smoothstep(.0,.35,fract(q.y*2.6)));
   a*=1.+.35*(1.-smoothstep(.15,.3+fw,q.y))*f2;a*=mix(.62,1.,smoothstep(.0,.16+fw,vLH.y-q.y));}
  else{vec2 t=vec2(dot(vP.xz,vec2(.8,.6)),dot(vP.xz,vec2(-.6,.8)));float f=1.-smoothstep(120.,420.,d);a*=.72+.55*k;a*=1.-.16*f*step(.5,fract(t.x*1.6));}}
 else if(m==5.){ // folhagem: folhas por ruído, copa com volume e silhueta recortada
  float pt=1.-smoothstep(500.,1500.,d),pp=1.-smoothstep(40.,160.,d);vec3 w=n*n,q=vL*.075+vT.r*3.,q2=vL*.27;
  float fl=pt<.01?texture(uRuido,q.xz).g:dot(w,vec3(texture(uRuido,q.zy).g,texture(uRuido,q.xz).g,texture(uRuido,q.xy).g));if(pp>.01)fl=mix(fl,dot(w,vec3(texture(uRuido,q2.zy).g,texture(uRuido,q2.xz).g,texture(uRuido,q2.xy).g)),.5*pp);fl=clamp((fl-.5)*1.35+.5,0.,1.);
  float k=texture(uRuido,vL.xz*.045+vP.xz*.0031).r,cima=n.y;
  if(vLH.z>50.){float b=abs(dot(n,V));if(REFL<.5&&b<.62&&fl<(.80-b*1.25)*pt)discard;float f3=texture(uRuido,q.zx*1.3+.37).g;n=normalize(n+(vec3(fl,k*.6+.2,f3)-.5)*1.7*(.25+.75*pt));}
  a=mix(a,vec3(dot(a,vec3(.35,.55,.1))),.24);a*=vT.rgb*(.30+1.25*mix(.5,fl,.25+.75*pt))*(.70+.62*k);a*=.40+.60*smoothstep(-.75,.75,cima);br=8.;f0=.02;a+=a*vec3(1.1,1.,.5)*max(0.,dot(-V,sol.xyz))*.6;}
 else if(m==6.){if(abs(n.y)<.5){ // fachadas: medidas da própria parede, então as janelas ficam centradas e os andares inteiros
  vec3 t=normalize(vec3(-n.z,0.,n.x));float L=vLH.x,H=vLH.y,es=floor(vLH.z/16.+.01);vec2 q=vE;if(H<1.){q=vec2(dot(vP,t)+900.,vP.y+3.1);L=1800.;H=310.;es=2.;}
  float sd=hh(vec2(H*5.1+vC.r*91.,vC.g*57.+vLH.z*3.1)),np=max(1.,floor(H/(es==5.?3.9:3.)+.3)),ph=H/np,nc=max(1.,floor(L/(es==4.?1.9:mix(2.5,3.5,fract(sd*13.7))))),cw=L/nc;
  vec3 pts=vec3(0.);if(NOITE>.01&&fw>.35){float gs=exp2(ceil(log2(max(fw*2.6,3.1))));vec2 gq=q/gs,gc=floor(gq);float gr=hh(gc*1.31+sd*53.+floor(n.xz*3.)*7.);pts=mix(vec3(1.5,.86,.36),vec3(1.1,1.15,1.2),step(.9,gr))*step(.70,gr)*(1.-smoothstep(.12,.34,length(gq-gc-.5)))*1.15*NOITE;} // janelas acesas vistas de longe: pontos
  if(fw>1.5){float cob=es==4.?.55:es==3.?.34:.20;e+=pts;a=mix(a,vec3(.03,.04,.05),cob*.72)*(.80+.2*sd)*mix(.72,1.,smoothstep(0.,4.,q.y));}
  else{vec2 g=vec2(q.x/cw,q.y/ph),c=floor(g),p=(g-c-vec2(.5,0.))*vec2(cw,ph);float r=hh(c*1.73+sd*97.+floor(n.xz*3.)*5.),z=1.-smoothstep(.40,1.5,fw);
  float jw=.45+.30*fract(sd*29.),y0=1.,y1=2.25;if(es==5.){jw=.50;y0=.35;y1=3.;}else if(es==4.){jw=cw*.5-.07;y0=.85;y1=2.65;}else if(es==3.){jw=min(cw*.5-.22,1.2);y0=.15;y1=2.45;}
  float cego=es<3.?step(r,.15):0.;if(L<2.4)cego=1.;bool porta=c.y<.5&&es!=3.&&es!=4.&&fract(r*7.)<.36;if(porta){jw=fract(r*31.)<.45?min(1.25,cw*.5-.15):.48;y0=-.1;y1=2.3;cego=0.;}
  float suj=texture(uRuido,vec2(q.x*.09+sd*7.,q.y*.016)).g,gr=texture(uRuido,q*.06+sd).r;a*=.86+.28*gr;if(pf>0.&&es!=1.)foto(a,n,br,vP,vec2(q.x+sd*17.,-q.y)*.30,5.,pf*.9,.8);
  if(es==1.){float laje=step(ph-.30,p.y);a=mix(a,vec3(.30,.285,.26),laje*z);float f=1.-smoothstep(.03,.10,fw);a*=1.-.30*f*(1.-laje)*max(step(.86,fract(q.y*5.)),step(.93,fract(q.x*3.4+step(.5,fract(q.y*2.5))*.5)));a=mix(a,vec3(.42,.40,.36),.45*smoothstep(.74,.84,gr));}
  a*=1.-.34*smoothstep(.55,.92,suj)*(.35+.65*q.y/H);vec3 md=a*(1.-.6*max(0.,1.-2.*z)),vd=vec3(.016,.024,.031)+.05*step(.55,r)*vec3(.9,.85,.75);
  if(porta)vd=mix(vec3(.10,.055,.03),mix(vec3(.16,.19,.21),vec3(.05,.12,.22),step(.6,sd)),step(.6,jw))*(.8+.2*step(.5,fract(p.y*5.)));
  else if((es<2.||es==5.)&&fract(r*13.)>.55)vd=mix(vec3(.10,.20,.15),mix(vec3(.22,.12,.06),vec3(.55,.56,.53),step(.6,sd)),step(.3,sd))*(.75+.25*step(.4,fract(p.y*9.)));
  if(es==3.&&fract(c.x*.5+sd)<.5){float v=faixa(p.y,1.05,ph-.12,fw*.5+.02);md*=mix(1.,.46,v);md=mix(md,mix(a*1.12,vec3(.20,.29,.31),step(.5,fract(sd*5.))),faixa(p.y,.14,1.05,fw*.5+.02)*.85);y0=1.05;}
  float w=fw*.6+.015,j=(1.-smoothstep(jw-w,jw+w,abs(p.x)))*faixa(p.y,y0,y1,w)*(1.-cego),mo=(1.-smoothstep(jw+.13-w,jw+.13+w,abs(p.x)))*faixa(p.y,y0-.14,y1+.14,w)*(1.-cego)-j;
  if(es!=1.&&es!=3.)md=mix(md,mix(md*1.25+.05,vec3(.74),es==5.?.8:.35),clamp(mo,0.,1.)*.85);
  md*=1.-.30*(1.-cego)*(1.-smoothstep(jw,jw+.2,abs(p.x)))*faixa(p.y,y0-.9,y0-.12,.12)*smoothstep(.35,.7,suj);
  vd*=mix(1.,.35,smoothstep(y1-.35,y1,p.y));md=mix(md,vd,j*.95);
  if(es>=2.)md*=1.-.16*(1.-smoothstep(.0,.10+fw,p.y));
  float cob=min(.6,2.*jw*(y1-max(y0,0.))/(cw*ph))*(es==3.?.75:.9);a=mix(mix(a,vec3(.03,.04,.05),cob*.72),md,z);
  a*=mix(.60,1.,smoothstep(0.,2.4,q.y));a*=mix(es<2.||es==5.?.55:.85,1.,smoothstep(.05,.8+fw,H-q.y));
  float ac=step(.62-.12*sin(vP.x*.01),fract(r*3.7));e+=mix(vec3(1.5,.86,.36),vec3(1.1,1.15,1.2),step(.86,r))*j*(porta?.25:1.)*z*ac*NOITE*.60+pts*(1.-z);f0=.04+.06*j*z;br=18.+90.*j*z*(porta?0.:1.);}}}
 else if(m==2.){br=260.;f0=.09;a*=.6;e+=vec3(1.4,1.05,.6)*NOITE*step(.45,hh(floor(vL.xy*.7)+floor(vL.z*.7)))*.5;}
 vec3 c;
 if(m==3.)c=a*(.7+3.6*NOITE);else if(m==12.)c=mix(a*.9,a*9.,smoothstep(.1,.5,NOITE));else if(m==10.){float p=step(.55,fract(TEMPO*.9+vT.r*3.));c=a*(.25+5.*p);}
 else c=brdf(a,n,V,vP,f0,br,sombra(vP,n))+e;
 c=nevoa(c,vP);c=raiox(c,(m==3.||m==12.||m==10.)?a*.6:a,n,vP,vivo);o=vec4(c,1.);}`;
// contêiner: cubo unitário com chapa corrugada, portas, cantoneiras e nome pintado
const VERT_CX = CAB + `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=3)in vec4 iA;layout(location=4)in vec4 iB;layout(location=5)in vec4 iC;
uniform mat4 uM;out vec3 vP,vN,vL;flat out vec4 vB;flat out vec4 vT;
void main(){vec3 l=aP*vec3(12.19,2.59,2.438);float c=cos(iA.w),s=sin(iA.w);vec3 p=vec3(c*l.x-s*l.z,l.y,s*l.x+c*l.z)+iA.xyz;p=(uM*vec4(p,1.)).xyz;vP=p;vN=mat3(uM)*vec3(c*aN.x-s*aN.z,aN.y,s*aN.x+c*aN.z);vL=l;vB=iB;vT=iC;gl_Position=VP*vec4(p,1.);}`;
const FRAG_CX = CAB + LUZ + `
in vec3 vP,vN,vL;flat in vec4 vB;flat in vec4 vT;out vec4 o;uniform sampler2D uAtlas;
void main(){vec3 n=normalize(vN),g=n,V=normalize(olho.xyz-vP),l=vL;vec3 a=vT.rgb,h=vec3(6.095-abs(l.x),min(l.y,2.59-l.y),1.219-abs(l.z));float fw=length(fwidth(vL))*NIT,perto=1.-smoothstep(.045,.15,fw);
 bool topo=abs(n.y)>.5,ponta=!topo&&h.x<.01;float br=26.,reefer=step(.5,vB.y),sj=vB.z,prox=1.-smoothstep(.05,.16,fw);
 float borda=topo?min(h.x,h.z):min(ponta?h.z:h.x,h.y);
 if(topo){a*=1.-.06*prox*step(0.,sin(l.x*15.));a=mix(a,vec3(dot(a,vec3(.33)))+.02,.16);br=22.;}
 else{float u=ponta?l.z:l.x,w=sin(u*22.6),den=step(.16,ponta?h.z:h.x)*step(.14,h.y);if(reefer<.5||ponta){vec3 t=vec3(-n.z,0.,n.x);g=normalize(n+t*w*.55*prox*den);a*=1.-.10*prox*den*step(0.,w);}
  a*=1.-.07*step(0.,sin(u*6.6))*(1.-prox)*(1.-smoothstep(.25,.6,fw));
  if(ponta&&l.x<0.&&prox>0.){a*=1.-.35*prox*smoothstep(.05,.02,abs(abs(l.z)-.62));a*=1.-.6*prox*smoothstep(.03,.01,abs(l.z));}
  if(ponta&&l.x>0.&&reefer>.5){a=mix(a,vec3(.10),.85*step(length(l.zy-vec2(0.,1.7)),.62));a=mix(a,vec3(.22),.8*step(.2,l.y)*step(l.y,.85)*step(abs(l.z),.95));}}
 a*=mix(.58,1.,smoothstep(.0,.09+fw*1.1,borda))*(.9+.2*fract(sj*7.13));
 float vivo=min(vT.a,1.);vec3 c=brdf(a,g,V,vP,.04,br,sombra(vP,n));if(vT.a>1.5)c+=vT.rgb*(vT.a-1.)*.25;
 c=nevoa(c,vP);c=raiox(c,a,n,vP,vivo);o=vec4(c,1.);}`;
// Impostores: a árvore detalhada é fotografada de 16 lados e 3 alturas (cor, normal e profundidade) e de longe vira um retângulo virado para a câmera
const IMP = { lados: 16, alturas: [6, 28, 55], tipos: 4, raio: 5.2, meio: 4.9, px: 128 };
const VERT_ASSA = `#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;layout(location=2)in vec4 aC;uniform mat4 uM;uniform vec4 uD;out vec3 n,c;out float f;flat out float m;
void main(){n=aN.xyz;c=aC.rgb;m=floor(aC.a*255.+.5);f=dot(aP-vec3(0.,${IMP.meio},0.),uD.xyz)/uD.w*.5+.5;gl_Position=uM*vec4(aP,1.);}`;
const FRAG_ASSA = `#version 300 es
precision highp float;in vec3 n,c;in float f;flat in float m;layout(location=0)out vec4 a;layout(location=1)out vec4 b;
void main(){vec3 k=pow(c,vec3(2.2));if(m==5.)k=mix(k,vec3(dot(k,vec3(.35,.55,.1))),.24);a=vec4(sqrt(k*3.),1.);b=vec4(normalize(n)*.5+.5,clamp(f,0.,1.));}`;
const VERT_IMP = CAB + `
layout(location=0)in vec2 aP;layout(location=3)in vec4 iA;layout(location=4)in vec4 iB;layout(location=5)in vec4 iC;
uniform float uPasso;out vec3 vP;out vec2 vU;flat out vec4 vI;flat out vec3 vC,vD;flat out vec2 vG;flat out float vS;
void main(){vec3 c=iA.xyz+vec3(0.,${IMP.meio}*iB.y,0.),d=uPasso>.5?sol.xyz:normalize(olho.xyz-c);vec3 R=normalize(vec3(d.z,1e-4,-d.x)),U=cross(d,R);
 vP=c+(R*aP.x*iB.x+U*aP.y*mix(iB.y,iB.x,d.y*d.y))*${IMP.raio};float t=fract((atan(d.z,d.x)-iA.w)/6.2831853)*${IMP.lados}.,i=floor(t),e=asin(clamp(d.y,-1.,1.))*57.3+fract(iA.w*3.7)*8.-4.;
 vI=vec4(i,mod(i+1.,${IMP.lados}.),iC.a*3.+(e<17.?0.:e<41.?1.:2.),t-i);vU=aP*.5+.5;vC=iC.rgb;vD=d;vG=vec2(cos(iA.w),sin(iA.w));vS=iB.x*${IMP.raio};gl_Position=VP*vec4(vP,1.);}`;
const IMP_LE = `
in vec3 vP;in vec2 vU;flat in vec4 vI;flat in vec3 vC,vD;flat in vec2 vG;flat in float vS;out vec4 o;uniform sampler2D uImpA,uImpN;
vec2 onde(float i){return(vec2(i,vI.z)+clamp(vU,.006,.994))/vec2(${IMP.lados}.,${IMP.tipos * 3}.);}
`;
const FRAG_IMP = CAB + LUZ + IMP_LE + `
void main(){vec2 u0=onde(vI.x),u1=onde(vI.y);vec4 c=mix(texture(uImpA,u0),texture(uImpA,u1),vI.w);float px=length(fwidth(vU))*${IMP.px * 0.7},al=c.a*(1.+.22*clamp(log2(max(px,1.)),0.,4.)),k=clamp((al-.42)/max(fwidth(al)*1.2,.12)+.5,0.,1.);if(k<.03||(SEMMS>.5&&k<grao()))discard;
 vec4 b=mix(texture(uImpN,u0),texture(uImpN,u1),vI.w)/max(c.a,.02);vec3 n=b.xyz*2.-1.,a=c.rgb/max(c.a,.02);a=a*a*.333*vC*1.08;n=normalize(vec3(vG.x*n.x-vG.y*n.z,n.y,vG.y*n.x+vG.x*n.z));vec3 V=normalize(olho.xyz-vP),p=vP+vD*(clamp(b.a,0.,1.)*2.-1.)*vS;
 a*=.40+.60*smoothstep(-.75,.75,n.y);a+=a*vec3(1.1,1.,.5)*max(0.,dot(-V,sol.xyz))*.6;vec3 r=brdf(a,n,V,p,.02,8.,sombra(p,n));r=nevoa(r,p);o=vec4(raiox(r,a,n,p,0.),k);}`;
const FRAG_IMPS = CAB + IMP_LE + `void main(){if(texture(uImpA,onde(vI.x)).a<.4)discard;o=vec4(1.);}`;
// vista de cima do cenário fixo (cor e altura) e, dela, a fração de céu livre em cada ponto
const CIMA = `layout(location=0)out vec4 o;layout(location=1)out float h;`;
const FRAG_CIMA = CAB + `in vec3 vP;flat in vec4 vC;flat in vec4 vT;` + CIMA + `void main(){vec3 a=pow(vC.rgb,vec3(2.2));if(vC.a==4.||vC.a==8.)a=vT.rgb;else if(vC.a==5.)a*=vT.rgb;o=vec4(sqrt(a),1.);h=vP.y;}`;
const FRAG_CIMAT = CAB + `in vec3 vP;uniform sampler2D uT0,uT1,uT2;uniform vec4 uR0,uR1,uR2;` + CIMA + `void main(){vec2 a=(vP.xz-uR0.xy)*uR0.zw,b=(vP.xz-uR1.xy)*uR1.zw,c=(vP.xz-uR2.xy)*uR2.zw;vec4 t=all(lessThan(abs(a-.5),vec2(.5)))?texture(uT0,a):all(lessThan(abs(b-.5),vec2(.5)))?texture(uT1,b):texture(uT2,c);if(t.a<.5)discard;o=vec4(pow(t.rgb/t.a,vec3(1.1)),1.);h=vP.y;}`;
const FRAG_CIMAI = CAB + IMP_LE.replace("out vec4 o;", "") + CIMA + `void main(){vec4 c=texture(uImpA,onde(vI.x));if(c.a<.4)discard;vec3 a=c.rgb/c.a;o=vec4(sqrt(a*a*.333*vC),1.);h=vP.y+1.5;}`;
const FRAG_CEULIVRE = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D uA,uB;uniform vec4 uD;
void main(){float h=textureLod(uB,u,0.).r,v=0.,g=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));for(int i=0;i<14;i++){float a=(float(i)+g)*.4488,m=0.,d=1.4;vec2 r=vec2(cos(a),sin(a));for(int k=0;k<10;k++){float z=textureLod(uB,u+r*d*uD.xy,0.).r-h-.4;m=max(m,z/sqrt(d*d+z*z));d*=1.5;}v+=1.-m*m;}
 vec3 c=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785;c+=textureLod(uA,u+vec2(cos(a),sin(a))*9.*uD.xy,3.).rgb;}o=vec4(c/8.,v/14.);}`;
const FRAG_SOM = CAB + `out vec4 o;void main(){o=vec4(1.);}`;
const VERT_TERRA = CAB + `layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;out vec3 vP,vN;void main(){vP=aP;vN=aN;gl_Position=VP*vec4(aP,1.);}`;
const FRAG_TERRA = CAB + LUZ + `
in vec3 vP,vN;out vec4 o;uniform sampler2D uT0,uT1,uT2,uFoto,uFotoAlt,uFotoLonge;uniform vec4 uR0,uR1,uR2,uRF,uRL;
vec4 pega(sampler2D t,vec4 r,out float d){vec2 u=(vP.xz-r.xy)*r.zw;vec2 e=min(u,1.-u)/r.zw;d=min(e.x,e.y);return texture(t,u);}
void main(){vec3 n=normalize(vN);float d0,d1,d2;vec4 t=pega(uT2,uR2,d2),b=pega(uT1,uR1,d1),c0=pega(uT0,uR0,d0);
 t=mix(t,b,smoothstep(0.,60.,d1));if(d1>5.)t.a=b.a;t=mix(t,c0,smoothstep(0.,14.,d0));if(d0>1.)t.a=c0.a;if(d2>0.&&t.a<.5)discard;vec3 a=pow(t.rgb/max(t.a,.5),vec3(2.2));{float r1=texture(uRuido,vP.xz*.0011).r,r2=texture(uRuido,vP.xz*.0061).g;vec3 mt=mix(vec3(.045,.066,.032),vec3(.20,.155,.12),smoothstep(.50,.78,r1*.6+r2*.4));a=mix(a,mt*(.7+.6*r2),smoothstep(60.,-60.,d2));}
 float cid=0.,sobe=0.; // cidade como foto aérea: a cor vem da foto e a altura guardada leva luz e sombra para o telhado
 if(uRF.z>0.){vec2 q=(vP.xz-uRF.xy)*uRF.zw,e=min(q,1.-q)/uRF.zw,l=(vP.xz-uRL.xy)*uRL.zw,el=min(l,1.-l)/uRL.zw,pc=abs(vP.xz-vec2(250.,120.))-vec2(505.,315.);cid=smoothstep(-6.,2.,max(pc.x,pc.y));float w=smoothstep(0.,60.,min(e.x,e.y)),wl=smoothstep(0.,300.,min(el.x,el.y));
  vec3 f=texture(uFotoLonge,l).rgb;if(w>0.){vec2 t=uRF.zw*1.3;f=mix(f,texture(uFoto,q).rgb,w);float h=texture(uFotoAlt,q).r,gx=texture(uFotoAlt,q+vec2(t.x,0.)).r-texture(uFotoAlt,q-vec2(t.x,0.)).r,gz=texture(uFotoAlt,q+vec2(0.,t.y)).r-texture(uFotoAlt,q-vec2(0.,t.y)).r;sobe=max(h-vP.y-.8,0.)*w*cid;n=normalize(mix(n,normalize(vec3(-clamp(gx/2.6,-.75,.75),1.,-clamp(gz/2.6,-.75,.75))),w*cid*smoothstep(.3,1.5,sobe)));}
  a=mix(a,f*f,cid*wl);}
 vec3 pl=vP+vec3(0.,sobe,0.);
 float d=length(vP-olho.xyz),k=texture(uRuido,vP.xz*.013).r,k2=texture(uRuido,vP.xz*.21).g,k3=texture(uRuido,vP.xz*.0023).b;
 a*=mix((.80+.40*k)*(.84+.32*mix(.5,k2,1.-smoothstep(60.,500.,d)))*(.88+.24*k3),1.,cid);float porto=smoothstep(0.,14.,d0),br=14.;
 {float fw=length(fwidth(vP.xz))*NIT,pf=(1.-smoothstep(.10,.55,fw))*(1.-cid);if(pf>0.){vec2 p=vP.xz;float verde=a.g-max(a.r,a.b*1.05);float cam=verde>.004?7.:(vP.z<35.5&&vP.x>-6.&&vP.x<800.&&porto>.5)?0.:(porto<.5&&dot(a,vec3(.33))>.12)?2.:1.;float es=cam==2.?.09:cam==7.?.36:.30;foto(a,n,br,vP,p*es,cam,pf*(cam==7.?.75:.9),cam==7.?.6:.9);a*=mix(vec3(1.),fotoCor(mat2(.78,.62,-.62,.78)*p*es*.37,cam),pf*.55);}}
 vec3 V=normalize(olho.xyz-vP);float um=smoothstep(.55,.75,k)*porto*.35;vec3 c=brdf(a,n,V,pl,.03+.02*um,br+30.*um,sombra(pl,vN));
 c=nevoa(c,vP);c=raiox(c,a,n,vP,0.);o=vec4(c,1.);}`;
const VERT_MAR = CAB + `layout(location=0)in vec2 aP;out vec3 vP;void main(){vP=vec3(aP.x*16000.+400.,-3.,aP.y*16000.-1500.);gl_Position=VP*vec4(vP,1.);}`;
const FRAG_MAR = CAB + LUZ + `
in vec3 vP;out vec4 o;uniform sampler2D uOnda,uEspelho,uCosta;uniform vec4 uRC;uniform vec4 uBarco[8];uniform vec4 uBarcoD[8];uniform mat4 uVPe;
void main(){vec3 D=vP-olho.xyz;float d=length(D);vec3 V=-D/d;vec2 p=vP.xz;float t=TEMPO;
 mat2 g1=mat2(.80,.60,-.60,.80),g2=mat2(.28,-.96,.96,.28);vec3 w1=texture(uOnda,g1*p*.0171+t*vec2(.0045,.0028)).xyz-.5,w2=texture(uOnda,g2*p*.053+t*vec2(-.009,.0075)).xyz-.5,w3=texture(uOnda,p*.0037+t*vec2(.0011,-.0009)).xyz-.5;w1.xy=w1.xy*g1;w2.xy=w2.xy*g2;
 float q=texture(uRuido,p*.0011+t*.0006).r;float calma=mix(.55,1.25,smoothstep(.35,.7,q));
 vec2 s=(w1.xy*.24*exp(-d*.0007)+w2.xy*.17*exp(-d*.0022)+w3.xy*.20)*calma*mix(1.,.22,smoothstep(200.,3500.,d));
 float costa=1.;vec2 uc=(p-uRC.xy)*uRC.zw;if(all(greaterThan(uc,vec2(0.)))&&all(lessThan(uc,vec2(1.))))costa=clamp(-(texture(uCosta,uc).r*255.-128.)/127.,0.,1.);
 float esp=0.;for(int i=0;i<8;i++){vec4 b=uBarco[i];if(b.w<.02)continue;vec2 f=uBarcoD[i].xy,r=p-b.xy;float x=dot(r,f),z=abs(dot(r,vec2(-f.y,f.x)));float L=b.z,B=uBarcoD[i].z;float at=-(x+L*.5);
   float abre=B*.55+max(0.,L*.5-x)*.16;float bigode=exp(-q2((z-abre)/(1.6+max(0.,L*.5-x)*.022)))*step(x,L*.5)*exp(-max(0.,L*.5-x)*.004);float rastro=step(0.,at)*exp(-q2(z/(B*.42+max(at,0.)*.03)))*exp(-max(at,0.)*mix(.022,.0035,uBarcoD[i].w));
   esp+=b.w*(bigode*.75*uBarcoD[i].w+rastro)*smoothstep(.30,.75,texture(uRuido,p*.06+w1.xy*.3).g+.12);s+=b.w*w2.xy*rastro*1.5;}
 vec3 n=normalize(vec3(-s.x,1.,-s.y));float fr=.02+.98*pow(1.-max(dot(n,V),0.),5.);fr=mix(fr,fr*.62,smoothstep(200.,3000.,d));
 vec3 r=reflect(-V,n);r.y=abs(r.y)+.015;r=normalize(r);vec3 c=ceu(r,0.);
 vec4 pj=uVPe*vec4(vP,1.);vec2 u=pj.xy/pj.w*.5+.5;u+=s*vec2(.10,.22)*clamp(60./d+.12,0.,1.);vec4 es=texture(uEspelho,clamp(u,.002,.998));c=mix(c,es.rgb,es.a);
 float ks=sombra(vP,vec3(0.,1.,0.));vec3 luz=corSol.rgb*max(sol.y,0.)*.318*mix(.35,1.,ks)+ambiente(vec3(0.,1.,0.));
 vec3 fundo=mix(vec3(.018,.074,.070),vec3(.007,.040,.050),smoothstep(0.,.6,costa));fundo=mix(fundo,vec3(.004,.024,.038),smoothstep(500.,4500.,d));fundo*=.82+.45*texture(uRuido,p*.0021).b;fundo+=vec3(.006,.026,.022)*max(0.,w1.z+w3.z);
 vec3 cor=mix(fundo*luz*1.35+pocas(vec3(p.x,0.,p.y),vec3(0.,1.,0.))*.02,c,fr);
 vec3 h=normalize(V+sol.xyz);float nh=max(dot(normalize(vec3(n.x,1.,n.z)),h),0.);cor+=corSol.rgb*ks*(pow(nh,420.)*1.5+pow(nh,70.)*.05)*(1.-NOITE*.4);
 float beira=smoothstep(.035,.0,costa+.012*sin(t*.8+p.x*.05))*smoothstep(.42,.72,texture(uRuido,p*.045+t*.004).g);
 cor=mix(cor,vec3(.72,.80,.80)*luz*.9,clamp(esp*.8+beira*.22,0.,.8));
 cor=nevoa(cor,vP);if(RAIO>.001)cor=mix(cor,vec3(.0035,.011,.020)*(1.+.4*w1.z)*exp(-d*.0005),RAIO);o=vec4(cor,1.);}`;
const VERT_TELA = `#version 300 es
out vec2 u;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);u=p;gl_Position=vec4(p*2.-1.,1.,1.);}`;
const FRAG_CEU = CAB + LUZ + `
in vec2 u;out vec4 o;
float nuv(vec2 p){p+=(texture(uRuido,p*.9+.13).rg-.5)*.11;return texture(uRuido,p).r*.50+texture(uRuido,p*2.7+.31).g*.24+texture(uRuido,p*6.3-.17).r*.16+texture(uRuido,p*13.1+.4).g*.10;}
void main(){vec4 q=VPi*vec4(u*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-olho.xyz);vec3 c=ceu(d,1.);if(d.y<-.03){o=vec4(c,1.);return;}
 if(d.y>.002){ // forma e volume vêm da foto; a cor, do sol de agora. O ruído esculpe a borda, que na foto é pequena demais
  vec2 p=d.xz/(d.y+.12);float r1=texture(uRuido,p*.33+TEMPO*.0002).r,r2=texture(uRuido,p*1.1-.2).g,r3=texture(uRuido,p*3.1+.4).r,det=r1*.5+r2*.32+r3*.18-.5;vec3 e=normalize(d+vec3(r2-.5,(r1-.5)*.6,r3-.5)*.012);
  float tarde=1.-smoothstep(.08,.34,sol.y);tarde*=1.-NOITE;vec3 g=ceuFoto(e,0.,0.);if(tarde>.01)g=mix(g,ceuFoto(e,1.,0.)*vec3(.9,1.,1.),tarde*.75);
  float m=smoothstep(.22,.80,g.x+det*.75*(1.-abs(g.x*2.-1.)*.55)),luz=clamp((g.y-.42)*1.75+det*.35+.12,0.,1.);
  vec3 som=ceuH.rgb*.42+ceuA.rgb*.24,cl=ceuH.rgb*.52+ceuS.rgb*.28+corSol.rgb*.165,k=mix(som,cl,luz);float cs=max(dot(d,sol.xyz),0.);k+=corSol.rgb*(pow(cs,12.)*.05+pow(cs,40.)*.16*(1.-m*.7));k=mix(k,mix(ceuH.rgb,ceuS.rgb,.3)*.9,exp(-d.y*9.)*.55);
  c=mix(c,k,m*smoothstep(.0,.045,d.y)*.95);if(NOITE>.3){vec3 v=ceuFoto(d,2.,0.);c+=vec3(.55,.62,.80)*smoothstep(.02,.9,v.x)*smoothstep(.12,.45,d.y)*.030*(NOITE-.3)*(1.-m);}}
 o=vec4(c,1.);}`;
const FRAG_FUNDO = CAB + LUZ + `
in vec2 u;out vec4 o;uniform sampler2D uA;
void main(){vec4 q=VPi*vec4(u*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-olho.xyz);vec3 c=texture(uA,u).rgb;
 if(NOITE>.4&&d.y>0.){vec2 g=d.xz/(d.y+.4)*190.;vec2 i=floor(g);float r=hh(i);c+=vec3(.8,.9,1.)*step(.9955,r)*smoothstep(.45,.0,length(fract(g)-.5))*(NOITE-.4)*.5*smoothstep(.05,.4,d.y);}
 c=mix(c,mix(vec3(.004,.012,.022),vec3(.001,.004,.009),clamp(d.y*3.,0.,1.)),RAIO);o=vec4(c,1.);}`;
// barras e cabos: prisma esticado entre dois pontos. uTela=1 desenha linha de largura fixa na tela (raio-x)
const VERT_SEG = CAB + `
layout(location=0)in vec3 aP;layout(location=3)in vec4 iA;layout(location=4)in vec4 iB;layout(location=5)in vec4 iC;uniform float uTela;uniform vec2 uPx;
out vec3 vP,vN;out float vS;flat out vec4 vT;out float vZ;
void main(){vec3 a=iA.xyz,b=iB.xyz;vT=iC;vS=0.;vZ=aP.z;if(uTela>.5){vec4 A=VP*vec4(a,1.),B=VP*vec4(b,1.);float n=.4;if(A.w<n&&B.w<n){gl_Position=vec4(2.,2.,2.,1.);return;}if(A.w<n)A=mix(A,B,(n-A.w)/(B.w-A.w));if(B.w<n)B=mix(B,A,(n-B.w)/(A.w-B.w));
  vec2 s=(B.xy/B.w-A.xy/A.w)/uPx;vec2 d=length(s)<1e-4?vec2(1.,0.):normalize(s),m=vec2(-d.y,d.x);vec4 q=mix(A,B,aP.x);q.xy+=(m*aP.z*iA.w+d*(aP.x*2.-1.)*iA.w*.5)*uPx*q.w;vS=iB.w+aP.x*length(b-a);vP=mix(a,b,aP.x);vN=vec3(0.,1.,0.);gl_Position=q;return;}
 vec3 d=b-a;float L=max(length(d),1e-4);d/=L;vec3 u=normalize(cross(abs(d.y)>.97?vec3(1.,0.,0.):vec3(0.,1.,0.),d)),w=cross(d,u);vec3 e=u*aP.y+w*aP.z;vP=mix(a,b,aP.x)+e*iA.w;vN=normalize(e);gl_Position=VP*vec4(vP,1.);}`;
const FRAG_SEG = CAB + LUZ + `in vec3 vP,vN;in float vS;flat in vec4 vT;in float vZ;out vec4 o;uniform float uTela;
void main(){if(uTela>.5){float k=1.;if(vT.a<0.){k=step(.38,fract(vS/7.-TEMPO*.5));if(k<.5)discard;}float e=1.-smoothstep(.55,1.,abs(vZ));o=vec4(vT.rgb*1.6,e*min(abs(vT.a),1.));return;}
 if(REFL>.5&&vP.y<-3.02)discard;vec3 n=normalize(vN),V=normalize(olho.xyz-vP);if(dot(n,V)<0.)n=-n;vec3 c=brdf(vT.rgb,n,V,vP,.05,30.,sombra(vP,n));c=nevoa(c,vP);c=raiox(c,vT.rgb,n,vP,vT.a);o=vec4(c,1.);}`;
// halos das luzes à noite
const VERT_HALO = CAB + `layout(location=0)in vec3 aP;layout(location=3)in vec4 iA;layout(location=5)in vec4 iC;uniform vec2 uPx;uniform float uAlto;out vec2 u;flat out vec3 c;void main(){vec4 q=VP*vec4(iA.xyz,1.);u=vec2(aP.x*2.-1.,aP.z);float d=q.w;float r=max(iA.w/d/uPx.y,1.6);q.xy+=u*vec2(1.,uAlto)*r*uPx*q.w;float at=clamp(iA.w/d/uPx.y/1.6,0.,1.);c=iC.rgb*at*at*mix(1.,exp(-d*.00018),1.)*(iC.a>.5?step(.5,fract(TEMPO*.35+iA.x*.013)):1.);gl_Position=q;}`;
const FRAG_HALO = CAB + `in vec2 u;flat in vec3 c;out vec4 o;void main(){float r=dot(u,u);if(r>1.)discard;float k=exp(-r*9.)*1.6+exp(-r*60.)*5.;vec3 l=c*k*(1.-r)*max(NOITE,0.)*(1.-RAIO);o=vec4(l,min(1.,dot(l,vec3(.6))));}`;
// pós-processamento
const T0 = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D uA,uB,uC;uniform vec4 uD,uE;
`;
const FRAG_AO = T0 + `
float z(vec2 p){float d=textureLod(uA,p,0.).r*2.-1.;return uE.w/(d+uE.z);} // distância ao olho
vec3 pos(vec2 p){vec2 m=vec2(textureSize(uA,0));p=(floor(p*m+.01)+.5)/m;float k=z(p); // no centro do pixel lido, senão surgem faixas no chão
 return vec3((p*2.-1.)*uE.xy*k,k);}
void main(){vec3 p=pos(u);if(p.z>1400.){o=vec4(1.);return;}vec2 t=uD.xy;vec3 a=pos(u+vec2(t.x,0.))-p,a2=p-pos(u-vec2(t.x,0.)),b=pos(u+vec2(0.,t.y))-p,b2=p-pos(u-vec2(0.,t.y));vec3 dx=abs(a.z)<abs(a2.z)?a:a2,dy=abs(b.z)<abs(b2.z)?b:b2;vec3 n=normalize(cross(dx,dy));if(n.z>0.)n=-n;
 float R=2.6+p.z*.006,r=min(R/(p.z*uE.y)*.5,.12);float g=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,s=0.;
 for(int i=0;i<9;i++){float k=(float(i)+.6)/9.,w=g+float(i)*2.4;vec2 q=u+vec2(cos(w)*uE.y/uE.x,sin(w))*r*k;vec3 v=pos(q)-p;float l=length(v);s+=max(0.,dot(v/l,n)-.10)*smoothstep(R*1.6,R*.3,l);}
 float ao=clamp(1.-s/9.*2.1,0.,1.);o=vec4(mix(ao,1.,smoothstep(500.,1400.,p.z)));}`;
const FRAG_BORRA = T0 + `void main(){float s=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++)s+=texture(uA,u+(vec2(x,y)+.5)*uD.xy).r;o=vec4(s/16.);}`;
const FRAG_DESCE = T0 + `void main(){vec3 c=vec3(0.);float w=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 k=texture(uA,u+vec2(x,y)*uD.xy*1.2).rgb;if(uD.z>.5){float l=dot(k,vec3(.3,.5,.2));k*=smoothstep(uD.w,uD.w*3.,l);k=min(k,vec3(uD.w*9.));}float g=(x==0?2.:1.)*(y==0?2.:1.);c+=k*g;w+=g;}o=vec4(c/w,1.);}`;
const FRAG_SOBE = T0 + `void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uA,u+vec2(x,y)*uD.xy).rgb*(x==0?2.:1.)*(y==0?2.:1.);o=vec4(c/16.*uD.z+texture(uB,u).rgb,1.);}`;
const FRAG_FIM = T0 + `
vec3 filme(vec3 x){x*=.62;return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 le(vec2 q){vec3 c=texture(uA,q).rgb*uD.x;return sqrt(c/(1.+max(c.r,max(c.g,c.b))));} // nitidez em brilho percebido: contra o céu claro não vira degrau
void main(){vec3 c=le(u),c1=le(u+vec2(uE.x,0.)),c2=le(u-vec2(uE.x,0.)),c3=le(u+vec2(0.,uE.y)),c4=le(u-vec2(0.,uE.y)); // nitidez presa ao mínimo e máximo dos vizinhos: não cria halo
 c=clamp(c+(c*4.-c1-c2-c3-c4)*uE.z,min(c,min(min(c1,c2),min(c3,c4))),max(c,max(max(c1,c2),max(c3,c4))));c*=c;c/=max(1.-max(c.r,max(c.g,c.b)),2e-3)*uD.x;float ao=texture(uB,u).r;c*=mix(1.,ao,uD.w);c+=texture(uC,u).rgb*uD.y*.6;c*=uD.x;float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,uD.z),0.);
 vec3 t=filme(c),m=vec3(filme(vec3(l)).r)*c/max(l,1e-4);c=mix(t,clamp(m,0.,1.),.30);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.42);
 vec2 q=u-.5;c*=1.-dot(q,q)*.42;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;o=vec4(c,1.);}`;

// Suavização temporal com aumento de resolução: a cena é desenhada menor e com um desvio de fração de pixel a cada quadro; aqui os quadros anteriores
// são reposicionados pela profundidade e somados. O histórico fica preso à faixa de cores dos vizinhos, para não deixar rastro no que se move.
const FRAG_TAA = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D uA,uB,uC;uniform vec4 uD,uE;uniform mat4 uM;
vec3 ida(vec3 c){c/=1.+max(c.r,max(c.g,c.b));return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.5,1.,-.5)));}
vec3 volta(vec3 c){float t=c.x-c.z*.5;vec3 r;r.g=c.z*.5+c.x;r.b=t-c.y*.5;r.r=r.b+c.y;r=max(r,0.);return r/max(1.-max(r.r,max(r.g,r.b)),.02);}
vec3 passado(vec2 q){vec2 T=uE.xy,p=q/T,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2;vec2 a=(c-1.)*T,b=(c+w2/w)*T,d=(c+2.)*T;
 vec4 s=vec4(texture(uB,b).rgb,1.)*w.x*w.y+vec4(texture(uB,vec2(b.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture(uB,vec2(a.x,b.y)).rgb,1.)*w0.x*w.y+vec4(texture(uB,vec2(d.x,b.y)).rgb,1.)*w3.x*w.y+vec4(texture(uB,vec2(b.x,d.y)).rgb,1.)*w.x*w3.y;return max(s.rgb/s.a,0.);}
void main(){vec2 p=u*uD.xy+uD.zw;ivec2 i=ivec2(floor(p)),lim=ivec2(uD.xy)-1;vec3 m=vec3(0.),q=vec3(0.),s=vec3(0.);float W=0.,wm=0.,z=1.;vec3 mn=vec3(9.),mx=vec3(-9.);
 float wv=0.;const ivec2 VZ[5]=ivec2[5](ivec2(0),ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));for(int j=0;j<5;j++){ivec2 k=clamp(i+VZ[j],ivec2(0),lim);vec3 c=ida(texelFetch(uA,k,0).rgb);vec2 d=vec2(i+VZ[j])+.5-p;float dd=dot(d,d),w=exp(-dd*uE.z),v=max(.02,1.-dd*.44);v*=v;m+=c*v;q+=c*c*v;wv+=v;mn=min(mn,c);mx=max(mx,c);s+=c*w;W+=w;wm=max(wm,w);z=min(z,texelFetch(uC,k,0).r);}
 s/=W;m/=wv;vec3 dv=sqrt(max(q/wv-m*m,0.))*1.35+.002;vec4 r=uM*vec4(u*2.-1.,z*2.-1.,1.);vec2 h=r.xy/r.w*.5+.5;
 if(uE.w>.5||any(lessThan(h,vec2(0.)))||any(greaterThan(h,vec2(1.)))){o=vec4(volta(s),1.);return;}
 vec3 a=ida(passado(h)),e=(a-m)/dv;float l=max(abs(e.x),max(abs(e.y),abs(e.z)));if(l>1.)a=m+(a-m)/l;a=clamp(a,mn,mx);
 float v=length((h-u)/uE.xy),k=mix(.055,.16,clamp(v*.06,0.,1.))*mix(.35,1.,wm);if(l>1.)k=max(k,min(.22,.06*l));o=vec4(volta(mix(a,s,k)),1.);}`;

// ---------- motor ----------
class Motor {
  constructor(tela, nivel) {
    const g = this.g = tela.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!g) throw new Error("Este navegador não tem WebGL2.");
    if (!g.getExtension("EXT_color_buffer_float")) throw new Error("A placa de vídeo não aceita cores HDR.");
    this.aniso = g.getExtension("EXT_texture_filter_anisotropic"); this.tela = tela; this.N = nivel; this.escala = 1; this.progs = {}; this.alvos = {};
    const P = (n, v, f) => (this.progs[n] = this.programa(v, f, n));
    P("obj", VERT_OBJ, FRAG_OBJ); P("cx", VERT_CX, FRAG_CX); P("objS", VERT_OBJ, FRAG_SOM); P("imp", VERT_IMP, FRAG_IMP); P("impS", VERT_IMP, FRAG_IMPS); P("assa", VERT_ASSA, FRAG_ASSA); P("objC", VERT_OBJ, FRAG_CIMA); P("impC", VERT_IMP, FRAG_CIMAI); P("terraC", VERT_TERRA, FRAG_CIMAT); P("livre", VERT_TELA, FRAG_CEULIVRE); P("cxS", VERT_CX, FRAG_SOM); P("terra", VERT_TERRA, FRAG_TERRA); P("mar", VERT_MAR, FRAG_MAR); P("ceu", VERT_TELA, FRAG_CEU); P("fundo", VERT_TELA, FRAG_FUNDO); P("seg", VERT_SEG, FRAG_SEG); P("segS", VERT_SEG, FRAG_SOM); P("halo", VERT_HALO, FRAG_HALO);
    P("ao", VERT_TELA, FRAG_AO); P("borra", VERT_TELA, FRAG_BORRA); P("desce", VERT_TELA, FRAG_DESCE); P("sobe", VERT_TELA, FRAG_SOBE); P("fim", VERT_TELA, FRAG_FIM); P("taa", VERT_TELA, FRAG_TAA);
    this.q = { main: new Float32Array(120), ref: new Float32Array(120), s0: new Float32Array(120), s1: new Float32Array(120), s2: new Float32Array(120) }; this.ubo = {};
    for (const k in this.q) { const b = (this.ubo[k] = g.createBuffer()); g.bindBuffer(g.UNIFORM_BUFFER, b); g.bufferData(g.UNIFORM_BUFFER, 480, g.DYNAMIC_DRAW); }
    g.vertexAttrib4f(6, 0, 0, 0, 0); this.nada = g.createVertexArray();
    // cubo unitário do contêiner, sem a face de baixo
    const c = []; const F = [[[1, 0, 0], [[.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5]]], [[-1, 0, 0], [[-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5]]], [[0, 0, 1], [[-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5]]], [[0, 0, -1], [[.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]]], [[0, 1, 0], [[-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5]]], [[0, -1, 0], [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5]]]];
    for (const [n, q] of F) for (const i of [0, 1, 2, 0, 2, 3]) c.push(...q[i], ...n);
    this.cubo = this.buffer(new Float32Array(c));
    this.quad = this.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); this.vaoMar = g.createVertexArray(); g.bindVertexArray(this.vaoMar); g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    // prisma de 6 lados para barras: x 0..1 ao longo, y/z seção
    const s = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28318, b = (i + 1) / 6 * 6.28318, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; s.push(0, ...A, 1, ...A, 1, ...B, 0, ...A, 1, ...B, 0, ...B); }
    this.prisma = this.buffer(new Float32Array(s)); this.faixa = this.buffer(new Float32Array([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, -1, 1, 0, 1, 0, 0, 1]));
    this.sombras = [this.mapaSombra(nivel.sombra), this.mapaSombra(nivel.sombra2), this.mapaSombra(2048)];
    this.texs = {};
  }
  programa(v, f, nome) {
    const g = this.g, p = g.createProgram(), sh = [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]].map(([t, s]) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(p, o); return o; });
    g.linkProgram(p); return { p, sh, nome, u: null };
  }
  pronto(o) {                                                 // confere erros só na primeira utilização, para compilar em paralelo
    const g = this.g; if (o.u) return o;
    if (!g.getProgramParameter(o.p, g.LINK_STATUS)) throw new Error(`Shader ${o.nome}: ${o.sh.map((s) => g.getShaderInfoLog(s)).join(" ")} ${g.getProgramInfoLog(o.p)}`);
    o.u = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (t[k] = g.getUniformLocation(o.p, k))) });
    const b = g.getUniformBlockIndex(o.p, "Q"); if (b < 1e6) g.uniformBlockBinding(o.p, b, 0);
    g.useProgram(o.p); ["uS0", "uS1", "uRuido", "uPocas", "uAtlas", "uT0", "uT1", "uT2", "uOnda", "uEspelho", "uCosta"].forEach((n, i) => { const l = g.getUniformLocation(o.p, n); if (l) g.uniform1i(l, i); });
    for (const [n, i] of [["uS2", 14], ["uImpA", 16], ["uImpN", 17], ["uChao", 18], ["uAltura", 19], ["uNuvem", 20], ["uMat", 21], ["uRel", 22], ["uFoto", 23], ["uFotoAlt", 24], ["uFotoLonge", 25]]) { const l = g.getUniformLocation(o.p, n); if (l) g.uniform1i(l, i); }
    ["uA", "uB", "uC"].forEach((n, i) => { const l = g.getUniformLocation(o.p, n); if (l) g.uniform1i(l, 11 + i); }); return o;
  }
  usa(n) { const o = this.pronto(this.progs[n]); this.g.useProgram(o.p); return o.u; }
  buffer(d, uso) { const g = this.g, b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, uso || g.STATIC_DRAW); return b; }
  textura(o) {                                                // {fonte|dados,w,h,fmt,mip,repete,perto,unidade}
    const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.premul);
    const [i, f, ty] = { rgba: [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE], r: [g.R8, g.RED, g.UNSIGNED_BYTE], rg: [g.RG8, g.RG, g.UNSIGNED_BYTE] }[o.fmt || "rgba"];
    if (o.fonte) g.texImage2D(g.TEXTURE_2D, 0, i, f, ty, o.fonte); else g.texImage2D(g.TEXTURE_2D, 0, i, o.w, o.h, 0, f, ty, o.dados);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (o.mip) g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, o.mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    const w = o.repete ? g.REPEAT : g.CLAMP_TO_EDGE; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, w);
    if (o.mip && this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.N.aniso); return t;
  }
  // imagem em tira (uma camada embaixo da outra) vira textura em camadas. Se o arquivo faltar, entra uma cor neutra e a cena continua
  async camadas(nome, arq, w, h, n, neutro) {
    const g = this.g, t = g.createTexture(); let im = null; try { im = new Image(); im.src = arq; await im.decode(); } catch (e) { console.warn("Sem textura " + arq); im = null; }
    g.activeTexture(g.TEXTURE0 + 11); g.bindTexture(g.TEXTURE_2D_ARRAY, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    if (im) g.texImage3D(g.TEXTURE_2D_ARRAY, 0, g.RGBA8, w, h, n, 0, g.RGBA, g.UNSIGNED_BYTE, im); else g.texImage3D(g.TEXTURE_2D_ARRAY, 0, g.RGBA8, 1, 1, n, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(Array(n).fill([...neutro, 255]).flat()));
    g.generateMipmap(g.TEXTURE_2D_ARRAY); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT]]) g.texParameteri(g.TEXTURE_2D_ARRAY, k, v);
    if (this.aniso) g.texParameterf(g.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, this.N.aniso)); g.bindTexture(g.TEXTURE_2D_ARRAY, null); this.texs[nome] = t;
  }
  mapaSombra(n) {
    const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, n, n);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL]]) g.texParameteri(g.TEXTURE_2D, k, v);
    const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t, 0); g.drawBuffers([g.NONE]); g.readBuffer(g.NONE); return { t, f, n };
  }
  alvo(nome, w, h, o = {}) {                                  // cria ou recria um destino de desenho
    const g = this.g, a = this.alvos[nome]; if (a && a.w === w && a.h === h && a.ms === o.ms) return a; if (a) { a.t && g.deleteTexture(a.t); a.d && g.deleteTexture(a.d); a.rb?.forEach((r) => g.deleteRenderbuffer(r)); g.deleteFramebuffer(a.f); }
    const n = { w, h, ms: o.ms, f: g.createFramebuffer() }; g.bindFramebuffer(g.FRAMEBUFFER, n.f); const cor = o.cor || g.R11F_G11F_B10F;
    if (o.ms) { n.rb = [g.createRenderbuffer(), g.createRenderbuffer()]; [[cor, g.COLOR_ATTACHMENT0], [g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT]].forEach(([f, at], i) => { g.bindRenderbuffer(g.RENDERBUFFER, n.rb[i]); g.renderbufferStorageMultisample(g.RENDERBUFFER, o.ms, f, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, at, g.RENDERBUFFER, n.rb[i]); }); }
    else {
      const T = (f, at, fil) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, f, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, fil); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, fil); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.framebufferTexture2D(g.FRAMEBUFFER, at, g.TEXTURE_2D, t, 0); return t; };
      n.t = T(cor, g.COLOR_ATTACHMENT0, g.LINEAR); if (o.prof) n.d = T(g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT, g.NEAREST);
    }
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error(`Destino ${nome} incompleto`);
    return (this.alvos[nome] = n);
  }
  // peça: molde + lista de instâncias (12 floats cada: x,y,z,giro | sx,sy,sz,inclina | r,g,b,vivo)
  peca(molde, o = {}) {
    const g = this.g, d = molde.dados(), v = g.createVertexArray(), vb = this.buffer(d.b); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, vb);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 20, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.BYTE, true, 20, 12); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 4, g.UNSIGNED_BYTE, true, 20, 16);
    if (d.ex) { this.buffer(d.ex); g.enableVertexAttribArray(6); g.vertexAttribPointer(6, 4, g.SHORT, false, 8, 0); }
    const ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, d.ix, g.STATIC_DRAW);
    const p = { v, ni: d.ix.length, n: 0, prog: "obj", som: true, ref: false, m: null, ...o }; this.instancias(p, o.max || 1); if (o.uma) this.poe(p, [0, 0, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0]); g.bindVertexArray(null); return p;
  }
  // fotografa os moldes das árvores em duas texturas: cor com recorte, e normal com profundidade
  assa(moldes) {
    const g = this.g, { lados, alturas, px, raio, meio } = IMP, W = lados * px, H = moldes.length * alturas.length * px, k = Math.max(W, H) * 2 <= g.getParameter(g.MAX_TEXTURE_SIZE) ? 2 : 1, f = g.createFramebuffer(), f2 = g.createFramebuffer(), rb = g.createRenderbuffer();
    const nova = (w, h, n) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, n, g.RGBA8, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, n > 1 ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); if (n > 1) g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LOD, 4); return t; };
    const gr = [nova(W * k, H * k, 1), nova(W * k, H * k, 1)], fim = [nova(W, H, 6), nova(W, H, 6)]; g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, W * k, H * k);
    g.bindFramebuffer(g.FRAMEBUFFER, f); gr.forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0)); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, rb); g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
    g.viewport(0, 0, W * k, H * k); g.clearColor(0, 0, 0, 0); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); const u = this.usa("assa"), orto = M4.orto(raio, 1, 60);
    moldes.forEach((md, t) => { const p = this.peca(md, { uma: true }); g.bindVertexArray(p.v); alturas.forEach((e, j) => { for (let i = 0; i < lados; i++) { const a = i / lados * 2 * Math.PI, b = e * Math.PI / 180, d = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)], c = [0, meio, 0]; g.viewport(i * px * k, (t * alturas.length + j) * px * k, px * k, px * k); g.uniformMatrix4fv(u.uM, false, M4.mul(orto, M4.olha(V3.som(c, V3.vez(d, 30)), c))); g.uniform4f(u.uD, ...d, raio); g.drawElementsInstanced(g.TRIANGLES, p.ni, g.UNSIGNED_INT, 0, 1); } }); });
    g.bindFramebuffer(g.READ_FRAMEBUFFER, f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, f2); fim.forEach((t, i) => { g.readBuffer(g.COLOR_ATTACHMENT0 + i); g.framebufferTexture2D(g.DRAW_FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.blitFramebuffer(0, 0, W * k, H * k, 0, 0, W, H, g.COLOR_BUFFER_BIT, g.LINEAR); g.bindTexture(g.TEXTURE_2D, t); g.generateMipmap(g.TEXTURE_2D); });
    gr.forEach((t) => g.deleteTexture(t)); g.deleteRenderbuffer(rb); g.deleteFramebuffer(f); g.deleteFramebuffer(f2); g.bindFramebuffer(g.FRAMEBUFFER, null); [this.texs.impA, this.texs.impN] = fim;
  }
  // foto aérea: a cidade vista de cima, com cor e altura, feita ao abrir a partir das próprias casas e árvores do cenário
  fotoAerea(pecas, terra) {
    const g = this.g, T = this.texs, mx = g.getParameter(g.MAX_TEXTURE_SIZE), tira = (X, Z, W, H, comAlt) => {
      W = Math.min(W, mx); H = Math.min(H, mx); const f = g.createFramebuffer(), rb = g.createRenderbuffer(), nova = (i) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, Math.floor(Math.log2(Math.max(W, H))) + 1, i, W, H); for (const [k, v] of [[g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
      this.liga(11, null); const cor = nova(g.RGBA8), alt = nova(g.R16F); g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, W, H); g.bindFramebuffer(g.FRAMEBUFFER, f); [cor, alt].forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0)); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, rb); g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
      g.viewport(0, 0, W, H); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL); g.clearBufferfv(g.COLOR, 0, [0.1, 0.24, 0.24, 1]); g.clearBufferfv(g.COLOR, 1, [-3, 0, 0, 0]); g.clearBufferfv(g.DEPTH, 0, [1]);
      const q = this.q.main, vp = new Float32Array(16); vp[0] = 2 / X[1]; vp[9] = 2 / Z[1]; vp[6] = -1 / 1000; vp[12] = -(X[0] * 2 / X[1] + 1); vp[13] = -(Z[0] * 2 / Z[1] + 1); vp[15] = 1; q.fill(0); q.set(vp, 0); q.set([X[0] + X[1] / 2, 1e5, Z[0] + Z[1] / 2, 0, 0, 1, 0, 0], 64); this.fixa("main"); this.liga(16, T.impA); this.liga(5, T.t0); this.liga(6, T.t1); this.liga(7, T.t2);
      let u = this.usa("terraC"); for (const k of ["0", "1", "2"]) g.uniform4fv(u["uR" + k], terra.r[k]); g.bindVertexArray(terra.v); g.drawElements(g.TRIANGLES, terra.n, g.UNSIGNED_INT, 0);
      for (const p of pecas) { if (!p.n || !p.foto) continue; u = this.usa(p.prog + "C"); g.uniformMatrix4fv(u.uM, false, p.m || Motor.ID); g.uniform1f(u.uPasso, 0); g.bindVertexArray(p.v); if (p.ni) g.drawElementsInstanced(g.TRIANGLES, p.ni, g.UNSIGNED_INT, 0, p.n); else g.drawArraysInstanced(g.TRIANGLES, 0, p.nv, p.n); }
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); g.deleteRenderbuffer(rb); this.liga(11, null); for (const t of comAlt ? [cor, alt] : [cor]) { g.bindTexture(g.TEXTURE_2D, t); g.generateMipmap(g.TEXTURE_2D); } if (!comAlt) g.deleteTexture(alt); return [cor, alt, [X[0], Z[0], 1 / X[1], 1 / Z[1]]];
    };
    const [a, b, r] = tira([-1060, 2867], [-160, 1792], 4096, 2560, true), [c, , l] = tira([-4400, 9600], [-4200, 9600], 3072, 3072, false); T.foto = a; T.fotoAlt = b; T.fotoLonge = c; this.rFoto = r; this.rLonge = l;
  }
  assaLuz(pecas, terra) {
    const g = this.g, X = [-900, 2600], Z = [-160, 1300], W = 2048, H = 1024, T = this.texs, f = g.createFramebuffer(), rb = g.createRenderbuffer(), nova = (i, n, mip) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, n, i, W, H); for (const [k, v] of [[g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; };
    const cor = nova(g.RGBA8, 6, true), alt = nova(g.R16F, 1), fim = nova(g.RGBA8, 1); g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, W, H);
    g.bindFramebuffer(g.FRAMEBUFFER, f); [cor, alt].forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0)); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, rb); g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]); g.viewport(0, 0, W, H); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL);
    g.clearBufferfv(g.COLOR, 0, [0.1, 0.24, 0.24, 1]); g.clearBufferfv(g.COLOR, 1, [-3, 0, 0, 0]); g.clearBufferfv(g.DEPTH, 0, [1]);
    const q = this.q.main, vp = new Float32Array(16); vp[0] = 2 / X[1]; vp[9] = 2 / Z[1]; vp[6] = -1 / 1000; vp[12] = -(X[0] * 2 / X[1] + 1); vp[13] = -(Z[0] * 2 / Z[1] + 1); vp[15] = 1; q.fill(0); q.set(vp, 0); q.set([X[0] + X[1] / 2, 1e5, Z[0] + Z[1] / 2, 0, 0, 1, 0, 0], 64); this.fixa("main"); this.liga(16, T.impA); this.liga(5, T.t0); this.liga(6, T.t1); this.liga(7, T.t2);
    let u = this.usa("terraC"); for (const k of ["0", "1", "2"]) g.uniform4fv(u["uR" + k], terra.r[k]); g.bindVertexArray(terra.v); g.drawElements(g.TRIANGLES, terra.n, g.UNSIGNED_INT, 0);
    for (const p of pecas) { if (!p.n || (p.prog !== "obj" && p.prog !== "imp")) continue; u = this.usa(p.prog + "C"); g.uniformMatrix4fv(u.uM, false, p.m || Motor.ID); g.uniform1f(u.uPasso, 0); g.bindVertexArray(p.v); if (p.ni) g.drawElementsInstanced(g.TRIANGLES, p.ni, g.UNSIGNED_INT, 0, p.n); else g.drawArraysInstanced(g.TRIANGLES, 0, p.nv, p.n); }
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, null); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, null, 0); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, fim, 0); g.drawBuffers([g.COLOR_ATTACHMENT0]); g.disable(g.DEPTH_TEST);
    g.bindTexture(g.TEXTURE_2D, cor); g.generateMipmap(g.TEXTURE_2D); this.cheia("livre", { f, w: W, h: H }, { uD: [1 / X[1], 1 / Z[1], 0, 0] }, [cor, alt]); g.deleteTexture(cor); g.deleteFramebuffer(f); g.deleteRenderbuffer(rb); g.bindFramebuffer(g.FRAMEBUFFER, null); T.chao = fim; T.altura = alt;
  }
  lote(tipo, max, o = {}) {                                   // caixas ("cx"), barras ("seg"), linhas de tela ("lin") ou halos
    const g = this.g, v = g.createVertexArray(); g.bindVertexArray(v);
    if (tipo === "cx") { g.bindBuffer(g.ARRAY_BUFFER, this.cubo); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 24, 12); }
    else if (tipo === "imp") { this.carta ??= this.buffer(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])); g.bindBuffer(g.ARRAY_BUFFER, this.carta); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); }
    else { g.bindBuffer(g.ARRAY_BUFFER, tipo === "seg" ? this.prisma : this.faixa); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 12, 0); }
    const p = { v, nv: tipo === "seg" || tipo === "cx" ? 36 : 6, n: 0, prog: tipo, som: true, ref: false, m: null, ...o }; this.instancias(p, max); g.bindVertexArray(null); return p;
  }
  instancias(p, max) {
    const g = this.g; p.max = max; p.dados = new Float32Array(max * 12); p.ib = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, p.ib); g.bufferData(g.ARRAY_BUFFER, max * 48, g.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { g.enableVertexAttribArray(3 + i); g.vertexAttribPointer(3 + i, 4, g.FLOAT, false, 48, i * 16); g.vertexAttribDivisor(3 + i, 1); }
  }
  poe(p, l, n = l.length / 12) { const g = this.g; if (n > p.max) n = p.max; p.n = n; if (l !== p.dados) p.dados.set(l.length > n * 12 ? l.slice(0, n * 12) : l); g.bindBuffer(g.ARRAY_BUFFER, p.ib); g.bufferSubData(g.ARRAY_BUFFER, 0, p.dados, 0, n * 12); }
  parte(p, i) { const g = this.g; g.bindBuffer(g.ARRAY_BUFFER, p.ib); g.bufferSubData(g.ARRAY_BUFFER, i * 48, p.dados, i * 12, 12); }

  tamanho() { const dpr = Math.min(devicePixelRatio || 1, 2), w0 = this.tela.clientWidth * dpr, h0 = this.tela.clientHeight * dpr, k = Math.min(1, Math.sqrt(this.N.px / (w0 * h0))), w = Math.max(16, Math.round(w0 * k)), h = Math.max(16, Math.round(h0 * k)); if (this.tela.width !== w || this.tela.height !== h) { this.tela.width = w; this.tela.height = h; } return [Math.max(16, Math.round(w * this.escala)), Math.max(16, Math.round(h * this.escala))]; } // a tela fica inteira; só a cena encolhe, e o passo final devolve a nitidez
  fixa(k) { const g = this.g; g.bindBuffer(g.UNIFORM_BUFFER, this.ubo[k]); g.bufferSubData(g.UNIFORM_BUFFER, 0, this.q[k]); g.bindBufferBase(g.UNIFORM_BUFFER, 0, this.ubo[k]); }
  liga(u, t) { const g = this.g; g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); }
  cheia(prog, alvo, us, texs) { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, alvo ? alvo.f : null); g.viewport(0, 0, alvo ? alvo.w : this.tela.width, alvo ? alvo.h : this.tela.height); const u = this.usa(prog); texs.forEach((t, i) => this.liga(11 + i, t)); for (const k in us) if (us[k].length === 16) g.uniformMatrix4fv(u[k], false, us[k]); else g.uniform4fv(u[k], us[k]); g.bindVertexArray(this.nada); g.drawArrays(g.TRIANGLES, 0, 3); }
  visivel(p, pl) { if (!p.esfera) return true; const [x, y, z, r] = p.esfera; for (const q of pl) if (q[0] * x + q[1] * y + q[2] * z + q[3] < -r) return false; return true; }
  planos(m) { const o = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) { const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]); o.push(p.map((v) => v / l)); } return o; }
  desenha(lista, vp, passo) {                                 // passo: 0 cena, 1 sombra, 2 reflexo
    const g = this.g, pl = this.planos(vp); let at = null, u;
    if (passo === 0) { const o = this.ult[0].olho; for (const p of lista) p.dist = p.esfera ? Math.max(0, Math.hypot(p.esfera[0] - o[0], p.esfera[2] - o[2]) - p.esfera[3] * 0.6) : 0; lista = lista.slice().sort((a, b) => a.dist - b.dist); } // o que está na frente esconde o fundo e poupa a placa
    for (const p of lista) {
      if (!p.n || (passo === 3 ? !p.longe : p.oculta && !(passo === 1 && p.foto)) || (passo === 1 && !p.som) || (passo === 2 && !p.ref) || !this.visivel(p, pl)) continue;
      const n = passo & 1 ? p.prog + "S" : p.prog; if (n !== at) { u = this.usa(n); at = n; if (passo === 0) (p.prog === "imp" && !(this.N.taa && this.N.msaa < 2) ? g.enable(g.SAMPLE_ALPHA_TO_COVERAGE) : g.disable(g.SAMPLE_ALPHA_TO_COVERAGE)); if (p.prog === "obj" || p.prog === "imp") g.uniform1f(u.uPasso, passo & 1); if (p.prog === "seg") g.uniform1f(u.uTela, 0); }
      if (p.prog !== "seg") g.uniformMatrix4fv(u.uM, false, p.m || Motor.ID);
      g.bindVertexArray(p.v); if (p.ni) g.drawElementsInstanced(g.TRIANGLES, p.ni, g.UNSIGNED_INT, 0, p.n); else g.drawArraysInstanced(g.TRIANGLES, 0, p.nv, p.n);
    }
    g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
  }
  // c: câmera {olho, alvo, fov}; L: luz; E: cena {pecas, terra, linhas, halos, barcos}
  quadro(c, L, E) {
    this.ult = [c, L, E];
    const g = this.g, [w, h] = this.tamanho(), h0 = h, N = this.N, dc = Math.hypot(...V3.sub(c.olho, c.alvo));
    const perto = Math.max(0.6, Math.min(8, c.olho[1] * 0.03)), longe = 24000, P = M4.persp(c.fov, w / h, perto, longe), Vw = M4.olha(c.olho, c.alvo), VP = M4.mul(P, Vw); this.VP = VP; this.VPi = M4.inv(VP);
    // cascatas
    const sx = L.solSombra, r0 = Math.max(45, Math.min(480, dc * 0.85 + 20)), foco = c.foco || c.alvo;
    const casc = (ct, r, n, D = 1400, F = 2900) => { const v = M4.olha(V3.som(ct, V3.vez(sx, D)), ct, Math.abs(sx[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0]), m = M4.mul(M4.orto(r, 200, F), v), k = n / 2, a = M4.ap(m, [0, 0, 0]); m[12] += Math.round(a[0] * k) / k - a[0]; m[13] += Math.round(a[1] * k) / k - a[1]; return m; };
    this.nq = (this.nq || 0) + 1; const R1 = this.rFoto ? 700 : 1150, novaS0 = !this.S0 || !N.taa || !(this.nq & 1) || this.r0 !== r0 && Math.abs(this.r0 / r0 - 1) > 0.05; if (novaS0) { this.S0 = casc(foco, r0, N.sombra); this.r0 = r0; } const S0 = this.S0; // com suavização temporal, a sombra de perto se refaz quadro sim, quadro não
    const mudou = !this.S1 || Math.abs(V3.esc(sx, this.solS1) - 1) > 1.5e-5 || this.nq % 24 === 0; if (mudou) { this.S1 = casc(this.rFoto ? [290, 0, 90] : [330, 0, 260], R1, N.sombra2); this.solS1 = sx; }
    // cidade inteira: mapa largo, refeito só quando o sol anda e no máximo a cada 40 quadros
    const R2 = this.rFoto ? 2300 : 3700, longeMudou = !this.S2 || (V3.esc(sx, this.solS2) < 0.99993 && this.nq - this.nqS2 > 40); if (longeMudou) { this.S2 = casc([400, 0, 700], R2, 2048, 6000, 12000); this.solS2 = sx; this.nqS2 = this.nq; }
    const enche = (q, vp, olho, ref) => { q.set(vp, 0); q.set(M4.inv(vp), 16); q.set(S0, 32); q.set(this.S1, 48); q.set([...olho, L.tempo, ...L.sol, L.raio, ...L.corSol, L.noite, ...L.ceuA, L.nuvens, ...L.ceuH, 0, ...L.ceuS, N.taa ? Math.max(0.4, this.escala) : 1, ...L.ambC, 0, this.r0 * 2 / N.sombra, R1 * 2 / N.sombra2, R2 * 2 / 2048, ref, w, h, N.sombra, N.sombra2, L.nevoa, L.nevoa2, N.taa ? this.nq % 16 : -1, N.taa && N.msaa < 2 ? 1 : 0], 64); q.set(this.S2, 104); };
    const tw = this.tela.width, th = this.tela.height, hal = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, nj = this.nq % 16 + 1, jx = N.taa ? hal(nj, 2) - 0.5 : 0, jy = N.taa ? hal(nj, 3) - 0.5 : 0, Pj = new Float32Array(P); Pj[8] -= jx * 2 / w; Pj[9] -= jy * 2 / h; const VPj = M4.mul(Pj, Vw); // desvio de fração de pixel para a suavização temporal
    enche(this.q.main, VPj, c.olho, 0); enche(this.q.s0, S0, c.olho, 0); enche(this.q.s1, this.S1, c.olho, 0); if (longeMudou) enche(this.q.s2, this.S2, c.olho, 0);
    const oe = [c.olho[0], -6 - c.olho[1], c.olho[2]], ae = [c.alvo[0], -6 - c.alvo[1], c.alvo[2]], VPe = M4.mul(P, M4.olha(oe, ae)); enche(this.q.ref, VPe, oe, 1);
    const T = this.texs; g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL); g.disable(g.CULL_FACE);
    // sombras
    this.marca?.("sombra"); this.liga(16, T.impA); this.liga(17, T.impN); this.liga(18, T.chao); this.liga(19, T.altura); for (const [i, n] of [[20, "nuvem"], [21, "mat"], [22, "rel"]]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D_ARRAY, T[n]); } this.liga(0, null); this.liga(1, null); this.liga(14, null); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.6, 3);
    for (const [k, s, vp, faz] of [["s0", this.sombras[0], S0, novaS0], ["s1", this.sombras[1], this.S1, mudou], ["s2", this.sombras[2], this.S2, longeMudou]]) { if (!faz) continue; g.bindFramebuffer(g.FRAMEBUFFER, s.f); g.viewport(0, 0, s.n, s.n); g.clear(g.DEPTH_BUFFER_BIT); if (L.noite < 0.98) { this.fixa(k); this.desenha(E.pecas, vp, k === "s2" ? 3 : 1); } }
    g.disable(g.POLYGON_OFFSET_FILL);
    this.liga(0, this.sombras[0].t); this.liga(1, this.sombras[1].t); this.liga(14, this.sombras[2].t); this.liga(2, T.ruido); this.liga(3, T.pocas); this.liga(4, T.atlas); this.liga(5, T.t0); this.liga(6, T.t1); this.liga(7, T.t2); this.liga(8, T.onda); this.liga(10, T.costa); this.liga(9, null);
    // reflexo
    this.marca?.("reflexo");
    const re = this.alvo("ref", Math.max(8, Math.round(w * N.espelho)), Math.max(8, Math.round(h * N.espelho)), { cor: g.RGBA16F, prof: true });
    g.bindFramebuffer(g.FRAMEBUFFER, re.f); g.viewport(0, 0, re.w, re.h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); if (L.raio < 0.9) { this.fixa("ref"); this.desenha(E.pecas, VPe, 2); if (L.noite > 0.05 && E.halos.n) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.depthMask(false); const h = this.usa("halo"); g.uniform2fv(h.uPx, [2 / w, 2 / h0]); g.uniform1f(h.uAlto, 7); g.bindVertexArray(E.halos.v); g.drawArraysInstanced(g.TRIANGLES, 0, 6, E.halos.n); g.disable(g.BLEND); g.depthMask(true); } }
    // céu em meia resolução; a cena só copia
    this.marca?.("ceu"); this.fixa("main"); g.disable(g.DEPTH_TEST); const cu = this.alvo("ceu", w >> 1, h >> 1); this.cheia("ceu", cu, {}, []); g.enable(g.DEPTH_TEST);
    // cena
    this.marca?.("pecas");
    const hd = this.alvo("hd", w, h, { prof: true }), ms = N.taa && N.msaa < 2 ? hd : this.alvo("ms", w, h, { ms: N.msaa }); this.liga(11, null); this.liga(12, null); this.liga(13, null); g.bindFramebuffer(g.FRAMEBUFFER, ms.f); g.viewport(0, 0, w, h); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); this.fixa("main"); this.liga(9, re.t);
    this.desenha(E.pecas, VP, 0);
    this.marca?.("terra"); let u = this.usa("terra"); for (const k of ["0", "1", "2"]) g.uniform4fv(u["uR" + k], E.terra.r[k]); g.uniform4fv(u.uRF, this.rFoto || [0, 0, 0, 0]); g.uniform4fv(u.uRL, this.rLonge || [0, 0, 0, 0]); this.liga(23, T.foto || T.branco); this.liga(24, T.fotoAlt || T.branco); this.liga(25, T.fotoLonge || T.branco); g.bindVertexArray(E.terra.v); g.drawElements(g.TRIANGLES, E.terra.n, g.UNSIGNED_INT, 0);
    this.marca?.("mar"); u = this.usa("mar"); g.uniform4fv(u.uRC, E.costa); g.uniform4fv(u["uBarco[0]"], E.barcos.a); g.uniform4fv(u["uBarcoD[0]"], E.barcos.b); g.uniformMatrix4fv(u.uVPe, false, VPe); g.bindVertexArray(this.vaoMar); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    this.marca?.("ceu"); this.usa("fundo"); this.liga(11, cu.t); g.bindVertexArray(this.nada); g.depthMask(false); g.drawArrays(g.TRIANGLES, 0, 3);
    g.enable(g.BLEND); const px = [2 / w, 2 / h];
    for (const r of E.rastros || []) if (r.pecas.some((p) => p.n)) { g.blendColor(0, 0, 0, r.alfa); g.blendFunc(g.CONSTANT_ALPHA, g.ONE_MINUS_CONSTANT_ALPHA); this.desenha(r.pecas, VP, 0); }
    if (L.noite > 0.02 && E.halos.n) { g.blendFunc(g.ONE, g.ONE); u = this.usa("halo"); g.uniform2fv(u.uPx, px); g.uniform1f(u.uAlto, 1); g.bindVertexArray(E.halos.v); g.drawArraysInstanced(g.TRIANGLES, 0, 6, E.halos.n); }
    if (E.linhas.n) { g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); u = this.usa("seg"); g.uniform1f(u.uTela, 1); g.uniform2fv(u.uPx, px); g.bindVertexArray(E.linhas.v); g.drawArraysInstanced(g.TRIANGLES, 0, 6, E.linhas.n); }
    g.disable(g.BLEND); g.disable(g.DEPTH_TEST);
    // resolve
    this.marca?.("pos");
    if (ms !== hd) { g.bindFramebuffer(g.READ_FRAMEBUFFER, ms.f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, hd.f); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT, g.NEAREST); }
    let aoT = T.branco; if (N.ao && L.raio < 0.95) { const W = w >> 1, H = h >> 1, a = this.alvo("ao", W, H, { cor: g.R8 }), b = this.alvo("ao2", W, H, { cor: g.R8 }), tf = Math.tan(c.fov / 2); this.marca?.("ao"); this.cheia("ao", a, { uD: [1 / w, 1 / h, 0, 0], uE: [tf * w / h, tf, P[10], P[14]] }, [hd.d]); this.cheia("borra", b, { uD: [1 / W, 1 / H, 0, 0] }, [a.t]); aoT = b.t; }
    // brilho
    this.marca?.("brilho"); const nb = 5, bl = [hd]; for (let i = 1; i <= nb; i++) { const a = this.alvo("b" + i, Math.max(2, w >> i), Math.max(2, h >> i)); this.cheia("desce", a, { uD: [1 / bl[i - 1].w, 1 / bl[i - 1].h, i === 1 ? 1 : 0, L.limiar] }, [bl[i - 1].t]); bl.push(a); }
    let up = bl[nb]; for (let i = nb - 1; i >= 1; i--) { const a = this.alvo("u" + i, bl[i].w, bl[i].h); this.cheia("sobe", a, { uD: [1 / up.w, 1 / up.h, 0.85, 0] }, [up.t, bl[i].t]); up = a; }
    this.marca?.("taa"); let cena = hd.t, nit = [1 / w, 1 / h, 0.16 + 0.5 * (1 - this.escala), 0];
    if (N.taa) {
      const par = this.nq & 1, a = this.alvo("hist" + par, tw, th, { cor: g.RGBA16F }), b = this.alvo("hist" + (1 - par), tw, th, { cor: g.RGBA16F }), igual = this.VPa && VP.every((v, i) => v === this.VPa[i]), corte = !this.VPa || this.tam !== tw + "x" + th || Math.hypot(...V3.sub(c.olho, this.olhoA)) > Math.max(25, dc * 0.25);
      this.cheia("taa", a, { uD: [w, h, jx, jy], uE: [1 / tw, 1 / th, 2.2, corte ? 1 : 0], uM: igual ? Motor.ID : M4.mul(this.VPa || VP, this.VPi) }, [hd.t, b.t, hd.d]); cena = a.t; nit = [1 / tw, 1 / th, 0.30 + 0.3 * (1 - this.escala), 0]; this.tam = tw + "x" + th;
    }
    this.marca?.("fim"); this.VPa = VP; this.olhoA = [...c.olho];
    this.cheia("fim", null, { uD: [L.exposicao, 0.10 + 0.10 * L.noite + 0.10 * L.raio, L.saturacao, 0.85 * (1 - L.raio)], uE: nit }, [cena, aoT, up.t]);
    this.marca?.(null); this.liga(11, null); this.liga(12, null); this.liga(13, null);
  }
}
Motor.ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
