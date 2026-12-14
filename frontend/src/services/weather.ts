/**
 * Real weather via Open-Meteo (no API key required).
 * Docs: https://open-meteo.com/en/docs
 * City name: BigDataCloud client-side reverse geocoding (no API key), browser only,
 * for this device's current location.
 */

export interface WeatherDay {
  day: string;
  hi: string;
  lo: string;
  icon: 'Sun' | 'Cloud' | 'CloudRain';
  color: string;
}

export interface WeatherResult {
  ok: true;
  temp: number;
  label: string;
  hi: string;
  lo: string;
  days: WeatherDay[];
  // Optional details: left undefined when a service does not return them.
  city?: string;
  country?: string;
  feelsLike?: number;
  rainChance?: number;
  humidity?: number;
  windSpeed?: number;
  windDirection?: number;
  pressure?: number;
  uv?: number;
  hourly?: { temperature_2m: number[] };
}

export interface WeatherError {
  ok: false;
  reason: 'permission' | 'unavailable' | 'network';
  message: string;
}

export type WeatherResponse = WeatherResult | WeatherError;

const WMO: Record<number, { label: string; icon: WeatherDay['icon']; color: string }> = {
  0: { label: 'Clear sky', icon: 'Sun', color: '#FFBE70' },
  1: { label: 'Mainly clear', icon: 'Sun', color: '#FFBE70' },
  2: { label: 'Partly cloudy', icon: 'Cloud', color: '#A6AFBF' },
  3: { label: 'Overcast', icon: 'Cloud', color: '#A6AFBF' },
  45: { label: 'Fog', icon: 'Cloud', color: '#A6AFBF' },
  48: { label: 'Rime fog', icon: 'Cloud', color: '#A6AFBF' },
  51: { label: 'Light drizzle', icon: 'CloudRain', color: '#65CFFF' },
  53: { label: 'Drizzle', icon: 'CloudRain', color: '#65CFFF' },
  55: { label: 'Heavy drizzle', icon: 'CloudRain', color: '#65CFFF' },
  61: { label: 'Light rain', icon: 'CloudRain', color: '#65CFFF' },
  63: { label: 'Rain', icon: 'CloudRain', color: '#65CFFF' },
  65: { label: 'Heavy rain', icon: 'CloudRain', color: '#65CFFF' },
  71: { label: 'Snow', icon: 'Cloud', color: '#A6AFBF' },
  73: { label: 'Snow', icon: 'Cloud', color: '#A6AFBF' },
  75: { label: 'Heavy snow', icon: 'Cloud', color: '#A6AFBF' },
  80: { label: 'Rain showers', icon: 'CloudRain', color: '#65CFFF' },
  81: { label: 'Rain showers', icon: 'CloudRain', color: '#65CFFF' },
  82: { label: 'Violent showers', icon: 'CloudRain', color: '#65CFFF' },
  95: { label: 'Thunderstorm', icon: 'CloudRain', color: '#65CFFF' },
};

function codeInfo(code: number) {
  return WMO[code] ?? { label: 'Unknown', icon: 'Cloud' as const, color: '#A6AFBF' };
}

function geolocate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      timeout: 8000, maximumAge: 600_000, enableHighAccuracy: false,
    });
  });
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** City name for the widget header. Never fails the weather request. */
async function fetchPlace(lat: number, lon: number): Promise<{ city?: string; country?: string }> {
  try {
    const url = 'https://api.bigdatacloud.net/data/reverse-geocode-client'
      + `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&localityLanguage=en`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return {};
    const place = await res.json();
    return {
      city: place.city || place.locality || place.principalSubdivision || undefined,
      country: place.countryCode || undefined,
    };
  } catch {
    return {};
  }
}

export async function fetchWeather(): Promise<WeatherResponse> {
  let lat: number;
  let lon: number;
  try {
    const pos = await geolocate();
    lat = pos.coords.latitude;
    lon = pos.coords.longitude;
  } catch (e) {
    const err = e as GeolocationPositionError | Error;
    const code = (err as GeolocationPositionError).code;
    if (code === 1) {
      return { ok: false, reason: 'permission', message: 'Location permission denied' };
    }
    return { ok: false, reason: 'unavailable', message: 'Location unavailable' };
  }

  try {
    const base = (import.meta.env.VITE_WEATHER_API_BASE as string | undefined) || 'https://api.open-meteo.com';
    const url = `${base}/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}`
      + '&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,'
      + 'wind_speed_10m,wind_direction_10m,pressure_msl'
      + '&hourly=temperature_2m,uv_index'
      + '&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max'
      + '&forecast_days=5&timezone=auto';
    const placeRequest = fetchPlace(lat, lon);
    const res = await fetch(url);
    if (!res.ok) return { ok: false, reason: 'network', message: `Weather service ${res.status}` };
    const data = await res.json();

    const temp = Math.round(data.current.temperature_2m);
    const cur = codeInfo(data.current.weather_code);
    const days: WeatherDay[] = (data.daily.time as string[]).map((t, i: number) => {
      const info = codeInfo(data.daily.weather_code[i]);
      return {
        day: new Date(t + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' }),
        hi: `${Math.round(data.daily.temperature_2m_max[i])}°`,
        lo: `${Math.round(data.daily.temperature_2m_min[i])}°`,
        icon: info.icon,
        color: info.color,
      };
    });

    // hourly arrays start at 00:00 today, in the location's own time
    const hourTimes: string[] = data.hourly?.time ?? [];
    const thisHour = String(data.current.time ?? '').slice(0, 13);
    const hourIndex = hourTimes.findIndex((t) => t.slice(0, 13) === thisHour);
    const temps: number[] = data.hourly?.temperature_2m ?? [];
    const place = await placeRequest;

    return {
      ok: true,
      ...place,
      feelsLike: num(data.current.apparent_temperature),
      rainChance: num(data.daily.precipitation_probability_max?.[0]),
      humidity: num(data.current.relative_humidity_2m),
      windSpeed: num(data.current.wind_speed_10m),
      windDirection: num(data.current.wind_direction_10m),
      pressure: num(data.current.pressure_msl),
      uv: num(data.hourly?.uv_index?.[hourIndex]),
      // midnight to midnight: the 25 points the 24h curve is drawn from
      hourly: { temperature_2m: temps.slice(0, 25) },
      temp,
      label: cur.label,
      hi: `${Math.round(data.daily.temperature_2m_max[0])}°`,
      lo: `${Math.round(data.daily.temperature_2m_min[0])}°`,
      days,
    };
  } catch {
    return { ok: false, reason: 'network', message: 'Weather service unreachable' };
  }
}
