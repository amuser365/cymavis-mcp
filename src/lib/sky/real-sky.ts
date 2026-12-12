/**
 * Real-sky maths for Sound Orbit's "Tonight's Sky" scene.
 * Star and constellation data: public/sky (see public/sky/README.md for sources and licences).
 * Ported from Spaciora's SkyView (altaz.ts), checked there against an ephemeris engine.
 */

const D2R = Math.PI / 180;

export interface SkyPlace {
  id: string;
  en: string;
  ko: string;
  lat: number;
  lon: number;
  timeZone: string;
}

export const SKY_PLACES: readonly SkyPlace[] = [
  { id: 'seoul', en: 'Seoul', ko: '서울', lat: 37.57, lon: 126.98, timeZone: 'Asia/Seoul' },
  { id: 'busan', en: 'Busan', ko: '부산', lat: 35.18, lon: 129.08, timeZone: 'Asia/Seoul' },
  { id: 'jeju', en: 'Jeju', ko: '제주', lat: 33.5, lon: 126.53, timeZone: 'Asia/Seoul' },
  { id: 'tokyo', en: 'Tokyo', ko: '도쿄', lat: 35.68, lon: 139.69, timeZone: 'Asia/Tokyo' },
  { id: 'beijing', en: 'Beijing', ko: '베이징', lat: 39.9, lon: 116.41, timeZone: 'Asia/Shanghai' },
  { id: 'taipei', en: 'Taipei', ko: '타이베이', lat: 25.03, lon: 121.57, timeZone: 'Asia/Taipei' },
  { id: 'singapore', en: 'Singapore', ko: '싱가포르', lat: 1.35, lon: 103.82, timeZone: 'Asia/Singapore' },
  { id: 'delhi', en: 'New Delhi', ko: '뉴델리', lat: 28.61, lon: 77.21, timeZone: 'Asia/Kolkata' },
  { id: 'dubai', en: 'Dubai', ko: '두바이', lat: 25.2, lon: 55.27, timeZone: 'Asia/Dubai' },
  { id: 'sydney', en: 'Sydney', ko: '시드니', lat: -33.87, lon: 151.21, timeZone: 'Australia/Sydney' },
  { id: 'auckland', en: 'Auckland', ko: '오클랜드', lat: -36.85, lon: 174.76, timeZone: 'Pacific/Auckland' },
  { id: 'london', en: 'London', ko: '런던', lat: 51.51, lon: -0.13, timeZone: 'Europe/London' },
  { id: 'paris', en: 'Paris', ko: '파리', lat: 48.86, lon: 2.35, timeZone: 'Europe/Paris' },
  { id: 'berlin', en: 'Berlin', ko: '베를린', lat: 52.52, lon: 13.4, timeZone: 'Europe/Berlin' },
  { id: 'reykjavik', en: 'Reykjavík', ko: '레이캬비크', lat: 64.15, lon: -21.94, timeZone: 'Atlantic/Reykjavik' },
  { id: 'cape-town', en: 'Cape Town', ko: '케이프타운', lat: -33.92, lon: 18.42, timeZone: 'Africa/Johannesburg' },
  { id: 'new-york', en: 'New York', ko: '뉴욕', lat: 40.71, lon: -74.01, timeZone: 'America/New_York' },
  { id: 'boston', en: 'Boston', ko: '보스턴', lat: 42.36, lon: -71.06, timeZone: 'America/New_York' },
  { id: 'atlanta', en: 'Atlanta', ko: '애틀랜타', lat: 33.75, lon: -84.39, timeZone: 'America/New_York' },
  { id: 'miami', en: 'Miami', ko: '마이애미', lat: 25.76, lon: -80.19, timeZone: 'America/New_York' },
  { id: 'toronto', en: 'Toronto', ko: '토론토', lat: 43.65, lon: -79.38, timeZone: 'America/Toronto' },
  { id: 'chicago', en: 'Chicago', ko: '시카고', lat: 41.88, lon: -87.63, timeZone: 'America/Chicago' },
  { id: 'houston', en: 'Houston', ko: '휴스턴', lat: 29.76, lon: -95.37, timeZone: 'America/Chicago' },
  { id: 'denver', en: 'Denver', ko: '덴버', lat: 39.74, lon: -104.99, timeZone: 'America/Denver' },
  { id: 'phoenix', en: 'Phoenix', ko: '피닉스', lat: 33.45, lon: -112.07, timeZone: 'America/Phoenix' },
  { id: 'los-angeles', en: 'Los Angeles', ko: '로스앤젤레스', lat: 34.05, lon: -118.24, timeZone: 'America/Los_Angeles' },
  { id: 'san-francisco', en: 'San Francisco', ko: '샌프란시스코', lat: 37.77, lon: -122.42, timeZone: 'America/Los_Angeles' },
  { id: 'seattle', en: 'Seattle', ko: '시애틀', lat: 47.61, lon: -122.33, timeZone: 'America/Los_Angeles' },
  { id: 'vancouver', en: 'Vancouver', ko: '밴쿠버', lat: 49.28, lon: -123.12, timeZone: 'America/Vancouver' },
  { id: 'anchorage', en: 'Anchorage', ko: '앵커리지', lat: 61.22, lon: -149.9, timeZone: 'America/Anchorage' },
  { id: 'honolulu', en: 'Honolulu', ko: '호놀룰루', lat: 21.31, lon: -157.86, timeZone: 'Pacific/Honolulu' },
  { id: 'mexico-city', en: 'Mexico City', ko: '멕시코시티', lat: 19.43, lon: -99.13, timeZone: 'America/Mexico_City' },
  { id: 'sao-paulo', en: 'São Paulo', ko: '상파울루', lat: -23.55, lon: -46.63, timeZone: 'America/Sao_Paulo' },
  { id: 'buenos-aires', en: 'Buenos Aires', ko: '부에노스아이레스', lat: -34.6, lon: -58.38, timeZone: 'America/Argentina/Buenos_Aires' },
];

