import type { CountryCode } from '../types/game';

export interface CountryInfo {
  code: CountryCode;
  name: string;
  flag: string;
  weight: number;
  firstNames: readonly string[];
  lastNames: readonly string[];
}

/**
 * Master catalog mapping each CountryCode to its metadata (Spanish display name,
 * emoji flag, realistic football generation weight) and authentic country-specific
 * firstNames / lastNames pools.
 */
export const COUNTRY_CATALOG: Record<CountryCode, CountryInfo> = {
  ES: {
    code: 'ES',
    name: 'España',
    flag: '🇪🇸',
    weight: 22,
    firstNames: [
      'Mateo', 'Lucas', 'Hugo', 'Nico', 'Dani', 'Javi', 'Marc', 'Unai', 'Mikel', 'Aitor',
      'Adrián', 'Rubén',
      'Emilio', 'Fernando', 'Pep', 'Andrés', 'Iker', 'David', 'Carles', 'Sergio', 'Xavi', 'Xabi',
      'Cesc', 'Raúl', 'Santi', 'Andoni', 'Gaizka', 'Rafael', 'Paco', 'Telmo', 'Luis', 'Joaquín',
      'Gerard', 'Jordi', 'Ricardo', 'Santiago', 'Julio', 'Vicente', 'Kiko', 'Juan', 'Amancio', 'Pepe',
      'Julen', 'Álvaro', 'Diego', 'Pablo',
    ],
    lastNames: [
      'Vega', 'Rojas', 'Molina', 'Navarro', 'Castro', 'Lozano', 'Blanco', 'Mora', 'Ortega', 'Cortés',
      'Rivas', 'Bravo', 'Gómez', 'Morales',
      'Butragueño', 'Hierro', 'Torres', 'Guardiola', 'Iniesta', 'Casillas', 'Villa', 'Silva', 'Puyol', 'Ramos',
      'Busquets', 'Hernández', 'Alonso', 'Fàbregas', 'González', 'Cazorla', 'Zubizarreta', 'Mendieta', 'Gordillo', 'Gento',
      'Zarra', 'Aragonés', 'Suárez', 'Arconada', 'Sánchez', 'Piqué', 'Alba', 'Zamora', 'Cañizares', 'Salinas',
      'Del Bosque', 'Narváez', 'Valerón', 'Amaro', 'Reina', 'Guerrero',
    ],
  },
  AR: {
    code: 'AR',
    name: 'Argentina',
    flag: '🇦🇷',
    weight: 10,
    firstNames: [
      'Matías', 'Joaquín', 'Bautista', 'Franco', 'Facundo', 'Nahuel', 'Ramiro', 'Agustín', 'Tomás', 'Nicolás',
      'Diego', 'Lionel', 'Gabriel', 'Mario', 'Juan', 'Claudio', 'Fernando', 'Javier', 'Hernán', 'Pablo',
      'Ariel', 'Sergio', 'Ángel', 'Carlos', 'Roberto', 'Jorge', 'Daniel', 'Martín', 'Gonzalo', 'Alfredo',
      'Ubaldo', 'Esteban', 'Walter', 'Óscar', 'Omar', 'Julián', 'Lautaro', 'Enzo',
    ],
    lastNames: [
      'Báez', 'Zárate', 'Peralta', 'Villalba', 'Ponce', 'Acosta', 'Romero', 'Molina', 'Gómez', 'Sosa',
      'Maradona', 'Messi', 'Batistuta', 'Kempes', 'Riquelme', 'Caniggia', 'Redondo', 'Zanetti', 'Crespo', 'Aimar',
      'Ortega', 'Agüero', 'Di María', 'Tevez', 'Mascherano', 'Simeone', 'Verón', 'Ayala', 'Valdano', 'Burruchaga',
      'Passarella', 'Palermo', 'Higuaín', 'Di Stéfano', 'Fillol', 'Cambiasso', 'Samuel', 'Ruggeri', 'Sívori', 'Álvarez',
      'Martínez', 'Fernández',
    ],
  },
  BR: {
    code: 'BR',
    name: 'Brasil',
    flag: '🇧🇷',
    weight: 10,
    firstNames: [
      'Vitor', 'Caio', 'Murilo', 'Henrique', 'Gustavo', 'Gabriel', 'Matheus', 'Rafael', 'Lucas', 'Bruno',
      'Ronaldinho', 'Ronaldo', 'Pelé', 'Romário', 'Rivaldo', 'Roberto', 'Kaká', 'Zico', 'Garrincha', 'Sócrates',
      'Cafu', 'Neymar', 'Bebeto', 'Cláudio', 'Juninho', 'Dani', 'Marcelo', 'Adriano', 'Denílson', 'Carlos',
      'Paulo', 'Júlio', 'Luís', 'Thiago', 'Vinícius', 'Lúcio', 'Dida', 'Careca', 'Jairzinho', 'Raí',
    ],
    lastNames: [
      'Rodrigues', 'Almeida', 'Araújo', 'Martins', 'Rocha', 'Teixeira', 'Moreira', 'Cardoso', 'Freitas', 'Moura',
      'Gaúcho', 'Nazário', 'Nascimento', 'Carlos', 'Rivellino', 'Silva', 'Santos', 'Oliveira', 'Souza', 'Costa',
      'Lima', 'Pereira', 'Leite', 'Coimbra', 'Taffarel', 'Pernambucano', 'Alves', 'Vieira', 'Alberto', 'Falcão',
      'César', 'Fabiano', 'Dunga', 'Casemiro', 'Coutinho', 'Firmino', 'Ribeiro', 'Mendes', 'Barbosa', 'Batista',
    ],
  },
  PT: {
    code: 'PT',
    name: 'Portugal',
    flag: '🇵🇹',
    weight: 6,
    firstNames: [
      'Duarte', 'Gonçalo', 'Afonso', 'Filipe', 'André', 'Vasco', 'Martim', 'Francisco',
      'Cristiano', 'Eusébio', 'Luís', 'Rui', 'Deco', 'Pepe', 'Fernando', 'Vítor', 'Ricardo', 'Simão',
      'Paulo', 'João', 'Bruno', 'Bernardo', 'Rúben', 'Pedro', 'Nuno', 'Sérgio', 'Mário', 'Fábio',
      'Nani', 'Diogo', 'Rafael', 'Tiago',
    ],
    lastNames: [
      'Tavares', 'Nunes', 'Lopes', 'Marques', 'Antunes', 'Coelho', 'Monteiro', 'Teixeira', 'Neves',
      'Ronaldo', 'Ferreira', 'Figo', 'Costa', 'Patrício', 'Sousa', 'Couto', 'Chalana', 'Baía', 'Carvalho',
      'Quaresma', 'Sabrosa', 'Futre', 'Moutinho', 'Fernandes', 'Silva', 'Dias', 'Pauleta', 'Gomes', 'Conceição',
      'Coluna', 'Coentrão', 'Mendes', 'Maniche',
    ],
  },
  FR: {
    code: 'FR',
    name: 'Francia',
    flag: '🇫🇷',
    weight: 8,
    firstNames: [
      'Léon', 'Théo', 'Jules', 'Bastien', 'Dorian', 'Lucas', 'Enzo', 'Clément', 'Romain', 'Maxime',
      'Zinedine', 'Michel', 'Thierry', 'Kylian', 'Karim', 'Eric', 'Didier', 'Patrick', 'Lilian', 'Marcel',
      'Laurent', 'Fabien', 'Robert', 'David', 'Claude', 'Franck', "N'Golo", 'Paul', 'Antoine', 'Olivier',
      'Hugo', 'Jean-Pierre', 'Raymond', 'Just', 'Bixente', 'Emmanuel', 'Youri', 'Raphaël',
    ],
    lastNames: [
      'Morel', 'Girard', 'Mercier', 'Lefevre', 'Rousseau', 'Chevalier', 'Garnier', 'Faure', 'Perrin', 'Dupont',
      'Zidane', 'Platini', 'Henry', 'Mbappé', 'Benzema', 'Cantona', 'Deschamps', 'Vieira', 'Thuram', 'Desailly',
      'Blanc', 'Barthez', 'Pirès', 'Trezeguet', 'Makélélé', 'Ribéry', 'Kanté', 'Pogba', 'Griezmann', 'Giroud',
      'Lloris', 'Papin', 'Kopa', 'Fontaine', 'Lizarazu', 'Petit', 'Djorkaeff', 'Varane',
    ],
  },
  IT: {
    code: 'IT',
    name: 'Italia',
    flag: '🇮🇹',
    weight: 7,
    firstNames: [
      'Lorenzo', 'Davide', 'Simone', 'Niccolò', 'Federico', 'Luca', 'Giacomo', 'Edoardo', 'Riccardo', 'Tommaso',
      'Matteo', 'Roberto', 'Paolo', 'Franco', 'Alessandro', 'Francesco', 'Andrea', 'Gianluigi', 'Fabio', 'Dino',
      'Giuseppe', 'Gianni', 'Sandro', 'Luigi', 'Giacinto', 'Gaetano', 'Gennaro', 'Filippo', 'Christian', 'Gianfranco',
      'Gianluca', 'Daniele', 'Giorgio', 'Leonardo', 'Marco', 'Antonio', 'Demetrio', 'Salvatore',
    ],
    lastNames: [
      'Bianchi', 'Conti', 'Ricci', 'Marchetti', 'Bellini', 'Lombardi', 'Gallo', 'Russo', 'Ferrari', 'Romano',
      'Moretti', 'Baggio', 'Maldini', 'Rossi', 'Baresi', 'Del Piero', 'Nesta', 'Totti', 'Pirlo', 'Buffon',
      'Cannavaro', 'Zoff', 'Meazza', 'Rivera', 'Mazzola', 'Riva', 'Facchetti', 'Scirea', 'Gattuso', 'Inzaghi',
      'Vieri', 'Zola', 'Vialli', 'De Rossi', 'Chiellini', 'Bonucci', 'Tardelli', 'Albertini', 'Schillaci',
    ],
  },
  DE: {
    code: 'DE',
    name: 'Alemania',
    flag: '🇩🇪',
    weight: 7,
    firstNames: [
      'Niklas', 'Timo', 'Elias', 'Florian', 'Kai', 'Julian', 'Leon', 'Felix', 'Moritz', 'Jan',
      'Jonas', 'Franz', 'Gerd', 'Thomas', 'Lothar', 'Karl-Heinz', 'Jürgen', 'Rudi', 'Oliver', 'Michael',
      'Miroslav', 'Philipp', 'Bastian', 'Toni', 'Manuel', 'Matthias', 'Andreas', 'Sepp', 'Paul', 'Bernd',
      'Uwe', 'Günter', 'Stefan', 'Mesut', 'Marco', 'Mario', 'Fritz', 'Lukas',
    ],
    lastNames: [
      'Keller', 'Weber', 'Richter', 'Bauer', 'Brandt', 'Schmidt', 'Schneider', 'Fischer', 'Wagner', 'Becker',
      'Vogel', 'Beckenbauer', 'Müller', 'Matthäus', 'Rummenigge', 'Klinsmann', 'Völler', 'Kahn', 'Ballack', 'Klose',
      'Lahm', 'Schweinsteiger', 'Kroos', 'Neuer', 'Sammer', 'Brehme', 'Maier', 'Breitner', 'Schuster', 'Seeler',
      'Netzer', 'Effenberg', 'Özil', 'Reus', 'Götze', 'Walter', 'Podolski', 'Bierhoff',
    ],
  },
  EN: {
    code: 'EN',
    name: 'Inglaterra',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    weight: 7,
    firstNames: [
      'Callum', 'Kieran', 'Jack', 'Oliver', 'Charlie', 'Alfie', 'Liam', 'Mason', 'Connor', 'Jamie',
      'Bobby', 'George', 'Kenny', 'Gary', 'Alan', 'David', 'Paul', 'Wayne', 'Steven', 'Frank',
      'Rio', 'John', 'Ashley', 'Michael', 'Ryan', 'Gareth', 'Ian', 'Denis', 'Graeme', 'Gordon',
      'Peter', 'Bryan', 'Kevin', 'Stanley', 'Geoff', 'Harry', 'Jude', 'Matt',
    ],
    lastNames: [
      'Fletcher', 'Bennett', 'Walsh', 'Walker', 'Wright', 'Thompson', 'White', 'Hughes', 'Edwards', 'Taylor',
      'Charlton', 'Moore', 'Best', 'Dalglish', 'Lineker', 'Shearer', 'Beckham', 'Gascoigne', 'Scholes', 'Rooney',
      'Gerrard', 'Lampard', 'Ferdinand', 'Terry', 'Cole', 'Owen', 'Giggs', 'Bale', 'Rush', 'Law',
      'Souness', 'Banks', 'Shilton', 'Robson', 'Keegan', 'Matthews', 'Hurst', 'Kane', 'Bellingham', 'Le Tissier',
    ],
  },
  NL: {
    code: 'NL',
    name: 'Países Bajos',
    flag: '🇳🇱',
    weight: 5,
    firstNames: [
      'Bram', 'Luuk', 'Sem', 'Milan', 'Thijs', 'Lars', 'Stijn', 'Koen',
      'Daan', 'Johan', 'Marco', 'Ruud', 'Frank', 'Dennis', 'Ronald', 'Clarence', 'Edgar', 'Patrick',
      'Edwin', 'Arjen', 'Wesley', 'Robin', 'Marc', 'Phillip', 'Jaap', 'Rob', 'Giovanni', 'Rafael',
      'Virgil', 'Frenkie', 'Mark', 'Dirk',
    ],
    lastNames: [
      'Bakker', 'Jansen', 'Visser', 'Smit', 'Meijer', 'Mulder', 'De Groot', 'Dekker',
      'De Vries', 'Cruyff', 'Neeskens', 'Van Basten', 'Gullit', 'Van Nistelrooy', 'Krol', 'Rijkaard', 'De Boer', 'Bergkamp',
      'Koeman', 'Seedorf', 'Davids', 'Kluivert', 'Van der Sar', 'Robben', 'Sneijder', 'Van Persie', 'Overmars', 'Cocu',
      'Stam', 'Rensenbrink', 'Van Bronckhorst', 'Van der Vaart', 'Van Dijk', 'De Jong', 'Van Bommel', 'Kuyt',
    ],
  },
  CO: {
    code: 'CO',
    name: 'Colombia',
    flag: '🇨🇴',
    weight: 4,
    firstNames: [
      'Camilo', 'Sebastián', 'Esteban', 'Fabián', 'Mateo', 'Santiago', 'Jhon', 'Cristian',
      'Carlos', 'Faustino', 'Radamel', 'René', 'Freddy', 'Iván', 'Mario', 'Óscar', 'Faryd', 'Adolfo',
      'Víctor', 'Leonel', 'Juan', 'David', 'Luis', 'James', 'Andrés', 'Teófilo', 'Jackson', 'Duván',
      'Willington', 'Jorge',
    ],
    lastNames: [
      'Ochoa', 'Vargas', 'Cárdenas', 'Orozco', 'Pineda', 'Muriel', 'Arias', 'Barrios',
      'Valderrama', 'Asprilla', 'Falcao', 'Higuita', 'Rincón', 'Córdoba', 'Yepes', 'Mondragón', 'Valencia', 'Aristizábal',
      'Álvarez', 'Cuadrado', 'Quintero', 'Ospina', 'Díaz', 'Rodríguez', 'Escobar', 'Gutiérrez', 'Martínez', 'Zapata',
      'Ortiz', 'Bermúdez', 'Bacca', 'Ángel',
    ],
  },
  UY: {
    code: 'UY',
    name: 'Uruguay',
    flag: '🇺🇾',
    weight: 4,
    firstNames: [
      'Facundo', 'Matías', 'Agustín', 'Nicolás', 'Guillermo', 'Lucas', 'Gastón', 'Bruno',
      'Enzo', 'Diego', 'Luis', 'Edinson', 'Álvaro', 'Obdulio', 'Juan', 'Alcides', 'Héctor', 'José',
      'Ladislao', 'Rubén', 'Paolo', 'Gustavo', 'Fernando', 'Sebastián', 'Walter', 'Federico', 'Darwin', 'Ronald',
      'Rodrigo', 'Martín',
    ],
    lastNames: [
      'Olivera', 'Viña', 'Torreira', 'Méndez', 'Rodríguez', 'Silva', 'Pellistri', 'Rochet',
      'Francescoli', 'Forlán', 'Godín', 'Lugano', 'Suárez', 'Cavani', 'Recoba', 'Varela', 'Schiaffino', 'Ghiggia',
      'Scarone', 'Nasazzi', 'Mazurkiewicz', 'Sosa', 'Montero', 'Poyet', 'Muslera', 'Abreu', 'Pandiani', 'Valverde',
      'Núñez', 'Araújo', 'Bentancur', 'Cáceres',
    ],
  },
  MX: {
    code: 'MX',
    name: 'México',
    flag: '🇲🇽',
    weight: 4,
    firstNames: [
      'Tadeo', 'Santiago', 'Diego', 'Mateo', 'Emilio', 'Gael', 'César', 'Jesús',
      'Hugo', 'Rafael', 'Cuauhtémoc', 'Jorge', 'Javier', 'Jared', 'Claudio', 'Pavel', 'Guillermo', 'Andrés',
      'Carlos', 'Giovani', 'Luis', 'Héctor', 'Manuel', 'Antonio', 'Raúl', 'Hirving', 'Edson', 'Oribe',
      'Oswaldo', 'Ramón',
    ],
    lastNames: [
      'Chávez', 'Juárez', 'Cervantes', 'Macías', 'Salazar', 'Zúñiga', 'Mendoza', 'Vega',
      'Sánchez', 'Márquez', 'Blanco', 'Campos', 'Hernández', 'Borgetti', 'Suárez', 'Pardo', 'Ochoa', 'Guardado',
      'Vela', 'Dos Santos', 'García', 'Moreno', 'Negrete', 'Carbajal', 'Jiménez', 'Lozano', 'Álvarez', 'Peralta',
      'Herrera', 'Ramírez',
    ],
  },
  CL: {
    code: 'CL',
    name: 'Chile',
    flag: '🇨🇱',
    weight: 3,
    firstNames: [
      'Vicente', 'Gabriel', 'Felipe', 'Tomás', 'Nicolás', 'Lucas', 'Ignacio', 'Rodrigo',
      'Elías', 'Iván', 'Marcelo', 'Alexis', 'Arturo', 'Claudio', 'Gary', 'Carlos', 'Charles', 'Eduardo',
      'Jorge', 'Matías', 'David', 'Humberto', 'Roberto', 'Mauricio', 'Jean', 'Sergio', 'Patricio', 'Esteban',
    ],
    lastNames: [
      'Tapia', 'Vera', 'Fuentes', 'Osorio', 'Díaz', 'Contreras', 'Muñoz', 'Araya',
      'Figueroa', 'Zamorano', 'Salas', 'Sánchez', 'Vidal', 'Bravo', 'Medel', 'Caszely', 'Aránguiz', 'Vargas',
      'Valdivia', 'Fernández', 'Pizarro', 'Suazo', 'Rojas', 'Isla', 'Beausejour', 'Livingstone', 'Yáñez', 'Paredes',
    ],
  },
  HR: {
    code: 'HR',
    name: 'Croacia',
    flag: '🇭🇷',
    weight: 3,
    firstNames: [
      'Filip', 'Milan', 'Stefan', 'Lovro', 'Bruno', 'Marko', 'Nikola', 'Petar',
      'Luka', 'Mateo', 'Robert', 'Davor', 'Zvonimir', 'Ivan', 'Mario', 'Marcelo', 'Josko', 'Darijo',
      'Slaven', 'Aljoša', 'Alen', 'Dado', 'Niko', 'Ivica', 'Vedran', 'Dejan', 'Danijel', 'Igor',
    ],
    lastNames: [
      'Horvat', 'Babic', 'Novak', 'Majer', 'Pasalic', 'Petkovic', 'Vukovic', 'Maric',
      'Modric', 'Kovacic', 'Jarni', 'Prosinecki', 'Suker', 'Boban', 'Rakitic', 'Perisic', 'Mandzukic', 'Brozovic',
      'Gvardiol', 'Srna', 'Bilic', 'Asanovic', 'Boksic', 'Prso', 'Kovac', 'Olic', 'Corluka', 'Lovren',
      'Subasic', 'Tudor',
    ],
  },
  BE: {
    code: 'BE',
    name: 'Bélgica',
    flag: '🇧🇪',
    weight: 3,
    firstNames: [
      'Leandro', 'Charles', 'Arthur', 'Wout', 'Timothy', 'Thomas', 'Johan', 'Koen',
      'Kevin', 'Eden', 'Romelu', 'Thibaut', 'Vincent', 'Enzo', 'Jean-Marie', 'Michel', 'Jan', 'Eric',
      'Paul', 'Luc', 'Marc', 'Dries', 'Toby', 'Mousa', 'Marouane', 'Radja', 'Axel', 'Youri',
    ],
    lastNames: [
      'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Willems', 'Claes', 'De Smet', 'Vermeulen',
      'De Bruyne', 'Hazard', 'Lukaku', 'Courtois', 'Kompany', 'Scifo', 'Pfaff', "Preud'homme", 'Ceulemans', 'Vertonghen',
      'Gerets', 'Van Himst', 'Nilis', 'Wilmots', 'Mertens', 'Alderweireld', 'Dembélé', 'Fellaini', 'Nainggolan', 'Witsel',
      'Tielemans',
    ],
  },
  MA: {
    code: 'MA',
    name: 'Marruecos',
    flag: '🇲🇦',
    weight: 3,
    firstNames: [
      'Tariq', 'Sami', 'Nabil', 'Brahim', 'Bilal', 'Amine', 'Walid', 'Karim',
      'Achraf', 'Hakim', 'Yassine', 'Sofyan', 'Youssef', 'Noussair', 'Mustapha', 'Noureddine', 'Badou', 'Larbi',
      'Medhi', 'Marouane', 'Adel', 'Mbark', 'Aziz', 'Mohamed', 'Ahmed', 'Salaheddine', 'Nayef', 'Azzedine',
    ],
    lastNames: [
      'Saiss', 'Harit', 'Benali', 'Berrada', 'Chakir', 'Haddad', 'Mansouri', 'Tazi',
      'Hakimi', 'Ziyech', 'Bounou', 'Amrabat', 'En-Nesyri', 'Mazraoui', 'Hadji', 'Naybet', 'Zaki', 'Benbarek',
      'Benatia', 'Chamakh', 'Taarabt', 'Boussoufa', 'Bouderbala', 'Timoumi', 'Faras', 'Bassir', 'Aguerd', 'Ounahi',
    ],
  },
  SE: {
    code: 'SE',
    name: 'Suecia',
    flag: '🇸🇪',
    weight: 2,
    firstNames: [
      'Sven', 'Ludwig', 'Filip', 'Lucas', 'Hugo', 'Oskar', 'Erik', 'Axel',
      'Zlatan', 'Henrik', 'Freddie', 'Tomas', 'Martin', 'Thomas', 'Gunnar', 'Nils', 'Kurt', 'Glenn',
      'Olof', 'Kim', 'Patrik', 'Anders', 'Emil', 'Alexander', 'Viktor', 'Dejan', 'Jonas', 'Andreas',
    ],
    lastNames: [
      'Lindqvist', 'Nyman', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Olsson', 'Lindberg',
      'Ibrahimović', 'Larsson', 'Ljungberg', 'Brolin', 'Dahlin', 'Ravelli', 'Nordahl', 'Gren', 'Liedholm', 'Hamrin',
      'Strömberg', 'Mellberg', 'Källström', 'Andersson', 'Svensson', 'Forsberg', 'Isak', 'Gyökeres', 'Kulusevski', 'Thern',
      'Isaksson',
    ],
  },
  DK: {
    code: 'DK',
    name: 'Dinamarca',
    flag: '🇩🇰',
    weight: 2,
    firstNames: [
      'Mikkel', 'Andreas', 'Joakim', 'Jonas', 'Mads', 'Victor', 'Frederik', 'Emil',
      'Michael', 'Brian', 'Peter', 'Kasper', 'Allan', 'Preben', 'Christian', 'Søren', 'Frank', 'Morten',
      'Jan', 'Kim', 'Jon', 'Ebbe', 'Thomas', 'Daniel', 'Simon', 'Nicklas', 'Jesper', 'Rasmus',
      'Martin',
    ],
    lastNames: [
      'Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Madsen',
      'Laudrup', 'Schmeichel', 'Simonsen', 'Elkjær', 'Eriksen', 'Lerby', 'Arnesen', 'Olsen', 'Mølby', 'Vilfort',
      'Tomasson', 'Sand', 'Gravesen', 'Helveg', 'Agger', 'Kjær', 'Bendtner', 'Grønkjær', 'Højlund', 'Laursen',
    ],
  },
  JP: {
    code: 'JP',
    name: 'Japón',
    flag: '🇯🇵',
    weight: 2,
    firstNames: [
      'Wataru', 'Junya', 'Ao', 'Ayase', 'Ko', 'Haruto', 'Ren', 'Sora',
      'Takefusa', 'Hidetoshi', 'Shunsuke', 'Keisuke', 'Shinji', 'Kazuyoshi', 'Kunishige', 'Yasuhito', 'Junichi', 'Yuto',
      'Makoto', 'Maya', 'Kaoru', 'Takumi', 'Takehiro', 'Daichi', 'Ritsu', 'Eiji', 'Atsuto', 'Hiroki',
    ],
    lastNames: [
      'Ito', 'Tanaka', 'Ueda', 'Morita', 'Sato', 'Suzuki', 'Takahashi', 'Watanabe',
      'Kubo', 'Nakata', 'Nakamura', 'Honda', 'Kagawa', 'Ono', 'Okazaki', 'Miura', 'Kamamoto', 'Endo',
      'Inamoto', 'Nagatomo', 'Hasebe', 'Yoshida', 'Mitoma', 'Minamino', 'Tomiyasu', 'Kamada', 'Doan', 'Kawashima',
      'Uchida', 'Sakai',
    ],
  },
  US: {
    code: 'US',
    name: 'Estados Unidos',
    flag: '🇺🇸',
    weight: 2,
    firstNames: [
      'Matt', 'Brenden', 'Caleb', 'Aiden', 'Ethan', 'Noah', 'Logan', 'Hunter',
      'Landon', 'Clint', 'Christian', 'Tim', 'Claudio', 'Brian', 'Brad', 'Kasey', 'Eric', 'Alexi',
      'Tab', 'Marcelo', 'Cobi', 'Tony', 'Carlos', 'Michael', 'Jozy', 'DaMarcus', 'Weston', 'Tyler',
    ],
    lastNames: [
      'Robinson', 'Turner', 'Brooks', 'Carter', 'Cooper', 'Parker', 'Morgan', 'Foster',
      'Donovan', 'Dempsey', 'Pulisic', 'Howard', 'Weah', 'Reyna', 'McBride', 'Friedel', 'Keller', 'Wynalda',
      'Lalas', 'Ramos', 'Balboa', 'Jones', 'Meola', 'Bocanegra', 'Bradley', 'Altidore', 'Beasley', 'McKennie',
      'Adams',
    ],
  },
  NG: {
    code: 'NG',
    name: 'Nigeria',
    flag: '🇳🇬',
    weight: 2,
    firstNames: [
      'Samuel', 'Alex', 'Kelechi', 'Taiwo', 'Moses', 'Emeka', 'Chidi', 'Tunde',
      'Finidi', 'Jay-Jay', 'Nwankwo', 'Rashidi', 'Victor', 'Emmanuel', 'Sunday', 'Taribo', 'Celestine', 'Daniel',
      'Stephen', 'Peter', 'Vincent', 'John', 'Obafemi', 'Yakubu', 'Joseph', 'Julius', 'Ademola', 'Wilfred',
    ],
    lastNames: [
      'Chukwueze', 'Iwobi', 'Iheanacho', 'Bassey', 'Aina', 'Okafor', 'Balogun', 'Okoye',
      'George', 'Okocha', 'Kanu', 'Yekini', 'Osimhen', 'Ikpeba', 'Amunike', 'Oliseh', 'West', 'Babayaro',
      'Amokachi', 'Keshi', 'Rufai', 'Enyeama', 'Mikel', 'Martins', 'Aiyegbeni', 'Yobo', 'Aghahowa', 'Lookman',
      'Ndidi',
    ],
  },
  SN: {
    code: 'SN',
    name: 'Senegal',
    flag: '🇸🇳',
    weight: 2,
    firstNames: [
      'Pape', 'Iliman', 'Boulaye', 'Abdou', 'Youssouf', 'Lamine', 'Mamadou', 'Ousmane',
      'Sadio', 'Kalidou', 'Édouard', 'Idrissa', 'El-Hadji', 'Papa', 'Henri', 'Khalilou', 'Aliou', 'Tony',
      'Salif', 'Demba', 'Papiss', 'Ismaïla', 'Nicolas', 'Habib', 'Jules', 'Moussa', 'Cheikhou', 'Souleymane',
    ],
    lastNames: [
      'Diallo', 'Ndiaye', 'Dia', 'Sabaly', 'Fall', 'Faye', 'Seck', 'Niang',
      'Mané', 'Koulibaly', 'Mendy', 'Gueye', 'Diouf', 'Diop', 'Camara', 'Fadiga', 'Cissé', 'Sylva',
      'Diao', 'Ba', 'Sarr', 'Jackson', 'Beye', 'Bocandé', 'Sow', 'Kouyaté', 'Diawara',
    ],
  },
  PL: {
    code: 'PL',
    name: 'Polonia',
    flag: '🇵🇱',
    weight: 2,
    firstNames: [
      'Sebastian', 'Karol', 'Michał', 'Tomasz', 'Paweł', 'Mateusz', 'Dawid', 'Bartosz',
      'Robert', 'Zbigniew', 'Grzegorz', 'Kazimierz', 'Włodzimierz', 'Jan', 'Andrzej', 'Władysław', 'Jerzy', 'Wojciech',
      'Piotr', 'Jakub', 'Łukasz', 'Kamil', 'Arkadiusz', 'Ebi', 'Artur', 'Maciej', 'Krzysztof', 'Jacek',
    ],
    lastNames: [
      'Bednarek', 'Kiwior', 'Kowalski', 'Nowak', 'Wiśniewski', 'Kamiński', 'Mazur', 'Krawczyk',
      'Lewandowski', 'Boniek', 'Lato', 'Krychowiak', 'Deyna', 'Lubański', 'Tomaszewski', 'Szarmach', 'Żmuda', 'Dudek',
      'Szczęsny', 'Zieliński', 'Błaszczykowski', 'Piszczek', 'Fabiański', 'Glik', 'Milik', 'Smolarek', 'Boruc', 'Żurawski',
      'Piątek', 'Krzynówek',
    ],
  },
  CH: {
    code: 'CH',
    name: 'Suiza',
    flag: '🇨🇭',
    weight: 2,
    firstNames: [
      'Remo', 'Denis', 'Ruben', 'Gregor', 'Nico', 'Silvan', 'Noah', 'Lukas',
      'Granit', 'Yann', 'Xherdan', 'Stéphane', 'Alexander', 'Stephan', 'Manuel', 'Ciriaco', 'Alain', 'Kubilay',
      'Hakan', 'Johan', 'Tranquillo', 'Gökhan', 'Valon', 'Diego', 'Ricardo', 'Breel', 'Haris', 'Fabian',
    ],
    lastNames: [
      'Freuler', 'Zakaria', 'Vargas', 'Kobel', 'Meier', 'Schmid', 'Keller', 'Steiner',
      'Xhaka', 'Sommer', 'Shaqiri', 'Chapuisat', 'Henchoz', 'Frei', 'Lichtsteiner', 'Akanji', 'Sforza', 'Sutter',
      'Türkyilmaz', 'Yakin', 'Vogel', 'Barnetta', 'Inler', 'Behrami', 'Benaglio', 'Rodríguez', 'Embolo', 'Seferović',
      'Schär',
    ],
  },
};

