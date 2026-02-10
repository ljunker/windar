/// <reference types="vite/client" />

import type { ScanNode, ScanOptions, ScanProgress } from './types';

declare global {
  interface Window {
    windar?: {
      openFolder: () => Promise<string | null>;
      scan: (options: ScanOptions) => Promise<ScanNode>;
      cancelScan: () => Promise<boolean>;
      onProgress: (cb: (progress: ScanProgress) => void) => () => void;
    };
  }
}

export {};
