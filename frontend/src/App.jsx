import React, { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import {
  Home, File, Layout, Globe, BookOpen, Code, Settings, Zap, Shield, PlaySquare,
  Wifi, Bluetooth, Battery, Moon, Sun, Maximize, Minimize, X, Search, Activity,
  BarChart3, MapPin, Play, AlertCircle, Loader2, Clock, Book, FileText, Folder,
  MoreHorizontal, ChevronRight, Gauge, Terminal, MessageCircle, Check,
  XCircle, AlertTriangle, Volume2, VolumeX, WifiOff, Smartphone, Tablet, Laptop,
  Monitor, LayoutDashboard, LayoutGrid, Puzzle, Calendar, User,
  Award, Star, Heart, Eye, EyeOff, Link2, Copy, Download, Upload, Trash2, Edit3,
  PenTool, Scissors, Image, Film, Music, Headphones, Mic as MicIcon, Headset,
  Briefcase, Building, Store, ShoppingCart, Tag, Percent, CreditCard, Banknote,
  DollarSign, BarChart, LineChart, PieChart, TrendingUp, TrendingDown,
  ArrowUp, ArrowDown, ArrowRight, ArrowLeft, ArrowUpRight, ArrowDownRight,
  ArrowUpLeft, ArrowDownLeft, Maximize2, Minimize2, ExternalLink,
  Link as LinkIcon, Unlink, Save, Scan, ZoomIn, ZoomOut,
  RotateCcw, RotateCw, Undo, Redo, Paperclip,
  Clipboard, ClipboardCopy, ClipboardList, ClipboardCheck, ClipboardX,
  LayoutList, LayoutTemplate, Mail, CloudRain,
  Cloud, Info,
} from "lucide-react";
import { AICore3D } from "./core/AICore3D";
import AmbientField from "./components/AmbientField";
import GlassFilters from "./components/GlassFilters";
import { HudRoot } from "./features/answer-hud/HudRoot";
import { HudErrorBoundary } from "./features/answer-hud/HudErrorBoundary";
import CommandPalette from "./components/CommandPalette";
import { usePerformanceSettings } from "./core/usePerformanceSettings";
import {
  useAppState, setView, setMode, setAiState, setCoreContext,
  setCommandStatus,
} from "./store/appStore";
import {
  readSystemMetrics, readBattery, subscribeOnline, subscribeBattery,
} from "./services/systemMetrics";
import { loadGoals, loadStudySeconds, formatHMS, onLocal } from "./core/localData";
import { PANEL, installSpecularSheen } from "./components/glass";
import { initDisplayMode, useDisplayMode, toggleDisplayMode } from "./core/useDisplayMode";
import { toggleFullscreen } from "./core/commands";
import { coreEvents } from "./core/animation/eventBus";
import { TASK_KINDS, nextTaskId } from "./core/animation/tasks";
import { CoreStateController } from "./core/AICore3D";
import { createAssistantService } from "./services/assistant";
import { detectLanguage } from "../../backend/shared/language";
import { ttsController, useTts } from "./features/voice/tts";
import { handleOpenApp } from "./features/app-launch/appLaunch";
import { handleFindFile, handleResultCommand, searchFiles } from "./features/file-search/fileFind";
import FileFindPanel from "./features/file-search/FileFindPanel";
import BootScreen from "./features/boot-shutdown/BootScreen";
import { handleShutdown } from "./features/boot-shutdown/power";
import AppLaunchPopup from "./features/app-launch/AppLaunchPopup";
import { voiceSession, setVoiceCommandHandler } from "./features/voice/session";
import { startVoiceBootstrap } from "./features/voice/session/voiceBootstrap";
import { useVoiceStateLabel } from "./features/voice/session/useVoiceStateLabel";
import { VoiceDebugPanel } from "./features/voice/VoiceDebugPanel";
import { ClockWidget } from "./widgets/Clock/ClockWidget";
import { WeatherWidget } from "./widgets/Weather/WeatherWidget";
import { SystemCore } from "./widgets/SystemCore/SystemCore";
import { CoreWire } from "./core/CoreWire";
import { startCoreVisual } from "./features/voice/session/CoreVisual";
import { startNetIntercept } from './widgets/NetIntercept/net-intercept.js';
import { startGlobalGrid } from './widgets/GlobalGrid/global-grid.js';
import { startAgentCortex } from './widgets/AgentCortex/agent-cortex.js';
import { startHudLayout } from './layout/hud-layout.js';
import { startAirspace } from './widgets/Airspace/airspace.js';
import { startKairaChat } from './features/chat/kaira-chat.js';
import { startHudTopbar } from './topbar/hud-topbar.js';

const ICON_MAP = {
  Home, File, Layout, Globe, BookOpen, Code, Settings, Zap, Shield, PlaySquare,
  Wifi, Bluetooth, Battery, Moon, Sun, Maximize, Minimize, X, Search, Mic: MicIcon, Activity,
  BarChart3, MapPin, Play, AlertCircle, Loader2, Clock, Book, FileText, Folder,
  MoreHorizontal, ChevronRight, Gauge, Terminal, MessageCircle, Check,
  XCircle, AlertTriangle, Volume2, VolumeX, WifiOff, Smartphone, Tablet, Laptop,
  Monitor, LayoutDashboard, LayoutGrid, Puzzle, Calendar, User,
  Award, Star, Heart, Eye, EyeOff, Link2, Copy, Download, Upload, Trash2, Edit3,
  PenTool, Scissors, Image, Film, Music, Headphones, Headset,
  Briefcase, Building, Store, ShoppingCart, Tag, Percent, CreditCard, Banknote,
  DollarSign, BarChart, LineChart, PieChart, TrendingUp, TrendingDown,
  ArrowUp, ArrowDown, ArrowRight, ArrowLeft, ArrowUpRight, ArrowDownRight,
  ArrowUpLeft, ArrowDownLeft, Maximize2, Minimize2, ExternalLink,
  Link: LinkIcon, Unlink, Save, Scan, ZoomIn, ZoomOut,
  RotateCcw, RotateCw, Undo, Redo, Paperclip,
  Clipboard, ClipboardCopy, ClipboardList, ClipboardCheck, ClipboardX,
  LayoutList, LayoutTemplate, Mail, CloudRain, Cloud,
};

function Icon({ name, className = "", style }) {
  const Comp = ICON_MAP[name] || ICON_MAP.Layout;
  return <Comp className={className} style={style} />;
}

const NAV_ITEMS = [
  { label: "Home", icon: "Home", view: "home" },
  { label: "Files", icon: "File", view: "files" },
  { label: "Applications", icon: "Layout", view: "applications" },
  { label: "Browser", icon: "Globe", view: "browser" },
  { label: "Settings", icon: "Settings", view: "settings" },
];

const MODES = [
  { id: "study", label: "Study Mode", icon: "Book", view: "study" },
  { id: "research", label: "Research Mode", icon: "BookOpen", view: "research" },
  { id: "developer", label: "Developer Mode", icon: "Code", view: "developer" },
  { id: "focus", label: "Focus Mode", icon: "Shield", view: "focus" },
  { id: "gaming", label: "Gaming Mode", icon: "PlaySquare", view: "gaming" },
  { id: "automation", label: "Automation Mode", icon: "Zap", view: "automation" },
];

// Kept as one flag so the mode tabs (and their state/logic) can be restored.
const SHOW_MODE_BAR = false;

// Kept as one flag so the left navigation rail (and its state/logic) can be
// restored; its reserved width and gutter come back with it.
const SHOW_SIDEBAR = false;

const STAR_TONES = ["#FFFFFF", "#E8E8E8", "#CDCDCD", "#ABABAB"];

function Starfield() {
  const [stars, setStars] = useState([]);
  useEffect(() => {
    const arr = Array.from({ length: 80 }, () => {
      const tone = STAR_TONES[Math.floor(Math.random() * STAR_TONES.length)];
      return {
        id: Math.random(),
        left: Math.random() * 100,
        top: Math.random() * 100,
        size: Math.random() * 1.3 + 0.7,
        dur: Math.random() * 8 + 5,
        delay: Math.random() * 9,
        opacity: Math.random() * 0.55 + 0.15,
        tone,
        halo: Math.random() < 0.1,
      };
    });
    setStars(arr);
  }, []);
  return (
    <div className="starfield" aria-hidden="true">
      {stars.map((s) => (
        <div
          key={s.id}
          className="star"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: `${s.size}px`,
            height: `${s.size}px`,
            "--star-tone": s.tone,
            "--star-opacity": s.opacity,
            "--star-dur": `${s.dur}s`,
            "--star-delay": `${s.delay}s`,
            boxShadow: s.halo ? "0 0 5px rgba(255, 255, 255, 0.32)" : "none",
          }}
        />
      ))}
    </div>
  );
}

