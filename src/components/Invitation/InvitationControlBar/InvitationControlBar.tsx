"use client";

import Link from "next/link";
import { SquarePen } from "lucide-react";
import { GuestSubabasePayload } from "@/types/guests";
import { InvitationUIBundle } from "@/types/new_invitation";
import styles from "./invitation-control-bar.module.css";

type InvitationControlBarProps = {
  plan?: string;
  dev: boolean;
  guestInfo: GuestSubabasePayload | null;
  ui: InvitationUIBundle;
  actions: string;
  primary: string;
  accent: string;
  phone_number?: string | null;
  scrolledDown?: boolean;
  hidden?: boolean;
  onOpenConfirm: () => void;
  // Layout web: dentro del panel de la portada en vez de fijo al viewport.
  anchored?: boolean;
  // Fondo de la píldora ya confirmado. La invitación en PDF lo usa: sobre un
  // PDF claro el vidrio solo con el texto `accent` no se leía.
  pillBackground?: string;
  // Invitación en PDF → Edición avanzada (`data.estiloPdf.boton` + forma):
  // fondo, texto, borde y redondeo del botón. Lo que no venga, como siempre.
  // `bordeLinea` / `blur`: los de la piel elegida (estilo de los Pops).
  boton?: { fondo?: string; texto?: string; borde?: string; radio?: number; sombra?: string; bordeLinea?: string; blur?: string };
};

// Barra de los planes Lite y paperless. El plan Pro usa InvitationDock.

export default function InvitationControlBar({
  plan,
  dev,
  guestInfo,
  ui,
  primary,
  accent,
  actions,
  phone_number,
  scrolledDown = false,
  hidden = false,
  onOpenConfirm,
  anchored = false,
  pillBackground,
  boton,
}: InvitationControlBarProps) {
  if (hidden) return null;
  const isConfirmed = guestInfo?.state === 'confirmado' || guestInfo?.state === 'asistente';
  const showLite = isConfirmed && plan === 'lite';

  const radio = boton?.radio != null ? `${boton.radio}px` : undefined;
  const ancho = /^\s*([\d.]+px)/.exec(boton?.bordeLinea ?? "")?.[1] ?? "1px";
  const borde = boton?.borde ? `${ancho} solid ${boton.borde}` : boton?.bordeLinea;
  const desenfoque = boton?.blur ? { backdropFilter: boton.blur, WebkitBackdropFilter: boton.blur } : {};
  // Botón de confirmar (sin confirmar y paperless): el fondo va en el botón
  // (en lugar del de la envoltura) para que siga su redondeo.
  const estiloConfirmar: React.CSSProperties = {
    color: boton?.texto ?? primary,
    ...(boton?.fondo ? { background: boton.fondo } : {}),
    ...(borde ? { border: borde } : {}),
    ...(radio ? { borderRadius: radio } : {}),
    ...(boton?.sombra ? { boxShadow: boton.sombra } : {}),
    ...desenfoque,
  };

  const wrapperClass = `${styles.wrapper} ${anchored ? styles.wrapperAnchored : ''} ${scrolledDown ? styles.wrapperSmall : ''}`;

  // --- Paperless plan ---
  if (plan === 'paperless') {
    if (!phone_number) return null;
    const messagePaperless = encodeURIComponent(ui?.controlBar.whatsappConfirmMessage);
    return (
      <div className={wrapperClass}>
        <Link
          href={`https://wa.me/${phone_number}?text=${messagePaperless}`}
          rel="noreferrer"
          target="_blank"
        >
          <button className={styles.confirmBtn} style={estiloConfirmar}>
            {ui?.buttons.confirm}
          </button>
        </Link>
      </div>
    );
  }

  // --- Lite plan: confirmed, solo editar respuesta ---
  if (showLite) {
    return (
      <div className={wrapperClass}>
        <div
          className={styles.pill}
          style={{
            ...(boton?.fondo ?? pillBackground ? { background: boton?.fondo ?? pillBackground } : {}),
            ...(borde ? { border: borde } : {}),
            ...(radio ? { borderRadius: radio } : {}),
            ...(boton?.sombra ? { boxShadow: boton.sombra } : {}),
            ...desenfoque,
          }}
        >
          <button
            className={styles.liaBtn}
            style={{ color: boton?.texto ?? accent, ...(radio && boton?.radio !== 99 ? { borderRadius: `${Math.max(2, (boton?.radio ?? 6) - 4)}px` } : {}) }}
            onClick={!dev ? onOpenConfirm : undefined}
            aria-label={ui?.controlBar.editResponse}
          >
            <SquarePen size={18} />
            <span>{ui?.controlBar.editResponse}</span>
          </button>
        </div>
      </div>
    );
  }

  // --- Not confirmed: big confirm button ---
  return (
    <div className={wrapperClass} style={{
      background: boton?.fondo ? undefined : `${actions}70`, borderRadius: radio ?? '99px'
    }}>
      <button
        className={styles.confirmBtn}
        style={estiloConfirmar}
        onClick={!dev ? onOpenConfirm : undefined}
      >
        {ui?.buttons.confirm}
      </button>
    </div>
  );
}