export const ALL_COUNTRY_CODES = Object.keys(COUNTRY_CATALOG) as CountryCode[];

const TOTAL_COUNTRY_WEIGHT = ALL_COUNTRY_CODES.reduce(
  (sum, code) => sum + COUNTRY_CATALOG[code].weight,
  0
);

export function isValidCountryCode(code: unknown): code is CountryCode {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(COUNTRY_CATALOG, code);
}

export function getCountryInfo(code?: CountryCode | string | null): CountryInfo {
  if (isValidCountryCode(code)) {
    return COUNTRY_CATALOG[code];
  }
  return COUNTRY_CATALOG.ES;
}

/**
 * Deterministically picks a country from COUNTRY_CATALOG using its configured football weight.
 */
export function pickWeightedCountryCode(rng: () => number): CountryCode {
  let roll = rng() * TOTAL_COUNTRY_WEIGHT;
  for (const code of ALL_COUNTRY_CODES) {
    roll -= COUNTRY_CATALOG[code].weight;
    if (roll < 0) return code;
  }
  return 'ES';
}

// Precomputed normalized lookup tables so legacy players can be mapped back to their country in O(1)
const FIRST_NAME_TO_COUNTRIES = new Map<string, CountryCode[]>();
const LAST_NAME_TO_COUNTRIES = new Map<string, CountryCode[]>();

function normalizeNameToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

for (const code of ALL_COUNTRY_CODES) {
  const info = COUNTRY_CATALOG[code];
  for (const fn of info.firstNames) {
    const key = normalizeNameToken(fn);
    const arr = FIRST_NAME_TO_COUNTRIES.get(key) ?? [];
    if (!arr.includes(code)) arr.push(code);
    FIRST_NAME_TO_COUNTRIES.set(key, arr);
  }
  for (const ln of info.lastNames) {
    const key = normalizeNameToken(ln);
    const arr = LAST_NAME_TO_COUNTRIES.get(key) ?? [];
    if (!arr.includes(code)) arr.push(code);
    LAST_NAME_TO_COUNTRIES.set(key, arr);
  }
}

function hashFallback(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Infers a player's country by looking up their firstName and lastName inside COUNTRY_CATALOG.
 * Prefers a country that matches BOTH firstName and lastName, then lastName, then firstName,
 * falling back deterministically to a country code derived from fallbackSeed.
 */
export function inferCountryFromPlayerName(fullName: string, fallbackSeed = ''): CountryCode {
  const clean = fullName.trim().replace(/\s+Jr\.$/i, '');
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    const firstKey = normalizeNameToken(parts[0]);
    const lastKey = normalizeNameToken(parts.slice(1).join(' '));
    const firstMatches = FIRST_NAME_TO_COUNTRIES.get(firstKey) ?? [];
    const lastMatches = LAST_NAME_TO_COUNTRIES.get(lastKey) ?? [];

    // Exact country containing BOTH firstName and lastName
    const both = lastMatches.filter((c) => firstMatches.includes(c));
    if (both.length > 0) return both[0];

    // Prefer lastName match (strongly diagnostic of nationality)
    if (lastMatches.length > 0) return lastMatches[0];
    if (firstMatches.length > 0) return firstMatches[0];
  } else if (parts.length === 1) {
    const singleKey = normalizeNameToken(parts[0]);
    const lastMatches = LAST_NAME_TO_COUNTRIES.get(singleKey);
    if (lastMatches && lastMatches.length > 0) return lastMatches[0];
    const firstMatches = FIRST_NAME_TO_COUNTRIES.get(singleKey);
    if (firstMatches && firstMatches.length > 0) return firstMatches[0];
  }

  const idx = hashFallback(`${fullName}_${fallbackSeed}`) % ALL_COUNTRY_CODES.length;
  return ALL_COUNTRY_CODES[idx];
}
