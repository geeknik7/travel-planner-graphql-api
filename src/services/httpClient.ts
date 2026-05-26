import { UpstreamServiceError } from '../errors';

// Small wrapper around global fetch (Node 18+) that adds a timeout and turns
// any failure into a single UpstreamServiceError. Services depend on the
// HttpClient interface below, not on fetch, so they're easy to fake in tests.
export interface HttpClient {
  getJson<T>(url: string): Promise<T>;
}

export class FetchHttpClient implements HttpClient {
  constructor(
    private readonly serviceName: string,
    private readonly timeoutMs: number,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async getJson<T>(url: string): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      const reason =
        err instanceof Error && err.name === 'AbortError'
          ? `request timed out after ${this.timeoutMs}ms`
          : 'network error';
      throw new UpstreamServiceError(
        this.serviceName,
        `${this.serviceName} request failed: ${reason}`,
        err,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new UpstreamServiceError(
        this.serviceName,
        `${this.serviceName} responded with HTTP ${response.status}`,
      );
    }

    try {
      return (await response.json()) as T;
    } catch (err) {
      throw new UpstreamServiceError(
        this.serviceName,
        `${this.serviceName} returned a malformed JSON body`,
        err,
      );
    }
  }
}
