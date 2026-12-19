"use client";

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { message } from "antd";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Copy, Gift, MailOpen, Plus, RefreshCw, X } from "lucide-react";
import { GiftCard, InvitationUIBundle, NewInvitation } from "@/types/new_invitation";
import type { GiftBrand } from "@/lib/giftBrands/cache";
import { resolveGiftBrand } from "./Wallet/classifyGiftCard";
import { cajaSvg, idDe, relieveTexto, selloSvg, sobreSvg, sombreado, solapaSvg, tapaSvg, tiraSvg } from "./luzRegalos";
import { LluviaSobres } from "./LluviaSobres";
import { EditableText } from "../EditableText";

// Catálogo de la mesa de regalos (handoff "Mesa de Regalos Catálogo"). El
// estilo vive en gifts.style; "1a" (o vacío) es la cartera de siempre
// (Wallet.tsx, sin cambios). Aquí van 1c Sobre, 1e Baraja, 1f Girar tarjeta y
// 1h Caja de regalo y 1l Lluvia de sobres (un sobre cerrado que, al abrirlo,
// suelta sobrecitos por toda la pantalla y saca una tira "Lluvia de sobres";
// no usa tarjetas), con los mismos datos (gifts.cards) y las marcas del
// catálogo gift_brands.
//
// El contenedor (sobre, caja) es del color de la cartera; sus textos siguen
// la regla de la paleta (sobre secondary, primary; sobre primary, accent).
//
// Modo edición: tocar una tarjeta la elige (la barra "gift_card:N" del editor
// edita sus datos), "×" la elimina y "+ Tarjeta" agrega otra (hasta 5).

export const GIFT_STYLE_IDS = ["1a", "1c", "1e", "1f", "1h", "1l"] as const;
export type GiftStyleId = (typeof GIFT_STYLE_IDS)[number];

const MAX_CARDS = 5;
const EASE = "cubic-bezier(.2,.8,.2,1)";

type Props = {
  styleId: Exclude<GiftStyleId, "1a">;
  invitation: NewInvitation;
  ui: InvitationUIBundle;
  brands?: GiftBrand[];
  editMode?: boolean;
  onFieldChange?: (_path: string, _value: unknown) => void;
  textBar?: boolean;
  onFieldTool?: (_field: string, _rect: { x: number; y: number; w: number; h: number }, _section?: string) => void;
};

// ── Color ──
const parse = (hex: string) => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex ?? "");
  const n = m ? parseInt(m[1], 16) : 0x999999;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
