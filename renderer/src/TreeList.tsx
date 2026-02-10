import React, { useMemo, useState } from 'react';
import type { ScanNode } from './types';
import { formatBytes } from './utils';

export type TreeListProps = {
  root: ScanNode | null;
  selected?: ScanNode | null;
  onSelect?: (node: ScanNode) => void;
};

type TreeItemProps = {
  node: ScanNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  onSelect?: (node: ScanNode) => void;
  selectedPath?: string | null;
};

const sortBySize = (nodes: ScanNode[]) =>
  [...nodes].sort((a, b) => {
    if (b.size !== a.size) return b.size - a.size;
    return a.name.localeCompare(b.name);
  });

function TreeItem({
  node,
  depth,
  expanded,
  onToggle,
  onSelect,
  selectedPath
}: TreeItemProps) {
  const isDir = node.type === 'dir';
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isExpanded = isDir && hasChildren && expanded.has(node.path);
  const isSelected = selectedPath === node.path;

  const children = useMemo(() => {
    if (!node.children) return [];
    const visible = node.children.filter((child) => !child.skipped);
    return sortBySize(visible);
  }, [node.children]);

  return (
    <div>
      <div
        className={`tree-item${isSelected ? ' selected' : ''}`}
        style={{ ['--depth' as string]: depth } as React.CSSProperties}
      >
        {isDir && hasChildren ? (
          <button
            type="button"
            className="tree-toggle"
            aria-label={isExpanded ? 'Einklappen' : 'Ausklappen'}
            aria-expanded={isExpanded}
            onClick={() => onToggle(node.path)}
          >
            <span className={`caret ${isExpanded ? 'open' : ''}`} />
          </button>
        ) : (
          <span className="tree-toggle spacer" />
        )}
        <span className={`tree-icon ${isDir ? 'dir' : 'file'}`} />
        <button type="button" className="tree-label" onClick={() => onSelect?.(node)}>
          {node.name || node.path}
        </button>
        <span className="tree-size">{formatBytes(node.size)}</span>
      </div>
      {isExpanded &&
        children.map((child) => (
          <TreeItem
            key={child.path}
            node={child}
            depth={depth + 1}
            expanded={expanded}
            onToggle={onToggle}
            onSelect={onSelect}
            selectedPath={selectedPath}
          />
        ))}
    </div>
  );
}

export default function TreeList({ root, selected, onSelect }: TreeListProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const onToggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const tree = useMemo(() => {
    if (!root) return null;
    const top = { ...root, children: root.children ? sortBySize(root.children) : [] };
    return top;
  }, [root]);

  return (
    <div className="tree">
      <div className="tree-title">Ordner</div>
      {!tree && <div className="tree-empty">Noch keine Daten.</div>}
      {tree && (
        <div className="tree-body">
          <TreeItem
            node={tree}
            depth={0}
            expanded={expanded}
            onToggle={onToggle}
            onSelect={onSelect}
            selectedPath={selected?.path ?? null}
          />
        </div>
      )}
    </div>
  );
}
