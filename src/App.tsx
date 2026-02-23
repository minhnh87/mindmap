import { useState, useRef, useCallback } from 'react'
import { MindmapCanvas } from './components/MindmapCanvas.tsx'
import { KeyboardHandler } from './components/KeyboardHandler.tsx'
import { TemplatePicker } from './components/TemplatePicker.tsx'
import { FontPicker } from './components/FontPicker.tsx'
import { ExportButton } from './components/ExportButton.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { NotesPanel } from './components/NotesPanel.tsx'
import { EmojiPicker } from './components/EmojiPicker.tsx'
import { TitleBar } from './components/TitleBar.tsx'
import { CloudSyncButtons } from './components/CloudSyncButtons.tsx'
import { useMindmap } from './store/MindmapContext.tsx'
import { useTheme } from './store/ThemeContext.tsx'

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notesNodeId, setNotesNodeId] = useState<string | null>(null)
  const [emojiPickerState, setEmojiPickerState] = useState<{
    nodeId: string;
    position: { x: number; y: number };
  } | null>(null)
  const { state, dispatch } = useMindmap()
  const { theme, toggleTheme } = useTheme()

  // Ref to hold MindmapCanvas's emoji picker opener (needs screen position calc)
  const emojiPickerOpenerRef = useRef<((nodeId: string) => void) | null>(null)

  const handleOpenEmojiPickerFromKeyboard = useCallback((nodeId: string) => {
    emojiPickerOpenerRef.current?.(nodeId);
  }, [])

  return (
    <>
      <KeyboardHandler notesNodeId={notesNodeId} onToggleNotes={(nodeId) => {
        setNotesNodeId(prev => prev === nodeId ? null : nodeId)
      }} onOpenEmojiPicker={handleOpenEmojiPickerFromKeyboard} />
      <MindmapCanvas
        onOpenNotes={setNotesNodeId}
        onOpenEmojiPicker={(info) => {
          setEmojiPickerState(info);
        }}
        registerEmojiPickerOpener={(opener) => { emojiPickerOpenerRef.current = opener; }}
      />
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <NotesPanel nodeId={notesNodeId} onClose={() => setNotesNodeId(null)} />
      {emojiPickerState && (
        <EmojiPicker
          position={emojiPickerState.position}
          currentIcon={state.nodes[emojiPickerState.nodeId]?.icon}
          onSelect={(emoji) => {
            dispatch({ type: 'UPDATE_ICON', nodeId: emojiPickerState.nodeId, icon: emoji });
            setEmojiPickerState(null);
          }}
          onRemove={() => {
            dispatch({ type: 'UPDATE_ICON', nodeId: emojiPickerState.nodeId, icon: '' });
            setEmojiPickerState(null);
          }}
          onClose={() => setEmojiPickerState(null)}
        />
      )}
      <TitleBar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} sidebarOpen={sidebarOpen} />
      <ExportButton />
      <CloudSyncButtons />
      {/* Dark mode toggle */}
      <button
        onClick={toggleTheme}
        title={theme.isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        style={{
          position: 'fixed',
          top: 16,
          right: 260,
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
        }}
      >
        {theme.isDark ? (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="3.5" stroke="#e0e0e0" strokeWidth="1.3"/>
            <line x1="8" y1="1" x2="8" y2="3" stroke="#e0e0e0" strokeWidth="1.3" strokeLinecap="round"/>
            <line x1="8" y1="13" x2="8" y2="15" stroke="#e0e0e0" strokeWidth="1.3" strokeLinecap="round"/>
            <line x1="1" y1="8" x2="3" y2="8" stroke="#e0e0e0" strokeWidth="1.3" strokeLinecap="round"/>
            <line x1="13" y1="8" x2="15" y2="8" stroke="#e0e0e0" strokeWidth="1.3" strokeLinecap="round"/>
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M14 9.5A6.5 6.5 0 016.5 2 5.5 5.5 0 1014 9.5z" stroke="#666" strokeWidth="1.3"/>
          </svg>
        )}
      </button>
      <FontPicker />
      <TemplatePicker />
    </>
  )
}

export default App
