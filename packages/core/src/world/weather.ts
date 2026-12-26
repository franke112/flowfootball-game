import type { BoxZone, Weather, WeatherKind, WeatherLane } from "../types";
import { STREAM_AXES, stream } from "../rng";

export type WeatherFixture = {
  seed: number;

  season: number;

  round: number;

  home: string;

  away: string;

  roundsInSeason?: number;

  division?: number;
};

export const WEATHER_STATIONS = 7;

export const DEFAULT_ROUNDS_IN_SEASON = 7;

export const WEATHER_KINDS: readonly WeatherKind[] = ["CLEAR", "GREY", "RAIN", "WIND", "FROST"];

const LANES: Record<WeatherKind, readonly WeatherLane[]> = {
  CLEAR: [],
  GREY: [],
  RAIN: [
    { zone: "CENTRE", value: -1 },
    { zone: "LEFT", value: 1 },
  ],
  WIND: [
    { zone: "LEFT", value: -1 },
    { zone: "EDGE", value: 1 },
  ],
  FROST: [
    { zone: "EDGE", value: -1 },
    { zone: "LEFT", value: 1 },
  ],
};

const LABELS: Record<WeatherKind, string> = {
  CLEAR: "Clear and dry",
  GREY: "Grey and close",
  RAIN: "Heavy underfoot",
  WIND: "Wind across the pitch",
  FROST: "Frozen hard",
};

const SKIES: Record<WeatherKind, string> = {
  CLEAR: "Low sun off the tops, hard shadows, the far end of the ground picked out gold.",
  GREY: "Cloud has sat on the valley since morning and the light never quite arrived.",
  RAIN: "It has come down since ten and the middle is a shine of standing water.",
  WIND: "It comes off the tops in gusts and takes the corner flags with it.",
  FROST: "The ground rang under the studs at the warm-up and has not softened since.",
};

const WEIGHTS: readonly (readonly number[])[] = [
  [22, 44, 22, 12, 0],
  [12, 40, 32, 16, 0],
  [7, 36, 34, 20, 3],
  [4, 30, 30, 18, 18],
  [5, 32, 30, 19, 14],
  [10, 38, 28, 20, 4],
  [18, 42, 24, 16, 0],
];

const CLIMATE: Readonly<Record<number, readonly number[]>> = {
  4: [0.4, 0.5, 6, 0.5, 1],
  3: [0.6, 0.6, 0.7, 4, 3],
  2: [1.5, 1.6, 0.8, 0.5, 0.6],
  1: [6, 1, 0.3, 0.6, 1],
};

export function stationOf(round: number, roundsInSeason = DEFAULT_ROUNDS_IN_SEASON): number {
  const last = WEATHER_STATIONS - 1;
  if (roundsInSeason <= 1) return 0;
  const r = Math.max(1, Math.min(roundsInSeason, Math.floor(round)));
  return Math.max(0, Math.min(last, Math.round(((r - 1) / (roundsInSeason - 1)) * last)));
}

export function weatherWeights(
  round: number,
  roundsInSeason = DEFAULT_ROUNDS_IN_SEASON,
  division?: number,
): readonly number[] {
  const row = WEIGHTS[stationOf(round, roundsInSeason)];
  const climate = division === undefined ? undefined : CLIMATE[division];
  return climate ? row.map((w, i) => w * (climate[i] ?? 1)) : row;
}

export function weatherOf(kind: WeatherKind): Weather {
  return { kind, label: LABELS[kind], sky: SKIES[kind], lanes: LANES[kind] };
}

export function weatherFor(fixture: WeatherFixture): Weather {
  const weights = weatherWeights(fixture.round, fixture.roundsInSeason, fixture.division);
  const total = weights.reduce((s, w) => s + w, 0);
  const rng = stream(
    fixture.seed,
    STREAM_AXES.weather,
    fixture.season,
    fixture.round,
    fixture.home,
    fixture.away,
  );
  let r = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return weatherOf(WEATHER_KINDS[i]);
  }

  return weatherOf("GREY");
}

export function weatherLaneAt(weather: Weather | undefined, zone: BoxZone): number {
  if (!weather) return 0;
  let v = 0;
  for (const lane of weather.lanes) if (lane.zone === zone) v += lane.value;
  return v;
}
