import { useState, useCallback } from 'react';
import { useTheme } from '../store/ThemeContext.tsx';
import { useMindmap } from '../store/MindmapContext.tsx';
import { cloudSave, cloudLoad } from '../services/cloudApi.ts';
import { loadMindmapById } from '../store/persistence.ts';

type ButtonStatus = 'idle' | 'loading' | 'success' | 'error';

export function CloudSyncButtons() {
  const { theme } = useTheme();
  const { dispatch } = useMindmap();
  const [saveStatus, setSaveStatus] = useState<ButtonStatus>('idle');
  const [loadStatus, setLoadStatus] = useState<ButtonStatus>('idle');

  const handleSave = useCallback(async () => {
    if (saveStatus === 'loading') return;
    if (!window.confirm('Save current mindmap to cloud? This will overwrite the existing cloud backup.')) return;
    setSaveStatus('loading');
    try {
      await cloudSave();
      setSaveStatus('success');
      setTimeout(() => setSaveStatus('idle'), 1500);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 2000);
    }
  }, [saveStatus]);

  const handleLoad = useCallback(async () => {
    if (loadStatus === 'loading') return;
    if (!window.confirm('Load mindmap from cloud? This will replace your current local data.')) return;
    setLoadStatus('loading');
    try {
      const { activeId, list } = await cloudLoad();
      // Reload the active mindmap into state
      const targetId = activeId || list[0]?.id;
      if (!targetId) {
        throw new Error('No mindmaps found in cloud backup');
      }
      const data = await loadMindmapById(targetId);
      if (!data) {
        throw new Error(`Failed to load mindmap "${targetId}" - validation failed after cloud restore. Check that node data has all required fields.`);
      }
      const meta = list.find(m => m.id === targetId) || list[0];
      if (!meta) {
        throw new Error(`No metadata found for mindmap "${targetId}"`);
      }
      dispatch({
        type: 'SWITCH_MINDMAP',
        id: meta.id,
        snapshot: { nodes: data.nodes, rootId: data.rootId },
        name: meta.name,
        layoutTemplate: data.layoutTemplate ?? 'classic',
      });
      setLoadStatus('success');
      setTimeout(() => setLoadStatus('idle'), 1500);
    } catch (err) {
      console.error('[CloudLoad] Failed:', err);
      setLoadStatus('error');
      setTimeout(() => setLoadStatus('idle'), 2000);
    }
  }, [loadStatus, dispatch]);

  const btnStyle = (right: number): React.CSSProperties => ({
    position: 'fixed',
    top: 16,
    right,
    zIndex: 100,
    width: 32,
    height: 32,
    borderRadius: 8,
    border: theme.overlayBorder,
    background: theme.overlayBg,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: theme.overlayShadow,
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
    padding: 0,
  });

  const iconColor = theme.isDark ? '#e0e0e0' : '#666';
  const successColor = '#4caf50';
  const errorColor = '#f44336';

  return (
    <>
      {/* Cloud Save */}
      <button
        onClick={handleSave}
        title="Save to cloud"
        style={btnStyle(340)}
      >
        {saveStatus === 'loading' ? (
          <Spinner color={iconColor} />
        ) : saveStatus === 'success' ? (
          <Checkmark color={successColor} />
        ) : saveStatus === 'error' ? (
          <XMark color={errorColor} />
        ) : (
          <CloudUpIcon color={iconColor} />
        )}
      </button>

      {/* Cloud Load */}
      <button
        onClick={handleLoad}
        title="Load from cloud"
        style={btnStyle(300)}
      >
        {loadStatus === 'loading' ? (
          <Spinner color={iconColor} />
        ) : loadStatus === 'success' ? (
          <Checkmark color={successColor} />
        ) : loadStatus === 'error' ? (
          <XMark color={errorColor} />
        ) : (
          <CloudDownIcon color={iconColor} />
        )}
      </button>
    </>
  );
}

function CloudUpIcon({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M4 10.5C2.34 10.5 1 9.16 1 7.5c0-1.4.97-2.58 2.27-2.9A4.5 4.5 0 0 1 12 5.5c0 .17-.01.34-.03.5A3 3 0 0 1 12 12H4" stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 8v5M6 9.5 8 7.5l2 2" stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function CloudDownIcon({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M4 10.5C2.34 10.5 1 9.16 1 7.5c0-1.4.97-2.58 2.27-2.9A4.5 4.5 0 0 1 12 5.5c0 .17-.01.34-.03.5A3 3 0 0 1 12 12H4" stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 13V8M6 11.5 8 13.5l2-2" stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function Spinner({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ animation: 'spin 1s linear infinite' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      <circle cx="8" cy="8" r="6" stroke={color} strokeWidth="1.5" opacity="0.3"/>
      <path d="M14 8a6 6 0 0 0-6-6" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

function Checkmark({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M3 8.5 6.5 12 13 4" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function XMark({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M4 4l8 8M12 4l-8 8" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}
