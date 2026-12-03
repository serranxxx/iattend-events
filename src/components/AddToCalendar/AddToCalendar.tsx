"use client";

import { icsText, nextDay, type CalendarEvent } from "@/helpers/ics";

import { Button, Dropdown } from "antd";
import type { DropdownProps, MenuProps } from "antd";
import { CalendarPlus } from "lucide-react";
import { FaApple, FaGoogle } from "react-icons/fa";
import { BsMicrosoftTeams } from "react-icons/bs";

type AddToCalendarProps = {
  name: string;
  startDate: string;   // YYYY-MM-DD
  startTime?: string;  // HH:MM
  endTime?: string;    // HH:MM
  description?: string;
  location?: string;
  timeZone?: string;
  primary: string;
  accent: string;
  label?: string;
  buttonStyle?: React.CSSProperties;  // overrides sobre el estilo base del botón
  buttonClassName?: string;           // clase del botón (acabado liquid glass)
  menuClassName?: string;             // clase para el dropdown portaleado
  placement?: DropdownProps["placement"]; // posición del menú (default "top")
};

export type { CalendarEvent };

// iPhone / iPad (también Safari de iPad, que dice ser Mac con pantalla táctil).
const esIOS = () => typeof navigator !== "undefined"
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

// ¿Navegador interno de una app o un navegador que no es Safari? Safari de
// verdad trae "Safari/" y ninguna marca de app; los WebView de las apps no
// traen "Safari/" o traen su marca (FBAN, Instagram, WhatsApp, GSA…).
const enNavegadorDeApp = () => {
  const ua = navigator.userAgent;
  return !/Safari\//.test(ua)
    || /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|LinkedInApp|Snapchat|TikTok|musical_ly|Twitter|Pinterest/i.test(ua);
};

// Uno o varios eventos en un solo .ics. En iPhone va por /api/calendario (ver
// helpers/ics.ts); en lo demás, descarga directa.
export function downloadICS(events: CalendarEvent | CalendarEvent[], fileName?: string) {
  const list = Array.isArray(events) ? events : [events];
  if (list.length === 0) return;
  const nombre = `${(fileName ?? list[0].name).replace(/\s+/g, "_")}.ics`;

  if (esIOS()) {
    const d = btoa(unescape(encodeURIComponent(JSON.stringify(list))))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const ruta = `/api/calendario?n=${encodeURIComponent(nombre)}&d=${d}`;
    // El navegador interno de una app (WhatsApp, Instagram, Facebook, Gmail,
    // Chrome…) no le pasa el .ics a Calendario: lo enseña como texto. Ahí se
    // abre en Safari con x-safari-https://, que sí ofrece "Agregar todo".
    if (enNavegadorDeApp()) {
      window.location.href = `x-safari-https://${window.location.host}${ruta}`;
      // Si la app bloquea el salto, la página sigue a la vista: se le explica.
      setTimeout(() => {
        if (document.visibilityState === "visible") {
          window.alert(/^en/i.test(navigator.language)
            ? "To add it to your calendar, open this invitation in Safari (⋯ → Open in Safari)."
            : "Para agregarlo a tu calendario, abre esta invitación en Safari (⋯ → Abrir en Safari).");
        }
      }, 1500);
      return;
    }
    window.location.href = ruta;
    return;
  }

  const blob = new Blob([icsText(list)], { type: "text/calendar;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revocarlo en el mismo instante cancelaba la descarga en algunos navegadores.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function googleUrl({ name, startDate, startTime, endTime, endDate, location, description, timeZone }: CalendarEvent) {
  const fmt = (d: string, t?: string) => `${d.replace(/-/g, "")}${t ? `T${t.replace(":", "")}00` : ""}`;
  const dates = startTime
    ? `${fmt(startDate, startTime)}/${fmt(endDate ?? startDate, endTime ?? startTime)}`
    : `${fmt(startDate)}/${nextDay(startDate)}`;

  const params = new URLSearchParams({ action: "TEMPLATE", text: name, dates });
  if (location)    params.set("location", location);
  if (description) params.set("details", description);
  if (timeZone)    params.set("ctz", timeZone);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function outlookUrl({ name, startDate, startTime, endTime, endDate, location, description }: CalendarEvent) {
  const iso = (d: string, t?: string) => `${d}${t ? `T${t}:00` : ""}`;

  const params = new URLSearchParams({
    subject:  name,
    startdt:  iso(startDate, startTime),
    enddt:    iso(endDate ?? startDate, endTime ?? startTime),
  });
  if (!startTime) params.set("allday", "true");
  if (location)    params.set("location", location);
  if (description) params.set("body", description);

  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

export function AddToCalendar(props: AddToCalendarProps) {
  const { primary, accent, label = "Agregar al calendario", buttonStyle, buttonClassName, menuClassName, placement = "top" } = props;

  const items: MenuProps["items"] = [
    {
      key: "apple",
      icon: <FaApple size={16} />,
      label: "Apple Calendar",
      onClick: () => downloadICS(props),
    },
    {
      key: "google",
      icon: <FaGoogle size={14} />,
      label: "Google Calendar",
      onClick: () => window.open(googleUrl(props), "_blank"),
    },
    {
      key: "outlook",
      icon: <BsMicrosoftTeams size={15} />,
      label: "Outlook",
      onClick: () => window.open(outlookUrl(props), "_blank"),
    },
  ];

  return (
    <Dropdown menu={{ items }} placement={placement} trigger={["click"]} overlayClassName={menuClassName}>
      <Button
        className={buttonClassName}
        icon={<CalendarPlus size={18} />}
        style={{
          backgroundColor: accent,
          color: primary,
          borderRadius: "16px",
          minHeight: "52px",
          width: "100%",
          fontSize: "16px",
          border: "none",
          letterSpacing: "1px",
          ...buttonStyle,
        }}
      >
        {label}
      </Button>
    </Dropdown>
  );
}
