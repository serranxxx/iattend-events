/*
  GET /api/calendario?d=<eventos en base64url>&n=<nombre.ics>
  Sirve el .ics con Content-Type text/calendar para que el iPhone lo abra en
  Calendario ("Agregar todo"). Lo usa downloadICS en iOS, donde un Blob con
  <a download> no hace nada (Safari, WhatsApp, Instagram).
*/
import { NextRequest } from "next/server";
import { icsText, type CalendarEvent } from "@/helpers/ics";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;
const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : undefined);

export function GET(req: NextRequest) {
  const d = req.nextUrl.searchParams.get("d") ?? "";
  let crudos: unknown;
  try {
    crudos = JSON.parse(Buffer.from(d.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  } catch {
    return new Response("Evento no válido", { status: 400 });
  }
  const eventos: CalendarEvent[] = (Array.isArray(crudos) ? crudos : [crudos]).slice(0, 20).flatMap((e) => {
    const ev = e as Record<string, unknown>;
    const startDate = texto(ev?.startDate, 10);
    if (!startDate || !FECHA.test(startDate)) return [];
    const hora = (v: unknown) => (typeof v === "string" && HORA.test(v) ? v : undefined);
    const fecha = (v: unknown) => (typeof v === "string" && FECHA.test(v) ? v : undefined);
    return [{
      name: texto(ev.name, 200) || "Evento",
      startDate,
      startTime: hora(ev.startTime),
      endTime: hora(ev.endTime),
      endDate: fecha(ev.endDate),
      description: texto(ev.description, 1000),
      location: texto(ev.location),
      timeZone: typeof ev.timeZone === "string" && /^[A-Za-z_]+\/[A-Za-z_\/-]+$/.test(ev.timeZone) ? ev.timeZone : undefined,
    }];
  });
  if (!eventos.length) return new Response("Evento no válido", { status: 400 });

  const nombre = (req.nextUrl.searchParams.get("n") || "evento.ics").replace(/[^\w.\-]/g, "_").slice(0, 80);
  return new Response(icsText(eventos), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${nombre.endsWith(".ics") ? nombre : `${nombre}.ics`}"`,
      "Cache-Control": "no-store",
    },
  });
}
