-- =====================================================================
-- GUMMI APP · Script 38: "Adivina la leyenda" (juego diario tipo Wordle)
-- Pegar entero en Supabase > SQL Editor > New query > Run
--
-- Qué hace (solo añade cosas nuevas):
--   * leyendas: 200 futbolistas (país, posición, año, club, liga, clubes, Mundial).
--   * leyenda_intentos: los intentos de cada jugador cada día.
--   * leyenda_hoy(): tu partida de hoy (intentos con sus pistas de colores).
--   * leyenda_intentar(): prueba un futbolista. Máximo 8 intentos.
--     Acertar da monedas: 100 a la primera, 85, 70, 60, 50, 40, 30 y 20.
--   La leyenda del día es la misma para todos y cambia a las 00:00 (hora de España).
--   La respuesta solo la conoce el servidor: no se puede mirar en la app.
-- Necesita el 35 (monedas). Para deshacerlo: 38_leyenda_down.sql
-- =====================================================================

create table if not exists public.leyendas (
  id         serial primary key,
  nombre     text not null unique,
  pais       text not null,       -- código de 3 letras (ESP, ARG…)
  continente text not null,       -- EU, SA, NA, AF, AS
  posicion   text not null check (posicion in ('POR', 'DEF', 'MED', 'DEL')),
  nacimiento integer not null,
  mundial    boolean not null,    -- ¿ganó un Mundial?
  club       text not null,       -- el club por el que más se le recuerda
  liga       text not null,       -- la liga de ese club
  clubes     text[] not null      -- clubes importantes de su carrera
);

create table if not exists public.leyenda_intentos (
  jugador_id uuid not null references public.perfiles(id) on delete cascade,
  dia        date not null,
  n          smallint not null,
  leyenda_id integer not null references public.leyendas(id),
  created_at timestamptz not null default now(),
  primary key (jugador_id, dia, n)
);

alter table public.leyendas enable row level security;
alter table public.leyenda_intentos enable row level security;
drop policy if exists "leyendas: ver" on public.leyendas;
create policy "leyendas: ver" on public.leyendas for select to authenticated using (true);
grant select on public.leyendas to authenticated;
revoke insert, update, delete on public.leyendas from anon, authenticated;
revoke all on public.leyenda_intentos from anon, authenticated;

