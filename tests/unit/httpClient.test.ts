import { FetchHttpClient } from '../../src/services/httpClient';
import { UpstreamServiceError } from '../../src/errors';

describe('FetchHttpClient', () => {
  it('parses a JSON body on a successful response', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const client = new FetchHttpClient('Test', 1000, fetchImpl as unknown as typeof fetch);
    await expect(client.getJson('https://x.example')).resolves.toEqual({ ok: true });
  });

  it('throws UpstreamServiceError carrying the status on non-2xx', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response('nope', { status: 503 }));
    const client = new FetchHttpClient('Test', 1000, fetchImpl as unknown as typeof fetch);

    await expect(client.getJson('https://x.example')).rejects.toMatchObject({
      name: 'UpstreamServiceError',
      service: 'Test',
    });
    await expect(client.getJson('https://x.example')).rejects.toThrow(/HTTP 503/);
  });

  it('wraps network failures in UpstreamServiceError', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const client = new FetchHttpClient('Test', 1000, fetchImpl as unknown as typeof fetch);
    await expect(client.getJson('https://x.example')).rejects.toBeInstanceOf(
      UpstreamServiceError,
    );
  });

  it('aborts and reports a timeout when the request takes too long', async () => {
    const fetchImpl = jest.fn(
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );
    const client = new FetchHttpClient('Test', 10, fetchImpl as unknown as typeof fetch);
    await expect(client.getJson('https://x.example')).rejects.toThrow(/timed out/);
  });
});
