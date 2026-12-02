/*
  Controles del invitado de una invitación en PDF (en código "Edición
  avanzada": `invitations.data.estiloPdf`), handoff "Editor de Diseño —
  paleta, forma, estilo de botón y secciones".
  Gemela: iattend-vite/src/modules/Invitation/Pdf/estiloPdf.js.
  Ver iattend-vite/docs/invitacion-pdf.md.

  **Automático = como siempre.** Lo que no se configura se ve exactamente como
  antes de esta función (el dock de vidrio, los radios, las sombras y los
  colores de `generals.colors`): ninguna invitación cambia sola. Solo lo
  elegido a mano pinta otra cosa.

  data.estiloPdf = {
    palette:   { base, sup, claro, acento },      // 4 roles; sin valor = generals.colors (primary, secondary, accent, actions)
    shape:     'pill' | 'round' | 'square',       // sin valor = auto (los radios de siempre)
    shadow:    'sin' | 'suave' | 'media' | 'fuerte', // sin valor = auto (las sombras de siempre)
    btnStyle:  'solido' | 'contorno' | 'frost' | 'liquid' | 'sticker' | 'relieve', // sin valor = auto (el vidrio de siempre)
    assign:    { dock: {…}, pases: {…}, lia: {…}, editar: {…} }, // solo lo cambiado: un rol o un #hex
    secShadow: { dock?, pases?, lia?, editar? },  // sombra propia de una sección
  }
  Cada slot tiene el rol que ya usaba (SECCIONES); los que antes eran una
  mezcla (burbuja de Lia, tarjetas, texto sobre acentos) no tienen rol: Auto.
  El Wall (Fotos) conserva su diseño de fotos.
*/

export type Rol = "base" | "sup" | "claro" | "acento";
export type Paleta = Record<Rol, string>;
export type Seccion = "dock" | "pases" | "lia" | "editar";
export type Forma = "pill" | "round" | "square";
export type Sombra = "sin" | "suave" | "media" | "fuerte";
export type EstiloBoton = "auto" | "solido" | "contorno" | "frost" | "liquid" | "sticker" | "relieve";

export const ROLES: Rol[] = ["base", "sup", "claro", "acento"];
// Slots de cada sección con el rol que ya usaban (null = Auto, una mezcla).
export const SECCIONES: Record<Seccion, [string, Rol | null][]> = {
  dock: [["fondo", "acento"], ["icon", "claro"], ["activa", "claro"], ["activaTxt", "base"]],
  pases: [["fondo", "base"], ["texto", "claro"], ["icono", "acento"], ["pase", "base"], ["qr", "claro"]],
  lia: [["fondo", "base"], ["texto", "claro"], ["icono", "acento"], ["burbuja", null], ["tuya", "claro"]],
  editar: [["fondo", "base"], ["texto", "claro"], ["acento", "acento"], ["acentoTxt", null], ["tarjetas", null]],
};
const FORMAS: Forma[] = ["pill", "round", "square"];
const SOMBRAS: Sombra[] = ["sin", "suave", "media", "fuerte"];
const ESTILOS: EstiloBoton[] = ["solido", "contorno", "frost", "liquid", "sticker", "relieve"];

type Crudo = {
  palette?: Partial<Paleta>;
  shape?: Forma;
  shadow?: Sombra;
  btnStyle?: EstiloBoton;
  assign?: Partial<Record<Seccion, Record<string, string>>>;
  secShadow?: Partial<Record<Seccion, Sombra>>;
};

const HEX = /^#[0-9a-f]{6}$/i;