const PLACE_KEY = 'cymavis:orbit:sky-place:v1';
const VIEW_KEY = 'cymavis:orbit:sky-view:v1';
const CONSTELLATIONS_KEY = 'cymavis:orbit:sky-constellations:v1';

export function loadSkyConstellations(): boolean {
  try {
    return typeof window === 'undefined' || window.localStorage.getItem(CONSTELLATIONS_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveSkyConstellations(show: boolean) {
  try {
    window.localStorage.setItem(CONSTELLATIONS_KEY, show ? 'on' : 'off');
  } catch { /* storage blocked */ }
}

/** 'pole': concentric circles around the visible pole. 'equator': the other way, where the Moon and planets are. */
export type SkyView = 'pole' | 'equator';

/** A sky opened from a link: shown for this visit, never stored over the visitor's own choice. */
let linked: { place?: SkyPlace; view?: SkyView } = {};
export function showLinkedSky(sky: { city?: string; view?: SkyView }) {
  linked = { place: SKY_PLACES.find((place) => place.id === sky.city), view: sky.view };
}

export function loadSkyView(): SkyView {
  if (linked.view) return linked.view;
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(VIEW_KEY) === 'equator' ? 'equator' : 'pole';
  } catch {
    return 'pole';
  }
}

export function saveSkyView(view: SkyView) {
  linked.view = undefined;
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch { /* storage blocked */ }
}

/** Closest listed city by time zone, so no location permission is needed. */
export function guessSkyPlace(): SkyPlace {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch { /* keep default */ }
  const exact = SKY_PLACES.find((place) => place.timeZone === zone);
  if (exact) return exact;
  const region = zone.split('/')[0];
  const fallback: Record<string, string> = {
    Asia: 'seoul', Europe: 'london', America: 'new-york', Australia: 'sydney', Pacific: 'auckland', Africa: 'cape-town', Atlantic: 'reykjavik',
  };
  return SKY_PLACES.find((place) => place.id === fallback[region]) ?? SKY_PLACES[0];
}

export function loadSkyPlace(): SkyPlace {
  if (linked.place) return linked.place;
  try {
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem(PLACE_KEY) : null;
    const place = SKY_PLACES.find((item) => item.id === stored);
    if (place) return place;
  } catch { /* storage blocked */ }
  return guessSkyPlace();
}

export function saveSkyPlace(id: string) {
  linked.place = undefined;
  try {
    window.localStorage.setItem(PLACE_KEY, id);
  } catch { /* storage blocked */ }
}

export function julianDate(date: Date) {
  return date.getTime() / 86_400_000 + 2_440_587.5;
}

/** Local apparent sidereal time is approximated by mean sidereal time (error far below a pixel here). */
export function localSiderealDeg(date: Date, lonDeg: number) {
  const gmst = 280.46061837 + 360.98564736629 * (julianDate(date) - 2_451_545.0);
  return (((gmst + lonDeg) % 360) + 360) % 360;
}

/** J2000 → date (IAU 1976 precession). Polaris has moved ~0.1° closer to the pole since 2000. */
export function precessFromJ2000(raDeg: number, decDeg: number, jd: number) {
  const t = (jd - 2_451_545.0) / 36_525;
  const arcsec = D2R / 3600;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * arcsec;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * arcsec;
  const theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * arcsec;
  const ra = raDeg * D2R;
  const dec = decDeg * D2R;
  const a = Math.cos(dec) * Math.sin(ra + zeta);
  const b = Math.cos(theta) * Math.cos(dec) * Math.cos(ra + zeta) - Math.sin(theta) * Math.sin(dec);
  const c = Math.sin(theta) * Math.cos(dec) * Math.cos(ra + zeta) + Math.cos(theta) * Math.sin(dec);
  return {
    ra: (((Math.atan2(a, b) + z) / D2R) % 360 + 360) % 360,
    dec: Math.asin(Math.max(-1, Math.min(1, c))) / D2R,
  };
}

/**
 * Position in a view centred on the visible celestial pole, zenith up (stereographic).
 * `distance` is 2·tan(p/2) for polar distance p; `angle` is the canvas angle (y down).
 * Because the view is centred on the pole, the sky's turning is a rigid rotation of `angle`:
 * it changes by −hemisphere·ΔLST (anticlockwise around Polaris, clockwise around the south pole).
 */
export function poleView(raDeg: number, decDeg: number, lstDeg: number, latDeg: number, pole: 1 | -1 = latDeg >= 0 ? 1 : -1) {
  // `pole` is the celestial pole the view is centred on: +1 north, −1 south. Facing the pole below
  // the horizon gives the view toward the celestial equator, where the Moon and planets travel.
  const hemisphere = pole;
  const hourAngle = (lstDeg - raDeg) * D2R;
  const polar = (90 - hemisphere * decDeg) * D2R;
  return {
    distance: 2 * Math.tan(polar / 2),
    angle: Math.atan2(-Math.cos(hourAngle), -hemisphere * Math.sin(hourAngle)),
  };
}

/** Horizon point (altitude 0) at azimuth `azDeg` (north = 0, east = 90), in the same pole view. */
export function horizonPoleView(azDeg: number, latDeg: number, altDeg = 0, pole: 1 | -1 = latDeg >= 0 ? 1 : -1) {
  const phi = latDeg * D2R;
  const az = azDeg * D2R;
  const alt = altDeg * D2R;
  const sinDec = Math.sin(phi) * Math.sin(alt) + Math.cos(phi) * Math.cos(alt) * Math.cos(az);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec))) / D2R;
  const hourAngle = Math.atan2(-Math.sin(az) * Math.cos(alt), Math.cos(phi) * Math.sin(alt) - Math.sin(phi) * Math.cos(alt) * Math.cos(az)) / D2R;
  // poleView takes LST − RA = hour angle; use LST 0 and RA = −H.
  return poleView(-hourAngle, dec, 0, latDeg, pole);
}

