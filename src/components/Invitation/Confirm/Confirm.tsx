"use client";

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { useCallback, useEffect, useState } from "react";
import { Button, Input, message } from "antd";
import { CalendarCheck as FaRegCalendarCheck } from 'lucide-react';
import { CalendarX as FaRegCalendarXmark } from 'lucide-react';
import { InvitationUIBundle, NewInvitation } from "@/types/new_invitation";
import { GuestSubabasePayload } from "@/types/guests";
import styles from "./confirm.module.css";
import { X as IoClose } from 'lucide-react';
import { AddToCalendarButton } from "add-to-calendar-button-react";
import { createClient } from "@/lib/supabase/client";
import { generateSimpleId } from "@/helpers/functions";
import { Plus as IoMdAdd } from 'lucide-react';
import { Minus as FiMinus } from 'lucide-react';
import confetti from "canvas-confetti";

dayjs.extend(utc);
dayjs.extend(timezone);

type ConfirmProps = {
  invitation: NewInvitation;
  guestInfo: GuestSubabasePayload | null;
  ui: InvitationUIBundle;
  invitationID?: string;
  refreshGuest: () => Promise<void>;
  // Invitación en PDF → Edición avanzada (`data.estiloPdf.boton` + forma):
  // el botón principal (Confirmar). Sin él, el de siempre.
  // `fondo` puede ser un degradado; `bordeLinea` / `sombra` / `blur` = el
  // estilo de botón elegido.
  boton?: { fondo?: string; texto?: string; borde?: string; radio?: number; bordeLinea?: string; sombra?: string; blur?: string };
};

