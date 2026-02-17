import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import type { MindmapNode, MindmapSnapshot, MindmapState, LayoutTemplate, MindmapMeta } from '../types.ts';
import { BRANCH_COLORS } from './defaults.ts';
import { defaultState } from './defaults.ts';
import {
  loadMindmapList,
  saveMindmapList,
  loadMindmapById,
  saveMindmapById,
  migrateOldData,
  getActiveId,
  setActiveId,
} from './persistence.ts';

// ── Actions ──────────────────────────────────────────────

type Action =
  | { type: 'ADD_CHILD'; parentId: string; newId?: string }
  | { type: 'ADD_SIBLING'; nodeId: string; newId?: string }
  | { type: 'ADD_PARENT'; nodeId: string; newId?: string }
  | { type: 'DELETE_NODE'; nodeId: string }
  | { type: 'UPDATE_TEXT'; nodeId: string; text: string }
  | { type: 'UPDATE_NOTES'; nodeId: string; notes: string }
  | { type: 'UPDATE_ICON'; nodeId: string; icon: string }
  | { type: 'TOGGLE_COLLAPSE'; nodeId: string }
  | { type: 'MOVE_NODE'; nodeId: string; newParentId: string; insertIndex?: number }
  | { type: 'RESIZE_NODE'; nodeId: string; width?: number; height?: number }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'LOAD'; snapshot: MindmapSnapshot }
  | { type: 'PASTE_SUBTREE'; targetParentId: string; newNodes: Record<string, MindmapNode>; newRootId: string }
  | { type: 'SET_TEMPLATE'; template: LayoutTemplate }
  | { type: 'SWITCH_MINDMAP'; id: string; snapshot: MindmapSnapshot; name: string; layoutTemplate: LayoutTemplate }
  | { type: 'CREATE_MINDMAP'; id: string; name: string }
  | { type: 'DELETE_MINDMAP'; id: string; switchToId: string; switchToSnapshot: MindmapSnapshot; switchToName: string; switchToTemplate: LayoutTemplate }
  | { type: 'RENAME_MINDMAP'; name: string }
  | { type: 'IMPORT_MINDMAP'; id: string; name: string; snapshot: MindmapSnapshot; layoutTemplate: LayoutTemplate };

// ── Helpers ──────────────────────────────────────────────

let idCounter = Date.now();
export function generateId(): string {
  return `node-${idCounter++}`;
}

function getDepth(nodes: Record<string, MindmapNode>, nodeId: string): number {
  let depth = 0;
  let current = nodes[nodeId];
  while (current?.parentId) {
    depth++;
    current = nodes[current.parentId];
  }
  return depth;
}

function colorForDepth(depth: number): string {
  if (depth === 0) return '#4EADEA';
  return BRANCH_COLORS[(depth - 1) % BRANCH_COLORS.length];
}

function snapshot(state: MindmapState): MindmapSnapshot {
  return { nodes: state.nodes, rootId: state.rootId };
}

function pushHistory(state: MindmapState): Pick<MindmapState, 'history' | 'future'> {
  return {
    history: [...state.history, snapshot(state)],
    future: [],
  };
}

function isDescendant(
  nodes: Record<string, MindmapNode>,
  ancestorId: string,
  nodeId: string,
): boolean {
  let current = nodes[nodeId];
  while (current) {
    if (current.id === ancestorId) return true;
    if (!current.parentId) break;
    current = nodes[current.parentId];
  }
  return false;
}

function collectSubtreeIds(
  nodes: Record<string, MindmapNode>,
  nodeId: string,
): string[] {
  const ids: string[] = [nodeId];
  const node = nodes[nodeId];
  if (node) {
    for (const childId of node.children) {
      ids.push(...collectSubtreeIds(nodes, childId));
    }
  }
  return ids;
}

// ── Reducer ──────────────────────────────────────────────

