import type { MindmapNode, MindmapSnapshot, LayoutTemplate } from '../types.ts';

const STORAGE_KEY = 'mindmap-data';

interface PersistedData extends MindmapSnapshot {
  layoutTemplate?: LayoutTemplate;
}

export function saveMindmap(state: PersistedData): void {
  try {
    const data = JSON.stringify({
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    });
    localStorage.setItem(STORAGE_KEY, data);
  } catch {
    // silently fail if localStorage is full or unavailable
  }
}

export function loadMindmap(): PersistedData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const data: unknown = JSON.parse(raw);
    if (!isValidSnapshot(data)) return null;

    const obj = data as unknown as Record<string, unknown>;
    const lt = obj.layoutTemplate;
    return {
      ...(data as MindmapSnapshot),
      layoutTemplate: (lt === 'classic' || lt === 'clean') ? lt : undefined,
    };
  } catch {
    return null;
  }
}

function isValidSnapshot(data: unknown): data is MindmapSnapshot {
  if (typeof data !== 'object' || data === null) return false;

  const obj = data as Record<string, unknown>;
  if (typeof obj.rootId !== 'string') return false;
  if (typeof obj.nodes !== 'object' || obj.nodes === null) return false;

  const nodes = obj.nodes as Record<string, unknown>;

  // rootId must exist in nodes
  if (!(obj.rootId in nodes)) return false;

  // validate each node
  for (const [id, nodeRaw] of Object.entries(nodes)) {
    if (!isValidNode(nodeRaw, id)) return false;
  }

  // validate all children references point to existing nodes
  for (const nodeRaw of Object.values(nodes)) {
    const node = nodeRaw as MindmapNode;
    for (const childId of node.children) {
      if (!(childId in nodes)) return false;
    }
  }

  // validate root has null parentId
  const root = nodes[obj.rootId] as MindmapNode;
  if (root.parentId !== null) return false;

  return true;
}

function isValidNode(node: unknown, expectedId: string): node is MindmapNode {
  if (typeof node !== 'object' || node === null) return false;

  const n = node as Record<string, unknown>;
  return (
    n.id === expectedId &&
    typeof n.text === 'string' &&
    (n.parentId === null || typeof n.parentId === 'string') &&
    Array.isArray(n.children) &&
    n.children.every((c: unknown) => typeof c === 'string') &&
    typeof n.color === 'string' &&
    typeof n.collapsed === 'boolean'
  );
}