// Lets a newer typed command stop an app launch that is still in progress.
let typedOpenToken = 0;

function TopBar({ assistant }) {
  const { aiState, commandStatus } = useAppState();
  const displayMode = useDisplayMode();
  const { label: voiceLabel, color: voiceColor, error: voiceError } = useVoiceStateLabel();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [isFullscreen, setIsFullscreen] = useState(() => !!document.fullscreenElement);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => subscribeOnline(() => setOnline(navigator.onLine)), []);
  useEffect(() => {
    const h = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const submitCommand = async (e) => {
    if (e.key !== "Enter") return;
    const value = e.currentTarget.value.trim();
    if (!value || isSubmitting) { setCommandStatus(null); return; }

    e.currentTarget.value = '';
    setIsSubmitting(true);
    setCommandStatus(null);
    ttsController.stop();
    const typedLang = detectLanguage(value);

    try {
      const openToken = ++typedOpenToken;
      if (await handleShutdown(value, typedLang)) return;
      const current = () => openToken === typedOpenToken;
      if (await handleResultCommand(value, typedLang, current)) return;
      if (await handleFindFile(value, typedLang, current)) return;
      if (await handleOpenApp(value, typedLang, current, (q) => searchFiles(q, typedLang, current))) return;
      await assistant.sendMessage({
        message: value,
        language: typedLang,
        onChunk: (delta) => ttsController.feed(delta, typedLang),
        onComplete: () => { void ttsController.finish(); },
      });
    } catch (err) {
      // Error is handled by assistant service and displayed via HUD
      console.error('Assistant error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <header data-region="topbar" className="glass-bar flex h-full items-center justify-between gap-[var(--gutter)] px-[var(--gutter)] border-b border-white/10">
      <div className="top-left flex items-center gap-[var(--gutter)]">
        <div className={`top-online flex items-center gap-2 px-3 py-1.5 rounded-full t-label font-bold tracking-wider uppercase border status-glow shrink-0 whitespace-nowrap ${online ? "bg-transparent border-[#34E3A0]/40 text-[#34E3A0]" : "bg-transparent border-[#EF4444]/40 text-[#EF4444]"}`}>
          <div className={`w-1.5 h-1.5 rounded-full shadow-[0_0_8px_currentColor] ${online ? "bg-[#34E3A0] animate-pulse" : "bg-[#EF4444]"}`} />
          {online ? "Online" : "Offline"}
        </div>
      </div>
      <div className="top-search relative flex-1 max-w-[30rem]">
        <Icon name="Search" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/78" />
        <input
          className="w-full neon-input rounded-full pl-9 pr-4 py-2 t-body text-white placeholder-white/75 outline-none transition"
          placeholder="Ask me anything..."
          spellCheck={false}
          autoComplete="off"
          onKeyDown={submitCommand}
          aria-label="Command input"
        />
        {commandStatus && (
          <div className="absolute left-0 right-0 top-full mt-1.5 px-3 py-1.5 rounded-lg bg-[#050B18]/90 border border-[#EF4444]/40 t-label text-[#EF4444] shadow-lg" role="status">
            {commandStatus}
          </div>
        )}
      </div>
      <div className="top-right flex items-center gap-3">
        <button
          className="top-icon-btn relative flex w-10 h-10 items-center justify-center rounded-lg bg-transparent border border-white/[0.18] text-white/88 transition hover:bg-white/[0.06]"
          title={displayMode === "night" ? "Switch to day mode" : "Switch to night mode"}
          aria-label="Toggle display mode"
          aria-pressed={displayMode === "night"}
          onClick={toggleDisplayMode}
        >
          <Icon name={displayMode === "night" ? "Sun" : "Moon"} />
        </button>
        <button
          className="top-icon-btn relative flex w-10 h-10 items-center justify-center rounded-lg bg-transparent border border-white/[0.18] text-white/88 transition hover:bg-white/[0.06]"
          title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          aria-label="Toggle fullscreen"
          aria-pressed={isFullscreen}
          onClick={toggleFullscreen}
        >
          <Icon name={isFullscreen ? "Minimize2" : "Maximize2"} />
        </button>
        <div className="hidden xl:block t-label font-mono uppercase tracking-widest" title="Voice state" style={{ color: voiceColor }}>
          {voiceLabel}
        </div>
        {voiceError && (
          <div className="hidden xl:block t-micro text-[#EF4444] mt-0.5 whitespace-nowrap" title="Voice error" role="status">
            {voiceError}
          </div>
        )}
      </div>
    </header>
  );
}

function LeftNav({ view }) {
  const [expanded, setExpanded] = useState(false);

  const navBtn = (item, active) => (
    <button
      key={item.label}
      onClick={() => setView(item.view)}
      aria-current={active ? "page" : undefined}
      title={expanded ? undefined : item.label}
      className={`nav-item flex w-full items-center gap-2.5 px-3 py-2 t-body font-medium transition text-left ${
        active
          ? "bg-white/10 border-r-2 border-r-[#C8E1FF]/45 text-white shadow-[0_0_12px_rgba(255,255,255,0.6),inset_0_0_10px_rgba(255,255,255,0.08)]"
          : "text-white/78 hover:text-white hover:bg-white/5"
      }`}
    >
      <Icon name={item.icon} className="w-4 h-4 shrink-0" />
      <span className="nav-label truncate">{item.label}</span>
    </button>
  );

  return (
    <aside
      data-region="nav"
      data-expanded={expanded ? "true" : "false"}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocusCapture={() => setExpanded(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false);
      }}
      className="nav-rail glass-bar flex min-h-0 flex-col border-r border-white/10 pointer-events-auto"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2">
        <div className="nav-section mb-3">
          <div className="nav-section-label nav-section-title px-3 py-1 t-label font-bold text-white/78 uppercase tracking-widest mb-1.5">Main</div>
          <div className="nav-group flex flex-col gap-0.5">
            {NAV_ITEMS.map((item) => navBtn(item, item.view === view))}
          </div>
        </div>
        <div className="nav-divider mx-3 h-[1px] bg-white/8 mb-3 mt-1" />
        <div className="nav-section mb-3">
          <div className="nav-section-label nav-section-title px-3 py-1 t-label font-bold text-white/78 uppercase tracking-widest mb-1.5">System</div>
          <div className="nav-group flex flex-col gap-0.5">
            {[
              { label: "Console", icon: "Terminal", view: "developer" },
            ].map((item) => navBtn(item, item.view === view && view !== "home"))}
          </div>
        </div>
      </div>
    </aside>
  );
}

function InfoTip({ text }) {
  return (
    <span className="info-tip" tabIndex={0} role="note" aria-label={text}>
      <Info className="wi" />
      <span className="info-tip__bubble" aria-hidden="true">{text}</span>
    </span>
  );
}

function WidgetHeader({ title, icon, accent = "#FFA11F", badge, tip, right }) {
  return (
    <div className="w-header flex items-center justify-between gap-1 pl-[calc(var(--w-pad)+4px)] pr-[var(--w-pad)] border-b border-white/10 shrink-0">
      <div className="flex items-center gap-[calc(var(--w-pad)*0.6)] w-title font-semibold text-white tracking-wider neon-text min-w-0">
        <Icon name={icon} className="wi shrink-0" style={{ color: accent }} />
        <span className="truncate" title={title}>{title}</span>
        {badge}
      </div>
      <span className="flex items-center gap-1.5 shrink-0">
        {tip && <InfoTip text={tip} />}
        {right}
      </span>
    </div>
  );
}

function WidgetShell({ id, title, icon, accent = "#FFA11F", badge, tip, children, className = "" }) {
  return (
    <section data-widget={id} className={`${PANEL} overflow-hidden widget-secondary flex flex-col ${className}`}>
      <WidgetHeader title={title} icon={icon} accent={accent} badge={badge} tip={tip} />
      {children}
    </section>
  );
}

function LoadingRows({ rows = 3 }) {
  return (
    <div data-testid="loading-state">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="widget-skeleton" style={{ width: `${86 - i * 14}%` }} />
      ))}
    </div>
  );
}

