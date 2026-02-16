import { useState, useCallback } from 'react';

export interface LayoutResult {
  x: number;
  y: number;
  width: number;
  height: number;
  depth?: number;
}

export interface ResizeState {
  nodeId: string;
  handle: 'right' | 'corner';
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
}

export interface ResizePreview {
  nodeId: string;
  width: number;
  height: number;
}

export interface UseResizeOptions {
  layoutMap: Map<string, LayoutResult>;
  zoom: number;
  dispatch: (action: any) => void;
}

export interface UseResizeReturn {
  resizing: ResizeState | null;
  resizePreview: ResizePreview | null;
  handleResizeStart: (nodeId: string, handle: 'right' | 'corner', e: React.MouseEvent) => void;
  resizeMouseMove: (e: React.MouseEvent) => void;
  resizeMouseUp: () => void;
}

const MIN_W = 80;
const MIN_H = 36;

export function useResize({ layoutMap, zoom, dispatch }: UseResizeOptions): UseResizeReturn {
  const [resizing, setResizing] = useState<ResizeState | null>(null);
  const [resizePreview, setResizePreview] = useState<ResizePreview | null>(null);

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

  const resizeMouseMove = useCallback((e: React.MouseEvent) => {
    if (!resizing) return;
    const deltaX = (e.clientX - resizing.startX) / zoom;
    const deltaY = (e.clientY - resizing.startY) / zoom;
    const newWidth = Math.max(MIN_W, resizing.startWidth + deltaX);
    if (resizing.handle === 'right') {
      setResizePreview({ nodeId: resizing.nodeId, width: newWidth, height: resizing.startHeight });
    } else {
      const newHeight = Math.max(MIN_H, resizing.startHeight + deltaY);
      setResizePreview({ nodeId: resizing.nodeId, width: newWidth, height: newHeight });
    }
  }, [resizing, zoom]);

  const resizeMouseUp = useCallback(() => {
    if (!resizing || !resizePreview) return;
    dispatch({
      type: 'RESIZE_NODE',
      nodeId: resizing.nodeId,
      width: resizePreview.width,
      height: resizePreview.height,
    });
    setResizing(null);
    setResizePreview(null);
  }, [resizing, resizePreview, dispatch]);

  return {
    resizing,
    resizePreview,
    handleResizeStart,
    resizeMouseMove,
    resizeMouseUp,
  };
}
