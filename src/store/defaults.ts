import type { MindmapState } from '../types.ts';

export const BRANCH_COLORS = [
  '#F4A3A0',
  '#A8D8B9',
  '#F9D77E',
  '#B8A9E8',
  '#F4A3C7',
  '#87CEEB',
];

export const ROOT_COLOR = '#4EADEA';

export const defaultState: MindmapState = {
  nodes: {
    root: {
      id: 'root',
      text: 'Central Topic',
      parentId: null,
      children: ['topic-1'],
      color: ROOT_COLOR,
      collapsed: false,
    },
    'topic-1': {
      id: 'topic-1',
      text: 'Topic 1',
      parentId: 'root',
      children: [],
      color: BRANCH_COLORS[0],
      collapsed: false,
    },
  },
  rootId: 'root',
  history: [],
  future: [],
  layoutTemplate: 'classic',
  currentMindmapId: '',
  mindmapName: 'Untitled Mindmap',
};
