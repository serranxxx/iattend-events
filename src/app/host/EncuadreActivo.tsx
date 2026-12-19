"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Encuadre, conZoomEncuadre, moverEncuadre } from "@/helpers/encuadre";

/*
  Encuadrar una foto de la invitación desde el editor (helpers/encuadre).
  El editor manda HOST_ENCUADRE { path, src } (o null): aquí se busca su
  recuadro (`data-encuadre` + `data-encuadre-src`) y se le pone encima una capa
  con los tercios que toma los gestos: arrastrar mueve la foto, la rueda o dos
  dedos la acercan. Cada cambio sube como REMOTE_ENCUADRE { path, src, e,
  inicio } (inicio = empieza un gesto: un paso de deshacer); Enter o tocar
  fuera manda REMOTE_ENCUADRE_FIN (guarda) y Esc, REMOTE_ENCUADRE_FIN
  { cancelar: true }. El editor guarda en `frames` y la pieza lo pinta.
  Encima van la pista ("Arrastra para mover · rueda para zoom") y, tenue, la
  parte de la foto que queda fuera del recuadro.
*/
type Objetivo = { path: string; src: string };
type Rect = { x: number; y: number; w: number; h: number };

const buscar = (o: Objetivo) => {
  const lista = document.querySelectorAll<HTMLElement>(`[data-encuadre="${CSS.escape(o.path)}"]`);
  const todos = Array.from(lista).filter((el) => el.dataset.encuadreSrc === o.src);
  // Varios (carrusel, galería en dos lugares, la tarjeta de la lista y su
  // detalle abierto encima): el que se ve, o sea el que queda más arriba en
  // la pila de su centro (elementsFromPoint, que también ve las fotos de
  // fondo con z-index negativo y atraviesa la capa del encuadre).
  const visibles = todos.filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== "hidden");
  if (visibles.length < 2) return visibles[0] ?? todos[0] ?? null;
  const nivel = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const pila = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const k = pila.findIndex((h) => h === el || el.contains(h));
    return k < 0 ? Infinity : k;
  };
  return visibles.reduce((a, b) => (nivel(b) < nivel(a) ? b : a));
};
const encuadreDel = (el: HTMLElement): Encuadre => ({
  z: Number(el.dataset.encuadreZ) || 1,
  x: Number(el.dataset.encuadreX ?? 50),
  y: Number(el.dataset.encuadreY ?? 50),
});

