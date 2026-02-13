export interface MindmapNode {
  id: string;
  text: string;
  parentId: string | null;
  children: string[];
  color: string;
  collapsed: boolean;
  customWidth?: number;
  customHeight?: number;
}

export interface MindmapSnapshot {
  nodes: Record<string, MindmapNode>;
  rootId: string;
}

export type LayoutTemplate = 'classic' | 'clean';

export interface MindmapState {
  nodes: Record<string, MindmapNode>;
  rootId: string;
  history: MindmapSnapshot[];
  future: MindmapSnapshot[];
  layoutTemplate: LayoutTemplate;
}
