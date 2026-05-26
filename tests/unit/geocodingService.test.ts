import { GeocodingService } from '../../src/services/geocodingService';
import { HttpClient } from '../../src/services/httpClient';
import { ValidationError } from '../../src/errors';

// Fake HttpClient: captures the requested URL and returns a canned payload.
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

const BASE = 'https://geo.example/v1';

describe('GeocodingService', () => {
  it('maps raw geocoding results into the City domain model', async () => {
    const { client } = fakeClient({
      results: [
        {
          id: 2950159,
          name: 'Berlin',
          latitude: 52.52437,
          longitude: 13.41053,
          elevation: 74,
          country: 'Germany',
          country_code: 'DE',
          admin1: 'Land Berlin',
          timezone: 'Europe/Berlin',
          population: 3426354,
        },
      ],
    });

    const service = new GeocodingService(client, BASE);
    const cities = await service.suggestCities('Berlin');

    expect(cities).toEqual([
      {
        id: 2950159,
        name: 'Berlin',
        country: 'Germany',
        countryCode: 'DE',
        region: 'Land Berlin',
        latitude: 52.52437,
        longitude: 13.41053,
        elevation: 74,
        timezone: 'Europe/Berlin',
        population: 3426354,
      },
    ]);
  });

  it('returns an empty array when the API omits the results field', async () => {
    const { client } = fakeClient({});
    const service = new GeocodingService(client, BASE);
    await expect(service.suggestCities('Nowhereville')).resolves.toEqual([]);
  });

  it('rejects empty / whitespace-only queries with a ValidationError', async () => {
    const { client } = fakeClient({});
    const service = new GeocodingService(client, BASE);
    await expect(service.suggestCities('   ')).rejects.toBeInstanceOf(ValidationError);
  });

  it('encodes the query and clamps the limit into the API URL', async () => {
    const { client, lastUrl } = fakeClient({ results: [] });
    const service = new GeocodingService(client, BASE);

    await service.suggestCities('São Paulo', { limit: 999 });

    const url = lastUrl();
    expect(url).toContain('name=S%C3%A3o%20Paulo');
    expect(url).toContain('count=100'); // clamped from 999 to max 100
  });
});
