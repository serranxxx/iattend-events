"use client";

import { fontExtras } from "../fontExtras";
import { esDedo } from "@/helpers/toque";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Bird, Cake, Camera, Church, CopyPlus, Flower, Flower2, Gem, Heart,
  Copy, Infinity as InfinityIcon, Leaf, Link2, Lock, LockOpen, Moon, Music, Sparkles, Star, Sun, Trash2, Wine,
} from "lucide-react";
import type { Generals, LayerItem } from "@/types/new_invitation";
import { Separador } from "../Separator/Separator";
import { iconsItinerary } from "@/helpers/icons";
import styles from "./section-layer.module.css";
import { AR_TRANSPARENTE, copiarTexto, destinoBoton, esCopiar, esTransparente, estiloBoton, LETRA_BOTON, linkDeBoton } from "@/helpers/botonesPdf";
import { aPx, guardarEn, medirExtras, topDe, type Extra } from "@/helpers/posicionElemento";
import { alEstirar, conZoom, estiloRecorte, fotoCompleta, moverFoto, recorteDe, topeAlEstirar, type Recorte } from "@/helpers/recorte";
import Vector from "../../Vector/Vector";
import Dibujo from "../../SideEvent/Dibujo";
import type { PopSticker } from "@/types/side_event";
import { attrsEncuadre } from "@/helpers/encuadre";
import { encuadreFigura, figuraSvg, huecoFigura } from "@/helpers/figuras";
import FiguraSvg from "./FiguraSvg";

// Capa de elementos sueltos de una sección (stickers, íconos, textos y
// líneas que el organizador pone desde Elementos / Stickers del editor de
// iattend-vite). El invitado solo los ve; en modo edición se eligen, se
// arrastran, se escalan (esquinas), se giran (manija de arriba) y tienen su
// barra (color, opacidad, al frente, duplicar, eliminar). Cada cambio sale
// por onChange con la lista completa (`decorations.<sección>`).
//
// Posición: x / y = centro y w = ancho, todo en % del ANCHO de la sección (ver
// helpers/posicionElemento.ts), así queda igual en el editor, en "Ver en vivo"
// y en cualquier teléfono. Aquí, editando, los gestos trabajan con `y` en % del
// alto de la capa (`vista`) y commit lo regresa a lo que se guarda. Los textos miden en cqw (ancho de la sección) para
// escalar igual que una imagen. Un elemento puede salirse de su sección y
// quedar montado entre dos (no se recorta).

// Íconos disponibles (mismos nombres que el panel Elementos de vite).
export const LAYER_ICONS: Record<string, React.ComponentType<React.SVGProps<SVGSVGElement> & { strokeWidth?: number }>> = {
  Heart, Sparkles, Star, Flower, Flower2, Leaf, Gem, Moon, Sun, Wine, Music, Camera, Church, Infinity: InfinityIcon, Bird, Cake,
};

// Tamaño de letra = ancho del texto × factor (en cqw).
const TEXT_FACTOR: Record<string, number> = { title: 0.16, subtitle: 0.1, body: 0.06 };
// Tamaño de letra de un texto suelto, en % del ancho de la pieza: el propio
// (`fs`, desde que se estira el recuadro por un lado) o, sin él, sale del
// ancho como siempre.
// Efecto de un texto suelto (barra del elemento → Efecto): "embossed" =
// grabado, la misma técnica que los nombres de la Mesa de regalos
// (Gifts/luzRegalos.ts `relieveTexto`): sombra abajo a la derecha y una luz
// leve arriba a la izquierda. Allá va en px sobre ~20 px de letra; aquí en em
// para seguir el tamaño, con `efectoFuerza` 10–100 (50 = igual que allá).
const efectoTexto = (it: LayerItem): React.CSSProperties => {
  if (it.efecto !== "embossed") return {};
  const k = (it.efectoFuerza ?? 50) / 50;
  const em = (n: number) => `${(n * k).toFixed(4)}em`;
  const a = (n: number) => Math.min(1, n * k).toFixed(2);
  return { textShadow: `${em(0.035)} ${em(0.055)} ${em(0.05)} rgba(0,0,0,${a(0.42)}), ${em(-0.025)} ${em(-0.035)} 0 rgba(255,255,255,${a(0.2)})` };
};
const tamanoTexto = (it: LayerItem) => it.fs ?? it.w * (TEXT_FACTOR[it.variant ?? "body"] ?? 0.06);

const LINE_BORDER: Record<string, string> = {
  solid: "1.5px solid",
  dashed: "1.5px dashed",
  dotted: "3px dotted",
  double: "4px double",
};


// Formas básicas (kind "shape"), en una caja de ancho w y alto w × ar (así
// se deforman). Cuadrado y rectángulo son una caja con borde en px y esquinas
// redondeables (radius); círculo, triángulo y estrella, un SVG 100×100
// estirado con el trazo en px de pantalla (vector-effect en cada figura: no
// se hereda del grupo, por eso antes 6px se veía mucho más grueso).
const BOX_SHAPES = new Set(["square", "rect"]);
const NS = { vectorEffect: "non-scaling-stroke" as const };
const SHAPE_PATHS: Record<string, React.ReactNode> = {
  circle: <ellipse cx="50" cy="50" rx="50" ry="50" {...NS} />,
  triangle: <polygon points="50,0 100,100 0,100" {...NS} />,
  star: <polygon points="50,2 61,37 98,37 68,59 79,96 50,73 21,96 32,59 2,37 39,37" {...NS} />,
};
// Trazo punteado / con guiones según el grosor.
const dashFor = (style: string | null | undefined, sw: number) =>
  style === "dashed" ? `${sw * 3} ${sw * 2}` : style === "dotted" ? `0 ${sw * 2}` : undefined;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// Lleva un elemento al centro del contenedor con scroll más cercano (el de la
