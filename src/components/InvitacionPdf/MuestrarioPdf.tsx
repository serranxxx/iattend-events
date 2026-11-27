"use client";

/*
  Muestrario de la Edición avanzada de una invitación en PDF (editor de vite →
  Diseño → Edición avanzada abierta, HOST_PROPS.muestrario). En lugar de la
  pieza, un solo componente que se puede usar, con los colores de la
  invitación (`data.estiloPdf`), sobre la primera página del PDF:
  - Pro: el dock (InvitationDock con `muestra`), ya confirmado: Pases, Fotos
    (Wall), Lia y Editar abren de verdad; confirmar / rechazar solo cambian la
    pantalla, no se guarda nada.
  - Lite / Paperless: el botón CONFIRMAR, que abre la hoja de confirmar
    (su contenido solo se mira: no se manda nada).
  Las medidas (MUESTRARIO_MEDIDAS) son las mismas que usa vite para el lienzo
  (`tamMuestrario` en Pdf/estiloPdf.js).
*/

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import Confirm from "@/components/Invitation/Confirm/Confirm";
import InvitationControlBar from "@/components/Invitation/InvitationControlBar/InvitationControlBar";
import InvitationDock from "@/components/Invitation/InvitationDock/InvitationDock";
import { INVITADO_EJEMPLO } from "@/components/Invitation/Invitation/Invitation";
import { estiloConfirmar, resolverEstilo } from "@/helpers/estiloPdf";
import { coloresDe, datosPdf } from "@/helpers/pdfInvitacion";
import type { DockPhase, DockTool } from "@/components/Invitation/InvitationDock/types";
import type { GuestSubabasePayload } from "@/types/guests";
import type { InvitationType, InvitationUIBundle, NewInvitation } from "@/types/new_invitation";
import styles from "./invitacion-pdf.module.css";

// El cuadro (la pantalla de un celular) y el aire alrededor.
export const MUESTRARIO_MEDIDAS = { w: 390, h: 760, pad: 40 };

type Props = {
  invitation: NewInvitation;
  ui: InvitationUIBundle;
  plan: string;
  lang?: string | null;
  // La sección que se está editando en el panel ("dock", "pases", "lia",
  // "editar"): el dock abre esa página (se vuelve a montar al cambiar).
  pagina?: string | null;
  // Tocar una pieza (fondo de una hoja, burbuja, pase, pestaña…) le dice al
  // editor qué sección y qué fila abrir (REMOTE_ESTILO_SLOT, HostClient).
  onElegirSlot?: (_seccion: string, _slot: string | null) => void;
};

