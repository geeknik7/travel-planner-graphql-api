import { HttpClient } from './httpClient';
import { DailyForecast, WeatherForecast } from '../domain/types';
import { describeWeatherCode } from '../domain/weatherCodes';
import { ValidationError } from '../errors';

// Daily fields we ask Open-Meteo for.
const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'snowfall_sum',
  'wind_speed_10m_max',
] as const;

// Raw forecast payload. Note `daily` is column-oriented: parallel arrays
// indexed by day rather than a list of day objects.
interface RawForecastResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    snowfall_sum: number[];
    wind_speed_10m_max: number[];
  };
}

export interface ForecastOptions {
  // Number of forecast days (Open-Meteo supports 1-16). Default 7.
  days?: number;
}

// Fetches forecasts and flips the column-oriented `daily` arrays into a
// row-per-day list that's nicer to work with downstream.
export class WeatherService {
  constructor(
    private readonly http: HttpClient,
    private readonly baseUrl: string,
  ) {}

  async getForecast(
    latitude: number,
    longitude: number,
    options: ForecastOptions = {},
  ): Promise<WeatherForecast> {
    if (!isValidLatitude(latitude) || !isValidLongitude(longitude)) {
      throw new ValidationError(
        'Latitude must be between -90 and 90 and longitude between -180 and 180.',
      );
    }

    const days = clamp(options.days ?? 7, 1, 16);

    const url =
      `${this.baseUrl}/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&daily=${DAILY_FIELDS.join(',')}&windspeed_unit=kmh&timezone=auto` +
      `&forecast_days=${days}`;

    const data = await this.http.getJson<RawForecastResponse>(url);

    return {
      latitude: data.latitude,
      longitude: data.longitude,
      timezone: data.timezone,
      days: toDailyForecasts(data),
    };
  }
}

function toDailyForecasts(data: RawForecastResponse): DailyForecast[] {
  const daily = data.daily;
  if (!daily) return [];

  return daily.time.map((date, i) => {
    const weatherCode = daily.weather_code[i];
    return {
      date,
      weatherCode,
      weatherDescription: describeWeatherCode(weatherCode),
      temperatureMaxC: daily.temperature_2m_max[i],
      temperatureMinC: daily.temperature_2m_min[i],
      precipitationMm: daily.precipitation_sum[i],
      snowfallCm: daily.snowfall_sum[i],
      windSpeedMaxKph: daily.wind_speed_10m_max[i],
    };
  });
}

function isValidLatitude(lat: number): boolean {
  return Number.isFinite(lat) && lat >= -90 && lat <= 90;
}

function isValidLongitude(lon: number): boolean {
  return Number.isFinite(lon) && lon >= -180 && lon <= 180;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