function reducer(state: MindmapState, action: Action): MindmapState {
  switch (action.type) {
    case 'ADD_CHILD': {
      const parent = state.nodes[action.parentId];
      if (!parent) return state;

      const newId = action.newId ?? generateId();
      const depth = getDepth(state.nodes, action.parentId) + 1;
      const newNode: MindmapNode = {
        id: newId,
        text: 'New Topic',
        parentId: action.parentId,
        children: [],
        color: colorForDepth(depth),
        collapsed: false,
      };

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [newId]: newNode,
          [action.parentId]: {
            ...parent,
            children: [...parent.children, newId],
          },
        },
      };
    }

    case 'ADD_SIBLING': {
      const node = state.nodes[action.nodeId];
      if (!node || !node.parentId) return state; // cannot add sibling to root

      const parent = state.nodes[node.parentId];
      if (!parent) return state;

      const newId = action.newId ?? generateId();
      const depth = getDepth(state.nodes, node.id);
      const newNode: MindmapNode = {
        id: newId,
        text: 'New Topic',
        parentId: node.parentId,
        children: [],
        color: colorForDepth(depth),
        collapsed: false,
      };

      const siblingIndex = parent.children.indexOf(action.nodeId);
      const newChildren = [...parent.children];
      newChildren.splice(siblingIndex + 1, 0, newId);

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [newId]: newNode,
          [node.parentId]: { ...parent, children: newChildren },
        },
      };
    }

    case 'ADD_PARENT': {
      const node = state.nodes[action.nodeId];
      if (!node || !node.parentId) return state; // cannot add parent above root

      const grandparent = state.nodes[node.parentId];
      if (!grandparent) return state;

      const newId = action.newId ?? generateId();
      const depth = getDepth(state.nodes, node.parentId) + 1;

      // New node takes the selected node's place in grandparent's children
      const indexInParent = grandparent.children.indexOf(action.nodeId);
      const newChildren = [...grandparent.children];
      newChildren[indexInParent] = newId;

      // New node becomes parent of the selected node
      const newNode: MindmapNode = {
        id: newId,
        text: 'New Topic',
        parentId: node.parentId,
        children: [action.nodeId],
        color: colorForDepth(depth),
        collapsed: false,
      };

      // Selected node's parentId changes to the new node
      const updatedNode = { ...node, parentId: newId };

      const updatedNodes: Record<string, MindmapNode> = {
        ...state.nodes,
        [newId]: newNode,
        [action.nodeId]: updatedNode,
        [node.parentId]: { ...grandparent, children: newChildren },
      };

      // Recolor the selected node and its subtree (depth increased by 1)
      const subtreeIds = collectSubtreeIds(updatedNodes, action.nodeId);
      for (const id of subtreeIds) {
        const d = getDepth(updatedNodes, id);
        updatedNodes[id] = { ...updatedNodes[id], color: colorForDepth(d) };
      }

      return {
        ...state,
        ...pushHistory(state),
        nodes: updatedNodes,
      };
    }

    case 'DELETE_NODE': {
      if (action.nodeId === state.rootId) return state; // cannot delete root

      const node = state.nodes[action.nodeId];
      if (!node || !node.parentId) return state;

      const subtreeIds = collectSubtreeIds(state.nodes, action.nodeId);
      const newNodes = { ...state.nodes };
      for (const id of subtreeIds) {
        delete newNodes[id];
      }

      // clean parent's children array
      const parent = newNodes[node.parentId];
      if (parent) {
        newNodes[node.parentId] = {
          ...parent,
          children: parent.children.filter((id) => id !== action.nodeId),
        };
      }

      return {
        ...state,
        ...pushHistory(state),
        nodes: newNodes,
      };
    }

    case 'UPDATE_TEXT': {
      const node = state.nodes[action.nodeId];
      if (!node) return state;

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [action.nodeId]: { ...node, text: action.text },
        },
      };
    }

    case 'UPDATE_NOTES': {
      const node = state.nodes[action.nodeId];
      if (!node) return state;

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [action.nodeId]: { ...node, notes: action.notes },
        },
      };
    }

    case 'UPDATE_ICON': {
      const node = state.nodes[action.nodeId];
      if (!node) return state;

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [action.nodeId]: { ...node, icon: action.icon || undefined },
        },
      };
    }

    case 'TOGGLE_COLLAPSE': {
      const node = state.nodes[action.nodeId];
      if (!node) return state;

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [action.nodeId]: { ...node, collapsed: !node.collapsed },
        },
      };
    }

    case 'MOVE_NODE': {
      const node = state.nodes[action.nodeId];
      if (!node || !node.parentId) return state; // cannot move root
      if (action.nodeId === action.newParentId) return state; // cannot move to self
      if (isDescendant(state.nodes, action.nodeId, action.newParentId)) {
        return state; // cannot move to descendant (cycle)
      }

      const oldParent = state.nodes[node.parentId];
      const newParent = state.nodes[action.newParentId];
      if (!oldParent || !newParent) return state;

      const sameParent = node.parentId === action.newParentId;

      // Build new children for the new parent
      // First remove the node from the parent's children (works for both same and different parent)
      const filteredChildren = newParent.children.filter((id) => id !== action.nodeId);
      let newChildren: string[];
      if (action.insertIndex !== undefined) {
        newChildren = [...filteredChildren];
        newChildren.splice(action.insertIndex, 0, action.nodeId);
      } else {
        newChildren = [...filteredChildren, action.nodeId];
      }

      const updatedNodes: Record<string, MindmapNode> = {
        ...state.nodes,
        [action.nodeId]: { ...node, parentId: action.newParentId },
        [action.newParentId]: {
          ...newParent,
          children: newChildren,
        },
      };

      // If different parent, also remove from old parent's children
      if (!sameParent) {
        updatedNodes[node.parentId] = {
          ...oldParent,
          children: oldParent.children.filter((id) => id !== action.nodeId),
        };
      }

      // Recolor only when moving to a different parent
      if (!sameParent) {
        const subtreeIds = collectSubtreeIds(updatedNodes, action.nodeId);
        for (const id of subtreeIds) {
          const depth = getDepth(updatedNodes, id);
          updatedNodes[id] = { ...updatedNodes[id], color: colorForDepth(depth) };
        }
      }

      return {
        ...state,
        ...pushHistory(state),
        nodes: updatedNodes,
      };
    }

    case 'RESIZE_NODE': {
      const node = state.nodes[action.nodeId];
      if (!node) return state;

      const MIN_W = 80;
      const MIN_H = 36;
      const customWidth = action.width != null ? Math.max(MIN_W, action.width) : node.customWidth;
      const customHeight = action.height != null ? Math.max(MIN_H, action.height) : node.customHeight;

      return {
        ...state,
        ...pushHistory(state),
        nodes: {
          ...state.nodes,
          [action.nodeId]: { ...node, customWidth, customHeight },
        },
      };
    }

    case 'UNDO': {
      if (state.history.length === 0) return state;
      const prev = state.history[state.history.length - 1];
      return {
        ...state,
        nodes: prev.nodes,
        rootId: prev.rootId,
        history: state.history.slice(0, -1),
        future: [snapshot(state), ...state.future],
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        nodes: next.nodes,
        rootId: next.rootId,
        history: [...state.history, snapshot(state)],
        future: state.future.slice(1),
      };
    }

    case 'PASTE_SUBTREE': {
      const parent = state.nodes[action.targetParentId];
      if (!parent) return state;

      const updatedParent = {
        ...parent,
        children: [...parent.children, action.newRootId],
      };

      const updatedNodes: Record<string, MindmapNode> = {
        ...state.nodes,
        [action.targetParentId]: updatedParent,
      };

      for (const [id, node] of Object.entries(action.newNodes)) {
        const depth = getDepth({ ...updatedNodes, ...action.newNodes }, id);
        updatedNodes[id] = { ...node, color: colorForDepth(depth) };
      }

      return {
        ...state,
        ...pushHistory(state),
        nodes: updatedNodes,
      };
    }

    case 'SET_TEMPLATE': {
      return { ...state, layoutTemplate: action.template };
    }

    case 'LOAD': {
      return {
        ...state,
        nodes: action.snapshot.nodes,
        rootId: action.snapshot.rootId,
        history: [],
        future: [],
      };
    }

    case 'SWITCH_MINDMAP': {
      return {
        nodes: action.snapshot.nodes,
        rootId: action.snapshot.rootId,
        history: [],
        future: [],
        layoutTemplate: action.layoutTemplate,
        currentMindmapId: action.id,
        mindmapName: action.name,
      };
    }

    case 'CREATE_MINDMAP': {
      return {
        ...defaultState,
        currentMindmapId: action.id,
        mindmapName: action.name,
      };
    }

    case 'DELETE_MINDMAP': {
      return {
        nodes: action.switchToSnapshot.nodes,
        rootId: action.switchToSnapshot.rootId,
        history: [],
        future: [],
        layoutTemplate: action.switchToTemplate,
        currentMindmapId: action.switchToId,
        mindmapName: action.switchToName,
      };
    }

    case 'RENAME_MINDMAP': {
      return { ...state, mindmapName: action.name };
    }

    case 'IMPORT_MINDMAP': {
      return {
        nodes: action.snapshot.nodes,
        rootId: action.snapshot.rootId,
        history: [],
        future: [],
        layoutTemplate: action.layoutTemplate,
        currentMindmapId: action.id,
        mindmapName: action.name,
      };
    }
  }
}