// ── Qué se tocó → sección y fila del panel (handoff: "vista previa editable") ──
// Las clases de los CSS Modules terminan en `__<nombre>`.
const es = (el: Element, nombre: string) => Array.from(el.classList).some((c) => c.endsWith(`__${nombre}`));
const PAGINAS_DOCK = ["pases", "photos", "lia", "editar"];
const SLOT_POR_CLASE: [string, string | null, string][] = [
  // [clase, sección fija (null = la de la hoja abierta), fila]
  ["bar_badge", "dock", "activa"],
  ["tab_active", "dock", "activa"],
  ["ticket_row", "pases", "qr"],
  ["ticket_dock", "pases", "pase"],
  ["bubbleUser", "lia", "tuya"],
  ["bubbleLia", "lia", "burbuja"],
  ["suggestionChip", "lia", "burbuja"],
  ["promptChip", "lia", "burbuja"],
  ["passes_copy", "editar", "acentoTxt"],
  ["passes_number", "editar", "acentoTxt"],
  ["passes_word", "editar", "acentoTxt"],
  ["mini_ticket", "editar", "acentoTxt"],
  ["passes_block", "editar", "acento"],
  ["open_chip", "editar", "acento"],
  ["confirmed_chip", "editar", "acento"],
  ["tour_icon", "editar", "acento"],
  ["person_row", "editar", "tarjetas"],
  ["moments", "editar", "tarjetas"],
  ["all_day_row", "editar", "tarjetas"],
  ["cta", "editar", "texto"],
  ["panel_icon", null, "icono"],
  ["title", null, "texto"],
  ["eyebrow", null, "texto"],
  ["section_label", null, "texto"],
  ["body_text", null, "texto"],
  ["panel_title", null, "texto"],
  ["panel_sub", null, "texto"],
  ["passes_hint", null, "texto"],
  ["tabs", "dock", "fondo"],
  ["card_content", "editar", "fondo"],
  ["panel", null, "fondo"],
  ["morph_glass", "dock", "fondo"],
];
const slotTocado = (objetivo: EventTarget | null): [string, string | null] | null => {
  const el = objetivo instanceof Element ? objetivo : null;
  if (!el) return null;
  // Una pestaña del dock (barra o dentro de una hoja): abre la sección de su página.
  for (let n: Element | null = el; n; n = n.parentElement) {
    if (es(n, "bar_btn") || (es(n, "tab") && !es(n, "tab_active"))) {
      const hermanos = Array.from(n.parentElement?.querySelectorAll(es(n, "bar_btn") ? '[class*="__bar_btn"]' : '[class*="__tab"]') ?? [])
        .filter((h) => es(h, "bar_btn") || es(h, "tab"));
      const pag = PAGINAS_DOCK[hermanos.indexOf(n)];
      return pag && pag !== "photos" ? [pag, null] : ["dock", "icon"];
    }
    if (es(n, "morph")) break;
  }
  // La hoja abierta: Editar (tarjeta), Pases (carrusel) o Lia.
  const morph = el.closest('[class*="__morph"]');
  const hojaDe = () => (el.closest('[class*="__card_scroll"]') ? "editar" : morph?.querySelector('[class*="__passes_panel"]') ? "pases" : "lia");
  for (let n: Element | null = el; n; n = n.parentElement) {
    for (const [clase, sec, slot] of SLOT_POR_CLASE) if (es(n, clase)) return [sec ?? hojaDe(), slot];
  }
  return null;
};

// Página del panel → fase / herramienta del dock (Pro).
const FASES: Record<string, { fase: DockPhase; tool?: DockTool; sinInvitado?: boolean }> = {
  pases: { fase: "tool", tool: "passes" },
  lia: { fase: "tool", tool: "lia" },
  editar: { fase: "form" },
};