// ── Color ──
const luz = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (x: number) => {
    const v = x / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
};
// Texto sobre un color (handoff): claro sobre oscuro y al revés.
export const tintaSobre = (fondo: string) => (HEX.test(fondo) && luz(fondo) > 0.4 ? "#2A2919" : "#F7F3E1");
// `a` encima de `b` con opacidad `t` (los blancos translúcidos de inputs y tarjetas).
export const mezclar = (a: string, b: string, t: number) => {
  if (!HEX.test(a) || !HEX.test(b)) return b;
  const na = parseInt(a.slice(1, 7), 16);
  const nb = parseInt(b.slice(1, 7), 16);
  const c = (s: number) => Math.round(((na >> s) & 255) * t + ((nb >> s) & 255) * (1 - t));
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, "0")}`;
};
// El texto tal cual si se lee sobre ese fondo (contraste ≥ 4.5); si no, la
// tinta clara u oscura que más contraste (un naranja medio lleva la oscura).
const contraste = (x: string, y: string) => {
  const [a, b] = [luz(x), luz(y)].sort((m, n) => n - m);
  return (a + 0.05) / (b + 0.05);
};
export const legibleSobre = (texto: string | undefined, fondo: string) => {
  if (!HEX.test(fondo)) return texto ?? "#2A2919";
  if (texto && HEX.test(texto) && contraste(texto, fondo) >= 4.5) return texto;
  return contraste("#2A2919", fondo) >= contraste("#F7F3E1", fondo) ? "#2A2919" : "#F7F3E1";
};
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// Los 4 roles = la paleta de Diseño tal cual: Fondo, Contrastes, Textos, Acentos.
export const paletaBase = (generals?: { colors?: Record<string, string | undefined> } | null): Paleta => {
  const c = generals?.colors ?? {};
  const h = (v: string | undefined, d: string) => (HEX.test(v ?? "") ? (v as string) : d);
  return { base: h(c.primary, "#FFFFFF"), sup: h(c.secondary, "#FFFFFF"), claro: h(c.accent, "#29262D"), acento: h(c.actions, "#29262D") };
};

export const estiloPdfCrudo = (data: unknown): Crudo | null => {
  const e = (data as { estiloPdf?: unknown } | null)?.estiloPdf;
  return e && typeof e === "object" ? (e as Crudo) : null;
};

// ── Forma, sombra y estilo de botón (tablas del handoff) ──
const RADIOS: Record<Forma, Record<string, number>> = {
  pill: { btn: 99, cerrar: 99, hoja: 36, tarjeta: 22, icono: 14, burbuja: 20, dock: 99, dockIn: 99 },
  round: { btn: 14, cerrar: 12, hoja: 26, tarjeta: 16, icono: 12, burbuja: 14, dock: 22, dockIn: 16 },
  square: { btn: 4, cerrar: 4, hoja: 10, tarjeta: 6, icono: 4, burbuja: 6, dock: 8, dockIn: 5 },
};
const SOMBRA: Record<Sombra, string> = {
  sin: "none",
  suave: "0 4px 14px rgba(0,0,0,.14)",
  media: "0 10px 28px rgba(0,0,0,.26)",
  fuerte: "0 18px 44px rgba(0,0,0,.4)",
};
// La sombra de siempre del botón / la barra de vidrio.
const SOMBRA_VIDRIO = "0 8px 32px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.08), inset 0 1.5px 0 rgba(255, 255, 255, 0.65)";

export type Pintura = { bg: string; border: string; sh: string; blur: string; color: string };
// bs() del handoff + "auto" = el vidrio de siempre (fondo al 62 %, borde blanco
// tenue, desenfoque 28 px). `sombra` undefined = la de siempre de cada estilo.
// El texto / íconos siempre son `txt` (lo que dice el panel en "Íconos y
// texto"), también en Contorno, Frost y Liquid (el handoff los pintaba del
// color del botón y no se podían cambiar).
export const pintarBoton = (estilo: EstiloBoton, base: string, txt: string, sombra?: string): Pintura => {
  const tinta = txt;
  switch (estilo) {
    case "auto": return {
      bg: `color-mix(in srgb, ${base} 62%, transparent)`, border: "1px solid rgba(255, 255, 255, 0.5)",
      sh: sombra ?? SOMBRA_VIDRIO, blur: "blur(28px) saturate(200%)", color: txt,
    };
    case "contorno": return { bg: "transparent", border: `2px solid ${base}`, sh: "none", blur: "none", color: tinta };
    case "frost": return { bg: rgba(base, 0.38), border: "1px solid rgba(255,255,255,.28)", sh: sombra ?? SOMBRA.media, blur: "blur(16px) saturate(1.3)", color: tinta };
    case "liquid": return {
      bg: `linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,.04) 55%,rgba(255,255,255,.12)),${rgba(base, 0.22)}`,
      border: "1px solid rgba(255,255,255,.55)",
      sh: "inset 0 1px 1px rgba(255,255,255,.8), inset 0 -2px 4px rgba(0,0,0,.14), 0 10px 26px rgba(0,0,0,.22)",
      blur: "blur(6px) saturate(1.9)", color: tinta,
    };
    case "sticker": return { bg: base, border: "3px solid #FFFFFF", sh: "3px 4px 0 rgba(0,0,0,.35)", blur: "none", color: txt };
    case "relieve": return {
      bg: `linear-gradient(180deg,rgba(255,255,255,.18),rgba(0,0,0,.08)),${base}`, border: "0px solid transparent",
      sh: "inset 0 2px 0 rgba(255,255,255,.35), inset 0 -3px 0 rgba(0,0,0,.25), 0 4px 10px rgba(0,0,0,.22)", blur: "none", color: txt,
    };
    default: return { bg: base, border: "0px solid transparent", sh: sombra ?? SOMBRA.media, blur: "none", color: txt };
  }
};

export type EstiloResuelto = {
  // Color de cada slot; undefined = Auto (la mezcla de siempre, el CSS de respaldo).
  colores: Record<Seccion, Record<string, string | undefined>>;
  asignado: (_sec: Seccion, _slot: string) => boolean;
  // Sombra por sección; undefined = la de siempre.
  sombras: Record<Seccion, string | undefined>;
  // Radios de la forma; null = auto (los de siempre).
  radios: Record<string, number> | null;
  estiloBoton: EstiloBoton;
  // Botón CONFIRMAR / barra (y las pestañas en las hojas).
  dock: Pintura;
  // Guardar cambios / Confirmar; null = el de siempre.
  guardar: Pintura | null;
  // Cerrar de cada hoja; null = el de siempre.
  cerrar: Record<"pases" | "lia" | "editar", Pintura> | null;
};

// Todo lo configurado ya resuelto; null = nada configurado (como siempre).
export const resolverEstilo = (data: unknown): EstiloResuelto | null => {
  const e = estiloPdfCrudo(data);
  if (!e) return null;
  const pal: Paleta = { ...paletaBase((data as { generals?: { colors?: Record<string, string> } })?.generals) };
  for (const r of ROLES) if (HEX.test(e.palette?.[r] ?? "")) pal[r] = e.palette![r] as string;
  const colores = {} as Record<Seccion, Record<string, string | undefined>>;
  const asignados = new Set<string>();
  for (const [sec, slots] of Object.entries(SECCIONES) as [Seccion, [string, Rol | null][]][]) {
    colores[sec] = {};
    for (const [slot, rol] of slots) {
      const v = e.assign?.[sec]?.[slot];
      const valor = ROLES.includes(v as Rol) ? pal[v as Rol] : HEX.test(v ?? "") ? (v as string) : undefined;
      if (valor) asignados.add(`${sec}.${slot}`);
      colores[sec][slot] = valor ?? (rol ? pal[rol] : undefined);
    }
  }
  const global = SOMBRAS.includes(e.shadow as Sombra) ? (e.shadow as Sombra) : null;
  const sombras = {} as Record<Seccion, string | undefined>;
  for (const sec of Object.keys(SECCIONES) as Seccion[]) {
    const s = e.secShadow?.[sec];
    const elegida = SOMBRAS.includes(s as Sombra) ? (s as Sombra) : global;
    sombras[sec] = elegida ? SOMBRA[elegida] : undefined;
  }
  const forma = FORMAS.includes(e.shape as Forma) ? (e.shape as Forma) : null;
  const estiloBoton: EstiloBoton = ESTILOS.includes(e.btnStyle as EstiloBoton) ? (e.btnStyle as EstiloBoton) : "auto";
  const c = colores;
  const auto = estiloBoton === "auto";
  return {
    colores,
    asignado: (sec, slot) => asignados.has(`${sec}.${slot}`),
    sombras,
    radios: forma ? RADIOS[forma] : null,
    estiloBoton,
    dock: pintarBoton(estiloBoton, c.dock.fondo as string, c.dock.icon as string, sombras.dock),
    // Auto: el de siempre (texto de la sección de fondo, fondo de texto); con
    // estilo elegido, pintado con él (handoff: editar.texto / editar.fondo).
    guardar: auto ? null : pintarBoton(estiloBoton, c.editar.texto as string, c.editar.fondo as string, sombras.editar),
    // El ícono, del texto de la sección si se lee sobre el fondo del botón: sin
    // burbuja / tarjetas elegidas el fondo ES el texto y la ✕ no se veía.
    cerrar: auto ? null : (() => {
      const boton = (fondo: string, texto: string) => pintarBoton(estiloBoton, fondo, legibleSobre(texto, fondo), "none");
      return {
        pases: boton(c.pases.pase as string, c.pases.texto as string),
        lia: boton(c.lia.burbuja ?? (c.lia.texto as string), c.lia.texto as string),
        editar: boton(c.editar.tarjetas ?? (c.editar.texto as string), c.editar.texto as string),
      };
    })(),
  };
};

// Variables CSS de una pintura (prefijo `--cerrar`, `--boton`…).
export const varsPintura = (prefijo: string, p: Pintura, radio?: number): Record<string, string> => ({
  [`${prefijo}-fondo`]: p.bg,
  [`${prefijo}-borde-linea`]: p.border,
  [`${prefijo}-sombra`]: p.sh,
  [`${prefijo}-blur`]: p.blur,
  [`${prefijo}-texto`]: p.color,
  ...(radio != null ? { [`${prefijo}-radio`]: `${radio}px` } : {}),
});

// Botón flotante y hoja de confirmar de Lite / Paperless (sin dock). Lo que no
// se configuró queda como siempre (undefined). Lo usan InvitacionPdf y MuestrarioPdf.
export type BotonPintado = { fondo: string; texto: string; bordeLinea: string; sombra: string; blur: string; radio?: number };
export const estiloConfirmar = (estilo: EstiloResuelto | null) => {
  if (!estilo) return null;
  const a = estilo.asignado;
  const radio = estilo.radios?.btn;
  const conBoton = estilo.estiloBoton !== "auto" || a("dock", "fondo") || a("dock", "icon") || radio != null || estilo.sombras.dock != null;
  // En Lite el texto del botón siempre fue el fondo (base), no los textos.
  const fondoBoton = estilo.colores.dock.fondo as string;
  const textoBoton = a("dock", "icon") ? (estilo.colores.dock.icon as string) : (estilo.colores.editar.fondo as string);
  const p = estilo.estiloBoton === "auto"
    ? { bg: `${fondoBoton}70`, border: "1px solid rgba(255, 255, 255, 0.45)", sh: estilo.sombras.dock ?? SOMBRA_VIDRIO, blur: "blur(28px) saturate(200%)", color: textoBoton }
    : pintarBoton(estilo.estiloBoton, fondoBoton, textoBoton, estilo.sombras.dock);
  const ed = estilo.colores.editar;
  return {
    boton: conBoton ? { fondo: p.bg, texto: p.color, bordeLinea: p.border, sombra: p.sh, blur: p.blur, radio } as BotonPintado : undefined,
    botonHoja: estilo.guardar
      ? ({ fondo: estilo.guardar.bg, texto: estilo.guardar.color, bordeLinea: estilo.guardar.border, sombra: estilo.guardar.sh, blur: estilo.guardar.blur, radio } as BotonPintado)
      : radio != null ? ({ radio } as BotonPintado) : undefined,
    cerrar: estilo.cerrar?.editar ?? null,
    radioCerrar: estilo.radios?.cerrar,
    // generals.colors que lee Confirm (tarjetas sin elegir = los contrastes de siempre).
    colores: { primary: ed.fondo as string, accent: ed.texto as string, actions: ed.acento as string, ...(ed.tarjetas ? { secondary: ed.tarjetas } : {}) },
  };
};
