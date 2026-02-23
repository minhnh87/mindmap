import { useRef, useEffect, useState } from 'react';
import type { MindmapNode as MindmapNodeType, LayoutTemplate } from '../types.ts';
import type { NodeLayout } from '../layout/treeLayout.ts';
import { getDepthScale, measureTextWidth } from '../layout/treeLayout.ts';
import { useTheme } from '../store/ThemeContext.tsx';
import { useFont } from '../store/FontContext.tsx';

interface MindmapNodeProps {
  node: MindmapNodeType;
  layout: NodeLayout;
  isRoot: boolean;
  hiddenDescendantCount: number;
  isSelected: boolean;
  isEditing: boolean;
  editText: string;
  onEditTextChange: (text: string) => void;
  onEditCommit: () => void;
  onEditCancel: () => void;
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick: (e: React.MouseEvent) => void;
  onAddChild: () => void;
  onToggleCollapse: () => void;
  onMouseDown: (e: React.MouseEvent) => void;
  isDragSource: boolean;
  isDropTarget: boolean;
  onResizeStart?: (nodeId: string, handle: 'right' | 'corner', e: React.MouseEvent) => void;
  previewWidth?: number;
  previewHeight?: number;
  template: LayoutTemplate;
  onOpenNotes?: (nodeId: string) => void;
}

function countDescendants(
  nodes: Record<string, MindmapNodeType>,
  nodeId: string,
): number {
  const node = nodes[nodeId];
  if (!node) return 0;
  let count = node.children.length;
  for (const childId of node.children) {
    count += countDescendants(nodes, childId);
  }
  return count;
}

export { countDescendants };

