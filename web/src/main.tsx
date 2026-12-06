import { createRoot } from 'react-dom/client'
import { ReviewApp } from './review/review-app'
import './theme.css'

createRoot(document.getElementById('root')!).render(<ReviewApp />)
