import type { MindmapNode, MindmapState } from '../types.ts';

export interface NodeLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
}

// Reusable canvas context for accurate text width measurement
let measureCanvas: CanvasRenderingContext2D | null = null;
function getMeasureContext(): CanvasRenderingContext2D {
  if (!measureCanvas) {
    const canvas = document.createElement('canvas');
    measureCanvas = canvas.getContext('2d')!;
  }
  return measureCanvas;
}

export function measureTextWidth(text: string, fontSize: number, fontWeight: number = 400, fontFamily: string = 'system-ui, -apple-system, sans-serif'): number {
  const ctx = getMeasureContext();
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  return ctx.measureText(text).width;
}

function getDepthScale(depth: number, _template?: 'classic' | 'clean') {
  // Same sizing for all templates — templates only differ in visual style
  if (depth === 0) {
    return {
      fontSize: 21, hPadding: 27, vPadding: 21, lineHeight: 33,
      minHeight: 60, minWidth: 180, maxWidth: 375,
      vGap: 42, hGap: 120, fontWeight: 400,
    };
  }
  if (depth === 1) {
    return {
      fontSize: 18, hPadding: 20, vPadding: 15, lineHeight: 30,
      minHeight: 51, minWidth: 150, maxWidth: 300,
      vGap: 33, hGap: 90, fontWeight: 400,
    };
  }
  // depth 2+: all the same (smallest)
  return {
    fontSize: 14, hPadding: 12, vPadding: 9, lineHeight: 24,
    minHeight: 39, minWidth: 105, maxWidth: 240,
    vGap: 24, hGap: 60, fontWeight: 400,
  };
}

export { getDepthScale };

function estimateWidth(node: MindmapNode, depth: number, template?: 'classic' | 'clean', fontFamily?: string): number {
  if (node.customWidth != null) return node.customWidth;
  const scale = getDepthScale(depth, template);
  // Measure widest line (split by newlines)
  const lines = node.text.split('\n');
  const maxLineWidth = Math.max(...lines.map(line => measureTextWidth(line, scale.fontSize, scale.fontWeight, fontFamily)));
  const textWidth = maxLineWidth + scale.hPadding;
  return Math.max(scale.minWidth, Math.min(scale.maxWidth, textWidth));
}

function estimateHeight(node: MindmapNode, width: number, depth: number, template?: 'classic' | 'clean', fontFamily?: string): number {
  if (node.customHeight != null) return node.customHeight;
  const scale = getDepthScale(depth, template);
  const innerWidth = width - scale.hPadding;
  // Count lines: each explicit \n creates a new line, and each line may wrap
  const textLines = node.text.split('\n');
  let totalLines = 0;
  for (const line of textLines) {
    if (line.length === 0) {
      totalLines += 1; // empty line still takes one line
    } else {
      const lineWidth = measureTextWidth(line, scale.fontSize, scale.fontWeight, fontFamily);
      totalLines += Math.max(1, Math.ceil(lineWidth / innerWidth));
    }
  }
  return Math.max(scale.minHeight, totalLines * scale.lineHeight + scale.vPadding);
}

function nodeHeight(node: MindmapNode, depth: number, template?: 'classic' | 'clean', fontFamily?: string): number {
  const width = estimateWidth(node, depth, template, fontFamily);
  return estimateHeight(node, width, depth, template, fontFamily);
}

function subtreeHeight(
  nodes: Record<string, MindmapNode>,
  nodeId: string,
  depth: number,
  template?: 'classic' | 'clean',
  fontFamily?: string,
): number {
  const node = nodes[nodeId];
  if (!node) return getDepthScale(depth, template).minHeight;

  const visibleChildren =
    node.collapsed ? [] : node.children.filter((id) => nodes[id]);

  if (visibleChildren.length === 0) return nodeHeight(node, depth, template, fontFamily);

  const childDepth = depth + 1;
  const scale = getDepthScale(childDepth, template);
  let total = 0;
  for (let i = 0; i < visibleChildren.length; i++) {
    if (i > 0) total += scale.vGap;
    total += subtreeHeight(nodes, visibleChildren[i], childDepth, template, fontFamily);
  }
  return Math.max(total, nodeHeight(node, depth, template, fontFamily));
}

/**
 * Recursively place nodes. `x` is the left edge of the current node,
 * `yStart` is the top of the available vertical band.
 */
function layoutSubtree(
  nodes: Record<string, MindmapNode>,
  nodeId: string,
  x: number,
  yStart: number,
  result: Map<string, NodeLayout>,
  depth: number,
  template?: 'classic' | 'clean',
  fontFamily?: string,
): void {
  const node = nodes[nodeId];
  if (!node) return;

  const width = estimateWidth(node, depth, template, fontFamily);
  const height = estimateHeight(node, width, depth, template, fontFamily);
  const totalH = subtreeHeight(nodes, nodeId, depth, template, fontFamily);

  // Center this node vertically within its subtree band
  const y = yStart + totalH / 2 - height / 2;
  result.set(nodeId, { x, y, width, height, depth });

  const visibleChildren =
    node.collapsed ? [] : node.children.filter((id) => nodes[id]);

  if (visibleChildren.length === 0) return;

  const scale = getDepthScale(depth, template);
  const childDepth = depth + 1;
  const childScale = getDepthScale(childDepth, template);
  const childX = x + width + scale.hGap;
  let childY = yStart;

  for (const childId of visibleChildren) {
    const childH = subtreeHeight(nodes, childId, childDepth, template, fontFamily);
    layoutSubtree(nodes, childId, childX, childY, result, childDepth, template, fontFamily);
    childY += childH + childScale.vGap;
  }
}

export function computeLayout(state: MindmapState, fontFamily?: string): Map<string, NodeLayout> {
  const result = new Map<string, NodeLayout>();
  layoutSubtree(state.nodes, state.rootId, 0, 0, result, 0, state.layoutTemplate, fontFamily);
  return result;
}