export function MindmapNode({
  node,
  layout,
  isRoot,
  hiddenDescendantCount,
  isSelected,
  isEditing,
  editText,
  onEditTextChange,
  onEditCommit,
  onEditCancel,
  onClick,
  onDoubleClick,
  onAddChild,
  onToggleCollapse,
  onMouseDown,
  isDragSource,
  isDropTarget,
  onResizeStart,
  previewWidth,
  previewHeight,
  template,
  onOpenNotes,
}: MindmapNodeProps) {
  const { theme } = useTheme();
  const { fontFamily } = useFont();
  const { x, y } = layout;
  const width = previewWidth ?? layout.width;
  const height = previewHeight ?? layout.height;

  const depth = layout.depth ?? 0;
  const scale = getDepthScale(depth, template);
  const padding = `${scale.vPadding / 2}px ${scale.hPadding / 2}px`;
  const lineHeight = `${scale.lineHeight}px`;

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.select();
    }
  }, [isEditing]);

  const [isHovered, setIsHovered] = useState(false);
  const groupOpacity = isDragSource ? 0.3 : 1;

  // Clean template visual settings
  const isClean = template === 'clean';
  const isLevel1 = depth === 1;
  const isDeepNode = depth >= 2;
  const showRect = isClean ? (isRoot || isLevel1) : true;

  // Determine colors based on template
  let fill: string;
  let stroke: string;
  let strokeWidth: number;
  let textColor: string;
  let rx: number;

  if (isClean) {
    if (isRoot) {
      fill = '#F5A623';
      stroke = isSelected ? '#D4911E' : '#F5A623';
      strokeWidth = isSelected ? 1.5 : 0;
      textColor = '#FFFFFF';
      rx = 12;
    } else if (isLevel1) {
      fill = '#4A90D9';
      stroke = isSelected ? '#3A78BE' : '#4A90D9';
      strokeWidth = isSelected ? 1.5 : 0;
      textColor = '#FFFFFF';
      rx = 8;
    } else {
      // depth 2+: text-only
      fill = 'transparent';
      stroke = 'none';
      strokeWidth = 0;
      textColor = theme.textPrimary;
      rx = 4;
    }
  } else {
    // Classic template
    fill = isRoot ? node.color : theme.nodeFill;
    stroke = isSelected ? '#2196F3' : node.color;
    strokeWidth = isSelected ? 1.5 : 1;
    textColor = isRoot ? '#FFFFFF' : theme.textPrimary;
    rx = 8;
  }

  // Collapse badge color: use template-specific node color
  const badgeColor = isClean
    ? (isRoot ? '#F5A623' : isLevel1 ? '#4A90D9' : node.color)
    : node.color;

  // Font settings come from scale (template-aware)
  const activeFontSize = scale.fontSize;
  const activeFontWeight = scale.fontWeight ?? 400;
  const activePadding = padding;

  // Smart alignment: center short single-line text in Classic, left-align multi-line/wrapping text
  const isMultiLine = node.text.includes('\n') || height > scale.minHeight + scale.lineHeight * 0.5;
  const useLeftAlign = isClean || isMultiLine;

  return (
    <g
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMouseDown={onMouseDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ cursor: 'pointer' }}
      opacity={groupOpacity}
    >
      {/* Drop target highlight */}
      {isDropTarget && (
        isClean && isDeepNode ? (
          /* Dashed underline for text-only nodes in clean template */
          <line
            x1={x}
            y1={y + height}
            x2={x + width}
            y2={y + height}
            stroke="#4EADEA"
            strokeWidth={2}
            strokeDasharray="6 3"
          />
        ) : (
          <rect
            x={x - 4}
            y={y - 4}
            width={width + 8}
            height={height + 8}
            rx={10}
            fill="none"
            stroke="#4EADEA"
            strokeWidth={2}
            strokeDasharray="6 3"
          />
        )
      )}
      {/* Selection highlight */}
      {isSelected && !isDropTarget && (
        isClean && isDeepNode ? (
          /* Visible selection border for text-only nodes */
          <rect
            x={x - 3}
            y={y - 3}
            width={width + 6}
            height={height + 6}
            rx={6}
            fill={theme.selectionFill}
            stroke="#4A90D9"
            strokeWidth={1}
            opacity={0.7}
          />
        ) : (
          <rect
            x={x - 3}
            y={y - 3}
            width={width + 6}
            height={height + 6}
            rx={10}
            fill="none"
            stroke={isClean ? (isRoot ? '#F5A623' : '#4A90D9') : '#2196F3'}
            strokeWidth={1}
            opacity={0.6}
          />
        )
      )}
      {/* Clean template hover border for text-only nodes */}
      {isClean && isDeepNode && isHovered && !isDropTarget && (
        <rect
          x={x - 3}
          y={y - 3}
          width={width + 6}
          height={height + 6}
          rx={6}
          fill={theme.isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)'}
          stroke={badgeColor}
          strokeWidth={1.5}
          opacity={0.6}
        />
      )}
      {/* Node background rect — skip for text-only clean nodes */}
      {showRect && (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={rx}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      {/* Invisible hit area for text-only clean nodes */}
      {!showRect && (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill="transparent"
          stroke="none"
        />
      )}
      {/* Show text or inline editor */}
      {isEditing ? (
        <foreignObject
          x={x}
          y={y}
          width={width}
          height={height}
          style={{ overflow: 'visible' }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              padding: activePadding,
              boxSizing: 'border-box',
            }}
          >
            <textarea
              ref={textareaRef}
              autoFocus
              value={editText}
              onChange={(e) => onEditTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onEditCommit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onEditCancel();
                } else if (e.key === 'Tab') {
                  e.preventDefault();
                  e.stopPropagation();
                  onEditCommit();
                  if (!e.shiftKey) {
                    setTimeout(() => onAddChild(), 0);
                  }
                }
                e.stopPropagation();
              }}
              onBlur={onEditCommit}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                border: 'none',
                outline: 'none',
                background: 'transparent',
                color: textColor,
                fontSize: activeFontSize,
                fontFamily: fontFamily,
                fontWeight: activeFontWeight,
                textAlign: 'left',
                padding: 0,
                margin: 0,
                boxSizing: 'border-box',
                resize: 'none',
                overflow: 'visible',
                lineHeight: lineHeight,
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
                whiteSpace: 'pre-wrap',
              }}
              rows={(() => {
                const textLines = editText.split('\n');
                let totalRows = 0;
                for (const line of textLines) {
                  if (line.length === 0) {
                    totalRows += 1;
                  } else {
                    const lineWidth = measureTextWidth(line, activeFontSize, activeFontWeight, fontFamily);
                    totalRows += Math.max(1, Math.ceil(lineWidth / (width - scale.hPadding)));
                  }
                }
                return Math.max(1, totalRows);
              })()}
            />
          </div>
        </foreignObject>
      ) : (
        <foreignObject x={x} y={y} width={width} height={height} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: useLeftAlign ? 'flex-start' : 'center',
              color: textColor,
              fontSize: activeFontSize,
              fontFamily: fontFamily,
              fontWeight: activeFontWeight,
              textAlign: useLeftAlign ? 'left' : 'center',
              padding: activePadding,
              boxSizing: 'border-box',
              wordWrap: 'break-word',
              overflowWrap: 'break-word',
              whiteSpace: 'pre-wrap',
              lineHeight: lineHeight,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            {node.icon ? `${node.icon} ${node.text}` : node.text}
          </div>
        </foreignObject>
      )}
      {/* Collapsed: always show count badge */}
      {node.children.length > 0 && node.collapsed && hiddenDescendantCount > 0 && (
        <g
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          style={{ cursor: 'pointer' }}
        >
          <circle
            cx={x + width + 2}
            cy={y + height / 2}
            r={hiddenDescendantCount > 9 ? 11 : 9}
            fill={badgeColor}
            stroke={badgeColor}
            strokeWidth={1}
          />
          <text
            x={x + width + 2}
            y={y + height / 2}
            dominantBaseline="central"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={hiddenDescendantCount > 99 ? 9 : hiddenDescendantCount > 9 ? 11 : 11}
            fontFamily="system-ui, sans-serif"
            style={{ pointerEvents: 'none' }}
          >
            {hiddenDescendantCount}
          </text>
        </g>
      )}
      {/* Expanded + hovered: show "−" collapse button */}
      {node.children.length > 0 && !node.collapsed && isHovered && (
        <g
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          style={{ cursor: 'pointer' }}
        >
          <circle
            cx={x + width + 2}
            cy={y + height / 2}
            r={9}
            fill={theme.nodeFill}
            stroke={badgeColor}
            strokeWidth={1}
          />
          <text
            x={x + width + 2}
            y={y + height / 2}
            dominantBaseline="central"
            textAnchor="middle"
            fill={badgeColor}
            fontSize={14}
            fontWeight="normal"
            fontFamily="system-ui, sans-serif"
            style={{ pointerEvents: 'none' }}
          >
            −
          </text>
        </g>
      )}
      {/* Note indicator — chat bubble with ellipsis above top-right of node */}
      {node.notes && node.notes.trim().length > 0 && onOpenNotes && (
        <g
          onClick={(e) => {
            e.stopPropagation();
            onOpenNotes(node.id);
          }}
          onMouseDown={(e) => e.stopPropagation()}
          style={{ cursor: 'pointer' }}
          opacity={isHovered ? 1 : 0.7}
        >
          {/* Invisible larger hit area for easy clicking */}
          <rect
            x={x + width - 12}
            y={y - 16}
            width={22}
            height={16}
            fill="transparent"
          />
          {/* Chat bubble background */}
          <rect
            x={x + width - 8}
            y={y - 11}
            width={14}
            height={8}
            rx={3}
            fill={badgeColor}
            opacity={0.85}
          />
          {/* Three dots inside */}
          <circle cx={x + width - 4} cy={y - 7} r={0.8} fill="white" />
          <circle cx={x + width - 1} cy={y - 7} r={0.8} fill="white" />
          <circle cx={x + width + 2} cy={y - 7} r={0.8} fill="white" />
        </g>
      )}
      {/* Resize handles — invisible but functional when selected, not editing, not dragging */}
      {isSelected && !isEditing && !isDragSource && onResizeStart && (
        <>
          {/* Right edge handle (invisible) */}
          <rect
            x={x + width - 3}
            y={y + height / 2 - 10}
            width={6}
            height={20}
            fill="transparent"
            style={{ cursor: 'col-resize' }}
            onMouseDown={(e) => {
              e.stopPropagation();
              onResizeStart(node.id, 'right', e);
            }}
          />
          {/* Bottom-right corner handle (invisible) */}
          <rect
            x={x + width - 8}
            y={y + height - 8}
            width={8}
            height={8}
            fill="transparent"
            style={{ cursor: 'nwse-resize' }}
            onMouseDown={(e) => {
              e.stopPropagation();
              onResizeStart(node.id, 'corner', e);
            }}
          />
        </>
      )}
    </g>
  );
}
