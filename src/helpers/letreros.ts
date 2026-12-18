// Letreros fijos de algunos estilos del catálogo (avisos, galería, paleta del
// dress code) en los idiomas que ofrece el editor (iattend-vite,
// languageFlags.js). Van aquí y no en el bundle de la UI (copy_bundles) para
// no tener que tocar la base ni volver a traducirlo.
type Letreros = {
  guia: string; // Avisos, "Guía del invitado": el organizador puede escribir el suyo (notices.guide_label)
  listos: string; // {a} de {b}
  verTodas: string;
  desenrollar: string;
  enrollar: string;
  abrirAlbum: string;
  cerrarAlbum: string;
  verHistoria: string;
  visteEn: string;
};

const LETREROS: Record<string, Letreros> = {
  es: {
    guia: "GUÍA DEL INVITADO", listos: "{a} de {b} listos",
    verTodas: "Toca para ver todas", desenrollar: "Toca para desenrollar", enrollar: "Desliza · toca para enrollar",
    abrirAlbum: "Toca para abrir el álbum", cerrarAlbum: "Desliza las páginas · toca para cerrar",
    verHistoria: "Ver historia", visteEn: "Viste en",
  },
  en: {
    guia: "GUEST GUIDE", listos: "{a} of {b} done",
    verTodas: "Tap to see them all", desenrollar: "Tap to unroll", enrollar: "Swipe · tap to roll up",
    abrirAlbum: "Tap to open the album", cerrarAlbum: "Swipe the pages · tap to close",
    verHistoria: "View story", visteEn: "Dress in",
  },
  fr: {
    guia: "GUIDE DE L’INVITÉ", listos: "{a} sur {b} prêts",
    verTodas: "Touchez pour tout voir", desenrollar: "Touchez pour dérouler", enrollar: "Glissez · touchez pour enrouler",
    abrirAlbum: "Touchez pour ouvrir l’album", cerrarAlbum: "Glissez les pages · touchez pour fermer",
    verHistoria: "Voir l’histoire", visteEn: "Tenue en",
  },
  pt: {
    guia: "GUIA DO CONVIDADO", listos: "{a} de {b} prontos",
    verTodas: "Toque para ver todas", desenrollar: "Toque para desenrolar", enrollar: "Deslize · toque para enrolar",
    abrirAlbum: "Toque para abrir o álbum", cerrarAlbum: "Deslize as páginas · toque para fechar",
    verHistoria: "Ver história", visteEn: "Vista-se em",
  },
  de: {
    guia: "GÄSTE-GUIDE", listos: "{a} von {b} erledigt",
    verTodas: "Tippen, um alle zu sehen", desenrollar: "Zum Ausrollen tippen", enrollar: "Wischen · tippen zum Einrollen",
    abrirAlbum: "Tippen, um das Album zu öffnen", cerrarAlbum: "Seiten wischen · tippen zum Schließen",
    verHistoria: "Story ansehen", visteEn: "Kleidung in",
  },
  it: {
    guia: "GUIDA DELL’INVITATO", listos: "{a} di {b} pronti",
    verTodas: "Tocca per vederle tutte", desenrollar: "Tocca per srotolare", enrollar: "Scorri · tocca per riavvolgere",
    abrirAlbum: "Tocca per aprire l’album", cerrarAlbum: "Scorri le pagine · tocca per chiudere",
    verHistoria: "Guarda la storia", visteEn: "Vestiti in",
  },
};

export const letreros = (lang?: string | null): Letreros =>
  LETREROS[(lang ?? "es").toLowerCase().split("-")[0]] ?? LETREROS.es;
