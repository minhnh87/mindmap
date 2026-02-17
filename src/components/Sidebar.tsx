import { useState, useEffect, useRef, useCallback } from 'react';
import { useMindmap } from '../store/MindmapContext';
import { useTheme } from '../store/ThemeContext';
import {
  loadMindmapList,
  saveMindmapList,
  loadMindmapById,
  saveMindmapById,
  deleteMindmapById,
  setActiveId,
  isValidSnapshot,
} from '../store/persistence';
import type { MindmapMeta, LayoutTemplate } from '../types';
import { markdownToMindmap } from '../utils/markdownToMindmap';

function relativeDate(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { state, dispatch } = useMindmap();
  const { theme } = useTheme();
  const [mindmapList, setMindmapList] = useState<MindmapMeta[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mdFileInputRef = useRef<HTMLInputElement>(null);

  // Refresh list when sidebar opens
  useEffect(() => {
    if (isOpen) {
      loadMindmapList().then(list => setMindmapList(list));
    }
  }, [isOpen]);

  // Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (renamingId) {
          setRenamingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose, renamingId]);

  // Focus rename input when renaming
  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  const saveCurrentMindmap = useCallback(async () => {
    await saveMindmapById(state.currentMindmapId, {
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    });
  }, [state.currentMindmapId, state.nodes, state.rootId, state.layoutTemplate]);

  const handleSwitch = useCallback(async (item: MindmapMeta) => {
    if (item.id === state.currentMindmapId) {
      onClose();
      return;
    }
    await saveCurrentMindmap();
    const data = await loadMindmapById(item.id);
    if (data) {
      dispatch({
        type: 'SWITCH_MINDMAP',
        id: item.id,
        snapshot: { nodes: data.nodes, rootId: data.rootId },
        name: item.name,
        layoutTemplate: data.layoutTemplate ?? 'classic',
      });
      await setActiveId(item.id);
    }
    onClose();
  }, [state.currentMindmapId, saveCurrentMindmap, dispatch, onClose]);

  const handleStartRename = useCallback((id: string, currentName: string) => {
    setRenamingId(id);
    setRenameValue(currentName);
  }, []);

  const handleCommitRename = useCallback(async () => {
    if (!renamingId || !renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    const trimmedName = renameValue.trim();
    if (renamingId === state.currentMindmapId) {
      dispatch({ type: 'RENAME_MINDMAP', name: trimmedName });
    } else {
      const list = await loadMindmapList();
      const idx = list.findIndex(m => m.id === renamingId);
      if (idx >= 0) {
        list[idx].name = trimmedName;
        await saveMindmapList(list);
      }
    }
    setMindmapList(await loadMindmapList());
    setRenamingId(null);
  }, [renamingId, renameValue, state.currentMindmapId, dispatch]);

  const handleDelete = useCallback(async (item: MindmapMeta) => {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return;

    const fullList = await loadMindmapList();
    const list = fullList.filter(m => m.id !== item.id);

    if (item.id === state.currentMindmapId) {
      if (list.length > 0) {
        await saveMindmapList(list);
        await deleteMindmapById(item.id);
        const switchTo = list[0];
        const data = await loadMindmapById(switchTo.id);
        if (data) {
          dispatch({
            type: 'DELETE_MINDMAP',
            id: item.id,
            switchToId: switchTo.id,
            switchToSnapshot: { nodes: data.nodes, rootId: data.rootId },
            switchToName: switchTo.name,
            switchToTemplate: data.layoutTemplate ?? 'classic',
          });
          await setActiveId(switchTo.id);
        }
      } else {
        // Deleting last mindmap — create a fresh one
        const newId = crypto.randomUUID();
        const newMeta: MindmapMeta = {
          id: newId,
          name: 'Untitled Mindmap',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await saveMindmapList([newMeta]);
        await deleteMindmapById(item.id);
        dispatch({ type: 'CREATE_MINDMAP', id: newId, name: 'Untitled Mindmap' });
        await setActiveId(newId);
      }
    } else {
      await saveMindmapList(list);
      await deleteMindmapById(item.id);
    }
    setMindmapList(await loadMindmapList());
  }, [state.currentMindmapId, dispatch]);

  const handleNewMindmap = useCallback(async () => {
    await saveCurrentMindmap();
    const newId = crypto.randomUUID();
    const now = Date.now();
    const newMeta: MindmapMeta = {
      id: newId,
      name: 'Untitled Mindmap',
      createdAt: now,
      updatedAt: now,
    };
    const list = await loadMindmapList();
    list.unshift(newMeta);
    await saveMindmapList(list);
    dispatch({ type: 'CREATE_MINDMAP', id: newId, name: 'Untitled Mindmap' });
    await setActiveId(newId);
    onClose();
  }, [saveCurrentMindmap, dispatch, onClose]);

  const handleImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleImportMarkdown = useCallback(() => {
    mdFileInputRef.current?.click();
  }, []);

  const handleMdFileSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const markdown = reader.result as string;
        if (!markdown.trim()) {
          alert('Empty markdown file');
          return;
        }

        const snapshot = markdownToMindmap(markdown);

        await saveCurrentMindmap();
        const newId = crypto.randomUUID();
        const name = file.name.replace(/\.md$/i, '').replace(/\.markdown$/i, '');
        const now = Date.now();
        const newMeta: MindmapMeta = {
          id: newId,
          name,
          createdAt: now,
          updatedAt: now,
        };
        const list = await loadMindmapList();
        list.unshift(newMeta);
        await saveMindmapList(list);
        await saveMindmapById(newId, {
          nodes: snapshot.nodes,
          rootId: snapshot.rootId,
          layoutTemplate: 'classic',
        });
        dispatch({
          type: 'IMPORT_MINDMAP',
          id: newId,
          name,
          snapshot,
          layoutTemplate: 'classic',
        });
        await setActiveId(newId);
        onClose();
      } catch {
        alert('Failed to parse markdown file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, [saveCurrentMindmap, dispatch, onClose]);

  const handleFileSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data: unknown = JSON.parse(reader.result as string);
        if (!isValidSnapshot(data)) {
          alert('Invalid mindmap file');
          return;
        }
        const parsed = data as { nodes: Record<string, unknown>; rootId: string; layoutTemplate?: string };
        const layoutTemplate: LayoutTemplate =
          parsed.layoutTemplate === 'classic' || parsed.layoutTemplate === 'clean'
            ? parsed.layoutTemplate
            : 'classic';

        await saveCurrentMindmap();
        const newId = crypto.randomUUID();
        const name = file.name.replace(/\.json$/i, '');
        const now = Date.now();
        const newMeta: MindmapMeta = {
          id: newId,
          name,
          createdAt: now,
          updatedAt: now,
        };
        const list = await loadMindmapList();
        list.unshift(newMeta);
        await saveMindmapList(list);
        await saveMindmapById(newId, {
          nodes: (data as { nodes: Record<string, import('../types').MindmapNode>; rootId: string }).nodes,
          rootId: (data as { rootId: string }).rootId,
          layoutTemplate,
        });
        dispatch({
          type: 'IMPORT_MINDMAP',
          id: newId,
          name,
          snapshot: {
            nodes: (data as { nodes: Record<string, import('../types').MindmapNode>; rootId: string }).nodes,
            rootId: (data as { rootId: string }).rootId,
          },
          layoutTemplate,
        });
        await setActiveId(newId);
        onClose();
      } catch {
        alert('Invalid mindmap file');
      }
    };
    reader.readAsText(file);

    // Reset file input so the same file can be re-imported
    e.target.value = '';
  }, [saveCurrentMindmap, dispatch, onClose]);

  // Sort list by updatedAt descending (most recent first)
  const sortedList = [...mindmapList].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: theme.backdropColor,
            zIndex: 89,
          }}
        />
      )}

      {/* Sidebar panel */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          bottom: 0,
          width: 280,
          zIndex: 90,
          transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.2s ease',
          background: theme.sidebarBg,
          borderRight: `1px solid ${theme.sidebarBorder}`,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px',
            borderBottom: `1px solid ${theme.sidebarBorder}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: 15, fontWeight: 600, color: theme.textPrimary }}>
            Mindmaps
          </span>
          <button
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: 18,
              color: theme.textSecondary,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme.overlayHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            ×
          </button>
        </div>

        {/* Mindmap list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {sortedList.map((item) => {
            const isActive = item.id === state.currentMindmapId;
            const isHovered = item.id === hoveredId;
            const isRenaming = item.id === renamingId;

            return (
              <div
                key={item.id}
                onClick={() => {
                  if (!isRenaming) handleSwitch(item);
                }}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{
                  padding: '10px 16px',
                  cursor: isRenaming ? 'default' : 'pointer',
                  borderLeft: isActive
                    ? '3px solid #4A90D9'
                    : '3px solid transparent',
                  background: isActive
                    ? theme.sidebarActiveItem
                    : isHovered
                      ? theme.sidebarItemHover
                      : 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  transition: 'background 0.1s ease',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  {isRenaming ? (
                    <input
                      ref={renameInputRef}
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleCommitRename();
                        } else if (e.key === 'Escape') {
                          setRenamingId(null);
                        }
                        e.stopPropagation();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={handleCommitRename}
                      style={{
                        width: '100%',
                        fontSize: 13,
                        padding: '2px 4px',
                        border: '1px solid #4A90D9',
                        borderRadius: 4,
                        outline: 'none',
                        fontFamily: 'inherit',
                        background: theme.sidebarBg,
                        color: theme.textPrimary,
                      }}
                    />
                  ) : (
                    <>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: isActive ? 500 : 400,
                          color: theme.textPrimary,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {isActive ? state.mindmapName : item.name}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: theme.textMuted,
                          marginTop: 2,
                        }}
                      >
                        {relativeDate(item.updatedAt)}
                      </div>
                    </>
                  )}
                </div>

                {/* Action icons (visible on hover) */}
                {isHovered && !isRenaming && (
                  <div
                    style={{ display: 'flex', gap: 4 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      title="Rename"
                      onClick={() => handleStartRename(item.id, isActive ? state.mindmapName : item.name)}
                      style={{
                        width: 24,
                        height: 24,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        borderRadius: 4,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: theme.textSecondary,
                        fontSize: 13,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = theme.overlayHover;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                        <path d="M11.5 1.5L14.5 4.5L5 14H2V11L11.5 1.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
                      </svg>
                    </button>
                    <button
                      title="Delete"
                      onClick={() => handleDelete(item)}
                      style={{
                        width: 24,
                        height: 24,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        borderRadius: 4,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: theme.textSecondary,
                        fontSize: 13,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(220,50,50,0.08)';
                        e.currentTarget.style.color = '#d33';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = theme.textSecondary;
                      }}
                    >
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                        <path d="M3 4H13M5.5 4V3C5.5 2.45 5.95 2 6.5 2H9.5C10.05 2 10.5 2.45 10.5 3V4M6 7V12M10 7V12M4 4L4.5 13.5C4.5 14.05 4.95 14.5 5.5 14.5H10.5C11.05 14.5 11.5 14.05 11.5 13.5L12 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: `1px solid ${theme.sidebarBorder}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <button
            onClick={handleNewMindmap}
            style={{
              padding: '8px 12px',
              background: 'rgba(74, 144, 217, 0.1)',
              border: '1px solid rgba(74, 144, 217, 0.2)',
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: 13,
              color: '#4A90D9',
              fontWeight: 500,
              fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(74, 144, 217, 0.18)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(74, 144, 217, 0.1)';
            }}
          >
            + New Mindmap
          </button>
          <button
            onClick={handleImport}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              border: `1px solid ${theme.sidebarBorder}`,
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: 13,
              color: theme.textSecondary,
              fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme.overlayHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            Import JSON
          </button>
          <button
            onClick={handleImportMarkdown}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              border: `1px solid ${theme.sidebarBorder}`,
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: 13,
              color: theme.textSecondary,
              fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme.overlayHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            Import Markdown
          </button>
        </div>

        {/* Hidden file input for import */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={handleFileSelected}
        />
        <input
          ref={mdFileInputRef}
          type="file"
          accept=".md,.markdown,.txt"
          style={{ display: 'none' }}
          onChange={handleMdFileSelected}
        />
      </div>
    </>
  );
}
