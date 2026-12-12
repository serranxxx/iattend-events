"use client";

/*
  Confirmación de un side event / Pop en PDF: el mismo dock de la invitación
  (InvitationDock: botón CONFIRMAR → "¿Quién asiste?" con acompañantes →
  gracias + calendario) con sus piezas y su CSS, pero con los datos del side
  event (API del backend, no la tabla guests) y, ya confirmado, solo lo que un
  side event tiene: Pase, Calendario y Editar. Sin recorrido, Lia ni Photo Wall.

  Quien guarda es SideEvent.tsx (`onGuardar`, `onRegistrar`, `onDeclinar`): aquí
  solo va la pantalla. En la vista previa del editor (`preview`) no se guarda
  nada: confirmar enseña la pantalla de gracias, como el muestrario.
*/

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { CalendarPlus, QrCode, SquarePen, Ticket as TicketIcon, X } from "lucide-react";
import { darker } from "@/helpers/functions";
import { DockFormClosed, DockFormOpen } from "@/components/Invitation/InvitationDock/DockForm";
import { CalendarioDock, DockSuccess } from "@/components/Invitation/InvitationDock/DockSuccess";
import { DockDeclined } from "@/components/Invitation/InvitationDock/DockTour";
import { fmt, getDockCopy } from "@/components/Invitation/InvitationDock/copy";
import type { DockPerson, DockPhase } from "@/components/Invitation/InvitationDock/types";
import type { GuestSubabasePayload } from "@/types/guests";
import type { SideGuestSubabasePayload } from "@/types/guests";
import styles from "@/components/Invitation/InvitationDock/invitation-dock.module.css";

const SWAP_MS = 170;

const FROST: React.CSSProperties = {
  backdropFilter: "blur(28px) saturate(200%)",
  WebkitBackdropFilter: "blur(28px) saturate(200%)",
};

// Una respuesta del formulario "¿Quién asiste?": la fila 0 es el titular.
export type RespuestaDock = { id?: number; nombre: string; va: boolean }[];

type Props = {
  // Color del tema del side event (body.color).
  color?: string | null;
  guestInfo: SideGuestSubabasePayload | null;
  companions: SideGuestSubabasePayload[];
  permitirAcompanantes?: boolean;
  preview?: boolean;
  calendario: CalendarioDock | null;
  paseActivo: boolean;
  scrolledDown?: boolean;
  // Algo encima (pase, formulario, chat): el dock se esconde.
  hidden?: boolean;
  onGuardar: (_respuesta: RespuestaDock) => Promise<boolean>;
  onRegistrar: (_nombre: string, _acompanantes: string[]) => Promise<boolean>;
  onDeclinar: () => Promise<boolean>;
  onVerPase: () => void;
  onCalendario: () => void;
};

const va = (state?: string | null) => state === "confirmado";