export default function Confirm({ invitationID, ui, invitation, guestInfo, refreshGuest, boton }: ConfirmProps) {
  const [messageApi, contextHolder] = message.useMessage();

  const generals = invitation?.generals;
  const primary = generals?.colors.primary ?? "#FFFFFF";
  const secondary = generals?.colors.secondary ?? "#FFFFFF";
  const accent = generals?.colors.accent ?? "#FFFFFF";
  // const actions = generals?.colors.actions ?? "#FFFFFF";

  const supabase = createClient();
  const [mainGuest, setMainGuest] = useState<GuestSubabasePayload | null>(null);
  const [localStatus, setLocalStatus] = useState<"creado" | "esperando" | "confirmado" | "rechazado" | "asistente">("esperando");
  const [companions, setCompanions] = useState<GuestSubabasePayload[] | null>(null);
  const [openInvitation, setOpenInvitation] = useState<boolean>(false);

  const onClick = useCallback(() => {
    confetti({
      particleCount: 200,
      spread: 80,
      angle: 90,                 // 90 = hacia abajo, 270 = hacia arriba
      origin: { x: 0.5, y: 0.9 }
    });
  }, []);

  const rejectInvitation = async () => {
    // Si no hay mainGuest, no hacemos nada
    if (!mainGuest) return;

    // 1. Formatear invitado principal
    const mainGuestUpdate = formatGuestForUpdateRejected(mainGuest);

    // 2. Formatear acompañantes SOLO si existen
    const companionsUpdate = Array.isArray(companions) ? companions.map((c) => formatGuestForUpdateRejected(c)) : [];

    // 3. Combinar
    const allUpdates = [mainGuestUpdate, ...companionsUpdate];

    // 4. Guardar en Supabase
    const {  error } = await supabase.from("guests").upsert(allUpdates, { onConflict: "id" });

    if (error) {
      console.error("❌ Error al actualizar:", error);
      return;
    }

    // console.log("✅ Invitados actualizados:", data);
    setLocalStatus("rechazado");
    refreshGuest();
  };

  // const getTitle = (title: unknown): string => {
  //   // si ya es string
  //   if (typeof title === "string") return title;
  //   // si es objeto con .text o .value (ajústalo a tu modelo)
  //   if (title && typeof title === "object") {
  //     // @ts-expect-error acceder flexible
  //     return title.text ?? title.value ?? "Mi evento";
  //   }
  //   return "Mi evento";
  // };

  const toYYYYMMDD = (dateLike: unknown): string => {
    let raw: string | undefined;

    if (typeof dateLike === "string") raw = dateLike;
    else if (dateLike && typeof dateLike === "object") {
      raw = (dateLike as Record<string, unknown>).value as string | undefined;
    }

    if (!raw) return "";

    // Si ya viene ISO, lo seguro es cortar el día
    // ("2026-04-04T00:00:00.000Z" -> "2026-04-04")
    const ymd = raw.slice(0, 10);

    // Validación básica
    return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : "";
  };

  const getCompanions = async () => {
    try {
      const { data, error } = await supabase.from("guests").select("*").eq("companion_id", guestInfo?.id);

      if (error) {
        console.log(error, "not found");
        return;
      }

      // console.log('companions: ', data)
      setCompanions(data);
    } catch (error) {console.log(error)}
  };

  const createNewCompanion = (invitationID: string): GuestSubabasePayload => ({
    invitation_id: invitationID,
    password: generateSimpleId(),
    phone_number: "",
    name: "",
    tier: "A",
    tag: "",
    table: null,
    state: "creado",
    last_action: "creado",
    notes: "",
    meal: null,
    companion_id: null,
    ticket: true,
    has_companion: false,
    last_action_by: "guest",
    created_at: new Date().toISOString(),
    last_update_date: new Date().toISOString(),
    side: null,
    type: null,
    invitation_sent_at: null,
    reminder_count: 0,
    last_reminder_at: null,
    special_needs: null,
  });

  const addCompanion = () => {
    setCompanions((prev) => {
      const list = prev ?? [];
      return [...list, createNewCompanion(invitationID!)];
    });
  };

  const removeCompanion = () => {
    setCompanions((prev) => {
      if (!prev || prev.length === 0) return prev; // nada que eliminar
      return prev.slice(0, -1);
    });
  };

  useEffect(() => {
    if (guestInfo) {
      setMainGuest(guestInfo);
      if (guestInfo.has_companion) {
        getCompanions();
      }
      setOpenInvitation(false);
      setLocalStatus(
        guestInfo.state === "creado" ? "esperando"
        : guestInfo.state === "asistente" ? "confirmado"
        : guestInfo.state
      );
    } else {
      if (invitationID) {
        const newguest: GuestSubabasePayload = {
          invitation_id: invitationID,
          password: generateSimpleId(),
          phone_number: "",
          name: "",
          tier: "A",
          tag: "",
          table: null,
          state: "creado",
          last_action: "creado",
          notes: "",
          meal: null,
          companion_id: null,
          ticket: true,
          has_companion: false,
          last_action_by: "guest",
          created_at: new Date().toISOString(),
          last_update_date: new Date().toISOString(),
          side: null,
          type: null,
          invitation_sent_at: null,
          reminder_count: 0,
          last_reminder_at: null,
          special_needs: null,
          // id se genera en supabase → NO lo pones aquí
        };
        setOpenInvitation(true);
        setMainGuest(newguest);
        setLocalStatus("creado");
      }
    }
    // else {
    //   setOpenInvitation(true)
    // }
  }, []);

  const getUpdatedState = (state: string) => {
    if (state === "creado" || state === "esperando") return "confirmado";
    return state; // rechazado o confirmado no cambian
  };

  const getUpdatedStateRejected = (state: string) => {
    if (state === "creado" || state === "esperando") return "rechazado";
    return state; // rechazado o confirmado no cambian
  };

  const formatGuestForUpdateRejected = (guest: GuestSubabasePayload) => {
    const updatedState = getUpdatedStateRejected(guest.state);

    return {
      id: guest.id,
      name: guest.name,
      state: updatedState,
      last_action: updatedState,
      last_update_date: new Date().toISOString(),
      last_action_by: "guest" as const,
    };
  };

  const formatGuestForUpdate = (guest: GuestSubabasePayload) => {
    const updatedState = getUpdatedState(guest.state);

    return {
      id: guest.id,
      name: guest.name,
      state: updatedState,
      last_action: updatedState,
      last_update_date: new Date().toISOString(),
      last_action_by: "guest" as const,
    };
  };

  const onConfirmAssitence = async () => {
    // Si no hay mainGuest, no hacemos nada
    if (!mainGuest) return;

    // 1. Formatear invitado principal
    const mainGuestUpdate = formatGuestForUpdate(mainGuest);

    // 2. Formatear acompañantes SOLO si existen
    const companionsUpdate = Array.isArray(companions) ? companions.map((c) => formatGuestForUpdate(c)) : [];

    // 3. Combinar
    const allUpdates = [mainGuestUpdate, ...companionsUpdate];

    // 4. Guardar en Supabase
    const {  error } = await supabase.from("guests").upsert(allUpdates, { onConflict: "id" });

    if (error) {
      console.error("❌ Error al actualizar:", error);
      return;
    }

    // console.log("✅ Invitados actualizados:", data);
    setLocalStatus("confirmado");
    onClick()
    refreshGuest();
  };

  const changeAnswer = () => {
    if (openInvitation) {
      setLocalStatus("creado");
    } else {
      setLocalStatus("esperando");
      setMainGuest((prev) => ({ ...prev!, state: "esperando" }));
      if (companions && companions.length > 0) {
        setCompanions((prev) => prev!.map((c) => ({ ...c, state: "esperando" })));
      }
    }
  };

  const onInsertGuests = async () => {
    if (!mainGuest) return;

    if (!mainGuest.name || mainGuest.name === "") {
      messageApi.error("Agrega tu nombre por favor");
      return;
    }

    // 🔎 Filtrar companions sin nombre
    const validCompanions = Array.isArray(companions) ? companions.filter((c) => c.name && c.name.trim() !== "") : [];

    const hasCompanions = validCompanions.length > 0;

    // Invitación pública (candado abierto en el editor): se da de alta por el
    // backend, que valida que de verdad sea pública (como los Pops:
    // POST /api/invitations/:id/confirmacion-publica). Si la ruta todavía no
    // existe (backend sin publicar) o no responde, sigue el guardado directo
    // de antes, para que las invitaciones abiertas no dejen de confirmar.
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_IATTEND_API_URL}/invitations/${invitationID}/confirmacion-publica`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: mainGuest.name.trim(), acompanantes: validCompanions.map((c) => (c.name ?? "").trim()) }),
      });
      if (res.status !== 404) {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          messageApi.error(data?.msg ?? "No se pudo guardar tu respuesta");
          return;
        }
        if (data.invitado?.invitation_id && data.invitado?.password) {
          localStorage.setItem(data.invitado.invitation_id, data.invitado.password);
        }
        setLocalStatus("confirmado");
        return;
      }
    } catch {
      // Sin respuesta del backend: guardado directo (abajo).
    }

    // 1. Preparar mainGuest
    const formattedMainGuest = {
      ...mainGuest,
      state: "confirmado",
      last_action: "creado",
      has_companion: hasCompanions,
    };

    // 2. Insertar mainGuest
    const { data: mainInserted, error: mainError } = await supabase.from("guests").insert([formattedMainGuest]).select();

    if (mainError) {
      console.error("❌ Error insertando mainGuest:", mainError);
      return;
    }

    const mainGuestID = mainInserted?.[0]?.id;

    localStorage.setItem(mainInserted?.[0]?.invitation_id, mainInserted?.[0]?.password);

    if (!mainGuestID) {
      console.error("❌ No se recibió ID del mainGuest desde Supabase");
      return;
    }

    // console.log("🟢 Main guest creado con ID:", mainGuestID);

    // 3. Si NO hay companions válidos, terminamos
    if (!hasCompanions) {
      setLocalStatus("confirmado");
      return;
    }

    // 4. Preparar companions válidos
    const formattedCompanions = validCompanions.map((c) => ({
      ...c,
      companion_id: mainGuestID,
      state: "confirmado",
      last_action: "creado",
    }));

    // 5. Insertar companions válidos
    const { error: companionsError } = await supabase.from("guests").insert(formattedCompanions).select();

    if (companionsError) {
      console.error("❌ Error insertando companions:", companionsError);
      return;
    }

    // console.log("🟢 Companions creados:", companionsInserted);

    // 6. Actualizar UI
    setLocalStatus("confirmado");
  };

  return (
    <>
      {contextHolder}

      {localStatus === "creado" && (
        <div className={styles.confirm_container}>
          <span className={styles.confirm_label}>{ui.confirm.open_hi}</span>

          <span className={styles.confirm_label}>
            <b>{ui.confirm.open_add_name}</b>
          </span>

          <div className={styles.inputs_cont}>
            <Input
              value={mainGuest?.name ?? ""}
              onChange={(e) => setMainGuest((prev) => ({ ...prev!, name: e.target.value }))}
              className={styles.confirm_input}
              placeholder="Tu nombre"
              style={{
                color: accent,
                borderColor: `${accent}20`,
              }}
            />

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
              <span style={{ width: "auto" }} className={styles.confirm_label}>
                <b>{ui.confirm.add_companion}</b>
              </span>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Button
                  style={{ backgroundColor: secondary }}
                  onClick={removeCompanion}
                  icon={<FiMinus style={{ color: accent }} />}
                ></Button>
                <Button style={{ backgroundColor: accent }} onClick={addCompanion} icon={<IoMdAdd style={{ color: primary }} />}></Button>
              </div>
            </div>
            {companions?.map((c, index) => (
              <div
                key={index}
                style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "-6px" }}
              >
                <Input
                  onChange={(e) =>
                    setCompanions((prev) => (prev ? prev.map((c, i) => (i === index ? { ...c, name: e.target.value } : c)) : prev))
                  }
                  placeholder={`Acompañante de ${mainGuest?.name}`}
                  className={styles.confirm_input}
                  value={c.name ?? ""}
                  style={{
                    color: accent,
                    borderColor: `${accent}20`,
                  }}
                />
              </div>
            ))}

            {companions?.find((comp) => comp.name === "" || comp.name === undefined || comp.name === null) && (
              <span className={styles.confirm_label_tip}>{ui.confirm.dont_forget}</span>
            )}
          </div>

          <div className={styles.buttons_container}>
            <Button
              onClick={onInsertGuests}
              style={{
                color: boton?.texto ?? primary,
                background: boton?.fondo ?? accent,
                ...(boton?.bordeLinea ? { border: boton.bordeLinea } : boton?.borde ? { border: `1px solid ${boton.borde}` } : {}),
                ...(boton?.sombra ? { boxShadow: boton.sombra } : {}),
                ...(boton?.blur ? { backdropFilter: boton.blur, WebkitBackdropFilter: boton.blur } : {}),
                letterSpacing: "2px",
                borderRadius: boton?.radio != null ? `${boton.radio}px` : "16px",
                minHeight: "52px",
                width: "100%",
                fontSize: "16px",
              }}
            >
              {ui?.confirm.cta}
            </Button>
          </div>
        </div>
      )}

      {localStatus === "esperando" && (
        <div className={styles.confirm_container}>
          <span className={styles.confirm_label}>
            {ui.confirm.closed_hi} <b>{mainGuest?.name}</b>, {ui.confirm.closed_happy}.
          </span>
          {companions && (
            <span className={styles.confirm_label}>
              {ui.confirm.closed_invitation}{" "}
              <b>
                {companions?.length} {ui.confirm.closed_companion}.
              </b>
            </span>
          )}

          {companions && (
            <span className={styles.confirm_label}>
              <b>{ui.confirm.closed_notgoing}.</b>
            </span>
          )}

          <div className={styles.inputs_cont}>
            <Input
              value={mainGuest?.name ?? ""}
              onChange={(e) => setMainGuest((prev) => ({ ...prev!, name: e.target.value }))}
              className={styles.confirm_input}
              placeholder="Tu nombre"
              style={{
                color: accent,
                borderColor: `${accent}20`,
              }}
            />
            {companions?.map((c, index) => (
              <div key={index} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                <div key={index} style={{ position: "relative", width: "100%" }}>
                  <Input
                    onChange={(e) =>
                      setCompanions((prev) => (prev ? prev.map((c, i) => (i === index ? { ...c, name: e.target.value } : c)) : prev))
                    }
                    placeholder={`Acompañante de ${mainGuest?.name}`}
                    className={styles.confirm_input}
                    value={c.name ?? ""}
                    style={{
                      color: accent,
                      borderColor: `${accent}20`,
                    }}
                  />
                  {c.state === "confirmado" && (
                    <div style={{ backgroundColor: accent, color: primary }} className={styles.confirm_tag}>
                      {ui.confirm.confirmed}
                    </div>
                  )}

                  {c.state === "rechazado" && (
                    <div style={{ backgroundColor: secondary, color: accent, borderColor: "transparent" }} className={styles.confirm_tag}>
                      {ui.confirm.not_going}
                    </div>
                  )}
                </div>
                {c.state == "rechazado" ? (
                  <Button
                    onClick={() =>
                      setCompanions((prev) => (prev ? prev.map((c, i) => (i === index ? { ...c, state: "esperando" } : c)) : prev))
                    }
                  >
                    Editar
                  </Button>
                ) : (
                  c.state !== "confirmado" && (
                    <Button
                      style={{ height: "38px" }}
                      onClick={() =>
                        setCompanions((prev) => (prev ? prev.map((c, i) => (i === index ? { ...c, state: "rechazado" } : c)) : prev))
                      }
                    >
                      <IoClose />
                    </Button>
                  )
                )}
              </div>
            ))}

            {companions?.find((comp) => comp.name === "" || comp.name === undefined || comp.name === null) && (
              <span className={styles.confirm_label_tip}>{ui.confirm.dont_forget}</span>
            )}
          </div>

          <div className={styles.buttons_container}>
            <Button
              onClick={onConfirmAssitence}
              style={{
                color: boton?.texto ?? primary,
                background: boton?.fondo ?? accent,
                ...(boton?.bordeLinea ? { border: boton.bordeLinea } : boton?.borde ? { border: `1px solid ${boton.borde}` } : {}),
                ...(boton?.sombra ? { boxShadow: boton.sombra } : {}),
                ...(boton?.blur ? { backdropFilter: boton.blur, WebkitBackdropFilter: boton.blur } : {}),
                letterSpacing: "2px",
                borderRadius: boton?.radio != null ? `${boton.radio}px` : "16px",
                minHeight: "52px",
                width: "100%",
                fontSize: "16px",
              }}
            >
              {ui?.confirm.cta}
            </Button>

            <Button
              onClick={rejectInvitation}
              style={{
                border: `1px solid  ${accent}`,
                color: accent,
                borderRadius: "16px",
                backgroundColor: "transparent",
                minHeight: "52px",
                width: "100%",
                fontSize: "16px",
              }}
            >
              {ui?.confirm.decline}
            </Button>
          </div>
        </div>
      )}

      {localStatus === "confirmado" && (
        <div className={styles.confirm_cont}>
          <div className={styles.icon_cont}>
            <FaRegCalendarCheck size={50} style={{ color: accent }} />
          </div>

          <span
            className={styles.confirm_label}
            style={{
              color: accent,
              maxWidth: "80%",
            }}
          >
            {ui.confirm.confirmedMsgBold}
          </span>

          <div
            style={{
              width: "50%",
              height: "2px",
              borderRadius: "5px",
              backgroundColor: secondary,
            }}
          />

          <span
            className={styles.confirm_label}
            style={{
              color: accent,
            }}
          >
            {ui?.confirm.addToCalendar}
          </span>
          {invitation && (
            <AddToCalendarButton
              name={invitation?.cover?.title?.text?.value ?? ""}
              options={["Google", "Apple", "Outlook.com"]}
              // startDate={formatISODate(invitation.cover.date)}
              startDate={toYYYYMMDD(invitation?.cover?.date?.value)}
              timeZone="America/Los_Angeles"
            ></AddToCalendarButton>
          )}

          {!openInvitation && (
            <Button
              onClick={changeAnswer}
              style={{
                background: "transparent",
                minHeight: "52px",
                width: "100%",
                fontSize: "16px",
                borderRadius: "16px",
                maxWidth: "80%",
                border: `1px solid  ${accent}`,
                color: accent,
              }}
            >
              {ui?.confirm.changeAnswer}
            </Button>
          )}
        </div>
      )}

      {localStatus == "rechazado" && (
        <div className={styles.confirm_cont}>
          <div className={styles.icon_cont}>
            <FaRegCalendarXmark size={50} style={{ color: accent }} />
          </div>

          <span
            className={styles.confirm_label}
            style={{
              color: accent,
            }}
          >
            {ui?.confirm.declinedMsg}
          </span>
          <Button
            onClick={changeAnswer}
            style={{
              background: "transparent",
              minHeight: "52px",
              width: "100%",
              fontSize: "16px",
              borderRadius: "16px",
              maxWidth: "80%",
              border: `1px solid  ${accent}`,
              color: accent,
            }}
          >
            {ui?.confirm.changeAnswer}
          </Button>
        </div>
      )}
    </>
  );
}