function SystemMonitor() {
  const [m, setM] = useState(() => readSystemMetrics());
  const [batt, setBatt] = useState(null);
  const [heap, setHeap] = useState([]);

  useEffect(() => {
    let alive = true;
    const tick = () => {
      setM(readSystemMetrics());
      readBattery().then((b) => alive && setBatt(b));
    };
    tick();
    const id = setInterval(tick, 2000);
    const unsubB = subscribeBattery(tick);
    const unsubO = subscribeOnline(tick);
    return () => { alive = false; clearInterval(id); unsubB(); unsubO(); };
  }, []);

  useEffect(() => {
    if (m.jsHeapMB == null) return;
    setHeap((h) => [...h.slice(-23), m.jsHeapMB]);
  }, [m.jsHeapMB]);

  const na = <span className="text-white/78">unavailable</span>;

  const cells = [
    { label: "CPU", full: "CPU threads", value: m.cpuThreads != null ? String(m.cpuThreads) : null, sub: "logical cores" },
    { label: "RAM", full: "Memory", value: m.memoryGB != null ? `${m.memoryGB} GB` : null, sub: "approx. device" },
    { label: "HEAP", full: "JS heap", value: m.jsHeapMB != null ? `${m.jsHeapMB} MB` : null, sub: m.jsHeapLimitMB ? `of ${m.jsHeapLimitMB} MB` : "heap limit unavailable" },
    { label: "BATT", full: "Battery", value: batt ? `${Math.round(batt.level * 100)}%` : null, sub: batt ? (batt.charging ? "charging" : "on battery") : "battery api not exposed" },
    { label: "NET", full: "Network", value: m.networkType ?? null, sub: m.networkDownlinkMbps != null ? `${m.networkDownlinkMbps} Mbps downlink` : "" },
    { label: "LINK", full: "Link", value: m.online ? "online" : "offline", sub: "navigator.onLine" },
  ];

  return (
    <WidgetShell
      id="system"
      title="System Monitor"
      icon="Gauge"
      accent="#FFA11F"
      badge={<span className="w-micro font-mono text-[#34E3A0] status-glow ml-1 shrink-0 whitespace-nowrap">LIVE</span>}
      tip="CPU/GPU utilization is not exposed to web apps — shown as unavailable, never estimated. Tile values come from real browser/hardware APIs."
    >
      <div className="flex-1 min-h-0 flex flex-col gap-[calc(var(--w-pad)*0.5)] p-[var(--w-pad)]">
        <div className="grid grid-cols-3 grid-rows-2 gap-[calc(var(--w-pad)*0.35)]">
          {cells.map((c) => (
            <div
              key={c.label}
              className="glass-inset flex flex-col justify-center px-[calc(var(--w-pad)*0.5)] min-h-[var(--w-tile-h)]"
              title={c.sub ? `${c.full}: ${c.sub}` : c.full}
            >
              <div className="w-micro text-white/78 uppercase tracking-wider truncate">{c.label}</div>
              <div className="w-value text-white leading-tight truncate">{c.value ?? na}</div>
            </div>
          ))}
        </div>
        <div className="mt-auto only-roomy pb-1">
          <div className="w-micro text-white/78 uppercase tracking-wider mb-1">JS heap history (MB)</div>
          {heap.length > 0 ? (
            <div className="flex items-end gap-px" style={{ height: "var(--w-spark)" }}>
              {Array.from({ length: Math.max(0, 24 - heap.length) }).map((_, i) => (
                <div key={`empty-${i}`} className="w-[2px] rounded-t-[2px] bg-[#3B82F6]/15" style={{ height: "8%" }} aria-hidden="true" />
              ))}
              {heap.map((v, i) => {
                const max = Math.max(...heap, 1);
                const last = i === heap.length - 1;
                return (
                  <div
                    key={i}
                    className={`w-[2px] rounded-t-[2px] ${last ? "bg-[#3B82F6] shadow-[0_0_6px_rgba(59,130,246,0.8)]" : "bg-[#3B82F6]/45"}`}
                    style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
                    title={`${v} MB${last ? " (current)" : ""}`}
                  />
                );
              })}
            </div>
          ) : (
            <div className="w-label text-white/78">{m.jsHeapMB != null ? "collecting…" : "heap API not exposed by this browser"}</div>
          )}
        </div>
      </div>
    </WidgetShell>
  );
}

