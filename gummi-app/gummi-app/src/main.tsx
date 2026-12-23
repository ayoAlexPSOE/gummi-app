import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './temas.css'
import { ponerTema, temaGuardado } from './tema'
import { registrarSW } from './push'

registrarSW()
ponerTema(temaGuardado())

createRoot(document.getElementById('root')!).render(<App />)
