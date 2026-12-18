"use client";

import React, { useRef, useState } from "react";
import { TimePicker } from "antd";
import { EditableText } from "../EditableText";
import { FORMATO_HORA, parseTime } from "./momentTime";
import type { ItineraryItem } from "@/types/new_invitation";

// Nombre, lugar y hora de un momento, escritos sobre la pieza en todos los
// estilos del itinerario (Card.tsx y ItineraryStyles.tsx). Como las personas:
// el primer toque elige el momento y el segundo escribe (o abre la hora).
type Props = {
  editMode: boolean;
  onFieldChange?: (_path: string, _value: unknown) => void;
};

export type MomentFields = {
  name: (_index: number, _style?: React.CSSProperties) => React.ReactNode;
  place: (_index: number, _style?: React.CSSProperties) => React.ReactNode;
  // `children`: la hora ya acomodada (1c la parte en dos); sin ellos, el texto.
  time: (_index: number, _style?: React.CSSProperties, _children?: React.ReactNode) => React.ReactNode;
};

export const momentFields = (items: ItineraryItem[], { editMode, onFieldChange }: Props): MomentFields => {
  const texto = (i: number, campo: "name" | "subtext", placeholder: string, style?: React.CSSProperties) => {
    const valor = items[i]?.[campo] ?? "";
    return (
      <EditableText
        path={`itinerary.object.${i}.${campo}`}
        // Un momento nuevo trae " " de lugar: sin recortarlo no sale la guía.
        value={editMode && !valor.trim() ? "" : valor}
        editMode={editMode}
        onFieldChange={onFieldChange}
        placeholder={placeholder}
        style={style}
      />
    );
  };
  return {
    name: (i, style) => texto(i, "name", "Nombre", style),
    place: (i, style) => texto(i, "subtext", "Lugar", style),
    time: (i, style, children) => (
      editMode
        ? <HoraEditable value={items[i]?.time} onChange={(v) => onFieldChange?.(`itinerary.object.${i}.time`, v)} style={style}>{children}</HoraEditable>
        : <span style={style}>{children ?? items[i]?.time}</span>
    ),
  };
};

// Se ve igual que en la invitación: el selector va encima, invisible, y solo
// presta su menú.
function HoraEditable({ value, onChange, style, children }: { value?: string | null; onChange: (_v: string) => void; style?: React.CSSProperties; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const elegido = useRef(false);
  const vacia = !value?.trim();
  const cortar = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <span
      style={{ ...style, position: style?.position ?? "relative", cursor: "inherit" }}
      role="button"
      aria-label="Cambiar hora"
      onPointerDown={(e) => { elegido.current = Boolean(e.currentTarget.closest("[data-edit-row][data-selected]")); }}
      onClick={() => { if (elegido.current) setOpen(true); }}
    >
      {vacia ? <span style={{ opacity: 0.45 }}>Hora</span> : children ?? value}
      {open && (
        // Los toques del menú no llegan al renglón (lo arrastrarían).
        <span style={{ position: "absolute", inset: 0, opacity: 0, overflow: "hidden" }} onPointerDown={cortar} onPointerMove={cortar} onPointerUp={cortar} onMouseDown={cortar} onClick={cortar}>
          <TimePicker
            open
            autoFocus
            inputReadOnly
            use12Hours
            format={FORMATO_HORA}
            minuteStep={5}
            allowClear={false}
            needConfirm={false}
            value={parseTime(value)}
            onOpenChange={(o) => { if (!o) setOpen(false); }}
            onCalendarChange={(d) => { const x = Array.isArray(d) ? d[0] : d; if (x) onChange(x.format(FORMATO_HORA)); }}
            style={{ width: "100%", height: "100%", padding: 0 }}
          />
        </span>
      )}
    </span>
  );
}
