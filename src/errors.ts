import { GraphQLError } from 'graphql';

// Thrown when an Open-Meteo call fails. A dedicated type lets resolvers map
// infrastructure failures to a clean GraphQL error without leaking details.
export class UpstreamServiceError extends Error {
  constructor(
    public readonly service: string,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'UpstreamServiceError';
  }
}

// Bad user input, e.g. an empty search term or out-of-range coordinates.
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

// Map our internal errors to GraphQLErrors with a stable extensions.code so
// clients can branch on failures.
export function toGraphQLError(error: unknown): GraphQLError {
  if (error instanceof ValidationError) {
    return new GraphQLError(error.message, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (error instanceof UpstreamServiceError) {
    return new GraphQLError(error.message, {
      extensions: { code: 'UPSTREAM_SERVICE_ERROR', service: error.service },
    });
  }
  if (error instanceof GraphQLError) {
    return error;
  }
  return new GraphQLError('Internal server error', {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}
