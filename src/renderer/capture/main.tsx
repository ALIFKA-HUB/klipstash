import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import { QuickCaptureApp } from './QuickCaptureApp'

const rootElement = document.getElementById('root')
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <QuickCaptureApp />
    </StrictMode>
  )
}
