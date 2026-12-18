"use client";

import { Frames, attrsEncuadre, encuadreDe, estiloEncuadre } from "@/helpers/encuadre";
import React from "react";
import Image from "next/image";
import { Generals } from "@/types/new_invitation";
import { Separador } from "./Separator/Separator";
import { Plus } from "lucide-react";

// Separador al pie de un módulo (dynamic_separator: uno de los regulares o una
// imagen). En modo edición va envuelto en un bloque que se toca para abrir su
// panel en el editor; si el módulo no tiene, el bloque muestra un recuadro
// "+ Separador" en su lugar.

type DynamicSeparatorLike = {
  active?: boolean;
  type?: string;
  color?: string | null; // color propio del separador; vacío = textos del tema
  single?: { value?: number | null };
  // ar = alto / ancho del recuadro (sin él = Libre: alto en px); radius = esquinas en px (sin él, 8);
  // size = tamaño de la imagen dentro del recuadro, 20–100 % (sin él, 100).
  image?: { value?: string | null; width?: number | null; height?: number | null; ar?: number | null; radius?: number | null; size?: number | null; frames?: Frames };
} | null | undefined;

type Props = {
  separator: DynamicSeparatorLike;
  generals: Generals | null | undefined;
  inverted?: boolean;
  editMode?: boolean;
  section: string; // sección del editor (greeting, family…)
  dataKey?: string; // llave del módulo en los datos (people para family)
  onFieldTool?: (_field: string, _rect: { x: number; y: number; w: number; h: number }, _section?: string) => void;
};

const tamanoImagen = (v?: number | null) => (typeof v === "number" ? Math.min(100, Math.max(20, v)) : 100);

export function ModuleSeparator({ separator, generals, inverted, editMode = false, section, dataKey, onFieldTool }: Props) {
  const hasSeparator = Boolean(separator?.active);
  // Ruta del encuadre de la foto (en los datos, Familia = people).
  const framesPath = `${dataKey ?? section}.dynamic_separator.image.frames`;
  // Color propio: el Separador pinta con colors.accent.
  const sepGenerals = generals && separator?.color
    ? ({ ...generals, colors: { ...generals.colors, accent: separator.color } } as Generals)
    : generals;

  const node = hasSeparator && generals ? (
    separator?.type === "single" ? (
      <Separador inverted={inverted} generals={sepGenerals ?? undefined} value={separator?.single?.value ?? 1} />
    ) : (
      // El recuadro guarda el espacio (ancho, alto o aspecto); la imagen va
      // adentro al `size` % (sin él, 100 = llena todo), centrada, con su
      // redondeo y su encuadre.
      <div className="dyn_separator_cont"
        style={{
          width: `${separator?.image?.width ?? 100}%`,
          ...(separator?.image?.ar
            ? { aspectRatio: `1 / ${separator.image.ar}` }
            : { minHeight: `${separator?.image?.height ?? 100}px` }),
          // Con "Combinar con el fondo" sin z-index: crearía un contexto que la aísla del fondo.
          ...(encuadreDe(separator?.image?.frames, separator?.image?.value)?.m !== undefined ? {} : { zIndex: 99 }),
          borderRadius: 0,
          overflow: "visible",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: `${(100 - tamanoImagen(separator?.image?.size)) / 2}%`,
            borderRadius: typeof separator?.image?.radius === "number" ? separator.image.radius : 8,
            overflow: "hidden",
          }}
          {...attrsEncuadre(framesPath, separator?.image?.value, encuadreDe(separator?.image?.frames, separator?.image?.value))}
        >
          {separator?.image?.value && (
            <Image fill src={separator.image.value} alt="" style={{ objectFit: "cover", ...estiloEncuadre(encuadreDe(separator.image.frames, separator.image.value)) }} />
          )}
        </div>
      </div>
    )
  ) : null;

  if (!editMode) return node;

  return (
    <div
      className={hasSeparator ? "edit_separator" : "edit_separator edit_separator--empty"}
      data-edit-hit
      onClick={(e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        onFieldTool?.("separator", { x: r.left, y: r.top, w: r.width, h: r.height }, section);
      }}
    >
      {hasSeparator ? node : <span className="edit_separator_label"><Plus size={14} strokeWidth={2.4} /> Separador</span>}
    </div>
  );
}
