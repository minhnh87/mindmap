import type { MindmapNode, MindmapSnapshot } from '../types';
import { BRANCH_COLORS, ROOT_COLOR } from '../store/defaults';

export function markdownToMindmap(markdown: string): MindmapSnapshot {
  const lines = markdown.split('\n');
  const nodes: Record<string, MindmapNode> = {};

  let idCounter = 0;
  function nextId(): string {
    return `md-node-${idCounter++}`;
  }

  // Create root node
  const rootId = nextId();
  nodes[rootId] = {
    id: rootId,
    text: 'Imported Mindmap',
    parentId: null,
    children: [],
    color: ROOT_COLOR,
    collapsed: false,
  };

  // Track the "current parent" at each heading level
  // headingStack[0] = root, headingStack[1] = most recent ##, etc.
  const headingStack: string[] = [rootId];

  // Track the most recent bullet at each indent level
  let bulletStack: string[] = [];
  let lastHeadingLevel = 0;
  let branchColorIndex = 0;

  for (const line of lines) {
    const trimmed = line.trimEnd();
    if (trimmed.length === 0) continue;

    // Check for heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)/);
    if (headingMatch) {
      const level = headingMatch[1].length; // 1-6
      const text = headingMatch[2].trim();

      // First # heading becomes root text
      if (level === 1 && nodes[rootId].text === 'Imported Mindmap') {
        nodes[rootId].text = text;
        headingStack[0] = rootId;
        lastHeadingLevel = 1;
        bulletStack = [];
        continue;
      }

      // Find parent: the most recent heading at level-1
      // For ##, parent is root (headingStack[0])
      // For ###, parent is most recent ## (headingStack[1])
      const parentLevel = level - 1;
      const parentId = headingStack[Math.min(parentLevel, headingStack.length) - 1] || rootId;

      // Determine color
      let color: string;
      if (level <= 2) {
        // Level 1 children (## headings) get branch colors
        color = BRANCH_COLORS[branchColorIndex % BRANCH_COLORS.length];
        branchColorIndex++;
      } else {
        // Deeper levels inherit parent color
        color = nodes[parentId].color;
      }

      const nodeId = nextId();
      nodes[nodeId] = {
        id: nodeId,
        text,
        parentId,
        children: [],
        color,
        collapsed: false,
      };
      nodes[parentId].children.push(nodeId);

      // Update heading stack
      headingStack[level - 1] = nodeId;
      // Clear deeper levels
      headingStack.length = level;

      lastHeadingLevel = level;
      bulletStack = [];
      continue;
    }

    // Check for bullet point
    const bulletMatch = trimmed.match(/^(\s*)([-*+])\s+(.+)/);
    if (bulletMatch) {
      const indent = bulletMatch[1].length;
      const text = bulletMatch[3].trim();

      // Determine indent level (0, 1, 2, ...)
      // 0 spaces = level 0, 2 spaces = level 1, 4 spaces = level 2, tab = level 1
      const bulletLevel = indent === 0 ? 0 : Math.floor(indent / 2);

      // Find parent: either the most recent bullet at bulletLevel-1, or the current heading
      let parentId: string;
      if (bulletLevel === 0 || bulletStack.length === 0) {
        // Top-level bullet — parent is the most recent heading
        parentId = headingStack[Math.min(lastHeadingLevel, headingStack.length) - 1] || rootId;
      } else {
        // Nested bullet — parent is the most recent bullet at level-1
        parentId = bulletStack[Math.min(bulletLevel - 1, bulletStack.length - 1)] || bulletStack[bulletStack.length - 1];
      }

      // Inherit parent color
      const color = nodes[parentId].color;

      const nodeId = nextId();
      nodes[nodeId] = {
        id: nodeId,
        text,
        parentId,
        children: [],
        color,
        collapsed: false,
      };
      nodes[parentId].children.push(nodeId);

      // Update bullet stack
      bulletStack[bulletLevel] = nodeId;
      bulletStack.length = bulletLevel + 1;
      continue;
    }

    // Plain text line — append to the most recent heading
    const currentNode = headingStack[Math.min(lastHeadingLevel, headingStack.length) - 1] || rootId;
    if (nodes[currentNode].text) {
      nodes[currentNode].text += '\n' + trimmed;
    } else {
      nodes[currentNode].text = trimmed;
    }
  }

  return { nodes, rootId };
}