export function EncuadreActivo({ objetivo, hostOrigin }: { objetivo: Objetivo | null; hostOrigin: string | null }) {
  const [rect, setRect] = useState<Rect | null>(null);
  const [actual, setActual] = useState<Encuadre | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const capa = useRef<HTMLDivElement>(null);
  const foto = useRef<{ w: number; h: number } | null>(null);

  const subir = (type: string, payload?: unknown) => {
    if (hostOrigin) window.parent?.postMessage({ type, payload }, hostOrigin);
  };

  // Sigue al recuadro (scroll, zoom de Acercar, carrusel) mientras está activo.
  useEffect(() => {
    if (!objetivo) { setRect(null); return; }
    const el0 = buscar(objetivo);
    el0?.scrollIntoView({ block: "center", behavior: "smooth" });
    foto.current = null;
    const medirFoto = (el: HTMLElement) => {
      const m = el.querySelector("img, video") as HTMLImageElement | HTMLVideoElement | null;
      const w = m instanceof HTMLVideoElement ? m.videoWidth : m?.naturalWidth;
      const h = m instanceof HTMLVideoElement ? m.videoHeight : m?.naturalHeight;
      if (w && h) { foto.current = { w, h }; return; }
      const img = new window.Image();
      img.onload = () => { foto.current = { w: img.naturalWidth, h: img.naturalHeight }; };
      img.src = objetivo.src;
    };
    if (el0) medirFoto(el0);
    let raf = 0;
    let ultimo = "";
    const paso = () => {
      const el = buscar(objetivo);
      if (el) {
        const r = el.getBoundingClientRect();
        const e = encuadreDel(el);
        const clave = `${r.left}|${r.top}|${r.width}|${r.height}|${e.z}|${e.x}|${e.y}|${foto.current?.w}`;
        if (clave !== ultimo) {
          ultimo = clave;
          setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
          setActual(e);
          setNatural(foto.current);
        }
        if (!foto.current) medirFoto(el);
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [objetivo]);

  // Esc o tocar fuera de la foto: termina.
  useEffect(() => {
    if (!objetivo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") subir("REMOTE_ENCUADRE_FIN", { cancelar: true });
      else if (e.key === "Enter") subir("REMOTE_ENCUADRE_FIN");
    };
    const onDown = (e: PointerEvent) => { if (!capa.current?.contains(e.target as Node)) subir("REMOTE_ENCUADRE_FIN"); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  });

  // Rueda / pellizco del trackpad: zoom (un paso de deshacer por racha).
  // La rueda llega más rápido que la ida y vuelta al editor: se acumula
  // sobre lo último que se mandó mientras dura la racha.
  const ruedaRef = useRef(0);
  const ultimoRef = useRef<Encuadre | null>(null);
  useEffect(() => {
    const el = capa.current;
    if (!el || !objetivo) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = buscar(objetivo);
      if (!box) return;
      const now = Date.now();
      const inicio = now - ruedaRef.current > 600;
      ruedaRef.current = now;
      const cur = !inicio && ultimoRef.current ? ultimoRef.current : encuadreDel(box);
      const nuevo = conZoomEncuadre(cur, cur.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
      ultimoRef.current = nuevo;
      subir("REMOTE_ENCUADRE", { ...objetivo, e: nuevo, inicio });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  // Arrastrar (un dedo / mouse) y pellizcar (dos dedos).
  const gesto = useRef<{ inicio: Encuadre; p: Map<number, { x: number; y: number }>; x0: number; y0: number; d0: number; primero: boolean } | null>(null);
  const distancia = (p: Map<number, { x: number; y: number }>) => {
    const [a, b] = Array.from(p.values());
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const empezar = (e: React.PointerEvent) => {
    const box = objetivo && buscar(objetivo);
    if (!box) return;
    e.preventDefault();
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* puntero ya suelto */ }
    const p = gesto.current?.p ?? new Map();
    p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Cada dedo que entra o sale reinicia el gesto desde el encuadre actual.
    gesto.current = { inicio: encuadreDel(box), p, x0: e.clientX, y0: e.clientY, d0: distancia(p), primero: true };
  };
  const mover = (e: React.PointerEvent) => {
    const g = gesto.current;
    if (!g || !g.p.has(e.pointerId) || !objetivo || !rect) return;
    g.p.set(e.pointerId, { x: e.clientX, y: e.clientY });
    let nuevo: Encuadre;
    if (g.p.size >= 2 && g.d0 > 0) {
      nuevo = conZoomEncuadre(g.inicio, g.inicio.z * (distancia(g.p) / g.d0));
    } else {
      if (!foto.current) return;
      nuevo = moverEncuadre(g.inicio, e.clientX - g.x0, e.clientY - g.y0, { w: rect.w, h: rect.h }, foto.current);
    }
    subir("REMOTE_ENCUADRE", { ...objetivo, e: nuevo, inicio: g.primero });
    g.primero = false;
  };
  const soltar = (e: React.PointerEvent) => {
    const g = gesto.current;
    if (!g) return;
    g.p.delete(e.pointerId);
    const box = objetivo && buscar(objetivo);
    if (!g.p.size || !box) { gesto.current = null; return; }
    const [q] = Array.from(g.p.values());
    gesto.current = { inicio: encuadreDel(box), p: g.p, x0: q.x, y0: q.y, d0: 0, primero: true };
  };

  if (!objetivo || !rect) return null;
  // Lo que queda fuera: la foto completa como la pinta estiloEncuadre (cover +
  // object-position + scale desde x% y%), tenue y sin la parte del recuadro.
  let fuera: React.ReactNode = null;
  if (natural && actual) {
    const s = Math.max(rect.w / natural.w, rect.h / natural.h);
    const dw = natural.w * s;
    const dh = natural.h * s;
    const ox = (actual.x / 100) * rect.w;
    const oy = (actual.y / 100) * rect.h;
    const l = ox + ((rect.w - dw) * (actual.x / 100) - ox) * actual.z;
    const t = oy + ((rect.h - dh) * (actual.y / 100) - oy) * actual.z;
    const w = dw * actual.z;
    const h = dh * actual.z;
    if (w > rect.w + 1 || h > rect.h + 1) {
      const ix = -l;
      const iy = -t;
      fuera = (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={objetivo.src}
          alt=""
          aria-hidden
          style={{
            position: "fixed",
            left: rect.x + l,
            top: rect.y + t,
            width: w,
            height: h,
            maxWidth: "none",
            opacity: 0.3,
            zIndex: 2147482999,
            pointerEvents: "none",
            clipPath: `polygon(evenodd, 0 0, ${w}px 0, ${w}px ${h}px, 0 ${h}px, 0 0, ${ix}px ${iy}px, ${ix}px ${iy + rect.h}px, ${ix + rect.w}px ${iy + rect.h}px, ${ix + rect.w}px ${iy}px, ${ix}px ${iy}px)`,
          }}
        />
      );
    }
  }
  const linea: React.CSSProperties = { position: "absolute", background: "rgba(255, 255, 255, 0.6)", boxShadow: "0 0 2px rgba(0, 0, 0, 0.35)", pointerEvents: "none" };
  // En <body>: dentro de la pieza (escalada en Acercar) `fixed` no sería de la pantalla.
  return createPortal(
    <>
    {fuera}
    <div
      ref={capa}
      data-encuadrando=""
      onPointerDown={empezar}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      style={{
        position: "fixed",
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        zIndex: 2147483000,
        boxSizing: "border-box",
        outline: "2px solid #7B61FF",
        outlineOffset: 0,
        cursor: gesto.current ? "grabbing" : "grab",
        touchAction: "none",
        userSelect: "none",
      }}
    >
      {[1, 2].map((n) => (
        <React.Fragment key={n}>
          <span style={{ ...linea, left: `${(n * 100) / 3}%`, top: 0, bottom: 0, width: 1 }} />
          <span style={{ ...linea, top: `${(n * 100) / 3}%`, left: 0, right: 0, height: 1 }} />
        </React.Fragment>
      ))}
      {/* La pista va en la foto, no en la barra. */}
      <span
        style={{
          position: "absolute",
          left: "50%",
          bottom: 10,
          transform: "translateX(-50%)",
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 12px",
          borderRadius: 99,
          background: "rgba(41, 38, 45, 0.82)",
          color: "#FFFFFF",
          font: "500 11.5px/1.2 Poppins, system-ui, sans-serif",
          whiteSpace: "nowrap",
          pointerEvents: "none",
          opacity: gesto.current ? 0 : 1,
          transition: "opacity 0.2s ease",
        }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3" />
        </svg>
        {rect.w < 220 ? "Arrastra · rueda = zoom" : "Arrastra para mover · rueda para zoom"}
      </span>
    </div>
    </>,
    document.body,
  );
}
