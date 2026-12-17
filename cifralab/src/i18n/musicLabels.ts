import type { LanguageCode } from './translations';

const CHORD_QUALITIES_EN: Record<string, string> = {
  'Maior': 'Major',
  'Menor': 'Minor',
  'Power Chord (Quinta)': 'Power chord (fifth)',
  'Maior com Sétima Maior': 'Major seventh',
  'Dominante com Sétima': 'Dominant seventh',
  'Menor com Sétima': 'Minor seventh',
  'Menor com Sétima Maior': 'Minor-major seventh',
  'Suspenso (Quarta)': 'Suspended fourth',
  'Suspenso (Segunda)': 'Suspended second',
  'Diminuto': 'Diminished',
  'Diminuto com Sétima': 'Diminished seventh',
  'Meio-Diminuto': 'Half-diminished',
  'Aumentado': 'Augmented',
  'Maior com Sexta': 'Major sixth',
  'Menor com Sexta': 'Minor sixth',
  'Maior com Nona Adicionada': 'Major add ninth',
  'Menor com Nona Adicionada': 'Minor add ninth',
  'Sétima Suspensa (Quarta)': 'Suspended seventh (fourth)',
  'Maior com Nona e 7M': 'Major ninth',
  'Dominante com Nona': 'Dominant ninth',
  'Menor com Nona e Sétima': 'Minor ninth',
  'Sexta e Nona': 'Sixth and ninth',
  'Sétima e Nona Bemol': 'Dominant seventh flat ninth',
  'Sétima e Nona Aumentada': 'Dominant seventh sharp ninth',
  'Sétima e Quinta Aumentada': 'Dominant seventh sharp fifth',
  'Menor com Décima Primeira': 'Minor eleventh',
  'Dominante com Décima Terceira': 'Dominant thirteenth',
  'Nota Única / Uníssono': 'Single note / unison',
  'Intervalo de Terça Menor (sem 5ª)': 'Minor third interval (no fifth)',
  'Intervalo de Terça Maior (sem 5ª)': 'Major third interval (no fifth)',
};

const CHORD_FUNCTIONS_EN: Record<string, string> = {
  'iv7 · Subdominante': 'iv7 · Subdominant',
  'bVImaj7 · Relativo / Epic': 'bVImaj7 · Relative / epic',
  'bVII7 · Subtônica': 'bVII7 · Subtonic',
  'V7 · Dominante Harmônico': 'V7 · Harmonic dominant',
  'IIImaj7 · Relativo Maior': 'IIImaj7 · Relative major',
  'ii°7 · Pré-Dominante': 'ii°7 · Predominant',
  'IVmaj7 · Subdominante': 'IVmaj7 · Subdominant',
  'V7 · Dominante': 'V7 · Dominant',
  'vi7 · Relativo Menor': 'vi7 · Relative minor',
  'ii7 · Subdominante Relativo': 'ii7 · Relative subdominant',
  'iii7 · Mediante': 'iii7 · Mediant',
  'ivm6 · Empréstimo Modal': 'ivm6 · Modal interchange',
};

const CHORD_REASONS_EN: Record<string, string> = {
  'Prepara movimento melancólico e abre caminho para o dominante.': 'Sets up a melancholic movement and leads into the dominant.',
  'Cria contraste luminoso muito usado em rock, pop e trilhas.': 'Adds a bright contrast often heard in rock, pop, and soundtracks.',
  'Gera cadência modal moderna antes de retornar à tônica.': 'Creates a modern modal cadence before returning to the tonic.',
  'Tensão clássica que resolve diretamente na tônica menor.': 'Classic tension that resolves directly to the minor tonic.',
  'Traz clareza e suavidade ao centro tonal relativo maior.': 'Brings clarity and softness to the relative major tonal center.',
  'Conduz um II–V–i sofisticado típico de jazz e MPB.': 'Leads into a sophisticated ii–V–i progression common in jazz and Brazilian popular music.',
  'Expande a progressão com sensação aberta e estável.': 'Expands the progression with an open, stable feel.',
  'Cria tensão harmônica natural para resolver na tônica.': 'Creates natural harmonic tension that resolves to the tonic.',
  'Adiciona profundidade emocional mantendo notas em comum.': 'Adds emotional depth while retaining shared notes.',
  'Ponte perfeita para iniciar um encadeamento II–V–I.': 'A natural bridge into a ii–V–I sequence.',
  'Suaviza a transição entre a tônica e o quarto ou sexto grau.': 'Softens the transition from the tonic to the fourth or sixth degree.',
  'Cor nostálgica clássica de bossa nova e pop sofisticado.': 'A nostalgic color often found in bossa nova and sophisticated pop.',
};

