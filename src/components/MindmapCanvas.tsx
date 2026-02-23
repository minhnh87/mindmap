import { useMemo, useRef, useCallback, useEffect, useState } from 'react';
import { useMindmap } from '../store/MindmapContext.tsx';
import { useEditing } from '../store/EditingContext.tsx';
import { useTheme } from '../store/ThemeContext.tsx';
import { useFont } from '../store/FontContext.tsx';
import { computeLayout } from '../layout/treeLayout.ts';
import { Connector } from './Connector.tsx';
import { MindmapNode, countDescendants } from './MindmapNode.tsx';
import { useZoomPan } from '../hooks/useZoomPan';
import { useDragDrop } from '../hooks/useDragDrop';
import { useResize } from '../hooks/useResize';
import { renderGhostNode } from './GhostNode';

interface MindmapCanvasProps {
  onOpenNotes?: (nodeId: string) => void;
  onOpenEmojiPicker?: (info: { nodeId: string; position: { x: number; y: number } }) => void;
  registerEmojiPickerOpener?: (opener: (nodeId: string) => void) => void;
}

export function MindmapCanvas({ onOpenNotes, onOpenEmojiPicker, registerEmojiPickerOpener }: MindmapCanvasProps) {
  const { state, dispatch } = useMindmap();
  const { selectedNodeId, setSelectedNodeId, editingNodeId, setEditingNodeId } = useEditing();
  const { theme } = useTheme();
  const { fontFamily } = useFont();

  const layoutMap = useMemo(() => computeLayout(state, fontFamily), [state, fontFamily]);

  // Zoom & pan
  const {
    zoom, pan, setPan, svgRef, isPanning, didDrag, lastMouse, collapseAnchor,
    handleSvgMouseDown: panMouseDown,
  } = useZoomPan({ rootId: state.rootId, layoutMap });

  // Resize
  const { resizing, resizePreview, handleResizeStart, resizeMouseMove, resizeMouseUp } = useResize({
    layoutMap, zoom, dispatch,
  });

  // Editing helpers
  const [editText, setEditText] = useState('');
  const pendingNewChildParent = useRef<string | null>(null);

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

  // Drag & drop
  const {
    drag, pendingDrag, handleNodeMouseDown, dragMouseMove, dragMouseUp,
  } = useDragDrop({
    state, dispatch, layoutMap, zoom, pan, svgRef,
    editingNodeId, commitEdit, setSelectedNodeId,
    isPanning, didDrag, lastMouse,
  });

  // Emoji picker handler
  const handleOpenEmojiPicker = useCallback((nodeId: string) => {
    const nodeLayout = layoutMap.get(nodeId);
    if (!nodeLayout || !svgRef.current || !onOpenEmojiPicker) return;

    const svgRect = svgRef.current.getBoundingClientRect();
    const screenX = nodeLayout.x * zoom + pan.x + svgRect.left;
    const screenY = (nodeLayout.y + nodeLayout.height) * zoom + pan.y + svgRect.top + 8;

    onOpenEmojiPicker({ nodeId, position: { x: screenX, y: screenY } });
  }, [layoutMap, zoom, pan, onOpenEmojiPicker, svgRef]);

  useEffect(() => {
    registerEmojiPickerOpener?.(handleOpenEmojiPicker);
  }, [registerEmojiPickerOpener, handleOpenEmojiPicker]);

  // Auto-select new child
  useEffect(() => {
    if (!pendingNewChildParent.current) return;
    const parentId = pendingNewChildParent.current;
    const parent = state.nodes[parentId];
    if (!parent) return;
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

  // Node interaction handlers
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

  // COMPOSED mouse handlers — resize → drag → pan priority
  const handleMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (resizing) { resizeMouseMove(e); return; }
    if (pendingDrag.current || drag?.active) { dragMouseMove(e); return; }
    if (!isPanning.current) return;
    const dx = e.clientX - lastMouse.current.x;
    const dy = e.clientY - lastMouse.current.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didDrag.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
  }, [resizing, drag, resizeMouseMove, dragMouseMove, isPanning, didDrag, lastMouse, setPan, pendingDrag]);

  const handleMouseUp = useCallback(() => {
    if (resizing) { resizeMouseUp(); return; }
    if (drag?.active || pendingDrag.current) { dragMouseUp(); return; }
    isPanning.current = false;
  }, [resizing, drag, resizeMouseUp, dragMouseUp, isPanning, pendingDrag]);

  const handleSvgMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (resizing) return;
    if (!pendingDrag.current) {
      panMouseDown(e);
    }
  }, [resizing, panMouseDown, pendingDrag]);

  const handleSvgClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.target === svgRef.current && !didDrag.current) {
      if (editingNodeId) commitEdit();
      setSelectedNodeId(null);
    }
  }, [editingNodeId, commitEdit, setSelectedNodeId, svgRef, didDrag]);

  // Collect connectors and nodes to render
  const connectors: React.ReactNode[] = [];
  const nodeElements: React.ReactNode[] = [];

  for (const [nodeId, node] of Object.entries(state.nodes)) {
    const layout = layoutMap.get(nodeId);
    if (!layout) continue;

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
        {drag?.active && renderGhostNode({ drag, state, layoutMap, pan, zoom, theme, svgRef, fontFamily })}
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
