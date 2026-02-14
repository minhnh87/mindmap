import { useState, useEffect } from 'react';
import { useMindmap } from '../store/MindmapContext';
import { useTheme } from '../store/ThemeContext';

export function ExportButton() {
  const { state } = useMindmap();
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-export-button]')) setIsOpen(false);
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [isOpen]);

  function handleExportJSON() {
    const data = {
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    };
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.mindmapName || 'mindmap'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsOpen(false);
  }

  return (
    <div
      data-export-button
      style={{
        position: 'fixed',
        top: 16,
        right: 140,
        zIndex: 100,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Trigger button — same style as TemplatePicker */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 14px',
          background: theme.overlayBg,
          border: theme.overlayBorder,
          borderRadius: 8,
          cursor: 'pointer',
          fontSize: 13,
          color: theme.textPrimary,
          boxShadow: theme.overlayShadow,
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      >
        {/* Download icon */}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 2v8M8 10l-3-3M8 10l3-3" stroke={theme.textSecondary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M3 13h10" stroke={theme.textSecondary} strokeWidth="1.2" strokeLinecap="round"/>
        </svg>
        Export
        <svg
          width="10"
          height="6"
          viewBox="0 0 10 6"
          fill="none"
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
          }}
        >
          <path d="M1 1L5 5L9 1" stroke={theme.textSecondary} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div style={{
          position: 'absolute',
          top: '100%',
          right: 0,
          marginTop: 6,
          background: theme.isDark ? 'rgba(42, 42, 62, 0.98)' : 'rgba(255, 255, 255, 0.96)',
          border: theme.overlayBorder,
          borderRadius: 10,
          boxShadow: theme.isDark ? '0 4px 16px rgba(0, 0, 0, 0.3)' : '0 4px 16px rgba(0, 0, 0, 0.12)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          overflow: 'hidden',
          minWidth: 160,
        }}>
          <button
            onClick={handleExportJSON}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '10px 14px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: 13,
              color: theme.textPrimary,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = theme.overlayHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            JSON (.json)
          </button>
        </div>
      )}
    </div>
  );
}
