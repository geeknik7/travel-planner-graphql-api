import http from 'http';
import { loadConfig } from './config';
import { buildApp } from './app';

// Entry point: load config, build the app, bind the server. Separate from
// buildApp so the app stays testable without opening a port.
async function main(): Promise<void> {
  const config = loadConfig();
  const { app } = await buildApp(config);

  const server = http.createServer(app);
  server.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(
      `Travel Planner GraphQL API ready at http://localhost:${config.port}/graphql`,
    );
  });

  const shutdown = (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`\n${signal} received, shutting down gracefully...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal startup error:', err);
  process.exit(1);
});
