import { HttpClient } from './httpClient';
import { City } from '../domain/types';
import { ValidationError } from '../errors';

// Raw shape from the Open-Meteo geocoding API (snake_case).
interface RawGeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  timezone?: string;
  population?: number;
}

interface RawGeocodingResponse {
  results?: RawGeocodingResult[];
}

export interface CitySuggestionOptions {
  // Max number of results (Open-Meteo allows 1-100).
  limit?: number;
  // ISO-639-1 language code for localised names.
  language?: string;
}

// Resolves a search string to candidate cities via Open-Meteo geocoding and
// maps the response onto the domain City model.
export class GeocodingService {
  constructor(
    private readonly http: HttpClient,
    private readonly baseUrl: string,
  ) {}

  async suggestCities(
    query: string,
    options: CitySuggestionOptions = {},
  ): Promise<City[]> {
    const term = query.trim();
    if (term.length === 0) {
      throw new ValidationError('Search query must not be empty.');
    }

    const limit = clamp(options.limit ?? 10, 1, 100);
    const language = options.language ?? 'en';

    const url =
      `${this.baseUrl}/search?name=${encodeURIComponent(term)}` +
      `&count=${limit}&language=${encodeURIComponent(language)}&format=json`;

    const data = await this.http.getJson<RawGeocodingResponse>(url);

    // Open-Meteo drops the `results` key entirely when nothing matches.
    return (data.results ?? []).map(toCity);
  }
}

function toCity(raw: RawGeocodingResult): City {
  return {
    id: raw.id,
    name: raw.name,
    country: raw.country,
    countryCode: raw.country_code,
    region: raw.admin1,
    latitude: raw.latitude,
    longitude: raw.longitude,
    elevation: raw.elevation,
    timezone: raw.timezone,
    population: raw.population,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