// invitación). No scrollIntoView(): ese también recorre el documento padre y
// movía el editor de iattend-vite.
const centrarEnScroll = (el?: HTMLElement | null) => {
  if (!el) return;
  let c = el.parentElement;
  while (c && !(c.scrollHeight > c.clientHeight && /(auto|scroll)/.test(getComputedStyle(c).overflowY))) c = c.parentElement;
  // Sin contenedor propio (la invitación en PDF hace scroll con el documento).
  if (!c) {
    const r = el.getBoundingClientRect();
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - window.innerHeight / 2 + r.height / 2), behavior: "smooth" });
    return;
  }
  const r = el.getBoundingClientRect();
  const cr = c.getBoundingClientRect();
  c.scrollTo({ top: Math.max(0, c.scrollTop + r.top - cr.top - c.clientHeight / 2 + r.height / 2), behavior: "smooth" });
};
// Recortar: las líneas de los tercios.
const TERCIO: React.CSSProperties = { position: "absolute", background: "rgba(255, 255, 255, 0.55)", pointerEvents: "none" };
const horizontal = (side: string) => side === "e" || side === "w";
const newId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Props = {
  section: string;
  items: LayerItem[];
  editMode?: boolean;
  accent: string;
  titleFont?: string;
  bodyFont?: string;
  // Colores del tema (generals.colors): atajos del selector de color.
  palette?: string[];
  // Idioma del invitado (aviso "Copiado" de los botones para copiar).
  lang?: string | null;
  onChange?: (_items: LayerItem[]) => void;
};

// Distancia (px) a la que un elemento se pega a una guía al moverlo.
const SNAP_PX = 6;

