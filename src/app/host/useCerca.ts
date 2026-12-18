"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { fijarAnchoPieza } from "@/components/Invitation/layout/Lienzo";
import { ANCHO_LIENZO } from "@/helpers/posicionElemento";

/*
  Editor → Acercar: el iframe pasa a ser el tablero del editor (transparente) y
  la invitación, una hoja de 390 × z px que se recorre hacia cualquier lado y
  se acerca pellizcando (o ⌘/Ctrl + rueda), como el tablero de Dibujar. La hoja
  se redibuja a su tamaño (layout/Lienzo), así que se ve nítida.
  Estilos en styles/modules.css (html[data-cerca]).
*/
export type Cerca = {
  z: number; min: number; max: number;
  // Lo que tapan la barra, Capas y la pastilla del editor (px).
  aire: { t: number; r: number; b: number; l: number };
  // Sube en cada "Centrar".
  n: number;
  // La pieza de siempre (px de este tablero): de ahí entra y ahí regresa volando.
  desde?: Recuadro | null;
  hasta?: Recuadro | null;
};
type Recuadro = { x: number; y: number; z: number; h: number };

const VUELO_MS = 620;
// Al abrir o cerrar el riel, un panel o Capas del editor.
const RECORRE_MS = 440;
// cubic-bezier(0.5, 0, 0.15, 1)
const suave = (x: number) => {
  if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x));
  let a = 0, b = 1, u = x;
  for (let n = 0; n < 18; n++) {
    const v = 1 - u;
    if (3 * v * v * u * 0.5 + 3 * v * u * u * 0.15 + u * u * u < x) a = u; else b = u;
    u = (a + b) / 2;
  }
  return 3 * (1 - u) * u * u + u * u * u;
};
const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// La pieza de siempre (390) o el tablero.
const esChica = () => window.innerWidth <= ANCHO_LIENZO + 1;

const hoja = () => document.querySelector<HTMLElement>("[data-hoja]");
const scroller = () => document.querySelector<HTMLElement>("[data-tablero]") ?? document.scrollingElement;

// Los @media de ancho / orientación se quedan como con la pieza a 390: si no,
// el tablero (ancho) pintaría la invitación de tableta.
const congelados = new WeakSet<CSSMediaRule>();
function congelarMedia() {
  const revisar = (reglas: CSSRuleList) => {
    for (const r of Array.from(reglas)) {
      if (r instanceof CSSMediaRule) {
        if (!congelados.has(r) && /width|height|orientation/.test(r.media.mediaText)) {
          congelados.add(r);
          r.media.mediaText = window.matchMedia(r.media.mediaText).matches ? "all" : "not all";
        }
      }
      const hijas = (r as CSSGroupingRule).cssRules;
      if (hijas?.length) revisar(hijas);
    }
  };
  for (const s of Array.from(document.styleSheets)) {
    try { revisar(s.cssRules); } catch { /* hoja de otro dominio */ }
  }
}

