"use client";

import { useLayoutEffect, useRef } from "react";

// Pinta el SVG de una figura (helpers/figuras.js) sin rehacerlo en cada cambio:
// si el nuevo SVG tiene la misma estructura, solo se copian los atributos
// (color, opacidad, filtros…). Rehacerlo entero recargaba la imagen de la
// textura y de la foto en cada movimiento del selector de color: parpadeaba.
const mismaForma = (a: Element, b: Element): boolean =>
  a.tagName === b.tagName &&
  a.children.length === b.children.length &&
  Array.from(a.children).every((c, i) => mismaForma(c, b.children[i]));

const copiar = (destino: Element, origen: Element) => {
  for (const at of Array.from(destino.attributes)) if (!origen.hasAttribute(at.name)) destino.removeAttribute(at.name);
  for (const at of Array.from(origen.attributes)) if (destino.getAttribute(at.name) !== at.value) destino.setAttribute(at.name, at.value);
  if (!origen.children.length && destino.textContent !== origen.textContent) destino.textContent = origen.textContent;
  Array.from(origen.children).forEach((c, i) => copiar(destino.children[i], c));
};

export default function FiguraSvg({ svg, className, style }: { svg: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const actual = host.firstElementChild;
    const nuevo = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    if (actual && nuevo.tagName === "svg" && mismaForma(actual, nuevo)) copiar(actual, nuevo);
    else host.innerHTML = svg;
  }, [svg]);
  return <span ref={ref} className={className} style={style} />;
}
