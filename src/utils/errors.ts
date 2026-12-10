export function sanitizeClientError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : "Ocurrió un inconveniente temporal al procesar tu solicitud.";

  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();

  if (
    upper.includes("LIMIT: 0") ||
    upper.includes("LIMIT:0") ||
    upper.includes("FREE_TIER") ||
    upper.includes("NIVEL GRATUITO")
  ) {
    if (upper.includes("IMAGEN") || upper.includes("IMAGE")) {
      return "La generación de imágenes fotorrealistas no está disponible en el nivel gratuito actual. Puedes seguir usando Chat, Razonamiento, Búsqueda Web, Código, Estudio Vectorial SVG, Tareas y Preferencias.";
    }
    return "Esta función no está disponible en el nivel gratuito actual. Puedes continuar usando los demás motores de Fergo.";
  }

  if (
    upper.includes("503") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("OVERLOADED") ||
    upper.includes("HIGH DEMAND") ||
    upper.includes("SATURADO")
  ) {
    return "El servicio está saturado en este momento. Espera unos segundos y presiona Reintentar.";
  }

  if (
    upper.includes("429") ||
    upper.includes("RESOURCE_EXHAUSTED") ||
    upper.includes("TOO MANY REQUESTS") ||
    upper.includes("QUOTA") ||
    upper.includes("RATE_LIMIT") ||
    upper.includes("LÍMITE TEMPORAL")
  ) {
    return "El plan gratuito alcanzó su límite temporal de solicitudes. Espera unos segundos y presiona Reintentar.";
  }

  if (trimmed.startsWith("{") || trimmed.includes('"error":')) {
    return "Ocurrió un inconveniente temporal al procesar tu solicitud. Intenta de nuevo en unos segundos.";
  }

  return (
    trimmed ||
    "Ocurrió un inconveniente temporal al procesar tu solicitud. Intenta de nuevo en unos segundos."
  );
}