insert into public.leyendas (nombre, pais, continente, posicion, nacimiento, mundial, club, liga, clubes) values
  ('Iker Casillas', 'ESP', 'EU', 'POR', 1981, true, 'Real Madrid', 'LaLiga', array['Real Madrid', 'Oporto']),
  ('Carles Puyol', 'ESP', 'EU', 'DEF', 1978, true, 'Barcelona', 'LaLiga', array['Barcelona']),
  ('Sergio Ramos', 'ESP', 'EU', 'DEF', 1986, true, 'Real Madrid', 'LaLiga', array['Sevilla', 'Real Madrid', 'PSG', 'Monterrey']),
  ('Gerard Piqué', 'ESP', 'EU', 'DEF', 1987, true, 'Barcelona', 'LaLiga', array['Manchester United', 'Zaragoza', 'Barcelona']),
  ('Xavi Hernández', 'ESP', 'EU', 'MED', 1980, true, 'Barcelona', 'LaLiga', array['Barcelona', 'Al Sadd']),
  ('Andrés Iniesta', 'ESP', 'EU', 'MED', 1984, true, 'Barcelona', 'LaLiga', array['Barcelona', 'Vissel Kobe']),
  ('Xabi Alonso', 'ESP', 'EU', 'MED', 1981, true, 'Real Madrid', 'LaLiga', array['Real Sociedad', 'Eibar', 'Liverpool', 'Real Madrid', 'Bayern']),
  ('Sergio Busquets', 'ESP', 'EU', 'MED', 1988, true, 'Barcelona', 'LaLiga', array['Barcelona', 'Inter Miami']),
  ('David Villa', 'ESP', 'EU', 'DEL', 1981, true, 'Valencia', 'LaLiga', array['Sporting de Gijón', 'Zaragoza', 'Valencia', 'Barcelona', 'Atlético de Madrid', 'New York City', 'Vissel Kobe']),
  ('Fernando Torres', 'ESP', 'EU', 'DEL', 1984, true, 'Atlético de Madrid', 'LaLiga', array['Atlético de Madrid', 'Liverpool', 'Chelsea', 'Milan', 'Sagan Tosu']),
  ('Raúl González', 'ESP', 'EU', 'DEL', 1977, false, 'Real Madrid', 'LaLiga', array['Real Madrid', 'Schalke', 'Al Sadd', 'New York Cosmos']),
  ('Fernando Hierro', 'ESP', 'EU', 'DEF', 1968, false, 'Real Madrid', 'LaLiga', array['Valladolid', 'Real Madrid', 'Al Rayyan', 'Bolton']),
  ('David Silva', 'ESP', 'EU', 'MED', 1986, true, 'Manchester City', 'Premier', array['Valencia', 'Eibar', 'Celta', 'Manchester City', 'Real Sociedad']),
  ('Cesc Fàbregas', 'ESP', 'EU', 'MED', 1987, true, 'Arsenal', 'Premier', array['Arsenal', 'Barcelona', 'Chelsea', 'Mónaco', 'Como']),
  ('David de Gea', 'ESP', 'EU', 'POR', 1990, false, 'Manchester United', 'Premier', array['Atlético de Madrid', 'Manchester United', 'Fiorentina']),
  ('Jordi Alba', 'ESP', 'EU', 'DEF', 1989, false, 'Barcelona', 'LaLiga', array['Valencia', 'Barcelona', 'Inter Miami']),
  ('Joaquín Sánchez', 'ESP', 'EU', 'MED', 1981, false, 'Betis', 'LaLiga', array['Betis', 'Valencia', 'Málaga', 'Fiorentina']),
  ('Pedri', 'ESP', 'EU', 'MED', 2002, false, 'Barcelona', 'LaLiga', array['Las Palmas', 'Barcelona']),
  ('Rodri', 'ESP', 'EU', 'MED', 1996, false, 'Manchester City', 'Premier', array['Villarreal', 'Atlético de Madrid', 'Manchester City']),
  ('Lamine Yamal', 'ESP', 'EU', 'DEL', 2007, false, 'Barcelona', 'LaLiga', array['Barcelona']),
  ('Álvaro Morata', 'ESP', 'EU', 'DEL', 1992, false, 'Atlético de Madrid', 'LaLiga', array['Real Madrid', 'Juventus', 'Chelsea', 'Atlético de Madrid', 'Milan', 'Galatasaray']),
  ('Santi Cazorla', 'ESP', 'EU', 'MED', 1984, false, 'Villarreal', 'LaLiga', array['Villarreal', 'Recreativo', 'Málaga', 'Arsenal', 'Al Sadd', 'Oviedo']),
  ('Luis Enrique', 'ESP', 'EU', 'MED', 1970, false, 'Barcelona', 'LaLiga', array['Sporting de Gijón', 'Real Madrid', 'Barcelona']),
  ('Pep Guardiola', 'ESP', 'EU', 'MED', 1971, false, 'Barcelona', 'LaLiga', array['Barcelona', 'Brescia', 'Roma']),
  ('Emilio Butragueño', 'ESP', 'EU', 'DEL', 1963, false, 'Real Madrid', 'LaLiga', array['Real Madrid', 'Atlético Celaya']),
  ('Andoni Zubizarreta', 'ESP', 'EU', 'POR', 1961, false, 'Barcelona', 'LaLiga', array['Athletic', 'Barcelona', 'Valencia']),
  ('Aritz Aduriz', 'ESP', 'EU', 'DEL', 1981, false, 'Athletic', 'LaLiga', array['Athletic', 'Valladolid', 'Mallorca', 'Valencia']),
  ('Jesús Navas', 'ESP', 'EU', 'MED', 1985, true, 'Sevilla', 'LaLiga', array['Sevilla', 'Manchester City']),
  ('Koke', 'ESP', 'EU', 'MED', 1992, false, 'Atlético de Madrid', 'LaLiga', array['Atlético de Madrid']),
  ('Dani Carvajal', 'ESP', 'EU', 'DEF', 1992, false, 'Real Madrid', 'LaLiga', array['Bayer Leverkusen', 'Real Madrid']),
  ('Isco', 'ESP', 'EU', 'MED', 1992, false, 'Real Madrid', 'LaLiga', array['Valencia', 'Málaga', 'Real Madrid', 'Sevilla', 'Betis']),
  ('Lionel Messi', 'ARG', 'SA', 'DEL', 1987, true, 'Barcelona', 'LaLiga', array['Barcelona', 'PSG', 'Inter Miami']),
  ('Diego Maradona', 'ARG', 'SA', 'DEL', 1960, true, 'Napoli', 'Serie A', array['Argentinos Juniors', 'Boca Juniors', 'Barcelona', 'Napoli', 'Sevilla', 'Newell''s']),
  ('Gabriel Batistuta', 'ARG', 'SA', 'DEL', 1969, false, 'Fiorentina', 'Serie A', array['Newell''s', 'River Plate', 'Boca Juniors', 'Fiorentina', 'Roma', 'Inter']),
  ('Sergio Agüero', 'ARG', 'SA', 'DEL', 1988, false, 'Manchester City', 'Premier', array['Independiente', 'Atlético de Madrid', 'Manchester City', 'Barcelona']),
  ('Ángel Di María', 'ARG', 'SA', 'MED', 1988, true, 'PSG', 'Ligue 1', array['Rosario Central', 'Benfica', 'Real Madrid', 'Manchester United', 'PSG', 'Juventus']),
  ('Javier Zanetti', 'ARG', 'SA', 'DEF', 1973, false, 'Inter', 'Serie A', array['Talleres', 'Banfield', 'Inter']),
  ('Juan Román Riquelme', 'ARG', 'SA', 'MED', 1978, false, 'Boca Juniors', 'Otra', array['Boca Juniors', 'Barcelona', 'Villarreal', 'Argentinos Juniors']),
  ('Carlos Tévez', 'ARG', 'SA', 'DEL', 1984, false, 'Boca Juniors', 'Otra', array['Boca Juniors', 'Corinthians', 'West Ham', 'Manchester United', 'Manchester City', 'Juventus']),
  ('Hernán Crespo', 'ARG', 'SA', 'DEL', 1975, false, 'Parma', 'Serie A', array['River Plate', 'Parma', 'Lazio', 'Inter', 'Chelsea', 'Milan']),
  ('Javier Mascherano', 'ARG', 'SA', 'MED', 1984, false, 'Barcelona', 'LaLiga', array['River Plate', 'Corinthians', 'West Ham', 'Liverpool', 'Barcelona']),
  ('Gonzalo Higuaín', 'ARG', 'SA', 'DEL', 1987, false, 'Real Madrid', 'LaLiga', array['River Plate', 'Real Madrid', 'Napoli', 'Juventus', 'Milan', 'Chelsea', 'Inter Miami']),
  ('Diego Simeone', 'ARG', 'SA', 'MED', 1970, false, 'Atlético de Madrid', 'LaLiga', array['Vélez', 'Sevilla', 'Atlético de Madrid', 'Inter', 'Lazio', 'Racing Club']),
  ('Emiliano Martínez', 'ARG', 'SA', 'POR', 1992, true, 'Aston Villa', 'Premier', array['Arsenal', 'Aston Villa']),
  ('Julián Álvarez', 'ARG', 'SA', 'DEL', 2000, true, 'Atlético de Madrid', 'LaLiga', array['River Plate', 'Manchester City', 'Atlético de Madrid']),
  ('Lautaro Martínez', 'ARG', 'SA', 'DEL', 1997, true, 'Inter', 'Serie A', array['Racing Club', 'Inter']),
  ('Alfredo Di Stéfano', 'ARG', 'SA', 'DEL', 1926, false, 'Real Madrid', 'LaLiga', array['River Plate', 'Millonarios', 'Real Madrid', 'Espanyol']),
  ('Mario Kempes', 'ARG', 'SA', 'DEL', 1954, true, 'Valencia', 'LaLiga', array['Rosario Central', 'Valencia', 'River Plate']),
  ('Pablo Aimar', 'ARG', 'SA', 'MED', 1979, false, 'Valencia', 'LaLiga', array['River Plate', 'Valencia', 'Zaragoza', 'Benfica']),
  ('Pelé', 'BRA', 'SA', 'DEL', 1940, true, 'Santos', 'Otra', array['Santos', 'New York Cosmos']),
  ('Ronaldo Nazário', 'BRA', 'SA', 'DEL', 1976, true, 'Real Madrid', 'LaLiga', array['Cruzeiro', 'PSV', 'Barcelona', 'Inter', 'Real Madrid', 'Milan', 'Corinthians']),
  ('Ronaldinho', 'BRA', 'SA', 'MED', 1980, true, 'Barcelona', 'LaLiga', array['Grêmio', 'PSG', 'Barcelona', 'Milan', 'Flamengo', 'Atlético Mineiro']),
  ('Kaká', 'BRA', 'SA', 'MED', 1982, true, 'Milan', 'Serie A', array['São Paulo', 'Milan', 'Real Madrid', 'Orlando City']),
  ('Roberto Carlos', 'BRA', 'SA', 'DEF', 1973, true, 'Real Madrid', 'LaLiga', array['Palmeiras', 'Inter', 'Real Madrid', 'Fenerbahçe', 'Corinthians']),
  ('Cafu', 'BRA', 'SA', 'DEF', 1970, true, 'Milan', 'Serie A', array['São Paulo', 'Zaragoza', 'Palmeiras', 'Roma', 'Milan']),
  ('Rivaldo', 'BRA', 'SA', 'MED', 1972, true, 'Barcelona', 'LaLiga', array['Palmeiras', 'Deportivo', 'Barcelona', 'Milan', 'Olympiacos']),
  ('Romário', 'BRA', 'SA', 'DEL', 1966, true, 'Barcelona', 'LaLiga', array['Vasco da Gama', 'PSV', 'Barcelona', 'Flamengo', 'Valencia']),
  ('Neymar', 'BRA', 'SA', 'DEL', 1992, false, 'Barcelona', 'LaLiga', array['Santos', 'Barcelona', 'PSG', 'Al Hilal']),
  ('Marcelo', 'BRA', 'SA', 'DEF', 1988, false, 'Real Madrid', 'LaLiga', array['Fluminense', 'Real Madrid', 'Olympiacos']),
  ('Casemiro', 'BRA', 'SA', 'MED', 1992, false, 'Real Madrid', 'LaLiga', array['São Paulo', 'Real Madrid', 'Oporto', 'Manchester United']),
  ('Vinícius Júnior', 'BRA', 'SA', 'DEL', 2000, false, 'Real Madrid', 'LaLiga', array['Flamengo', 'Real Madrid']),
  ('Thiago Silva', 'BRA', 'SA', 'DEF', 1984, false, 'PSG', 'Ligue 1', array['Fluminense', 'Milan', 'PSG', 'Chelsea']),
  ('Zico', 'BRA', 'SA', 'MED', 1953, false, 'Flamengo', 'Otra', array['Flamengo', 'Udinese', 'Kashima Antlers']),
  ('Garrincha', 'BRA', 'SA', 'DEL', 1933, true, 'Botafogo', 'Otra', array['Botafogo', 'Corinthians', 'Flamengo']),
  ('Bebeto', 'BRA', 'SA', 'DEL', 1964, true, 'Deportivo', 'LaLiga', array['Flamengo', 'Vasco da Gama', 'Deportivo']),
  ('Alisson Becker', 'BRA', 'SA', 'POR', 1992, false, 'Liverpool', 'Premier', array['Internacional', 'Roma', 'Liverpool']),
  ('Adriano', 'BRA', 'SA', 'DEL', 1982, false, 'Inter', 'Serie A', array['Flamengo', 'Inter', 'Parma', 'São Paulo', 'Roma']),
  ('Zinedine Zidane', 'FRA', 'EU', 'MED', 1972, true, 'Real Madrid', 'LaLiga', array['Cannes', 'Burdeos', 'Juventus', 'Real Madrid']),
  ('Thierry Henry', 'FRA', 'EU', 'DEL', 1977, true, 'Arsenal', 'Premier', array['Mónaco', 'Juventus', 'Arsenal', 'Barcelona', 'New York Red Bulls']),
  ('Michel Platini', 'FRA', 'EU', 'MED', 1955, false, 'Juventus', 'Serie A', array['Nancy', 'Saint-Étienne', 'Juventus']),
  ('Kylian Mbappé', 'FRA', 'EU', 'DEL', 1998, true, 'PSG', 'Ligue 1', array['Mónaco', 'PSG', 'Real Madrid']),
  ('Karim Benzema', 'FRA', 'EU', 'DEL', 1987, false, 'Real Madrid', 'LaLiga', array['Lyon', 'Real Madrid', 'Al Ittihad']),
  ('Antoine Griezmann', 'FRA', 'EU', 'DEL', 1991, true, 'Atlético de Madrid', 'LaLiga', array['Real Sociedad', 'Atlético de Madrid', 'Barcelona']),
  ('Patrick Vieira', 'FRA', 'EU', 'MED', 1976, true, 'Arsenal', 'Premier', array['Cannes', 'Milan', 'Arsenal', 'Juventus', 'Inter', 'Manchester City']),
  ('Claude Makélélé', 'FRA', 'EU', 'MED', 1973, false, 'Chelsea', 'Premier', array['Nantes', 'Marsella', 'Celta', 'Real Madrid', 'Chelsea', 'PSG']),
  ('Franck Ribéry', 'FRA', 'EU', 'MED', 1983, false, 'Bayern', 'Bundesliga', array['Galatasaray', 'Marsella', 'Bayern', 'Fiorentina']),
  ('N''Golo Kanté', 'FRA', 'EU', 'MED', 1991, true, 'Chelsea', 'Premier', array['Caen', 'Leicester', 'Chelsea', 'Al Ittihad']),
  ('Hugo Lloris', 'FRA', 'EU', 'POR', 1986, true, 'Tottenham', 'Premier', array['Niza', 'Lyon', 'Tottenham', 'Los Angeles FC']),
  ('Paul Pogba', 'FRA', 'EU', 'MED', 1993, true, 'Juventus', 'Serie A', array['Manchester United', 'Juventus']),
  ('Lilian Thuram', 'FRA', 'EU', 'DEF', 1972, true, 'Juventus', 'Serie A', array['Mónaco', 'Parma', 'Juventus', 'Barcelona']),
  ('David Trezeguet', 'FRA', 'EU', 'DEL', 1977, true, 'Juventus', 'Serie A', array['Mónaco', 'Juventus', 'Hércules', 'River Plate']),
  ('Raphaël Varane', 'FRA', 'EU', 'DEF', 1993, true, 'Real Madrid', 'LaLiga', array['Lens', 'Real Madrid', 'Manchester United']),
  ('Marcel Desailly', 'FRA', 'EU', 'DEF', 1968, true, 'Milan', 'Serie A', array['Nantes', 'Marsella', 'Milan', 'Chelsea']),
  ('Éric Cantona', 'FRA', 'EU', 'DEL', 1966, false, 'Manchester United', 'Premier', array['Auxerre', 'Marsella', 'Leeds', 'Manchester United']),
  ('Ousmane Dembélé', 'FRA', 'EU', 'DEL', 1997, true, 'PSG', 'Ligue 1', array['Rennes', 'Borussia Dortmund', 'Barcelona', 'PSG']),
  ('Cristiano Ronaldo', 'POR', 'EU', 'DEL', 1985, false, 'Real Madrid', 'LaLiga', array['Sporting', 'Manchester United', 'Real Madrid', 'Juventus', 'Al Nassr']),
  ('Luís Figo', 'POR', 'EU', 'MED', 1972, false, 'Real Madrid', 'LaLiga', array['Sporting', 'Barcelona', 'Real Madrid', 'Inter']),
  ('Eusébio', 'POR', 'EU', 'DEL', 1942, false, 'Benfica', 'Liga Portugal', array['Benfica']),
  ('Deco', 'POR', 'EU', 'MED', 1977, false, 'Oporto', 'Liga Portugal', array['Oporto', 'Barcelona', 'Chelsea', 'Fluminense']),
  ('Pepe', 'POR', 'EU', 'DEF', 1983, false, 'Real Madrid', 'LaLiga', array['Marítimo', 'Oporto', 'Real Madrid', 'Beşiktaş']),
  ('Bruno Fernandes', 'POR', 'EU', 'MED', 1994, false, 'Manchester United', 'Premier', array['Udinese', 'Sampdoria', 'Sporting', 'Manchester United']),
  ('Bernardo Silva', 'POR', 'EU', 'MED', 1994, false, 'Manchester City', 'Premier', array['Benfica', 'Mónaco', 'Manchester City']),
  ('Rui Costa', 'POR', 'EU', 'MED', 1972, false, 'Fiorentina', 'Serie A', array['Benfica', 'Fiorentina', 'Milan']),
  ('Paolo Maldini', 'ITA', 'EU', 'DEF', 1968, false, 'Milan', 'Serie A', array['Milan']),
  ('Gianluigi Buffon', 'ITA', 'EU', 'POR', 1978, true, 'Juventus', 'Serie A', array['Parma', 'Juventus', 'PSG']),
  ('Andrea Pirlo', 'ITA', 'EU', 'MED', 1979, true, 'Milan', 'Serie A', array['Brescia', 'Inter', 'Milan', 'Juventus', 'New York City']),
  ('Francesco Totti', 'ITA', 'EU', 'DEL', 1976, true, 'Roma', 'Serie A', array['Roma']),
  ('Alessandro Del Piero', 'ITA', 'EU', 'DEL', 1974, true, 'Juventus', 'Serie A', array['Padova', 'Juventus', 'Sydney FC']),
  ('Fabio Cannavaro', 'ITA', 'EU', 'DEF', 1973, true, 'Parma', 'Serie A', array['Napoli', 'Parma', 'Inter', 'Juventus', 'Real Madrid']),
  ('Roberto Baggio', 'ITA', 'EU', 'DEL', 1967, false, 'Juventus', 'Serie A', array['Fiorentina', 'Juventus', 'Milan', 'Bologna', 'Inter', 'Brescia']),
  ('Alessandro Nesta', 'ITA', 'EU', 'DEF', 1976, true, 'Milan', 'Serie A', array['Lazio', 'Milan']),
  ('Franco Baresi', 'ITA', 'EU', 'DEF', 1960, true, 'Milan', 'Serie A', array['Milan']),
  ('Filippo Inzaghi', 'ITA', 'EU', 'DEL', 1973, true, 'Milan', 'Serie A', array['Parma', 'Atalanta', 'Juventus', 'Milan']),
  ('Gennaro Gattuso', 'ITA', 'EU', 'MED', 1978, true, 'Milan', 'Serie A', array['Perugia', 'Rangers', 'Milan']),
  ('Daniele De Rossi', 'ITA', 'EU', 'MED', 1983, true, 'Roma', 'Serie A', array['Roma', 'Boca Juniors']),
  ('Giorgio Chiellini', 'ITA', 'EU', 'DEF', 1984, false, 'Juventus', 'Serie A', array['Livorno', 'Fiorentina', 'Juventus', 'Los Angeles FC']),
  ('Christian Vieri', 'ITA', 'EU', 'DEL', 1973, false, 'Inter', 'Serie A', array['Juventus', 'Atlético de Madrid', 'Lazio', 'Inter', 'Milan']),
  ('Gianluigi Donnarumma', 'ITA', 'EU', 'POR', 1999, false, 'PSG', 'Ligue 1', array['Milan', 'PSG', 'Manchester City']),
  ('Franz Beckenbauer', 'GER', 'EU', 'DEF', 1945, true, 'Bayern', 'Bundesliga', array['Bayern', 'New York Cosmos', 'Hamburgo']),
  ('Gerd Müller', 'GER', 'EU', 'DEL', 1945, true, 'Bayern', 'Bundesliga', array['Bayern', 'Fort Lauderdale Strikers']),
  ('Lothar Matthäus', 'GER', 'EU', 'MED', 1961, true, 'Bayern', 'Bundesliga', array['Borussia Mönchengladbach', 'Bayern', 'Inter']),
  ('Oliver Kahn', 'GER', 'EU', 'POR', 1969, false, 'Bayern', 'Bundesliga', array['Karlsruhe', 'Bayern']),
  ('Manuel Neuer', 'GER', 'EU', 'POR', 1986, true, 'Bayern', 'Bundesliga', array['Schalke', 'Bayern']),
  ('Philipp Lahm', 'GER', 'EU', 'DEF', 1983, true, 'Bayern', 'Bundesliga', array['Stuttgart', 'Bayern']),
  ('Bastian Schweinsteiger', 'GER', 'EU', 'MED', 1984, true, 'Bayern', 'Bundesliga', array['Bayern', 'Manchester United', 'Chicago Fire']),
  ('Thomas Müller', 'GER', 'EU', 'DEL', 1989, true, 'Bayern', 'Bundesliga', array['Bayern', 'Vancouver Whitecaps']),
  ('Miroslav Klose', 'GER', 'EU', 'DEL', 1978, true, 'Lazio', 'Serie A', array['Kaiserslautern', 'Werder Bremen', 'Bayern', 'Lazio']),
  ('Toni Kroos', 'GER', 'EU', 'MED', 1990, true, 'Real Madrid', 'LaLiga', array['Bayern', 'Bayer Leverkusen', 'Real Madrid']),
  ('Mesut Özil', 'GER', 'EU', 'MED', 1988, true, 'Arsenal', 'Premier', array['Schalke', 'Werder Bremen', 'Real Madrid', 'Arsenal', 'Fenerbahçe']),
  ('Michael Ballack', 'GER', 'EU', 'MED', 1976, false, 'Bayern', 'Bundesliga', array['Kaiserslautern', 'Bayer Leverkusen', 'Bayern', 'Chelsea']),
  ('Jürgen Klinsmann', 'GER', 'EU', 'DEL', 1964, true, 'Bayern', 'Bundesliga', array['Stuttgart', 'Inter', 'Mónaco', 'Tottenham', 'Bayern', 'Sampdoria']),
  ('Jamal Musiala', 'GER', 'EU', 'MED', 2003, false, 'Bayern', 'Bundesliga', array['Bayern']),
  ('Marc-André ter Stegen', 'GER', 'EU', 'POR', 1992, false, 'Barcelona', 'LaLiga', array['Borussia Mönchengladbach', 'Barcelona']),
  ('David Beckham', 'ENG', 'EU', 'MED', 1975, false, 'Manchester United', 'Premier', array['Manchester United', 'Real Madrid', 'LA Galaxy', 'Milan', 'PSG']),
  ('Steven Gerrard', 'ENG', 'EU', 'MED', 1980, false, 'Liverpool', 'Premier', array['Liverpool', 'LA Galaxy']),
  ('Frank Lampard', 'ENG', 'EU', 'MED', 1978, false, 'Chelsea', 'Premier', array['West Ham', 'Chelsea', 'Manchester City', 'New York City']),
  ('Wayne Rooney', 'ENG', 'EU', 'DEL', 1985, false, 'Manchester United', 'Premier', array['Everton', 'Manchester United', 'DC United', 'Derby County']),
  ('Paul Scholes', 'ENG', 'EU', 'MED', 1974, false, 'Manchester United', 'Premier', array['Manchester United']),
  ('Alan Shearer', 'ENG', 'EU', 'DEL', 1970, false, 'Newcastle', 'Premier', array['Southampton', 'Blackburn', 'Newcastle']),
  ('Harry Kane', 'ENG', 'EU', 'DEL', 1993, false, 'Tottenham', 'Premier', array['Tottenham', 'Bayern']),
  ('Jude Bellingham', 'ENG', 'EU', 'MED', 2003, false, 'Real Madrid', 'LaLiga', array['Birmingham', 'Borussia Dortmund', 'Real Madrid']),
  ('John Terry', 'ENG', 'EU', 'DEF', 1980, false, 'Chelsea', 'Premier', array['Chelsea', 'Aston Villa']),
  ('Rio Ferdinand', 'ENG', 'EU', 'DEF', 1978, false, 'Manchester United', 'Premier', array['West Ham', 'Leeds', 'Manchester United', 'QPR']),
  ('Michael Owen', 'ENG', 'EU', 'DEL', 1979, false, 'Liverpool', 'Premier', array['Liverpool', 'Real Madrid', 'Newcastle', 'Manchester United', 'Stoke']),
  ('Bobby Charlton', 'ENG', 'EU', 'MED', 1937, true, 'Manchester United', 'Premier', array['Manchester United', 'Preston']),
  ('Gary Lineker', 'ENG', 'EU', 'DEL', 1960, false, 'Barcelona', 'LaLiga', array['Leicester', 'Everton', 'Barcelona', 'Tottenham', 'Nagoya Grampus']),
  ('Bukayo Saka', 'ENG', 'EU', 'DEL', 2001, false, 'Arsenal', 'Premier', array['Arsenal']),
  ('Phil Foden', 'ENG', 'EU', 'MED', 2000, false, 'Manchester City', 'Premier', array['Manchester City']),
  ('Johan Cruyff', 'NED', 'EU', 'DEL', 1947, false, 'Ajax', 'Eredivisie', array['Ajax', 'Barcelona', 'Levante', 'Feyenoord']),
  ('Marco van Basten', 'NED', 'EU', 'DEL', 1964, false, 'Milan', 'Serie A', array['Ajax', 'Milan']),
  ('Ruud Gullit', 'NED', 'EU', 'MED', 1962, false, 'Milan', 'Serie A', array['Feyenoord', 'PSV', 'Milan', 'Sampdoria', 'Chelsea']),
  ('Frank Rijkaard', 'NED', 'EU', 'MED', 1962, false, 'Milan', 'Serie A', array['Ajax', 'Sporting', 'Zaragoza', 'Milan']),
  ('Dennis Bergkamp', 'NED', 'EU', 'DEL', 1969, false, 'Arsenal', 'Premier', array['Ajax', 'Inter', 'Arsenal']),
  ('Clarence Seedorf', 'NED', 'EU', 'MED', 1976, false, 'Milan', 'Serie A', array['Ajax', 'Sampdoria', 'Real Madrid', 'Inter', 'Milan', 'Botafogo']),
  ('Arjen Robben', 'NED', 'EU', 'DEL', 1984, false, 'Bayern', 'Bundesliga', array['Groningen', 'PSV', 'Chelsea', 'Real Madrid', 'Bayern']),
  ('Robin van Persie', 'NED', 'EU', 'DEL', 1983, false, 'Arsenal', 'Premier', array['Feyenoord', 'Arsenal', 'Manchester United', 'Fenerbahçe']),
  ('Ruud van Nistelrooy', 'NED', 'EU', 'DEL', 1976, false, 'Manchester United', 'Premier', array['Heerenveen', 'PSV', 'Manchester United', 'Real Madrid', 'Hamburgo', 'Málaga']),
  ('Virgil van Dijk', 'NED', 'EU', 'DEF', 1991, false, 'Liverpool', 'Premier', array['Groningen', 'Celtic', 'Southampton', 'Liverpool']),
  ('Frenkie de Jong', 'NED', 'EU', 'MED', 1997, false, 'Barcelona', 'LaLiga', array['Ajax', 'Barcelona']),
  ('Edwin van der Sar', 'NED', 'EU', 'POR', 1970, false, 'Manchester United', 'Premier', array['Ajax', 'Juventus', 'Fulham', 'Manchester United']),
  ('Patrick Kluivert', 'NED', 'EU', 'DEL', 1976, false, 'Barcelona', 'LaLiga', array['Ajax', 'Milan', 'Barcelona', 'Newcastle', 'Valencia', 'PSV']),
  ('Ronald Koeman', 'NED', 'EU', 'DEF', 1963, false, 'Barcelona', 'LaLiga', array['Groningen', 'Ajax', 'PSV', 'Barcelona', 'Feyenoord']),
  ('Zlatan Ibrahimović', 'SWE', 'EU', 'DEL', 1981, false, 'Milan', 'Serie A', array['Malmö', 'Ajax', 'Juventus', 'Inter', 'Barcelona', 'Milan', 'PSG', 'Manchester United', 'LA Galaxy']),
  ('Luka Modrić', 'CRO', 'EU', 'MED', 1985, false, 'Real Madrid', 'LaLiga', array['Dinamo Zagreb', 'Tottenham', 'Real Madrid', 'Milan']),
  ('Davor Šuker', 'CRO', 'EU', 'DEL', 1968, false, 'Sevilla', 'LaLiga', array['Osijek', 'Dinamo Zagreb', 'Sevilla', 'Real Madrid', 'Arsenal', 'West Ham']),
  ('Ivan Rakitić', 'CRO', 'EU', 'MED', 1988, false, 'Barcelona', 'LaLiga', array['Basilea', 'Schalke', 'Sevilla', 'Barcelona']),
  ('Robert Lewandowski', 'POL', 'EU', 'DEL', 1988, false, 'Bayern', 'Bundesliga', array['Lech Poznań', 'Borussia Dortmund', 'Bayern', 'Barcelona']),
  ('Andriy Shevchenko', 'UKR', 'EU', 'DEL', 1976, false, 'Milan', 'Serie A', array['Dinamo de Kiev', 'Milan', 'Chelsea']),
  ('Pavel Nedvěd', 'CZE', 'EU', 'MED', 1972, false, 'Juventus', 'Serie A', array['Sparta Praga', 'Lazio', 'Juventus']),
  ('Petr Čech', 'CZE', 'EU', 'POR', 1982, false, 'Chelsea', 'Premier', array['Rennes', 'Chelsea', 'Arsenal']),
  ('Hristo Stoichkov', 'BUL', 'EU', 'DEL', 1966, false, 'Barcelona', 'LaLiga', array['CSKA Sofía', 'Barcelona', 'Parma']),
  ('Gheorghe Hagi', 'ROU', 'EU', 'MED', 1965, false, 'Galatasaray', 'Otra', array['Steaua', 'Real Madrid', 'Brescia', 'Barcelona', 'Galatasaray']),
  ('Eden Hazard', 'BEL', 'EU', 'DEL', 1991, false, 'Chelsea', 'Premier', array['Lille', 'Chelsea', 'Real Madrid']),
  ('Kevin De Bruyne', 'BEL', 'EU', 'MED', 1991, false, 'Manchester City', 'Premier', array['Genk', 'Chelsea', 'Werder Bremen', 'Wolfsburgo', 'Manchester City', 'Napoli']),
  ('Thibaut Courtois', 'BEL', 'EU', 'POR', 1992, false, 'Real Madrid', 'LaLiga', array['Genk', 'Atlético de Madrid', 'Chelsea', 'Real Madrid']),
  ('Erling Haaland', 'NOR', 'EU', 'DEL', 2000, false, 'Manchester City', 'Premier', array['Molde', 'Salzburgo', 'Borussia Dortmund', 'Manchester City']),
  ('Martin Ødegaard', 'NOR', 'EU', 'MED', 1998, false, 'Arsenal', 'Premier', array['Real Madrid', 'Real Sociedad', 'Arsenal']),
  ('Peter Schmeichel', 'DEN', 'EU', 'POR', 1963, false, 'Manchester United', 'Premier', array['Brøndby', 'Manchester United', 'Sporting', 'Aston Villa', 'Manchester City']),
  ('Michael Laudrup', 'DEN', 'EU', 'MED', 1964, false, 'Barcelona', 'LaLiga', array['Brøndby', 'Lazio', 'Juventus', 'Barcelona', 'Real Madrid', 'Ajax']),
  ('Gareth Bale', 'WAL', 'EU', 'DEL', 1989, false, 'Real Madrid', 'LaLiga', array['Southampton', 'Tottenham', 'Real Madrid', 'Los Angeles FC']),
  ('Ryan Giggs', 'WAL', 'EU', 'MED', 1973, false, 'Manchester United', 'Premier', array['Manchester United']),
  ('Ferenc Puskás', 'HUN', 'EU', 'DEL', 1927, false, 'Real Madrid', 'LaLiga', array['Honvéd', 'Real Madrid']),
  ('Lev Yashin', 'RUS', 'EU', 'POR', 1929, false, 'Dinamo de Moscú', 'Otra', array['Dinamo de Moscú']),
  ('Jan Oblak', 'SVN', 'EU', 'POR', 1993, false, 'Atlético de Madrid', 'LaLiga', array['Olimpija', 'Benfica', 'Atlético de Madrid']),
  ('Nemanja Vidić', 'SRB', 'EU', 'DEF', 1981, false, 'Manchester United', 'Premier', array['Estrella Roja', 'Spartak de Moscú', 'Manchester United', 'Inter']),
  ('Luis Suárez', 'URU', 'SA', 'DEL', 1987, false, 'Barcelona', 'LaLiga', array['Nacional', 'Groningen', 'Ajax', 'Liverpool', 'Barcelona', 'Atlético de Madrid', 'Inter Miami']),
  ('Diego Forlán', 'URU', 'SA', 'DEL', 1979, false, 'Atlético de Madrid', 'LaLiga', array['Independiente', 'Manchester United', 'Villarreal', 'Atlético de Madrid', 'Inter']),
  ('Edinson Cavani', 'URU', 'SA', 'DEL', 1987, false, 'PSG', 'Ligue 1', array['Palermo', 'Napoli', 'PSG', 'Manchester United', 'Valencia', 'Boca Juniors']),
  ('Diego Godín', 'URU', 'SA', 'DEF', 1986, false, 'Atlético de Madrid', 'LaLiga', array['Nacional', 'Villarreal', 'Atlético de Madrid', 'Inter']),
  ('Federico Valverde', 'URU', 'SA', 'MED', 1998, false, 'Real Madrid', 'LaLiga', array['Peñarol', 'Real Madrid', 'Deportivo']),
  ('Radamel Falcao', 'COL', 'SA', 'DEL', 1986, false, 'Atlético de Madrid', 'LaLiga', array['River Plate', 'Oporto', 'Atlético de Madrid', 'Mónaco', 'Galatasaray', 'Rayo Vallecano']),
  ('James Rodríguez', 'COL', 'SA', 'MED', 1991, false, 'Real Madrid', 'LaLiga', array['Banfield', 'Oporto', 'Mónaco', 'Real Madrid', 'Bayern', 'Everton']),
  ('Carlos Valderrama', 'COL', 'SA', 'MED', 1961, false, 'Montpellier', 'Ligue 1', array['Millonarios', 'Montpellier', 'Valladolid']),
  ('Rafael Márquez', 'MEX', 'NA', 'DEF', 1979, false, 'Barcelona', 'LaLiga', array['Atlas', 'Mónaco', 'Barcelona', 'New York Red Bulls']),
  ('Hugo Sánchez', 'MEX', 'NA', 'DEL', 1958, false, 'Real Madrid', 'LaLiga', array['Pumas', 'Atlético de Madrid', 'Real Madrid', 'Rayo Vallecano']),
  ('Javier Hernández', 'MEX', 'NA', 'DEL', 1988, false, 'Manchester United', 'Premier', array['Chivas', 'Manchester United', 'Real Madrid', 'Bayer Leverkusen', 'West Ham', 'Sevilla', 'LA Galaxy']),
  ('Iván Zamorano', 'CHI', 'SA', 'DEL', 1967, false, 'Inter', 'Serie A', array['Sevilla', 'Real Madrid', 'Inter', 'América']),
  ('Alexis Sánchez', 'CHI', 'SA', 'DEL', 1988, false, 'Arsenal', 'Premier', array['Udinese', 'Barcelona', 'Arsenal', 'Manchester United', 'Inter', 'Marsella']),
  ('Arturo Vidal', 'CHI', 'SA', 'MED', 1987, false, 'Juventus', 'Serie A', array['Colo-Colo', 'Bayer Leverkusen', 'Juventus', 'Bayern', 'Barcelona', 'Inter']),
  ('Mohamed Salah', 'EGY', 'AF', 'DEL', 1992, false, 'Liverpool', 'Premier', array['Basilea', 'Chelsea', 'Fiorentina', 'Roma', 'Liverpool']),
  ('Didier Drogba', 'CIV', 'AF', 'DEL', 1978, false, 'Chelsea', 'Premier', array['Guingamp', 'Marsella', 'Chelsea', 'Galatasaray']),
  ('Samuel Eto''o', 'CMR', 'AF', 'DEL', 1981, false, 'Barcelona', 'LaLiga', array['Real Madrid', 'Mallorca', 'Barcelona', 'Inter', 'Chelsea', 'Everton']),
  ('Yaya Touré', 'CIV', 'AF', 'MED', 1983, false, 'Manchester City', 'Premier', array['Mónaco', 'Olympiacos', 'Barcelona', 'Manchester City']),
  ('George Weah', 'LBR', 'AF', 'DEL', 1966, false, 'Milan', 'Serie A', array['Mónaco', 'PSG', 'Milan', 'Chelsea']),
  ('Sadio Mané', 'SEN', 'AF', 'DEL', 1992, false, 'Liverpool', 'Premier', array['Salzburgo', 'Southampton', 'Liverpool', 'Bayern', 'Al Nassr']),
  ('Achraf Hakimi', 'MAR', 'AF', 'DEF', 1998, false, 'PSG', 'Ligue 1', array['Real Madrid', 'Borussia Dortmund', 'Inter', 'PSG']),
  ('Yassine Bounou', 'MAR', 'AF', 'POR', 1991, false, 'Sevilla', 'LaLiga', array['Wydad', 'Atlético de Madrid', 'Girona', 'Sevilla', 'Al Hilal']),
  ('Riyad Mahrez', 'ALG', 'AF', 'DEL', 1991, false, 'Manchester City', 'Premier', array['Le Havre', 'Leicester', 'Manchester City', 'Al Ahli']),
  ('Jay-Jay Okocha', 'NGA', 'AF', 'MED', 1973, false, 'Bolton', 'Premier', array['Eintracht Fráncfort', 'Fenerbahçe', 'PSG', 'Bolton']),
  ('Son Heung-min', 'KOR', 'AS', 'DEL', 1992, false, 'Tottenham', 'Premier', array['Hamburgo', 'Bayer Leverkusen', 'Tottenham', 'Los Angeles FC'])
