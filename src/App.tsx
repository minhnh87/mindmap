import { MindmapCanvas } from './components/MindmapCanvas.tsx'
import { KeyboardHandler } from './components/KeyboardHandler.tsx'
import { TemplatePicker } from './components/TemplatePicker.tsx'

function App() {
  return (
    <>
      <KeyboardHandler />
      <MindmapCanvas />
      <TemplatePicker />
    </>
  )
}

export default App