const CIRCLE_PROGRESSIONS_EN: Record<string, string> = {
  'Progressão clássica de pop, rock e baladas.': 'Classic pop, rock, and ballad progression.',
  'Cadência essencial do jazz, bossa nova e MPB.': 'A core cadence in jazz, bossa nova, and Brazilian popular music.',
  'Base tonal tradicional de blues, folk e rock.': 'A traditional tonal foundation for blues, folk, and rock.',
  'Movimento emotivo partindo do relativo menor.': 'An emotive progression starting from the relative minor.',
};

const TUNINGS_EN: Record<string, string> = {
  'guitar-standard': 'Standard (E A D G B E)',
  'guitar-drop-d': 'Drop D (D A D G B E)',
  'guitar-half-step-down': 'Half step down (Eb Ab Db Gb Bb Eb)',
  'guitar-open-g': 'Open G (D G D G B D)',
  'bass-4-standard': '4-string bass standard (E A D G)',
  'bass-4-drop-d': '4-string bass Drop D (D A D G)',
  'bass-5-standard': '5-string bass standard (B E A D G)',
};

const NOTE_NAMES_PT_TO_EN: Array<[string, string]> = [
  ['Dó#', 'C#'], ['Réb', 'Db'], ['Ré#', 'D#'], ['Mib', 'Eb'],
  ['Fá#', 'F#'], ['Solb', 'Gb'], ['Sol#', 'G#'], ['Láb', 'Ab'],
  ['Lá#', 'A#'], ['Sib', 'Bb'], ['Dó', 'C'], ['Ré', 'D'],
  ['Mi', 'E'], ['Fá', 'F'], ['Sol', 'G'], ['Lá', 'A'], ['Si', 'B'],
];

export function translateChordQuality(value: string, language: LanguageCode): string {
  return language === 'en' ? CHORD_QUALITIES_EN[value] ?? value : value;
}

export function translateChordFunction(value: string, language: LanguageCode): string {
  return language === 'en' ? CHORD_FUNCTIONS_EN[value] ?? value : value;
}

export function translateChordReason(value: string, language: LanguageCode): string {
  return language === 'en' ? CHORD_REASONS_EN[value] ?? value : value;
}

export function translateChordVariation(value: string, language: LanguageCode): string {
  if (language !== 'en') return value;
  const exact: Record<string, string> = {
    'Posição Aberta': 'Open position',
    'Posição Fundamental': 'Root position',
    '1ª Inversão': '1st inversion',
    '2ª Inversão': '2nd inversion',
    'Voicing Aberto (Mão Esq. + Dir.)': 'Open voicing (left + right hand)',
  };
  if (exact[value]) return exact[value];
  return value
    .replace('Pestana / Shell', 'Barre / shell')
    .replace('Forma A', 'A shape')
    .replace('Tríade / Agudo', 'Triad / high voicing')
    .replace('Acorde com 10ª', '10th chord')
    .replace('Posição Corda A', 'A-string position')
    .replace('Tríade Fechada', 'Closed triad')
    .replace('Corda ', 'String ')
    .replace('Casa ', 'Fret ');
}

export function translateTuningName(id: string, fallback: string, language: LanguageCode): string {
  return language === 'en' ? TUNINGS_EN[id] ?? fallback : fallback;
}

export function translateCircleLabel(value: string, language: LanguageCode): string {
  if (language !== 'en') return value;
  let result = value;
  for (const [pt, en] of NOTE_NAMES_PT_TO_EN) result = result.replaceAll(pt, en);
  return result
    .replaceAll('Sem acidentes', 'No accidentals')
    .replaceAll('sustenidos', 'sharps')
    .replaceAll('sustenido', 'sharp')
    .replaceAll('bemóis', 'flats')
    .replaceAll('bemol', 'flat')
    .replaceAll('alterações', 'alterations')
    .replaceAll(' Maior', ' major')
    .replaceAll(' Menor', ' minor')
    .replaceAll('Tônica', 'Tonic')
    .replaceAll('Subdominante Relativo', 'Relative subdominant')
    .replaceAll('Subdominante', 'Subdominant')
    .replaceAll('Dominante Harmônico', 'Harmonic dominant')
    .replaceAll('Dominante', 'Dominant')
    .replaceAll('Relativo Menor', 'Relative minor')
    .replaceAll('Relativo Maior', 'Relative major')
    .replaceAll('Mediante', 'Mediant')
    .replaceAll('Sensível', 'Leading tone')
    .replaceAll('Diminuto', 'Diminished')
    .replaceAll('Pré-Dominante', 'Predominant')
    .replaceAll('Subtônica', 'Subtonic')
    .replaceAll('Empréstimo Modal', 'Modal interchange');
}

export function translateCircleProgressionDescription(value: string, language: LanguageCode): string {
  return language === 'en' ? CIRCLE_PROGRESSIONS_EN[value] ?? value : value;
}
