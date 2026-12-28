import { createClient } from '@supabase/supabase-js'
import { BETA } from './version'
import { activarPruebas } from './pruebas'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)

// En las versiones de prueba, lo que gasta o gana Gummis no llega a la base de datos
if (BETA) activarPruebas(supabase)
