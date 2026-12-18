/*
  Recorte de una foto suelta (sticker) de la invitación: `crop` = { ar, z, x, y }.
  El marco mide el ancho del elemento (w) y alto w × ar; la foto lo llena
  ("cover") con `z` de zoom (1 a ZOOM_MAX) y x / y de encuadre en % (0 = pegada
  a la izquierda o arriba). Sin `crop`, la foto completa. La foto original no se
  toca. Gemela en iattend-vite: src/modules/Editor/recorte.js.
*/
import type { LayerItem } from "@/types/new_invitation";

export type Recorte = { ar: number; z: number; x: number; y: number };

export const ZOOM_MAX = 5;
const acotar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// `nar`: alto / ancho de la foto original.
export const recorteDe = (it: LayerItem, nar: number): Recorte => it.crop ?? { ar: nar, z: 1, x: 50, y: 50 };

export const estiloRecorte = (c: Recorte): React.CSSProperties => ({
  objectPosition: `${c.x}% ${c.y}%`,
  transform: c.z > 1 ? `scale(${c.z})` : undefined,
  transformOrigin: `${c.x}% ${c.y}%`,
});

// La foto completa respecto al marco, en anchos del marco (el marco mide 1 × ar).
export const fotoCompleta = (c: Recorte, nar: number) => {
  const w = Math.max(1, c.ar / nar) * c.z;
  const h = w * nar;
  return { w, h, left: (-c.x / 100) * (w - 1), top: (-c.y / 100) * (h - c.ar) };
};

const desde = (left: number, sobra: number, antes: number) => (sobra > 0.001 ? acotar((-left / sobra) * 100, 0, 100) : antes);

// Mueve la foto dentro del marco (dx / dy en anchos del marco).
export const moverFoto = (c: Recorte, nar: number, dx: number, dy: number): Recorte => {
  const f = fotoCompleta(c, nar);
  return { ...c, x: desde(f.left + dx, f.w - 1, c.x), y: desde(f.top + dy, f.h - c.ar, c.y) };
};

// Cambia el zoom dejando al centro lo que estaba al centro.
export const conZoom = (c: Recorte, nar: number, z: number): Recorte => {
  const a = fotoCompleta(c, nar);
  const next = { ...c, z: acotar(z, 1, ZOOM_MAX) };
  const b = fotoCompleta(next, nar);
  const px = (0.5 - a.left) / a.w;
  const py = (c.ar / 2 - a.top) / a.h;
  return { ...next, x: desde(0.5 - px * b.w, b.w - 1, c.x), y: desde(c.ar / 2 - py * b.h, b.h - c.ar, c.y) };
};

// Estirar el marco por un lado: la foto se queda quieta y se ve más o menos de
// ella. `w0` / `h0` = marco antes y `w` / `h` después, en px; `lado`, ya sin
// volteos. null = no cabe.
export const alEstirar = (c: Recorte, nar: number, lado: "e" | "w" | "n" | "s", w0: number, w: number, h: number): Recorte | null => {
  const f = fotoCompleta(c, nar);
  const h0 = w0 * c.ar;
  const fw = f.w * w0;
  const fh = f.h * w0;
  const left = f.left * w0 - (lado === "w" ? w0 - w : 0);
  const top = f.top * w0 - (lado === "n" ? h0 - h : 0);
  const z = fw / Math.max(w, h / nar);
  if (z > ZOOM_MAX) return null;
  return { ar: h / w, z: Math.max(1, z), x: desde(left, fw - w, c.x), y: desde(top, fh - h, c.y) };
};

// Hasta dónde puede crecer el marco por ese lado sin salirse de la foto (px).
export const topeAlEstirar = (c: Recorte, nar: number, lado: "e" | "w" | "n" | "s", w0: number) => {
  const f = fotoCompleta(c, nar);
  if (lado === "e") return (f.w + f.left) * w0;
  if (lado === "w") return (1 - f.left) * w0;
  if (lado === "s") return (f.h + f.top) * w0;
  return (c.ar - f.top) * w0;
};
