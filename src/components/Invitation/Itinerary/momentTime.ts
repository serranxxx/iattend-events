import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(customParseFormat);

// La hora de un momento se guarda como "4:00 pm" (igual que el panel de
// Itinerario).
export const FORMATO_HORA = "h:mm a";
export const parseTime = (value: string | null | undefined) => {
  if (!value) return null;
  const d = dayjs(value.trim(), ["h:mm a", "h:mm A", "HH:mm"], true);
  return d.isValid() ? d : null;
};