// ── Context ──────────────────────────────────────────────

interface MindmapContextValue {
  state: MindmapState;
  dispatch: React.Dispatch<Action>;
}

const MindmapContext = createContext<MindmapContextValue | null>(null);

export function MindmapProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, defaultState);
  const initializedRef = useRef(false);

  // Async initialization: migrate data and load persisted mindmap
  useEffect(() => {
    let cancelled = false;
    async function init() {
      let list = await loadMindmapList();

      // Migration: old single-mindmap format
      if (list.length === 0) {
        const migrated = await migrateOldData();
        if (migrated) {
          const meta: MindmapMeta = {
            id: migrated.id,
            name: 'My Mindmap',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          list = [meta];
          await saveMindmapList(list);
          await saveMindmapById(migrated.id, migrated.data);
          await setActiveId(migrated.id);
          if (!cancelled) {
            dispatch({
              type: 'SWITCH_MINDMAP',
              id: migrated.id,
              snapshot: { nodes: migrated.data.nodes, rootId: migrated.data.rootId },
              name: 'My Mindmap',
              layoutTemplate: migrated.data.layoutTemplate ?? 'classic',
            });
          }
          return;
        }
      }

      // If we have a list, load the active mindmap
      if (list.length > 0) {
        const activeId = (await getActiveId()) || list[0].id;
        const data = await loadMindmapById(activeId);
        const meta = list.find(m => m.id === activeId) || list[0];
        if (data && !cancelled) {
          dispatch({
            type: 'SWITCH_MINDMAP',
            id: meta.id,
            snapshot: { nodes: data.nodes, rootId: data.rootId },
            name: meta.name,
            layoutTemplate: data.layoutTemplate ?? 'classic',
          });
        }
        return;
      }

      // Fresh start: create first mindmap
      const newId = crypto.randomUUID();
      const meta: MindmapMeta = {
        id: newId,
        name: 'Untitled Mindmap',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveMindmapList([meta]);
      await setActiveId(newId);
      if (!cancelled) {
        dispatch({ type: 'CREATE_MINDMAP', id: newId, name: 'Untitled Mindmap' });
      }
    }
    init().then(() => { initializedRef.current = true; });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist on every state change (fire-and-forget)
  useEffect(() => {
    if (!initializedRef.current) return;
    saveMindmapById(state.currentMindmapId, {
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    }).catch(() => {});

    // Also update the list's updatedAt timestamp
    (async () => {
      const list = await loadMindmapList();
      const idx = list.findIndex(m => m.id === state.currentMindmapId);
      if (idx >= 0) {
        list[idx].updatedAt = Date.now();
        list[idx].name = state.mindmapName;
        await saveMindmapList(list);
      }
      await setActiveId(state.currentMindmapId);
    })().catch(() => {});
  }, [state.nodes, state.rootId, state.layoutTemplate, state.currentMindmapId, state.mindmapName]);

  return (
    <MindmapContext.Provider value={{ state, dispatch }}>
      {children}
    </MindmapContext.Provider>
  );
}

export function useMindmap(): MindmapContextValue {
  const ctx = useContext(MindmapContext);
  if (!ctx) {
    throw new Error('useMindmap must be used within a MindmapProvider');
  }
  return ctx;
}
