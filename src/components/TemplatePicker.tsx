import { useState, useEffect } from 'react';
import { useMindmap } from '../store/MindmapContext';
import { useTheme } from '../store/ThemeContext';
import type { LayoutTemplate } from '../types';

const TEMPLATES: { id: LayoutTemplate; name: string; description: string }[] = [
  { id: 'classic', name: 'Classic', description: 'Rounded boxes with colored borders' },
  { id: 'clean', name: 'Clean', description: 'Minimal style with text-only leaf nodes' },
];

export function TemplatePicker() {
  const { state, dispatch } = useMindmap();
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  const currentTemplate = TEMPLATES.find(t => t.id === state.layoutTemplate) || TEMPLATES[0];

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-template-picker]')) {
        setIsOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [isOpen]);

  return (
    <div
      data-template-picker
      style={{
        position: 'fixed',
        top: 16,
        right: 16,
        zIndex: 100,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Trigger button */}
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
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <rect x="1" y="1" width="6" height="6" rx="1" stroke={theme.textSecondary} strokeWidth="1.2"/>
          <rect x="9" y="1" width="6" height="6" rx="1" stroke={theme.textSecondary} strokeWidth="1.2"/>
          <rect x="1" y="9" width="6" height="6" rx="1" stroke={theme.textSecondary} strokeWidth="1.2"/>
          <rect x="9" y="9" width="6" height="6" rx="1" stroke={theme.textSecondary} strokeWidth="1.2"/>
        </svg>
        {currentTemplate.name}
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
          minWidth: 200,
        }}>
          {TEMPLATES.map(template => (
            <button
              key={template.id}
              onClick={() => {
                dispatch({ type: 'SET_TEMPLATE', template: template.id });
                setIsOpen(false);
              }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                width: '100%',
                padding: '10px 14px',
                border: 'none',
                background: state.layoutTemplate === template.id ? theme.sidebarActiveItem : 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                borderLeft: state.layoutTemplate === template.id ? '3px solid #4A90D9' : '3px solid transparent',
              }}
              onMouseEnter={(e) => {
                if (state.layoutTemplate !== template.id) {
                  e.currentTarget.style.background = theme.overlayHover;
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = state.layoutTemplate === template.id ? theme.sidebarActiveItem : 'transparent';
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 500, color: theme.textPrimary }}>
                {template.name}
              </span>
              <span style={{ fontSize: 11, color: theme.textMuted, marginTop: 2 }}>
                {template.description}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
