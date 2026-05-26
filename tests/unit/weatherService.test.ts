import { WeatherService } from '../../src/services/weatherService';
import { HttpClient } from '../../src/services/httpClient';
import { ValidationError } from '../../src/errors';

function fakeClient(payload: unknown): { client: HttpClient; lastUrl: () => string } {
  let captured = '';
  const client: HttpClient = {
    getJson: async <T>(url: string): Promise<T> => {
      captured = url;
      return payload as T;
    },
  };
  return { client, lastUrl: () => captured };
}

const BASE = 'https://forecast.example/v1';

const SAMPLE = {
  latitude: 52.52,
  longitude: 13.41,
  timezone: 'Europe/Berlin',
  daily: {
    time: ['2026-01-01', '2026-01-02'],
    weather_code: [3, 71],
    temperature_2m_max: [4.5, -2.1],
    temperature_2m_min: [-1.0, -6.3],
    precipitation_sum: [0.0, 1.2],
    snowfall_sum: [0.0, 3.4],
    wind_speed_10m_max: [18.0, 22.5],
  },
};

describe('WeatherService', () => {
  it('reshapes column-oriented daily arrays into row-oriented forecasts', async () => {
    const { client } = fakeClient(SAMPLE);
    const service = new WeatherService(client, BASE);

    const forecast = await service.getForecast(52.52, 13.41);

    expect(forecast.timezone).toBe('Europe/Berlin');
    expect(forecast.days).toHaveLength(2);
    expect(forecast.days[0]).toEqual({
      date: '2026-01-01',
      weatherCode: 3,
      weatherDescription: 'Overcast',
      temperatureMaxC: 4.5,
      temperatureMinC: -1.0,
      precipitationMm: 0.0,
      snowfallCm: 0.0,
      windSpeedMaxKph: 18.0,
    });
    expect(forecast.days[1].weatherDescription).toBe('Slight snowfall');
  });

  it('returns an empty days list when daily data is missing', async () => {
    const { client } = fakeClient({ latitude: 1, longitude: 2, timezone: 'UTC' });
    const service = new WeatherService(client, BASE);
    const forecast = await service.getForecast(1, 2);
    expect(forecast.days).toEqual([]);
  });

  it('clamps forecast days into the supported range', async () => {
    const { client, lastUrl } = fakeClient(SAMPLE);
    const service = new WeatherService(client, BASE);
    await service.getForecast(52.52, 13.41, { days: 99 });
    expect(lastUrl()).toContain('forecast_days=16');
  });

  it('rejects out-of-range coordinates', async () => {
    const { client } = fakeClient(SAMPLE);
    const service = new WeatherService(client, BASE);
    await expect(service.getForecast(120, 13.41)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.getForecast(52.52, 999)).rejects.toBeInstanceOf(ValidationError);
  });
});