/** Colour index (B−V) → RGB 0..1, blue-white → white → yellow → orange → red. */
const CI_STOPS: [number, [number, number, number]][] = [
  [-0.3, [0.667, 0.769, 1.0]],
  [0.4, [0.973, 0.969, 1.0]],
  [0.8, [1.0, 0.957, 0.918]],
  [1.4, [1.0, 0.824, 0.631]],
  [2.0, [1.0, 0.8, 0.435]],
];
export function colourIndexToRgb(ci: number): [number, number, number] {
  if (ci <= CI_STOPS[0][0]) return CI_STOPS[0][1];
  for (let index = 1; index < CI_STOPS.length; index++) {
    if (ci <= CI_STOPS[index][0]) {
      const [c0, rgb0] = CI_STOPS[index - 1];
      const [c1, rgb1] = CI_STOPS[index];
      const t = (ci - c0) / (c1 - c0);
      return [0, 1, 2].map((k) => rgb0[k] + (rgb1[k] - rgb0[k]) * t) as [number, number, number];
    }
  }
  return CI_STOPS[CI_STOPS.length - 1][1];
}

/** Galactic (l, b) → equatorial J2000, for the Milky Way band. */
const NGP_RA = 192.85948 * D2R;
const NGP_DEC = 27.12825 * D2R;
const L_NCP = 122.93192 * D2R;
export function galacticToRaDec(lDeg: number, bDeg: number) {
  const l = lDeg * D2R;
  const b = bDeg * D2R;
  const sinDec = Math.sin(NGP_DEC) * Math.sin(b) + Math.cos(NGP_DEC) * Math.cos(b) * Math.cos(L_NCP - l);
  const y = Math.cos(b) * Math.sin(L_NCP - l);
  const x = Math.cos(NGP_DEC) * Math.sin(b) - Math.sin(NGP_DEC) * Math.cos(b) * Math.cos(L_NCP - l);
  return { ra: ((NGP_RA + Math.atan2(y, x)) / D2R + 360) % 360, dec: Math.asin(sinDec) / D2R };
}

/** Hours and minutes of `date` on the place's clock. */
export function placeClock(date: Date, place: SkyPlace) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: place.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
    hours: Number(get('hour')) + Number(get('minute')) / 60,
  };
}

/** One full turn of the sky takes a sidereal day. */
export const SIDEREAL_DAY_MS = 86_164_091;

export interface SkyCatalogue {
  /** [ra°, dec°, magnitude, B−V] (J2000) */
  stars: [number, number, number, number][];
  /** Polylines of [ra°, dec°]; ra may be given in −180..180. */
  lines: [number, number][][];
}

let cataloguePromise: Promise<SkyCatalogue | null> | null = null;

export function loadSkyCatalogue(): Promise<SkyCatalogue | null> {
  cataloguePromise ??= Promise.all([
    fetch('/sky/stars.json').then((response) => response.json()),
    fetch('/sky/constellations.json').then((response) => response.json()),
  ])
    .then(([stars, constellations]) => ({ stars: stars.stars, lines: constellations.lines }) as SkyCatalogue)
    .catch(() => {
      cataloguePromise = null;
      return null;
    });
  return cataloguePromise;
}
