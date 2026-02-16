export interface MindmapNode {
  id: string;
  text: string;
  parentId: string | null;
  children: string[];
  color: string;
  collapsed: boolean;
  customWidth?: number;
  customHeight?: number;
  notes?: string;
  icon?: string;
}

export interface MindmapSnapshot {
  nodes: Record<string, MindmapNode>;
  rootId: string;
}

export type LayoutTemplate = 'classic' | 'clean';

export interface MindmapMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface MindmapState {
  nodes: Record<string, MindmapNode>;
  rootId: string;
  history: MindmapSnapshot[];
  future: MindmapSnapshot[];
  layoutTemplate: LayoutTemplate;
  currentMindmapId: string;
  mindmapName: string;
}
