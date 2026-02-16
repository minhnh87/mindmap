import { useEffect, useRef } from 'react';
import { useMindmap, generateId } from '../store/MindmapContext.tsx';
import { useEditing } from '../store/EditingContext.tsx';
import type { MindmapNode } from '../types.ts';

function collectSubtreeIds(nodes: Record<string, MindmapNode>, nodeId: string): string[] {
  const node = nodes[nodeId];
  if (!node) return [];
  const result: string[] = [];
  for (const childId of node.children) {
    result.push(childId);
    result.push(...collectSubtreeIds(nodes, childId));
  }
  return result;
}

interface KeyboardHandlerProps {
  notesNodeId?: string | null;
  onToggleNotes?: (nodeId: string) => void;
  onOpenEmojiPicker?: (nodeId: string) => void;
}

export function KeyboardHandler({ notesNodeId, onToggleNotes, onOpenEmojiPicker }: KeyboardHandlerProps = {}) {
  const { state, dispatch } = useMindmap();
  const { selectedNodeId, setSelectedNodeId, editingNodeId, setEditingNodeId } = useEditing();
  const clipboardRef = useRef<{ rootNode: MindmapNode; nodes: Record<string, MindmapNode> } | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isEditing = editingNodeId !== null;

      const isMeta = e.metaKey || e.ctrlKey;

      // Undo/Redo work even without a selection
      // Undo: Ctrl+Z / Cmd+Z (without shift)
      if (isMeta && !e.shiftKey && e.key === 'z') {
        e.preventDefault();
        dispatch({ type: 'UNDO' });
        return;
      }

      // Redo: Ctrl+Shift+Z / Cmd+Shift+Z
      if (isMeta && e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        dispatch({ type: 'REDO' });
        return;
      }

      // Copy — Ctrl+C / Cmd+C (works with a selection, not during editing)
      if (isMeta && e.key === 'c' && !isEditing) {
        if (!selectedNodeId) return;
        const rootNode = state.nodes[selectedNodeId];
        if (!rootNode) return;

        const subtreeIds = collectSubtreeIds(state.nodes, selectedNodeId);
        const allIds = [selectedNodeId, ...subtreeIds];
        const nodesCopy: Record<string, MindmapNode> = {};
        for (const id of allIds) {
          nodesCopy[id] = { ...state.nodes[id] };
        }
        clipboardRef.current = { rootNode: { ...rootNode }, nodes: nodesCopy };
        return; // Don't prevent default — let browser handle its own clipboard
      }

      // Paste — Ctrl+V / Cmd+V (works with a selection, not during editing)
      if (isMeta && e.key === 'v' && !isEditing) {
        e.preventDefault();
        if (!selectedNodeId || !clipboardRef.current) return;

        const { rootNode, nodes: copiedNodes } = clipboardRef.current;
        const idMap = new Map<string, string>();

        for (const oldId of Object.keys(copiedNodes)) {
          idMap.set(oldId, crypto.randomUUID());
        }

        const newNodes: Record<string, MindmapNode> = {};
        for (const [oldId, node] of Object.entries(copiedNodes)) {
          const newId = idMap.get(oldId)!;
          newNodes[newId] = {
            ...node,
            id: newId,
            parentId: node.parentId ? (idMap.get(node.parentId) ?? selectedNodeId) : selectedNodeId,
            children: node.children.map(childId => idMap.get(childId)!).filter(Boolean),
          };
        }

        const newRootId = idMap.get(rootNode.id)!;
        newNodes[newRootId].parentId = selectedNodeId;

        dispatch({
          type: 'PASTE_SUBTREE',
          targetParentId: selectedNodeId,
          newNodes,
          newRootId,
        });
        return;
      }

      // Don't handle shortcuts when focus is in a textarea/input outside the SVG (e.g. notes panel)
      const active = document.activeElement;
      if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') && !active.closest('svg')) {
        return;
      }

      // During editing, suppress Tab (prevent focus escape) but let other keys through
      // (Escape, Enter, and Tab are handled by the inline editor)
      if (isEditing) {
        if (e.key === 'Tab') {
          e.preventDefault();
        }
        return;
      }

      // No selected node — nothing to do
      if (!selectedNodeId) return;

      const node = state.nodes[selectedNodeId];
      if (!node) return;

      // Don't handle other shortcuts if a modifier is held
      if (isMeta || e.altKey) return;

      switch (e.key) {
        case 'Tab': {
          e.preventDefault();
          if (e.shiftKey) {
            // Shift+Tab: add parent node (wrap selected node)
            if (selectedNodeId === state.rootId) break;
            const newId = generateId();
            dispatch({ type: 'ADD_PARENT', nodeId: selectedNodeId, newId });
            setSelectedNodeId(newId);
            setEditingNodeId(newId);
          } else {
            // Tab: add child node
            const newId = generateId();
            dispatch({ type: 'ADD_CHILD', parentId: selectedNodeId, newId });
            setSelectedNodeId(newId);
            setEditingNodeId(newId);
          }
          break;
        }

        case 'Enter': {
          e.preventDefault();
          // Root node: just start editing (can't add sibling)
          if (!node.parentId) {
            setEditingNodeId(selectedNodeId);
            break;
          }
          const newId = generateId();
          dispatch({ type: 'ADD_SIBLING', nodeId: selectedNodeId, newId });
          setSelectedNodeId(newId);
          setEditingNodeId(newId);
          break;
        }

        case 'Delete':
        case 'Backspace': {
          e.preventDefault();
          // Cannot delete root
          if (selectedNodeId === state.rootId) break;
          const parentId = node.parentId;
          dispatch({ type: 'DELETE_NODE', nodeId: selectedNodeId });
          setSelectedNodeId(parentId);
          break;
        }

        case 'Escape': {
          setSelectedNodeId(null);
          break;
        }

        case ' ': {
          e.preventDefault();
          dispatch({ type: 'TOGGLE_COLLAPSE', nodeId: selectedNodeId });
          break;
        }

        case 'n':
        case 'N': {
          if (onToggleNotes) {
            e.preventDefault();
            onToggleNotes(selectedNodeId);
          }
          break;
        }

        case 'i':
        case 'I': {
          if (onOpenEmojiPicker) {
            e.preventDefault();
            onOpenEmojiPicker(selectedNodeId);
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodeId, editingNodeId, state, dispatch, setSelectedNodeId, setEditingNodeId, notesNodeId, onToggleNotes, onOpenEmojiPicker]);

  return null;
}
