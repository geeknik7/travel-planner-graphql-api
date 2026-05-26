# Travel Planner GraphQL API

A GraphQL API for a travel-planning app. It lets a client:

1. Look up city suggestions from partial or complete text input.
2. Get a weather forecast for a chosen city (or any lat/long).
3. See activities ranked by how well they suit that forecast: skiing, surfing,
   indoor sightseeing, and outdoor sightseeing.

All geolocation and weather data comes from the free
[Open-Meteo](https://open-meteo.com/) APIs, so there's no API key to set up.

## Stack

- TypeScript on Node.js (18+, for built-in `fetch`)
- Apollo Server v4 mounted on Express
- Jest + ts-jest for tests, Supertest for the HTTP-level integration test

I went with Apollo + Express because it's well understood and plays nicely with
Supertest, and TypeScript because the data-to-API mapping is exactly the kind
of place types catch mistakes early.

## Running it

```bash
npm install
cp .env.example .env      # optional, the defaults work out of the box
npm run dev               # watch mode via tsx
# or
npm run build && npm start
```

Server comes up at `http://localhost:4000/graphql` (Apollo's sandbox loads in
the browser), with a `/health` endpoint for liveness checks.

Scripts:

```bash
npm run dev         # dev server, hot reload (tsx)
npm run build       # type-check + compile to dist/
npm start           # run compiled output
npm run typecheck   # tsc, no emit
npm test            # jest
```

## Example queries

Autocomplete-style city lookup:

```graphql
query {
  citySuggestions(query: "Berl", limit: 5) {
    id
    name
    country
    region
    latitude
    longitude
  }
}
```

City plus forecast plus ranking in one round trip. This is really the point of
modelling it as a graph rather than three separate REST calls:

```graphql
query {
  citySuggestions(query: "Chamonix", limit: 1) {
    name
    forecast(days: 5) {
      timezone
      days {
        date
        weatherDescription
        temperatureMaxC
        snowfallCm
      }
      activityRanking {
        activity
        score
        reason
      }
    }
  }
}
```

Forecast straight from coordinates:

```graphql
query {
  weatherForecast(latitude: 52.52, longitude: 13.41, days: 3) {
    days { date temperatureMaxC weatherDescription }
    activityRanking { activity score }
  }
}
```

And a shortcut that resolves the best-matching city and returns its forecast:

```graphql
query {
  forecastForCity(query: "Lisbon", days: 7) {
    activityRanking { activity score reason }
  }
}
```

## How it's put together

The code is split into layers that only depend downwards, which keeps each part
testable on its own:

```
app.ts / resolvers     HTTP + GraphQL wiring, thin resolvers
schema/                GraphQL SDL (the public contract)
domain/                pure logic + models, no I/O
  types.ts               City, WeatherForecast, ActivityRanking, ...
  activityRanking.ts     forecast -> ranked activities
  weatherCodes.ts        WMO code -> description / rain / snow
services/              the data layer that talks to Open-Meteo
  httpClient.ts          fetch wrapper: timeout + error normalisation
  geocodingService.ts    city lookup, maps raw -> domain
  weatherService.ts      forecast, reshapes raw -> domain
config.ts errors.ts context.ts   cross-cutting bits
```

A few things worth calling out:

The data shapes we expose don't mirror Open-Meteo's payloads. The services do
the translation (snake_case fields, the column-oriented `daily` arrays, etc.),
so if the provider ever changed or I added a second source, only the service
layer would move.

The ranking logic is pure. `activityRanking.ts` takes a forecast and returns
scored activities with no I/O at all. Each activity has its own scorer working
off an aggregated summary of the forecast window, so adding an activity or
changing the number of days doesn't disturb the others. That also makes it easy
to unit test.

Resolvers don't do much on purpose. They unpack arguments, call a service or a
domain function, and convert errors. No business rules or fetch calls leak into
them.

Services are handed to resolvers through the GraphQL context rather than
imported as singletons, so the integration tests can inject fakes and run the
whole HTTP pipeline offline.

`buildApp()` returns the app without calling `listen()`. `index.ts` owns the
port and graceful shutdown; tests drive the same `buildApp()` through Supertest.

Errors get their own classes in the data layer (`UpstreamServiceError`,
`ValidationError`) and are mapped to GraphQL errors with a stable
`extensions.code`
(`BAD_USER_INPUT`, `UPSTREAM_SERVICE_ERROR`, `INTERNAL_SERVER_ERROR`) so a
client can react to them without parsing message strings.

### About the activity scores

The scoring is deliberately simple and readable rather than data-driven. Each
scorer maps the forecast summary to a 0-100 score and a short reason:

- Skiing rewards snow accumulation and cold temperatures.
- Surfing likes a wind sweet spot around 25 kph and mild-to-warm air, and takes
  a hit when it's rainy.
- Outdoor sightseeing wants mild, dry, calm conditions.
- Indoor sightseeing is the fallback. It climbs when the outdoors gets
  unpleasant (heavy rain, hard cold, or real heat) and has a baseline so it's
  always on the table.

Ties break alphabetically so the output order is stable for tests.

## Tests

```bash
npm test
```

Unit tests cover the ranking logic, the two service mappers (with a fake HTTP
client so no network is involved), and the HTTP client's timeout/error
handling. The integration test (`tests/integration/graphql.test.ts`) runs the
real schema and resolvers over HTTP with Supertest and stubbed services, and
checks the graph traversal (city -> forecast -> ranking), the convenience
query, the no-match case, and that upstream failures surface as a GraphQL error
with the right code.

## What I left out, and why

Given the time box, I skipped:

- Caching. Geocoding and forecast responses are cacheable; the `HttpClient`
  seam is the obvious place to add a TTL cache later.
- Rate limiting and request batching. Fine to skip for a demo, but I'd want them
  in production.
- Any persistence or auth. This is purely a read-through to Open-Meteo, no DB.
- Runtime response validation. The services trust Open-Meteo's documented
  response shapes instead of validating with something like Zod.
- Real surf data. Surfing is approximated from wind and temperature rather than
  swell/marine data or coastline proximity.

The ranking weights are hand-tuned guesses, not validated against real
preference data, but they all live in one file and are easy to change.

## With more time

- Add caching behind `HttpClient` (per-endpoint TTL).
- Use DataLoader to batch/dedupe forecast lookups when many cities are queried
  at once.
- Validate upstream payloads at the service boundary (Zod) to be resilient to
  API changes.
- Pull in Open-Meteo's Marine API for proper surf scoring and elevation data
  for better skiing scores.
- Add logging, tracing, and metrics.
- Wire up CI to run typecheck + tests, plus ESLint/Prettier.
- Support hourly granularity and explicit date ranges.

## On AI assistance

I used an AI assistant while building this, which the brief asks about. It was
most useful for the mechanical parts: boilerplate config, the fetch wrapper, the
WMO code table, and test fixtures. I made the calls on the architecture, the
layering, the schema shape, the error strategy, and the ranking heuristics, and
I checked the generated data-layer code against the actual Open-Meteo responses
(field names, units, and the detail that the geocoding API omits `results`
entirely when there are no matches) and fixed it where it was wrong or too
generic. Keeping the business logic pure and provider-agnostic was partly so I
could verify and swap the generated pieces independently.

## Postman collection

There's a ready-to-import Postman collection at
[`travel-planner.postman_collection.json`](travel-planner.postman_collection.json).
It uses Postman's native GraphQL request mode and a `baseUrl` variable
(defaults to http://localhost:4000). Start the server with `npm run dev`, import
the file, and the requests cover the health check, all three queries, the graph
traversal, and the validation-error and no-match cases.

## Layout

```
src/
  index.ts                 entry point: config, server, shutdown
  app.ts                   buildApp(): Express + Apollo at /graphql
  config.ts                env parsing
  context.ts               service container (DI for resolvers)
  errors.ts                error classes + GraphQL mapping
  schema/typeDefs.ts       GraphQL SDL
  resolvers/index.ts       resolvers
  domain/                  models, WMO helpers + ranking logic
  services/                http client + Open-Meteo services
tests/
  unit/                    ranking, services, http client
  integration/             GraphQL over HTTP (Supertest)
```
