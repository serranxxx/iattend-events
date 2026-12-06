import { NextRequest, NextResponse } from "next/server";

// Proxy del pronóstico de weatherapi.com: la llave vive solo en el servidor
// (WEATHER_API_KEY) y ya no viaja en el bundle del navegador. Lo usan
// WeatherWidget (itinerario de la invitación) y ClimaVidrio (side events / Pops).
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const lang = req.nextUrl.searchParams.get("lang");
  const key = process.env.WEATHER_API_KEY ?? process.env.NEXT_PUBLIC_WEATHER_API_KEY;

  if (!q || !key) {
    return NextResponse.json({ error: "sin ciudad o sin llave" }, { status: 400 });
  }

  const params = new URLSearchParams({ key, q, days: "10", aqi: "no", alerts: "no" });
  if (lang && /^[a-z]{2}(_[a-z]{2})?$/i.test(lang)) params.set("lang", lang);

  try {
    const res = await fetch(`https://api.weatherapi.com/v1/forecast.json?${params}`, {
      // El pronóstico cambia poco: una consulta por ciudad cada 30 min basta.
      next: { revalidate: 1800 },
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "sin respuesta del clima" }, { status: 502 });
  }
}
