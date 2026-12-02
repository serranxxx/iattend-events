/*
  Archivo .ics de uno o varios eventos (lo usan el botón "Agregar al
  calendario" del navegador y la ruta /api/calendario, que lo sirve con
  Content-Type text/calendar para iPhone: Safari y los navegadores dentro de
  WhatsApp / Instagram no descargan un Blob con <a download>, pero sí abren
  un .ics servido por URL con "Agregar todo" al Calendario).
*/

export function toICSDate(date: string, time?: string) {
  const d = date.replace(/-/g, "");
  if (!time) return d;
  return `${d}T${time.replace(":", "")}00`;
}

export function nextDay(date: string) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export type CalendarEvent = {
  name: string;
  startDate: string;   // YYYY-MM-DD
  startTime?: string;  // HH:MM
  endTime?: string;    // HH:MM
  endDate?: string;    // YYYY-MM-DD, si termina otro día (p. ej. después de medianoche)
  description?: string;
  location?: string;
  timeZone?: string;
};

// RFC 5545: comas, punto y coma y saltos de línea van escapados en los textos.
function escapeICS(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function veventLines({ name, startDate, startTime, endTime, endDate, description, location, timeZone }: CalendarEvent) {
  const tzPrefix = (t?: string) => (timeZone && t ? `;TZID=${timeZone}` : "");
  const isAllDay = !startTime;
  const uid = `${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`}@iattend.events`;
  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  // Sin hora → evento de día completo (DTEND exclusivo al día siguiente, RFC 5545).
  // Un evento de día completo no tiene zona horaria, consistente con las fechas
  // absolutas de la plataforma.
  const dtStartLine = isAllDay
    ? `DTSTART;VALUE=DATE:${toICSDate(startDate)}`
    : `DTSTART${tzPrefix(startTime)}:${toICSDate(startDate, startTime)}`;
  const dtEndLine = isAllDay
    ? `DTEND;VALUE=DATE:${nextDay(startDate)}`
    : `DTEND${tzPrefix(endTime ?? startTime)}:${toICSDate(endDate ?? startDate, endTime ?? startTime)}`;

  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `SUMMARY:${escapeICS(name)}`,
    dtStartLine,
    dtEndLine,
    description ? `DESCRIPTION:${escapeICS(description)}` : null,
    location    ? `LOCATION:${escapeICS(location)}`       : null,
    "STATUS:CONFIRMED",
    "END:VEVENT",
  ].filter(Boolean) as string[];
}

// Un solo VCALENDAR con uno o varios VEVENT (Apple Calendar / Outlook los
// importan todos de una vez).
export function icsText(events: CalendarEvent | CalendarEvent[]): string {
  const list = Array.isArray(events) ? events : [events];
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//I attend//Save the date//ES",
    "CALSCALE:GREGORIAN",
    ...list.flatMap(veventLines),
    "END:VCALENDAR",
  ].join("\r\n");
}