export function SectionLayer({ section, items: guardados, editMode = false, accent, titleFont, bodyFont, lang, onChange }: Props) {
  // Botón para copiar que acaba de copiar: enseña "Copiado" un momento.
  const [copiado, setCopiado] = useState<string | null>(null);
  const copiadoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (copiadoTimer.current) clearTimeout(copiadoTimer.current); }, []);
  const copiarDe = async (it: LayerItem) => {
    const texto = destinoBoton(it);
    if (!texto) return;
    if (!(await copiarTexto(texto))) return;
    setCopiado(it.id);
    if (copiadoTimer.current) clearTimeout(copiadoTimer.current);
    copiadoTimer.current = setTimeout(() => setCopiado(null), 1500);
  };
  const layerRef = useRef<HTMLDivElement>(null);

  // ── Posición exacta ── Editando se mide la capa y lo que solo existe en el
  // editor (data-edit-extra), para pintar cada elemento junto al contenido que
  // le toca aunque un botón de edición lo haya empujado.
  const [medida, setMedida] = useState<{ width: number; height: number; extras: Extra[] } | null>(null);
  const zona = () => layerRef.current?.parentElement ?? null;
  const medir = () => {
    const el = layerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const extras = section === "cover" || section === "pdf" ? [] : medirExtras(zona(), r);
    const next = { width: r.width, height: r.height, extras };
    setMedida((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };
  useLayoutEffect(() => {
    if (!editMode) return;
    medir();
    const z = zona();
    if (!z) return;
    const ro = new ResizeObserver(medir);
    ro.observe(z);
    return () => ro.disconnect();
  }, [editMode, section]);
  // `y` en % del alto de la capa, como se ve (solo editando y ya medido).
  const items = editMode && medida
    ? guardados.map((it) => (it.u === "w" ? { ...it, y: (aPx(it, medida, medida.extras) / medida.height) * 100 } : it))
    : guardados;
  const enVista = editMode && medida !== null;
  const aGuardar = (next: LayerItem[]) => {
    const r = layerRef.current?.getBoundingClientRect();
    if (!r || section === "pdf") return next;
    const extras = section === "cover" ? [] : medirExtras(zona(), r);
    return next.map((it) => {
      const i = guardados.findIndex((g) => g.id === it.id);
      const antes = guardados[i];
      // Sin moverse en vertical conserva lo guardado (sin redondeos de más).
      if (antes?.u === "w" && items[i].y === it.y) return { ...it, y: antes.y, u: antes.u, anc: antes.anc };
      return { ...it, ...guardarEn(zona(), section, r, (it.y / 100) * r.height, extras) };
    });
  };

  // Invitaciones de antes: al abrirlas en el editor sus elementos pasan a la
  // posición exacta, justo donde se ven aquí. Se espera a que carguen las
  // tipografías y el alto se quede quieto. No cuenta como un cambio del
  // organizador: se guarda con lo siguiente que publique (HostClient).
  const porConvertir = editMode && section !== "pdf" && guardados.some((it) => it.u !== "w");
  const alto = medida?.height ?? 0;
  useEffect(() => {
    if (!porConvertir || !alto) return;
    let vivo = true;
    const timer = setTimeout(() => {
      void document.fonts.ready.then(() => {
        if (!vivo) return;
        window.dispatchEvent(new CustomEvent("iattend-layer-exacta", { detail: { section, items: aGuardar(items) } }));
      });
    }, 1200);
    return () => { vivo = false; clearTimeout(timer); };
  }, [porConvertir, alto, guardados]);

  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [selected, setSelected] = useState<string | null>(null);
  // Elemento mientras se arrastra / escala / gira: se pinta así y solo se
  // guarda al soltar.
  const [draft, setDraft] = useState<LayerItem | null>(null);
  const [editingText, setEditingText] = useState<string | null>(null);
  const [frameH, setFrameH] = useState(0);
  // La barra va arriba del elegido; si ahí se sale de la pantalla, abajo.
  const [barBelow, setBarBelow] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  // La barra se recorre hacia adentro si se saldría por un
  // lado de la invitación (el contenedor recorta en horizontal).
  const barRef = useRef<HTMLDivElement>(null);
  const [barShift, setBarShift] = useState(0);
  // Guías que se ven mientras se mueve (en % de la sección).
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });

  // Los ocultos con el ojo del panel Capas (`hidden`) se quedan guardados pero
  // no se pintan, ni en el editor ni para el invitado.
  const shown = items.filter((it) => !it.hidden).map((it) => (draft && draft.id === it.id ? draft : it));
  const current = shown.find((it) => it.id === selected) ?? null;

  // Lo último que se escribió en cada texto (id → texto), hasta que el
  // editor lo regresa en `items`. Un gesto o un cambio que salga de una copia
  // anterior (el gesto empezó antes de soltar el texto, o el editor aún no
  // contesta) no lo pisa: replace / commit lo vuelven a poner.
  const escritos = useRef<Record<string, string>>({});
  const itemsRef = useRef(items);
  itemsRef.current = items;
  for (const it of items) if (it.kind === "text" && escritos.current[it.id] === it.text) delete escritos.current[it.id];
  const conEscrito = (it: LayerItem): LayerItem => (it.kind === "text" && escritos.current[it.id] !== undefined ? { ...it, text: escritos.current[it.id] } : it);
  const commit = (next: LayerItem[]) => onChange?.(aGuardar(next.map(conEscrito)));
  const replace = (item: LayerItem) => commit(itemsRef.current.map((it) => (it.id === item.id ? item : it)));

  // Texto que se está escribiendo: se guarda al salir por cualquier lado
  // (blur, tocar fuera, Escape, el tablero del editor). Tocar fuera desmonta
  // el campo y el navegador no siempre manda blur.
  const editableRef = useRef<HTMLElement | null>(null);
  const finishText = () => {
    const el = editableRef.current;
    const it = items.find((x) => x.id === editingText);
    editableRef.current = null;
    setEditingText(null);
    if (!el || !it) return;
    const text = el.innerText.replace(/\n+$/, "");
    if (text !== it.text) { escritos.current[it.id] = text; replace({ ...it, text }); }
  };

  // Avisa al editor qué elemento está elegido (HostClient → REMOTE_LAYER_SELECT)
  // para su barra de propiedades.
  useEffect(() => {
    if (!editMode) return;
    window.dispatchEvent(new CustomEvent("iattend-layer-selection", { detail: { section, id: selected } }));
  }, [editMode, section, selected]);

  // ── Recortar una foto ── El marco se queda y la foto se mueve adentro
  // (arrastrar, rueda o dos dedos); los lados lo estiran. Se entra con el botón
  // de la barra del editor o con doble clic; Esc o tocar fuera termina.
  const [recorte, setRecorte] = useState<string | null>(null);
  const recortarEn = (id: string | null) => {
    setRecorte(id);
    window.dispatchEvent(new CustomEvent("iattend-layer-recorte-pieza", { detail: { id } }));
  };
  const recortando = editMode && current?.kind === "sticker" && !current.locked && recorte === current.id ? current : null;
  useEffect(() => {
    if (!editMode) return;
    const onPedido = (e: Event) => setRecorte((e as CustomEvent).detail?.id ?? null);
    window.addEventListener("iattend-layer-recorte", onPedido);
    return () => window.removeEventListener("iattend-layer-recorte", onPedido);
  }, [editMode]);
  useEffect(() => {
    if (recorte && selected !== recorte && guardados.some((it) => it.id === recorte)) recortarEn(null);
  }, [selected]);
  // Alto / ancho de la foto original.
  const narDe = (id: string) => {
    const img = itemRefs.current[id]?.querySelector("img");
    return img?.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
  };
  // Lo que usan los gestos, siempre al día.
  const vivo = useRef({ recortando, replace });
  vivo.current = { recortando, replace };
  const gestoRef = useRef<{ dedos: Map<number, { x: number; y: number }>; it: LayerItem; inicio: { x: number; y: number; d: number }; base: Recorte } | null>(null);
  const centroDe = (dedos: Map<number, { x: number; y: number }>) => {
    const p = [...dedos.values()];
    const x = p.reduce((n, q) => n + q.x, 0) / p.length;
    const y = p.reduce((n, q) => n + q.y, 0) / p.length;
    return { x, y, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 : 0 };
  };
  const moverRecorte = (e: React.PointerEvent, actual: LayerItem) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const ancho = ((actual.w / 100) * (layerRef.current?.getBoundingClientRect().width ?? 0)) || 1;
    const nar = narDe(actual.id);
    const g = gestoRef.current;
    if (g) {
      // Segundo dedo: de aquí en adelante también cambia el zoom.
      if (g.dedos.size > 1) return;
      g.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      g.base = recorteDe(g.it, nar);
      g.inicio = centroDe(g.dedos);
      return;
    }
    const dedos = new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]);
    const gesto = { dedos, it: actual, inicio: centroDe(dedos), base: recorteDe(actual, nar) };
    gestoRef.current = gesto;
    const rad = ((actual.rot ?? 0) * Math.PI) / 180;
    let movido = false;
    const onMove = (ev: PointerEvent) => {
      if (!dedos.has(ev.pointerId)) return;
      dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const p = centroDe(dedos);
      const dx = p.x - gesto.inicio.x;
      const dy = p.y - gesto.inicio.y;
      if (!movido && dedos.size === 1 && Math.hypot(dx, dy) < 3) return;
      movido = true;
      // A los ejes de la foto (girada o volteada).
      const lx = (dx * Math.cos(rad) + dy * Math.sin(rad)) * (actual.flipX ? -1 : 1);
      const ly = (-dx * Math.sin(rad) + dy * Math.cos(rad)) * (actual.flipY ? -1 : 1);
      const base = p.d && gesto.inicio.d ? conZoom(gesto.base, nar, gesto.base.z * (p.d / gesto.inicio.d)) : gesto.base;
      gesto.it = { ...actual, crop: moverFoto(base, nar, lx / ancho, ly / ancho) };
      setDraft(gesto.it);
    };
    const onUp = (ev: PointerEvent) => {
      if (!dedos.delete(ev.pointerId)) return;
      if (dedos.size) {
        gesto.base = recorteDe(gesto.it, nar);
        gesto.inicio = centroDe(dedos);
        return;
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      gestoRef.current = null;
      setDraft(null);
      if (movido) vivo.current.replace(gesto.it);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };
  // Rueda (o pellizco del trackpad) = zoom de la foto. En la ventana y antes
  // que Acercar (useCerca), que usa los mismos gestos.
  const recortandoId = recortando?.id ?? null;
  useEffect(() => {
    if (!recortandoId) return;
    let pendiente: LayerItem | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const guardar = () => {
      if (!pendiente) return;
      const it = pendiente;
      pendiente = null;
      setDraft(null);
      vivo.current.replace(it);
    };
    const enRecorte = (e: Event) => (e.target as HTMLElement | null)?.closest?.("[data-recorte]");
    const onWheel = (e: WheelEvent) => {
      const it = pendiente ?? vivo.current.recortando;
      if (!enRecorte(e) || !it) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const nar = narDe(it.id);
      const c = recorteDe(it, nar);
      pendiente = { ...it, crop: conZoom(c, nar, c.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.003))) };
      setDraft(pendiente);
      clearTimeout(timer);
      timer = setTimeout(guardar, 220);
    };
    const onTouch = (e: TouchEvent) => {
      if (!enRecorte(e)) return;
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
    };
    const opts = { passive: false, capture: true } as const;
    window.addEventListener("wheel", onWheel, opts);
    window.addEventListener("touchstart", onTouch, opts);
    window.addEventListener("touchmove", onTouch, opts);
    return () => {
      clearTimeout(timer);
      guardar();
      window.removeEventListener("wheel", onWheel, opts);
      window.removeEventListener("touchstart", onTouch, opts);
      window.removeEventListener("touchmove", onTouch, opts);
    };
  }, [recortandoId]);

  const select = (id: string | null) => {
    setSelected(id);
    if (id) window.dispatchEvent(new CustomEvent("iattend-layer-selected", { detail: { section } }));
  };

  // Alto real del elegido (para el marco y la barra).
  useLayoutEffect(() => {
    if (!selected) return;
    const h = itemRefs.current[selected]?.offsetHeight ?? 0;
    if (h !== frameH) setFrameH(h);
    const top = frameRef.current?.getBoundingClientRect().top;
    const below = top !== undefined && top - 90 < 0;
    if (below !== barBelow) setBarBelow(below);
    const fit = (el: HTMLElement | null, shift: number) => {
      if (!el) return 0;
      const r = el.getBoundingClientRect();
      const k = r.width / (el.offsetWidth || 1) || 1;
      const left = r.left - shift * k;
      const right = r.right - shift * k;
      const max = document.documentElement.clientWidth - 8;
      if (left < 8) return (8 - left) / k;
      if (right > max) return (max - right) / k;
      return 0;
    };
    const bs = Math.round(fit(barRef.current, barShift));
    if (bs !== barShift) setBarShift(bs);
  });

  // Al hacer scroll se vuelve a medir (la barra puede cambiar de lado).
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!selected) return;
    const onScroll = () => setTick((n) => n + 1);
    document.addEventListener("scroll", onScroll, true);
    return () => document.removeEventListener("scroll", onScroll, true);
  }, [selected]);

  // Elegir uno aquí suelta el de las otras secciones; el editor también
  // puede pedir elegir uno recién soltado (HostClient).
  useEffect(() => {
    if (!editMode) return;
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail?.section !== section) setSelected(null);
    };
    const onPick = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d?.section !== section) return;
      select(d.id);
      // Elegido desde el panel Capas del editor (o recién movido a este
      // módulo): la pieza baja hasta él y lo deja al centro.
      if (d.scroll) requestAnimationFrame(() => centrarEnScroll(itemRefs.current[d.id]));
    };
    const onDeselect = () => { finishText(); setSelected(null); };
    window.addEventListener("iattend-layer-selected", onOther);
    window.addEventListener("iattend-layer-select", onPick);
    window.addEventListener("iattend-edit-deselect", onDeselect);
    return () => {
      window.removeEventListener("iattend-layer-selected", onOther);
      window.removeEventListener("iattend-layer-select", onPick);
      window.removeEventListener("iattend-edit-deselect", onDeselect);
    };
  }, [editMode, section, editingText, items]);

  // Tocar fuera (otra parte de la pieza) lo suelta.
  useEffect(() => {
    if (!editMode || (!selected && !editingText)) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest?.(`[data-layer-section="${section}"] [data-layer-keep]`)) return;
      finishText();
      setSelected(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [editMode, selected, section, editingText, items]);

  // Teclado: suprimir, Escape y flechas (Shift = paso grande).
  useEffect(() => {
    if (!editMode || !selected || editingText) return;
    const onKey = (e: KeyboardEvent) => {
      const it = items.find((x) => x.id === selected);
      if (!it) return;
      const t = e.target as HTMLElement | null;
      if (t?.isContentEditable || t?.tagName === "INPUT" || t?.tagName === "TEXTAREA") return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        commit(items.filter((x) => x.id !== selected));
        setSelected(null);
      } else if (e.key === "Escape" || (e.key === "Enter" && recorte === selected)) {
        if (recorte === selected) recortarEn(null);
        else setSelected(null);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 2 : 0.5;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        replace({ ...it, x: it.x + dx, y: it.y + dy });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Gesto genérico: sigue al puntero y guarda al soltar (si se movió).
  const track = (e: React.PointerEvent, it: LayerItem, next: (_ev: PointerEvent, _rect: DOMRect) => LayerItem | null, onTap?: () => void) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX;
    const sy = e.clientY;
    // Un texto que se está escribiendo y se estira / gira / mueve sin salir
    // antes: lo escrito va con el gesto (si no, el gesto guardaba el texto de
    // antes y se borraba lo escrito).
    const vivo = editingText === it.id && editableRef.current ? editableRef.current.innerText.replace(/\n+$/, "") : (it.kind === "text" ? escritos.current[it.id] ?? null : null);
    if (vivo !== null && it.kind === "text") escritos.current[it.id] = vivo;
    const conTexto = (x: LayerItem): LayerItem => (vivo !== null && x.kind === "text" ? { ...x, text: vivo } : x);
    let moved = false;
    let last: LayerItem = conTexto(it);
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = true;
      const n = next(ev, rect);
      if (n) { last = conTexto(n); setDraft(last); }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDraft(null);
      setGuides({ x: [], y: [] });
      if (moved) replace(last);
      else if (vivo !== null && vivo !== it.text) replace(last);
      else onTap?.();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const startMove = (e: React.PointerEvent, it: LayerItem) => {
    if (!editMode || editingText === it.id || e.button !== 0) return;
    // Con el dedo, lo que no está elegido deja pasar el scroll: se elige al
    // soltar, si no se movió.
    if (esDedo(e) && selected !== it.id) {
      e.stopPropagation();
      const { clientX, clientY, pointerId } = e;
      const fin = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener("pointerup", fin);
        window.removeEventListener("pointercancel", fin);
        if (ev.type === "pointerup" && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 10) select(it.id);
      };
      window.addEventListener("pointerup", fin);
      window.addEventListener("pointercancel", fin);
      return;
    }
    select(it.id);
    // Bloqueado: se elige pero no se mueve.
    if (it.locked) { e.stopPropagation(); return; }
    const sx = e.clientX;
    const sy = e.clientY;
    // Guías: el centro de la sección y el centro de los demás elementos.
    const others = items.filter((o) => o.id !== it.id);
    const linesX = [50, ...others.map((o) => o.x)];
    const linesY = [50, ...others.map((o) => o.y)];
    const snap = (value: number, lines: number[], size: number) => {
      const tol = (SNAP_PX / size) * 100;
      let best: number | null = null;
      lines.forEach((l) => { if (Math.abs(l - value) <= tol && (best === null || Math.abs(l - value) < Math.abs(best - value))) best = l; });
      return best;
    };
    track(e, it, (ev, rect) => {
      // Puede salirse de su sección (quedar entre dos), no de la invitación.
      let x = clamp(it.x + ((ev.clientX - sx) / rect.width) * 100, -10, 110);
      let y = clamp(it.y + ((ev.clientY - sy) / rect.height) * 100, -100, 200);
      const gx = snap(x, linesX, rect.width);
      const gy = snap(y, linesY, rect.height);
      if (gx !== null) x = gx;
      if (gy !== null) y = gy;
      setGuides({ x: gx !== null ? [gx] : [], y: gy !== null ? [gy] : [] });
      return { ...it, x, y };
    });
  };

  const center = (it: LayerItem, rect: DOMRect) => ({ cx: rect.left + (it.x / 100) * rect.width, cy: rect.top + (it.y / 100) * rect.height });

  const startResize = (e: React.PointerEvent, it: LayerItem) => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const { cx, cy } = center(it, rect);
    const d0 = Math.max(4, Math.hypot(e.clientX - cx, e.clientY - cy));
    // Un texto con su propio tamaño de letra escala caja y letra juntas.
    track(e, it, (ev) => {
      const w = clamp(it.w * (Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0), 3, 160);
      return it.kind === "text" && it.fs ? { ...it, w, fs: it.fs * (w / it.w) } : { ...it, w };
    });
  };

  // Estirar una forma por un lado (sin mantener la proporción): "x" cambia el
  // ancho conservando el alto; "y" cambia solo el alto (ar).
  // El lado contrario se queda fijo: crece solo hacia donde se jala (también
  // girada: se mide sobre los ejes propios de la forma).
  const startStretch = (e: React.PointerEvent, it: LayerItem, side: "e" | "w" | "n" | "s") => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const { cx, cy } = center(it, rect);
    const rad = ((it.rot ?? 0) * Math.PI) / 180;
    const ux = { x: Math.cos(rad), y: Math.sin(rad) };   // eje del ancho
    const uy = { x: -Math.sin(rad), y: Math.cos(rad) };  // eje del alto
    const w0 = (it.w / 100) * rect.width;
    // Foto: los lados recortan (la foto se queda quieta, sin salirse de ella).
    const foto = it.kind === "sticker";
    const nar = foto ? narDe(it.id) : 1;
    const c0 = foto ? recorteDe(it, nar) : null;
    const lado = it.flipX && horizontal(side) ? (side === "e" ? "w" : "e") : it.flipY && !horizontal(side) ? (side === "n" ? "s" : "n") : side;
    const tope = c0 ? topeAlEstirar(c0, nar, lado, w0) : Infinity;
    const h0 = w0 * (c0?.ar ?? it.ar ?? (esTransparente(it) ? AR_TRANSPARENTE : 1));
    const enX = horizontal(side);
    const axis = enX ? ux : uy;
    const sign = side === "e" || side === "s" ? 1 : -1;
    const size0 = enX ? w0 : h0;
    // Punto fijo: el centro del lado contrario.
    const ax = cx - sign * axis.x * (size0 / 2);
    const ay = cy - sign * axis.y * (size0 / 2);
    const sx = e.clientX;
    const sy = e.clientY;
    track(e, it, (ev) => {
      const along = (ev.clientX - sx) * axis.x + (ev.clientY - sy) * axis.y;
      const size = clamp(size0 + sign * along, foto ? 16 : 8, tope);
      const ncx = ax + sign * axis.x * (size / 2);
      const ncy = ay + sign * axis.y * (size / 2);
      const w = enX ? size : w0;
      const h = enX ? h0 : size;
      const crop = c0 ? alEstirar(c0, nar, lado, w0, w, h) : null;
      if (c0 && !crop) return null;
      // Texto: los lados cambian el ancho del recuadro; la letra se queda.
      if (it.kind === "text") {
        return {
          ...it,
          x: ((ncx - rect.left) / rect.width) * 100,
          y: ((ncy - rect.top) / rect.height) * 100,
          w: clamp((w / rect.width) * 100, 3, 160),
          fs: tamanoTexto(it),
        };
      }
      return {
        ...it,
        x: ((ncx - rect.left) / rect.width) * 100,
        y: ((ncy - rect.top) / rect.height) * 100,
        w: clamp((w / rect.width) * 100, 1, 160),
        ...(crop ? { crop } : { ar: clamp(h / w, 0.02, 50) }),
      };
    });
  };

  const startRotate = (e: React.PointerEvent, it: LayerItem) => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const { cx, cy } = center(it, rect);
    track(e, it, (ev) => {
      let deg = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      deg = ((deg % 360) + 360) % 360;
      // Se pega a 0 / 90 / 180 / 270 cuando pasa cerca.
      const snap = Math.round(deg / 90) * 90;
      if (Math.abs(deg - snap) < 4) deg = snap % 360;
      return { ...it, rot: Math.round(deg) };
    });
  };

  const duplicate = (it: LayerItem) => {
    const copy = { ...it, id: newId(), x: clamp(it.x + 5, 0, 100), y: clamp(it.y + 5, 0, 100) };
    commit([...items, copy]);
    select(copy.id);
  };
  const remove = (it: LayerItem) => { commit(items.filter((x) => x.id !== it.id)); setSelected(null); };

  const renderContent = (it: LayerItem) => {
    const color = it.color || accent;
    // Foto redondeada: px a 390 de ancho, como los cuadrados.
    const redondeo = it.kind === "sticker" && it.radius ? `${(it.radius / 390) * 100}cqw` : undefined;
    if (it.kind === "sticker" && it.crop) {
      return (
        <span style={{ display: "block", width: "100%", overflow: "hidden", isolation: "isolate", borderRadius: redondeo, aspectRatio: `1 / ${it.crop.ar}` }}>
          <img src={it.url} alt="" draggable={false} style={{ display: "block", width: "100%", height: "100%", maxWidth: "none", objectFit: "cover", pointerEvents: "none", ...estiloRecorte(it.crop) }} />
        </span>
      );
    }
    if (it.kind === "sticker") return <img src={it.url} alt="" draggable={false} className={styles.img} style={redondeo ? { borderRadius: redondeo } : undefined} />;
    // Trazo de la herramienta Dibujar (el mismo SVG que en un Pop).
    if (it.kind === "dibujo") return <Dibujo s={it as unknown as PopSticker} />;
    if (it.kind === "icon") {
      // SVG del catálogo del editor: pintado del color del elemento (mask) o
      // tal cual si no es de un solo color.
      if (it.src && it.vector) return <Vector s={it} color={color} />;
      if (it.src) {
        return it.tint === false
          ? <img src={it.src} alt="" draggable={false} className={styles.icon} />
          : (
            <span
              className={`${styles.icon} ${styles.maskIcon}`}
              style={{ backgroundColor: color, WebkitMaskImage: `url("${it.src}")`, maskImage: `url("${it.src}")` }}
            />
          );
      }
      // "it:<n>": ícono del itinerario (react-icons) arrastrado desde Elementos.
      if (it.icon?.startsWith("it:")) {
        const ItIcon = iconsItinerary.find((x) => x.index === Number(it.icon?.slice(3)))?.value;
        if (ItIcon) return <ItIcon className={styles.icon} color={color} />;
      }
      const Icon = LAYER_ICONS[it.icon ?? ""] ?? Heart;
      return <Icon className={styles.icon} color={color} strokeWidth={1.6} />;
    }
    // Figura (placas, sobres, sello…): SVG armado por helpers/figuras.js. Se
    // voltea dentro del SVG (flipX / flipY), no con CSS: bajo un scale(-1) Chrome
    // pinta negros sus filtros de luz.
    if (it.kind === "figura") {
      // Con foto, un recuadro invisible sobre su hueco para el recorte del
      // editor (EncuadreActivo busca `data-encuadre`), como las demás fotos.
      const hueco = editMode && it.foto ? huecoFigura(it) : null;
      const i = hueco ? guardados.findIndex((g) => g.id === it.id) : -1;
      return (
        <span style={{ position: "relative", display: "block" }}>
          <FiguraSvg
            className={styles.shape}
            style={{ aspectRatio: `1 / ${it.ar ?? 1}` }}
            svg={figuraSvg(it, { uid: `fig-${it.id}`, edicion: editMode })}
          />
          {hueco && i >= 0 && (
            <span
              aria-hidden
              style={{ position: "absolute", left: `${hueco.left}%`, top: `${hueco.top}%`, width: `${hueco.width}%`, height: `${hueco.height}%`, pointerEvents: "none" }}
              {...attrsEncuadre(`decorations.${section}.${i}.frames`, it.foto, encuadreFigura(it))}
            />
          )}
        </span>
      );
    }
    if (it.kind === "shape") {
      const sw = it.strokeWidth ?? 0;
      const fill = it.color === "transparent" ? "transparent" : it.color || accent;
      const stroke = it.stroke || accent;
      if (BOX_SHAPES.has(it.variant ?? "square")) {
        const r = it.radius ?? 0;
        return (
          <span
            className={styles.shapeBox}
            style={{
              aspectRatio: `1 / ${it.ar ?? 1}`,
              background: fill,
              border: sw > 0 ? `${sw}px ${it.strokeStyle || "solid"} ${stroke}` : "none",
              borderRadius: r >= 999 ? 9999 : `${(r / 390) * 100}cqw`,
            }}
          />
        );
      }
      return (
        <span className={styles.shape} style={{ aspectRatio: `1 / ${it.ar ?? 1}` }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
            <g fill={fill === "transparent" ? "none" : fill} stroke={sw > 0 ? stroke : "none"} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dashFor(it.strokeStyle, sw)}>
              {SHAPE_PATHS[it.variant ?? "circle"] ?? SHAPE_PATHS.circle}
            </g>
          </svg>
        </span>
      );
    }
    if (it.kind === "separator") {
      // Los mismos adornos de la invitación, en el color del elemento.
      return (
        <span className={styles.separator}>
          <Separador value={Number(it.variant) || 1} generals={{ colors: { accent: color } } as unknown as Generals} />
        </span>
      );
    }
    // Botón con link (invitación en PDF). En el editor no navega: se elige y
    // se mueve como cualquier elemento; el invitado lo toca y abre su link.
    if (it.kind === "boton") {
      // Para copiar: un <button> que copia su texto y no navega.
      if (esCopiar(it)) {
        const sinTexto = !destinoBoton(it);
        const listo = copiado === it.id;
        const transparente = esTransparente(it);
        return (
          <button
            type="button"
            className={transparente ? styles.zonaLink : styles.boton}
            data-estilo={transparente ? undefined : estiloBoton(it)}
            data-sin-link={sinTexto || undefined}
            data-copiado={listo || undefined}
            aria-label={transparente ? it.text?.trim() || "Copiar" : undefined}
            onClick={editMode || sinTexto ? undefined : () => void copiarDe(it)}
            style={transparente ? { aspectRatio: `1 / ${it.ar ?? AR_TRANSPARENTE}` } : {
              "--boton-fondo": it.bg || accent,
              "--boton-tinta": it.color || "#FFFFFF",
              "--boton-borde": it.stroke || "transparent",
              "--boton-grosor": `${(it.strokeWidth ?? 0) > 0 ? it.strokeWidth : 0}px`,
              fontSize: `${it.w * LETRA_BOTON}cqw`,
              fontFamily: it.font || bodyFont,
            } as React.CSSProperties}
          >
            {transparente ? (
              <>
                {editMode && <Copy className={styles.zonaLinkIcono} />}
                {listo && <span className={styles.avisoCopiado}>{lang === "en" ? "Copied" : "Copiado"}</span>}
              </>
            ) : (
              <span className={styles.botonTexto}>
                {listo ? (lang === "en" ? "Copied" : "Copiado") : it.text?.trim() || "Copiar"}
              </span>
            )}
          </button>
        );
      }
      const href = editMode ? null : linkDeBoton(it.url);
      const externo = Boolean(href && /^https?:/i.test(href));
      // Transparente: solo la zona que se toca, sin texto ni color. Editando
      // se ve punteada con el ícono del link; el invitado no ve nada.
      if (esTransparente(it)) {
        return (
          <a
            className={styles.zonaLink}
            data-sin-link={!linkDeBoton(it.url) || undefined}
            href={href ?? undefined}
            target={externo ? "_blank" : undefined}
            rel={externo ? "noopener noreferrer" : undefined}
            aria-label={it.text?.trim() || href || "Link"}
            draggable={false}
            onClick={editMode || !href ? (e) => e.preventDefault() : undefined}
            style={{ aspectRatio: `1 / ${it.ar ?? AR_TRANSPARENTE}` }}
          >
            {editMode && <Link2 className={styles.zonaLinkIcono} />}
          </a>
        );
      }
      return (
        <a
          className={styles.boton}
          data-estilo={estiloBoton(it)}
          data-sin-link={!href || undefined}
          href={href ?? undefined}
          target={externo ? "_blank" : undefined}
          rel={externo ? "noopener noreferrer" : undefined}
          draggable={false}
          onClick={editMode || !href ? (e) => e.preventDefault() : undefined}
          style={{
            "--boton-fondo": it.bg || accent,
            "--boton-tinta": it.color || "#FFFFFF",
            "--boton-borde": it.stroke || "transparent",
            "--boton-grosor": `${(it.strokeWidth ?? 0) > 0 ? it.strokeWidth : 0}px`,
            fontSize: `${it.w * LETRA_BOTON}cqw`,
            fontFamily: it.font || bodyFont,
          } as React.CSSProperties}
        >
          <span className={styles.botonTexto}>{it.text?.trim() || "Botón"}</span>
        </a>
      );
    }
    if (it.kind === "line") return <span className={styles.line} style={{ borderTop: `${LINE_BORDER[it.variant ?? "solid"] ?? LINE_BORDER.solid} ${color}` }} />;
    const variant = it.variant ?? "body";
    const textStyle: React.CSSProperties = {
      color,
      fontFamily: it.font || (variant === "title" ? titleFont : bodyFont),
      fontWeight: variant === "title" ? 600 : variant === "subtitle" ? 500 : 400,
      fontSize: `${tamanoTexto(it)}cqw`,
      // Barra de texto del editor: negrita, cursiva, subrayado, tachado,
      // mayúsculas, espaciado, interlineado y alineación (`tx`).
      ...(it.tx?.weight ? { fontWeight: it.tx.weight } : {}),
      ...(it.tx?.align ? { textAlign: it.tx.align } : {}),
      ...fontExtras(it.tx),
      ...efectoTexto(it),
    };
    if (editingText === it.id) {
      return (
        // Sin hijos de React: el navegador es dueño del texto mientras se
        // escribe (si React lo reconcilia, un cambio de color o de tamaño
        // pisaba lo escrito). Se llena una sola vez al montarse.
        <span
          key={`escribiendo-${it.id}`}
          className={styles.text}
          style={textStyle}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => { escritos.current[it.id] = (e.currentTarget as HTMLElement).innerText.replace(/\n+$/, ""); }}
          ref={(el) => {
            editableRef.current = el;
            if (el && !el.dataset.lleno) {
              el.dataset.lleno = "1";
              el.innerText = escritos.current[it.id] ?? it.text ?? "";
            }
            if (el && document.activeElement !== el) {
              el.focus({ preventScroll: true });
              const r = document.createRange();
              r.selectNodeContents(el);
              const s = window.getSelection();
              s?.removeAllRanges();
              s?.addRange(r);
            }
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => { if (e.key === "Escape") (e.target as HTMLElement).blur(); }}
          onBlur={finishText}
        />
      );
    }
    return <span key={`texto-${it.id}`} className={styles.text} style={textStyle}>{conEscrito(it).text}</span>;
  };

  const planoDe = (it: LayerItem) => (it.blend && (it.kind === "sticker" || it.kind === "icon" || it.kind === "figura" || it.kind === "text") ? "mezcla" : it.z === "back" ? "back" : "front");

  const box = (it: LayerItem): React.CSSProperties => ({
    left: `${it.x}%`,
    top: enVista ? `${it.y}%` : topDe(it),
    width: `${it.w}%`,
    transform: `translate(-50%, -50%) rotate(${it.rot ?? 0}deg)`,
  });

  return (
    <div ref={layerRef} className={styles.layer} data-layer data-layer-section={section} data-edit={editMode || undefined} data-active={(editMode && current) || undefined}>
      {/* "mezcla": las fotos con "Combinar con el fondo" (multiplicar). Los otros
          planos tienen z-index, que aísla y la mezcla no vería el fondo: este no
          lo tiene, y cada foto lleva su z-index (el de su plano). */}
      {(["back", "front", "mezcla"] as const).map((planeName) => (
      <div key={planeName} className={planeName === "back" ? styles.clipBack : planeName === "mezcla" ? styles.clipMezcla : styles.clip}>
        {shown.filter((it) => planoDe(it) === planeName).map((it) => (
          <div
            key={it.id}
            ref={(el) => { itemRefs.current[it.id] = el; }}
            className={styles.item}
            data-kind={it.kind}
            data-selected={(editMode && selected === it.id) || undefined}
            data-layer-keep
            style={{ ...box(it), opacity: it.opacity ?? 1, ...(planoDe(it) === "mezcla" ? { mixBlendMode: "multiply" as const, zIndex: it.z === "back" ? 0 : editMode && current ? 60 : 50 } : {}), ...((it.flipX || it.flipY) && it.kind !== "figura" ? { transform: `translate(-50%, -50%) rotate(${it.rot ?? 0}deg) scale(${it.flipX ? -1 : 1}, ${it.flipY ? -1 : 1})` } : {}) }}
            onPointerDown={(e) => startMove(e, it)}
            // Tocar un elemento no elige también su módulo: eso hacía que la
            // pieza saltara al inicio de la sección.
            onClick={editMode ? (e) => e.stopPropagation() : undefined}
            onDoubleClick={() => { if (editMode && it.kind === "sticker" && !it.locked) { select(it.id); recortarEn(it.id); } if (editMode && it.kind === "text") { select(it.id); setEditingText(it.id); } }}
          >
            {renderContent(it)}
          </div>
        ))}
      </div>
      ))}

      {editMode && (guides.x.length > 0 || guides.y.length > 0) && (
        <div className={styles.guides}>
          {guides.x.map((g) => <span key={`x${g}`} className={styles.guideV} style={{ left: `${g}%` }} />)}
          {guides.y.map((g) => <span key={`y${g}`} className={styles.guideH} style={{ top: `${g}%` }} />)}
        </div>
      )}

      {editMode && current && (
        <div className={styles.chrome}>
          {recortando && (() => {
            const nar = narDe(current.id);
            const c = recorteDe(current, nar);
            const f = fotoCompleta(c, nar);
            return (
              <div
                className={styles.recortar}
                data-layer-keep
                data-recorte
                style={{ position: "absolute", pointerEvents: "auto", touchAction: "none", ...box(current), transform: `translate(-50%, -50%) rotate(${current.rot ?? 0}deg) scale(${current.flipX ? -1 : 1}, ${current.flipY ? -1 : 1})`, aspectRatio: `1 / ${c.ar}` }}
                onPointerDown={(e) => moverRecorte(e, current)}
              >
                {/* Lo que queda fuera del marco, tenue. */}
                <img
                  src={current.url}
                  alt=""
                  draggable={false}
                  style={{ position: "absolute", maxWidth: "none", opacity: 0.35, width: `${f.w * 100}%`, height: `${(f.h / c.ar) * 100}%`, left: `${f.left * 100}%`, top: `${(f.top / c.ar) * 100}%` }}
                />
                {[1, 2].map((n) => (
                  <React.Fragment key={n}>
                    <span style={{ ...TERCIO, left: `${(n * 100) / 3}%`, top: 0, bottom: 0, width: 1 }} />
                    <span style={{ ...TERCIO, top: `${(n * 100) / 3}%`, left: 0, right: 0, height: 1 }} />
                  </React.Fragment>
                ))}
              </div>
            );
          })()}
          <div ref={frameRef} className={styles.frame} data-recortando={recortando ? true : undefined} data-layer-keep style={{ ...box(current), height: frameH }} onClick={(e) => e.stopPropagation()}>
            {!current.locked && (["nw", "ne", "sw", "se"] as const).map((c) => (
              <span key={c} className={styles.handle} data-corner={c} onPointerDown={(e) => startResize(e, current)} />
            ))}
            {/* Formas: manijas en los lados para estirar sin mantener la proporción. */}
            {!current.locked && (current.kind === "shape" || recortando || esTransparente(current)) && (["e", "w", "n", "s"] as const).map((side) => (
              <span
                key={side}
                className={styles.sideHandle}
                data-side={side}
                onPointerDown={(e) => startStretch(e, current, side)}
              />
            ))}
            {/* Texto: manijas en los lados para el ancho del recuadro (la letra no cambia). */}
            {!current.locked && current.kind === "text" && !recortando && (["e", "w"] as const).map((side) => (
              <span key={side} className={styles.sideHandle} data-side={side} onPointerDown={(e) => startStretch(e, current, side)} />
            ))}
            {!current.locked && !recortando && <span className={styles.rotate} onPointerDown={(e) => startRotate(e, current)} />}
          </div>

          {/* Solo los trazos de Dibujar (ahí no hay barra del elemento). Lo
              demás se bloquea, duplica y elimina en la barra del editor. */}
          {current.kind === "dibujo" && <div
            ref={barRef}
            className={styles.bar}
            data-layer-keep
            data-below={barBelow || undefined}
            // Arriba deja libre la manija de giro; si no cabe arriba, va abajo.
            style={{ left: `${current.x}%`, top: barBelow ? `calc(${current.y}% + ${frameH / 2 + 14}px)` : `calc(${current.y}% - ${frameH / 2 + 46}px)`, marginLeft: barShift }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className={styles.barBtn} title={current.locked ? "Desbloquear" : "Bloquear"} data-on={current.locked || undefined} onClick={() => replace({ ...current, locked: !current.locked })}>
              {current.locked ? <Lock size={18} /> : <LockOpen size={18} />}
            </button>
            <button type="button" className={styles.barBtn} title="Duplicar" onClick={() => duplicate(current)}>
              <CopyPlus size={18} />
            </button>
            <button type="button" className={styles.barBtn} title="Eliminar" onClick={() => remove(current)}>
              <Trash2 size={18} />
            </button>
          </div>}
        </div>
      )}
    </div>
  );
}
