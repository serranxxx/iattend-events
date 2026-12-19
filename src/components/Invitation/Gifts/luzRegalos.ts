// Luz y sombra de la mesa de regalos (handoff del lienzo "Figuras de I attend",
// artboards 13–15, 19 dic 2026): sobre (1c), caja (1h) y cartera (1a). Cada
// pieza que se mueve es su propio SVG (capa), con los mismos filtros de luz de
// las figuras (helpers/figuras.js). Colores: `box` = contenedor, `onBox` =
// textos y costuras, `accent` = moño y sello. Sin textura (es de la app).
// `k` hace únicos los ids (puede haber varias en la página).
import { filtroRelieve, filtroSombra, gradLuz, lacreSvg, MATERIAL } from "@/helpers/figuras";

const T = 0.6; // relieve por omisión (el de las figuras)
const S = 0.45; // sombra por omisión
const papel = { ...MATERIAL.papel, edge: 1.3, alto: 1.8 };
const carton = { ...MATERIAL.carton, edge: 1.8, alto: 2.4 };

const parse = (hex: string) => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex ?? "");
  const n = m ? parseInt(m[1], 16) : 0x999999;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const sombreado = (hex: string, t: number) =>
  `#${parse(hex).map((v) => Math.round(Math.max(0, Math.min(255, t > 0 ? v + (255 - v) * t : v * (1 + t)))).toString(16).padStart(2, "0")).join("")}`;
const r1 = (v: number) => Math.round(v * 10) / 10;
const rectR = (x: number, y: number, w: number, h: number, r: number) =>
  `M${r1(x + r)},${r1(y)}H${r1(x + w - r)}Q${r1(x + w)},${r1(y)} ${r1(x + w)},${r1(y + r)}V${r1(y + h - r)}Q${r1(x + w)},${r1(y + h)} ${r1(x + w - r)},${r1(y + h)}H${r1(x + r)}Q${r1(x)},${r1(y + h)} ${r1(x)},${r1(y + h - r)}V${r1(y + r)}Q${r1(x)},${r1(y)} ${r1(x + r)},${r1(y)}Z`;

export const idDe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "");

