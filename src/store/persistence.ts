import { get, set, del } from 'idb-keyval';
import type { MindmapNode, MindmapSnapshot, LayoutTemplate, MindmapMeta } from '../types.ts';

const OLD_KEY = 'mindmap-data';
const LIST_KEY = 'mindmap-list';
const ACTIVE_KEY = 'mindmap-active-id';
const DATA_PREFIX = 'mindmap-data-';

export interface PersistedData extends MindmapSnapshot {
  layoutTemplate?: LayoutTemplate;
}

// ── Legacy single-mindmap functions (kept for backward compat) ──

export async function saveMindmap(state: PersistedData): Promise<void> {
  try {
    await set(OLD_KEY, {
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    });
  } catch {
    // silently fail if IndexedDB is unavailable
  }
}

export async function loadMindmap(): Promise<PersistedData | null> {
  try {
    const data: unknown = await get(OLD_KEY) ?? null;
    if (!data) return null;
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

export async function loadMindmapList(): Promise<MindmapMeta[]> {
  try {
    const list: unknown = await get(LIST_KEY) ?? null;
    if (!list) return [];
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

export async function saveMindmapList(list: MindmapMeta[]): Promise<void> {
  try {
    await set(LIST_KEY, list);
  } catch {
    // silently fail
  }
}

// ── Per-mindmap data ──

export async function loadMindmapById(id: string): Promise<PersistedData | null> {
  try {
    const data: unknown = await get(DATA_PREFIX + id) ?? null;
    if (!data) return null;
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

export async function saveMindmapById(id: string, data: PersistedData): Promise<void> {
  try {
    await set(DATA_PREFIX + id, {
      nodes: data.nodes,
      rootId: data.rootId,
      layoutTemplate: data.layoutTemplate,
    });
  } catch {
    // silently fail
  }
}

export async function deleteMindmapById(id: string): Promise<void> {
  try {
    await del(DATA_PREFIX + id);
  } catch {
    // silently fail
  }
}

// ── Active mindmap tracking ──

export async function getActiveId(): Promise<string | null> {
  try {
    return await get(ACTIVE_KEY) ?? null;
  } catch {
    return null;
  }
}

export async function setActiveId(id: string): Promise<void> {
  try {
    await set(ACTIVE_KEY, id);
  } catch {
    // silently fail
  }
}

// ── Migration from old single-mindmap format ──

export async function migrateOldData(): Promise<{ id: string; data: PersistedData } | null> {
  try {
    // Only migrate if old key exists AND new list does NOT
    const hasNewList = await get(LIST_KEY);
    if (hasNewList) return null;

    const data: unknown = await get(OLD_KEY) ?? null;
    if (!data) return null;
    if (!isValidSnapshot(data)) return null;

    const obj = data as unknown as Record<string, unknown>;
    const lt = obj.layoutTemplate;
    const id = crypto.randomUUID();

    // Remove the old key after successful migration
    await del(OLD_KEY);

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