export function useCerca({ cerca, pieza, onZoom, onFuera, onFase }: {
  cerca: Cerca | null;
  pieza: boolean;
  onZoom: (_z: number) => void;
  onFuera: () => void;
  // 'entra': lista para que el iframe crezca; 'sale': ya llegó a su lugar.
  onFase: (_fase: "entra" | "sale") => void;
}) {
  const ref = useRef(cerca);
  const avisos = useRef({ onZoom, onFuera, onFase });
  useEffect(() => { ref.current = cerca; avisos.current = { onZoom, onFuera, onFase }; });
  // El tablero ya está puesto (el iframe cambia de tamaño después del aviso).
  const [activo, setActivo] = useState(false);
  const puesto = useRef(false);
  const z = useRef<number | null>(null);
  // Punto de la hoja (px del lienzo) al centro de lo visible.
  const foco = useRef({ x: ANCHO_LIENZO / 2, y: 0 });
  const quieto = useRef(0);
  const medidas = useRef({ w: 0, h: 0, k: 1 });

  const luego = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const centro = () => {
    const a = (puesto.current ? ref.current?.aire : null) ?? { t: 0, r: 0, b: 0, l: 0 };
    return { x: a.l + (window.innerWidth - a.l - a.r) / 2, y: a.t + (window.innerHeight - a.t - a.b) / 2 };
  };
  const colocar = (p: { x: number; y: number }, en: { x: number; y: number }) => {
    // Con offset* y no con getBoundingClientRect: en Safari ese llega atrasado
    // justo después de un scroll.
    const el = hoja();
    if (!el?.offsetWidth) return;
    const k = el.offsetWidth / ANCHO_LIENZO;
    quieto.current = Date.now() + 350;
    scroller()?.scrollTo({ left: el.offsetLeft + p.x * k - en.x, top: el.offsetTop + p.y * k - en.y, behavior: "instant" });
    medidas.current = { w: window.innerWidth, h: window.innerHeight, k };
  };
  const ancho = (valor: number | null) => {
    z.current = valor;
    const html = document.documentElement;
    if (valor) html.style.setProperty("--hoja", `${ANCHO_LIENZO * valor}px`);
    else html.style.removeProperty("--hoja");
    fijarAnchoPieza(valor ? ANCHO_LIENZO * valor : null);
  };

  useEffect(() => {
    if (!pieza) return;
    const medir = () => { if (!puesto.current && esChica()) congelarMedia(); };
    medir();
    // Las hojas que llegan después (módulos que se cargan al vuelo).
    const mo = new MutationObserver(medir);
    mo.observe(document.head, { childList: true });
    const t = setTimeout(medir, 1500);
    return () => { mo.disconnect(); clearTimeout(t); };
  }, [pieza]);

  // Lo que se estaba viendo, para dejarlo al centro al entrar, salir o cambiar de zoom.
  const guardar = () => {
    const el = hoja();
    const sc = scroller();
    if (!el?.offsetWidth || !sc) return;
    // Recién acomodada: se anota cuando ya quedó quieta.
    clearTimeout(luego.current);
    const falta = quieto.current - Date.now();
    if (falta > 0) { luego.current = setTimeout(() => guardar(), falta + 20); return; }
    const k = el.offsetWidth / ANCHO_LIENZO;
    const m = medidas.current;
    if (m.w && (m.w !== window.innerWidth || m.h !== window.innerHeight || Math.abs(m.k - k) > 0.001)) return;
    const c = centro();
    foco.current = { x: (c.x + sc.scrollLeft - el.offsetLeft) / k, y: (c.y + sc.scrollTop - el.offsetTop) / k };
    medidas.current = { w: window.innerWidth, h: window.innerHeight, k };
  };
  // …o lo elegido, si estaba a la vista.
  const enfocar = () => {
    const el = hoja();
    // Con el lienzo y no con la hoja: recién cambiado el ancho, adentro todavía
    // está a la escala de antes.
    const caja = (el?.querySelector("[data-lienzo]") ?? el)?.getBoundingClientRect();
    if (!el || !caja?.width) return false;
    const k = caja.width / ANCHO_LIENZO;
    const s = el.querySelector("[data-selected]")?.getBoundingClientRect();
    const m = medidas.current;
    if (s?.height && s.height / k < 300) {
      const y = (s.top + s.height / 2 - caja.top) / k;
      if (Math.abs(y - foco.current.y) < m.h / 2 / m.k) foco.current = { x: foco.current.x, y };
    }
    return true;
  };
  const alCentro = (frames = 2) => {
    if (!enfocar()) return;
    const p = foco.current;
    const paso = (n: number) => { requestAnimationFrame(() => (n > 1 ? paso(n - 1) : colocar(p, centro()))); };
    paso(frames);
  };

  // ── Vuelo ──
  // La hoja se transforma de un lugar a otro (y se recorta como la tarjeta de
  // la pieza de siempre); el tope evita que el scroll se recorte mientras está
  // más chica. Se escribe cuadro por cuadro y no con animate(): Safari mueve la
  // transformación en otro proceso y el recorte, la sombra y el scroll le iban
  // atrasados (la hoja brincaba y se veía un marco blanco).
  const vuelo = useRef<{ parar: () => void; el: HTMLElement; piezas: HTMLElement[] } | null>(null);
  const aterrizar = () => {
    const v = vuelo.current;
    vuelo.current = null;
    if (!v) return;
    v.parar();
    for (const p of ["transform", "transform-origin", "clip-path", "will-change"]) v.el.style.removeProperty(p);
    v.piezas.forEach((x) => x.remove());
  };
  const lugar = () => {
    const el = hoja();
    const sc = scroller();
    if (!el?.offsetWidth || !sc) return null;
    return { el, sc, x: el.offsetLeft - sc.scrollLeft, y: el.offsetTop - sc.scrollTop, k: el.offsetWidth / ANCHO_LIENZO, alto: el.offsetHeight };
  };
  // Dónde se ve ahora mismo, también a medio vuelo.
  const aLaVista = () => {
    const l = lugar();
    if (!l || !vuelo.current) return l;
    const r = l.el.getBoundingClientRect();
    return { ...l, x: r.left, y: r.top, k: r.width / ANCHO_LIENZO };
  };
  // `otro`: dónde se ve en la otra punta del vuelo (esquina de la hoja y zoom);
  // `ventana`: el tramo [y, alto] del lienzo que enseña la pieza de siempre.
  const volar = (otro: { x: number; y: number; k: number }, opts: { ventana?: [number, number]; sale?: boolean; ms?: number; fin?: () => void } = {}) => {
    aterrizar();
    const l = lugar();
    if (!l) { opts.fin?.(); return; }
    const { el, sc } = l;
    const ms = opts.ms ?? VUELO_MS;
    const piezas: HTMLElement[] = [];
    const dentro = sc === document.scrollingElement ? document.body : sc;
    let sombra: HTMLElement | null = null;
    if (opts.ventana) {
      // El recorte se lleva la sombra de la hoja: va en un recuadro aparte.
      sombra = document.createElement("div");
      sombra.style.cssText = "position:fixed;left:0;top:0;pointer-events:none;box-shadow:0 24px 60px 2px rgba(12,23,27,0.24),0 2px 8px 2px rgba(12,23,27,0.1)";
      dentro.prepend(sombra);
      piezas.push(sombra);
    }
    const tope = document.createElement("div");
    tope.style.cssText = `position:absolute;left:0;top:0;width:${sc.scrollWidth}px;height:${sc.scrollHeight}px;visibility:hidden;pointer-events:none`;
    dentro.appendChild(tope);
    piezas.push(tope);
    quieto.current = Date.now() + ms + 100;
    el.style.transformOrigin = "0 0";
    el.style.willChange = "transform";
    // `e`: 0 = en la otra punta, 1 = en su lugar. Se mide en cada cuadro: si el
    // scroll o el alto cambian a medio vuelo, la hoja no brinca.
    const pintar = (e: number) => {
      const a = lugar();
      if (!a) return;
      const m = (de: number, al: number) => de + (al - de) * e;
      const x = m(otro.x, a.x), y = m(otro.y, a.y), s = m(otro.k / a.k, 1);
      el.style.transform = `translate(${x - a.x}px, ${y - a.y}px) scale(${s})`;
      if (!opts.ventana || !sombra) return;
      const [y0, h] = opts.ventana;
      const t = m(y0 * a.k, Math.max(0, -a.y - 80));
      const b = m(Math.max(0, a.alto - (y0 + h) * a.k), Math.max(0, a.alto - (window.innerHeight - a.y) - 80));
      const r = m(36 * a.k, 36);
      el.style.clipPath = `inset(${t}px 0px ${b}px 0px round ${r}px)`;
      // 2 px más adentro, para que no asome una orilla.
      const c = sombra.style;
      c.left = `${x + 2}px`;
      c.top = `${y + s * t + 2}px`;
      c.width = `${s * a.k * ANCHO_LIENZO - 4}px`;
      c.height = `${s * (a.alto - t - b) - 4}px`;
      c.borderRadius = `${Math.max(0, s * r - 2)}px`;
    };
    // El pulso: Safari baja requestAnimationFrame a 30 por segundo en un iframe
    // de otro dominio que no se ha tocado. Un recuadro invisible que cambia de
    // tamaño avisa (ResizeObserver) en cada cuadro que sí se pinta.
    const pulso = document.createElement("div");
    pulso.style.cssText = "position:fixed;left:0;top:0;height:1px;visibility:hidden;pointer-events:none";
    dentro.appendChild(pulso);
    piezas.push(pulso);
    const late = pulso.animate([{ width: "1px" }, { width: "101px" }], { duration: 1000, iterations: Infinity });
    // El reloj corre con los cuadros que sí se pintan (máx. 34 ms cada uno): si
    // uno se tarda, el vuelo se alarga en vez de saltarse un tramo.
    let va = 0;
    let antes = 0;
    const ro = new ResizeObserver(() => {
      const ahora = Number(document.timeline.currentTime ?? performance.now());
      if (antes) va += Math.min(34, ahora - antes);
      antes = ahora;
      const p = Math.min(1, va / ms);
      pintar(opts.sale ? 1 - suave(p) : suave(p));
      if (p < 1) return;
      parar();
      if (!opts.sale) aterrizar();
      opts.fin?.();
    });
    const parar = () => { ro.disconnect(); late.cancel(); };
    vuelo.current = { parar, el, piezas };
    pintar(opts.sale ? 1 : 0);
    ro.observe(pulso);
  };

  // Lo que enseñaba la pieza de siempre al pedir Acercar.
  const ventanaAntes = useRef(0);
  const cambiar = (on: boolean) => {
    aterrizar();
    puesto.current = on;
    flushSync(() => setActivo(on));
    colocar(foco.current, centro());
  };
  const hayCerca = Boolean(cerca);
  useEffect(() => {
    if (!pieza || hayCerca === puesto.current) return;
    if (hayCerca && esChica()) {
      guardar();
      const l = lugar();
      ventanaAntes.current = l ? Math.max(0, -l.y / l.k) : 0;
      avisos.current.onFase("entra");
      return;
    }
    // Sin cambio de tamaño de por medio (la pieza se recargó en Acercar…).
    if (hayCerca || esChica()) { const t = setTimeout(() => cambiar(hayCerca), 0); return () => clearTimeout(t); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hayCerca, pieza]);

  const hasta = cerca?.hasta;
  useEffect(() => {
    if (!hasta || !puesto.current) return;
    const fin = () => avisos.current.onFase("sale");
    const l = lugar();
    if (!l || sinMovimiento()) { fin(); return; }
    aterrizar();
    guardar();
    enfocar();
    const y0 = Math.min(Math.max(0, foco.current.y - hasta.h / 2), Math.max(0, l.alto / l.k - hasta.h));
    volar({ x: hasta.x, y: hasta.y - y0 * hasta.z, k: hasta.z }, { ventana: [y0, hasta.h], sale: true, fin });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasta]);

  useLayoutEffect(() => {
    if (!pieza) return;
    const html = document.documentElement;
    if (activo) { guardar(); html.dataset.cerca = ""; }
    return () => {
      if (!activo) return;
      guardar();
      foco.current = { ...foco.current, x: ANCHO_LIENZO / 2 };
      delete html.dataset.cerca;
      ancho(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, pieza]);

  const aire = cerca ? `${cerca.aire.t}px ${cerca.aire.r}px ${cerca.aire.b}px ${cerca.aire.l}px` : "";
  const aireAntes = useRef("");
  const nAntes = useRef(0);
  useLayoutEffect(() => {
    if (!activo) { if (pieza) alCentro(); return; }
    if (!cerca) return;
    // El aire nuevo ya cuenta para el centro; de dónde sale se mide antes.
    ref.current = cerca;
    const estaba = aLaVista();
    const s = document.documentElement.style;
    s.setProperty("--aire-t", `${cerca.aire.t}px`);
    s.setProperty("--aire-r", `${cerca.aire.r}px`);
    s.setProperty("--aire-b", `${cerca.aire.b}px`);
    s.setProperty("--aire-l", `${cerca.aire.l}px`);
    // El zoom que ya puso el pellizco (el editor solo lo repite).
    const centrar = nAntes.current !== cerca.n;
    nAntes.current = cerca.n;
    if (z.current === cerca.z && aireAntes.current === aire && !centrar) return;
    // − / +, Centrar y abrir o cerrar Capas, el riel o un panel (`aire`): la
    // hoja va de un lugar al otro.
    const antes = z.current && aireAntes.current && !sinMovimiento() ? estaba : null;
    const recorre = aireAntes.current !== aire;
    aireAntes.current = aire;
    if (centrar) foco.current = { ...foco.current, x: ANCHO_LIENZO / 2 };
    if (z.current !== cerca.z) ancho(cerca.z);
    alCentro();
    if (antes) queueMicrotask(() => { colocar(foco.current, centro()); volar(antes, { ms: recorre ? RECORRE_MS : 260 }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cerca?.z, cerca?.n, activo, aire]);

  useEffect(() => {
    if (!pieza) return;
    const onResize = () => {
      // El iframe ya cambió de tamaño: todo se acomoda en este mismo cuadro.
      if (!esChica() && ref.current && !puesto.current) {
        cambiar(true);
        const d = ref.current.desde;
        if (d && !sinMovimiento()) volar({ x: d.x, y: d.y - ventanaAntes.current * d.z, k: d.z }, { ventana: [ventanaAntes.current, d.h] });
      } else if (esChica() && puesto.current) cambiar(false);
      else alCentro();
    };
    document.addEventListener("scroll", guardar, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("scroll", guardar, { capture: true });
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieza]);

  // Pellizcar (dos dedos, también mueve) y ⌘/Ctrl + rueda (trackpad): mientras
  // dura, la hoja solo se transforma; al soltar se redibuja a su tamaño.
  useEffect(() => {
    if (!activo) return;
    type Gesto = { el: HTMLElement; r: DOMRect; z0: number; x0: number; y0: number; s: number; x: number; y: number };
    let g: Gesto | null = null;
    let d0 = 1;
    let soltado = 0;
    let cuadro = 0;
    let reposo: ReturnType<typeof setTimeout>;
    const empezar = (x: number, y: number) => {
      aterrizar();
      const el = hoja();
      if (!el || !z.current) return;
      const r = el.getBoundingClientRect();
      g = { el, r, z0: z.current, x0: x, y0: y, s: 1, x, y };
      el.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
    };
    const mover = (s: number, x: number, y: number) => {
      if (!g || !ref.current) return;
      const { min, max } = ref.current;
      g.s = Math.min(max / g.z0, Math.max(min / g.z0, s));
      g.x = x; g.y = y;
      g.el.style.transform = `translate(${x - g.x0}px, ${y - g.y0}px) scale(${g.s})`;
    };
    const terminar = () => {
      if (!g) return;
      const { el, r, z0, x0, y0, s, x, y } = g;
      soltado = Date.now();
      g = null;
      const nuevo = Math.round(z0 * s * 100) / 100;
      el.style.transform = "";
      el.style.transformOrigin = "";
      flushSync(() => ancho(nuevo));
      // Lo que estaba entre los dedos se queda ahí. Safari ignora el scroll
      // mientras queda un dedo en la pantalla: se repite al siguiente cuadro.
      const c = centro();
      const p = { x: (x0 - r.left) / z0 + (c.x - x) / nuevo, y: (y0 - r.top) / z0 + (c.y - y) / nuevo };
      foco.current = p;
      colocar(p, c);
      cancelAnimationFrame(cuadro);
      const hasta = performance.now() + 200;
      const repetir = () => { if (g) return; colocar(p, c); if (performance.now() < hasta) cuadro = requestAnimationFrame(repetir); };
      cuadro = requestAnimationFrame(repetir);
      if (nuevo !== z0) avisos.current.onZoom(nuevo);
    };
    const dos = (t: TouchList) => ({
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
      d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1,
    });
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const p = dos(e.touches);
      d0 = p.d;
      empezar(p.x, p.y);
    };
    const onMove = (e: TouchEvent) => {
      if (!g || e.touches.length < 2) return;
      if (e.cancelable) e.preventDefault();
      const p = dos(e.touches);
      mover(p.d / d0, p.x, p.y);
    };
    const onEnd = (e: TouchEvent) => {
      // Sin esto Safari manda al soltar un clic de lo que quedó bajo el dedo.
      if ((g || Date.now() - soltado < 350) && e.cancelable) e.preventDefault();
      if (g && e.touches.length < 2) terminar();
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (!g) empezar(e.clientX, e.clientY);
      if (g) mover(g.s * Math.exp(-e.deltaY * 0.01), g.x0, g.y0);
      clearTimeout(reposo);
      reposo = setTimeout(terminar, 140);
    };
    // Con dos dedos no se arrastra lo elegido, y Safari no hace su propio zoom.
    // Al levantar los dedos tampoco se elige lo que quedó debajo.
    const onPointer = (e: Event) => { if (g) e.stopImmediatePropagation(); };
    const enTablero = (e: Event) => !(e.target as HTMLElement | null)?.closest?.("[data-hoja]");
    const onClickTras = (e: Event) => {
      if (!g && Date.now() - soltado >= 350) {
        // En el tablero, el navegador enfocaría el texto editable más cercano.
        if (e.type === "mousedown" && enTablero(e)) e.preventDefault();
        return;
      }
      e.stopImmediatePropagation();
      e.preventDefault();
      // El dedo que ya había empezado a tocar algo lo suelta sin elegirlo.
      if (e.type === "pointerup") e.target?.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: (e as PointerEvent).pointerId, pointerType: "touch" }));
    };
    const onGesture = (e: Event) => e.preventDefault();
    // Safari deja pintados los controles de lo que se acaba de soltar: se
    // repinta la hoja.
    let pinta: ReturnType<typeof setTimeout> | undefined;
    const repintar = () => {
      clearTimeout(pinta);
      const el = hoja();
      if (!el) return;
      el.style.opacity = "0.999";
      pinta = setTimeout(() => { el.style.opacity = ""; }, 60);
    };
    window.addEventListener("iattend-layer-selection", repintar);
    // Tocar el tablero, fuera de la invitación, suelta lo elegido.
    const onClick = (e: MouseEvent) => { if (enTablero(e)) avisos.current.onFuera(); };
    const activoNo = { passive: false, capture: true } as const;
    document.addEventListener("touchstart", onStart, activoNo);
    document.addEventListener("touchmove", onMove, activoNo);
    document.addEventListener("touchend", onEnd, activoNo);
    document.addEventListener("touchcancel", onEnd, true);
    document.addEventListener("wheel", onWheel, activoNo);
    document.addEventListener("gesturestart", onGesture);
    window.addEventListener("pointermove", onPointer, true);
    window.addEventListener("click", onClickTras, true);
    window.addEventListener("pointerup", onClickTras, true);
    window.addEventListener("mousedown", onClickTras, true);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("iattend-layer-selection", repintar);
      clearTimeout(pinta);
      hoja()?.style.removeProperty("opacity");
      clearTimeout(reposo);
      cancelAnimationFrame(cuadro);
      document.removeEventListener("touchstart", onStart, activoNo);
      document.removeEventListener("touchmove", onMove, activoNo);
      document.removeEventListener("touchend", onEnd, activoNo);
      document.removeEventListener("touchcancel", onEnd, true);
      document.removeEventListener("wheel", onWheel, activoNo);
      document.removeEventListener("gesturestart", onGesture);
      window.removeEventListener("pointermove", onPointer, true);
      window.removeEventListener("click", onClickTras, true);
      window.removeEventListener("pointerup", onClickTras, true);
      window.removeEventListener("mousedown", onClickTras, true);
      document.removeEventListener("click", onClick);
    };
  }, [activo]);
}
