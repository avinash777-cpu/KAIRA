import React, {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/share-tech-mono/400.css";
import { coreCircleFromRect } from "../hud/hudLayout";
import { fetchWeather } from "../services/weather";
import "./WeatherWidget.css";

export const WEATHER_GLOW = true;
export const WEATHER_MIN_WIDTH_PX = 280;
export const WEATHER_MAX_WIDTH_PX = 300;
export const WEATHER_GAP_PX = 24;

/** When true, hide fine detail labels (ruler numbers, MAX/MIN, NOW, hour numbers). */
export const WEATHER_COMPACT = false;

/** Single tunable for how far corner widgets sit from the window edges. */
export const UI_CORNER_OFFSET_PX = 0;

export const WEATHER_ART_ASPECT = 372 / 600;

const UV_BARS = [
  { x: 488, y: 160, height: 6 },
  { x: 498, y: 156, height: 10 },
  { x: 508, y: 152, height: 14 },
  { x: 518, y: 148, height: 18 },
  { x: 528, y: 144, height: 22 },
];

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

const SHORT_CONDITIONS = {
  "clear sky": "CLEAR",
  "mainly clear": "MOSTLY CLEAR",
  "partly cloudy": "PARTLY CLOUDY",
  overcast: "OVERCAST",
  fog: "FOG",
  "rime fog": "RIME FOG",
  "light drizzle": "LT DRIZZLE",
  drizzle: "DRIZZLE",
  "heavy drizzle": "HVY DRIZZLE",
  "light rain": "LT RAIN",
  rain: "RAIN",
  "heavy rain": "HVY RAIN",
  snow: "SNOW",
  "heavy snow": "HVY SNOW",
  "rain showers": "SHOWERS",
  "violent showers": "V. SHOWERS",
  thunderstorm: "T-STORM",
  unknown: "UNKNOWN",
};

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// `distanceToRect` is module-private in src/hud/hudLayout.ts, so the same
// clamp + hypot test is mirrored here rather than exporting it.
function distanceToRect(circle, rect) {
  const nx = clamp(circle.cx, rect.left, rect.left + rect.width);
  const ny = clamp(circle.cy, rect.top, rect.top + rect.height);
  return Math.hypot(circle.cx - nx, circle.cy - ny);
}

function overlaps(a, b) {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

function measureRect(element) {
  if (!(element instanceof Element)) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function r1(n) {
  const value = Math.round(n * 10) / 10;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function r2(n) {
  return String(Math.round(n * 100) / 100);
}

function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function trimTo(text, max) {
  const value = String(text);
  return value.length > max ? value.slice(0, max).trim() : value;
}

function conditionLabel(label) {
  if (label == null || label === "") return "--";
  const key = String(label).trim().toLowerCase();
  return trimTo(SHORT_CONDITIONS[key] ?? key.toUpperCase(), 16);
}

function compassLabel(degrees) {
  if (degrees == null) return null;
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS[Math.round(normalized / 45) % 8];
}

function uvLabel(uv) {
  if (uv == null) return null;
  const value = Math.round(uv);
  if (value <= 2) return "LOW";
  if (value <= 5) return "MOD";
  if (value <= 7) return "HIGH";
  if (value <= 10) return "V.HIGH";
  return "EXTREME";
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function catmullRomPath(points) {
  if (points.length < 2) return "";
  let d = `M${r2(points[0].x)} ${r2(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += `C${r2(c1x)} ${r2(c1y)} ${r2(c2x)} ${r2(c2y)} ${r2(p2.x)} ${r2(p2.y)}`;
  }
  return d;
}

function buildView(data, updatedAt, now) {
  const temperature = toNumber(data?.temp);
  const high = toNumber(data?.hi);
  const low = toNumber(data?.lo);
  const feelsLike = toNumber(data?.feelsLike ?? data?.feel);
  const rainChance = toNumber(data?.rainChance ?? data?.rain);
  const humidity = toNumber(data?.humidity);
  const windSpeed = toNumber(data?.windSpeed);
  const windDirection = toNumber(data?.windDirection ?? data?.windDeg);
  const pressure = toNumber(data?.pressure);
  const uv = toNumber(data?.uv ?? data?.uvIndex);

  const city = data?.city ? String(data.city).toUpperCase() : null;
  const country = data?.country ? String(data.country).toUpperCase() : null;
  const cityText = city
    ? trimTo(`${city}${country ? ` \u00b7 ${country}` : ""}`, 18)
    : "--";

  const ratio = temperature == null ? 0 : clamp(temperature / 50, 0, 1);
  let sweep = Math.round(ratio * 360);
  if (sweep >= 360) sweep = 359.99;
  const sweepRad = (sweep * Math.PI) / 180;
  const sectorX = 150 + 64 * Math.sin(sweepRad);
  const sectorY = 160 - 64 * Math.cos(sweepRad);
  const sectorLarge = sweep > 180 ? 1 : 0;
  const sectorPath = `M150 160L150 96A64 64 0 ${sectorLarge} 1 ${r1(sectorX)} ${r1(sectorY)}Z`;
  const pointerX = r1(150 + 50 * Math.sin(sweepRad));
  const pointerY = r1(160 - 50 * Math.cos(sweepRad));

  const rulerY = 232 - ratio * 142;
  const rulerPoints = `48,${r1(rulerY - 6)} 58,${r1(rulerY)} 48,${r1(rulerY + 6)}`;

  const humidityX2 = humidity == null ? 248 : 248 + (124 * humidity) / 100;
  const compass = compassLabel(windDirection);
  const windLabel = `WIND ${compass ?? "--"}`;

  const pressureAngle = pressure == null ? 0 : clamp((pressure - 1000) * 4.4, -80, 80);
  const needleRotation = pressure == null ? 0 : pressureAngle - 35;

  const uvValue = uv == null ? null : Math.round(uv);
  const uvWord = uvLabel(uv);
  const litBars = uv == null ? 0 : clamp(Math.ceil((uv / 11) * 5), 0, 5);

  const hourly = data?.hourly;
  const hourlyTemps = Array.isArray(hourly?.temperature_2m) ? hourly.temperature_2m : null;
  let curvePoints = [];
  let minTemp = null;
  let maxTemp = null;
  if (hourlyTemps && hourlyTemps.length >= 25) {
    const values = [0, 4, 8, 12, 16, 20, 24].map((i) => toNumber(hourlyTemps[i]));
    if (values.every((v) => v != null)) {
      minTemp = Math.min(...values);
      maxTemp = Math.max(...values);
      const range = maxTemp - minTemp || 1;
      curvePoints = values.map((v, i) => ({
        x: 240 + i * 50,
        y: 312 - ((v - minTemp) / range) * 80,
      }));
    }
  }

  const curveLine = catmullRomPath(curvePoints);
  const curveArea = curveLine ? `${curveLine}L540 320L240 320Z` : "";
  const curveDrops = curvePoints
    .slice(1, -1)
    .map((p) => `M${r2(p.x)} ${r2(p.y)}V320`)
    .join("");
  const curveDots = curvePoints.slice(1, -1);

  const hours = now.getHours();
  const minutes = now.getMinutes();
  const dayFraction = (hours + minutes / 60) / 24;
  const nowX = 240 + dayFraction * 300;
  let nowY = 320;
  if (curvePoints.length >= 2) {
    const t = dayFraction * (curvePoints.length - 1);
    const index = clamp(Math.floor(t), 0, curvePoints.length - 2);
    const p0 = curvePoints[index];
    const p1 = curvePoints[index + 1];
    nowY = p0.y + (p1.y - p0.y) * (t - index);
  }

  const minmax =
    minTemp != null && maxTemp != null
      ? `MAX ${Math.round(maxTemp)}\u00b0 MIN ${Math.round(minTemp)}\u00b0`
      : "--";

  const updated =
    updatedAt instanceof Date && !Number.isNaN(updatedAt.getTime())
      ? `SYNC ${pad2(updatedAt.getHours())}:${pad2(updatedAt.getMinutes())}`
      : "SYNC --:--";

  return {
    cityText,
    temperature,
    tempText: temperature == null ? "--" : String(Math.round(temperature)),
    conditionText: conditionLabel(data?.label),
    hiText: high == null ? "--" : `${Math.round(high)}\u00b0`,
    loText: low == null ? "--" : `${Math.round(low)}\u00b0`,
    feelText: feelsLike == null ? "--" : `${Math.round(feelsLike)}\u00b0`,
    rainText: rainChance == null ? "--" : `${Math.round(rainChance)}%`,
    sectorPath,
    pointerX,
    pointerY,
    rulerPoints,
    humidityText: humidity == null ? "--" : `${Math.round(humidity)}%`,
    humidityX2: r1(humidityX2),
    windLabel,
    windText: windSpeed == null ? "--" : `${Math.round(windSpeed)} km/h`,
    windRotation: windDirection == null ? 0 : windDirection,
    pressureText: pressure == null ? "--" : String(Math.round(pressure)),
    needleRotation,
    uvText: uvValue == null ? "--" : `${uvValue} ${uvWord}`,
    litBars,
    minmax,
    curveLine,
    curveArea,
    curveDrops,
    curveDots,
    nowX,
    nowY,
    updated,
  };
}

function WeatherWidgetInner() {
  const [data, setData] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(() => {
    fetchWeather().then((result) => {
      if (result.ok) {
        setData(result);
        setUpdatedAt(new Date());
      } else {
        setData(null);
        setUpdatedAt(null);
      }
    }).catch(() => {
      setData(null);
      setUpdatedAt(null);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let timer = 0;
    let cancelled = false;

    const schedule = () => {
      const delay = Math.max(250, 60000 - (Date.now() % 60000));
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setNow(new Date());
        schedule();
      }, delay);
    };

    schedule();
    const onFocus = () => setNow(new Date());
    const onVisible = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const dotId = `weather-dots-${uid}`;
  const sectorId = `weather-sector-${uid}`;

  const widgetRef = useRef(null);
  const [layout, setLayout] = useState(() => ({
    left: 0,
    top: 0,
    width: WEATHER_MIN_WIDTH_PX,
    height: WEATHER_MIN_WIDTH_PX * WEATHER_ART_ASPECT,
    clearance: -Infinity,
    deficit: 0,
    meetsCoreGap: false,
    reducedForClock: false,
    measured: false,
  }));

  // Widest width (<= 600) whose full rectangle clears the visible core ring by
  // WEATHER_GAP_PX, mounted flush in the top-left corner: left = the corner
  // offset, top = the bottom edge of the top bar. Width shrinks if the clock
  // would be hit; if even the minimum cannot clear the ring, the minimum is
  // kept and the measured deficit is exposed for reporting.
  useLayoutEffect(() => {
    const compute = () => {
      if (typeof document === "undefined") return;
      const coreElement = document.querySelector('[data-region="core"]');
      const leftElement = document.querySelector('[data-region="left"]');
      const clockElement = document.querySelector('[data-testid="kaira-clock"]');
      const topbarElement = document.querySelector('[data-region="topbar"]');

      const coreRect = measureRect(coreElement);
      const leftRect = measureRect(leftElement);
      if (!coreRect || !leftRect) return;

      const circle = coreCircleFromRect(coreRect);
      if (!(circle.r > 0)) return;

      const clockRect = measureRect(clockElement);
      const topbarRect = measureRect(topbarElement);
      const left = UI_CORNER_OFFSET_PX;
      const top =
        (topbarRect ? topbarRect.top + topbarRect.height : 0) + UI_CORNER_OFFSET_PX;

      const rectFor = (width) => ({
        left,
        top,
        width,
        height: width * WEATHER_ART_ASPECT,
      });
      const clearsCore = (rect) => distanceToRect(circle, rect) - circle.r >= WEATHER_GAP_PX;
      const hitsClock = (rect) => (clockRect ? overlaps(rect, clockRect) : false);

      let width = WEATHER_MIN_WIDTH_PX;
      let meetsCoreGap = false;
      for (let w = WEATHER_MAX_WIDTH_PX; w >= WEATHER_MIN_WIDTH_PX; w -= 1) {
        const rect = rectFor(w);
        if (!clearsCore(rect) || hitsClock(rect)) continue;
        width = w;
        meetsCoreGap = true;
        break;
      }

      let reducedForClock = false;
      if (!meetsCoreGap) {
        width = WEATHER_MIN_WIDTH_PX;
        while (width > 0 && hitsClock(rectFor(width))) {
          width -= 1;
          reducedForClock = true;
        }
      }

      const rect = rectFor(width);
      const clearance = distanceToRect(circle, rect) - circle.r;
      const next = {
        left,
        top,
        width,
        height: rect.height,
        clearance,
        deficit: Math.max(0, WEATHER_GAP_PX - clearance),
        meetsCoreGap,
        reducedForClock,
        measured: true,
      };

      // Apply before paint so the sibling wire measures final geometry on the
      // same commit instead of waiting for a ResizeObserver notification.
      const element = widgetRef.current;
      if (element instanceof HTMLElement) {
        element.style.left = `${next.left}px`;
        element.style.top = `${next.top}px`;
        element.style.width = `${next.width}px`;
        element.style.height = `${next.height}px`;
        element.style.visibility = "visible";
      }

      setLayout((prev) =>
        prev.measured &&
        Math.abs(prev.left - next.left) < 0.5 &&
        Math.abs(prev.top - next.top) < 0.5 &&
        prev.width === next.width &&
        prev.meetsCoreGap === next.meetsCoreGap &&
        prev.reducedForClock === next.reducedForClock &&
        Math.abs(prev.clearance - next.clearance) < 0.01
          ? prev
          : next,
      );
    };

    compute();

    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(compute);
      const coreElement = document.querySelector('[data-region="core"]');
      const leftElement = document.querySelector('[data-region="left"]');
      const clockElement = document.querySelector('[data-testid="kaira-clock"]');
      const topbarElement = document.querySelector('[data-region="topbar"]');
      if (coreElement instanceof Element) observer.observe(coreElement);
      if (leftElement instanceof Element) observer.observe(leftElement);
      if (clockElement instanceof Element) observer.observe(clockElement);
      if (topbarElement instanceof Element) observer.observe(topbarElement);
    }

    return () => {
      if (observer) observer.disconnect();
    };
  }, []);

  const view = useMemo(() => buildView(data, updatedAt, now), [data, updatedAt, now]);

  const svgStyle = useMemo(() => ({
    filter: WEATHER_GLOW ? "drop-shadow(0 0 3px rgba(255,255,255,.3))" : "none",
  }), []);

  return (
    <div
      ref={widgetRef}
      className="kaira-weather"
      data-widget="weather"
      data-width={layout.width}
      data-height={r2(layout.height)}
      data-core-clearance={Number.isFinite(layout.clearance) ? r2(layout.clearance) : "--"}
      data-core-deficit={r2(layout.deficit)}
      data-meets-core-gap={layout.meetsCoreGap ? "true" : "false"}
      data-reduced-for-clock={layout.reducedForClock ? "true" : "false"}
      data-compact={WEATHER_COMPACT ? "true" : "false"}
      style={{
        left: `${layout.left}px`,
        top: `${layout.top}px`,
        width: `${layout.width}px`,
        height: `${layout.height}px`,
        visibility: layout.measured ? "visible" : "hidden",
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="100%"
        height="100%"
        viewBox="20 20 600 372"
        preserveAspectRatio="xMidYMid meet"
        style={svgStyle}
      >
        <defs>
          <pattern id={dotId} width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".7" fill="#262626" />
          </pattern>
          <clipPath id={sectorId}>
            <path data-dyn="dial-sector" d={view.sectorPath} />
          </clipPath>
        </defs>
        <g transform="translate(20,20)">
          <path d="M0 50L18 32H562L580 50V330L552 358H130L118 372H28L0 344Z" fill="#000" stroke="#fff" strokeWidth="1.5" />
          <rect x="12" y="46" width="556" height="310" fill={`url(#${dotId})`} />
          <path d="M8 54L21 41H559L572 54V327L548 350H126L114 364H32L8 340Z" fill="none" stroke="#fff" />
          <path d="M15 80V320L26 331M565 90V300" fill="none" stroke="#666" />
          <rect className="scan" x="12" y="56" width="556" height="2" fill="#fff" opacity=".22" />

          <polygon points="0,322 0,344 28,372 118,372 111,365 34,365 12,342 12,322" fill="#fff" />
          <polygon points="580,300 580,330 552,358 538,358 568,328 568,300" fill="#fff" />
          <path d="M130 372l8-8M142 372l8-8M154 372l8-8M166 372l8-8M178 372l8-8M190 372l8-8M202 372l8-8M214 372l8-8M226 372l8-8M238 372l8-8M250 372l8-8M262 372l8-8M274 372l8-8M286 372l8-8M298 372l8-8M310 372l8-8M322 372l8-8M334 372l8-8M346 372l8-8M358 372l8-8" stroke="#fff" strokeWidth="3" fill="none" />
          <line x1="575.5" y1="110" x2="575.5" y2="200" stroke="#fff" strokeWidth="6" strokeDasharray="2 3" />
          <line x1="4.5" y1="120" x2="4.5" y2="220" stroke="#fff" strokeWidth="6" strokeDasharray="2 3" />
          <path d="M580 230L570 240V270L580 280M0 230L10 240V270L0 280" fill="none" stroke="#fff" />
          <g fill="none" stroke="#fff"><circle cx="24" cy="62" r="3.5" /><circle cx="556" cy="62" r="3.5" /><circle cx="24" cy="334" r="3.5" /><circle cx="556" cy="334" r="3.5" /></g>

          <polygon points="14,0 300,0 320,16 420,16 440,34 440,44 28,44 14,32" fill="#fff" />
          <path d="M30 38H290M336 28H416" stroke="#000" fill="none" />
          <rect x="336" y="32" width="10" height="3" className="k" />
          <rect x="350" y="32" width="10" height="3" className="k" />
          <rect x="364" y="32" width="10" height="3" className="k" />
          <text x="32" y="30" className="o" style={{ fill: "#000", fontSize: "18px", fontWeight: 900, letterSpacing: "5px" }}>WEATHER</text>
          <path d="M326 12l10-12M338 12l10-12M350 12l10-12M362 12l10-12M374 12l10-12M386 12l10-12M398 12l10-12" stroke="#fff" strokeWidth="3" fill="none" />

          <circle data-wire-anchor cx="586" cy="215" r="4" fill="#000" stroke="#fff" />
          <circle cx="586" cy="215" r="1.5" fill="#fff" />

          <text data-dyn="city" className="o" x="30" y="72" style={{ fontSize: "12px", letterSpacing: "3px" }}>{view.cityText}</text>
          <line x1="62" y1="90" x2="62" y2="232" stroke="#666" strokeWidth="6" strokeDasharray="1 9" />
          <line x1="65" y1="94" x2="65" y2="232" stroke="#fff" strokeWidth="12" strokeDasharray="1 35.5" />
          <g className="wx-fine">
            <text className="m" x="30" y="98">50</text>
            <text className="m" x="30" y="232">00</text>
          </g>
          <polygon data-dyn="ruler-marker" points={view.rulerPoints} fill="#fff" />

          <circle cx="150" cy="160" r="64" fill="none" stroke="#fff" />
          <g className="tick-ring">
            <circle cx="150" cy="160" r="59" fill="none" stroke="#777" strokeWidth="5" strokeDasharray="1.5 4.8" />
          </g>
          <circle cx="150" cy="160" r="50" fill="none" stroke="#2c2c2c" strokeWidth="7" strokeDasharray="8 2.5" />
          <circle cx="150" cy="160" r="50" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="8 2.5" clipPath={`url(#${sectorId})`} />
          <circle cx="150" cy="160" r="40" fill="none" stroke="#777" strokeDasharray="2 4" />
          <path d="M150 90v10M150 230v-10M86 160h10M214 160h-10" stroke="#fff" strokeWidth="2.5" />
          <g data-dyn="dial-pointer">
            <circle cx={view.pointerX} cy={view.pointerY} r="4" fill="#fff" />
            <circle cx={view.pointerX} cy={view.pointerY} r="7.5" fill="none" stroke="#fff" />
          </g>
          <circle cx="150" cy="134" r="3" fill="#fff" />
          <circle cx="150" cy="134" r="6.5" fill="none" stroke="#aaa" strokeDasharray="2 3" />
          <text data-dyn="temp" className="o" x="150" y="172" textAnchor="middle" style={{ fontSize: "34px", fontWeight: 900 }}>
            {view.tempText}<tspan style={{ fontSize: "13px" }}>°C</tspan>
          </text>
          <g className="wx-fine">
            <text className="m" x="150" y="188" textAnchor="middle">NOW</text>
          </g>

          <polygon points="30,236 212,236 224,248 212,260 30,260 22,248" fill="#fff" />
          <text data-dyn="condition" className="o" x="40" y="253" style={{ fill: "#000", fontSize: "11px", letterSpacing: "2px" }}>{view.conditionText}</text>
<g className="wx-fine">
            <text className="m" x="30" y="278">HI</text>
            <text data-dyn="hi" className="o" x="30" y="296" style={{ fontSize: "13px" }}>{view.hiText}</text>
            <text className="m" x="86" y="278">LO</text>
            <text data-dyn="lo" className="o" x="86" y="296" style={{ fontSize: "13px" }}>{view.loText}</text>
          </g>
          <text className="m" x="142" y="278">FEEL</text>
          <text data-dyn="feel" className="o" x="142" y="296" style={{ fontSize: "13px" }}>{view.feelText}</text>
          <text className="m" x="190" y="278">RAIN</text>
          <text data-dyn="rain" className="o" x="190" y="296" style={{ fontSize: "13px" }}>{view.rainText}</text>
          <path d="M78 268V300M134 268V300M182 268V300" stroke="#555" />
          <text data-dyn="updated" className="m" x="30" y="318">{view.updated}</text>
          <line x1="30" y1="334" x2="110" y2="334" stroke="#fff" strokeWidth="10" strokeDasharray="2 2 1 3 4 2 1 2 3 3 1 2 2 1" />
          <line x1="118" y1="334" x2="214" y2="334" stroke="#555" strokeDasharray="1 5" />
          <path d="M232 56V342" stroke="#444" strokeDasharray="2 4" />

          <g fill="none" stroke="#fff">
            <path d="M236 62H374L386 74V114H248L236 102Z" />
            <path d="M394 62H532L544 74V114H406L394 102Z" />
            <path d="M236 122H374L386 134V174H248L236 162Z" />
            <path d="M394 122H532L544 134V174H406L394 162Z" />
          </g>
          <text className="m" x="248" y="78">HUMIDITY</text>
          <text data-dyn="humidity" className="o" x="248" y="98" style={{ fontSize: "14px" }}>{view.humidityText}</text>
          <line x1="248" y1="107" x2="372" y2="107" stroke="#333" strokeWidth="3" strokeDasharray="9 3" />
          <line data-dyn="humidity-bar" x1="248" y1="107" x2={view.humidityX2} y2="107" stroke="#fff" strokeWidth="3" strokeDasharray="9 3" />
          <text className="m" x="406" y="78">{view.windLabel}</text>
          <text data-dyn="wind" className="o" x="406" y="98" style={{ fontSize: "13px" }}>{view.windText}</text>
          <circle cx="506" cy="90" r="12" fill="none" stroke="#fff" />
          <circle cx="506" cy="90" r="16" fill="none" stroke="#666" strokeDasharray="1 4" />
          <polygon data-dyn="wind-arrow" points="506,80 510,92 506,89 502,92" fill="#fff" transform={`rotate(${view.windRotation} 506 90)`} />
          <text className="m" x="248" y="138">PRESSURE</text>
          <text data-dyn="pressure" className="o" x="248" y="158" style={{ fontSize: "14px" }}>
            {view.pressureText}<tspan style={{ fontSize: "10px" }}> hPa</tspan>
          </text>
          <path d="M337 162A13 13 0 0 1 363 162" fill="none" stroke="#fff" />
          <path data-dyn="pressure-needle" d="M350 162L357 152" stroke="#fff" strokeWidth="2" transform={view.needleRotation ? `rotate(${view.needleRotation} 350 162)` : undefined} />
          <circle cx="350" cy="162" r="2" fill="#fff" />
          <text className="m" x="406" y="138">UV INDEX</text>
          <text data-dyn="uv" className="o" x="406" y="158" style={{ fontSize: "14px" }}>{view.uvText}</text>
          <g data-dyn="uv-bars">
            {UV_BARS.map((bar, index) => (
              <rect
                key={bar.x}
                x={bar.x}
                y={bar.y}
                width="7"
                height={bar.height}
                fill={index < view.litBars ? "#fff" : "#444"}
              />
            ))}
          </g>

          <text className="o" x="236" y="196" style={{ fontSize: "11px", letterSpacing: "3px" }}>24H TEMP CURVE</text>
          <text data-dyn="minmax" className="m" x="544" y="196" textAnchor="end">{view.minmax}</text>
          <path d="M240 240H540M240 264H540M240 288H540" stroke="#333" strokeDasharray="2 4" />
          <path data-dyn="curve-area" d={view.curveArea} fill="#fff" opacity=".12" />
          <path data-dyn="curve-drops" d={view.curveDrops} stroke="#777" strokeDasharray="1 3" />
          <path data-dyn="curve-line" d={view.curveLine} fill="none" stroke="#fff" strokeWidth="2" />
          <g data-dyn="curve-dots" fill="#fff">
            {view.curveDots.map((p) => (
              <circle key={p.x} cx={r2(p.x)} cy={r2(p.y)} r="2.5" />
            ))}
          </g>
          <g data-dyn="now-marker">
            <line x1={r1(view.nowX)} y1="214" x2={r1(view.nowX)} y2="320" stroke="#fff" strokeDasharray="2 3" />
            <rect x={r1(view.nowX - 5)} y={r1(view.nowY - 5)} width="10" height="10" fill="#fff" transform={`rotate(45 ${r1(view.nowX)} ${r1(view.nowY)})`} />
            <text className="o" x={r1(view.nowX)} y="209" textAnchor="middle" style={{ fontSize: "10px" }}>NOW</text>
          </g>
          <line x1="240" y1="320" x2="540" y2="320" stroke="#fff" />
<g className="wx-fine">
            <text className="m" x="240" y="337">00</text>
            <text className="m" x="290" y="337" textAnchor="middle">04</text>
            <text className="m" x="340" y="337" textAnchor="middle">08</text>
            <text className="m" x="390" y="337" textAnchor="middle">12</text>
            <text className="m" x="440" y="337" textAnchor="middle">16</text>
            <text className="m" x="490" y="337" textAnchor="middle">20</text>
            <text className="m" x="540" y="337" textAnchor="end">24</text>
          </g>
        </g>
      </svg>
    </div>
  );
}

export const WeatherWidget = memo(WeatherWidgetInner);

export default WeatherWidget;
