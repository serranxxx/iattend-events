"use client";

import { attrsEncuadre, encuadreDe, estiloEncuadre } from "@/helpers/encuadre";
import { esDedo } from "@/helpers/toque";
import { lighter } from "@/helpers/functions";
import { useIsLargeScreen } from "../layout/InvitationLayout";
import { fontExtras } from "../fontExtras";
import Image from "next/image";
import React, { useEffect, useRef, useState } from "react";
import { forwardRef } from "react";
import styles from "./cover.module.css";
import { InvitationUIBundle, NewInvitation } from "@/types/new_invitation";
import Countdown from "./countDown/CountDown";
import { blurStyle, shadowBackground } from "./coverEffects";
import { EditableText } from "../EditableText";
import { Type, ImagePlus, Plus } from "lucide-react";

// Alto del "+ Cuenta regresiva" en el editor: botón (~44px) y 12px arriba y abajo.
const DATE_ADD_SPACE = 68;
// Línea de la portada que sigue el título en cada fila (posicionElemento.ts).
const ANCLAS = ["top", "center", "bottom"] as const;

type CoverProps = {
  dev: boolean;
  invitation: NewInvitation | null;
  height: string | number;
  validated?: boolean;
  ui?: InvitationUIBundle | null;
  lang?: string | null;
  // "aside": panel izquierdo fijo del layout web (≥768).
  variant?: "full" | "aside";
  // Solo en "aside": lo que va arriba del título (reproductor de la canción).
  topSlot?: React.ReactNode;
  // Solo en "aside": reserva el espacio inferior donde flota el dock.
  reserveDock?: boolean;
  // Layout móvil de la invitación: la portada mide lo mismo que el área de la
  // invitación (min-height 110vmax en invitation.module.css), que en Safari
  // llega hasta abajo de la pantalla, detrás de su barra. Título y contador se
  // acomodan solo en la parte visible (100dvh) para que la barra no los tape.
  bleed?: boolean;
  // Dentro del lienzo de 390 (layout/Lienzo): alto de la caja de la portada.
  // Su `--alto-pantalla` es lo visible, donde van el texto y los elementos.
  altoCaja?: string;
  // Modo edición (ver Invitation.tsx): el título se escribe directo encima y
  // se arrastra; título y fecha se tocan para abrir su control en el editor.
  editMode?: boolean;
  onFieldChange?: (_path: string, _value: unknown) => void;
  onSelectField?: (_field: "title" | "date" | null) => void; // null = se soltó
  textBar?: boolean; // el editor muestra su barra de texto: sin la "T" del título
  // Botón de herramienta pegado al bloque (hoy: tipografía del título). Manda
  // su posición dentro de la pieza para que el editor abra el popover ahí.
  onFieldTool?: (_field: "title" | "date" | "cover_media", _rect: { x: number; y: number; w: number; h: number }) => void;
};

// Cuadrantes del título (modo edición): la misma retícula 3×3 del panel de
// Portada (align_x × align_y). Arrastrar el asa o tocar un cuadrante lo
// acomoda ahí; no hay posición libre.
const ALIGN_X = ["left", "center", "right"] as const;
const ALIGN_Y = ["flex-start", "center", "flex-end"] as const;
type Cell = { col: number; row: number };

const cellFromPointer = (clientX: number, clientY: number, box: DOMRect): Cell => ({
  col: Math.min(2, Math.max(0, Math.floor(((clientX - box.left) / box.width) * 3))),
  row: Math.min(2, Math.max(0, Math.floor(((clientY - box.top) / box.height) * 3))),
});

const isVideo = (url: string) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);

const toArray = (src: string | string[] | null | undefined): string[] => {
  if (!src) return [];
  if (typeof src === 'string') return src.trim() ? [src] : [];
  if (Array.isArray(src)) return src.filter((s): s is string => typeof s === 'string' && !!s.trim());
  return []; // guard against unexpected JSONB objects
};

