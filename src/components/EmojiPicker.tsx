import { useEffect, useRef, useState, useCallback } from 'react';
import { useTheme } from '../store/ThemeContext';

interface EmojiPickerProps {
  position: { x: number; y: number };
  currentIcon?: string;
  onSelect: (emoji: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

const EMOJI_CATEGORIES = [
  { label: 'Status', emojis: ['✅', '❌', '⚠️', '🔴', '🟡', '🟢', '⭐', '💡', '🔥', '❗'] },
  { label: 'Objects', emojis: ['📋', '📝', '📌', '📎', '🔗', '📁', '📊', '📈', '💻', '🔧'] },
  { label: 'People', emojis: ['👤', '👥', '🤝', '💬', '📢', '🎯', '🏆', '💪', '🧠', '❤️'] },
  { label: 'Arrows', emojis: ['➡️', '⬅️', '⬆️', '⬇️', '🔄', '↩️'] },
  { label: 'Other', emojis: ['🕐', '📅', '💰', '🔒', '🔑', '🎨', '🌍', '⚡', '🚀', '📱'] },
];

export function EmojiPicker({ position, currentIcon, onSelect, onRemove, onClose }: EmojiPickerProps) {
  const { theme } = useTheme();
  const panelRef = useRef<HTMLDivElement>(null);
  const [showAbove, setShowAbove] = useState(false);

  // Boundary detection: show above if panel would go off-screen
  useEffect(() => {
    if (panelRef.current) {
      const rect = panelRef.current.getBoundingClientRect();
      if (position.y + rect.height > window.innerHeight) {
        setShowAbove(true);
      } else {
        setShowAbove(false);
      }
    }
  }, [position.y]);

  // Click outside → close
  const handleDocumentClick = useCallback(
    (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    },
    [onClose],
  );

  useEffect(() => {
    document.addEventListener('mousedown', handleDocumentClick);
    return () => document.removeEventListener('mousedown', handleDocumentClick);
  }, [handleDocumentClick]);

  // Escape → close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const panelStyle: React.CSSProperties = {
    position: 'fixed',
    left: position.x,
    zIndex: 200,
    background: theme.isDark ? '#2a2a3e' : '#ffffff',
    border: theme.overlayBorder,
    borderRadius: 12,
    boxShadow: theme.overlayShadow,
    maxWidth: 360,
    padding: 12,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    ...(showAbove
      ? { bottom: window.innerHeight - position.y }
      : { top: position.y }),
  };

  return (
    <div ref={panelRef} style={panelStyle}>
      {/* Remove button — only shown when an icon is set */}
      {currentIcon && (
        <button
          onClick={onRemove}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            width: '100%',
            padding: '6px 8px',
            marginBottom: 8,
            border: 'none',
            background: theme.isDark ? 'rgba(255,80,80,0.12)' : 'rgba(220,50,50,0.08)',
            color: theme.isDark ? '#ff6b6b' : '#c0392b',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 12,
            fontFamily: 'inherit',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = theme.isDark
              ? 'rgba(255,80,80,0.2)'
              : 'rgba(220,50,50,0.14)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = theme.isDark
              ? 'rgba(255,80,80,0.12)'
              : 'rgba(220,50,50,0.08)';
          }}
        >
          ✕ Remove icon
        </button>
      )}

      {/* Emoji grid by category */}
      {EMOJI_CATEGORIES.map((category) => (
        <div key={category.label}>
          <div
            style={{
              fontSize: 10,
              color: theme.textMuted,
              marginBottom: 2,
              marginTop: 6,
              paddingLeft: 2,
              userSelect: 'none',
            }}
          >
            {category.label}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(10, 1fr)',
              gap: 2,
            }}
          >
            {category.emojis.map((emoji) => {
              const isSelected = emoji === currentIcon;
              return (
                <button
                  key={emoji}
                  onClick={() => onSelect(emoji)}
                  style={{
                    width: 32,
                    height: 32,
                    border: 'none',
                    background: isSelected
                      ? (theme.isDark ? 'rgba(74,144,217,0.25)' : 'rgba(74,144,217,0.12)')
                      : 'transparent',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontSize: 18,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    lineHeight: 1,
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.background = theme.overlayHover;
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
