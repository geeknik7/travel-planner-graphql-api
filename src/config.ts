// All env var reads live here so the rest of the app stays free of
// process.env lookups and tests can pass in their own config object.
export interface AppConfig {
  port: number;
  geocodingBaseUrl: string;
  forecastBaseUrl: string;
  httpTimeoutMs: number;
}

function numberFromEnv(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: numberFromEnv(env.PORT, 4000),
    geocodingBaseUrl:
      env.OPEN_METEO_GEOCODING_URL?.replace(/\/$/, '') ??
      'https://geocoding-api.open-meteo.com/v1',
    forecastBaseUrl:
      env.OPEN_METEO_FORECAST_URL?.replace(/\/$/, '') ??
      'https://api.open-meteo.com/v1',
    httpTimeoutMs: numberFromEnv(env.HTTP_TIMEOUT_MS, 8000),
  };
}
