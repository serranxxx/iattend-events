"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { downloadICS, type CalendarEvent } from "@/components/AddToCalendar/AddToCalendar";
import { fechasDelEvento, finDe, itinerarioPorDia, minutosDelFin, minutosDelMomento } from "@/helpers/functions";
import type { SideEvent } from "@/types/side_event";
import styles from "./layout.module.css";

/*
  "Agregar al calendario" de un side event / Pop, ya confirmado (tarjeta del
  invitado en SideEvent.tsx). Lo que se puede agregar sale de la página:
  · con itinerario, cada momento (por día): empieza a su hora y termina a la
    hora del siguiente del mismo día (el último, a la hora de fin del evento
    o, sin ella, una hora después);
  · sin itinerario, cada fecha del evento (hasta su hora de fin o tres horas).
  Una hora menor que la de inicio del evento es del día siguiente
  (minutosDelMomento): un Pop de 9 pm a 1 am guarda la 1 am del otro día.
  Con una sola cosa se abre el menú de siempre (AddToCalendar); con varias,
  la hoja para elegir cuáles (todas marcadas de entrada) y se baja un .ics
  con las elegidas (Calendario, Google y Outlook las importan juntas).
  Horas de pared con la zona del evento (`body.timezone`, TZID del .ics).
*/

export type EntradaCalendario = CalendarEvent & { id: string; dia: string; tituloDia: string | null; hora: string | null };

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

// Minutos desde las 00:00 de `dia` (pueden pasar de 1440) → { fecha, hora }.
const enDia = (dia: string, min: number) => {
  const [y, m, d] = dia.split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d) + min * 60000);
  const z = (n: number) => String(n).padStart(2, "0");
  return { fecha: `${f.getUTCFullYear()}-${z(f.getUTCMonth() + 1)}-${z(f.getUTCDate())}`, hora: `${z(f.getUTCHours())}:${z(f.getUTCMinutes())}` };
};

const tituloDe = (dia: string) => {
  const [y, m, d] = dia.split("-").map(Number);
  const fecha = new Date(y, m - 1, d, 12);
  return `${DIAS[fecha.getDay()]} ${d} ${MESES[m - 1]}`;
};

export const lugarDe = (body: SideEvent["body"]) => {
  const a = body?.address;
  const direccion = [`${a?.street ?? ""} ${a?.number ?? ""}`.trim(), a?.neighborhood, a?.city, a?.state].filter(Boolean).join(", ");
  return [body?.place_name, direccion].filter(Boolean).join(" · ");
};

export const entradasDeCalendario = (info: SideEvent | null): EntradaCalendario[] => {
  if (!info) return [];
  const body = info.body;
  const lugar = lugarDe(body) || undefined;
  const zona = body?.timezone || undefined;
  const url = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
  const dias = itinerarioPorDia(body as Parameters<typeof itinerarioPorDia>[0]);
  type Dia = ReturnType<typeof itinerarioPorDia>[number];
  const conHora = (d: Dia) => d.momentos.filter((m) => m.time);

  if (dias.some((d) => conHora(d).length)) {
    const primerDia = String(fechasDelEvento(body)[0] ?? "").slice(0, 10);
    return dias.flatMap((d) => {
      const dia = d.dia ?? primerDia;
      const t = (m: { time?: string | null }) => minutosDelMomento(body, dia, m.time) ?? 0;
      const momentos = conHora(d).sort((a, b) => t(a) - t(b));
      const finDia = minutosDelFin(body, dia);
      return momentos.map((m, i) => {
        const ini = t(m);
        const sig = momentos[i + 1] ? t(momentos[i + 1]) : null;
        const termina = sig != null && sig > ini ? sig : finDia != null && finDia > ini ? finDia : ini + 60;
        const a = enDia(dia, ini);
        const b = enDia(dia, termina);
        return {
          id: `${dia}-${m.id ?? i}`,
          dia,
          tituloDia: dias.length > 1 ? tituloDe(dia) : null,
          hora: a.hora,
          name: `${m.name} · ${info.name ?? ""}`.trim(),
          startDate: a.fecha,
          startTime: a.hora,
          endTime: b.hora,
          ...(b.fecha !== a.fecha ? { endDate: b.fecha } : {}),
          description: [m.desc || m.place, url].filter(Boolean).join("\n"),
          location: lugar,
          timeZone: zona,
        };
      });
    });
  }

  // Sin itinerario: cada fecha del evento.
  const fechas = fechasDelEvento(body);
  return fechas.map((f, i) => {
    const dia = String(f).slice(0, 10);
    const hora = /\d{2}:\d{2}/.exec(String(f).slice(10))?.[0] ?? null;
    // Hasta la hora de fin de esa fecha (puede ser del día siguiente) o 3 h.
    const fin = hora ? (/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(String(finDe(body, dia) ?? "")) ?? null) : null;
    const tres = hora ? enDia(dia, Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) + 180) : null;
    const termina = fin ? { fecha: fin[1], hora: fin[2] } : tres;
    return {
      id: `${dia}-${i}`,
      dia,
      tituloDia: fechas.length > 1 ? tituloDe(dia) : null,
      hora,
      name: info.name ?? "Evento",
      startDate: dia,
      startTime: hora ?? undefined,
      endTime: termina?.hora,
      ...(termina && termina.fecha !== dia ? { endDate: termina.fecha } : {}),
      description: url,
      location: lugar,
      timeZone: zona,
    };
  });
};

