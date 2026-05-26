import express, { Express } from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { typeDefs } from './schema/typeDefs';
import { resolvers } from './resolvers';
import { AppContext, createContext } from './context';
import { AppConfig } from './config';

export interface BuiltApp {
  app: Express;
  apollo: ApolloServer<AppContext>;
}

// Builds and starts Apollo, mounts it on an Express app at /graphql, and
// returns without listening - the entry point owns the port, and tests can
// drive the app with Supertest. Pass `context` to inject stubbed services.
export async function buildApp(
  config: AppConfig,
  context?: AppContext,
): Promise<BuiltApp> {
  const apollo = new ApolloServer<AppContext>({ typeDefs, resolvers });
  await apollo.start();

  const resolvedContext = context ?? createContext(config);

  const app = express();
  app.disable('x-powered-by');

  // Liveness probe for health checks / orchestration.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(
    '/graphql',
    cors(),
    express.json(),
    expressMiddleware(apollo, {
      context: async () => resolvedContext,
    }),
  );

  return { app, apollo };
}