on conflict (nombre) do nothing;

-- La leyenda de un día (misma para todos; orden barajado fijo)
create or replace function public._leyenda_del_dia(p_dia date)
returns integer language sql security definer set search_path = '' stable as $$
  select id from public.leyendas
  order by md5(id::text || 'gummi-leyenda'), id
  offset ((p_dia - date '2026-01-01') % (select count(*) from public.leyendas)) limit 1;
$$;

-- Pistas de un intento comparado con la solución
create or replace function public._leyenda_pistas(p_intento integer, p_sol integer)
returns jsonb language sql security definer set search_path = '' stable as $$
  select jsonb_build_object(
    'id', i.id, 'nombre', i.nombre, 'pais', i.pais, 'posicion', i.posicion, 'nacimiento', i.nacimiento,
    'mundial', i.mundial, 'club', i.club, 'liga', i.liga,
    'c_pais', case when i.pais = s.pais then 'verde' when i.continente = s.continente then 'amarillo' else 'gris' end,
    'c_posicion', case when i.posicion = s.posicion then 'verde' else 'gris' end,
    'c_liga', case when i.liga = s.liga then 'verde' else 'gris' end,
    'c_club', case when i.club = s.club then 'verde' when i.clubes && s.clubes then 'amarillo' else 'gris' end,
    'c_nacimiento', case when i.nacimiento = s.nacimiento then 'verde' when abs(i.nacimiento - s.nacimiento) <= 3 then 'amarillo' else 'gris' end,
    'flecha', case when s.nacimiento > i.nacimiento then 'arriba' when s.nacimiento < i.nacimiento then 'abajo' else null end,
    'c_mundial', case when i.mundial = s.mundial then 'verde' else 'gris' end,
    'acierto', i.id = s.id)
  from public.leyendas i, public.leyendas s where i.id = p_intento and s.id = p_sol;
