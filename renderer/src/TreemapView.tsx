import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ScanNode } from './types';
import { layoutTreemap } from './treemap';
import { formatBytes } from './utils';

const palette = ['#0b6b53', '#f29f05', '#dd5f4b', '#3f7cac', '#6d4c91', '#2a9d8f'];

function colorForDepth(depth: number): string {
  return palette[depth % palette.length];
}

export type TreemapViewProps = {
  root: ScanNode | null;
  onSelect?: (node: ScanNode) => void;
};

export default function TreemapView({ root, onSelect }: TreemapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const rects = useMemo(() => {
    if (!root) return [];
    return layoutTreemap(root, size.width, size.height, { minArea: 36, padding: 1 });
  }, [root, size.width, size.height]);

  return (
    <div className="treemap" ref={containerRef}>
      {root && rects.length === 0 && (
        <div className="treemap-empty">Zu wenig Daten fuer eine Ansicht.</div>
      )}
      {!root && <div className="treemap-empty">Ordner auswaehlen und scannen.</div>}
      {rects.map((rect, index) => {
        const showLabel = rect.w > 110 && rect.h > 30;
        const color = colorForDepth(rect.depth);
        return (
          <button
            key={`${rect.node.path}-${index}`}
            className="treemap-node"
            style={{
              left: rect.x,
              top: rect.y,
              width: rect.w,
              height: rect.h,
              background: `linear-gradient(135deg, ${color} 0%, #ffffff 140%)`
            }}
            onClick={() => onSelect?.(rect.node)}
            title={`${rect.node.name} • ${formatBytes(rect.node.size)}`}
            type="button"
          >
            {showLabel && (
              <div className="treemap-label">
                <div className="treemap-name">{rect.node.name}</div>
                <div className="treemap-size">{formatBytes(rect.node.size)}</div>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
