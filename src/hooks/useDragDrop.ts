import { useState, useRef, useCallback } from 'react';
import type { MindmapNode } from '../types';

export const DRAG_THRESHOLD = 5;

// Check if candidateId is the same as ancestorId or a descendant of it
export function isDescendantOf(
  nodes: Record<string, MindmapNode>,
  ancestorId: string,
  candidateId: string,
): boolean {
  if (candidateId === ancestorId) return true;
  const node = nodes[ancestorId];
  if (!node) return false;
  for (const childId of node.children) {
    if (isDescendantOf(nodes, childId, candidateId)) return true;
  }
  return false;
}

export interface DropIndicator {
  parentId: string;
  index: number;
  y: number;
  x: number;
  width: number;
}

export interface DragState {
  nodeId: string;
  startX: number;
  startY: number;
  active: boolean;
  cursorX: number;
  cursorY: number;
  dropTargetId: string | null;
  dropIndicator: DropIndicator | null;
}

interface LayoutResult {
  x: number;
  y: number;
  width: number;
  height: number;
  depth?: number;
}

interface UseDragDropOptions {
  state: { nodes: Record<string, MindmapNode>; rootId: string };
  dispatch: (action: any) => void;
  layoutMap: Map<string, LayoutResult>;
  zoom: number;
  pan: { x: number; y: number };
  svgRef: React.RefObject<SVGSVGElement | null>;
  editingNodeId: string | null;
  commitEdit: () => void;
  setSelectedNodeId: (id: string | null) => void;
  isPanning: React.MutableRefObject<boolean>;
  didDrag: React.MutableRefObject<boolean>;
  lastMouse: React.MutableRefObject<{ x: number; y: number }>;
}