// Contenido de la hoja: la lista por día, con casillas, y el botón.
export function ElegirCalendario({ entradas, titulo, onListo }: { entradas: EntradaCalendario[]; titulo: string; onListo: () => void }) {
  const [elegidas, setElegidas] = useState<Set<string>>(() => new Set(entradas.map((e) => e.id)));
  const clave = entradas.map((e) => e.id).join("|");
  useEffect(() => { setElegidas(new Set(entradas.map((e) => e.id))); }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  const porDia = useMemo(() => {
    const m = new Map<string, EntradaCalendario[]>();
    entradas.forEach((e) => { if (!m.has(e.dia)) m.set(e.dia, []); m.get(e.dia)!.push(e); });
    return [...m.entries()];
  }, [entradas]);
  const todas = elegidas.size === entradas.length;
  const alternar = (id: string) => setElegidas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const agregar = () => {
    const lista = entradas.filter((e) => elegidas.has(e.id));
    if (!lista.length) return;
    downloadICS(lista, titulo);
    onListo();
  };

  return (
    <div className={styles.calendario}>
      <div className={styles.calendario_cabeza}>
        <span className={styles.calendario_titulo}>Agregar al calendario</span>
        <button type="button" className={styles.calendario_todas} onClick={() => setElegidas(todas ? new Set() : new Set(entradas.map((e) => e.id)))}>
          {todas ? "Quitar todas" : "Elegir todas"}
        </button>
      </div>
      <span className={styles.calendario_sub}>Elige qué quieres guardar en tu calendario.</span>
      {porDia.map(([dia, lista]) => (
        <div key={dia} className={styles.calendario_dia}>
          {lista[0].tituloDia && <span className={styles.calendario_dia_titulo}>{lista[0].tituloDia}</span>}
          {lista.map((e) => {
            const on = elegidas.has(e.id);
            return (
              <button key={e.id} type="button" role="checkbox" aria-checked={on} className={styles.calendario_item} data-on={on || undefined} onClick={() => alternar(e.id)}>
                <span className={styles.calendario_check} aria-hidden>{on && <Check size={14} strokeWidth={3} />}</span>
                <span className={styles.calendario_nombre}>{e.name.split(" · ")[0]}</span>
                {e.hora && <span className={styles.calendario_hora}>{e.hora}</span>}
              </button>
            );
          })}
        </div>
      ))}
      <button type="button" className={styles.ver_pase} disabled={!elegidas.size} style={!elegidas.size ? { opacity: 0.5 } : undefined} onClick={agregar}>
        {elegidas.size === 1 ? "Agregar 1 al calendario" : `Agregar ${elegidas.size} al calendario`}
      </button>
    </div>
  );
}
