import React, { useEffect, useMemo, useState } from "react";
import "@fontsource/bodoni-moda/500.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/share-tech-mono/400.css";
import { coreCircleFromRect } from "../hud/hudLayout";
import { HUD_GAP } from "../hud/hudConstants";
import { UI_CORNER_OFFSET_PX } from "./WeatherWidget";
import "./ClockWidget.css";

export const CLOCK_OFFSET_PX = 24;
export const CLOCK_MAX_WIDTH = 290;
export const CLOCK_MIN_WIDTH = 240;
export const CLOCK_SHIMMER = true;

const COLUMN_GAP_PX = 8;

// Keep these in lockstep with ClockWidget.css so the height model used for the
// ring-clearance check matches the rendered block exactly.
const WEEKDAY_RATIO = 0.78;
const MAX_WEEKDAY_FONT = 64;
const PROGRESS_TOP = 12;
const PROGRESS_H = 20;
const LABELS_H = 12;
const DATE_TOP = 10;
const DATE_H = 12 * 1.2;
const TIME_TOP = 8;
const TIME_H = 36;
const CAPTION_TOP = 12;
const CAPTION_H = 11 * 1.2;

const WEEKDAY_TICKS = [0, 25, 50, 75, 100];
const WEEKDAY_LABELS = ["00", "06", "12", "18", "24"];

const pad2 = (n) => String(n).padStart(2, "0");
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function weekdayFontSizeFor(width, letters) {
  if (letters <= 0) return 12;
  return Math.min(MAX_WEEKDAY_FONT, Math.max(1, Math.floor(width / (letters * WEEKDAY_RATIO))));
}

function blockHeight(width, letters, showCaption, showLabels) {
  return (
    weekdayFontSizeFor(width, letters) +
    PROGRESS_TOP +
    PROGRESS_H +
    (showLabels ? LABELS_H : 0) +
    DATE_TOP +
    DATE_H +
    TIME_TOP +
    TIME_H +
    (showCaption ? CAPTION_TOP + CAPTION_H : 0)
  );
}

function distanceToRect(circle, rect) {
  const nx = clamp(circle.cx, rect.left, rect.left + rect.width);
  const ny = clamp(circle.cy, rect.top, rect.top + rect.height);
  return Math.hypot(circle.cx - nx, circle.cy - ny);
}

function overlap(a, b, gap = 0) {
  return (
    a.left < b.left + b.width + gap &&
    a.left + a.width > b.left - gap &&
    a.top < b.top + b.height + gap &&
    a.top + a.height > b.top - gap
  );
}

function childrenUnion(el) {
  if (!el) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const child of el.children) {
    if (typeof child.getBoundingClientRect !== "function") continue;
    const r = child.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  }
  if (!Number.isFinite(left)) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

function dayOfYear(date) {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const current = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((current - start) / 86400000) + 1;
}

function buildClock(date) {
  const hours = date.getHours();
  const minutes = hours * 60 + date.getMinutes();
  const offset = -date.getTimezoneOffset();
  const absOffset = Math.abs(offset);
  const offsetStr = `UTC${offset >= 0 ? "+" : "-"}${Math.floor(absOffset / 60)}:${pad2(absOffset % 60)}`;
  const isIST = offset === 330;

  const captionParts = [isIST ? "IST" : offsetStr];
  if (isIST) captionParts.push(offsetStr);
  captionParts.push(`WEEK ${isoWeek(date)}`, `DAY ${dayOfYear(date)}`);

  return {
    date,
    weekday: date.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase(),
    month: date.toLocaleDateString("en-US", { month: "long" }).toUpperCase(),
    day: date.getDate(),
    year: date.getFullYear(),
    hour12: hours % 12 || 12,
    minute: pad2(date.getMinutes()),
    period: hours >= 12 ? "PM" : "AM",
    percent: minutes / 1440,
    seconds: date.getSeconds(),
    caption: captionParts.join(" \u00b7 "),
  };
}

const tickTransform = (percent) => {
  if (percent === 0) return "none";
  if (percent === 100) return "translateX(-100%)";
  return "translateX(-50%)";
};

