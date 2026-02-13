import type { NodeLayout } from '../layout/treeLayout.ts';
import type { LayoutTemplate } from '../types.ts';

interface ConnectorProps {
  parentLayout: NodeLayout;
  childLayout: NodeLayout;
  color: string;
  template: LayoutTemplate;
}

export function Connector({ parentLayout, childLayout, color, template }: ConnectorProps) {
  const startX = parentLayout.x + parentLayout.width;
  const startY = parentLayout.y + parentLayout.height / 2;
  const endX = childLayout.x;
  const endY = childLayout.y + childLayout.height / 2;

  if (template === 'clean') {
    const parentDepth = parentLayout.depth ?? 0;

    // Determine stroke color based on parent depth
    let strokeColor: string;
    if (parentDepth === 0) {
      strokeColor = '#F5A623'; // root connections are orange
    } else if (parentDepth === 1) {
      strokeColor = '#4A90D9'; // level 1 connections are blue
    } else {
      strokeColor = color; // deeper connections inherit branch color
    }

    let d: string;
    if (parentDepth === 0) {
      // Root → level 1: wider organic curve
      const midX = (startX + endX) / 2;
      d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
    } else {
      // Level 1+ → deeper: short stem then tight curve
      const stemLength = 15;
      d = `M ${startX} ${startY} L ${startX + stemLength} ${startY} C ${startX + stemLength + 20} ${startY}, ${endX - 20} ${endY}, ${endX} ${endY}`;
    }

    return (
      <path
        d={d}
        stroke={strokeColor}
        strokeWidth={1}
        fill="none"
      />
    );
  }

  // Classic template: existing cubic bezier
  const dx = (endX - startX) * 0.5;
  const d = `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;

  return (
    <path
      d={d}
      stroke={color}
      strokeWidth={1}
      fill="none"
    />
  );
}
