import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { MindmapProvider } from './store/MindmapContext.tsx'
import { EditingProvider } from './store/EditingContext.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MindmapProvider>
      <EditingProvider>
        <App />
      </EditingProvider>
    </MindmapProvider>
  </StrictMode>,
)