const DEMO_TASKS = [
  { id: 1, title: "Studying - Machine Learning", sub: "Chapter 4 outline", progress: 78, color: "#19E3C0", status: "running", icon: "BookOpen" },
  { id: 2, title: "Research - AI in Healthcare", sub: "Source sweep (demo)", progress: 45, color: "#3B82F6", status: "running", icon: "Search" },
  { id: 3, title: "File Search - Project_Code.zip", sub: "Index scan (demo)", progress: 92, color: "#FFA11F", status: "running", icon: "Folder" },
];

function ActiveTasks() {
  const [tasks, setTasks] = useState(DEMO_TASKS);
  const running = tasks.filter((t) => t.status === "running").length;
  const done = tasks.filter((t) => t.status === "cancelled").length;

  const cancel = (id) => {
    setTasks((all) => all.map((t) => (t.id === id ? { ...t, status: "cancelled", sub: "cancelled by user" } : t)));
    setAiState("idle");
    setCoreContext({ stage: "task cancelled" });
  };

  return (
    <section data-widget="tasks" className={`${PANEL} overflow-hidden widget-tasks widget-secondary flex flex-col`}>
      <WidgetHeader
        title="Active Tasks"
        icon="Activity"
        accent="#8FB4FF"
        tip={`${running} running · ${done} cancelled — demo tasks simulated locally. Real tasks stream from the assistant API, which is not connected.`}
        right={
          <span
            className="w-micro font-bold px-1.5 py-0.5 rounded border border-white/[0.18] text-[#8FB4FF] tracking-wider shrink-0 whitespace-nowrap"
            title="These demo tasks are simulated locally. Real tasks stream from the assistant API, which is not connected."
          >
            SIMULATED
          </span>
        }
      />
      <div className="flex flex-1 min-h-0 flex-col justify-center gap-[calc(var(--w-pad)*0.4)] p-[var(--w-pad)]">
        {tasks.map((t) => (
          <div key={t.id} className="group glass-inset px-[calc(var(--w-pad)*0.6)] py-[calc(var(--w-pad)*0.4)] min-h-[var(--w-row-h)] flex flex-col justify-center">
            <div className="flex items-center gap-[calc(var(--w-pad)*0.5)]">
              <span className="glass-inset flex items-center justify-center shrink-0" style={{ width: "var(--w-tile-icon)", height: "var(--w-tile-icon)" }}>
                <Icon name={t.icon} className="wi" style={{ color: t.status === "cancelled" ? "#EF4444" : t.color }} />
              </span>
              <div className="flex-1 min-w-0">
                <div className={`w-body font-medium truncate ${t.status === "cancelled" ? "text-white/78 line-through" : "text-white/88"}`} title={t.title}>{t.title}</div>
                <div className="w-micro text-white/78 only-roomy flex items-center gap-[calc(var(--w-pad)*0.4)] min-w-0">
                  <span className="truncate">{t.sub}</span>
                  <span
                    className="shrink-0 whitespace-nowrap font-mono uppercase tracking-wider status-glow px-1 rounded border border-current/40"
                    style={{ color: t.status === "cancelled" ? "#EF4444" : t.color }}
                    title={`Status: ${t.status === "cancelled" ? "cancelled" : "running"}`}
                  >
                    {t.status === "cancelled" ? "cancelled" : "running"}
                  </span>
                </div>
              </div>
              {t.status === "running" && (
                <button
                  onClick={() => cancel(t.id)}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-white/78 hover:text-[#EF4444] transition shrink-0"
                  title={`Cancel "${t.title}" (demo task)`}
                >
                  <XCircle className="wi" />
                </button>
              )}
            </div>
            <div className="mt-[calc(var(--w-pad)*0.35)] h-[3px] rounded-full bg-transparent overflow-hidden">
              <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${t.status === "cancelled" ? 0 : t.progress}%`, background: t.color, boxShadow: `0 0 8px ${t.color}66` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function RecentlyOpenedFiles() {
  const [showDenied, setShowDenied] = useState(false);
  return (
    <WidgetShell id="files" title="Recently Opened Files" icon="Folder" accent="#A6AFBF">
      <div className="widget-state widget-state--empty flex-1 min-h-0" data-testid="empty-state">
        <div className="flex items-center gap-1.5 w-body font-medium uppercase tracking-wider text-white/88">
          <Folder className="wi" /> No files to show
        </div>
        <div className="w-micro leading-relaxed clamp-2" title="Real recent-file access needs the desktop bridge. Without permission, no file list is fabricated.">
          Real recent-file access needs the desktop bridge. Without permission, no file list is fabricated.
        </div>
        <button
          onClick={() => setShowDenied(true)}
          className="mt-0.5 w-micro px-[calc(var(--w-pad)*0.6)] py-[calc(var(--w-pad)*0.3)] rounded border border-white/[0.18] text-white/78 hover:bg-white/[0.06] transition"
        >
          CONNECT DESKTOP BRIDGE
        </button>
        {showDenied && (
          <div className="w-micro text-[#EF4444] flex items-center gap-1.5" role="status">
            <AlertTriangle className="wi shrink-0" /> Permission denied — bridge unavailable in web build.
          </div>
        )}
      </div>
    </WidgetShell>
  );
}

function StudyProgress() {
  const [goals, setGoals] = useState(() => loadGoals());
  const [seconds, setSeconds] = useState(() => loadStudySeconds());

  useEffect(() => {
    const off = onLocal("study", () => {
      setGoals(loadGoals());
      setSeconds(loadStudySeconds());
    });
    return off;
  }, []);

  const done = goals.filter((g) => g.done).length;
  const pct = goals.length ? Math.round((done / goals.length) * 100) : null;

  return (
    <section data-widget="study" className={`${PANEL} overflow-hidden widget-study widget-secondary flex flex-col`}>
      <WidgetHeader
        title="Study Progress"
        icon="BarChart3"
        accent="#19E3C0"
        tip="Progress is saved locally in your browser only — nothing is sent anywhere."
      />
      {goals.length === 0 ? (
        <div className="widget-state widget-state--empty flex-1 min-h-0" data-testid="empty-state">
          <div className="w-body font-medium uppercase tracking-wider text-white/88">No study goals yet</div>
          <div className="w-micro leading-relaxed clamp-2" title="Progress is only shown once you add goals in the Study view — nothing is pre-filled.">Progress is only shown once you add goals in the Study view — nothing is pre-filled.</div>
          <button onClick={() => setView("study")} className="mt-0.5 w-micro px-[calc(var(--w-pad)*0.6)] py-[calc(var(--w-pad)*0.3)] rounded border border-white/[0.18] text-[#19E3C0] hover:bg-[#19E3C0]/10 transition">
            OPEN STUDY VIEW
          </button>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col gap-[calc(var(--w-pad)*0.5)] p-[var(--w-pad)]">
          <div className="flex items-center gap-[calc(var(--w-pad)*0.7)]">
            <div className="relative shrink-0" style={{ width: "var(--w-ring)", height: "var(--w-ring)" }}>
              <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />
                <circle
                  cx="18" cy="18" r="15.5" fill="none" stroke="#19E3C0" strokeWidth="3"
                  pathLength="100" strokeDasharray={`${pct} ${100 - pct}`} strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center w-value font-semibold text-[#19E3C0]">{pct}%</span>
            </div>
            <div className="min-w-0 flex flex-col gap-[calc(var(--w-pad)*0.2)]">
              <span className="w-label text-white/88">{done}/{goals.length} goals</span>
              <span className="w-micro text-white/78">{formatHMS(seconds)} studied</span>
              <button onClick={() => setView("study")} className="w-micro text-left text-white/78 hover:text-white transition">
                Manage in Study view →
              </button>
            </div>
          </div>
          <div className="flex flex-1 min-h-0 flex-col gap-[calc(var(--w-pad)*0.3)] overflow-hidden">
            {goals.map((g, i) => (
              <label key={i} className="glass-inset flex items-center gap-[calc(var(--w-pad)*0.5)] px-[calc(var(--w-pad)*0.6)] py-[calc(var(--w-pad)*0.3)] w-micro text-white/88 cursor-pointer">
                <input type="checkbox" checked={g.done} readOnly className="accent-[#19E3C0]" />
                <span className={g.done ? "line-through text-white/78 truncate" : "truncate"} title={g.text}>{g.text}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}



function ModeSelector({ mode }) {
  return (
    <div className="glass-panel flex items-stretch gap-1 py-1 px-3 rounded-2xl overflow-x-auto max-w-full mx-auto">
      {MODES.map((m) => (
        <button
          key={m.id}
          onClick={() => { setView(m.view); setMode(m.id); }}
          aria-pressed={mode === m.id}
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl t-label font-bold uppercase tracking-widest transition min-w-[6.5rem] whitespace-nowrap ${
            mode === m.id
              ? "bg-[#8B5CF6]/30 border border-[#A78BFA]/70 text-[#A78BFA] shadow-[0_0_12px_rgba(255,255,255,0.6),0_0_18px_rgba(139,92,246,0.45),inset_0_0_14px_rgba(139,92,246,0.18)] status-glow"
              : "border border-transparent text-white/78 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Icon name={m.icon} className="w-4 h-4" />
          {m.label}
        </button>
      ))}
    </div>
  );
}

function ProcessingBar({ aiState, ctx }) {
  const active = ["processing", "automation", "fileSearch", "webResearch"].includes(aiState);
  if (!active) return null;
  return (
    <div className="absolute right-4 z-40 w-[15rem] max-w-[70%] glass-panel p-[var(--pad-panel)]" style={{ bottom: "calc(var(--dock-height) + 0.75rem)" }} role="status">
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="t-body font-medium text-white/88">
          {ctx.stage ?? "Processing…"}
        </span>
        <span className="t-body text-white/78">
          {typeof ctx.progress === "number" ? `${Math.round(ctx.progress * 100)}%` : "working"}
        </span>
      </div>
      <div className="t-label text-white/78">{aiState}</div>
      <div className="w-full h-[1.5px] rounded-full bg-transparent overflow-hidden mt-2">
        {typeof ctx.progress === "number" ? (
          <div className="h-full bg-gradient-to-r from-[#3B82F6] to-[#8FB4FF]" style={{ width: `${Math.round(ctx.progress * 100)}%` }} />
        ) : (
          <div className="h-full w-1/3 bg-gradient-to-r from-[#3B82F6] to-[#8FB4FF] animate-[shimmer_2s_linear_infinite]" />
        )}
      </div>
    </div>
  );
}

function TaskPreview() {
  const [active, setActive] = useState(null);
  const idRef = useRef(null);

  const finish = useCallback((type) => {
    if (idRef.current === null) return;
    coreEvents.emit({ type, taskId: idRef.current });
    idRef.current = null;
    setActive(null);
  }, []);

  const start = useCallback((kind) => {
    if (idRef.current !== null) {
      coreEvents.emit({ type: "TASK_CANCEL", taskId: idRef.current });
    }
    const taskId = nextTaskId();
    idRef.current = taskId;
    setActive(kind);
    coreEvents.emit({ type: "TASK_START", kind, taskId });
  }, []);

  useEffect(() => () => {
    if (idRef.current !== null) {
      coreEvents.emit({ type: "TASK_CANCEL", taskId: idRef.current });
      idRef.current = null;
    }
  }, []);

  return (
    <div className="mt-2 border-t border-white/15 pt-2">
      <div className="t-label font-bold text-white/78 uppercase tracking-widest mb-1">Task preview (debug)</div>
      <div className="t-micro text-white/60 mb-1">Animation events only — no backend</div>
      <div className="grid grid-cols-2 gap-1">
        {TASK_KINDS.map((kind) => (
          <button
            key={kind}
            onClick={() => start(kind)}
            className={`px-2 py-1 rounded t-micro text-left uppercase tracking-wider transition-all ${
              active === kind
                ? "bg-white/[0.1] border border-white/50 text-white"
                : "bg-transparent border border-white/[0.18] text-white/70 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            {kind}
          </button>
        ))}
      </div>
      {active && (
        <div className="mt-1 grid grid-cols-3 gap-1">
          <button
            onClick={() => finish("TASK_SUCCEED")}
            className="px-2 py-1 rounded t-micro font-semibold uppercase tracking-wider border border-white/30 text-white/80 hover:bg-white/[0.08] hover:text-white transition-all"
          >
            Complete
          </button>
          <button
            onClick={() => finish("TASK_FAIL")}
            className="px-2 py-1 rounded t-micro font-semibold uppercase tracking-wider border border-white/30 text-white/80 hover:bg-white/[0.08] hover:text-white transition-all"
          >
            Fail
          </button>
          <button
            onClick={() => finish("TASK_CANCEL")}
            className="px-2 py-1 rounded t-micro font-semibold uppercase tracking-wider border border-white/30 text-white/80 hover:bg-white/[0.08] hover:text-white transition-all"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function CoreStateSelector() {
  const { aiState } = useAppState();
  const STATES = [
    { id: "idle", label: "Idle" },
    { id: "listening", label: "Listening" },
    { id: "processing", label: "Processing" },
    { id: "screenAnalysis", label: "Screen Analysis" },
    { id: "fileSearch", label: "File Search" },
    { id: "webResearch", label: "Web Research" },
    { id: "speaking", label: "Speaking" },
    { id: "automation", label: "Automation" },
    { id: "gaming", label: "Gaming" },
    { id: "success", label: "Success" },
    { id: "error", label: "Error" },
  ];
  return (
    <div
      className="fixed right-[var(--gutter)] z-50 flex max-h-[70vh] flex-col gap-1.5 overflow-y-auto rounded-xl bg-black/90 border border-white/15 p-3"
      style={{ top: "calc(var(--topbar-height) + 0.5rem)" }}
      role="dialog"
      aria-label="Core state debug panel"
    >
      <div className="t-label font-bold text-white/78 uppercase tracking-widest mb-1">Core state (debug)</div>
      <div className="t-micro text-white/78 mb-1">Ctrl/⌘+Shift+D to hide</div>
      {STATES.map((s) => (
        <button
          key={s.id}
          onClick={() => setAiState(s.id)}
          className={`px-3 py-1.5 rounded t-label font-semibold uppercase tracking-wider transition-all ${
            aiState === s.id
              ? "bg-[#3B82F6]/20 border border-[#3B82F6]/50 text-[#3B82F6] shadow-[0_0_12px_rgba(59,130,246,0.3)]"
              : "bg-transparent border border-white/[0.18] text-white/78 hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          {s.label}
        </button>
      ))}
      <TaskPreview />
    </div>
  );
}

export default function App() {
  const { view, mode, aiState, coreContext } = useAppState();
  const [perf] = usePerformanceSettings();
  const [debugOpen, setDebugOpen] = useState(false);

  useEffect(() => {
    const net = startNetIntercept({ api: 'http://127.0.0.1:8787' });
    return () => net.destroy();
  }, []);

  useEffect(() => {
    const grid = startGlobalGrid({ api: 'http://127.0.0.1:8787' });
    return () => grid.destroy();
  }, []);

  useEffect(() => {
    const cortex = startAgentCortex({ api: 'http://127.0.0.1:8787' });
    return () => cortex.destroy();
  }, []);

  useEffect(() => {
    const layout = startHudLayout({ chat: '.hud__panel' });
    return () => layout.destroy();
  }, []);

  useEffect(() => {
    const air = startAirspace({ api: 'http://127.0.0.1:8787' });
    return () => air.destroy();
  }, []);

  useEffect(() => {
    const chat = startKairaChat({
      chat: '.hud__panel',
      connector: '.hud-wire',
      messages: { row: '.hud__message', role: '.hud__label', text: '.hud__text' },
      status: '.hud__processing',
    });
    return () => chat.destroy();
  }, []);

  useEffect(() => {
    const topbar = startHudTopbar({
      bar: 'header[data-region="topbar"]',
      status: '.top-online',
      search: '.top-search',
      searchIcon: '.top-search > svg',
      theme: 'button[aria-label="Toggle display mode"]',
      fullscreen: 'button[aria-label="Toggle fullscreen"]',
      state: '[title="Voice state"]',
    });
    return () => topbar.destroy();
  }, []);

  // Ctrl/Cmd+Shift+D toggles the hidden core-state debug panel.
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setDebugOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The command palette can toggle the same debug panel.
  useEffect(() => {
    const h = () => setDebugOpen((v) => !v);
    window.addEventListener("app:toggleDebug", h);
    return () => window.removeEventListener("app:toggleDebug", h);
  }, []);

  // Apply persisted night-shift preference and enable cursor-reactive sheen once.
  useEffect(() => {
    initDisplayMode();
    return installSpecularSheen();
  }, []);

  // Pause neon border sweeps while the tab is hidden.
  useEffect(() => {
    const onVis = () => document.documentElement.classList.toggle("tab-hidden", document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Focus mode behaves like "Reduced effects" for the neon sweep.
  useEffect(() => {
    const reduce = perf.reducedMotion || mode === "focus";
    document.documentElement.dataset.fx = reduce ? "off" : "on";
  }, [perf.reducedMotion, mode]);

  // Modes change real behavior: gaming drops non-essential load, focus pauses secondary animation.
  const effectivePerf = useMemo(() => ({
    ...perf,
    lowPerformance: perf.lowPerformance || mode === "gaming",
    reducedMotion: perf.reducedMotion || mode === "focus",
  }), [perf, mode]);

  // CoreStateController for the 3D core and HUD. Created once and shared with the assistant service.
  const coreControllerRef = useRef(null);
  if (!coreControllerRef.current) {
    coreControllerRef.current = new CoreStateController();
  }
  const coreController = coreControllerRef.current;

  // Stable references for useSyncExternalStore (created once)
  const subscribe = useMemo(() => coreController.subscribe.bind(coreController), [coreController]);
  const getSnapshot = useMemo(() => coreController.getSnapshot.bind(coreController), [coreController]);

  // Assistant service for NVIDIA backend communication.
  const assistantRef = useRef(null);
  if (!assistantRef.current) {
    assistantRef.current = createAssistantService(coreController);
  }
  const assistant = assistantRef.current;

  // Wire voice session to assistant
  useEffect(() => {
    voiceSession.setWakeInterceptor(() => ttsController.stop());
    voiceSession.setShutdownHandler(() => { void handleShutdown('kaira shut down', 'en'); });
    let turnToken = 0;
    setVoiceCommandHandler((text, lang) => {
      const myToken = ++turnToken;
      const turnLang = lang ?? 'en';
      let completed = false;
      const askAssistant = () => assistant.sendMessage({
        message: text,
        language: turnLang,
        onChunk: (delta) => {
          // Drop late chunks from a cancelled turn so she cannot speak again.
          if (myToken !== turnToken) return;
          ttsController.feed(delta, turnLang);
        },
        onComplete: () => {
          if (myToken !== turnToken) return;
          completed = true;
          void ttsController.finish();
          voiceSession.notifyResponseComplete();
        },
      }).then(() => {
        if (myToken !== turnToken) return;
        if (!completed) voiceSession.notifyResponseError();
      });
      // "Shut down" and "Open <app>" are handled here; anything else goes to the assistant.
      handleShutdown(text, turnLang)
        .then(async (off) => {
          if (off) return true;
          const current = () => myToken === turnToken;
          return (await handleResultCommand(text, turnLang, current))
            || (await handleFindFile(text, turnLang, current))
            || handleOpenApp(text, turnLang, current, (q) => searchFiles(q, turnLang, current));
        })
        .then((handled) => {
        if (!handled) return askAssistant();
        if (myToken === turnToken) voiceSession.notifyResponseComplete();
        return undefined;
      }).catch(() => {
        if (myToken !== turnToken) return;
        voiceSession.notifyResponseError();
      });
      // Return abort function for barge-in
      return () => {
        turnToken += 1;
        assistant.cancel();
      };
    });
    return () => {
      voiceSession.setWakeInterceptor(null);
      voiceSession.setShutdownHandler(null);
    };
  }, [assistant]);

  useEffect(() => () => ttsController.dispose(), []);

  useEffect(() => {
    void startVoiceBootstrap();
  }, []);

  // The external controller owns the Core phase; navigation and modes sync through setState.
  const prevAiStateRef = useRef(aiState);
  useEffect(() => {
    if (prevAiStateRef.current !== aiState) {
      coreController.setState(aiState);
      prevAiStateRef.current = aiState;
    }
  }, [aiState, coreController]);

  useEffect(() => startCoreVisual(coreController), [coreController]);

  // A real gaming session owns one task animation for the lifetime of the mode.
  useEffect(() => {
    if (mode !== "gaming") return undefined;
    const taskId = nextTaskId();
    coreEvents.emit({ type: "TASK_START", kind: "gaming-session", taskId });
    return () => coreEvents.emit({ type: "TASK_CANCEL", taskId });
  }, [mode]);

  // Subscribe to CoreStateController changes via useSyncExternalStore
  const controllerSnapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot
  );

  // Compute shouldShow from the snapshot: true while phase is PROCESSING or RESPONDING
  // for a request submitted in this page session, OR while the post-response reading
  // period (hold timer) has not ended. False on load, false after dismissal.
  // Require at least one message in the current exchange before mounting.
  const { phase: ctrlPhase, messages, responseText, responseDisplayText, responseComplete, responseToken } = controllerSnapshot;
  const tts = useTts();
  const processing = ctrlPhase === 'processing';
  const responding = ctrlPhase === 'responding';
  const success = ctrlPhase === 'success';
  const active = processing || responding || success;
  // Only show if there's at least one message in the current exchange
  const hasCurrentExchangeMessage = messages.length > 0 && messages.some(m => m.id >= (messages[messages.length - 1]?.id ?? 0));
  const shouldShow = active && messages.length > 0;
  // The adaptive HUD hold must not run while speech is loading or playing.
  const speechInProgress = tts.state === 'loading' || tts.state === 'speaking';

  useEffect(() => {
    if (ctrlPhase === 'error') ttsController.stop();
  }, [ctrlPhase]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        ttsController.toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Dev-only voice audition helper.
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const languages = ["te", "hi", "en"];
    const langOr = (lang) => languages.includes(lang) ? lang : "en";
    window.__kairaTts = {
      test: (lang) => ttsController.test(langOr(lang)),
      stop: () => ttsController.stop(),
      voices: () => ttsController.voices(),
      sample: (lang) => ttsController.test(langOr(lang)),
      audition: (opts = {}) => ttsController.audition({
        lang: langOr(opts.lang),
        voice: opts.voice,
        text: opts.text,
      }),
      compare: (lang) => ttsController.compare(langOr(lang)),
      apply: (opts = {}) => ttsController.apply({
        lang: langOr(opts.lang),
        voice: opts.voice,
        text: opts.text,
      }),
      reset: () => ttsController.reset(),
      allowlist: () => Array.from(ttsController.allowlist()),
    };
    return () => {
      if (window.__kairaTts) delete window.__kairaTts;
    };
  }, []);

  // Voice debug panel API (available when ?voiceDebug=1)
  useEffect(() => {
    const isDebug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('voiceDebug') === '1';
    if (!isDebug) return undefined;
    window.__kairaVoice = {
      getState: () => voiceSession.getSnapshot(),
      simulateWake: () => voiceSession.wake(),
      pause: () => voiceSession.pause(),
    };
    return () => {
      if (window.__kairaVoice) delete window.__kairaVoice;
    };
  }, []);

  // Dismiss callback for HudRoot. Dismissing the HUD never stops speech; the
  // hold itself is paused while TTS is loading/speaking.
  const handleDismiss = useCallback(() => {
    // Stale-timer protection: verify token, completion, phase, and text still match
    const snapshot = coreController.getSnapshot();
    if (snapshot.responseToken !== responseToken) return;
    if (!snapshot.responseComplete) return;
    if (snapshot.phase !== 'responding') return;
    if (snapshot.responseText !== responseText) return;
    coreController.dismissResponse();
  }, [coreController, responseToken, responseText]);

  return (
    <div className="app-shell relative w-full h-full select-none" data-view={view} data-mode={mode}>
      <AmbientField />
      <GlassFilters />
      <Starfield />
      <TopBar assistant={assistant} />
      <AppLaunchPopup />
      <FileFindPanel />
      <BootScreen />
      <CommandPalette />
      {debugOpen && <CoreStateSelector />}
      <VoiceDebugPanel />
      <ClockWidget />
      <div
        className="app-body relative min-h-0 min-w-0 grid gap-[var(--gutter)] px-[var(--gutter)]"
        data-sidebar={SHOW_SIDEBAR ? "on" : "off"}
      >
        {SHOW_SIDEBAR && <LeftNav view={view} />}
        <div data-region="left" className="widget-col widget-col--left utility-column">
          <WeatherWidget />
          <SystemCore />
        </div>
        <div data-region="core" className="core-zone relative min-h-0 min-w-0 overflow-hidden">
          <AICore3D
            state={aiState}
            performance={effectivePerf}
            context={coreContext}
            controller={coreController}
          />
          <ProcessingBar aiState={aiState} ctx={coreContext} />
        </div>
        <div data-region="right" className="widget-col widget-col--right right-column" />
      </div>
      <CoreWire />
      <HudErrorBoundary>
        <HudRoot
          ctrlPhase={ctrlPhase}
          messages={messages}
          responseText={responseText}
          responseDisplayText={responseDisplayText}
          responseComplete={responseComplete}
          responseToken={responseToken}
          shouldShow={shouldShow}
          onDismiss={handleDismiss}
          holdDisabled={speechInProgress}
        />
      </HudErrorBoundary>
      {SHOW_MODE_BAR && (
        <div className="dock-band flex items-center justify-center gap-1 px-[var(--gutter)]">
          <ModeSelector mode={mode} />
        </div>
      )}
    </div>
  );
}
