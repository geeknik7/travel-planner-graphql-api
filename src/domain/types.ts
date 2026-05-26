// Domain models. Kept separate from the raw Open-Meteo response shapes so we
// can swap the data provider without touching resolvers or business logic.

// A place returned by the geocoding service.
export interface City {
  id: number;
  name: string;
  country?: string;
  countryCode?: string;
  // First-level administrative region, e.g. a state or province.
  region?: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  population?: number;
}

// One day of forecast, normalised into the units we want to expose.
export interface DailyForecast {
  // ISO-8601 date, e.g. "2026-05-26".
  date: string;
  weatherCode: number;
  weatherDescription: string;
  temperatureMaxC: number;
  temperatureMinC: number;
  precipitationMm: number;
  snowfallCm: number;
  windSpeedMaxKph: number;
}

// A multi-day forecast for a resolved location.
export interface WeatherForecast {
  latitude: number;
  longitude: number;
  timezone: string;
  days: DailyForecast[];
}

export type ActivityType =
  | 'SKIING'
  | 'SURFING'
  | 'INDOOR_SIGHTSEEING'
  | 'OUTDOOR_SIGHTSEEING';

export interface ActivityRanking {
  activity: ActivityType;
  score: number; // 0-100, higher = better match
  reason: string;
}
