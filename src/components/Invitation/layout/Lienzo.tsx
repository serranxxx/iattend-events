"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ANCHO_LIENZO, ESCALA_MAX } from "@/helpers/posicionElemento";
import styles from "./lienzo.module.css";
import { useIsLargeScreen } from "./InvitationLayout";

/*
  Lienzo de 390 de ancho: la invitación se compone siempre a ese ancho (el de
  la pieza del editor) y cada pantalla lo escala completo: los
  textos cortan en los mismos renglones y los elementos sueltos caen donde se
  dejaron. Pasando ESCALA_MAX ya no crece: queda centrado y las fotos de
  fondo siguen llegando a las orillas.
*/
export type Lienzo = { k: number; izq: number; der: number; total: number };

// Editor → Acercar: la invitación mide esto y no el ancho del iframe (app/host/useCerca).
let anchoPieza: number | null = null;
const oyentes = new Set<() => void>();
export const fijarAnchoPieza = (ancho: number | null) => {
  anchoPieza = ancho;
  oyentes.forEach((cb) => cb());
};

const subscribe = (cb: () => void) => {
  window.addEventListener("resize", cb);
  oyentes.add(cb);
  return () => { window.removeEventListener("resize", cb); oyentes.delete(cb); };
};
const useAnchoPantalla = () => useSyncExternalStore(subscribe, () => anchoPieza ?? (document.documentElement.clientWidth || ANCHO_LIENZO), () => ANCHO_LIENZO);

// `tapado`: lo que la portada del layout dividido cubre a la izquierda.
const lienzoDe = (ancho: number, tapado = 0, tope = ESCALA_MAX): Lienzo => {
  const k = Math.min(ancho / ANCHO_LIENZO, tope);
  const lado = Math.max(0, (ancho / k - ANCHO_LIENZO) / 2);
  return { k, izq: lado + tapado / k, der: lado, total: ancho / k + tapado / k };
};

// Medidas de .split_aside / --aside-overlap (invitation.module.css).
const ASIDE_MAX = 430;
const ASIDE_TAPA = 36;

/** Lienzo de los módulos y el de la portada (en el layout dividido, su panel).
    `sinTope`: la pieza del editor, que en Acercar llena todo el ancho. */
export function useLienzo(sinTope = false): { modulos: Lienzo; portada: Lienzo } {
  const ancho = useAnchoPantalla();
  const split = useIsLargeScreen();
  if (!split) {
    const l = lienzoDe(ancho, 0, sinTope ? Infinity : ESCALA_MAX);
    return { modulos: l, portada: l };
  }
  const aside = Math.min(ancho * 0.42, ASIDE_MAX);
  return { modulos: lienzoDe(ancho - aside, ASIDE_TAPA), portada: lienzoDe(aside) };
}

/** El contenido a 390 (más los lados, si sobra ancho) escalado a la pantalla.
    Con `transform` y no `zoom`: Safari no escala el texto con `zoom`.
    Adentro, `--vw` = 1 % del lienzo, `--lado-izq` / `--lado-der` lo que sobra a
    cada lado y `--alto-pantalla` la pantalla en unidades del lienzo. */
export function LienzoEscalado({ lienzo: l, pantalla = "100dvh", panel = false, fondo, ref, children }: {
  lienzo: Lienzo;
  pantalla?: string;
  // Ocupa justo el alto de su contenedor (la portada del layout dividido).
  panel?: boolean;
  // Color de la invitación: adentro hay mezclas (textura) que lo necesitan.
  fondo?: string;
  ref?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const propio = useRef<HTMLDivElement>(null);
  const adentro = ref ?? propio;
  // `transform` no cambia el espacio que ocupa: el de afuera toma el alto.
  const [alto, setAlto] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = adentro.current;
    if (!el || panel) return;
    const medir = () => setAlto(el.offsetHeight);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [adentro, panel]);
  return (
    <div className={styles.lienzoCaja} data-hoja="" style={{ height: panel ? "100%" : alto === null ? undefined : alto * l.k }}>
      <div
        ref={adentro}
        className={styles.lienzo}
        data-lienzo
        style={{
          width: l.total,
          height: panel ? `calc(100% / ${l.k})` : undefined,
          transform: l.k === 1 ? undefined : `scale(${l.k})`,
          background: fondo,
          ["--k" as string]: l.k,
          ["--vw" as string]: `${ANCHO_LIENZO / 100}px`,
          ["--vw-total" as string]: `${l.total / 100}px`,
          ["--lado-izq" as string]: `${l.izq}px`,
          ["--lado-der" as string]: `${l.der}px`,
          ["--zone-pad" as string]: `${l.der}px`,
          ["--alto-pantalla" as string]: `calc((${pantalla}) / ${l.k})`,
        } as React.CSSProperties}
      >
        {children}
      </div>
    </div>
  );
}
