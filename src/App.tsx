import { useState } from 'react'
import { MindmapCanvas } from './components/MindmapCanvas.tsx'
import { KeyboardHandler } from './components/KeyboardHandler.tsx'
import { TemplatePicker } from './components/TemplatePicker.tsx'
import { ExportButton } from './components/ExportButton.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { TitleBar } from './components/TitleBar.tsx'

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <>
      <KeyboardHandler />
      <MindmapCanvas />
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <TitleBar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} sidebarOpen={sidebarOpen} />
      <ExportButton />
      <TemplatePicker />
    </>
  )
}

export default App
