import { AppContext } from '../context';
import { City, WeatherForecast } from '../domain/types';
import { rankActivities } from '../domain/activityRanking';
import { toGraphQLError } from '../errors';

// Resolvers stay thin: marshal args, delegate to a service or a domain
// function, map errors. No business logic or I/O wiring in here.

interface CitySuggestionsArgs {
  query: string;
  limit?: number;
  language?: string;
}

interface WeatherForecastArgs {
  latitude: number;
  longitude: number;
  days?: number;
}

interface ForecastForCityArgs {
  query: string;
  days?: number;
}

export const resolvers = {
  Query: {
    async citySuggestions(
      _parent: unknown,
      args: CitySuggestionsArgs,
      ctx: AppContext,
    ): Promise<City[]> {
      try {
        return await ctx.geocodingService.suggestCities(args.query, {
          limit: args.limit,
          language: args.language,
        });
      } catch (err) {
        throw toGraphQLError(err);
      }
    },

    async weatherForecast(
      _parent: unknown,
      args: WeatherForecastArgs,
      ctx: AppContext,
    ): Promise<WeatherForecast> {
      try {
        return await ctx.weatherService.getForecast(
          args.latitude,
          args.longitude,
          { days: args.days },
        );
      } catch (err) {
        throw toGraphQLError(err);
      }
    },

    async forecastForCity(
      _parent: unknown,
      args: ForecastForCityArgs,
      ctx: AppContext,
    ): Promise<WeatherForecast | null> {
      try {
        const [best] = await ctx.geocodingService.suggestCities(args.query, {
          limit: 1,
        });
        if (!best) return null;
        return await ctx.weatherService.getForecast(
          best.latitude,
          best.longitude,
          { days: args.days },
        );
      } catch (err) {
        throw toGraphQLError(err);
      }
    },
  },

  City: {
    // Only fetched if the client actually selects `forecast` on a city.
    async forecast(
      parent: City,
      args: { days?: number },
      ctx: AppContext,
    ): Promise<WeatherForecast> {
      try {
        return await ctx.weatherService.getForecast(
          parent.latitude,
          parent.longitude,
          { days: args.days },
        );
      } catch (err) {
        throw toGraphQLError(err);
      }
    },
  },

  WeatherForecast: {
    // Computed from the forecast we already have - no extra I/O.
    activityRanking(parent: WeatherForecast) {
      return rankActivities(parent);
    },
  },
};
