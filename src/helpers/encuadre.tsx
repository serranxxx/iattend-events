import React from "react";

/*
  Encuadre de las fotos de la invitación (separadores, Cita, fondo de un
  módulo, dresscode, galería, momentos, destinos y portada): zoom y posición
  de la foto dentro de su recuadro, que no cambia de proporción.
  Se guarda junto a la imagen como `frames = { [url]: { z, x, y } }`
  (z 1…ENCUADRE_ZOOM_MAX, x / y = object-position en %): cambiar la foto la
  deja sin encuadre. Mismo modelo que el ajuste de la portada de un Pop
  (fotosPortada.ts). Gemela en iattend-vite `modules/Editor/encuadre.js`.

  En el editor, cada recuadro lleva `data-encuadre` (la ruta de `frames`) y
  `data-encuadre-src` (la url): app/host/EncuadreActivo lo busca para ponerle
  encima los gestos (arrastrar, rueda, dos dedos).
*/
export const ENCUADRE_ZOOM_MAX = 5;
// m = "Combinar con el fondo": multiplicar (mix-blend-mode) con esa opacidad
// (0.1–1). Sin m, la foto normal.
export type Encuadre = { z: number; x: number; y: number; m?: number };
export type Frames = Record<string, Partial<Encuadre>> | null | undefined;

const acotar = (v: unknown, a: number, b: number, d: number) => (Number.isFinite(Number(v)) ? Math.min(b, Math.max(a, Number(v))) : d);

export const encuadreDe = (frames: Frames | unknown, src: string | null | undefined): Encuadre | null => {
  if (!src || !frames || typeof frames !== "object") return null;
  const a = (frames as Record<string, Partial<Encuadre>>)[src];
  if (!a) return null;
  const z = acotar(a.z, 1, ENCUADRE_ZOOM_MAX, 1);
  const x = acotar(a.x, 0, 100, 50);
  const y = acotar(a.y, 0, 100, 50);
  const m = a.m == null ? undefined : acotar(a.m, 0.1, 1, 1);
  return z === 1 && x === 50 && y === 50 && m === undefined ? null : { z, x, y, ...(m !== undefined ? { m } : {}) };
};

/** "Combinar con el fondo": multiplicar con su opacidad (o nada). */
export const estiloMezcla = (e: Encuadre | null): React.CSSProperties =>
  e?.m !== undefined ? { mixBlendMode: "multiply", opacity: e.m } : {};

/** Para un <img> / <video> / next/Image con object-fit: cover. */
export const estiloEncuadre = (e: Encuadre | null): React.CSSProperties | undefined =>
  e ? { objectPosition: `${e.x}% ${e.y}%`, transform: `scale(${e.z})`, transformOrigin: `${e.x}% ${e.y}%`, ...estiloMezcla(e) } : undefined;

/** Para una foto pintada como fondo (background-image) que llena su caja. */
export const fondoEncuadrado = (src: string, e: Encuadre | null): React.CSSProperties => ({
  backgroundImage: `url("${src}")`,
  backgroundSize: "cover",
  backgroundPosition: e ? `${e.x}% ${e.y}%` : "center",
  ...(e ? { transform: `scale(${e.z})`, transformOrigin: `${e.x}% ${e.y}%` } : {}),
});

/** Atributos del recuadro que se puede encuadrar en el editor. */
export const attrsEncuadre = (path: string | null | undefined, src: string | null | undefined, e?: Encuadre | null) =>
  path && src
    ? ({
        "data-encuadre": path,
        "data-encuadre-src": src,
        "data-encuadre-z": e?.z ?? 1,
        "data-encuadre-x": e?.x ?? 50,
        "data-encuadre-y": e?.y ?? 50,
      } as Record<string, string | number>)
    : {};

/**
  Foto como fondo de una caja (la caja ya tiene su tamaño): una capa que la
  llena con la foto encuadrada, recortada por la caja. `style` va en la capa
  de afuera (opacidad, radio…).
*/
export function FondoFoto({ src, frames, path, style, className }: {
  src: string;
  frames?: Frames | unknown;
  path?: string | null;
  style?: React.CSSProperties;
  className?: string;
}) {
  const e = encuadreDe(frames, src);
  // La mezcla va en la capa de afuera: si `style` trae z-index, adentro no vería el fondo.
  const mezcla = estiloMezcla(e);
  const op = typeof mezcla.opacity === "number" ? mezcla.opacity : undefined;
  return (
    <span aria-hidden className={className} style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: "inherit", pointerEvents: "none", ...style, ...mezcla, ...(op !== undefined && typeof style?.opacity === "number" ? { opacity: style.opacity * op } : {}) }} {...attrsEncuadre(path, src, e)}>
      <span style={{ position: "absolute", inset: 0, display: "block", ...fondoEncuadrado(src, e) }} />
    </span>
  );
}

/*
  Arrastrar mueve la foto bajo el dedo: con la foto de w × h cubriendo la caja
  de ancho × alto a zoom z, su lado sobrante es (w·k·z − ancho) y la posición
  x% lo recorre (como `cubrir` de fotosPortada).
*/
export const moverEncuadre = (
  e: Encuadre,
  dx: number,
  dy: number,
  caja: { w: number; h: number },
  foto: { w: number; h: number },
): Encuadre => {
  const k = Math.max(caja.w / foto.w, caja.h / foto.h) * e.z;
  const sobraX = foto.w * k - caja.w;
  const sobraY = foto.h * k - caja.h;
  return {
    z: e.z,
    x: sobraX > 0.5 ? acotar(e.x - (dx * 100) / sobraX, 0, 100, 50) : e.x,
    y: sobraY > 0.5 ? acotar(e.y - (dy * 100) / sobraY, 0, 100, 50) : e.y,
  };
};

export const conZoomEncuadre = (e: Encuadre, z: number): Encuadre => ({ ...e, z: acotar(Math.round(z * 100) / 100, 1, ENCUADRE_ZOOM_MAX, 1) });