export function useDragDrop({
  state,
  dispatch,
  layoutMap,
  zoom,
  pan,
  svgRef,
  editingNodeId,
  commitEdit,
  setSelectedNodeId,
  isPanning,
  didDrag,
  lastMouse,
}: UseDragDropOptions) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const pendingDrag = useRef<{ nodeId: string; startX: number; startY: number } | null>(null);

  // Compute drop target or drop indicator based on cursor position relative to hovered node
  const computeDropInfo = useCallback((clientX: number, clientY: number, dragNodeId: string): {
    dropTargetId: string | null;
    dropIndicator: DropIndicator | null;
  } => {
    const svg = svgRef.current;
    if (!svg) return { dropTargetId: null, dropIndicator: null };

    const rect = svg.getBoundingClientRect();
    const svgX = (clientX - rect.left - pan.x) / zoom;
    const svgY = (clientY - rect.top - pan.y) / zoom;

    // Find which node the cursor is over
    let hoveredNodeId: string | null = null;
    let hoveredLayout: { x: number; y: number; width: number; height: number } | null = null;
    for (const [nodeId, layout] of layoutMap.entries()) {
      if (
        svgX >= layout.x &&
        svgX <= layout.x + layout.width &&
        svgY >= layout.y &&
        svgY <= layout.y + layout.height
      ) {
        hoveredNodeId = nodeId;
        hoveredLayout = layout;
        break;
      }
    }

    if (!hoveredNodeId || !hoveredLayout) {
      return { dropTargetId: null, dropIndicator: null };
    }

    // Can't drop on self or descendant
    if (hoveredNodeId === dragNodeId || isDescendantOf(state.nodes, dragNodeId, hoveredNodeId)) {
      return { dropTargetId: null, dropIndicator: null };
    }

    const hoveredNode = state.nodes[hoveredNodeId];
    if (!hoveredNode) return { dropTargetId: null, dropIndicator: null };

    // Determine zone: top 20%, middle 60%, bottom 20%
    const relativeY = svgY - hoveredLayout.y;
    const edgeSize = hoveredLayout.height * 0.2;
    const isTopEdge = relativeY < edgeSize;
    const isBottomEdge = relativeY > hoveredLayout.height - edgeSize;

    if ((isTopEdge || isBottomEdge) && hoveredNode.parentId) {
      // Edge zone → reorder/insert as sibling
      const parentNode = state.nodes[hoveredNode.parentId];
      if (!parentNode) return { dropTargetId: hoveredNodeId, dropIndicator: null };

      const siblingIndex = parentNode.children.indexOf(hoveredNodeId);
      if (siblingIndex === -1) return { dropTargetId: hoveredNodeId, dropIndicator: null };

      // Compute insert index
      let insertIndex: number;
      if (isTopEdge) {
        insertIndex = siblingIndex;
      } else {
        insertIndex = siblingIndex + 1;
      }

      // Check if this would be a no-op (same parent, same or adjacent position)
      const dragNode = state.nodes[dragNodeId];
      if (dragNode && dragNode.parentId === hoveredNode.parentId) {
        const currentIndex = parentNode.children.indexOf(dragNodeId);
        // After removing the dragged node, indices shift down for items after it
        // Compute effective index after removal
        const effectiveIndex = insertIndex > currentIndex ? insertIndex - 1 : insertIndex;
        if (effectiveIndex === currentIndex) {
          return { dropTargetId: null, dropIndicator: null };
        }
      }

      // Calculate indicator Y position
      let indicatorY: number;
      if (isTopEdge) {
        // Find the node above (previous sibling)
        if (siblingIndex > 0) {
          const prevSiblingId = parentNode.children[siblingIndex - 1];
          const prevLayout = layoutMap.get(prevSiblingId);
          if (prevLayout) {
            indicatorY = (prevLayout.y + prevLayout.height + hoveredLayout.y) / 2;
          } else {
            indicatorY = hoveredLayout.y - 10;
          }
        } else {
          indicatorY = hoveredLayout.y - 10;
        }
      } else {
        // Find the node below (next sibling)
        if (siblingIndex < parentNode.children.length - 1) {
          const nextSiblingId = parentNode.children[siblingIndex + 1];
          const nextLayout = layoutMap.get(nextSiblingId);
          if (nextLayout) {
            indicatorY = (hoveredLayout.y + hoveredLayout.height + nextLayout.y) / 2;
          } else {
            indicatorY = hoveredLayout.y + hoveredLayout.height + 10;
          }
        } else {
          indicatorY = hoveredLayout.y + hoveredLayout.height + 10;
        }
      }

      return {
        dropTargetId: null,
        dropIndicator: {
          parentId: hoveredNode.parentId,
          index: insertIndex,
          y: indicatorY,
          x: hoveredLayout.x,
          width: hoveredLayout.width,
        },
      };
    }

    // Middle zone → re-parent (existing behavior)
    return { dropTargetId: hoveredNodeId, dropIndicator: null };
  }, [layoutMap, pan, zoom, state.nodes, svgRef]);

  // Drag-and-drop: node mousedown
  const handleNodeMouseDown = useCallback((nodeId: string, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    // Don't start drag on root node or during editing
    if (nodeId === state.rootId) return;
    if (editingNodeId === nodeId) return;

    e.stopPropagation();
    pendingDrag.current = { nodeId, startX: e.clientX, startY: e.clientY };
    // Also set up for potential click (still need panning base)
    isPanning.current = false;
    didDrag.current = false;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  }, [state.rootId, editingNodeId, isPanning, didDrag, lastMouse]);

  // Mouse move handler for drag operations
  const dragMouseMove = useCallback((e: React.MouseEvent) => {
    // Check if we have a pending drag that needs to become active
    if (pendingDrag.current && !drag?.active) {
      const dx = e.clientX - pendingDrag.current.startX;
      const dy = e.clientY - pendingDrag.current.startY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= DRAG_THRESHOLD) {
        // Activate drag
        const dropInfo = computeDropInfo(e.clientX, e.clientY, pendingDrag.current.nodeId);
        setDrag({
          nodeId: pendingDrag.current.nodeId,
          startX: pendingDrag.current.startX,
          startY: pendingDrag.current.startY,
          active: true,
          cursorX: e.clientX,
          cursorY: e.clientY,
          dropTargetId: dropInfo.dropTargetId,
          dropIndicator: dropInfo.dropIndicator,
        });
        didDrag.current = true;
        return true;
      }
      return true; // consumed (pending drag in progress)
    }

    // Active drag — update cursor and drop target
    if (drag?.active) {
      const dropInfo = computeDropInfo(e.clientX, e.clientY, drag.nodeId);
      setDrag((prev) => prev ? {
        ...prev,
        cursorX: e.clientX,
        cursorY: e.clientY,
        dropTargetId: dropInfo.dropTargetId,
        dropIndicator: dropInfo.dropIndicator,
      } : null);
      return true;
    }

    return false; // not consumed
  }, [drag, computeDropInfo, didDrag]);

  // Mouse up handler for drag operations
  const dragMouseUp = useCallback(() => {
    // Handle drag drop
    if (drag?.active) {
      if (drag.dropIndicator) {
        dispatch({
          type: 'MOVE_NODE',
          nodeId: drag.nodeId,
          newParentId: drag.dropIndicator.parentId,
          insertIndex: drag.dropIndicator.index,
        });
      } else if (drag.dropTargetId) {
        dispatch({ type: 'MOVE_NODE', nodeId: drag.nodeId, newParentId: drag.dropTargetId });
      }
      setDrag(null);
      pendingDrag.current = null;
      return true;
    }

    // Cancel pending drag (was a click, not a drag)
    if (pendingDrag.current) {
      // Treat as a click — select the node
      const nodeId = pendingDrag.current.nodeId;
      if (editingNodeId && editingNodeId !== nodeId) {
        commitEdit();
      }
      setSelectedNodeId(nodeId);
      pendingDrag.current = null;
      return true;
    }

    return false; // not consumed
  }, [drag, dispatch, editingNodeId, commitEdit, setSelectedNodeId]);

  return {
    drag,
    pendingDrag,
    handleNodeMouseDown,
    dragMouseMove,
    dragMouseUp,
  };
}
