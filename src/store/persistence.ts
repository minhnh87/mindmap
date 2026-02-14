import type { MindmapNode, MindmapSnapshot, LayoutTemplate, MindmapMeta } from '../types.ts';

const OLD_KEY = 'mindmap-data';
const LIST_KEY = 'mindmap-list';
const ACTIVE_KEY = 'mindmap-active-id';
const DATA_PREFIX = 'mindmap-data-';

export interface PersistedData extends MindmapSnapshot {
  layoutTemplate?: LayoutTemplate;
}

// ── Legacy single-mindmap functions (kept for backward compat) ──

export function saveMindmap(state: PersistedData): void {
  try {
    const data = JSON.stringify({
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    });
    localStorage.setItem(OLD_KEY, data);
  } catch {
    // silently fail if localStorage is full or unavailable
  }
}

export function loadMindmap(): PersistedData | null {
  try {
    const raw = localStorage.getItem(OLD_KEY);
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

// ── Validation (exported for import validation) ──

export function isValidSnapshot(data: unknown): data is MindmapSnapshot {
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

// ── Multi-mindmap list management ──

export function loadMindmapList(): MindmapMeta[] {
  try {
    const raw = localStorage.getItem(LIST_KEY);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === 'string' &&
        typeof (item as Record<string, unknown>).name === 'string' &&
        typeof (item as Record<string, unknown>).createdAt === 'number' &&
        typeof (item as Record<string, unknown>).updatedAt === 'number',
    ) as MindmapMeta[];
  } catch {
    return [];
  }
}

export function saveMindmapList(list: MindmapMeta[]): void {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
  } catch {
    // silently fail
  }
}

// ── Per-mindmap data ──

export function loadMindmapById(id: string): PersistedData | null {
  try {
    const raw = localStorage.getItem(DATA_PREFIX + id);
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

export function saveMindmapById(id: string, data: PersistedData): void {
  try {
    localStorage.setItem(
      DATA_PREFIX + id,
      JSON.stringify({
        nodes: data.nodes,
        rootId: data.rootId,
        layoutTemplate: data.layoutTemplate,
      }),
    );
  } catch {
    // silently fail
  }
}

export function deleteMindmapById(id: string): void {
  try {
    localStorage.removeItem(DATA_PREFIX + id);
  } catch {
    // silently fail
  }
}

// ── Active mindmap tracking ──

export function getActiveId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // silently fail
  }
}

// ── Migration from old single-mindmap format ──

export function migrateOldData(): { id: string; data: PersistedData } | null {
  try {
    // Only migrate if old key exists AND new list does NOT
    const hasNewList = localStorage.getItem(LIST_KEY) !== null;
    if (hasNewList) return null;

    const raw = localStorage.getItem(OLD_KEY);
    if (!raw) return null;

    const data: unknown = JSON.parse(raw);
    if (!isValidSnapshot(data)) return null;

    const obj = data as unknown as Record<string, unknown>;
    const lt = obj.layoutTemplate;
    const id = crypto.randomUUID();

    // Remove the old key after successful migration
    localStorage.removeItem(OLD_KEY);

    return {
      id,
      data: {
        ...(data as MindmapSnapshot),
        layoutTemplate: (lt === 'classic' || lt === 'clean') ? lt : undefined,
      },
    };
  } catch {
    return null;
  }
}
