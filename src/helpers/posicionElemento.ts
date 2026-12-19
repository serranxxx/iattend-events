/*
  Posición exacta de los elementos sueltos (decorations, SectionLayer).

  Antes `y` era un % del ALTO de la sección, y ese alto cambia entre el editor
  (botones de edición), "Ver en vivo" y cada teléfono: el elemento se movía.
  Ahora (`u: "w"`) todo se mide con el ANCHO de la sección, que en un lienzo
  de 390 siempre es el mismo:
  · x / w: % del ancho, como siempre.
  · y: % del ancho desde una línea fija. En los módulos, la orilla de arriba.
    En la portada, que mide una pantalla, la línea más cercana (`anc`):
    arriba, al centro o abajo; junto al título o la fecha, la misma que ellos.
  Sin `u` es un elemento de antes: se sigue pintando en % del alto hasta que
  la invitación se abre en el editor (SectionLayer lo convierte).
  En una invitación en PDF no hace falta: sus páginas ya son proporcionales.
*/
import type { LayerItem } from "@/types/new_invitation";

// Lienzo de diseño: el ancho de la pieza del editor. Los teléfonos la escalan
// completa (layout/Lienzo); más ancha que ESCALA_MAX ya no crece.
export const ANCHO_LIENZO = 390;
export const ESCALA_MAX = 1.3;

export type Ancla = "top" | "center" | "bottom";
// Lo que solo existe al editar (botones "Agregar", recuadros vacíos):
// `top` en px desde la orilla de la capa y lo que empuja al contenido.
export type Extra = { top: number; alto: number };
type Caja = { top: number; width: number; height: number };

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** ¿La invitación ya tiene elementos con posición exacta? (usa el lienzo) */
export const esExacta = (decorations?: Record<string, LayerItem[] | undefined> | null) =>
  Object.values(decorations ?? {}).some((l) => l?.some((it) => it.u === "w"));

/** `top` en CSS (dentro de una capa con container-type: inline-size). */
export const topDe = (it: LayerItem): string => {
  if (it.u !== "w") return `${it.y}%`;
  if (it.anc === "center") return `calc(50% + ${it.y}cqw)`;
  if (it.anc === "bottom") return `calc(100% + ${it.y}cqw)`;
  return `${it.y}cqw`;
};

/** Px desde la orilla de arriba de la capa, como se ve en el editor. */
export const aPx = (it: LayerItem, caja: Pick<Caja, "width" | "height">, extras: Extra[] = []): number => {
  if (it.u !== "w") return (it.y / 100) * caja.height;
  const base = it.anc === "center" ? caja.height / 2 : it.anc === "bottom" ? caja.height : 0;
  let y = base + (it.y / 100) * caja.width;
  for (const e of extras) if (y > e.top + 0.5) y += e.alto;
  return y;
};

/** Lo contrario: de px en el editor a lo que se guarda. */
export const dePx = (px: number, caja: Pick<Caja, "width" | "height">, extras: Extra[] = [], ancla: Ancla = "top"): Pick<LayerItem, "y" | "u" | "anc"> => {
  let y = px;
  // De abajo hacia arriba: cada extra se mide con los de arriba todavía puestos.
  for (const e of [...extras].reverse()) {
    if (px >= e.top + e.alto) y -= e.alto;
    else if (px > e.top) y -= px - e.top;
  }
  const base = ancla === "center" ? caja.height / 2 : ancla === "bottom" ? caja.height : 0;
  return { y: r3(((y - base) / caja.width) * 100), u: "w", anc: ancla === "top" ? undefined : ancla };
};

// "Eliminar" de un renglón elegido también empuja.
const EXTRAS = "[data-edit-extra], .edit_row_delete";

/** Lo que empuja cada cosa marcada con data-edit-extra dentro de la zona. */
export const medirExtras = (zona: HTMLElement | null | undefined, caja: Caja): Extra[] => {
  if (!zona) return [];
  const alto = () => zona.getBoundingClientRect().height;
  return Array.from(zona.querySelectorAll<HTMLElement>(EXTRAS))
    .filter((el) => !el.parentElement?.closest(EXTRAS))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const antes = alto();
      const display = el.style.display;
      el.style.display = "none";
      const empuja = antes - alto();
      el.style.display = display;
      return { top: r.top - caja.top, alto: empuja };
    })
    .filter((e) => e.alto > 0.5)
    .sort((a, b) => a.top - b.top);
};

// Aire (px a 390) alrededor del título / la fecha en que un elemento se
// queda con ellos.
const CERCA = 120;

/** Línea de la portada a la que se ancla un elemento puesto en `px`. */
export const anclaEnPortada = (zona: HTMLElement | null | undefined, caja: Caja, px: number): Ancla => {
  let mejor: { d: number; ancla: Ancla } | null = null;
  zona?.querySelectorAll<HTMLElement>("[data-ancla]").forEach((el) => {
    const r = el.getBoundingClientRect();
    const y = px + caja.top;
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d <= (CERCA * caja.width) / ANCHO_LIENZO && (!mejor || d < mejor.d)) mejor = { d, ancla: el.dataset.ancla as Ancla };
  });
  if (mejor) return (mejor as { ancla: Ancla }).ancla;
  return px < caja.height / 3 ? "top" : px > (caja.height * 2) / 3 ? "bottom" : "center";
};

/** Todo junto: guarda un elemento de `section` puesto a `px` de la capa. */
export const guardarEn = (zona: HTMLElement | null | undefined, section: string, caja: Caja, px: number, extras?: Extra[]) => {
  if (section === "pdf") return { y: r3((px / caja.height) * 100), u: undefined, anc: undefined };
  const portada = section === "cover";
  return dePx(px, caja, portada ? [] : extras ?? medirExtras(zona, caja), portada ? anclaEnPortada(zona, caja, px) : "top");
};