const svg = (viewBox: string, cuerpo: string, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%" aria-hidden="true" style="display:block;overflow:visible"><defs>${defs}</defs>${cuerpo}</svg>`;

const comunes = (k: string) =>
  filtroSombra(`${k}-sh`, S)
  + filtroSombra(`${k}-shc`, 0.18)
  + `<filter id="${k}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter>`
  + `<filter id="${k}-blur2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>`
  + gradLuz(`${k}-luz`, T);

// Costura punteada grabada: sombra arriba-izq. y filo de luz abajo-der.
const costura = (d: string, color: string, op = 0.4) =>
  `<path d="${d}" fill="none" stroke="#000" stroke-opacity="0.3" stroke-width="1.6" stroke-dasharray="5 4" transform="translate(-0.5 -0.6)"/>`
  + `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="1.2" stroke-dasharray="5 4" transform="translate(0.5 0.7)"/>`
  + `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="1.3" stroke-dasharray="5 4"/>`;
const pieza = (filtro: string, d: string, fill: string) => `<g filter="url(#${filtro})"><path d="${d}" fill="${fill}"/></g>`;

// Relieve suave del nombre (CSS, para no perder la tipografía de la invitación).
export const relieveTexto = "0.7px 1.1px 1px rgba(0,0,0,.42), -0.5px -0.7px 0 rgba(255,255,255,.2)";

// ── Sobre (1c) ── 315 × 205, en el lienzo de 375 en (30, 240).
export const sobreSvg = (k: string, box: string, onBox: string) => {
  const W = 315;
  const H = 205;
  // Esquinas de arriba rectas: ahí empalma la solapa abierta.
  const body = `M0,0H${W}V${H - 10}Q${W},${H} ${W - 10},${H}H10Q0,${H} 0,${H - 10}Z`;
  const front = "M0,0L157.5,106.6L315,0V195Q315,205 305,205H10Q0,205 0,195Z";
  const defs = comunes(k) + filtroRelieve(`${k}-p`, papel, T, { grano: false })
    + `<linearGradient id="${k}-fr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sombreado(box, 0.06)}"/><stop offset="1" stop-color="${sombreado(box, -0.07)}"/></linearGradient>`
    + `<clipPath id="${k}-cb"><path d="${body}"/></clipPath><clipPath id="${k}-cf"><path d="${front}"/></clipPath>`;
  return {
    // Reverso (lo que queda detrás de las tarjetas).
    atras: svg(`0 0 ${W} ${H}`, `<path d="${body}" fill="#000" filter="url(#${k}-sh)"/>` + pieza(`${k}-p`, body, sombreado(box, -0.2)), defs),
    // Frente: bolsillo en V con las solapas laterales un poco más oscuras.
    frente: svg(`0 0 ${W} ${H}`,
      pieza(`${k}-p`, front, `url(#${k}-fr)`)
      + `<path d="M0,0L150,112L0,205Z" fill="#000" fill-opacity="0.07" clip-path="url(#${k}-cf)"/><path d="M315,0L165,112L315,205Z" fill="#000" fill-opacity="0.07" clip-path="url(#${k}-cf)"/>`
      + `<rect width="${W}" height="${H}" fill="url(#${k}-luz)" clip-path="url(#${k}-cf)"/>`
      + costura("M9,114V188Q9,196 17,196H298Q306,196 306,188V114", onBox), defs),
  };
};
// Solapa (315 × 133): cerrada lleva su bisel y su sombra sobre el frente;
// abierta (girada) va plana, porque bajo un giro de 180° Chrome pinta negros
// los filtros de luz.
export const solapaSvg = (k: string, box: string, abierta: boolean) => {
  const flap = "M0,7Q0,0 7,0H308Q315,0 315,7L171,122Q157.5,133 144,122Z";
  // Abierta, el filo de la bisagra va recto para empalmar con el cuerpo.
  if (abierta) return svg("0 0 315 133", `<path d="M0,0H315L171,122Q157.5,133 144,122Z" fill="${sombreado(box, 0.08)}"/>`);
  const defs = comunes(k) + filtroRelieve(`${k}-p`, papel, T, { grano: false });
  return svg("0 0 315 133",
    `<path d="${flap}" fill="#000" fill-opacity="0.38" filter="url(#${k}-blur)" transform="translate(0 6)"/>`
    + pieza(`${k}-p`, flap, sombreado(box, -0.15))
    + `<path d="${flap}" fill="url(#${k}-luz)"/>`, defs);
};
// Sello de lacre (60 × 60) en accent.
export const selloSvg = (k: string, accent: string) => {
  const e = 30 / 132;
  return svg("0 0 60 60", lacreSvg(k, accent, null, { tono: 60, sombra: 45, tx: null }, 30 - 150 * e, 30 - 150 * e, e));
};

// ── Caja de regalo (1h) ── caja 271 × 180 (con el hueco de la tapa arriba) y
// tapa 271 × 42, en el lienzo de 375 en (52, 270).
export const cajaSvg = (k: string, box: string, onBox: string, conTapa: boolean) => {
  const caja = "M16,30H255Q261,30 261,36V164Q261,180 245,180H26Q10,180 10,164V36Q10,30 16,30Z";
  const defs = comunes(k) + filtroRelieve(`${k}-c`, carton, T, { grano: false })
    + `<linearGradient id="${k}-bx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${box}"/><stop offset="1" stop-color="${sombreado(box, -0.12)}"/></linearGradient>`
    + `<clipPath id="${k}-cb"><path d="${caja}"/></clipPath>`;
  return svg("0 0 271 180",
    `<path d="${caja}" fill="#000" filter="url(#${k}-sh)"/>`
    + pieza(`${k}-c`, caja, `url(#${k}-bx)`)
    + `<rect x="0" y="30" width="271" height="150" fill="url(#${k}-luz)" clip-path="url(#${k}-cb)"/>`
    + costura(rectR(18, 38, 235, 134, 10), onBox)
    // la sombra de la tapa sobre la caja (solo puesta)
    + (conTapa ? `<rect x="2" y="30" width="267" height="20" rx="8" fill="#000" fill-opacity="0.45" filter="url(#${k}-blur)" clip-path="url(#${k}-cb)"/>` : ""), defs);
};
export const tapaSvg = (k: string, box: string, accent: string) => {
  const lid = rectR(0, 0, 271, 42, 8);
  const rib = accent;
  const lazo = (cx: number, cy: number, rot: number, rx = 18, ry = 12.5) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})"/>`;
  const lazos = lazo(119, -6, -18) + lazo(152, -6, 18);
  const defs = comunes(k) + filtroRelieve(`${k}-c`, carton, T, { grano: false })
    + filtroRelieve(`${k}-r`, { ...MATERIAL.lacre, edge: 2.2, alto: 3, spec: 0.7, exp: 22 }, T, { grano: false })
    + `<linearGradient id="${k}-ld" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sombreado(box, 0.12)}"/><stop offset="1" stop-color="${sombreado(box, -0.03)}"/></linearGradient>`
    + `<linearGradient id="${k}-sat" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${sombreado(rib, -0.25)}"/><stop offset="0.35" stop-color="${sombreado(rib, 0.22)}"/><stop offset="0.6" stop-color="${rib}"/><stop offset="1" stop-color="${sombreado(rib, -0.3)}"/></linearGradient>`
    + `<linearGradient id="${k}-satv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sombreado(rib, 0.25)}"/><stop offset="1" stop-color="${sombreado(rib, -0.25)}"/></linearGradient>`
    + `<clipPath id="${k}-cl"><path d="${lid}"/></clipPath>`;
  return svg("0 0 271 42",
    `<path d="${lid}" fill="#000" filter="url(#${k}-shc)"/>`
    + pieza(`${k}-c`, lid, `url(#${k}-ld)`)
    + `<path d="M8,1.5H263" stroke="#fff" stroke-opacity="0.18" stroke-width="1.2"/>`
    + `<rect x="117" y="0" width="37" height="42" fill="#000" fill-opacity="0.35" filter="url(#${k}-blur2)" clip-path="url(#${k}-cl)"/>`
    + `<g filter="url(#${k}-r)" clip-path="url(#${k}-cl)"><rect x="120.5" y="-4" width="30" height="50" fill="url(#${k}-sat)"/></g>`
    + `<g fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="7" filter="url(#${k}-blur2)" transform="translate(2 5)" clip-path="url(#${k}-cl)">${lazos}</g>`
    + `<g filter="url(#${k}-r)"><g fill="none" stroke="url(#${k}-satv)" stroke-width="7">${lazos}</g></g>`
    + `<g fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="1.4" transform="translate(-0.8 -1.6)">${lazo(119, -6, -18, 16, 11)}${lazo(152, -6, 18, 16, 11)}</g>`
    + `<rect x="127.5" y="-12" width="16" height="14" rx="4.5" fill="#000" fill-opacity="0.4" filter="url(#${k}-blur2)" transform="translate(1 3)"/>`
    + `<g filter="url(#${k}-r)"><rect x="127.5" y="-12" width="16" height="14" rx="4.5" fill="${sombreado(rib, -0.15)}"/></g>`, defs);
};

