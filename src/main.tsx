import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './store/ThemeContext.tsx'
import { MindmapProvider } from './store/MindmapContext.tsx'
import { EditingProvider } from './store/EditingContext.tsx'
import { FontProvider } from './store/FontContext.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <FontProvider>
        <MindmapProvider>
          <EditingProvider>
            <App />
          </EditingProvider>
        </MindmapProvider>
      </FontProvider>
    </ThemeProvider>
  </StrictMode>,
)
