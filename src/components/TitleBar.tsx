import { useState, useRef, useEffect } from 'react';
import { useMindmap } from '../store/MindmapContext';

interface TitleBarProps {
  onToggleSidebar: () => void;
  sidebarOpen: boolean;
}

export function TitleBar({ onToggleSidebar, sidebarOpen }: TitleBarProps) {
  const { state, dispatch } = useMindmap();
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function commitRename() {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== state.mindmapName) {
      dispatch({ type: 'RENAME_MINDMAP', name: trimmed });
    }
    setIsEditing(false);
  }

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  if (sidebarOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 12,
      left: 12,
      zIndex: 100,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      fontFamily: 'system-ui, -apple-system, sans-serif',
    }}>
      {/* Hamburger button */}
      <button
        onClick={onToggleSidebar}
        style={{
          width: 32,
          height: 32,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(255, 255, 255, 0.92)',
          border: '1px solid rgba(0, 0, 0, 0.12)',
          borderRadius: 8,
          cursor: 'pointer',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          padding: 0,
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <line x1="2" y1="4" x2="14" y2="4" stroke="#666" strokeWidth="1.5" strokeLinecap="round"/>
          <line x1="2" y1="8" x2="14" y2="8" stroke="#666" strokeWidth="1.5" strokeLinecap="round"/>
          <line x1="2" y1="12" x2="14" y2="12" stroke="#666" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </button>

      {/* Mindmap name — display or edit mode */}
      {isEditing ? (
        <input
          ref={inputRef}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitRename();
            } else if (e.key === 'Escape') {
              setIsEditing(false);
            }
          }}
          onBlur={commitRename}
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: '#333',
            background: 'rgba(255, 255, 255, 0.92)',
            border: '1px solid rgba(0, 0, 0, 0.2)',
            borderRadius: 6,
            padding: '4px 8px',
            outline: 'none',
            minWidth: 120,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
          }}
        />
      ) : (
        <button
          onClick={() => {
            setEditValue(state.mindmapName);
            setIsEditing(true);
          }}
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: '#333',
            background: 'rgba(255, 255, 255, 0.92)',
            border: '1px solid rgba(0, 0, 0, 0.12)',
            borderRadius: 8,
            padding: '6px 12px',
            cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
          }}
        >
          {state.mindmapName}
        </button>
      )}
    </div>
  );
}
