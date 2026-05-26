import { AppConfig } from './config';
import { FetchHttpClient } from './services/httpClient';
import { GeocodingService } from './services/geocodingService';
import { WeatherService } from './services/weatherService';

// The GraphQL context - basically a tiny service container passed to every
// resolver. Built from config instead of module-level singletons so tests can
// inject stubbed services.
export interface AppContext {
  geocodingService: GeocodingService;
  weatherService: WeatherService;
}

export function createContext(config: AppConfig): AppContext {
  const geocodingHttp = new FetchHttpClient(
    'Open-Meteo Geocoding',
    config.httpTimeoutMs,
  );
  const weatherHttp = new FetchHttpClient(
    'Open-Meteo Forecast',
    config.httpTimeoutMs,
  );

  return {
    geocodingService: new GeocodingService(
      geocodingHttp,
      config.geocodingBaseUrl,
    ),
    weatherService: new WeatherService(weatherHttp, config.forecastBaseUrl),
  };
}
