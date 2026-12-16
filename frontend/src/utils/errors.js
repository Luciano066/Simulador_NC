function summarizeRawError(raw, fallback) {
  const firstLine = raw.split(/\r?\n/, 1)[0].replace(/^Error:\s*/i, "").trim();
  if (!firstLine || /<!doctype|<html[\s>]/i.test(firstLine)) return fallback;
  if (firstLine.length <= 320) return firstLine;
  return `${firstLine.slice(0, 317)}…`;
}

export function toFriendlyErrorMessage(error, apiBaseUrl, fallback = "Não foi possível concluir a simulação.") {
  const raw = String(error?.message ?? error ?? "").trim();
  if (!raw) return fallback;

  if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
    return `Não foi possível conectar à API (${apiBaseUrl}). Verifique se o backend está rodando.`;
  }
  if (raw.includes("Forbidden parameters at r0") || raw.includes("Parametros proibidos em r0")) {
    return "Sem órbita real para os parâmetros escolhidos. Ajuste E, L ou r0.";
  }
  if (raw.includes("r0 deve ser > 2M")) {
    return "Raio inicial inválido. Use r0 > 2M para iniciar fora do horizonte.";
  }
  if (raw.includes("r_min deve ser > 2M")) {
    return "Intervalo inválido: r_min deve ser maior que 2M.";
  }
  if (raw.includes("r0 deve ser > r_+")) {
    return "Raio inicial inválido. Use r0 maior que o horizonte externo r+.";
  }
  if (raw.includes("r_min deve ser > r_+")) {
    return "Intervalo inválido: r_min deve ser maior que o horizonte externo r+.";
  }

  return summarizeRawError(raw, fallback);
}