export const Cover = forwardRef<HTMLDivElement, CoverProps>(function Cover(
  { ui, lang, dev, invitation, height: _height, validated = true, variant = "full", topSlot, reserveDock = false, bleed = false, altoCaja, editMode = false, textBar = false, onFieldChange, onSelectField, onFieldTool },
  ref
) {
  const cover = invitation?.cover;
  // Cuenta regresiva con un estilo del catálogo (no "1a", el de siempre).
  const tallDate = Boolean(cover?.date.active) && Boolean(cover?.date?.style) && cover?.date?.style !== "1a";
  const generals = invitation?.generals;

  // Modo edición: título y fecha son bloques que se tocan y se arrastran
  // (como en los Pops). Un toque elige el bloque; arrastrarlo lo
  // lleva a un cuadrante (título: la retícula 3×3 del panel; fecha: arriba o
  // abajo del título); con el título ya elegido, otro toque entra a escribir.
  type Block = "title" | "date";
  const [selectedField, setSelectedField] = useState<Block | null>(null);
  const [dragKind, setDragKind] = useState<Block | null>(null);
  const [hoverCell, setHoverCell] = useState<Cell | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const slotsRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; kind: Block; moved: boolean; soloToque: boolean } | null>(null);
  // Copia del elegido para los listeners del documento (closures viejas).
  const selectedRef = useRef<Block | null>(null);
  selectedRef.current = selectedField;
  const onSelectFieldRef = useRef(onSelectField);
  onSelectFieldRef.current = onSelectField;

  useEffect(() => { if (!editMode) setSelectedField(null); }, [editMode]);

  // Tocar fuera de los bloques (el fondo, otro módulo) los deselecciona y
  // cierra la escritura del título.
  useEffect(() => {
    if (!editMode) return;
    const release = () => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (selectedRef.current === null) return;
      setSelectedField(null);
      onSelectFieldRef.current?.(null); // el editor esconde el botón del título
    };
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("[data-edit-sub]")) return;
      release();
    };
    const onDeselect = () => release();
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("iattend-edit-deselect", onDeselect);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("iattend-edit-deselect", onDeselect);
    };
  }, [editMode]);

  const currentCell: Cell = {
    col: Math.max(0, ALIGN_X.indexOf(cover?.title.position.align_x ?? "center")),
    row: Math.max(0, ALIGN_Y.indexOf(cover?.title.position.align_y ?? "center")),
  };
  const dateOnTop = cover?.title.position.column_reverse === "column-reverse";
  const slotFromPointer = (clientY: number, box: DOMRect) => (clientY - box.top < box.height / 2 ? 0 : 1);

  // Un solo cambio con la posición completa (no un mensaje por eje).
  const placeTitle = (cell: Cell) => {
    if (!cover) return;
    onFieldChange?.("cover.title.position", { ...cover.title.position, align_x: ALIGN_X[cell.col], align_y: ALIGN_Y[cell.row] });
  };
  const placeDate = (slot: number) => {
    if (!cover) return;
    onFieldChange?.("cover.title.position", { ...cover.title.position, column_reverse: slot === 0 ? "column-reverse" : "column" });
  };

  const fieldOf = (el: HTMLElement) => el.querySelector<HTMLElement>("[data-edit-field]");

  const onBlockDown = (kind: Block) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editMode) return;
    // Escribiendo: el puntero es del texto (caret, selección), no del arrastre.
    const field = fieldOf(e.currentTarget);
    if (field && document.activeElement === field) return;
    // Tocar otro bloque cierra la escritura del título.
    (document.activeElement as HTMLElement | null)?.blur?.();
    e.preventDefault(); // sin esto el toque enfoca el texto y arranca una selección
    e.stopPropagation();
    // Con el dedo, un bloque sin elegir no se arrastra: deslizar es scroll.
    const soloToque = esDedo(e) && selectedField !== kind;
    if (!soloToque) e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, kind, moved: false, soloToque };
  };

  const onBlockMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p) return;
    if (!p.moved) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
      if (p.soloToque) { press.current = null; return; }
      p.moved = true;
      setSelectedField(p.kind);
      setDragKind(p.kind);
    }
    if (p.kind === "title") {
      const box = gridRef.current?.getBoundingClientRect();
      if (box) setHoverCell(cellFromPointer(e.clientX, e.clientY, box));
    } else {
      const box = slotsRef.current?.getBoundingClientRect();
      if (box) setHoverSlot(slotFromPointer(e.clientY, box));
    }
  };

  // El navegador tomó el gesto (scroll): no es un toque.
  const onBlockCancel = () => {
    press.current = null;
    setDragKind(null);
    setHoverCell(null);
    setHoverSlot(null);
  };

  const onBlockUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (p.moved) {
      if (p.kind === "title") {
        const box = gridRef.current?.getBoundingClientRect();
        if (box) placeTitle(cellFromPointer(e.clientX, e.clientY, box));
      } else {
        const box = slotsRef.current?.getBoundingClientRect();
        if (box) placeDate(slotFromPointer(e.clientY, box));
      }
      setDragKind(null);
      setHoverCell(null);
      setHoverSlot(null);
      return;
    }
    // Toque sin arrastre: elige el bloque; si ya estaba elegido el título,
    // entra a escribir (caret al final). La fecha abre (o cierra, al volver a
    // tocarla) su panel en el editor: día, color y ocultar.
    if (p.kind === "date") {
      const r = e.currentTarget.getBoundingClientRect();
      if (selectedField !== "date") {
        setSelectedField("date");
        onSelectField?.("date");
      }
      onFieldTool?.("date", { x: r.left, y: r.top, w: r.width, h: r.height });
      return;
    }
    if (selectedField !== p.kind) {
      setSelectedField(p.kind);
      onSelectField?.(p.kind);
      return;
    }
    if (p.kind === "title") {
      const field = fieldOf(e.currentTarget);
      if (!field) return;
      field.focus();
      const range = document.createRange();
      range.selectNodeContents(field);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  };


  const rawSrc = dev ? cover?.image.dev : cover?.image.prod;
  const mediaItems = toArray(rawSrc);
  const isCarousel = mediaItems.length > 1;

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (activeIndex >= mediaItems.length) setActiveIndex(0);
  }, [mediaItems.length, activeIndex]);

  useEffect(() => {
    if (!isCarousel) return;
    const id = setInterval(
      () => setActiveIndex((i) => (i + 1) % mediaItems.length),
      4500
    );
    return () => clearInterval(id);
  }, [isCarousel, mediaItems.length]);

  // Misma regla que el layout: ancho ≥ 768px y horizontal (iPad vertical = celular).
  const isLargeScreen = useIsLargeScreen();

  const renderSlides = () =>
    mediaItems.map((src, i) => (
      <div
        key={src + i}
        className={styles.carouselSlide}
        style={{ opacity: i === activeIndex ? 1 : 0 }}
      >
        <div className={styles.carouselInner} style={{ overflow: "hidden" }} {...attrsEncuadre("cover.image.frames", src, encuadreDe(cover?.image?.frames, src))}>
          {isVideo(src) ? (
            <video src={src} autoPlay muted loop playsInline className={styles.carouselVideo} style={estiloEncuadre(encuadreDe(cover?.image?.frames, src))} />
          ) : (
            <Image
              fill
              priority={i === 0}
              quality={100}
              sizes={variant === "aside" ? "42vw" : "100vw"}
              style={{ objectFit: "cover", ...estiloEncuadre(encuadreDe(cover?.image?.frames, src)) }}
              alt=""
              src={src}
            />
          )}
        </div>
      </div>
    ));

  if (variant === "aside") {
    return (
      <div ref={ref} className={`${styles.aside_cover} ${topSlot ? styles.aside_con_cancion : ""}`} style={{ background: generals?.colors.primary ?? "#FFFFFF" }}>
        {mediaItems.length > 0 && (
          <div className={styles.aside_media} style={{ transform: `scale(${cover?.image.zoom ?? 1})` }}>
            {renderSlides()}
          </div>
        )}

        {cover?.image.background ? (
          <div
            className={styles.aside_overlay}
            style={{ background: shadowBackground(cover.image.shadow_settings, generals?.colors.primary ?? "#FFFFFF") }}
          />
        ) : (
          cover?.image.blur && <div data-blur-foto="" className={styles.blur_cover} style={blurStyle(cover.image.blur_settings)} />
        )}

        {isCarousel && (
          <div className={`${styles.carouselDots} ${styles.aside_dots}`}>
            {mediaItems.map((_, i) => (
              <button
                key={i}
                className={`${styles.dot} ${i === activeIndex ? styles.dotActive : ""}`}
                onClick={() => setActiveIndex(i)}
                aria-label={`Slide ${i + 1}`}
              />
            ))}
          </div>
        )}

        {/* Como en celular: el título con su tamaño y su posición de la
            portada (align_y arriba / centro / abajo, align_x y si la fecha va
            arriba), no un tamaño fijo pegado arriba. */}
        <div className={styles.aside_content} style={{ flexDirection: cover?.title.position.column_reverse ?? "column" }}>
          <div className={styles.aside_top} style={{ flex: "1 1 auto", justifyContent: cover?.title.position.align_y ?? "center" }}>
            {topSlot}
            <span
              translate="no"
              className={`notranslate ${styles.aside_title}`}
              style={{
                fontSize: cover?.title.text.size ?? 44,
                textAlign: cover?.title.position.align_x ?? "center",
                color: cover?.title.text.color ?? lighter(generals?.colors.accent ?? "#000000", 0.6) ?? "#FFFFFF",
                opacity: cover?.title.text.opacity,
                fontFamily: cover?.title.text.typeFace,
                fontWeight: cover?.title.text.weight,
                ...fontExtras(cover?.title.text),
              }}
            >
              {cover?.title.text.value}
            </span>
          </div>

          <div className={styles.aside_bottom}>
            {cover?.date.active && (
              <Countdown ui={ui} locale={lang} cover={cover} generals={generals} dev={dev} validated={validated} variant="aside" />
            )}
            {reserveDock && <div className={styles.aside_dock_space} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={ref} className={styles.module_cover_container} style={{ position: "relative", zIndex: 10, ...(altoCaja ? { height: altoCaja } : bleed ? { height: "110vmax" } : {}) }}>
      <div
        className={!dev ? styles.cover_container : styles.cover_container_dev}
        data-cover-box
        style={{ padding: "0", background: generals?.colors.primary ?? "#FFFFFF", position: "relative" }}
      >
        {/* ── Media (single or carousel) ── */}
        {mediaItems.length > 0 && (
          <div
            className={styles.cover_image_container}
            style={{
              top: "0px",
              left: "0px",
              // Todo el ancho del lienzo, lados incluidos: con --vw (390) la foto
              // quedaba en una franja al centro en iPad vertical.
              minWidth: "calc(100 * var(--vw-total, 1vw))",
              transform: `scale(${cover?.image.zoom ?? 1})`,
              position: "relative",
            }}
          >
            {renderSlides()}
          </div>
        )}

        {/* ── Carousel dots ── */}
        {isCarousel && (
          <div className={styles.carouselDots}>
            {mediaItems.map((_, i) => (
              <button
                key={i}
                className={`${styles.dot} ${i === activeIndex ? styles.dotActive : ""}`}
                onClick={() => setActiveIndex(i)}
                aria-label={`Slide ${i + 1}`}
              />
            ))}
          </div>
        )}

        {/* ── Overlays ── */}
        {cover?.image.background ? (
          <div
            style={{
              position: "absolute",
              width: "100%",
              height: "100%",
              top: "0px",
              right: "0px",
              background: shadowBackground(cover.image.shadow_settings, generals?.colors.primary ?? "#FFFFFF"),
              pointerEvents: "none",
              mixBlendMode: "multiply",
            }}
          />
        ) : (
          cover?.image.blur && <div data-blur-foto="" className={styles.blur_cover} style={blurStyle(cover.image.blur_settings)} />
        )}

        {/* "Cambiar fondo" en el modo edición: va dentro de la portada, así se
            queda pegado a la imagen al hacer scroll. Si el título está en la
            fila del centro, sube para no taparlo. */}
        {editMode && (
          <button
            type="button"
            className="edit_center_btn edit_center_btn--always"
            data-edit-hit
            data-edit-sub="media"
            // Arriba si el título está al centro o si la cuenta regresiva es
            // alta (el título baja y quedaría debajo del botón).
            style={currentCell.row === 1 || tallDate ? { top: "18%" } : undefined}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              onFieldTool?.("cover_media", { x: r.left, y: r.top, w: r.width, h: r.height });
            }}
          >
            <ImagePlus size={14} />
            Cambiar fondo
          </button>
        )}

        {/* ── Title + countdown ── */}
        <div
          className={styles.background_cover}
          style={{ flexDirection: cover?.title.position.column_reverse ?? "column", ...(bleed || altoCaja ? { height: "var(--alto-pantalla, 100dvh)" } : {}) }}
        >
          {/* Ranuras de la fecha (arriba / abajo del título), con la fecha elegida. */}
          {editMode && selectedField === "date" && cover?.date.active && (
            <div ref={slotsRef} className={styles.editSlots} data-dragging={dragKind === "date" || undefined}>
              {[0, 1].map((slot) => (
                <div
                  key={slot}
                  className={styles.editCell}
                  data-current={(dateOnTop ? 0 : 1) === slot || undefined}
                  data-hover={hoverSlot === slot || undefined}
                />
              ))}
            </div>
          )}
          <div
            className={styles.cover_title_container}
            style={{
              alignItems: cover?.title.position.align_y,
              // La fecha (o el "+ Cuenta regresiva" del editor) toma el alto
              // que necesita y el título todo lo demás. Sin encogerse por
              // debajo de su contenido: así nunca se encima con la fecha.
              flex: "1 1 auto",
              minHeight: "auto",
              padding: cover?.date.active ? 0 : "10px",
              position: "relative",
            }}
          >
            {/* Cuadrantes: se ven con el título elegido; tocar uno lo acomoda
                ahí y, al arrastrar el asa, se marca el que está debajo. */}
            {editMode && selectedField === "title" && (
              <div ref={gridRef} className={styles.editGrid} data-dragging={dragKind === "title" || undefined}>
                {Array.from({ length: 9 }, (_, i) => {
                  const cell = { col: i % 3, row: Math.floor(i / 3) };
                  const isCurrent = cell.col === currentCell.col && cell.row === currentCell.row;
                  const isHover = hoverCell?.col === cell.col && hoverCell?.row === cell.row;
                  return (
                    <div
                      key={i}
                      className={styles.editCell}
                      data-current={isCurrent || undefined}
                      data-hover={isHover || undefined}
                    />
                  );
                })}
              </div>
            )}
            {/* El marco y el asa abrazan solo el bloque del texto, no todo el
                contenedor de alineación. */}
            <div
              className={`${styles.titleBlock} ${editMode ? styles.editBlock : ""}`}
              data-edit-hit={editMode || undefined}
              data-edit-sub="title"
              data-ancla={ANCLAS[currentCell.row]}
              data-selected={selectedField === "title" || undefined}
              data-dragging={dragKind === "title" || undefined}
              onPointerDown={editMode ? onBlockDown("title") : undefined}
              onPointerMove={editMode ? onBlockMove : undefined}
              onPointerUp={editMode ? onBlockUp : undefined}
              onPointerCancel={editMode ? onBlockCancel : undefined}
              onClick={editMode ? (e) => e.stopPropagation() : undefined}
              onDragStart={editMode ? (e) => e.preventDefault() : undefined}
            >
            {editMode && !textBar && selectedField === "title" && (
              <button
                type="button"
                className={styles.fieldTool}
                data-edit-hit
                aria-label="Tipografía del título"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  onFieldTool?.("title", { x: r.left, y: r.top, w: r.width, h: r.height });
                }}
              >
                <Type size={15} strokeWidth={2.4} />
              </button>
            )}
            <EditableText
              path="cover.title.text.value"
              value={cover?.title.text.value ?? ""}
              editMode={editMode}
              onFieldChange={onFieldChange}
              className="notranslate"
              style={{
                display: "block",
                color: cover?.title.text.color ?? lighter(generals?.colors.accent ?? "#000000", 0.6) ?? "#FFFFFF",
                width: "100%",
                textAlign: cover?.title.position.align_x,
                fontSize: `${(cover?.title.text.size ?? 0) + (isLargeScreen && !altoCaja ? 30 : 0)}px`,
                wordBreak: "break-word",
                opacity: cover?.title.text.opacity,
                fontFamily: cover?.title.text.typeFace,
                fontWeight: cover?.title.text.weight,
                lineHeight: "1",
                textShadow: "0px 0px 8px rgba(0, 0, 0, 0.5)",
                minWidth: "250px",
                ...fontExtras(cover?.title.text),
              }}
            />
            </div>
          </div>

          {/* Fecha oculta: en el editor queda un "+ Cuenta regresiva" (como
              el de los separadores) que la vuelve a prender. */}
          {editMode && !cover?.date.active && (
            <div className={styles.dateAdd} data-arriba={currentCell.row === 2 || undefined} style={{ height: DATE_ADD_SPACE }}>
              <button
                type="button"
                className="edit_separator edit_separator--empty"
                data-edit-hit
                // Del color del título, sin fondo.
                style={{ color: cover?.title.text.color ?? lighter(generals?.colors.accent ?? "#000000", 0.6) ?? "#FFFFFF" }}
                onClick={(e) => { e.stopPropagation(); onFieldChange?.("cover.date.active", true); }}
              >
                <span className="edit_separator_label"><Plus size={14} strokeWidth={2.4} /> Cuenta regresiva</span>
              </button>
            </div>
          )}

          {cover?.date.active && (
            <div
              style={{
                width: "100%",
                backgroundColor: "transparent",
                // "1a" (el de siempre) conserva al menos su 25%: se ve igual
                // que antes. Los del catálogo crecen lo necesario, con aire
                // entre el título y la fecha.
                flex: "0 0 auto",
                // 180px = ese 25% en la pieza del editor: fijo, la distancia del
                // título a los elementos junto a él no cambia con la pantalla.
                minHeight: tallDate ? 0 : altoCaja || editMode ? "180px" : "25%",
                marginTop: tallDate ? "20px" : "10px",
                // Poco aire extra: la portada ya trae su padding de 30px.
                ...(tallDate ? { padding: dateOnTop ? "16px 0 0" : "0 0 16px", boxSizing: "border-box" as const } : {}),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: "250px",
                position: "relative",
              }}
            >
              <div
                className={editMode ? styles.editBlock : undefined}
                data-edit-hit={editMode || undefined}
                data-edit-sub="date"
                data-ancla={dateOnTop ? "top" : "bottom"}
                // Los estilos del catálogo ocupan todo el ancho (hasta el
                // margen de la portada), no solo el de su contenido.
                style={tallDate ? { width: "100%" } : undefined}
                data-selected={selectedField === "date" || undefined}
                data-dragging={dragKind === "date" || undefined}
                onPointerDown={editMode ? onBlockDown("date") : undefined}
                onPointerMove={editMode ? onBlockMove : undefined}
                onPointerUp={editMode ? onBlockUp : undefined}
                onPointerCancel={editMode ? onBlockCancel : undefined}
                onClick={editMode ? (e) => e.stopPropagation() : undefined}
                onDragStart={editMode ? (e) => e.preventDefault() : undefined}
              >
                <Countdown ui={ui} locale={lang} cover={cover} generals={generals} dev={dev} validated={validated} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
