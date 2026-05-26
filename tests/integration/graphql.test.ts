import request from 'supertest';
import type { Express } from 'express';
import { buildApp } from '../../src/app';
import { loadConfig } from '../../src/config';
import { AppContext } from '../../src/context';
import { City, WeatherForecast } from '../../src/domain/types';
import { GeocodingService } from '../../src/services/geocodingService';
import { WeatherService } from '../../src/services/weatherService';

// End-to-end-ish: drives the real schema/resolvers over HTTP with Supertest,
// stubbing the Open-Meteo services so the suite is deterministic and offline.

const BERLIN: City = {
  id: 2950159,
  name: 'Berlin',
  country: 'Germany',
  countryCode: 'DE',
  region: 'Land Berlin',
  latitude: 52.52,
  longitude: 13.41,
  timezone: 'Europe/Berlin',
  population: 3426354,
};

const SNOWY_FORECAST: WeatherForecast = {
  latitude: 52.52,
  longitude: 13.41,
  timezone: 'Europe/Berlin',
  days: [
    {
      date: '2026-01-01',
      weatherCode: 75,
      weatherDescription: 'Heavy snowfall',
      temperatureMaxC: -5,
      temperatureMinC: -11,
      precipitationMm: 0,
      snowfallCm: 14,
      windSpeedMaxKph: 12,
    },
  ],
};

// Build an app whose context uses stubbed service methods.
async function buildTestApp(
  overrides: {
    suggestCities?: GeocodingService['suggestCities'];
    getForecast?: WeatherService['getForecast'];
  } = {},
): Promise<{ app: Express; stop: () => Promise<void> }> {
  const context: AppContext = {
    geocodingService: {
      suggestCities: overrides.suggestCities ?? (async () => [BERLIN]),
    } as unknown as GeocodingService,
    weatherService: {
      getForecast: overrides.getForecast ?? (async () => SNOWY_FORECAST),
    } as unknown as WeatherService,
  };

  const { app, apollo } = await buildApp(loadConfig({}), context);
  return { app, stop: () => apollo.stop() };
}

function gql(app: Express, query: string, variables?: Record<string, unknown>) {
  return request(app).post('/graphql').send({ query, variables });
}

describe('GraphQL API (integration)', () => {
  it('serves a health check', async () => {
    const { app, stop } = await buildTestApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    await stop();
  });

  it('returns city suggestions', async () => {
    const { app, stop } = await buildTestApp();
    const res = await gql(
      app,
      `query ($q: String!) {
        citySuggestions(query: $q) { id name country latitude longitude }
      }`,
      { q: 'Berlin' },
    );

    expect(res.status).toBe(200);
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.citySuggestions).toEqual([
      {
        id: '2950159',
        name: 'Berlin',
        country: 'Germany',
        latitude: 52.52,
        longitude: 13.41,
      },
    ]);
    await stop();
  });

  it('traverses city -> forecast -> activityRanking in one query', async () => {
    const { app, stop } = await buildTestApp();
    const res = await gql(
      app,
      `query ($q: String!) {
        citySuggestions(query: $q) {
          name
          forecast(days: 1) {
            timezone
            days { weatherDescription temperatureMaxC }
            activityRanking { activity score reason }
          }
        }
      }`,
      { q: 'Berlin' },
    );

    expect(res.body.errors).toBeUndefined();
    const city = res.body.data.citySuggestions[0];
    expect(city.forecast.timezone).toBe('Europe/Berlin');
    expect(city.forecast.days[0].weatherDescription).toBe('Heavy snowfall');

    const ranking = city.forecast.activityRanking;
    expect(ranking).toHaveLength(4);
    // Snowy + cold => skiing should rank first.
    expect(ranking[0].activity).toBe('SKIING');
    for (let i = 1; i < ranking.length; i++) {
      expect(ranking[i - 1].score).toBeGreaterThanOrEqual(ranking[i].score);
    }
    await stop();
  });

  it('resolves forecastForCity convenience query', async () => {
    const { app, stop } = await buildTestApp();
    const res = await gql(
      app,
      `query { forecastForCity(query: "Berlin", days: 1) { latitude days { date } } }`,
    );
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.forecastForCity.latitude).toBe(52.52);
    await stop();
  });

  it('returns null from forecastForCity when no city matches', async () => {
    const { app, stop } = await buildTestApp({ suggestCities: async () => [] });
    const res = await gql(
      app,
      `query { forecastForCity(query: "zzzz") { latitude } }`,
    );
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.forecastForCity).toBeNull();
    await stop();
  });

  it('surfaces upstream failures as a GraphQL error with a stable code', async () => {
    const { UpstreamServiceError } = await import('../../src/errors');
    const { app, stop } = await buildTestApp({
      suggestCities: async () => {
        throw new UpstreamServiceError('Open-Meteo Geocoding', 'boom');
      },
    });

    const res = await gql(
      app,
      `query { citySuggestions(query: "Berlin") { id } }`,
    );
    expect(res.body.data?.citySuggestions ?? null).toBeNull();
    expect(res.body.errors[0].extensions.code).toBe('UPSTREAM_SERVICE_ERROR');
    await stop();
  });
});
