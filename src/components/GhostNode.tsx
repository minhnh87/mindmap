import type { MindmapNode, LayoutTemplate } from '../types';
import type { DragState } from '../hooks/useDragDrop';
import type { ThemeColors } from '../store/ThemeContext';
import { getDepthScale } from '../layout/treeLayout';

interface LayoutResult {
  x: number;
  y: number;
  width: number;
  height: number;
  depth?: number;
}

interface GhostNodeProps {
  drag: DragState;
  state: { nodes: Record<string, MindmapNode>; rootId: string; layoutTemplate: LayoutTemplate };
  layoutMap: Map<string, LayoutResult>;
  pan: { x: number; y: number };
  zoom: number;
  theme: ThemeColors;
  svgRef: React.RefObject<SVGSVGElement | null>;
  fontFamily?: string;
}

export function renderGhostNode({ drag, state, layoutMap, pan, zoom, theme, svgRef, fontFamily }: GhostNodeProps): React.ReactNode {
  const draggedNode = state.nodes[drag.nodeId];
  const draggedLayout = layoutMap.get(drag.nodeId);
  if (!draggedNode || !draggedLayout || !svgRef.current) return null;

  const rect = svgRef.current.getBoundingClientRect();
  const ghostX = (drag.cursorX - rect.left - pan.x) / zoom - draggedLayout.width / 2;
  const ghostY = (drag.cursorY - rect.top - pan.y) / zoom - draggedLayout.height / 2;

  const ghostDepth = draggedLayout.depth ?? 0;
  const ghostScale = getDepthScale(ghostDepth, state.layoutTemplate);
  const ghostLineHeight = `${ghostScale.lineHeight}px`;
  const isCleanTemplate = state.layoutTemplate === 'clean';
  const ghostIsRoot = draggedNode.id === state.rootId;
  const ghostIsLevel1 = ghostDepth === 1;
  const ghostIsDeep = ghostDepth >= 2;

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

  return (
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
            fontFamily: fontFamily || 'system-ui, -apple-system, sans-serif',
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
