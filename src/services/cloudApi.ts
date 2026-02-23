import { get, set } from 'idb-keyval';
import type { MindmapMeta } from '../types.ts';
import type { PersistedData } from '../store/persistence.ts';

const API_BASE = 'https://frog-faithful-puma.ngrok-free.app';
const API_SET = `${API_BASE}/redisorj32hro32h/set`;
const API_GET = `${API_BASE}/redisorj32hro32h/get`;
const CLOUD_KEY = 'gitmind-backup';
const HEADERS = { 'ngrok-skip-browser-warning': '1' };

const LIST_KEY = 'mindmap-list';
const ACTIVE_KEY = 'mindmap-active-id';
const DATA_PREFIX = 'mindmap-data-';

interface CloudBackup {
  list: MindmapMeta[];
  activeId: string | null;
  mindmaps: Record<string, PersistedData>;
}

export async function cloudSave(): Promise<void> {
  // Collect all data from IndexedDB
  const list: MindmapMeta[] = (await get(LIST_KEY)) ?? [];
  const activeId: string | null = (await get(ACTIVE_KEY)) ?? null;

  const mindmaps: Record<string, PersistedData> = {};
  for (const meta of list) {
    const data = await get(DATA_PREFIX + meta.id);
    if (data) {
      mindmaps[meta.id] = data as PersistedData;
    }
  }

  const backup: CloudBackup = { list, activeId, mindmaps };

  const res = await fetch(API_SET, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: CLOUD_KEY, value: JSON.stringify(backup) }),
  });

  if (!res.ok) {
    throw new Error(`Cloud save failed: ${res.status}`);
  }
}

export async function cloudLoad(): Promise<{ activeId: string | null; list: MindmapMeta[] }> {
  const res = await fetch(`${API_GET}?key=${CLOUD_KEY}`, {
    method: 'GET',
    headers: HEADERS,
  });

  if (!res.ok) {
    throw new Error(`Cloud load failed: ${res.status}`);
  }

  const raw = await res.text();
  let backup: CloudBackup;

  try {
    const parsed = JSON.parse(raw);
    // The API may return the value directly as a string, or as an object
    if (typeof parsed === 'string') {
      backup = JSON.parse(parsed);
    } else if (parsed && typeof parsed === 'object' && typeof parsed.data === 'string') {
      backup = JSON.parse(parsed.data);
    } else if (parsed && typeof parsed === 'object' && typeof parsed.value === 'string') {
      backup = JSON.parse(parsed.value);
    } else if (parsed && parsed.list && parsed.mindmaps) {
      backup = parsed;
    } else {
      throw new Error('Unexpected response format');
    }
  } catch (e) {
    throw new Error(`Failed to parse cloud data: ${e instanceof Error ? e.message : e}`);
  }

  if (!backup.list || !Array.isArray(backup.list) || !backup.mindmaps) {
    throw new Error('Invalid backup data structure');
  }

  // Normalize node data — ensure every node has required fields so validation passes
  for (const data of Object.values(backup.mindmaps)) {
    if (data.nodes && typeof data.nodes === 'object') {
      for (const [nodeId, node] of Object.entries(data.nodes)) {
        const n = node as unknown as Record<string, unknown>;
        if (typeof n.color !== 'string') n.color = '';
        if (typeof n.collapsed !== 'boolean') n.collapsed = false;
        if (!Array.isArray(n.children)) n.children = [];
        if (typeof n.text !== 'string') n.text = '';
        if (n.parentId !== null && typeof n.parentId !== 'string') n.parentId = null;
        if (n.id !== nodeId) n.id = nodeId;
      }
    }
  }

  // Write all data to IndexedDB
  await set(LIST_KEY, backup.list);
  if (backup.activeId) {
    await set(ACTIVE_KEY, backup.activeId);
  }

  for (const [id, data] of Object.entries(backup.mindmaps)) {
    await set(DATA_PREFIX + id, data);
  }

  return { activeId: backup.activeId, list: backup.list };
}
