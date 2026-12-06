import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Recordatorios de WhatsApp cuya plantilla en Meta trae el botón como
  // https://www.iattend.events/wedding/{{1}}: el {{1}} ya incluye la etiqueta
  // (wedding/<name>?password=…) y el link quedaba /wedding/wedding/<name>.
  // Los mensajes ya enviados no se pueden corregir, así que se redirige aquí
  // (Next conserva el ?password=).
  async redirects() {
    return [
      {
        source: "/wedding/:label(wedding|xv|bap|kids|event|party)/:name",
        destination: "/:label/:name",
        permanent: false,
      },
      // La landing se mudó a iattend-next (iattend.mx): los links viejos a
      // iattend.events/about/* siguen funcionando.
      {
        source: "/",
        destination: "https://www.iattend.mx",
        permanent: false,
      },
      {
        source: "/about/:path*",
        destination: "https://www.iattend.mx/about/:path*",
        permanent: true,
      },
    ];
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    domains: [
      "firebasestorage.googleapis.com",
      "picsum.photos",
      "jblcqcxckefmydvtrxbi.supabase.co",
    ],
  },
};

export default nextConfig;