$$;

-- Tu partida de hoy
create or replace function public.leyenda_hoy()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id();
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_sol integer := public._leyenda_del_dia(v_dia);
  v_int jsonb; v_res boolean; v_fin boolean; v_racha integer := 0; d date;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  select coalesce(jsonb_agg(public._leyenda_pistas(leyenda_id, v_sol) order by n), '[]'::jsonb),
         coalesce(bool_or(leyenda_id = v_sol), false)
    into v_int, v_res
    from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia;
  v_fin := v_res or jsonb_array_length(v_int) >= 8;
  -- racha: días seguidos acertados (hasta hoy o ayer)
  d := case when v_res then v_dia else v_dia - 1 end;
  loop
    exit when not exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = d and leyenda_id = public._leyenda_del_dia(d));
    v_racha := v_racha + 1; d := d - 1;
  end loop;
  return jsonb_build_object(
    'dia', v_dia, 'numero', (v_dia - date '2026-12-01') + 1,
    'intentos', v_int, 'acertado', v_res, 'terminado', v_fin, 'max', 8, 'racha', v_racha,
    'solucion', case when v_fin then public._leyenda_pistas(v_sol, v_sol) end);
end $$;

-- Probar un futbolista
create or replace function public.leyenda_intentar(p_leyenda integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := public.mi_perfil_id();
  v_dia date := (now() at time zone 'Europe/Madrid')::date;
  v_sol integer := public._leyenda_del_dia(v_dia);
  v_n integer;
begin
  if v_yo is null then raise exception 'Tienes que iniciar sesión'; end if;
  if not exists (select 1 from public.leyendas where id = p_leyenda) then raise exception 'Ese futbolista no está en la lista'; end if;
  perform pg_advisory_xact_lock(hashtext('leyenda:' || v_yo::text));
  if exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia and leyenda_id = v_sol) then
    raise exception 'Ya la has acertado hoy. ¡Vuelve mañana!';
  end if;
  select count(*) into v_n from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia;
  if v_n >= 8 then raise exception 'Ya has gastado los 8 intentos de hoy'; end if;
  if exists (select 1 from public.leyenda_intentos where jugador_id = v_yo and dia = v_dia and leyenda_id = p_leyenda) then
    raise exception 'Ya has probado con ese';
  end if;
  insert into public.leyenda_intentos (jugador_id, dia, n, leyenda_id) values (v_yo, v_dia, v_n + 1, p_leyenda);
  if p_leyenda = v_sol then
    perform public._saldo(v_yo);
    perform public._dar_monedas(v_yo, (array[100, 85, 70, 60, 50, 40, 30, 20])[v_n + 1], 'leyenda', 'leyenda:' || v_dia);
  end if;
  return public.leyenda_hoy();
end $$;

revoke all on function public._leyenda_del_dia(date) from public, anon, authenticated;
revoke all on function public._leyenda_pistas(integer, integer) from public, anon, authenticated;
revoke all on function public.leyenda_hoy() from public, anon;
revoke all on function public.leyenda_intentar(integer) from public, anon;
grant execute on function public.leyenda_hoy() to authenticated;
grant execute on function public.leyenda_intentar(integer) to authenticated;