export function ClockWidget() {
  const [clock, setClock] = useState(() => buildClock(new Date()));
  const [layout, setLayout] = useState(() => ({
    width: CLOCK_MAX_WIDTH,
    left: 0,
    hideCaption: false,
    hideLabels: false,
    meetsCoreGap: true,
    overlaps: false,
  }));
  // Re-render only when the minute (and therefore the day) changes.
  useEffect(() => {
    let timer = 0;
    let cancelled = false;
    const keyOf = (d) =>
      `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}-${d.getMinutes()}`;
    let currentKey = keyOf(new Date());

    function schedule() {
      const delay = Math.max(250, 60000 - (Date.now() % 60000));
      timer = window.setTimeout(sync, delay);
    }
    function sync() {
      if (cancelled) return;
      const d = new Date();
      const key = keyOf(d);
      if (key !== currentKey) {
        currentKey = key;
        setClock(buildClock(d));
      }
      schedule();
    }

    schedule();
    const onFocus = () => sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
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

  // Widest width (<= 290) that clears the visible core ring, aligned to the
  // left widget column; falls back to hiding caption then labels if needed.
  useEffect(() => {
    const letters = clock.weekday.length;

    const compute = () => {
      const vh = window.innerHeight;
      const coreEl = document.querySelector('[data-region="core"]');
      const leftEl = document.querySelector('[data-region="left"]');
      if (!coreEl || !leftEl) return;
      const cr = coreEl.getBoundingClientRect();
      if (cr.width <= 0 || cr.height <= 0) return;

      const circle = coreCircleFromRect({
        left: cr.left,
        top: cr.top,
        width: cr.width,
        height: cr.height,
      });
      const left = UI_CORNER_OFFSET_PX;

      const fits = (width, showCaption, showLabels) => {
        const height = blockHeight(width, letters, showCaption, showLabels);
        const rect = { left, top: vh - UI_CORNER_OFFSET_PX - height, width, height };
        return distanceToRect(circle, rect) - circle.r >= HUD_GAP;
      };

      let width = CLOCK_MIN_WIDTH;
      let hideCaption = false;
      let hideLabels = false;
      let meetsCoreGap = false;

      for (let w = CLOCK_MAX_WIDTH; w >= CLOCK_MIN_WIDTH; w -= 1) {
        if (fits(w, true, true)) {
          width = w;
          meetsCoreGap = true;
          break;
        }
      }
      if (!meetsCoreGap) {
        hideCaption = true;
        for (let w = CLOCK_MAX_WIDTH; w >= CLOCK_MIN_WIDTH; w -= 1) {
          if (fits(w, false, true)) {
            width = w;
            meetsCoreGap = true;
            break;
          }
        }
      }
      if (!meetsCoreGap) {
        hideLabels = true;
        for (let w = CLOCK_MAX_WIDTH; w >= CLOCK_MIN_WIDTH; w -= 1) {
          if (fits(w, false, false)) {
            width = w;
            meetsCoreGap = true;
            break;
          }
        }
      }
      if (!meetsCoreGap) {
        width = CLOCK_MIN_WIDTH;
        hideCaption = true;
        hideLabels = true;
      }

      const height = blockHeight(width, letters, !hideCaption, !hideLabels);
      const rect = { left, top: vh - UI_CORNER_OFFSET_PX - height, width, height };
      const union = childrenUnion(leftEl);
      const overlaps = union ? overlap(rect, union, COLUMN_GAP_PX) : false;

      setLayout((prev) => {
        if (
          prev.width === width &&
          Math.abs(prev.left - left) < 0.5 &&
          prev.hideCaption === hideCaption &&
          prev.hideLabels === hideLabels &&
          prev.meetsCoreGap === meetsCoreGap &&
          prev.overlaps === overlaps
        ) {
          return prev;
        }
        return { width, left, hideCaption, hideLabels, meetsCoreGap, overlaps };
      });
    };

    compute();
    window.addEventListener("resize", compute);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(compute) : null;
    const coreEl = document.querySelector('[data-region="core"]');
    const leftEl = document.querySelector('[data-region="left"]');
    if (ro) {
      if (coreEl) ro.observe(coreEl);
      if (leftEl) ro.observe(leftEl);
    }
    return () => {
      window.removeEventListener("resize", compute);
      if (ro) ro.disconnect();
    };
  }, [clock.weekday]);

  const weekdayFontSize = useMemo(
    () => weekdayFontSizeFor(layout.width, clock.weekday.length),
    [layout.width, clock.weekday],
  );

  const percent = clamp(clock.percent, 0, 1);
  const percentPct = `${percent * 100}%`;

  return (
    <div
      className="kaira-clock"
      data-testid="kaira-clock"
      data-width={layout.width}
      data-meets-core-gap={layout.meetsCoreGap ? "true" : "false"}
      data-hide-caption={layout.hideCaption ? "true" : "false"}
      data-hide-labels={layout.hideLabels ? "true" : "false"}
      data-overlaps-left-column={layout.overlaps ? "true" : "false"}
      style={{
        left: `${layout.left}px`,
        bottom: `${UI_CORNER_OFFSET_PX}px`,
        width: `${layout.width}px`,
      }}
    >
      <div
        className={`kaira-clock__weekday${CLOCK_SHIMMER ? " is-shimmer" : ""}`}
        style={{ fontSize: `${weekdayFontSize}px` }}
      >
        {clock.weekday}
      </div>

      <div className="kaira-clock__progress">
        <div className="kaira-clock__track" />
        <div className="kaira-clock__fill" style={{ width: percentPct }} />
        {WEEKDAY_TICKS.map((tick) => (
          <div
            key={tick}
            className="kaira-clock__tick"
            style={{ left: `${tick}%`, transform: tickTransform(tick) }}
          />
        ))}
        <div className="kaira-clock__diamond" style={{ left: percentPct }} />
      </div>

      {!layout.hideLabels && (
        <div className="kaira-clock__labels" aria-hidden="true">
          {WEEKDAY_LABELS.map((label, i) => {
            const tick = WEEKDAY_TICKS[i];
            return (
              <span
                key={label}
                className="kaira-clock__label"
                style={{ left: `${tick}%`, transform: tickTransform(tick) }}
              >
                {label}
              </span>
            );
          })}
        </div>
      )}

      <div className="kaira-clock__date">
        {clock.day} {clock.month}, {clock.year}
      </div>

      <div className="kaira-clock__time-row">
        <span className="kaira-clock__time">
          {clock.hour12}
          <span className="kaira-clock__colon" aria-hidden="true">:</span>
          {clock.minute}
        </span>
        <span className="kaira-clock__period">{clock.period}</span>
        <span className="kaira-clock__line" aria-hidden="true">
          <span
            className="kaira-clock__dot"
            style={{
              left: `${(clock.seconds / 60) * 100}%`,
              animationDelay: `${-clock.seconds}s`,
            }}
          />
        </span>
      </div>

      {!layout.hideCaption && (
        <div className="kaira-clock__caption">{clock.caption}</div>
      )}
    </div>
  );
}

export default ClockWidget;
