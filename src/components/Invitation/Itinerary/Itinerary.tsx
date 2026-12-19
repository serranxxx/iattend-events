import { InvitationUIBundle, NewInvitation } from "@/types/new_invitation";
import { ELEMENTOS_SOBRE_TEXTURA, ModuleBackdrop, hasModuleBg, moduleBoxExtras } from "../ModuleBackdrop";
import React, { forwardRef } from "react";
import { EditableText } from "../EditableText";
import styles from "./itinerary.module.css";
import Card from "./Card/Card";
import OpenCard from "./OpenCard/OpenCard";
import { Button } from "antd";
import { Navigation as FaDiamondTurnRight } from 'lucide-react';
import ItineraryWeb from "./ItineraryWeb/ItineraryWeb";
import { useIsSplitLayout } from "../layout/InvitationLayout";
import { WebSection } from "../layout/WebSection";
import web from "../layout/web-section.module.css";

type quoteProps = {
  dev: boolean;
  invitation: NewInvitation;
  ui: InvitationUIBundle;
  invitationID: string | undefined;
  // Modo edición (ver Invitation.tsx): fondo, separador y "+ Momento".
  editMode?: boolean;
  onFieldChange?: (_path: string, _value: unknown) => void;
  onFieldTool?: (_field: string, _rect: { x: number; y: number; w: number; h: number }, _section?: string) => void;
};

