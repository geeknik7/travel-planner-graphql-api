import { rankActivities } from '../../src/domain/activityRanking';
import { DailyForecast, WeatherForecast } from '../../src/domain/types';
import { describeWeatherCode } from '../../src/domain/weatherCodes';

// Build a forecast from partial day overrides so fixtures stay short.
function makeForecast(days: Partial<DailyForecast>[]): WeatherForecast {
  return {
    latitude: 0,
    longitude: 0,
    timezone: 'UTC',
    days: days.map((d, i) => ({
      date: `2026-01-0${i + 1}`,
      weatherCode: 0,
      weatherDescription: describeWeatherCode(d.weatherCode ?? 0),
      temperatureMaxC: 20,
      temperatureMinC: 10,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedMaxKph: 10,
      ...d,
    })),
  };
}

describe('rankActivities', () => {
  it('returns one ranking per activity, sorted by descending score', () => {
    const result = rankActivities(makeForecast([{}]));

    expect(result).toHaveLength(4);
    expect(new Set(result.map((r) => r.activity))).toEqual(
      new Set(['SKIING', 'SURFING', 'INDOOR_SIGHTSEEING', 'OUTDOOR_SIGHTSEEING']),
    );
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].score).toBeGreaterThanOrEqual(result[i].score);
    }
  });

  it('keeps every score within the 0-100 bounds', () => {
    const result = rankActivities(
      makeForecast([
        { temperatureMaxC: -20, snowfallCm: 50, weatherCode: 75 },
        { temperatureMaxC: 45, precipitationMm: 80, weatherCode: 65 },
      ]),
    );
    for (const r of result) {
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(100);
    }
  });

  it('ranks skiing top for cold, snowy weather', () => {
    const forecast = makeForecast([
      { temperatureMaxC: -6, temperatureMinC: -12, snowfallCm: 15, weatherCode: 75 },
      { temperatureMaxC: -4, temperatureMinC: -10, snowfallCm: 10, weatherCode: 73 },
    ]);

    const result = rankActivities(forecast);
    expect(result[0].activity).toBe('SKIING');
    expect(result[0].score).toBeGreaterThan(60);
  });

  it('ranks outdoor sightseeing top for mild, dry, calm weather', () => {
    const forecast = makeForecast([
      { temperatureMaxC: 22, temperatureMinC: 14, precipitationMm: 0, windSpeedMaxKph: 8, weatherCode: 0 },
      { temperatureMaxC: 21, temperatureMinC: 13, precipitationMm: 0, windSpeedMaxKph: 9, weatherCode: 1 },
    ]);

    const result = rankActivities(forecast);
    expect(result[0].activity).toBe('OUTDOOR_SIGHTSEEING');
  });

  it('favours indoor sightseeing over outdoor when it rains every day', () => {
    const forecast = makeForecast([
      { temperatureMaxC: 12, precipitationMm: 20, weatherCode: 65 },
      { temperatureMaxC: 11, precipitationMm: 18, weatherCode: 63 },
      { temperatureMaxC: 13, precipitationMm: 25, weatherCode: 82 },
    ]);

    const result = rankActivities(forecast);
    const indoor = result.find((r) => r.activity === 'INDOOR_SIGHTSEEING')!;
    const outdoor = result.find((r) => r.activity === 'OUTDOOR_SIGHTSEEING')!;
    expect(indoor.score).toBeGreaterThan(outdoor.score);
  });

  it('gives skiing a low score and a clear reason with no snow and warm temps', () => {
    const forecast = makeForecast([{ temperatureMaxC: 25, snowfallCm: 0, weatherCode: 0 }]);
    const skiing = rankActivities(forecast).find((r) => r.activity === 'SKIING')!;
    expect(skiing.score).toBeLessThan(20);
    expect(skiing.reason).toMatch(/no snowfall/i);
  });

  it('is deterministic: identical input yields identical output', () => {
    const forecast = makeForecast([
      { temperatureMaxC: 18, windSpeedMaxKph: 24, precipitationMm: 2, weatherCode: 2 },
    ]);
    expect(rankActivities(forecast)).toEqual(rankActivities(forecast));
  });
});
