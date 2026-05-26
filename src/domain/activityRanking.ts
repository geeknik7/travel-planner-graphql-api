import {
  ActivityRanking,
  ActivityType,
  DailyForecast,
  WeatherForecast,
} from './types';
import { isRainy, isSnowy } from './weatherCodes';

// Activity scoring. Each scorer takes a summary of the forecast window and
// returns a 0-100 score plus a short reason string. The weights are heuristic
// and hand-tuned; keeping them pure means they're easy to test and adjust.

interface ForecastSummary {
  dayCount: number;
  avgTempMaxC: number;
  avgTempMinC: number;
  avgWindKph: number;
  totalSnowfallCm: number;
  totalPrecipitationMm: number;
  rainyDays: number;
  snowyDays: number;
  rainyFraction: number;
}

interface Score {
  score: number;
  reason: string;
}

function summarise(days: DailyForecast[]): ForecastSummary {
  const dayCount = days.length;
  const safeDiv = (n: number) => (dayCount === 0 ? 0 : n / dayCount);

  const sum = days.reduce(
    (acc, d) => {
      acc.tempMax += d.temperatureMaxC;
      acc.tempMin += d.temperatureMinC;
      acc.wind += d.windSpeedMaxKph;
      acc.snow += d.snowfallCm;
      acc.precip += d.precipitationMm;
      if (isRainy(d.weatherCode) || d.precipitationMm >= 1) acc.rainy += 1;
      if (isSnowy(d.weatherCode) || d.snowfallCm >= 1) acc.snowy += 1;
      return acc;
    },
    { tempMax: 0, tempMin: 0, wind: 0, snow: 0, precip: 0, rainy: 0, snowy: 0 },
  );

  return {
    dayCount,
    avgTempMaxC: safeDiv(sum.tempMax),
    avgTempMinC: safeDiv(sum.tempMin),
    avgWindKph: safeDiv(sum.wind),
    totalSnowfallCm: sum.snow,
    totalPrecipitationMm: sum.precip,
    rainyDays: sum.rainy,
    snowyDays: sum.snowy,
    rainyFraction: safeDiv(sum.rainy),
  };
}

function clampScore(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)));
}

// Skiing: wants snow on the ground and cold temps.
function scoreSkiing(s: ForecastSummary): Score {
  const snowScore = Math.min(60, s.totalSnowfallCm * 2); // caps ~30cm
  const coldScore = clampLinear(s.avgTempMaxC, 5, -5) * 40; // full marks at -5C
  const score = clampScore(snowScore + coldScore);

  let reason: string;
  if (score >= 60) {
    reason = `Good snow conditions: ~${round(s.totalSnowfallCm)}cm snowfall with cold highs around ${round(s.avgTempMaxC)}°C.`;
  } else if (s.totalSnowfallCm > 0) {
    reason = `Some snow (~${round(s.totalSnowfallCm)}cm) but conditions are marginal at ${round(s.avgTempMaxC)}°C.`;
  } else {
    reason = `No snowfall expected and highs near ${round(s.avgTempMaxC)}°C, so poor for skiing.`;
  }
  return { score, reason };
}

// Surfing: needs some wind for waves but not a storm, plus reasonable warmth.
function scoreSurfing(s: ForecastSummary): Score {
  // ~25 kph is the sweet spot - too little is flat, too much is dangerous.
  const windScore = bell(s.avgWindKph, 25, 18) * 55;
  const warmthScore = clampLinear(s.avgTempMaxC, 5, 22) * 35;
  const rainPenalty = s.rainyFraction * 20;
  const score = clampScore(windScore + warmthScore + 10 - rainPenalty);

  const reason =
    score >= 55
      ? `Workable swell with ~${round(s.avgWindKph)} kph winds and mild ${round(s.avgTempMaxC)}°C highs.`
      : s.avgWindKph < 8
        ? `Winds are light (~${round(s.avgWindKph)} kph), likely flat conditions.`
        : `Mixed conditions: ${round(s.avgWindKph)} kph winds and ${round(s.avgTempMaxC)}°C highs.`;
  return { score, reason };
}

// Outdoor sightseeing: best on mild, dry, calm days.
function scoreOutdoorSightseeing(s: ForecastSummary): Score {
  const comfort = bell(s.avgTempMaxC, 21, 12) * 50; // peaks around 21C
  const dryness = (1 - s.rainyFraction) * 35;
  const calmness = clampLinear(s.avgWindKph, 45, 10) * 15;
  const score = clampScore(comfort + dryness + calmness);

  const reason =
    score >= 60
      ? `Pleasant and mostly dry: ~${round(s.avgTempMaxC)}°C highs with ${s.rainyDays}/${s.dayCount} rainy days.`
      : s.rainyFraction > 0.5
        ? `Frequent rain (${s.rainyDays}/${s.dayCount} days) makes outdoor plans unreliable.`
        : `Conditions are only fair: ~${round(s.avgTempMaxC)}°C with ${s.rainyDays}/${s.dayCount} rainy days.`;
  return { score, reason };
}

// Indoor sightseeing is the fallback - it gets better as the weather gets
// worse (rain, extreme cold or heat). Has a baseline so it's always an option.
function scoreIndoorSightseeing(s: ForecastSummary): Score {
  const rainDriver = s.rainyFraction * 55;
  const coldDriver = clampLinear(s.avgTempMaxC, 5, -10) * 25;
  const heatDriver = clampLinear(s.avgTempMaxC, 30, 40) * 25;
  const score = clampScore(25 + rainDriver + Math.max(coldDriver, heatDriver));

  const reason =
    s.rainyFraction > 0.4
      ? `A reliable choice with rain on ${s.rainyDays}/${s.dayCount} days.`
      : s.avgTempMaxC <= 0
        ? `A warm refuge from the cold (~${round(s.avgTempMaxC)}°C highs).`
        : s.avgTempMaxC >= 32
          ? `A cool escape from the heat (~${round(s.avgTempMaxC)}°C highs).`
          : `Always a dependable option regardless of the forecast.`;
  return { score, reason };
}

const SCORERS: Record<ActivityType, (s: ForecastSummary) => Score> = {
  SKIING: scoreSkiing,
  SURFING: scoreSurfing,
  OUTDOOR_SIGHTSEEING: scoreOutdoorSightseeing,
  INDOOR_SIGHTSEEING: scoreIndoorSightseeing,
};

// Rank everything, best first. Alphabetical tie-break keeps output stable.
export function rankActivities(forecast: WeatherForecast): ActivityRanking[] {
  const summary = summarise(forecast.days);

  return (Object.keys(SCORERS) as ActivityType[])
    .map((activity) => {
      const { score, reason } = SCORERS[activity](summary);
      return { activity, score, reason };
    })
    .sort((a, b) => b.score - a.score || a.activity.localeCompare(b.activity));
}

// --- math helpers ---

// Linear ramp from 0 to 1 between zeroAt and oneAt (order doesn't matter),
// clamped outside. Reads as "no credit at X, full credit at Y".
function clampLinear(value: number, zeroAt: number, oneAt: number): number {
  if (zeroAt === oneAt) return value >= oneAt ? 1 : 0;
  const t = (value - zeroAt) / (oneAt - zeroAt);
  return Math.min(1, Math.max(0, t));
}

// Bell curve peaking at center (returns 0..1); width controls how fast it falls off.
function bell(value: number, center: number, width: number): number {
  const z = (value - center) / width;
  return Math.exp(-(z * z));
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
