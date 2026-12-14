/*
  Botones con link sobre una invitación en PDF (`decorations.pdf`, elementos
  `kind: "boton"`, herramienta Botones del editor de iattend-vite). Cada uno
  con su texto, link, colores (fondo, texto, borde) y estilo. Gemela:
  iattend-vite/src/modules/Invitation/Pdf/botonesPdf.js.
*/
import type { LayerItem } from "@/types/new_invitation";

// "transparente": zona invisible con link, sin texto (para tocar algo que ya
// viene dibujado en el PDF). Su alto es libre (`ar` = alto / ancho, como las
// formas) y en el editor se ve punteada; el invitado no la ve.
export const ESTILOS_BOTON = ["pildora", "redondeado", "recto", "relieve", "vidrio", "transparente"] as const;
export type EstiloBoton = (typeof ESTILOS_BOTON)[number];

export const estiloBoton = (it: Pick<LayerItem, "variant">): EstiloBoton =>
  (ESTILOS_BOTON as readonly string[]).includes(it.variant ?? "") ? (it.variant as EstiloBoton) : "pildora";

// Link que se puede abrir: sin esquema se le pone https://. Teléfono, correo y
// WhatsApp van tal cual. Vacío o raro = sin link.
export const linkDeBoton = (url?: string | null): string | null => {
  const u = (url ?? "").trim();
  if (!u) return null;
  if (/^(https?:|mailto:|tel:|sms:)/i.test(u)) return u;
  if (/^[\w.-]+@[\w.-]+\.\w+$/.test(u)) return `mailto:${u}`;
  if (/^\+?[\d\s()-]{7,}$/.test(u)) return `tel:${u.replace(/[^\d+]/g, "")}`;
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/i.test(u)) return `https://${u}`;
  return null;
};

// Botón para copiar (accion "copiar"): copia su texto al portapapeles y no
// navega. Gemela de vite Pdf/botonesPdf.js.
export const esCopiar = (it?: { kind?: string; accion?: string | null } | null): boolean =>
  it?.kind === "boton" && it?.accion === "copiar";

// Lo que hace el botón: el texto a copiar o el link; null = no hace nada.
export const destinoBoton = (it: { kind?: string; accion?: string | null; copiar?: string | null; url?: string | null }): string | null =>
  esCopiar(it) ? (it.copiar ?? "").trim() || null : linkDeBoton(it.url);

// Copia al portapapeles; si la API no está (http, WebView viejo), con un
// textarea y execCommand.
export const copiarTexto = async (texto: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* cae al respaldo */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, texto.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

// Tamaño de letra = ancho del botón × factor (en cqw del PDF), como los textos.
export const LETRA_BOTON = 0.085;

export const esTransparente = (it: Pick<LayerItem, "kind" | "variant">): boolean =>
  it.kind === "boton" && it.variant === "transparente";

// Alto / ancho de una zona transparente nueva o sin `ar`.
export const AR_TRANSPARENTE = 0.35;
