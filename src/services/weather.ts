/**
 * Real weather via Open-Meteo (no API key required).
 * Docs: https://open-meteo.com/en/docs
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
      + '&current=temperature_2m,weather_code'
      + '&daily=temperature_2m_max,temperature_2m_min,weather_code'
      + '&forecast_days=5&timezone=auto';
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

    return {
      ok: true,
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
