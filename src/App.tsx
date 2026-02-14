import { useState } from 'react'
import { MindmapCanvas } from './components/MindmapCanvas.tsx'
import { KeyboardHandler } from './components/KeyboardHandler.tsx'
import { TemplatePicker } from './components/TemplatePicker.tsx'
import { ExportButton } from './components/ExportButton.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { TitleBar } from './components/TitleBar.tsx'
import { useTheme } from './store/ThemeContext.tsx'

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  return (
    <>
      <KeyboardHandler />
      <MindmapCanvas />
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <TitleBar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} sidebarOpen={sidebarOpen} />
      <ExportButton />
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
      <TemplatePicker />
    </>
  )
}

export default App
