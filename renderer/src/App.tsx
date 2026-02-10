import React, { useMemo, useState, useEffect } from 'react';
import type { ScanNode, ScanOptions, ScanProgress } from './types';
import TreemapView from './TreemapView';
import TreeList from './TreeList';
import { formatBytes } from './utils';

const DEFAULT_EXCLUDES = ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/.DS_Store', 'Library/**'];

export default function App() {
  const [rootPath, setRootPath] = useState('');
  const [excludeText, setExcludeText] = useState(DEFAULT_EXCLUDES.join('\n'));
  const [excludeHidden, setExcludeHidden] = useState(true);
  const [excludeMode, setExcludeMode] = useState<'skip' | 'hide'>('hide');
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [result, setResult] = useState<ScanNode | null>(null);
  const [selected, setSelected] = useState<ScanNode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const excludes = useMemo(
    () => excludeText.split(/\r?\n|,/).map((line) => line.trim()).filter(Boolean),
    [excludeText]
  );

  useEffect(() => {
    const api = window.windar;
    if (!api?.onProgress) return;
    const unsubscribe = api.onProgress((payload) => setProgress(payload));
    return () => unsubscribe?.();
  }, []);

  const onBrowse = async () => {
    const api = window.windar;
    if (!api?.openFolder) return;
    const chosen = await api.openFolder();
    if (chosen) setRootPath(chosen);
  };

  const onScan = async () => {
    const api = window.windar;
    if (!api?.scan || !rootPath) return;
    setError(null);
    setSelected(null);
    setResult(null);
    setProgress({ processed: 0, skipped: 0, errors: 0 });
    setScanning(true);
    const options: ScanOptions = {
      root: rootPath,
      exclude: excludes,
      excludeHidden,
      excludeMode
    };

    try {
      const data = await api.scan(options);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan fehlgeschlagen.');
    } finally {
      setScanning(false);
    }
  };

  const onCancel = async () => {
    const api = window.windar;
    if (!api?.cancelScan) return;
    await api.cancelScan();
  };

  const totalSize = result?.size ?? 0;
  const selectedNode = selected ?? result;

  return (
    <div className="app">
      <header className="header">
        <div>
          <div className="title">Windar</div>
          <div className="subtitle">Treemap fuer macOS. Threaded Scan, Filter, schnelle Übersicht.</div>
        </div>
        <div className="status">
          <div className="status-label">{result ? formatBytes(totalSize) : 'Bereit'}</div>
          {progress && scanning && (
            <div className="status-sub">{progress.processed} Elemente gescannt</div>
          )}
        </div>
      </header>

      <section className="controls">
        <div className="control">
          <label>Ordner</label>
          <div className="row">
            <input
              type="text"
              value={rootPath}
              onChange={(event) => setRootPath(event.target.value)}
              placeholder="/Users/lj"
            />
            <button type="button" onClick={onBrowse} className="button ghost">
              Durchsuchen
            </button>
          </div>
        </div>

        <div className="control">
          <label>Ausschlussfilter</label>
          <textarea
            rows={4}
            value={excludeText}
            onChange={(event) => setExcludeText(event.target.value)}
            placeholder="**/node_modules/**"
          />
        </div>

        <div className="control checkbox">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={excludeHidden}
              onChange={(event) => setExcludeHidden(event.target.checked)}
            />
            Versteckte Dateien ausblenden
          </label>
        </div>

        <div className="control checkbox">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={excludeMode === 'hide'}
              onChange={(event) => setExcludeMode(event.target.checked ? 'hide' : 'skip')}
            />
            Filter nur ausblenden (Groesse bleibt korrekt)
          </label>
        </div>

        <div className="control actions">
          <button type="button" onClick={onScan} className="button" disabled={!rootPath || scanning}>
            {scanning ? 'Scanne...' : 'Scan starten'}
          </button>
          <button type="button" onClick={onCancel} className="button ghost" disabled={!scanning}>
            Abbrechen
          </button>
        </div>
      </section>

      {error && <div className="error">{error}</div>}

      <section className="workspace">
        <TreemapView root={result} onSelect={setSelected} />
        <div className="side">
          <div className="details">
            <div className="details-title">Details</div>
            {selectedNode ? (
              <div className="details-body">
                <div className="detail-row">
                  <span>Name</span>
                  <span>{selectedNode.name}</span>
                </div>
                <div className="detail-row">
                  <span>Pfad</span>
                  <span className="mono">{selectedNode.path}</span>
                </div>
                <div className="detail-row">
                  <span>Groesse</span>
                  <span>{formatBytes(selectedNode.size)}</span>
                </div>
                <div className="detail-row">
                  <span>Typ</span>
                  <span>{selectedNode.type}</span>
                </div>
                {selectedNode.children && (
                  <div className="detail-row">
                    <span>Eintraege</span>
                    <span>{selectedNode.children.length}</span>
                  </div>
                )}
                {selectedNode.error && (
                  <div className="detail-row">
                    <span>Fehler</span>
                    <span>{selectedNode.error}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="details-empty">Noch nichts ausgewaehlt.</div>
            )}
          </div>
          <TreeList root={result} selected={selected} onSelect={setSelected} />
        </div>
      </section>
    </div>
  );
}
