import { useRef, useCallback, useEffect, useState } from 'react';

export const ZOOM_SENSITIVITY = 0.001;
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;
export const ZOOM_KEY = 'mindmap-zoom';
export const DEFAULT_ZOOM = 1.0;

interface LayoutResult {
  x: number;
  y: number;
  width: number;
  height: number;
  depth?: number;
}

interface UseZoomPanOptions {
  rootId: string;
  layoutMap: Map<string, LayoutResult>;
}

interface UseZoomPanReturn {
  zoom: number;
  pan: { x: number; y: number };
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  isPanning: React.MutableRefObject<boolean>;
  didDrag: React.MutableRefObject<boolean>;
  lastMouse: React.MutableRefObject<{ x: number; y: number }>;
  collapseAnchor: React.MutableRefObject<{ nodeId: string; oldX: number; oldY: number; oldHeight: number } | null>;
  handleSvgMouseDown: (e: React.MouseEvent<SVGSVGElement>) => void;
}

export function useZoomPan({ rootId: _rootId, layoutMap }: UseZoomPanOptions): UseZoomPanReturn {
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

  // Collapse anchor: track which node was toggled so we can keep it in place
  const collapseAnchor = useRef<{ nodeId: string; oldX: number; oldY: number; oldHeight: number } | null>(null);

  // Auto-center entire mindmap tree in viewport on initial mount
  useEffect(() => {
    if (layoutMap.size === 0 || !svgRef.current) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();

    // Compute bounding box of entire tree
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const layout of layoutMap.values()) {
      minX = Math.min(minX, layout.x);
      minY = Math.min(minY, layout.y);
      maxX = Math.max(maxX, layout.x + layout.width);
      maxY = Math.max(maxY, layout.y + layout.height);
    }
    const treeCenterX = (minX + maxX) / 2;
    const treeCenterY = (minY + maxY) / 2;

    // transform is translate(pan) scale(zoom), so: screenPos = pan + contentPos * zoom
    // To center: pan = screenCenter - contentCenter * zoom
    setPan({
      x: rect.width / 2 - treeCenterX * zoom,
      y: rect.height / 2 - treeCenterY * zoom,
    });
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist zoom level to localStorage
  useEffect(() => {
    localStorage.setItem(ZOOM_KEY, String(zoom));
  }, [zoom]);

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

  // Pan-only mouse down handler.
  // The caller (MindmapCanvas) guards against resize/drag conflicts in its composed handler.
  const handleSvgMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    isPanning.current = true;
    didDrag.current = false;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  }, []);

  return {
    zoom,
    pan,
    setPan,
    setZoom,
    svgRef,
    isPanning,
    didDrag,
    lastMouse,
    collapseAnchor,
    handleSvgMouseDown,
  };
}
