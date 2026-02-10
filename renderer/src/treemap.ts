import type { ScanNode, TreemapRect } from './types';

export type TreemapOptions = {
  minArea?: number;
  padding?: number;
};

export function layoutTreemap(
  root: ScanNode,
  width: number,
  height: number,
  options: TreemapOptions = {}
): TreemapRect[] {
  const rects: TreemapRect[] = [];
  if (!root || width <= 0 || height <= 0) return rects;

  const minArea = options.minArea ?? 24;
  const padding = options.padding ?? 1;

  const normalize = (value: number) => (Number.isFinite(value) ? value : 0);

  const walk = (
    node: ScanNode,
    x: number,
    y: number,
    w: number,
    h: number,
    depth: number,
    horizontal: boolean
  ) => {
    const area = w * h;
    if (area < minArea) return;

    if (depth > 0) {
      const innerX = x + padding;
      const innerY = y + padding;
      const innerW = Math.max(0, w - padding * 2);
      const innerH = Math.max(0, h - padding * 2);
      if (innerW * innerH >= minArea) {
        rects.push({
          x: innerX,
          y: innerY,
          w: innerW,
          h: innerH,
          depth,
          node
        });
      }
    }

    if (!node.children || node.children.length === 0) return;

    const children = node.children.filter((child) => !child.skipped && child.size > 0);
    if (children.length === 0) return;

    const total = children.reduce((sum, child) => sum + normalize(child.size), 0);
    if (total <= 0) return;

    let offset = 0;
    for (const child of children) {
      const ratio = normalize(child.size) / total;
      if (ratio <= 0) continue;

      if (horizontal) {
        const cw = w * ratio;
        walk(child, x + offset, y, cw, h, depth + 1, !horizontal);
        offset += cw;
      } else {
        const ch = h * ratio;
        walk(child, x, y + offset, w, ch, depth + 1, !horizontal);
        offset += ch;
      }
    }
  };

  walk(root, 0, 0, width, height, 0, true);
  return rects;
}