export const Itinerary = forwardRef<HTMLDivElement, quoteProps>(function Greeting({ ui, dev, invitation, invitationID, editMode = false, onFieldChange, onFieldTool }, ref) {
  const content = invitation.itinerary;
  const generals = invitation.generals;

  const primary = generals?.colors.primary ?? "#FFFFFF";
  const secondary = generals?.colors.secondary ?? "#FFFFFF";
  // Fondo del módulo: su color propio si lo tiene, si no el secundario del
  // tema. Solo para el fondo; botones y bordes siguen con el del tema.
  const moduleBg = content?.dynamic_background?.custom_color || secondary;
  const accent = generals?.colors.accent ?? "#FFFFFF";

  // "+ Momento" en el modo edición: agrega uno al final (mismos valores que
  // "Nuevo momento" del panel de Itinerario en el editor).
  const addMoment = () => onFieldChange?.("itinerary.object", [
    ...(content.object ?? []),
    {
      name: "Nuevo momento", time: "00:00 am", subtext: " ", address: null, moments: null, music: null,
      active: false, image: null, icon: null, id: Math.random().toString(36).slice(2, 11),
    },
  ]);

  const title = {
    font: invitation?.generals.fonts.titles?.typeFace ?? invitation?.generals.fonts.body?.typeFace,
    weight: invitation?.generals.fonts.titles?.weight === 0 ? 600 : (invitation?.generals.fonts.titles?.weight ?? 600),
    size: invitation?.generals.fonts.titles?.size === 0 ? 22 : (invitation?.generals.fonts.titles?.size ?? 22),
    opacity: invitation?.generals.fonts.titles?.opacity ?? 1,
    color: invitation?.generals.fonts.titles?.color === '#000000' ? accent : (invitation?.generals.fonts.titles?.color ?? accent)
  }

  const renderTextWithStrong = (text: string) => {
    const parts = text.split(/(\*[^*]+\*)/g);

    return parts.map((part, index) => {
      if (part.startsWith("*") && part.endsWith("*")) {
        return <strong key={index}>{part.slice(1, -1)}</strong>;
      }
      return <span key={index}>{part}</span>;
    });
  };

  // useEffect(() => {
  //   AOS.init({
  //     duration: 900,       // duración de las animaciones (en ms)
  //     once: true,          // si se anima solo la primera vez
  //     easing: 'ease-out',  // tipo de easing
  //   });
  // }, []);

  const hasContent = Boolean(content?.title?.trim()) || Boolean(content?.object?.length);
  const hasSeparator = Boolean(content?.dynamic_separator?.active);
  const isSplit = useIsSplitLayout();

  if (isSplit) {
    if (!content.active || !generals || !(hasContent || hasSeparator)) return null;
    const onBand = content?.dynamic_background?.active;
    return (
      <WebSection
        ref={ref}
        background={content.dynamic_background}
        secondary={moduleBg}
        maxWidth={960}
        separator={content.dynamic_separator}
        inverted={content.inverted}
        generals={generals}
      >
        {hasContent && (
          <div className={web.stack} style={{ gap: 48 }}>
            <ItineraryWeb
              invitation={invitation}
              ui={ui}
              dev={dev}
              textColor={onBand && content.inverted ? primary : accent}
              title={
                <span
                  className={web.title}
                  style={{
                    color: onBand ? (content.inverted ? primary : title.color) : title.color,
                    fontFamily: title.font ?? "Poppins", fontWeight: title.weight, opacity: title.opacity,
                  }}
                >
                  {renderTextWithStrong(content.title ?? "")}
                </span>
              }
            />
          </div>
        )}
      </WebSection>
    );
  }

  return (
    <>
      {content.active && generals && (hasContent || hasSeparator || editMode) ? (
        <>
        <div ref={ref} className="main_container"
          style={{
            position: "relative",
            backgroundColor: content?.dynamic_background?.active ? moduleBg : "transparent",
            // Sin `isolation`: los momentos quedan sobre la textura de la
            // invitación y el fondo y el título del bloque debajo
            // (ELEMENTOS_SOBRE_TEXTURA). Imagen y textura propias: ModuleBackdrop z 0.
            // Relleno arriba / abajo propio del bloque (dynamic_background.padding_y).
            ...moduleBoxExtras(content?.dynamic_background),
            borderRadius: content?.dynamic_background?.border_radius,
            width: hasModuleBg(content?.dynamic_background) ? `${content.dynamic_background.width}%` : '100%',
            boxShadow: hasModuleBg(content?.dynamic_background) ? content.dynamic_background.shadow ? '0px 0px 12px rgba(0,0,0,0.4)' : '0px 0px 0px rgba(0,0,0,0)' : '0px 0px 0px rgba(0,0,0,0)',
            minWidth: hasContent ? '85%' : undefined,
            padding: hasContent ? undefined : 0,
          }}>
          <ModuleBackdrop bg={content?.dynamic_background} path="itinerary.dynamic_background.frames" z={0} />

          {(hasContent || editMode) && (
          <div className="g_module_info_container" style={{ position: "relative" }}>
            <EditableText
              path="itinerary.title"
              value={content.title ?? ""}
              editMode={editMode}
              onFieldChange={onFieldChange}
              multiline
              render={renderTextWithStrong}
              placeholder="Título"
              className="g_module_title"
              style={{
                color: content?.dynamic_background?.active ? (content.inverted ? primary : title.color) : title.color,
                display: "inline-block", whiteSpace: "pre-line",
                fontFamily: title.font ?? "Poppins",
                fontSize: title.size, fontWeight: title.weight, opacity: title.opacity
              }}
            />
            <div
              // data-aos={!dev && generals.texture == null ? "fade-right" : undefined}
              className={styles.itinerary_cards_container}
              style={ELEMENTOS_SOBRE_TEXTURA}
            >
              {
                invitationID === "80d0c716-86e4-4c90-9e6d-9133d970d769"
                  ? <div className={styles.extra_card} style={{ backgroundColor: secondary }}>
                    <OpenCard dev={dev} invitation={invitation} item={invitation.itinerary.object[0]} />
                    <Button
                      href={invitation.itinerary.object[0].address?.url ?? ""}
                      target="_blank"
                      rel="noopener noreferrer"
                      icon={<FaDiamondTurnRight size={14} />}
                      style={{
                        background: '#FFFFFF80',
                        backdropFilter: 'blur(10px)',
                        color: primary,
                        position: 'absolute', top: '24px', right: '24px'
                      }}
                    >
                      {ui?.buttons.directions}
                    </Button>
                  </div>
                  : <Card ui={ui} invitation={invitation} dev={dev} editMode={editMode} onAddMoment={addMoment} onFieldChange={onFieldChange} onFieldTool={onFieldTool} />
              }

            </div>
          </div>
          )}
        </div>
        </>
      ) : (
        <></>
      )}
    </>
  );
});