// ── Cartera (1a) ── se arma al tamaño real de la cartera (w × h, px) y del
// bolsillo (pw × ph), que cambian con el ancho de la pantalla.
export const carteraSvg = (k: string, w: number, h: number, box: string, onBox: string) => {
  const shell = rectR(0, 0, w, h, 26);
  const inner = rectR(10, 9, w - 20, h - 18, 17);
  const defs = comunes(k) + filtroRelieve(`${k}-c`, carton, T, { grano: false })
    + `<clipPath id="${k}-cs"><path d="${shell}"/></clipPath><clipPath id="${k}-ci"><path d="${inner}"/></clipPath>`;
  return svg(`0 0 ${w} ${h}`,
    `<path d="${shell}" fill="#000" filter="url(#${k}-sh)"/>`
    + pieza(`${k}-c`, shell, sombreado(box, -0.04))
    + `<rect width="${w}" height="${h}" fill="url(#${k}-luz)" clip-path="url(#${k}-cs)"/>`
    + costura(rectR(5, 5, w - 10, h - 10, 21), onBox, 0.22)
    // hueco interior: más oscuro, con sombra interna arriba
    + `<path d="${inner}" fill="${sombreado(box, -0.18)}"/>`
    + `<path d="${shell}${inner}" fill-rule="evenodd" fill="#000" fill-opacity="0.55" filter="url(#${k}-blur)" transform="translate(0 3)" clip-path="url(#${k}-ci)"/>`, defs);
};
export const bolsilloSvg = (k: string, w: number, h: number, box: string, onBox: string) => {
  const pocket = `M0,0H${w}V${h - 18}Q${w},${h} ${w - 18},${h}H18Q0,${h} 0,${h - 18}Z`;
  const defs = comunes(k) + filtroRelieve(`${k}-c`, carton, T, { grano: false })
    + `<linearGradient id="${k}-pk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sombreado(box, 0.04)}"/><stop offset="1" stop-color="${sombreado(box, -0.08)}"/></linearGradient>`
    + `<linearGradient id="${k}-ao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></linearGradient>`;
  return svg(`0 0 ${w} ${h}`,
    // las tarjetas se oscurecen al entrar al bolsillo
    `<rect x="8" y="-23" width="${w - 16}" height="23" fill="url(#${k}-ao)"/>`
    + `<path d="${pocket}" fill="#000" fill-opacity="0.35" filter="url(#${k}-blur2)" transform="translate(0 -2)"/>`
    + pieza(`${k}-c`, pocket, `url(#${k}-pk)`)
    + `<path d="M6,0.8H${w - 6}" stroke="#fff" stroke-opacity="0.2" stroke-width="1.2"/>`
    + costura(`M6,0V${h - 18}Q6,${h - 6} 18,${h - 6}H${w - 18}Q${w - 6},${h - 6} ${w - 6},${h - 18}V0`, onBox, 0.3), defs);
};

