"use client";

import React, { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { sobrecitoSvg } from "./luzRegalos";
import styles from "./LluviaSobres.module.css";

// Lluvia de sobres (estilo 1l de la mesa de regalos): al abrir el sobre caen
// sobrecitos de arriba abajo por toda la pantalla, como confeti. Va en <body>
// (fijo, sin puntero) y se quita sola al terminar (`onFin`).
const CUANTOS = 42;

// Semilla fija: la misma lluvia en cada render de la misma vez.
const azar = (s: number) => {
  const x = Math.sin(s * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

export function LluviaSobres({ vez, colores, sello, onFin }: { vez: number; colores: string[]; sello: string; onFin: () => void }) {
  const sobres = useMemo(() => {
    // Un SVG por color (no uno por sobre).
    const svgs = colores.map((c, i) => sobrecitoSvg(`ls${vez}-${i}`, c, sello));
    return Array.from({ length: CUANTOS }, (_, i) => {
      const r = (j: number) => azar(vez * 100 + i * 7 + j);
      return {
        html: svgs[i % svgs.length],
        style: {
          left: `${r(1) * 100}%`,
          width: 34 + r(2) * 26,
          animationDuration: `${2.4 + r(3) * 1.8}s`,
          animationDelay: `${r(4) * 0.9}s`,
          "--giro": `${(r(5) - 0.5) * 720}deg`,
          "--vaiven": `${(r(6) - 0.5) * 140}px`,
          "--inclina": `${(r(7) - 0.5) * 50}deg`,
        } as React.CSSProperties,
      };
    });
  }, [vez, colores, sello]);

  // La más tardada: 0.9 s de espera + 4.2 s de caída.
  useEffect(() => {
    const t = window.setTimeout(onFin, 5300);
    return () => window.clearTimeout(t);
  }, [vez]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={styles.lluvia} aria-hidden>
      {sobres.map((s, i) => (
        <span
          key={`${vez}-${i}`}
          className={styles.sobre}
          style={s.style}
        >
          <span className={styles.giro} style={{ animationDuration: s.style.animationDuration, animationDelay: s.style.animationDelay }} dangerouslySetInnerHTML={{ __html: s.html }} />
        </span>
      ))}
    </div>,
    document.body,
  );
}