// Mezcla `hex` hacia blanco (t > 0) o negro (t < 0).
const shade = (hex: string, t: number) => toHex(parse(hex).map((v) => (t > 0 ? v + (255 - v) * t : v * (1 + t))));
const alpha = (hex: string, a: number) => {
  const [r, g, b] = parse(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

// "Ale & Santiago" → "A&S" (sello del sobre).
const monogram = (title: string) => {
  const parts = title.split(/\s*(?:&|\by\b|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}&${parts[1][0]}`.toUpperCase();
  return (title.trim()[0] ?? "").toUpperCase();
};

const reducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

// Lienzo de diseño de 375 px que se escala al ancho disponible (transform, no
// `zoom`: Safari no escala el texto con zoom). `height` es lo que se ve, desde
// abajo del lienzo (`canvas`): cerrado, el sobre / la caja no dejan un hueco
// arriba; al abrir el bloque crece al ritmo de las tarjetas.
function Fit({ height, canvas = height, children }: { height: number; canvas?: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(Math.min(1, el.clientWidth / 375) || 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ width: "100%", height: height * scale, position: "relative", transition: `height .6s ${EASE}` }}>
      <div style={{ position: "absolute", left: "50%", bottom: 0, width: 375, height: canvas, transform: `translateX(-50%) scale(${scale})`, transformOrigin: "50% 100%" }}>
        {children}
      </div>
    </div>
  );
}

export function StyledGifts({ styleId, invitation, ui, brands = [], editMode = false, onFieldChange, textBar = false, onFieldTool }: Props) {
  const content = invitation.gifts;
  const cards = content.cards ?? [];
  const n = cards.length;
  const c = invitation.generals?.colors ?? ({} as NewInvitation["generals"]["colors"]);
  const primary = c.primary ?? "#FFFFFF";
  const secondary = c.secondary ?? "#B9AEDD";
  const accent = c.accent ?? "#29262D";
  const active = Boolean(content?.dynamic_background?.active);
  // Contenedor: el mismo color de la cartera (1a).
  const box = active ? (content.inverted ? primary : secondary) : content.inverted ? secondary : primary;
  const onBox = box === primary ? accent : primary;
  // Texto suelto sobre el bloque.
  const ink = active && content.inverted ? primary : accent;
  const font = invitation.generals?.fonts?.body?.typeFace ?? "Outfit";
  const serif = invitation.generals?.fonts?.titles?.typeFace ?? font;
  const names = invitation.cover?.title?.text?.value ?? "";
  // Nombre que va en el sobre / caja / lluvia: propio (`gifts.names`, se
  // escribe en la pieza y su tipografía sale de la barra de texto, como los
  // demás textos) o, sin él, el de la portada.
  const nombreGifts = invitation.gifts?.names || names;
  const nombreEditable = (style?: React.CSSProperties) => (
    <span onClick={editMode ? (e) => e.stopPropagation() : undefined} style={{ pointerEvents: editMode ? "auto" : "none" }}>
      <EditableText path="gifts.names" value={nombreGifts} editMode={editMode} onFieldChange={onFieldChange} style={style} />
    </span>
  );
  const reduced = reducedMotion();
  const tr = (s: string) => (reduced ? "opacity .3s" : s);

  const [messageApi, holder] = message.useMessage();
  // Ids únicos de los filtros de luz (luzRegalos.ts).
  const uid = idDe(useId());
  const capa = (html: string, style: React.CSSProperties) => (
    <div aria-hidden style={{ position: "absolute", pointerEvents: "none", ...style }} dangerouslySetInnerHTML={{ __html: html }} />
  );
  const rootRef = useRef<HTMLDivElement>(null);

  // Tarjeta elegida (abierta). Contenedor abierto en sobre / caja.
  const [sel, setSel] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [deck, setDeck] = useState(0);
  const [flip, setFlip] = useState<Record<number, boolean>>({});
  // Lluvia de sobres (1l): número de la vez que llueve (0 = no llueve).
  const [lluvia, setLluvia] = useState(0);
  const [lloviendo, setLloviendo] = useState(false);
  useEffect(() => { if (sel !== null && sel >= n) setSel(null); if (deck >= n) setDeck(0); }, [n]);
  // Al cambiar de estilo empieza cerrado.
  useEffect(() => { setSel(null); setOpen(false); setDeck(0); setFlip({}); }, [styleId]);

  // Editor de escritorio: avisa qué tarjeta quedó elegida (su barra).
  const barOpen = useRef(false);
  useEffect(() => {
    if (!editMode || !textBar) return;
    const r = rootRef.current?.getBoundingClientRect();
    const rect = { x: r?.left ?? 0, y: r?.top ?? 0, w: r?.width ?? 0, h: r?.height ?? 0 };
    if (sel !== null) { barOpen.current = true; onFieldTool?.(`gift_card:${sel}`, rect, "gifts"); }
    else if (barOpen.current) { barOpen.current = false; onFieldTool?.("gift_card_close", rect, "gifts"); }
  }, [sel, editMode, textBar]);

  const addCard = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    const next = [...cards, { kind: "store", brand: null, url: null, bank: null, name: null, number: null } as GiftCard];
    onFieldChange?.("gifts.cards", next);
    setOpen(true);
    setSel(next.length - 1);
    if (styleId === "1e") setDeck(next.length - 1);
    if (styleId === "1f") setFlip((f) => ({ ...f, [next.length - 1]: true }));
  };
  const removeCard = (i: number) => {
    setSel(null);
    setFlip({});
    setDeck(0);
    onFieldChange?.("gifts.cards", cards.filter((_, k) => k !== i));
  };

  // ── Datos de una tarjeta ──
  const info = (card: GiftCard) => {
    const isStore = card.kind !== "bank";
    const value = isStore ? (card.url ?? "").replace(/^https?:\/\/(www\.)?/, "") : [card.name, card.number].filter(Boolean).join(" · ");
    return {
      isStore,
      value,
      kind: isStore ? ui.labels.registry ?? "Mesa de regalos" : ui.labels.transfer ?? "Transferencia",
      cta: isStore ? ui.labels.seeGifts : ui.labels.copyAccount ?? "Copiar cuenta",
      Icon: isStore ? ArrowUpRight : Copy,
    };
  };
  const act = async (card: GiftCard) => {
    if (editMode) return;
    if (card.kind !== "bank") { if (card.url) window.open(card.url, "_blank", "noopener,noreferrer"); return; }
    try {
      await navigator.clipboard.writeText(card.number ?? "");
      messageApi.info(ui.labels.copied ?? "Cuenta copiada");
    } catch { /* sin portapapeles */ }
  };
  const keys = (fn: () => void) => ({
    role: "button" as const,
    tabIndex: 0,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } },
  });

  const brandOf = (card: GiftCard) => {
    const m = resolveGiftBrand(card, brands);
    return {
      bg: m.background ?? (editMode && !m.background ? "#FFFFFF" : `linear-gradient(135deg, ${shade(accent, 0.25)} 0%, ${accent} 100%)`),
      fg: m.textColor ?? (editMode && !m.background ? "#29262D" : "#FFFFFF"),
      logo: m.logoUrl,
      label: (card.kind === "bank" ? card.bank : card.brand) || (editMode ? "Nueva tarjeta" : ""),
    };
  };

  // Cara de la tarjeta: logo y, si está abierta, valor + CTA.
  const face = ({ i, showInfo, logoLeft = false, compact = false, sub }: { i: number; showInfo: boolean; logoLeft?: boolean; compact?: boolean; sub?: React.ReactNode }) => {
    const card = cards[i];
    const b = brandOf(card);
    const d = info(card);
    return (
      <div style={{ position: "absolute", inset: 0, borderRadius: compact ? 12 : 16, background: b.bg, color: b.fg, boxShadow: "0 10px 24px rgba(0,0,0,.22)", padding: compact ? "10px 12px" : "14px 16px", display: "flex", flexDirection: "column", justifyContent: "space-between", overflow: "hidden", fontFamily: font, boxSizing: "border-box" }}>
        <span style={{ alignSelf: logoLeft ? "flex-start" : "flex-end", height: compact ? 22 : 26, display: "flex", alignItems: "center", fontSize: compact ? 16 : 19, fontWeight: 600 }}>
          {b.logo ? <img src={b.logo} alt={b.label} style={{ height: "100%", maxWidth: 140, objectFit: "contain" }} /> : b.label}
        </span>
        {showInfo ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start", minWidth: 0 }}>
            {!compact && d.value && (
              <span style={{ fontSize: 11.5, border: "1.5px dashed currentColor", opacity: 0.85, borderRadius: 99, padding: "4px 10px", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", boxSizing: "border-box" }}>{d.value}</span>
            )}
            <button
              type="button"
              data-edit-row-delete
              onClick={(e) => { e.stopPropagation(); act(card); }}
              style={{ height: compact ? 26 : 30, padding: compact ? "0 11px" : "0 14px", border: "none", borderRadius: 99, background: "#FFFFFF", color: "#1B1B1B", display: "inline-flex", alignItems: "center", gap: 6, fontFamily: font, fontSize: compact ? 11 : 12, fontWeight: 600, cursor: "pointer" }}
            >
              <d.Icon size={13} />{d.cta}
            </button>
          </div>
        ) : sub}
        {editMode && showInfo && (
          <button type="button" className="edit_card_remove" aria-label="Eliminar tarjeta" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); removeCard(i); }}>
            <X size={14} strokeWidth={2.6} />
          </button>
        )}
      </div>
    );
  };

  // Nombre (abajo a la izquierda, con relieve suave) y botón normal de abrir /
  // cerrar, cada uno en su lugar del lienzo (16 px de la costura izquierda y su
  // base 14 px arriba de la de abajo; el botón a 6 px de la esquina de la costura).
  const nombre = ({ left, bottom, size, width }: { left: number; bottom: number; size: number; width: number }) => (
    <span style={{ position: "absolute", left, bottom, width, zIndex: 22, fontFamily: font, fontSize: size, fontWeight: 700, color: onBox, lineHeight: 1, textAlign: "left", textShadow: relieveTexto, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: editMode ? "auto" : "none" }}>{nombreEditable()}</span>
  );
  const boton = ({ left, top, d, Icon, label }: { left: number; top: number; d: number; Icon: React.ElementType; label: string }) => (
    <span
      {...keys(() => toggle())}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); toggle(); }}
      style={{ position: "absolute", left, top, zIndex: 22, width: d, height: d, borderRadius: "50%", border: `1.5px solid ${alpha(onBox, 0.7)}`, color: onBox, display: "grid", placeItems: "center", cursor: "pointer", boxSizing: "border-box" }}
    >
      <Icon size={16} />
    </span>
  );
  const toggle = () => { setOpen((o) => !o); setSel(null); };

  const addBtn = editMode && n < MAX_CARDS && styleId !== "1l" ? (
    <div className="edit_extra">
      <button type="button" className="edit_glass_btn" data-edit-hit onClick={addCard}><Plus size={14} /> Tarjeta</button>
    </div>
  ) : null;

  const wrap = (node: React.ReactNode) => (
    <div ref={rootRef} data-edit-hit={editMode || undefined} style={{ width: "100%" }}>
      {holder}
      {node}
      {addBtn}
    </div>
  );

  if (n === 0 && styleId !== "1l") return wrap(null);

  // Escalonado al abrir sobre / caja: de 1 a 5 tarjetas en el mismo alto.
  const step = (span: number, max: number) => (n > 1 ? Math.min(max, span / (n - 1)) : 0);

  switch (styleId) {
    // ── Sobre ──
    case "1c": {
      const gap = step(112, 56);
      return wrap(
        <Fit canvas={470} height={open ? 470 : 470 - 228}>
          {/* Reverso */}
          {capa(sobreSvg(`${uid}s`, box, onBox).atras, { left: 30, top: 240, width: 315, height: 205 })}
          {/* Solapa: gira al abrir (abierta, plana: ver luzRegalos) */}
          <div
            aria-hidden
            style={{ position: "absolute", left: 30, top: 240, width: 315, height: 133, zIndex: open ? 1 : 10, transformOrigin: "50% 0", transform: open && !reduced ? "perspective(900px) rotateX(180deg)" : "perspective(900px) rotateX(0deg)", opacity: open && reduced ? 0 : 1, transition: tr(`transform .6s ${EASE}`), pointerEvents: "none" }}
            dangerouslySetInnerHTML={{ __html: solapaSvg(`${uid}f`, box, open) }}
          />
          {cards.map((_, i) => {
            const isSel = sel === i;
            const top = !open ? 262 : isSel ? 20 : 34 + i * gap + (n === 1 ? 56 : 0);
            return (
              <div
                key={i}
                {...keys(() => open && setSel(isSel ? null : i))}
                aria-label={brandOf(cards[i]).label}
                onClick={(e) => { e.stopPropagation(); if (open) setSel(isSel ? null : i); }}
                style={{ position: "absolute", left: 45, top, width: 285, height: 178, zIndex: isSel ? 8 : i + 2, transition: tr(`top .6s ${EASE}`), transitionDelay: open && sel === null ? `${0.25 + i * 0.08}s` : "0s", cursor: open ? "pointer" : "default" }}
              >
                {face({ i, showInfo: open && isSel })}
              </div>
            );
          })}
          {/* Frente con corte en V y costura */}
          {capa(sobreSvg(`${uid}s`, box, onBox).frente, { left: 30, top: 240, width: 315, height: 205, zIndex: 9 })}
          {/* Sello de lacre con el monograma en relieve */}
          <div aria-hidden style={{ position: "absolute", left: 157.5, top: 334, width: 60, height: 60, zIndex: 11, opacity: open ? 0 : 1, transform: open ? "scale(.6)" : "scale(1)", transition: "opacity .3s, transform .3s", pointerEvents: "none" }}>
            <div style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: selloSvg(`${uid}l`, accent) }} />
            <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", paddingTop: 2, fontFamily: serif, fontSize: 16, fontWeight: 700, color: shade(accent, 0.55), opacity: 0.9, textShadow: relieveTexto }}>{monogram(names)}</span>
          </div>
          {nombre({ left: 55, bottom: 44, size: 20, width: 229 })}
          {boton({ left: 292, top: 392, d: 38, Icon: open ? X : MailOpen, label: open ? "Cerrar" : "Abrir sobre" })}
        </Fit>
      );
    }

    // ── Baraja ──
    case "1e": {
      const cur = Math.min(deck, n - 1);
      const d = info(cards[cur]);
      const go = (dir: number) => { setDeck((k) => (k + dir + n) % n); if (editMode) setSel(null); };
      const arrow = (dir: number, Icon: React.ElementType, label: string) => (
        <span {...keys(() => go(dir))} aria-label={label} onClick={(e) => { e.stopPropagation(); go(dir); }} style={{ width: 40, height: 40, borderRadius: "50%", background: alpha(ink, 0.06), color: ink, display: "grid", placeItems: "center", cursor: "pointer" }}>
          <Icon size={18} />
        </span>
      );
      return wrap(
        <Fit height={440}>
          <span style={{ position: "absolute", left: 0, right: 0, top: 24, textAlign: "center", fontFamily: font, fontSize: 11, letterSpacing: 3, textTransform: "uppercase", color: alpha(ink, 0.6) }}>{ui.labels.cards} · {cur + 1} / {n}</span>
          {cards.map((_, i) => {
            const pos = (i - cur + n) % n;
            const isFront = pos === 0;
            return (
              <div
                key={i}
                {...keys(() => (editMode ? setSel(sel === i ? null : i) : go(1)))}
                aria-label={brandOf(cards[i]).label}
                onClick={(e) => { e.stopPropagation(); if (!isFront) return; if (editMode) setSel(sel === i ? null : i); else go(1); }}
                style={{ position: "absolute", left: 37, top: 62, width: 300, height: 188, zIndex: n - pos, opacity: pos > 2 ? 0 : 1, transform: reduced ? undefined : `translateY(${pos * 16}px) scale(${1 - pos * 0.06})`, transition: tr(`transform .5s ${EASE}, opacity .4s`), cursor: "pointer", pointerEvents: isFront ? "auto" : "none" }}
              >
                {face({ i, showInfo: editMode && sel === i, sub: <span style={{ fontSize: 12, opacity: 0.85 }}>{info(cards[i]).kind}</span> })}
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 24, right: 24, top: 300, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
            <span style={{ fontFamily: font, fontSize: 13, color: ink, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.value}</span>
            <button type="button" data-edit-row-delete onClick={(e) => { e.stopPropagation(); act(cards[cur]); }} style={{ height: 38, padding: "0 18px", border: "none", borderRadius: 99, background: box, color: onBox, display: "inline-flex", alignItems: "center", gap: 6, fontFamily: font, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>
              <d.Icon size={14} />{d.cta}
            </button>
            {n > 1 && (
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 6 }}>
                {arrow(-1, ChevronLeft, "Anterior")}
                <div style={{ display: "flex", gap: 6 }}>
                  {cards.map((_, i) => <span key={i} style={{ width: i === cur ? 18 : 6, height: 6, borderRadius: 99, background: i === cur ? ink : alpha(ink, 0.2), transition: "width .3s" }} />)}
                </div>
                {arrow(1, ChevronRight, "Siguiente")}
              </div>
            )}
          </div>
        </Fit>
      );
    }

    // ── Girar tarjeta (scroll horizontal) ──
    case "1f":
      return wrap(
        <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
          {/* La fila con scroll recorta lo que sale de su caja: lleva aire de
              sobra para la sombra de las tarjetas (y márgenes negativos para
              no crecer el bloque), y se extiende a los lados del bloque. */}
          <div className="scroll-invitation" style={{ display: "flex", gap: 12, overflowX: "auto", scrollSnapType: "x mandatory", padding: "24px 24px 32px", margin: "-24px -24px -26px", scrollPadding: "0 24px", justifyContent: n === 1 ? "center" : undefined }}>
            {cards.map((card, i) => {
              const b = brandOf(card);
              const d = info(card);
              const turned = Boolean(flip[i]);
              const tap = () => { setFlip((f) => ({ ...f, [i]: !f[i] })); if (editMode) setSel(turned ? null : i); };
              return (
                <div key={i} {...keys(tap)} aria-label={b.label} onClick={(e) => { e.stopPropagation(); tap(); }} style={{ flex: "none", width: "min(300px, calc(100 * var(--vw, 1vw) - 80px))", aspectRatio: "300 / 188", perspective: 1000, cursor: "pointer", scrollSnapAlign: "center" }}>
                  <div style={{ position: "relative", width: "100%", height: "100%", transformStyle: "preserve-3d", transition: tr(`transform .6s ${EASE}`), transform: turned && !reduced ? "rotateY(180deg)" : "rotateY(0deg)" }}>
                    <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", opacity: reduced && turned ? 0 : 1, transition: "opacity .3s" }}>
                      {face({ i, showInfo: false, sub: <span style={{ fontSize: 11.5, opacity: 0.8, display: "inline-flex", alignItems: "center", gap: 5 }}><RefreshCw size={12} />{ui.labels.tapToSee ?? "Toca para ver"}</span> })}
                    </div>
                    <div style={{ position: "absolute", inset: 0, borderRadius: 16, background: "#FFFFFF", boxShadow: "0 8px 20px rgba(0,0,0,.12)", transform: reduced ? undefined : "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", display: "flex", overflow: "hidden", fontFamily: font, opacity: reduced && !turned ? 0 : 1 }}>
                      <span style={{ width: 10, flex: "none", background: b.bg }} />
                      <div style={{ flex: 1, minWidth: 0, padding: "14px 16px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontSize: 10.5, letterSpacing: 1.5, textTransform: "uppercase", color: "#787878" }}>{d.kind}</span>
                          <span style={{ fontSize: 13, fontWeight: 500, color: "#1B1B1B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.value || b.label}</span>
                        </div>
                        <button type="button" data-edit-row-delete onClick={(e) => { e.stopPropagation(); act(card); }} style={{ alignSelf: "flex-start", height: 32, padding: "0 14px", border: "none", borderRadius: 99, background: b.bg, color: b.fg, display: "inline-flex", alignItems: "center", gap: 6, fontFamily: font, fontSize: 12, fontWeight: 500, cursor: "pointer" }}>
                          <d.Icon size={13} />{d.cta}
                        </button>
                      </div>
                      {editMode && turned && (
                        <button type="button" className="edit_card_remove" aria-label="Eliminar tarjeta" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); removeCard(i); }}>
                          <X size={14} strokeWidth={2.6} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {n > 1 && (
            <span style={{ textAlign: "center", fontFamily: font, fontSize: 12, color: alpha(ink, 0.6), display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
              {ui.labels.swipe ?? "Desliza para ver más"}<ArrowRight size={13} />
            </span>
          )}
        </div>
      );

    // ── Caja de regalo ──
    case "1h": {
      const gap = step(88, 44);
      const rot = (i: number) => (n > 1 ? -6 + (12 * i) / (n - 1) : 0);
      return wrap(
        // Cerrada se ve desde el moño (y≈240).
        <Fit canvas={470} height={open ? 470 : 470 - 232}>
          {cards.map((_, i) => {
            const isSel = sel === i;
            const top = !open ? 305 : isSel ? 40 : 120 + i * gap + (n === 1 ? 44 : 0);
            const r = open && !isSel ? rot(i) : 0;
            return (
              <div
                key={i}
                {...keys(() => open && setSel(isSel ? null : i))}
                aria-label={brandOf(cards[i]).label}
                onClick={(e) => { e.stopPropagation(); if (open) setSel(isSel ? null : i); }}
                style={{ position: "absolute", left: 77, top, width: 220, height: 138, transformOrigin: "50% 100%", transform: reduced ? undefined : `rotate(${r}deg)`, zIndex: isSel ? 15 : i + 2, transition: tr(`top .6s ${EASE}, transform .6s ${EASE}`), transitionDelay: open && sel === null ? `${0.2 + i * 0.08}s` : "0s", cursor: open ? "pointer" : "default" }}
              >
                {face({ i, showInfo: open && isSel, logoLeft: true, compact: true })}
              </div>
            );
          })}
          {/* Caja (con la sombra de la tapa puesta) */}
          {capa(cajaSvg(`${uid}c`, box, onBox, !open), { left: 52, top: 270, width: 271, height: 180, zIndex: 20 })}
          {nombre({ left: 86, bottom: 38, size: 19, width: 169 })}
          {boton({ left: 263, top: 400, d: 36, Icon: open ? X : Gift, label: open ? "Cerrar" : "Abrir regalo" })}
          {/* Tapa con listón y moño */}
          <div
            {...keys(toggle)}
            aria-label={open ? "Cerrar" : "Abrir regalo"}
            onClick={(e) => { e.stopPropagation(); toggle(); }}
            style={{ position: "absolute", left: 52, top: 270, width: 271, height: 42, zIndex: open ? 1 : 21, transform: open && !reduced ? "translate(0px, -34px) rotate(-6deg)" : "none", transformOrigin: "0 100%", transition: tr(`transform .55s ${EASE}`), cursor: "pointer" }}
          >
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }} dangerouslySetInnerHTML={{ __html: tapaSvg(`${uid}t`, box, accent) }} />
          </div>
        </Fit>
      );
    }

    // ── Lluvia de sobres ──
    case "1l": {
      // No se cierra: cada toque vuelve a soltar la lluvia.
      const abrir = () => {
        setOpen(true);
        if (!reduced) { setLluvia((v) => v + 1); setLloviendo(true); }
      };
      const papel = sombreado(box, box === primary ? -0.06 : 0.82);
      const tinta = sombreado(box, box === primary ? -0.55 : -0.35);
      // Todos los colores de la paleta (sin repetir).
      const colores = [...new Set([primary, secondary, accent, c.actions ?? accent].map((x) => x.toUpperCase()))];
      return wrap(
        <Fit canvas={470} height={open ? 470 - 100 : 470 - 228}>
          {/* Reverso */}
          {capa(sobreSvg(`${uid}s`, box, onBox).atras, { left: 30, top: 240, width: 315, height: 205 })}
          {/* Solapa: gira al abrir */}
          <div
            aria-hidden
            style={{ position: "absolute", left: 30, top: 240, width: 315, height: 133, zIndex: open ? 1 : 10, transformOrigin: "50% 0", transform: open && !reduced ? "perspective(900px) rotateX(180deg)" : "perspective(900px) rotateX(0deg)", opacity: open && reduced ? 0 : 1, transition: tr(`transform .6s ${EASE}`), pointerEvents: "none" }}
            dangerouslySetInnerHTML={{ __html: solapaSvg(`${uid}f`, box, open) }}
          />
          {/* Tira que sale del sobre */}
          <div
            {...keys(abrir)}
            aria-label={ui?.labels?.envelopeRain ?? "Lluvia de sobres"}
            onClick={(e) => { e.stopPropagation(); abrir(); }}
            style={{ position: "absolute", left: 62.5, top: open ? 198 : 262, width: 250, height: 150, zIndex: 5, transition: tr(`top .7s ${EASE}`), transitionDelay: open ? ".3s" : "0s", cursor: "pointer" }}
          >
            <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }} dangerouslySetInnerHTML={{ __html: tiraSvg(`${uid}r`, papel) }} />
            <div style={{ position: "absolute", inset: 0, padding: "16px 14px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center", color: tinta, boxSizing: "border-box" }}>
              <span style={{ fontFamily: serif, fontSize: 24, lineHeight: 1.1, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{ui?.labels?.envelopeRain ?? "Lluvia de sobres"}</span>
              <span style={{ width: 36, height: 1.5, background: alpha(tinta, 0.35) }} />
              <span style={{ fontFamily: font, fontSize: 12.5, opacity: 0.75, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{nombreEditable()}</span>
            </div>
          </div>
          {/* Frente con corte en V y costura */}
          {capa(sobreSvg(`${uid}s`, box, onBox).frente, { left: 30, top: 240, width: 315, height: 205, zIndex: 9 })}
          {/* Sello de lacre */}
          <div aria-hidden style={{ position: "absolute", left: 157.5, top: 334, width: 60, height: 60, zIndex: 11, opacity: open ? 0 : 1, transform: open ? "scale(.6)" : "scale(1)", transition: "opacity .3s, transform .3s", pointerEvents: "none" }}>
            <div style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: selloSvg(`${uid}l`, accent) }} />
            <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", paddingTop: 2, fontFamily: serif, fontSize: 16, fontWeight: 700, color: shade(accent, 0.55), opacity: 0.9, textShadow: relieveTexto }}>{monogram(names)}</span>
          </div>
          {/* Todo el sobre cerrado abre */}
          {<div {...keys(abrir)} aria-label={ui?.labels?.envelopeRain ?? "Lluvia de sobres"} onClick={(e) => { e.stopPropagation(); abrir(); }} style={{ position: "absolute", left: 30, top: 240, width: 315, height: 205, zIndex: 21, cursor: "pointer" }} />}
          {nombre({ left: 55, bottom: 44, size: 20, width: 229 })}
          <span
            {...keys(abrir)}
            aria-label={ui?.labels?.envelopeRain ?? "Lluvia de sobres"}
            onClick={(e) => { e.stopPropagation(); abrir(); }}
            style={{ position: "absolute", left: 292, top: 392, zIndex: 22, width: 38, height: 38, borderRadius: "50%", border: `1.5px solid ${alpha(onBox, 0.7)}`, color: onBox, display: "grid", placeItems: "center", cursor: "pointer", boxSizing: "border-box" }}
          >
            <MailOpen size={16} />
          </span>
          {lloviendo && <LluviaSobres vez={lluvia} colores={colores} sello={accent} onFin={() => setLloviendo(false)} />}
        </Fit>
      );
    }

    default:
      return null;
  }
}
