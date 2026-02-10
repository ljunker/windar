import path from 'path';
import fs from 'fs/promises';
import { parentPort } from 'worker_threads';

if (!parentPort) {
  throw new Error('Worker ohne parentPort gestartet.');
}

type ScanOptions = {
  root: string;
  exclude: string[];
  excludeHidden: boolean;
  followSymlinks?: boolean;
  maxDepth?: number;
  excludeMode?: 'skip' | 'hide';
};

type ScanNode = {
  path: string;
  name: string;
  size: number;
  type: 'file' | 'dir';
  children?: ScanNode[];
  error?: string;
  skipped?: boolean;
};

type ProgressPayload = {
  processed: number;
  skipped: number;
  errors: number;
  currentPath?: string;
};

class Semaphore {
  private active = 0;
  private queue: Array<() => void> = [];

  constructor(private readonly limit: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

const limiter = new Semaphore(64);
let cancelled = false;
let processed = 0;
let skipped = 0;
let errors = 0;
let lastProgress = 0;

const normalizePath = (input: string) => input.split(path.sep).join('/');

const escapeRegExp = (value: string) => value.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');

const globToRegExp = (pattern: string) => {
  let source = normalizePath(pattern.trim());
  if (!source) return null;

  source = source.replace(/^\/+/, '');
  if (!source.startsWith('**/')) {
    source = `**/${source}`;
  }

  let regex = '^';
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1];

    if (char === '*' && next === '*') {
      regex += '.*';
      i += 1;
      continue;
    }

    if (char === '*') {
      regex += '[^/]*';
      continue;
    }

    if (char === '?') {
      regex += '[^/]';
      continue;
    }

    regex += escapeRegExp(char);
  }
  regex += '$';
  return new RegExp(regex, 'i');
};

const compilePatterns = (patterns: string[]) => patterns.map(globToRegExp).filter(Boolean) as RegExp[];

const shouldExclude = (fullPath: string, name: string, options: ScanOptions, regexes: RegExp[]) => {
  if (options.excludeHidden && name.startsWith('.')) return true;

  if (regexes.length === 0) return false;

  const normalized = normalizePath(fullPath).replace(/^\/+/, '');
  const normalizedWithSlash = normalized.endsWith('/') ? normalized : `${normalized}/`;
  return regexes.some(
    (regex) => regex.test(normalized) || regex.test(normalizedWithSlash) || regex.test(name)
  );
};

const reportProgress = (currentPath?: string) => {
  const now = Date.now();
  if (now - lastProgress < 200) return;
  lastProgress = now;

  const payload: ProgressPayload = {
    processed,
    skipped,
    errors,
    currentPath
  };

  parentPort?.postMessage({ type: 'progress', payload });
};

const walk = async (
  targetPath: string,
  depth: number,
  options: ScanOptions,
  regexes: RegExp[]
): Promise<ScanNode | null> => {
  if (cancelled) return null;

  const name = path.basename(targetPath);
  const excluded = shouldExclude(targetPath, name, options, regexes);
  const excludeMode = options.excludeMode ?? 'skip';
  if (excluded && excludeMode === 'skip') {
    skipped += 1;
    reportProgress(targetPath);
    return null;
  }

  let stats;
  try {
    stats = await limiter.run(() => fs.lstat(targetPath));
  } catch (err) {
    errors += 1;
    return {
      path: targetPath,
      name,
      size: 0,
      type: 'file',
      error: err instanceof Error ? err.message : 'Unbekannter Fehler'
    };
  }

  if (stats.isSymbolicLink() && !options.followSymlinks) {
    skipped += 1;
    reportProgress(targetPath);
    return null;
  }

  processed += 1;
  reportProgress(targetPath);

  if (stats.isFile()) {
    return {
      path: targetPath,
      name,
      size: stats.size,
      type: 'file',
      skipped: excluded
    };
  }

  if (!stats.isDirectory()) {
    return {
      path: targetPath,
      name,
      size: stats.size ?? 0,
      type: 'file',
      skipped: excluded
    };
  }

  if (options.maxDepth !== undefined && depth >= options.maxDepth) {
    return {
      path: targetPath,
      name,
      size: 0,
      type: 'dir',
      children: [],
      skipped: excluded
    };
  }

  let entries;
  try {
    entries = await limiter.run(() => fs.readdir(targetPath, { withFileTypes: true }));
  } catch (err) {
    errors += 1;
    return {
      path: targetPath,
      name,
      size: 0,
      type: 'dir',
      error: err instanceof Error ? err.message : 'Unbekannter Fehler'
    };
  }

  const childPromises = entries.map((entry) => {
    const childPath = path.join(targetPath, entry.name);
    return walk(childPath, depth + 1, options, regexes);
  });

  const children = (await Promise.all(childPromises)).filter(Boolean) as ScanNode[];
  const size = children.reduce((sum, child) => sum + child.size, 0);

  return {
    path: targetPath,
    name,
    size,
    type: 'dir',
    children,
    skipped: excluded
  };
};

parentPort.on('message', async (message: { type: string; options?: ScanOptions }) => {
  if (message.type === 'cancel') {
    cancelled = true;
    return;
  }

  if (message.type !== 'start' || !message.options) return;

  cancelled = false;
  processed = 0;
  skipped = 0;
  errors = 0;
  lastProgress = 0;

  const options = message.options;
  const regexes = compilePatterns(options.exclude ?? []);

  try {
    const result = await walk(options.root, 0, options, regexes);
    if (cancelled) {
      parentPort?.postMessage({ type: 'error', error: 'Scan abgebrochen.' });
      return;
    }

    if (!result) {
      parentPort?.postMessage({ type: 'error', error: 'Keine Daten gefunden.' });
      return;
    }

    parentPort?.postMessage({ type: 'result', payload: result });
  } catch (err) {
    parentPort?.postMessage({
      type: 'error',
      error: err instanceof Error ? err.message : 'Scan fehlgeschlagen.'
    });
  }
});
