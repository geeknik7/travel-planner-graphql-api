// Schema modelled around the travel-planning domain, not the Open-Meteo wire
// format. `City.forecast` lets you grab a city and its weather in one query,
// and `WeatherForecast.activityRanking` sits next to the data it's derived
// from. Defaults on the args keep simple queries short.
export const typeDefs = /* GraphQL */ `
  """
  A geographic place returned by the city-suggestion (geocoding) service.
  """
  type City {
    "Stable Open-Meteo identifier for the place."
    id: ID!
    name: String!
    country: String
    countryCode: String
    "First-level administrative region (state/province), when available."
    region: String
    latitude: Float!
    longitude: Float!
    "Elevation in metres, when available."
    elevation: Float
    "IANA timezone identifier, e.g. \\"Europe/Berlin\\"."
    timezone: String
    population: Int

    "Weather forecast for this city. Convenience field for one-shot traversal."
    forecast(days: Int = 7): WeatherForecast!
  }

  "WMO weather interpretation codes, surfaced both raw and described."
  type DailyForecast {
    "ISO-8601 date, e.g. \\"2026-05-26\\"."
    date: String!
    weatherCode: Int!
    weatherDescription: String!
    temperatureMaxC: Float!
    temperatureMinC: Float!
    precipitationMm: Float!
    snowfallCm: Float!
    windSpeedMaxKph: Float!
  }

  type WeatherForecast {
    latitude: Float!
    longitude: Float!
    "IANA timezone the dates are expressed in."
    timezone: String!
    days: [DailyForecast!]!

    "Activities ranked by how well they suit this forecast, best first."
    activityRanking: [ActivityRanking!]!
  }

  "The set of activities the API can rank."
  enum Activity {
    SKIING
    SURFING
    INDOOR_SIGHTSEEING
    OUTDOOR_SIGHTSEEING
  }

  type ActivityRanking {
    activity: Activity!
    "Suitability score from 0 (poor) to 100 (excellent)."
    score: Int!
    "Human-readable explanation of the score."
    reason: String!
  }

  type Query {
    """
    Suggest cities from partial or complete user input.
    Returns an empty list when there are no matches.
    """
    citySuggestions(query: String!, limit: Int = 10, language: String = "en"): [City!]!

    "Weather forecast for an explicit coordinate pair."
    weatherForecast(latitude: Float!, longitude: Float!, days: Int = 7): WeatherForecast!

    """
    Convenience query: resolve the best-matching city for the query string and
    return its forecast in one call. Returns null if no city matches.
    """
    forecastForCity(query: String!, days: Int = 7): WeatherForecast
  }
`;