export default function DockPop({
  color, guestInfo, companions, permitirAcompanantes = true, preview = false, calendario,
  paseActivo, scrolledDown = false, hidden = false, onGuardar, onRegistrar, onDeclinar, onVerPase, onCalendario,
}: Props) {
  const t = getDockCopy(null);
  const tema = color || "#6E7FD8";
  // Tarjeta blanca, texto y botón principal en el tema oscurecido, píldora de
  // vidrio con el color del tema y su texto en blanco.
  const accent = darker(tema, 0.55) ?? "#29262D";

  const allGuests = guestInfo ? [guestInfo, ...companions] : [];
  const vanCount = allGuests.filter((g) => va(g.state)).length;
  // Sin invitado (evento público o vista previa): el registro con nombre y acompañantes.
  const isOpenMode = !guestInfo;
  const [previewVa, setPreviewVa] = useState(false);
  const restingPhase = (): DockPhase => (vanCount > 0 || previewVa ? "bar" : "pill");

  const [phase, setPhase] = useState<DockPhase>(restingPhase);
  const [fade, setFade] = useState(1);
  const [edit, setEdit] = useState(false);
  const [people, setPeople] = useState<DockPerson[]>([]);
  const [openRows, setOpenRows] = useState<string[]>(["", ""]);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState({ firstName: "", goingCount: 0, fromEdit: false });
  const [toast, setToast] = useState<string | null>(null);
  const [cardH, setCardH] = useState(420);
  const [viewport, setViewport] = useState({ w: 390, h: 844 });

  const swapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const resizeObserver = useRef<ResizeObserver | null>(null);

  const statesKey = allGuests.map((g) => `${g.id}:${g.state}`).join(",") + (previewVa ? ":p" : "");
  useEffect(() => {
    setPhase((prev) => (prev === "pill" || prev === "bar" ? restingPhase() : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statesKey]);

  useLayoutEffect(() => {
    const update = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => () => {
    clearTimeout(swapTimer.current);
    clearTimeout(toastTimer.current);
    resizeObserver.current?.disconnect();
  }, []);

  const go = (next: DockPhase, apply?: () => void) => {
    clearTimeout(swapTimer.current);
    setFade(0);
    swapTimer.current = setTimeout(() => {
      apply?.();
      setPhase(next);
      setFade(1);
    }, SWAP_MS);
  };

  const flash = (message: string) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  };

  const fireConfetti = () => {
    confetti({ particleCount: 160, spread: 80, angle: 90, origin: { x: 0.5, y: 0.9 }, colors: [tema, accent, "#FFFFFF"], zIndex: 1100 });
  };

  const cardRef = (el: HTMLDivElement | null) => {
    if (!resizeObserver.current) {
      resizeObserver.current = new ResizeObserver((entries) => {
        const target = entries[0]?.target as HTMLElement | undefined;
        if (target) setCardH(Math.ceil(target.offsetHeight) + 2);
      });
    }
    resizeObserver.current.disconnect();
    if (el) resizeObserver.current.observe(el);
  };

  const openForm = (isEdit: boolean, everyoneGoing = !isEdit) => {
    go("form", () => {
      setEdit(isEdit);
      setOpenRows(["", ""]);
      setPeople(allGuests.map((g, i) => ({
        guest: g as unknown as GuestSubabasePayload,
        name: g.name ?? "",
        going: everyoneGoing ? true : va(g.state),
        editable: i > 0 && !g.name?.trim(),
      })));
    });
  };

  const toBar = () => go(restingPhase(), () => setEdit(false));

  const close = () => {
    if (phase === "success") return toBar();
    if (phase === "declined") return go("pill", () => setEdit(false));
    if (phase === "form") return go(edit ? "bar" : restingPhase(), () => setEdit(false));
  };

  const isCard = phase === "form" || phase === "success" || phase === "declined";
  const isCompact = phase === "pill" || phase === "bar";

  const [scrimMounted, setScrimMounted] = useState(isCard);
  const [scrimShown, setScrimShown] = useState(isCard);
  useEffect(() => {
    if (isCard) {
      setScrimMounted(true);
      const frame = requestAnimationFrame(() => setScrimShown(true));
      return () => cancelAnimationFrame(frame);
    }
    setScrimShown(false);
    const timeout = setTimeout(() => setScrimMounted(false), 400);
    return () => clearTimeout(timeout);
  }, [isCard]);

  useEffect(() => {
    if (!isCard) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── Guardar ──

  const missing = people.filter((p) => p.editable && p.going && !p.name.trim()).length;
  const goingCount = isOpenMode
    ? openRows.filter((r, i) => i === 0 || r.trim()).length
    : people.filter((p) => p.going).length;

  const declineAll = async () => {
    if (saving) return;
    if (preview) {
      setPreviewVa(false);
      return go("declined", () => setEdit(false));
    }
    setSaving(true);
    const ok = await onDeclinar();
    setSaving(false);
    if (!ok) return flash(t.toastError);
    go("declined", () => setEdit(false));
  };

  const terminar = (firstName: string, n: number, wasEdit: boolean) => {
    setSuccess({ firstName, goingCount: n, fromEdit: wasEdit });
    go("success", () => setEdit(false));
    if (wasEdit) flash(t.toastUpdated);
    else setTimeout(fireConfetti, 250);
  };

  const submitClosed = async () => {
    if (missing > 0) {
      flash(missing === 1 ? t.toastMissingOne : fmt(t.toastMissingMany, { n: missing }));
      return;
    }
    if (goingCount === 0) return declineAll();
    const wasEdit = edit;
    if (!preview) {
      setSaving(true);
      const ok = await onGuardar(people.map((p) => ({ id: p.guest.id, nombre: p.name.trim(), va: p.going })));
      setSaving(false);
      if (!ok) return flash(t.toastError);
    }
    terminar((people[0]?.name ?? "").split(" ")[0], goingCount, wasEdit);
  };

  const submitOpen = async () => {
    const names = openRows.map((r) => r.trim());
    if (!names[0]) return flash(t.toastName);
    const companionNames = names.slice(1).filter(Boolean);
    if (preview) {
      setPreviewVa(true);
      return terminar(names[0].split(" ")[0], 1 + companionNames.length, false);
    }
    setSaving(true);
    const ok = await onRegistrar(names[0], companionNames);
    setSaving(false);
    if (!ok) return flash(t.toastError);
    terminar(names[0].split(" ")[0], 1 + companionNames.length, false);
  };

  const onSubmit = () => {
    if (saving) return;
    return isOpenMode ? submitOpen() : submitClosed();
  };

  // ── Medidas ──

  const cardW = Math.min(366, viewport.w - 24);
  const maxH = viewport.h - 40;
  const tabs = useMemo(() => [
    ...(paseActivo ? [{ key: "pase" as const, label: "Pase", icon: <QrCode size={20} /> }] : []),
    ...(calendario?.momentos.length ? [{ key: "calendario" as const, label: "Calendario", icon: <CalendarPlus size={20} /> }] : []),
    { key: "editar" as const, label: t.tabEdit, icon: <SquarePen size={20} /> },
  ], [paseActivo, calendario, t.tabEdit]);
  const dims = isCard
    ? { w: cardW, h: Math.min(cardH, maxH), r: 32 }
    : phase === "bar"
      ? { w: Math.min(tabs.length * 88 + 30, viewport.w - 24), h: 68, r: 99 }
      : { w: 214, h: 56, r: 99 };

  const morphClass = [
    styles.morph,
    isCompact ? styles.morph_glass : styles.morph_card,
    isCompact && scrolledDown ? styles.morph_small : "",
    isCompact && hidden ? styles.morph_hidden : "",
  ].join(" ");

  const cssVars = {
    "--primary": "#FFFFFF",
    "--accent": accent,
    "--actions": tema,
    "--ink": darker(accent, 0.63) ?? accent,
    "--compacto-texto": "#FFFFFF",
    "--dock-texto": "#FFFFFF",
    "--serif": "'Poppins', serif",
  } as React.CSSProperties;

  const eyebrow = phase === "form"
    ? (edit ? t.eyebrowEdit : t.eyebrowConfirm)
    : phase === "declined" ? t.eyebrowDeclined : t.eyebrowConfirmed;

  const ctaLabel = edit
    ? t.ctaSave
    : goingCount === 0 ? t.ctaSend : goingCount === 1 ? t.ctaConfirmOne : fmt(t.ctaConfirmMany, { n: goingCount });

  const onTab = (key: "pase" | "calendario" | "editar") => {
    if (key === "pase") return onVerPase();
    if (key === "calendario") return onCalendario();
    // Vista previa sin invitado: "Editar" vuelve a la confirmación de ejemplo.
    if (isOpenMode) return go("form", () => { setEdit(false); setOpenRows(["", ""]); });
    openForm(true);
  };

  return (
    <>
      {scrimMounted && (
        <div className={`${styles.scrim} ${scrimShown ? styles.scrim_visible : ""}`} onClick={close} aria-hidden />
      )}

      <div
        className={morphClass}
        style={{ ...cssVars, ...FROST, width: dims.w, height: dims.h, borderRadius: dims.r, bottom: 20 }}
        role={isCard ? "dialog" : undefined}
        aria-modal={isCard ? true : undefined}
      >
        {phase === "pill" && (
          <button
            type="button"
            onClick={() => (isOpenMode ? go("form", () => { setEdit(false); setOpenRows(["", ""]); }) : openForm(false))}
            className={`${styles.compact_btn} ${guestInfo ? "" : styles.compact_centered}`}
            style={{ opacity: fade }}
          >
            {guestInfo && (
              <span className={styles.pass_chip}>
                <TicketIcon size={18} />
                {allGuests.length}
              </span>
            )}
            <span className={styles.pill_label}>{t.confirm}</span>
          </button>
        )}

        {phase === "bar" && (
          <div className={`${styles.layer} ${styles.bar}`} style={{ opacity: fade }}>
            {tabs.map((tab, i) => (
              <span key={tab.key} style={{ display: "contents" }}>
                {i > 0 && <span className={styles.bar_divider} />}
                <button type="button" onClick={() => onTab(tab.key)} className={styles.bar_btn} aria-label={tab.label}>
                  {tab.icon}
                  <span className={styles.bar_label}>{tab.label}</span>
                  {tab.key === "pase" && vanCount > 0 && <span className={styles.bar_badge}>{vanCount}</span>}
                </button>
              </span>
            ))}
          </div>
        )}

        {isCard && (
          <div key={phase} className={styles.card_scroll}>
            <div ref={cardRef} className={styles.card_content} style={{ width: cardW - 2, opacity: fade }}>
              <div className={styles.card_header}>
                <span className={styles.eyebrow}>{eyebrow}</span>
                <button type="button" onClick={close} aria-label={t.close} className={styles.close_btn}>
                  <X size={18} />
                </button>
              </div>

              {phase === "form" && (
                <>
                  {isOpenMode ? (
                    <DockFormOpen
                      t={t}
                      // Sin "Permitir acompañantes" (body.allowCompanions): solo su nombre.
                      rows={permitirAcompanantes ? openRows : openRows.slice(0, 1)}
                      onChange={(index, value) => setOpenRows((rows) => rows.map((r, j) => (j === index ? value : r)))}
                      onAdd={() => permitirAcompanantes && setOpenRows((rows) => [...rows, ""])}
                      onRemove={(index) => setOpenRows((rows) => rows.filter((_, j) => j !== index))}
                    />
                  ) : (
                    <DockFormClosed
                      t={t}
                      people={people}
                      onToggle={(index) => setPeople((ps) => ps.map((p, j) => (j === index ? { ...p, going: !p.going } : p)))}
                      onRename={(index, name) => setPeople((ps) => ps.map((p, j) => (j === index ? { ...p, name } : p)))}
                    />
                  )}

                  <div className={`${styles.stack} ${styles.center}`} style={{ gap: 10 }}>
                    {missing > 0 && (
                      <span className={styles.missing_note}>
                        {missing === 1 ? t.missingOne : fmt(t.missingMany, { n: missing })}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={onSubmit}
                      aria-disabled={missing > 0}
                      className={`${styles.cta} ${missing > 0 || saving ? styles.cta_blocked : ""}`}
                    >
                      {ctaLabel}
                    </button>
                    {!isOpenMode && (
                      <button type="button" onClick={declineAll} className={styles.link_btn}>{t.declineAll}</button>
                    )}
                  </div>
                </>
              )}

              {phase === "success" && (
                <DockSuccess
                  t={t}
                  calendario={calendario}
                  firstName={success.firstName}
                  goingCount={success.goingCount}
                  onContinue={toBar}
                />
              )}

              {phase === "declined" && (
                <DockDeclined t={t} onChangeAnswer={() => (isOpenMode ? go("form") : openForm(false, true))} />
              )}
            </div>
          </div>
        )}
      </div>

      {toast && <div className={styles.toast} role="status">{toast}</div>}
    </>
  );
}
