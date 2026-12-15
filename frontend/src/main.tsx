import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import Overlay from "./features/overlay/Overlay";

// The desktop app loads this same page with ?overlay=1.
const isOverlay = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('overlay');
if (isOverlay) document.documentElement.classList.add('overlay');

let lastWindowError: string | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => {
    lastWindowError = e.message + (e.filename ? ` at ${e.filename}:${e.lineno}:${e.colno}` : '');
  });
  window.addEventListener('unhandledrejection', (e) => {
    lastWindowError = e.reason?.message ?? String(e.reason);
  });
}

function renderApp() {
  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <RootErrorBoundary>
        {isOverlay ? <Overlay /> : <App />}
      </RootErrorBoundary>
    </React.StrictMode>
  );
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  state: { hasError: boolean; error: Error | null } = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("[app] crashed", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: '#000',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            fontFamily: 'system-ui, sans-serif',
            padding: '2rem',
            textAlign: 'center',
          }}
          role="alert"
        >
          <h1 style={{ fontSize: '2rem', marginBottom: '1rem', fontWeight: 700 }}>KAIRA ERROR</h1>
          <pre style={{ 
            maxWidth: '90vw', 
            maxHeight: '50vh', 
            overflow: 'auto', 
            textAlign: 'left',
            background: '#111',
            padding: '1rem',
            borderRadius: '4px',
            marginBottom: '1.5rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}>
            {this.state.error?.message ?? 'Unknown error'}
            {this.state.error?.stack ? `\n\n${this.state.error.stack}` : ''}
          </pre>
          <button
            onClick={this.handleReload}
            style={{
              padding: '0.75rem 2rem',
              fontSize: '1rem',
              fontWeight: 600,
              background: '#fff',
              color: '#000',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById("root");
renderApp();
setTimeout(() => {
  if (!isOverlay && rootEl && rootEl.children.length === 0) {
    const msg = lastWindowError ? `\n\n${lastWindowError}` : '';
    rootEl.innerHTML = `
      <div style="position:fixed;inset:0;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:9999;font-family:system-ui,sans-serif;padding:2rem;text-align:center;" role="alert">
        <h1 style="font-size:2rem;margin-bottom:1rem;font-weight:700;">KAIRA failed to start</h1>
        <pre style="max-width:90vw;max-height:50vh;overflow:auto;text-align:left;background:#111;padding:1rem;border-radius:4px;margin-bottom:1.5rem;white-space:pre-wrap;word-break:break-word;">${msg}</pre>
        <button onclick="window.location.reload()" style="padding:0.75rem 2rem;font-size:1rem;font-weight:600;background:#fff;color:#000;border:none;border-radius:4px;cursor:pointer;">Reload</button>
      </div>
    `;
  }
}, 3000);