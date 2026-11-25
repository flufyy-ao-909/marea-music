// Spanish preset names from tryliner/desktop src/languages/locales/es.json
export const EQ_PRESET_LABELS: Record<string, { name: string; hint: string }> = {
  "hifi": {
    "name": "Hi-Fi",
    "hint": "Graves más llenos y mayor claridad, medios sin alterar"
  },
  "clarity": {
    "name": "Claridad",
    "hint": "Elimina la saturación en medios-graves para separar mejor los instrumentos"
  },
  "warmth": {
    "name": "Calidez",
    "hint": "Calidez de estilo analógico, suaviza masters brillantes o estridentes"
  },
  "spacious": {
    "name": "Espacioso",
    "hint": "Un escenario sonoro más amplio y abierto"
  },
  "headphones": {
    "name": "Auriculares",
    "hint": "Compensa las caídas típicas en subgraves y medios-altos de los auriculares"
  },
  "laptop": {
    "name": "Portátil",
    "hint": "Para altavoces pequeños: sin desperdiciar subgraves, con mayor cuerpo"
  },
  "night": {
    "name": "Noche",
    "hint": "Escucha silenciosa: menos retumbos y estridencias, voces nítidas"
  },
  "punch": {
    "name": "Pegada",
    "hint": "Mezcla más ajustada con ataque y bombos contundentes"
  },
  "smooth": {
    "name": "Suave",
    "hint": "Suaviza agudos estridentes para sesiones largas de escucha"
  },
  "pop": {
    "name": "Pop",
    "hint": "Medios más presentes y agudos pulidos"
  },
  "rock": {
    "name": "Rock",
    "hint": "Baterías contundentes y guitarras con pegada"
  },
  "hiphop": {
    "name": "Hip-Hop",
    "hint": "808 contundentes manteniendo las voces al frente"
  },
  "electronic": {
    "name": "Electrónica",
    "hint": "Bombos profundos y sintetizadores nítidos"
  },
  "jazz": {
    "name": "Jazz",
    "hint": "Contrabajo cálido y platillos abiertos"
  },
  "classical": {
    "name": "Clásica",
    "hint": "Sonido de sala natural con suave extensión en ambos extremos"
  },
  "acoustic": {
    "name": "Acústica",
    "hint": "Cuerpo de madera y detalle en las cuerdas"
  },
  "rnb": {
    "name": "R&B",
    "hint": "Voces sedosas sobre graves cálidos y redondeados"
  },
  "lofi": {
    "name": "Lo-Fi",
    "hint": "Agudos atenuados y sonido cálido como de cinta antigua"
  },
  "bass": {
    "name": "Graves",
    "hint": "Más presencia en frecuencias bajas"
  },
  "deep_bass": {
    "name": "Graves profundos",
    "hint": "Subgraves al máximo"
  },
  "less_bass": {
    "name": "Menos graves",
    "hint": "Reduce el retumbo en pistas o altavoces con exceso de graves"
  },
  "vocal": {
    "name": "Vocal",
    "hint": "Realza las voces al frente"
  },
  "treble": {
    "name": "Agudos",
    "hint": "Mayor brillo y detalle en frecuencias altas"
  },
  "loudness": {
    "name": "Loudness",
    "hint": "Realce de graves y agudos para escuchar a bajo volumen"
  }
};

export const EQ_TAB_LABELS = {"enhance": "Mejoras", "genre": "Géneros", "accent": "Acentos", "custom": "Mis ajustes"} as const;