export default function MuestrarioPdf({ invitation, ui, plan, lang = null, pagina = null, onElegirSlot }: Props) {
  const pro = plan === "pro";
  const [hojaAbierta, setHojaAbierta] = useState(pagina === "editar");
  useEffect(() => { setHojaAbierta(pagina === "editar"); }, [pagina]);
  const fase = FASES[pagina ?? ""] ?? { fase: "bar" as DockPhase };

  // Sin fondo: el celular flota sobre el tablero del editor (el iframe es
  // transparente si la página lo es). Se regresa al salir del muestrario.
  useEffect(() => {
    const html = document.documentElement.style.background;
    const body = document.body.style.background;
    const esquema = document.documentElement.style.colorScheme;
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    // Con un color-scheme distinto al del editor, el navegador pinta el iframe opaco.
    document.documentElement.style.colorScheme = "light";
    return () => {
      document.documentElement.style.background = html;
      document.body.style.background = body;
      document.documentElement.style.colorScheme = esquema;
    };
  }, []);
  const colores = coloresDe(invitation);
  const estilo = resolverEstilo(invitation);
  // Lite / Paperless: botón flotante y hoja de confirmar (sección Editar).
  const conf = estiloConfirmar(estilo);
  const hoja = conf?.colores ?? { primary: colores.primary, secondary: colores.secondary, accent: colores.accent, actions: colores.actions };
  const boton = conf?.boton;
  const botonHoja = conf?.botonHoja;
  // El formulario de confirmar pinta con generals.colors: se le pasan los de la sección Editar.
  const invitacionHoja = conf
    ? ({ ...invitation, generals: { ...invitation.generals, colors: { ...invitation.generals?.colors, ...conf.colores } } } as NewInvitation)
    : invitation;
  const portada = datosPdf(invitation).pages?.[0];
  const M = MUESTRARIO_MEDIDAS;
  const ejemplo = INVITADO_EJEMPLO as GuestSubabasePayload;
  // La hoja de confirmar Lite, todavía sin responder (Confirmar / No asistiré).
  const porResponder = { ...ejemplo, state: "creado" } as GuestSubabasePayload;

  return (
    <div className={styles.muestrario} style={{ padding: M.pad }}>
      <div
        className={styles.muestraCuadro}
        style={{ width: M.w, height: M.h, background: colores.primary }}
        // Elegir en el panel lo que se tocó (sin estorbar lo que hace el dock).
        onPointerDownCapture={(e) => {
          if (!onElegirSlot) return;
          if (!pro) {
            const enHoja = (e.target as Element).closest?.(`.${styles.muestraHoja}`);
            onElegirSlot(enHoja ? "editar" : "dock", enHoja ? "fondo" : "fondo");
            return;
          }
          const t = slotTocado(e.target);
          if (t) onElegirSlot(t[0], t[1]);
        }}
      >
        {portada && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={portada.url} alt="" className={styles.muestraFondo} draggable={false} />
        )}

        {pro ? (
          <InvitationDock
            key={pagina ?? "dock"}
            invitation={invitation}
            ui={ui}
            lang={lang}
            type={"closed" as InvitationType}
            dev
            guestInfo={fase.sinInvitado ? null : ejemplo}
            companions={[]}
            refreshGuest={async () => {}}
            onGuestCreated={() => {}}
            container={{ w: M.w, h: M.h }}
            estilo={estilo}
            muestra={{ fase: fase.fase, tool: fase.tool }}
          />
        ) : (
          <>
            <InvitationControlBar
              plan={plan === "paperless" ? "paperless" : "lite"}
              dev={false}
              guestInfo={null}
              ui={ui}
              actions={colores.actions}
              primary={colores.primary}
              accent={colores.primary}
              pillBackground={`${colores.actions}b3`}
              // Paperless sin teléfono no pinta nada: uno de muestra.
              phone_number="0"
              onOpenConfirm={() => setHojaAbierta(true)}
              anchored
              boton={boton}
            />
            {hojaAbierta && (
              <div className={styles.muestraHoja}>
                <div className={styles.hoja} style={{ backgroundColor: hoja.primary }}>
                  <div className={styles.hojaCabeza}>
                    <span style={{ fontSize: 20, color: hoja.accent }}>{ui?.confirm?.drawerTitle}</span>
                    <button
                      type="button"
                      onClick={() => setHojaAbierta(false)}
                      aria-label={ui?.liaGuest?.close ?? "Cerrar"}
                      className={styles.cerrar}
                      style={conf?.cerrar ? { color: conf.cerrar.color, background: conf.cerrar.bg, border: conf.cerrar.border, boxShadow: conf.cerrar.sh, backdropFilter: conf.cerrar.blur, borderRadius: conf.radioCerrar } : { color: hoja.accent, ...(conf?.radioCerrar != null ? { borderRadius: conf.radioCerrar } : {}) }}
                    >
                      <X size={24} />
                    </button>
                  </div>
                  {/* Solo para mirar: Confirm guardaría al invitado de ejemplo. */}
                  <div className={styles.hojaCuerpo} style={{ pointerEvents: "none" }}>
                    <Confirm invitation={invitacionHoja} ui={ui} guestInfo={porResponder} refreshGuest={async () => {}} boton={botonHoja} />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
