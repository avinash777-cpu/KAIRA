import { dismissFileFind, useFileFind } from './fileFind';
import './fileFind.css';

function ago(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'TODAY';
  if (days === 1) return 'YESTERDAY';
  if (days < 30) return `${days}D AGO`;
  if (days < 365) return `${Math.floor(days / 30)}MO AGO`;
  return `${Math.floor(days / 365)}Y AGO`;
}

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

function kind(name: string, folder: boolean): string {
  if (folder) return 'DIR';
  const ext = /\.([A-Za-z0-9]{1,5})$/.exec(name)?.[1];
  return ext ? ext.toUpperCase() : 'FILE';
}

/** Monochrome "file search" panel: numbered results, spoken commands open them. */
export default function FileFindPanel() {
  const { visible, query, files, opening } = useFileFind();
  if (!visible) return null;
  return (
    <aside className="ff" role="status" aria-live="polite">
      <div className="ff__deck">
        <header className="ff__head">
          <span className="ff__core" aria-hidden="true">
            <i /><i /><i />
            <b>{String(files.length).padStart(2, '0')}</b>
          </span>
          <span className="ff__title">
            <span className="ff__tab">FILE VAULT · {files.length === 1 ? '1 MATCH' : `${files.length} MATCHES`}</span>
            <span className="ff__query">{query}</span>
          </span>
          <button type="button" className="ff__close" onClick={dismissFileFind} aria-label="Close">×</button>
        </header>
        {files.length === 0 ? (
          <p className="ff__empty">NO MATCHING FILES</p>
        ) : (
          <ol className="ff__list">
            {files.map((f, i) => (
              <li
                key={f.path}
                className={`ff__row${opening === i ? ' ff__row--open' : ''}`}
                style={{ animationDelay: `${i * 70}ms` }}
                ref={opening === i ? (el) => el?.scrollIntoView?.({ block: 'nearest' }) : undefined}
              >
                <span className="ff__no">{String(i + 1).padStart(2, '0')}</span>
                <span className="ff__sheet">
                  <span className="ff__badge">{kind(f.name, f.folder)}</span>
                  <span className="ff__main">
                    <span className="ff__name">{f.name}</span>
                    <span className="ff__dir">{f.dir}</span>
                  </span>
                  <span className="ff__meta">
                    <span>{f.folder ? 'FOLDER' : size(f.size)}</span>
                    <span>{ago(f.modified)}</span>
                  </span>
                  {opening === i && <span className="ff__bar" aria-hidden="true" />}
                </span>
              </li>
            ))}
          </ol>
        )}
        {files.length > 0 && <footer className="ff__hint">WHICH ONE? SAY THE NUMBER OR THE NAME · “SHOW IT IN FINDER”</footer>}
      </div>
    </aside>
  );
}