// ── Lluvia de sobres (1l) ── sobrecito que cae (60 × 40): cuerpo con su
// degradado de luz, solapa en V con sombra y un punto de lacre en accent. Sin
// filtros de luz (caen decenas a la vez): solo degradados, para que no pese.
export const sobrecitoSvg = (k: string, color: string, sello: string) =>
  svg("0 0 60 40",
    `<rect x="0.5" y="0.5" width="59" height="39" rx="4" fill="url(#${k}-g)"/>`
    + `<path d="M1,3L30,24L59,3" fill="none" stroke="#000" stroke-opacity="0.18" stroke-width="1.4"/>`
    + `<path d="M0.5,4.5Q0.5,0.5 4.5,0.5H55.5Q59.5,0.5 59.5,4.5L32,23Q30,24.5 28,23Z" fill="url(#${k}-s)"/>`
    + `<path d="M3,36L24,20M57,36L36,20" stroke="#000" stroke-opacity="0.1" stroke-width="1"/>`
    + `<circle cx="30" cy="22" r="5" fill="url(#${k}-l)"/>`
    + `<rect x="0.5" y="0.5" width="59" height="39" rx="4" fill="none" stroke="#fff" stroke-opacity="0.25"/>`,
    `<linearGradient id="${k}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${sombreado(color, 0.14)}"/><stop offset="1" stop-color="${sombreado(color, -0.14)}"/></linearGradient>`
    + `<linearGradient id="${k}-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sombreado(color, 0.05)}"/><stop offset="1" stop-color="${sombreado(color, -0.2)}"/></linearGradient>`
    + `<radialGradient id="${k}-l" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="${sombreado(sello, 0.3)}"/><stop offset="1" stop-color="${sombreado(sello, -0.25)}"/></radialGradient>`);

// Tira de papel que sale del sobre ("Lluvia de sobres"), 250 × 150. Papel
// mate: sin bisel ni brillo, solo una sombra corta y un grano muy suave.
export const tiraSvg = (k: string, color: string) => {
  const d = rectR(0, 0, 250, 150, 3);
  const defs = `<filter id="${k}-sd" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="1.6"/></filter>`
    + `<filter id="${k}-gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.07"/></feComponentTransfer><feComposite in2="SourceGraphic" operator="in"/></filter>`;
  return svg("0 0 250 150",
    `<path d="${d}" fill="#000" fill-opacity="0.16" filter="url(#${k}-sd)" transform="translate(0 1.5)"/>`
    + `<path d="${d}" fill="${color}"/>`
    + `<path d="${d}" fill="#000" filter="url(#${k}-gr)"/>`, defs);
};
