import { useMemo, useRef, useCallback, useEffect, useState } from 'react';
import { useMindmap } from '../store/MindmapContext.tsx';
import { useEditing } from '../store/EditingContext.tsx';
import { useTheme } from '../store/ThemeContext.tsx';
import { computeLayout, getDepthScale } from '../layout/treeLayout.ts';
import { Connector } from './Connector.tsx';
import { MindmapNode, countDescendants } from './MindmapNode.tsx';

const ZOOM_SENSITIVITY = 0.001;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const DRAG_THRESHOLD = 5;
const ZOOM_KEY = 'mindmap-zoom';
const DEFAULT_ZOOM = 1.5;

// Check if candidateId is the same as ancestorId or a descendant of it
function isDescendantOf(
  nodes: Record<string, import('../types.ts').MindmapNode>,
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

interface DropIndicator {
  parentId: string;
  index: number;
  y: number;
  x: number;
  width: number;
}

interface DragState {
  nodeId: string;
  startX: number;
  startY: number;
  active: boolean;
  cursorX: number;
  cursorY: number;
  dropTargetId: string | null;
  dropIndicator: DropIndicator | null;
}

interface MindmapCanvasProps {
  onOpenNotes?: (nodeId: string) => void;
  onOpenEmojiPicker?: (info: { nodeId: string; position: { x: number; y: number } }) => void;
  registerEmojiPickerOpener?: (opener: (nodeId: string) => void) => void;
}

export function MindmapCanvas({ onOpenNotes, onOpenEmojiPicker, registerEmojiPickerOpener }: MindmapCanvasProps) {
  const { state, dispatch } = useMindmap();
  const { selectedNodeId, setSelectedNodeId, editingNodeId, setEditingNodeId } = useEditing();
  const { theme } = useTheme();
  const svgRef = useRef<SVGSVGElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(() => {
    const saved = localStorage.getItem(ZOOM_KEY);
    if (saved) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed >= MIN_ZOOM && parsed <= MAX_ZOOM) {
        return parsed;
      }
    }
    return DEFAULT_ZOOM;
  });
  const isPanning = useRef(false);
  const didDrag = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });
  const [editText, setEditText] = useState('');
  // Track newly added child to auto-select and edit
  const pendingNewChildParent = useRef<string | null>(null);

  // Collapse anchor: track which node was toggled so we can keep it in place
  const collapseAnchor = useRef<{ nodeId: string; oldX: number; oldY: number; oldHeight: number } | null>(null);

  // Drag-and-drop state
  const [drag, setDrag] = useState<DragState | null>(null);
  const pendingDrag = useRef<{ nodeId: string; startX: number; startY: number } | null>(null);

  // Resize state
  const [resizing, setResizing] = useState<{
    nodeId: string;
    handle: 'right' | 'corner';
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
  } | null>(null);
  const [resizePreview, setResizePreview] = useState<{
    nodeId: string;
    width: number;
    height: number;
  } | null>(null);

  const layoutMap = useMemo(() => computeLayout(state), [state]);

  // Auto-center on root node on initial mount
  useEffect(() => {
    const rootLayout = layoutMap.get(state.rootId);
    if (!rootLayout || !svgRef.current) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    setPan({
      x: rect.width / 2 - rootLayout.x - rootLayout.width / 2,
      y: rect.height / 2 - rootLayout.y - rootLayout.height / 2,
    });
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist zoom level to localStorage
  useEffect(() => {
    localStorage.setItem(ZOOM_KEY, String(zoom));
  }, [zoom]);

  // When a new child is added, auto-select and enter edit mode on it
  useEffect(() => {
    if (!pendingNewChildParent.current) return;
    const parentId = pendingNewChildParent.current;
    const parent = state.nodes[parentId];
    if (!parent) return;
    // The newest child is the last one in parent.children
    const newChildId = parent.children[parent.children.length - 1];
    if (newChildId && state.nodes[newChildId]) {
      setSelectedNodeId(newChildId);
      setEditingNodeId(newChildId);
      setEditText(state.nodes[newChildId].text);
      pendingNewChildParent.current = null;
    }
  }, [state.nodes, setSelectedNodeId, setEditingNodeId]);

  // Clean up selection if selected node is deleted
  useEffect(() => {
    if (selectedNodeId && !state.nodes[selectedNodeId]) {
      setSelectedNodeId(null);
      setEditingNodeId(null);
    }
  }, [state.nodes, selectedNodeId, setSelectedNodeId, setEditingNodeId]);

  // Anchor pan on collapse/expand: keep the toggled node in the same screen position
  useEffect(() => {
    if (!collapseAnchor.current) return;
    const { nodeId, oldY, oldHeight, oldX } = collapseAnchor.current;
    const newLayout = layoutMap.get(nodeId);
    if (!newLayout) {
      collapseAnchor.current = null;
      return;
    }
    const oldCenterY = oldY + oldHeight / 2;
    const newCenterY = newLayout.y + newLayout.height / 2;
    const deltaY = newCenterY - oldCenterY;
    const deltaX = newLayout.x - oldX;
    if (Math.abs(deltaY) > 0.1 || Math.abs(deltaX) > 0.1) {
      setPan(prev => ({
        x: prev.x - deltaX * zoom,
        y: prev.y - deltaY * zoom,
      }));
    }
    collapseAnchor.current = null;
  }, [layoutMap, zoom]);

  const startEditing = useCallback((nodeId: string) => {
    const node = state.nodes[nodeId];
    if (!node) return;
    setEditingNodeId(nodeId);
    setEditText(node.text);
  }, [state.nodes, setEditingNodeId]);

  const commitEdit = useCallback(() => {
    if (editingNodeId && editText.trim()) {
      dispatch({ type: 'UPDATE_TEXT', nodeId: editingNodeId, text: editText.trim() });
    }
    setEditingNodeId(null);
  }, [editingNodeId, editText, dispatch, setEditingNodeId]);

  const cancelEdit = useCallback(() => {
    setEditingNodeId(null);
  }, [setEditingNodeId]);

  const handleOpenEmojiPicker = useCallback((nodeId: string) => {
    const nodeLayout = layoutMap.get(nodeId);
    if (!nodeLayout || !svgRef.current || !onOpenEmojiPicker) return;

    const svgRect = svgRef.current.getBoundingClientRect();
    const screenX = nodeLayout.x * zoom + pan.x + svgRect.left;
    const screenY = (nodeLayout.y + nodeLayout.height) * zoom + pan.y + svgRect.top + 8;

    onOpenEmojiPicker({ nodeId, position: { x: screenX, y: screenY } });
  }, [layoutMap, zoom, pan, onOpenEmojiPicker]);

  // Register the emoji picker opener so keyboard shortcuts can trigger it
  useEffect(() => {
    registerEmojiPickerOpener?.(handleOpenEmojiPicker);
  }, [registerEmojiPickerOpener, handleOpenEmojiPicker]);

  const handleNodeClick = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (editingNodeId && editingNodeId !== nodeId) {
      commitEdit();
    }
    setSelectedNodeId(nodeId);
  }, [editingNodeId, commitEdit, setSelectedNodeId]);

  const handleNodeDoubleClick = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedNodeId(nodeId);
    startEditing(nodeId);
  }, [setSelectedNodeId, startEditing]);

  const handleAddChild = useCallback((parentId: string) => {
    pendingNewChildParent.current = parentId;
    dispatch({ type: 'ADD_CHILD', parentId });
  }, [dispatch]);

  // -- Resize: handle mousedown --
  const handleResizeStart = useCallback((nodeId: string, handle: 'right' | 'corner', e: React.MouseEvent) => {
    const layout = layoutMap.get(nodeId);
    if (!layout) return;
    e.stopPropagation();
    e.preventDefault();
    setResizing({
      nodeId,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startWidth: layout.width,
      startHeight: layout.height,
    });
    setResizePreview({ nodeId, width: layout.width, height: layout.height });
  }, [layoutMap]);

  // -- Drag-and-drop: node mousedown --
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
  }, [state.rootId, editingNodeId]);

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
  }, [layoutMap, pan, zoom, state.nodes]);

  const handleSvgMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    // Don't start panning during resize
    if (resizing) return;
    // Only start panning if we don't have a pending node drag
    if (!pendingDrag.current) {
      isPanning.current = true;
      didDrag.current = false;
      lastMouse.current = { x: e.clientX, y: e.clientY };
    }
  }, [resizing]);

  const handleMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    // Handle resize
    if (resizing) {
      const MIN_W = 80;
      const MIN_H = 36;
      const deltaX = (e.clientX - resizing.startX) / zoom;
      const deltaY = (e.clientY - resizing.startY) / zoom;
      const newWidth = Math.max(MIN_W, resizing.startWidth + deltaX);
      if (resizing.handle === 'right') {
        setResizePreview({ nodeId: resizing.nodeId, width: newWidth, height: resizing.startHeight });
      } else {
        const newHeight = Math.max(MIN_H, resizing.startHeight + deltaY);
        setResizePreview({ nodeId: resizing.nodeId, width: newWidth, height: newHeight });
      }
      return;
    }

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
        return;
      }
      return;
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
      return;
    }

    // Normal panning
    if (!isPanning.current) return;
    const dx = e.clientX - lastMouse.current.x;
    const dy = e.clientY - lastMouse.current.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      didDrag.current = true;
    }
    lastMouse.current = { x: e.clientX, y: e.clientY };
    setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
  }, [resizing, zoom, drag, computeDropInfo]);

  const handleMouseUp = useCallback(() => {
    // Handle resize end
    if (resizing && resizePreview) {
      dispatch({
        type: 'RESIZE_NODE',
        nodeId: resizing.nodeId,
        width: resizePreview.width,
        height: resizePreview.height,
      });
      setResizing(null);
      setResizePreview(null);
      return;
    }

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
      return;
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
    }

    isPanning.current = false;
  }, [resizing, resizePreview, drag, dispatch, editingNodeId, commitEdit, setSelectedNodeId]);

  // Click on empty canvas → deselect (only if it wasn't a drag)
  const handleSvgClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    // Only deselect on clean clicks (no drag) on the SVG background
    if (e.target === svgRef.current && !didDrag.current) {
      if (editingNodeId) {
        commitEdit();
      }
      setSelectedNodeId(null);
    }
  }, [editingNodeId, commitEdit, setSelectedNodeId]);

  // Intercept browser zoom keys (Cmd+=/Cmd+-/Cmd+0) and apply custom zoom instead
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;

      // Cmd/Ctrl + "=" or "+" → zoom in
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setZoom((prev) => Math.min(MAX_ZOOM, prev * 1.15));
      }
      // Cmd/Ctrl + "-" → zoom out
      else if (e.key === '-') {
        e.preventDefault();
        setZoom((prev) => Math.max(MIN_ZOOM, prev / 1.15));
      }
      // Cmd/Ctrl + "0" → reset zoom to default
      else if (e.key === '0') {
        e.preventDefault();
        setZoom(DEFAULT_ZOOM);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Use native event listener to avoid passive wheel event issue
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.metaKey || e.ctrlKey) {
        // Cmd (Mac) / Ctrl (Win/Linux) + scroll = zoom
        const delta = -e.deltaY * ZOOM_SENSITIVITY;
        setZoom((prev) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta * prev)));
      } else {
        // Plain scroll = pan
        setPan((prev) => ({
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  // Collect connectors and nodes to render
  const connectors: React.ReactNode[] = [];
  const nodeElements: React.ReactNode[] = [];

  for (const [nodeId, node] of Object.entries(state.nodes)) {
    const layout = layoutMap.get(nodeId);
    if (!layout) continue;

    // Render connectors from this node to its visible children
    if (!node.collapsed) {
      for (const childId of node.children) {
        const childLayout = layoutMap.get(childId);
        const childNode = state.nodes[childId];
        if (childLayout && childNode) {
          connectors.push(
            <Connector
              key={`conn-${nodeId}-${childId}`}
              parentLayout={layout}
              childLayout={childLayout}
              color={childNode.color}
              template={state.layoutTemplate}
            />
          );
        }
      }
    }

    const isRoot = nodeId === state.rootId;
    const descendantCount = node.children.length > 0
      ? countDescendants(state.nodes, nodeId)
      : 0;

    const isDragSource = drag?.active === true && drag.nodeId === nodeId;
    const isDropTarget = drag?.active === true && drag.dropTargetId === nodeId;

    nodeElements.push(
      <MindmapNode
        key={nodeId}
        node={node}
        layout={layout}
        isRoot={isRoot}
        hiddenDescendantCount={descendantCount}
        isSelected={selectedNodeId === nodeId}
        isEditing={editingNodeId === nodeId}
        editText={editingNodeId === nodeId ? editText : ''}
        onEditTextChange={setEditText}
        onEditCommit={commitEdit}
        onEditCancel={cancelEdit}
        onClick={(e) => handleNodeClick(nodeId, e)}
        onDoubleClick={(e) => handleNodeDoubleClick(nodeId, e)}
        onAddChild={() => handleAddChild(nodeId)}
        template={state.layoutTemplate}
        onToggleCollapse={() => {
          const currentLayout = layoutMap.get(nodeId);
          if (currentLayout) {
            collapseAnchor.current = {
              nodeId,
              oldX: currentLayout.x,
              oldY: currentLayout.y,
              oldHeight: currentLayout.height,
            };
          }
          dispatch({ type: 'TOGGLE_COLLAPSE', nodeId });
        }}
        onMouseDown={(e) => handleNodeMouseDown(nodeId, e)}
        isDragSource={isDragSource}
        isDropTarget={isDropTarget}
        onResizeStart={handleResizeStart}
        previewWidth={resizePreview?.nodeId === nodeId ? resizePreview.width : undefined}
        previewHeight={resizePreview?.nodeId === nodeId ? resizePreview.height : undefined}
        onOpenNotes={onOpenNotes}
      />
    );
  }

  // Render ghost node during drag
  let ghostElement: React.ReactNode = null;
  if (drag?.active) {
    const draggedNode = state.nodes[drag.nodeId];
    const draggedLayout = layoutMap.get(drag.nodeId);
    if (draggedNode && draggedLayout && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      // Convert cursor client coords to SVG world coords
      const ghostX = (drag.cursorX - rect.left - pan.x) / zoom - draggedLayout.width / 2;
      const ghostY = (drag.cursorY - rect.top - pan.y) / zoom - draggedLayout.height / 2;

      const ghostDepth = draggedLayout.depth ?? 0;
      const ghostScale = getDepthScale(ghostDepth, state.layoutTemplate);
      const ghostLineHeight = `${ghostScale.lineHeight}px`;
      const isCleanTemplate = state.layoutTemplate === 'clean';
      const ghostIsRoot = draggedNode.id === state.rootId;
      const ghostIsLevel1 = ghostDepth === 1;
      const ghostIsDeep = ghostDepth >= 2;

      // Font settings come from template-aware scale
      const ghostFontSize = ghostScale.fontSize;
      const ghostFontWeight = ghostScale.fontWeight ?? 400;
      const ghostPadding = `${ghostScale.vPadding / 2}px ${ghostScale.hPadding / 2}px`;

      let ghostFill: string;
      let ghostTextColor: string;
      let ghostRx: number;
      let ghostStroke: string;
      let ghostStrokeWidth: number;
      let ghostShowRect: boolean;

      if (isCleanTemplate) {
        if (ghostIsRoot) {
          ghostFill = '#F5A623';
          ghostTextColor = '#FFFFFF';
          ghostRx = 12;
          ghostStroke = '#F5A623';
          ghostStrokeWidth = 0;
        } else if (ghostIsLevel1) {
          ghostFill = '#4A90D9';
          ghostTextColor = '#FFFFFF';
          ghostRx = 8;
          ghostStroke = '#4A90D9';
          ghostStrokeWidth = 0;
        } else {
          ghostFill = 'transparent';
          ghostTextColor = theme.textPrimary;
          ghostRx = 4;
          ghostStroke = 'none';
          ghostStrokeWidth = 0;
        }
        ghostShowRect = ghostIsRoot || ghostIsLevel1;
      } else {
        ghostFill = ghostIsRoot ? draggedNode.color : theme.nodeFill;
        ghostTextColor = ghostIsRoot ? '#FFFFFF' : theme.textPrimary;
        ghostRx = 8;
        ghostStroke = draggedNode.color;
        ghostStrokeWidth = 1;
        ghostShowRect = true;
      }

      ghostElement = (
        <g opacity={0.6} style={{ pointerEvents: 'none' }}>
          {ghostShowRect && (
            <rect
              x={ghostX}
              y={ghostY}
              width={draggedLayout.width}
              height={draggedLayout.height}
              rx={ghostRx}
              fill={ghostFill}
              stroke={ghostStroke}
              strokeWidth={ghostStrokeWidth}
            />
          )}
          <foreignObject x={ghostX} y={ghostY} width={draggedLayout.width} height={draggedLayout.height} style={{ pointerEvents: 'none' }}>
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isCleanTemplate && ghostIsDeep ? 'flex-start' : 'center',
                color: ghostTextColor,
                fontSize: ghostFontSize,
                fontFamily: 'system-ui, sans-serif',
                fontWeight: ghostFontWeight,
                textAlign: isCleanTemplate && ghostIsDeep ? 'left' : 'center',
                padding: ghostPadding,
                boxSizing: 'border-box',
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
                whiteSpace: 'normal',
                lineHeight: ghostLineHeight,
                pointerEvents: 'none',
              }}
            >
              {draggedNode.icon ? `${draggedNode.icon} ${draggedNode.text}` : draggedNode.text}
            </div>
          </foreignObject>
        </g>
      );
    }
  }

  const cursorStyle = resizing
    ? (resizing.handle === 'right' ? 'col-resize' : 'nwse-resize')
    : drag?.active ? 'grabbing' : (isPanning.current ? 'grabbing' : 'grab');

  return (
    <svg
      ref={svgRef}
      width="100vw"
      height="100vh"
      style={{ width: '100vw', height: '100vh', background: theme.canvasBg, cursor: cursorStyle }}
      onMouseDown={handleSvgMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={handleSvgClick}
    >
      <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
        {connectors}
        {nodeElements}
        {ghostElement}
        {drag?.dropIndicator && (
          <line
            x1={drag.dropIndicator.x}
            y1={drag.dropIndicator.y}
            x2={drag.dropIndicator.x + drag.dropIndicator.width}
            y2={drag.dropIndicator.y}
            stroke="#4EADEA"
            strokeWidth={2}
            strokeLinecap="round"
            pointerEvents="none"
          />
        )}
      </g>
    </svg>
  );
}
