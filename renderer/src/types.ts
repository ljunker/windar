export type ScanNode = {
  path: string;
  name: string;
  size: number;
  type: 'file' | 'dir';
  children?: ScanNode[];
  error?: string;
  skipped?: boolean;
};

export type ScanOptions = {
  root: string;
  exclude: string[];
  excludeHidden: boolean;
  followSymlinks?: boolean;
  maxDepth?: number;
  excludeMode?: 'skip' | 'hide';
};

export type ScanProgress = {
  processed: number;
  skipped: number;
  errors: number;
  currentPath?: string;
};

export type TreemapRect = {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  node: ScanNode;
};
