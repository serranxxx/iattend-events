"use client";

import { Ticket, X } from "lucide-react";
import { SideGuestSubabasePayload } from "@/types/guests";
import styles from "./confirmar-pase.module.css";

// Paso "¿Quién asiste?" de un side event / Pop: el mismo acomodo que el dock
// de la invitación (DockFormClosed: saludo, bloque de pases, una fila con
// interruptor por persona, CTA y "Ninguno podrá asistir"), pero sobre el
// vidrio de la página (o el estilo de bloques: tinta --bloque-tinta).
// Los nombres se pueden escribir encima, como antes.

const iniciales = (nombre: string) =>
  nombre.split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

type Props = {
  editando: boolean;
  nombre: string;
  titularNoVa: boolean;
  acompanantes: SideGuestSubabasePayload[];
  colorTema?: string;
  onNombre: (_v: string) => void;
  onTitularNoVa: (_v: boolean) => void;
  onAcompanantes: (_f: (_prev: SideGuestSubabasePayload[]) => SideGuestSubabasePayload[]) => void;
  onConfirmar: () => void;
  onNingunoVa: () => void;
  onCerrar: () => void;
};

export default function ConfirmarPase({
  editando, nombre, titularNoVa, acompanantes, colorTema,
  onNombre, onTitularNoVa, onAcompanantes, onConfirmar, onNingunoVa, onCerrar,
}: Props) {
  const personas = [
    { key: "titular", nombre, va: !titularNoVa, placeholder: "Tu nombre" },
    ...acompanantes.map((c, i) => ({
      key: String(c.id ?? i),
      nombre: c.name ?? "",
      va: c.state !== "rechazado",
      placeholder: `Acompañante ${i + 1}`,
    })),
  ];
  const total = personas.length;
  const van = personas.filter((p) => p.va).length;
  const otros = total - 1;
  const textoPases = otros === 0
    ? "Tu invitación es individual."
    : otros === 1 ? "Para ti y 1 acompañante." : `Para ti y ${otros} acompañantes.`;
  const primerNombre = nombre.trim().split(" ")[0];
  const sinNombre = acompanantes.some((c) => c.state !== "rechazado" && !c.name?.trim());

  const cambiar = (i: number, va: boolean) => {
    if (i === 0) return onTitularNoVa(!va);
    onAcompanantes((prev) => prev.map((c, j) => (j === i - 1 ? { ...c, state: va ? "esperando" : "rechazado" } : c)));
  };
  const renombrar = (i: number, v: string) => {
    if (i === 0) return onNombre(v);
    onAcompanantes((prev) => prev.map((c, j) => (j === i - 1 ? { ...c, name: v } : c)));
  };

  const cta = van === 0
    ? "Enviar respuesta"
    : editando
      ? "Guardar cambios"
      : van === 1 ? "Confirmar 1 asistente" : `Confirmar ${van} asistentes`;

  return (
    <div className={styles.raiz} style={colorTema ? ({ "--cp-tema": colorTema } as React.CSSProperties) : undefined}>
      <div className={styles.cabeza}>
        <span className={styles.eyebrow}>{editando ? "Editar respuesta" : "Confirmar asistencia"}</span>
        <button type="button" className={styles.cerrar} onClick={onCerrar} aria-label="Cerrar">
          <X size={18} />
        </button>
      </div>

      <span className={styles.titulo}>{primerNombre ? `Hola, ${primerNombre}` : "¡Hola!"}</span>

      <div className={styles.pases}>
        <div className={styles.pasesCuenta}>
          <span className={styles.pasesNumero}>{total}</span>
          <span className={styles.pasesPalabra}>{total === 1 ? "pase" : "pases"}</span>
        </div>
        <div className={styles.pasesDivisor} />
        <div className={styles.pasesInfo}>
          <span className={styles.pasesTexto}>{textoPases}</span>
          <div className={styles.boletos}>
            {personas.map((p) => (
              <span key={p.key} className={`${styles.boleto} ${p.va ? styles.boletoOn : ""}`}>
                <Ticket size={14} />
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.lista}>
        <div className={styles.listaCabeza}>
          <span className={styles.etiqueta}>¿Quién asiste?</span>
          <span className={styles.cuenta}>{van} de {total}</span>
        </div>

        {personas.map((p, i) => {
          const vacio = !p.nombre.trim();
          const estado = p.va
            ? (i === 0 ? "Tú · Asiste" : "Asiste")
            : (i === 0 ? "Tú · No asistirá" : "No asistirá");
          return (
            <div key={p.key} className={`${styles.fila} ${p.va ? "" : styles.filaFuera}`}>
              <span className={`${styles.avatar} ${p.va ? styles.avatarOn : ""}`}>
                {vacio ? String(i + 1) : iniciales(p.nombre)}
              </span>
              <span className={styles.info}>
                <input
                  value={p.nombre}
                  onChange={(e) => renombrar(i, e.target.value)}
                  placeholder={p.placeholder}
                  disabled={!p.va}
                  maxLength={80}
                  translate="no"
                  className={`notranslate ${styles.nombre} ${p.va ? "" : styles.tachado}`}
                />
                <span className={styles.estado}>{estado}</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={p.va}
                aria-label={p.nombre || p.placeholder}
                onClick={() => cambiar(i, !p.va)}
                className={styles.switchBtn}
              >
                <span className={`${styles.track} ${p.va ? styles.trackOn : ""}`}>
                  <span className={styles.knob} />
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {sinNombre && (
        <span className={styles.nota}>
          A los acompañantes sin nombre se les asignará &quot;Acompañante de {nombre.trim() || "ti"}&quot;
        </span>
      )}

      <button type="button" className={styles.cta} onClick={onConfirmar}>{cta}</button>
      <button type="button" className={styles.ninguno} onClick={onNingunoVa}>Ninguno podrá asistir</button>
    </div>
  );
}
