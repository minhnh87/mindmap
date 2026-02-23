import { useState, useEffect } from 'react';
import { useFont, FONT_OPTIONS } from '../store/FontContext';
import { useTheme } from '../store/ThemeContext';

export function FontPicker() {
  const { fontName, setFont } = useFont();
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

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
      if (!target.closest('[data-font-picker]')) {
        setIsOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [isOpen]);

  return (
    <div
      data-font-picker
      style={{
        position: 'fixed',
        top: 16,
        right: 380,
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
          <text x="2" y="13" fontSize="14" fontWeight="bold" fill={theme.textSecondary} fontFamily="serif">A</text>
        </svg>
        {fontName === 'system-ui' ? 'System UI' : fontName}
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
          maxHeight: 320,
          overflowY: 'auto',
        }}>
          {FONT_OPTIONS.map(font => (
            <button
              key={font.name}
              onClick={() => {
                setFont(font.name);
                setIsOpen(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                border: 'none',
                background: fontName === font.name ? theme.sidebarActiveItem : 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                borderLeft: fontName === font.name ? '3px solid #4A90D9' : '3px solid transparent',
                fontFamily: font.family,
                fontSize: 14,
                color: theme.textPrimary,
              }}
              onMouseEnter={(e) => {
                if (fontName !== font.name) {
                  e.currentTarget.style.background = theme.overlayHover;
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = fontName === font.name ? theme.sidebarActiveItem : 'transparent';
              }}
            >
              {font.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
