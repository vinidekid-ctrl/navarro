export type LanguageCode = 'pt' | 'en' | 'es' | 'fr' | 'de';

export type ThemePreset = 'cozy' | 'serious' | 'digital' | 'analog';

export type ColorMode = 'light' | 'dark';

export const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string; short: string }> = [
  { code: 'pt', label: 'Português', short: 'PT' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
];

export const THEME_OPTIONS: Array<{ id: ThemePreset; labels: Record<LanguageCode, string> }> = [
  {
    id: 'cozy',
    labels: { pt: 'Cozy', en: 'Cozy', es: 'Acogedor', fr: 'Cosy', de: 'Gemütlich' },
  },
  {
    id: 'serious',
    labels: { pt: 'Sério', en: 'Serious', es: 'Serio', fr: 'Sobre', de: 'Seriös' },
  },
  {
    id: 'digital',
    labels: { pt: 'Digital', en: 'Digital', es: 'Digital', fr: 'Numérique', de: 'Digital' },
  },
  {
    id: 'analog',
    labels: { pt: 'Analógico', en: 'Analog', es: 'Analógico', fr: 'Analogique', de: 'Analog' },
  },
];

export interface FoxTip {
  id: string;
  category: 'circle' | 'harmony' | 'voicing';
  title: string;
  body: string;
  exampleLabel: string;
  exampleMidi: number[];
}

export interface TranslationBundle {
  nav: {
    identifier: string;
    library: string;
    circle: string;
    tablature: string;
    projects: string;
  };
  controls: {
    language: string;
    theme: string;
    darkMode: string;
    lightMode: string;
    guitar: string;
    bass: string;
    piano: string;
    tuning: string;
    playChord: string;
    arpeggiate: string;
    clear: string;
    saveToProject: string;
    exportPdf: string;
    exportFolderPdf: string;
    exportAllPdf: string;
  };
  identifier: {
    detectedChord: string;
    emptyPrompt: string;
    bassLabel: string;
    notesCount: string;
    activeNotes: string;
    intervals: string;
    alternatives: string;
    hintEmpty: string;
    suggestionsTitle: string;
    suggestionsBasedOn: string;
    suggestionsDefault: string;
    apply: string;
    listenSuggested: string;
    fretboardHelp: string;
    openMarkerHelp: string;
    frettedMarkerHelp: string;
    pianoHelp: string;
    startOctave: string;
  };
  library: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    typeLabel: string;
    allQualities: string;
    notesPrefix: string;
    degreesPrefix: string;
    listen: string;
    loadInStudio: string;
    emptySearch: string;
    emptySearchHint: string;
  };
  circle: {
    title: string;
    subtitle: string;
    audioTimbre: string;
    listenMajor: string;
    listenMinor: string;
    harmonicField: string;
    keySignature: string;
    relativeMinor: string;
    degreePrefix: string;
    openInStudio: string;
    progressionsTitle: string;
    progressionsSubtitle: string;
    stop: string;
    accidentsNone: string;
    sharpsUnit: string;
    flatsUnit: string;
  };
  tablature: {
    guitarLabel: string;
    bassLabel: string;
    playTab: string;
    stopTab: string;
    showAscii: string;
    hideAscii: string;
    newTab: string;
    techniquesLabel: string;
    stepsUnit: string;
    measureBtn: string;
    chordPlaceholder: string;
    updateHeading: string;
    saveHeading: string;
    titleLabel: string;
    titlePlaceholder: string;
    folderLabel: string;
    newFolder: string;
    cancel: string;
    create: string;
    notesLabel: string;
    notesPlaceholder: string;
    saving: string;
    saveUpdates: string;
    saveTabBtn: string;
    savedBanner: string;
    savedSidebarTitle: string;
    emptySidebar: string;
    copyAscii: string;
    copiedAscii: string;
    asciiTitle: string;
  };
  projects: {
    foldersHeading: string;
    foldersSubtitle: string;
    newFolderBtn: string;
    allFolders: string;
    filterAll: string;
    filterChords: string;
    filterTabs: string;
    searchPlaceholder: string;
    savedChordsTitle: string;
    savedTabsTitle: string;
    emptyChords: string;
    emptyTabs: string;
    openInEditor: string;
    openInIdentifier: string;
    createFolderBtn: string;
    saveFolderBtn: string;
    folderNameLabel: string;
    folderDescLabel: string;
    folderColorLabel: string;
    editFolderTitle: string;
    newFolderTitle: string;
  };
  fox: {
    badge: string;
    title: string;
    subtitle: string;
    nextTip: string;
    prevTip: string;
    listenTip: string;
    contextKeyPrefix: string;
    tips: FoxTip[];
  };
  pdf: {
    generatedBy: string;
    folderTitle: string;
    workspaceTitle: string;
    chordsSection: string;
    tabsSection: string;
    tuningLabel: string;
    notesLabel: string;
    annotationLabel: string;
    noItems: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  pt: {
    nav: {
      identifier: 'Identificador',
      library: 'Biblioteca',
      circle: 'Círculo de Quintas',
      tablature: 'Tablaturas',
      projects: 'Projetos',
    },
    controls: {
      language: 'Idioma',
      theme: 'Estética',
      darkMode: 'Modo noturno',
      lightMode: 'Modo claro',
      guitar: 'Guitarra',
      bass: 'Baixo',
      piano: 'Piano',
      tuning: 'Afinação:',
      playChord: 'Ouvir Acorde',
      arpeggiate: 'Arpejar',
      clear: 'Limpar',
      saveToProject: 'Salvar em Projeto',
      exportPdf: 'Exportar PDF',
      exportFolderPdf: 'Exportar Pasta PDF',
      exportAllPdf: 'Exportar Tudo PDF',
    },
    identifier: {
      detectedChord: 'Acorde identificado',
      emptyPrompt: 'Selecione notas no instrumento acima para identificar o acorde.',
      bassLabel: 'Baixo',
      notesCount: 'notas',
      activeNotes: 'Notas ativas',
      intervals: 'Intervalos',
      alternatives: 'Interpretações alternativas',
      hintEmpty: 'Dica: Monte acordes abertos, pestanas ou inversões no braço ou no teclado para ver a cifra exata.',
      suggestionsTitle: 'Sugestões para continuar a progressão',
      suggestionsBasedOn: 'Baseado em {symbol} — clique para ouvir ou aplicar no instrumento.',
      suggestionsDefault: 'Sugestões harmônicas a partir de Dó Maior (C).',
      apply: 'Aplicar',
      listenSuggested: 'Ouvir acorde sugerido',
      fretboardHelp: 'Clique nas casas do braço para montar o acorde. Clique novamente na mesma casa para abafar (×).',
      openMarkerHelp: 'Corda solta: círculo verde',
      frettedMarkerHelp: 'Casa pressionada: marcador destaque',
      pianoHelp: 'Clique nas teclas para selecionar ou remover notas do acorde e ouvir o timbre em tempo real.',
      startOctave: 'Oitava inicial:',
    },
    library: {
      title: 'Biblioteca de Acordes e Variações',
      subtitle: 'Consulte aberturas, pestanas, voicings de jazz e inversões para guitarra, baixo e piano.',
      searchPlaceholder: 'Buscar cifra (ex: Cmaj7, Am)...',
      typeLabel: 'Tipo:',
      allQualities: 'Todas as qualidades',
      notesPrefix: 'Notas:',
      degreesPrefix: 'Graus:',
      listen: 'Ouvir',
      loadInStudio: 'Carregar no Estúdio',
      emptySearch: 'Nenhum acorde encontrado.',
      emptySearchHint: 'Tente buscar por cifra padrão como Cmaj7, Dm7, G7 ou limpe o filtro.',
    },
    circle: {
      title: 'Círculo de Quintas Interativo',
      subtitle: 'Clique em qualquer tonalidade maior (anel externo) ou relativa menor (anel interno) para ouvir o acorde e consultar o campo harmônico.',
      audioTimbre: 'Timbre do áudio:',
      listenMajor: 'Ouvir',
      listenMinor: 'Ouvir',
      harmonicField: 'Campo Harmônico de',
      keySignature: 'Armadura',
      relativeMinor: 'Relativa menor',
      degreePrefix: 'Grau',
      openInStudio: 'Abrir',
      progressionsTitle: 'Ouvir progressões na tonalidade',
      progressionsSubtitle: 'Teste sequências harmônicas na tonalidade selecionada com reprodução automática.',
      stop: 'Parar',
      accidentsNone: '0 acidentes',
      sharpsUnit: 'sustenido(s)',
      flatsUnit: 'bemol(is)',
    },
    tablature: {
      guitarLabel: 'Guitarra (6C)',
      bassLabel: 'Baixo (4C/5C)',
      playTab: 'Tocar Tablatura',
      stopTab: 'Parar',
      showAscii: 'Exportar ASCII',
      hideAscii: 'Ocultar ASCII',
      newTab: 'Nova Tab',
      techniquesLabel: 'Técnicas (célula selecionada):',
      stepsUnit: 'tempos',
      measureBtn: 'Compasso',
      chordPlaceholder: '·',
      updateHeading: 'Atualizar tablatura salva',
      saveHeading: 'Salvar tablatura em projeto',
      titleLabel: 'Título da tablatura',
      titlePlaceholder: 'Ex.: Riff Principal em Mi Menor',
      folderLabel: 'Pasta do projeto',
      newFolder: 'Nova pasta',
      cancel: 'Cancelar',
      create: 'Criar',
      notesLabel: 'Observações de execução (palhetada, timbre, andamento)',
      notesPlaceholder: 'Ex.: Tocar com palhetada alternada ou palm mute nos dois primeiros tempos.',
      saving: 'Salvando...',
      saveUpdates: 'Salvar Alterações',
      saveTabBtn: 'Salvar Tablatura',
      savedBanner: 'Tablatura salva no projeto.',
      savedSidebarTitle: 'Tablaturas Salvas',
      emptySidebar: 'Nenhuma tablatura salva ainda. Crie e salve sua primeira tab ao lado.',
      copyAscii: 'Copiar ASCII',
      copiedAscii: 'Copiado',
      asciiTitle: 'Visualização em texto (ASCII Tab)',
    },
    projects: {
      foldersHeading: 'Pastas de Projetos',
      foldersSubtitle: 'Organize acordes e tablaturas por música ou álbum.',
      newFolderBtn: 'Nova Pasta',
      allFolders: 'Todas as Pastas',
      filterAll: 'Tudo',
      filterChords: 'Acordes',
      filterTabs: 'Tablaturas',
      searchPlaceholder: 'Buscar em acordes e tabs...',
      savedChordsTitle: 'Acordes Salvos',
      savedTabsTitle: 'Tablaturas Salvas',
      emptyChords: 'Nenhum acorde salvo nesta pasta. Monte um acorde no Identificador ou na Biblioteca e salve aqui.',
      emptyTabs: 'Nenhuma tablatura salva nesta pasta. Acesse a aba Tablaturas para criar e salvar riffs.',
      openInEditor: 'Abrir no Editor',
      openInIdentifier: 'Abrir',
      createFolderBtn: 'Criar Pasta',
      saveFolderBtn: 'Salvar Pasta',
      folderNameLabel: 'Nome da nova pasta',
      folderDescLabel: 'Descrição (opcional)',
      folderColorLabel: 'Cor de marcação',
      editFolderTitle: 'Editar nome da pasta',
      newFolderTitle: 'Nome da nova pasta',
    },
    fox: {
      badge: 'Raposa Teórica',
      title: 'Dicas Cozy de Teoria & Círculo de Quintas',
      subtitle: 'Sua companheira de estúdio para destravar progressões e acordes.',
      nextTip: 'Próxima dica',
      prevTip: 'Anterior',
      listenTip: 'Ouvir exemplo',
      contextKeyPrefix: 'Na tonalidade selecionada',
      tips: [
        {
          id: 'circle-clockwise',
          category: 'circle',
          title: 'Sentido horário = +1 sustenido (Quintas)',
          body: 'Cada passo no sentido horário sobe uma quinta justa (C → G → D → A) e adiciona 1 sustenido na armadura. O acorde vizinho à direita sempre funciona como o V grau dominante!',
          exampleLabel: 'Ouvir G7 → C',
          exampleMidi: [55, 59, 62, 65],
        },
        {
          id: 'circle-counter',
          category: 'circle',
          title: 'Sentido anti-horário = Subdominante (Quartas)',
          body: 'Olhar uma casa à esquerda revela imediatamente o IV grau (Subdominante). Em Dó (C), os vizinhos imediatos são F (IV) à esquerda e G (V) à direita: você já tem I–IV–V!',
          exampleLabel: 'Ouvir Fmaj7 (IV)',
          exampleMidi: [53, 57, 60, 64],
        },
        {
          id: 'relative-minor',
          category: 'circle',
          title: 'O anel interno guarda a Relativa Menor',
          body: 'O acorde interno compartilha exatamente as mesmas notas do maior externo, começando pelo 6º grau (vi). Trocar C por Am mantém 2 notas em comum e suaviza a emoção.',
          exampleLabel: 'Ouvir Am7 (vi)',
          exampleMidi: [45, 52, 55, 60],
        },
        {
          id: 'ii-v-i',
          category: 'harmony',
          title: 'Cadência II–V–I com um triângulo visual',
          body: 'Pegue 3 fatias vizinhas no círculo: o relativo menor do subdominante (ii), o vizinho da direita (V) e o alvo (I). Em C: Dm7 → G7 → Cmaj7!',
          exampleLabel: 'Ouvir Dm9',
          exampleMidi: [50, 53, 57, 60, 64],
        },
        {
          id: 'modal-borrowing',
          category: 'voicing',
          title: 'Truque de Bossa & Pop: IV menor (iv6)',
          body: 'Depois de tocar o IV grau maior (F), experimente transformá-lo em menor com sexta (Fm6) antes de voltar para C. Essa descida cromática (A → Ab → G) cria nostalgia imediata.',
          exampleLabel: 'Ouvir Fm6',
          exampleMidi: [53, 56, 60, 62],
        },
      ],
    },
    pdf: {
      generatedBy: 'Gerado por CifraLab',
      folderTitle: 'Caderno de Projeto',
      workspaceTitle: 'Caderno Completo de Projetos',
      chordsSection: 'Acordes Salvos',
      tabsSection: 'Tablaturas',
      tuningLabel: 'Afinação',
      notesLabel: 'Notas',
      annotationLabel: 'Anotações',
      noItems: 'Sem itens salvos nesta seção.',
    },
  },
  en: {
    nav: {
      identifier: 'Identifier',
      library: 'Library',
      circle: 'Circle of Fifths',
      tablature: 'Tablature',
      projects: 'Projects',
    },
    controls: {
      language: 'Language',
      theme: 'Aesthetic',
      darkMode: 'Dark mode',
      lightMode: 'Light mode',
      guitar: 'Guitar',
      bass: 'Bass',
      piano: 'Piano',
      tuning: 'Tuning:',
      playChord: 'Play Chord',
      arpeggiate: 'Arpeggiate',
      clear: 'Clear',
      saveToProject: 'Save to Project',
      exportPdf: 'Export PDF',
      exportFolderPdf: 'Export Folder PDF',
      exportAllPdf: 'Export All PDF',
    },
    identifier: {
      detectedChord: 'Identified chord',
      emptyPrompt: 'Select notes on the instrument above to identify the chord.',
      bassLabel: 'Bass',
      notesCount: 'notes',
      activeNotes: 'Active notes',
      intervals: 'Intervals',
      alternatives: 'Alternative readings',
      hintEmpty: 'Tip: Build open chords, barre shapes, or inversions on the fretboard or keys to inspect exact intervals.',
      suggestionsTitle: 'Next chord suggestions',
      suggestionsBasedOn: 'Based on {symbol} — click to listen or apply to the instrument.',
      suggestionsDefault: 'Harmonic suggestions starting from C Major.',
      apply: 'Apply',
      listenSuggested: 'Play suggested chord',
      fretboardHelp: 'Click frets on the neck to build a chord. Click again on the same fret to mute (×).',
      openMarkerHelp: 'Open string: teal circle',
      frettedMarkerHelp: 'Fretted note: accent marker',
      pianoHelp: 'Click keys to toggle chord notes and hear the timbre in real time.',
      startOctave: 'Base octave:',
    },
    library: {
      title: 'Chord & Voicing Library',
      subtitle: 'Browse open shapes, barre voicings, jazz shells, and inversions for guitar, bass, and piano.',
      searchPlaceholder: 'Search chord (e.g. Cmaj7, Am)...',
      typeLabel: 'Type:',
      allQualities: 'All qualities',
      notesPrefix: 'Notes:',
      degreesPrefix: 'Degrees:',
      listen: 'Listen',
      loadInStudio: 'Load in Studio',
      emptySearch: 'No chords found.',
      emptySearchHint: 'Try searching a standard chord symbol like Cmaj7, Dm7, G7 or clear the filter.',
    },
    circle: {
      title: 'Interactive Circle of Fifths',
      subtitle: 'Click any major key (outer ring) or relative minor (inner ring) to hear the chord and inspect its diatonic family.',
      audioTimbre: 'Audio timbre:',
      listenMajor: 'Play',
      listenMinor: 'Play',
      harmonicField: 'Diatonic Field of',
      keySignature: 'Key signature',
      relativeMinor: 'Relative minor',
      degreePrefix: 'Degree',
      openInStudio: 'Open',
      progressionsTitle: 'Listen to key progressions',
      progressionsSubtitle: 'Audition classic harmonic sequences in the selected key.',
      stop: 'Stop',
      accidentsNone: '0 accidentals',
      sharpsUnit: 'sharp(s)',
      flatsUnit: 'flat(s)',
    },
    tablature: {
      guitarLabel: 'Guitar (6S)',
      bassLabel: 'Bass (4S/5S)',
      playTab: 'Play Tab',
      stopTab: 'Stop',
      showAscii: 'Export ASCII',
      hideAscii: 'Hide ASCII',
      newTab: 'New Tab',
      techniquesLabel: 'Techniques (focused cell):',
      stepsUnit: 'steps',
      measureBtn: 'Measure',
      chordPlaceholder: '·',
      updateHeading: 'Update saved tablature',
      saveHeading: 'Save tablature to project',
      titleLabel: 'Tablature title',
      titlePlaceholder: 'e.g. Main Riff in E Minor',
      folderLabel: 'Project folder',
      newFolder: 'New folder',
      cancel: 'Cancel',
      create: 'Create',
      notesLabel: 'Performance notes (picking, tone, tempo)',
      notesPlaceholder: 'e.g. Alternate picking or palm mute on the first two beats.',
      saving: 'Saving...',
      saveUpdates: 'Save Changes',
      saveTabBtn: 'Save Tablature',
      savedBanner: 'Tablature saved to project.',
      savedSidebarTitle: 'Saved Tablatures',
      emptySidebar: 'No saved tablatures yet. Write and save your first tab on the left.',
      copyAscii: 'Copy ASCII',
      copiedAscii: 'Copied',
      asciiTitle: 'Plain-text preview (ASCII Tab)',
    },
    projects: {
      foldersHeading: 'Project Folders',
      foldersSubtitle: 'Organize saved chords and tablatures by song or album.',
      newFolderBtn: 'New Folder',
      allFolders: 'All Folders',
      filterAll: 'All',
      filterChords: 'Chords',
      filterTabs: 'Tablatures',
      searchPlaceholder: 'Search chords and tabs...',
      savedChordsTitle: 'Saved Chords',
      savedTabsTitle: 'Saved Tablatures',
      emptyChords: 'No chords saved in this folder yet. Build one in the Identifier or Library.',
      emptyTabs: 'No tablatures saved in this folder yet. Open the Tablature tab to create one.',
      openInEditor: 'Open in Editor',
      openInIdentifier: 'Open',
      createFolderBtn: 'Create Folder',
      saveFolderBtn: 'Save Folder',
      folderNameLabel: 'New folder name',
      folderDescLabel: 'Description (optional)',
      folderColorLabel: 'Color tag',
      editFolderTitle: 'Edit folder name',
      newFolderTitle: 'New folder name',
    },
    fox: {
      badge: 'Fox Theory Guide',
      title: 'Cozy Music Theory & Circle of Fifths Tips',
      subtitle: 'Your studio companion for unlocking harmony and chord progressions.',
      nextTip: 'Next tip',
      prevTip: 'Previous',
      listenTip: 'Play example',
      contextKeyPrefix: 'In the selected key',
      tips: [
        {
          id: 'circle-clockwise',
          category: 'circle',
          title: 'Clockwise = +1 Sharp (Fifths)',
          body: 'Each clockwise step moves up a perfect fifth (C → G → D → A) and adds 1 sharp. The neighbor to your right is always the V dominant chord!',
          exampleLabel: 'Play G7 → C',
          exampleMidi: [55, 59, 62, 65],
        },
        {
          id: 'circle-counter',
          category: 'circle',
          title: 'Counter-clockwise = Subdominant (Fourths)',
          body: 'Looking one slice to the left immediately gives you the IV chord. Around C, your left neighbor is F (IV) and right neighbor is G (V) — instant I–IV–V!',
          exampleLabel: 'Play Fmaj7 (IV)',
          exampleMidi: [53, 57, 60, 64],
        },
        {
          id: 'relative-minor',
          category: 'circle',
          title: 'The inner ring holds the Relative Minor',
          body: 'The inner slice shares the exact same notes as the outer major key, starting on the 6th degree (vi). Swapping C for Am keeps two shared tones.',
          exampleLabel: 'Play Am7 (vi)',
          exampleMidi: [45, 52, 55, 60],
        },
        {
          id: 'ii-v-i',
          category: 'harmony',
          title: 'Spot ii–V–I progressions at a glance',
          body: 'Combine three neighboring slices: the minor relative of IV (ii), the right neighbor (V), and home (I). In C: Dm7 → G7 → Cmaj7!',
          exampleLabel: 'Play Dm9',
          exampleMidi: [50, 53, 57, 60, 64],
        },
        {
          id: 'modal-borrowing',
          category: 'voicing',
          title: 'Bossa & Pop trick: Minor IV6',
          body: 'After playing the major IV chord (F), turn it into a minor 6th (Fm6) before resolving home to C. The chromatic line A → Ab → G feels warmly nostalgic.',
          exampleLabel: 'Play Fm6',
          exampleMidi: [53, 56, 60, 62],
        },
      ],
    },
    pdf: {
      generatedBy: 'Generated by CifraLab',
      folderTitle: 'Project Songbook',
      workspaceTitle: 'Complete Projects Songbook',
      chordsSection: 'Saved Chords',
      tabsSection: 'Tablatures',
      tuningLabel: 'Tuning',
      notesLabel: 'Notes',
      annotationLabel: 'Notes & Tips',
      noItems: 'No saved items in this section.',
    },
  },
  es: {
    nav: {
      identifier: 'Identificador',
      library: 'Biblioteca',
      circle: 'Círculo de Quintas',
      tablature: 'Tablaturas',
      projects: 'Proyectos',
    },
    controls: {
      language: 'Idioma',
      theme: 'Estética',
      darkMode: 'Modo oscuro',
      lightMode: 'Modo claro',
      guitar: 'Guitarra',
      bass: 'Bajo',
      piano: 'Piano',
      tuning: 'Afinación:',
      playChord: 'Escuchar Acorde',
      arpeggiate: 'Arpegiar',
      clear: 'Limpiar',
      saveToProject: 'Guardar en Proyecto',
      exportPdf: 'Exportar PDF',
      exportFolderPdf: 'Exportar Carpeta PDF',
      exportAllPdf: 'Exportar Todo PDF',
    },
    identifier: {
      detectedChord: 'Acorde identificado',
      emptyPrompt: 'Selecciona notas en el instrumento arriba para identificar el acorde.',
      bassLabel: 'Bajo',
      notesCount: 'notas',
      activeNotes: 'Notas activas',
      intervals: 'Intervalos',
      alternatives: 'Lecturas alternativas',
      hintEmpty: 'Consejo: Forma acordes abiertos, cejillas o inversiones para ver el cifrado exacto.',
      suggestionsTitle: 'Sugerencias para continuar',
      suggestionsBasedOn: 'Basado en {symbol} — haz clic para escuchar o aplicar.',
      suggestionsDefault: 'Sugerencias armónicas desde Do Mayor (C).',
      apply: 'Aplicar',
      listenSuggested: 'Escuchar acorde sugerido',
      fretboardHelp: 'Haz clic en los trastes para armar el acorde. Haz clic de nuevo para silenciar (×).',
      openMarkerHelp: 'Cuerda al aire: círculo verde',
      frettedMarkerHelp: 'Traste pulsado: marcador destacado',
      pianoHelp: 'Haz clic en las teclas para activar notas y escuchar el timbre en tiempo real.',
      startOctave: 'Octava inicial:',
    },
    library: {
      title: 'Biblioteca de Acordes y Variaciones',
      subtitle: 'Consulta posturas abiertas, cejillas, voicings de jazz e inversiones para guitarra, bajo y piano.',
      searchPlaceholder: 'Buscar cifrado (ej: Cmaj7, Am)...',
      typeLabel: 'Tipo:',
      allQualities: 'Todas las calidades',
      notesPrefix: 'Notas:',
      degreesPrefix: 'Grados:',
      listen: 'Escuchar',
      loadInStudio: 'Cargar en Estudio',
      emptySearch: 'No se encontraron acordes.',
      emptySearchHint: 'Prueba buscar Cmaj7, Dm7, G7 o limpia el filtro.',
    },
    circle: {
      title: 'Círculo de Quintas Interactivo',
      subtitle: 'Haz clic en cualquier tonalidad mayor (anillo exterior) o relativa menor (interior) para escuchar el acorde y explorar su campo armónico.',
      audioTimbre: 'Timbre:',
      listenMajor: 'Escuchar',
      listenMinor: 'Escuchar',
      harmonicField: 'Campo Armónico de',
      keySignature: 'Armadura',
      relativeMinor: 'Relativa menor',
      degreePrefix: 'Grado',
      openInStudio: 'Abrir',
      progressionsTitle: 'Escuchar progresiones en la tonalidad',
      progressionsSubtitle: 'Prueba secuencias armónicas con reproducción automática.',
      stop: 'Detener',
      accidentsNone: '0 alteraciones',
      sharpsUnit: 'sostenido(s)',
      flatsUnit: 'bemol(es)',
    },
    tablature: {
      guitarLabel: 'Guitarra (6C)',
      bassLabel: 'Bajo (4C/5C)',
      playTab: 'Reproducir Tab',
      stopTab: 'Detener',
      showAscii: 'Exportar ASCII',
      hideAscii: 'Ocultar ASCII',
      newTab: 'Nueva Tab',
      techniquesLabel: 'Técnicas (celda activa):',
      stepsUnit: 'tiempos',
      measureBtn: 'Compás',
      chordPlaceholder: '·',
      updateHeading: 'Actualizar tablatura guardada',
      saveHeading: 'Guardar tablatura en proyecto',
      titleLabel: 'Título de la tablatura',
      titlePlaceholder: 'Ej.: Riff Principal en Mi Menor',
      folderLabel: 'Carpeta del proyecto',
      newFolder: 'Nueva carpeta',
      cancel: 'Cancelar',
      create: 'Crear',
      notesLabel: 'Notas de ejecución',
      notesPlaceholder: 'Ej.: Púa alternada o palm mute en los primeros compases.',
      saving: 'Guardando...',
      saveUpdates: 'Guardar Cambios',
      saveTabBtn: 'Guardar Tablatura',
      savedBanner: 'Tablatura guardada en el proyecto.',
      savedSidebarTitle: 'Tablaturas Guardadas',
      emptySidebar: 'Aún no hay tablaturas guardadas.',
      copyAscii: 'Copiar ASCII',
      copiedAscii: 'Copiado',
      asciiTitle: 'Vista previa en texto (ASCII Tab)',
    },
    projects: {
      foldersHeading: 'Carpetas de Proyectos',
      foldersSubtitle: 'Organiza acordes y tablaturas por canción o álbum.',
      newFolderBtn: 'Nueva Carpeta',
      allFolders: 'Todas las Carpetas',
      filterAll: 'Todo',
      filterChords: 'Acordes',
      filterTabs: 'Tablaturas',
      searchPlaceholder: 'Buscar acordes y tabs...',
      savedChordsTitle: 'Acordes Guardados',
      savedTabsTitle: 'Tablaturas Guardadas',
      emptyChords: 'No hay acordes guardados en esta carpeta.',
      emptyTabs: 'No hay tablaturas guardadas en esta carpeta.',
      openInEditor: 'Abrir en Editor',
      openInIdentifier: 'Abrir',
      createFolderBtn: 'Crear Carpeta',
      saveFolderBtn: 'Guardar Carpeta',
      folderNameLabel: 'Nombre de la carpeta',
      folderDescLabel: 'Descripción (opcional)',
      folderColorLabel: 'Color',
      editFolderTitle: 'Editar carpeta',
      newFolderTitle: 'Nueva carpeta',
    },
    fox: {
      badge: 'Zorro Teórico',
      title: 'Consejos Cozy de Teoría y Círculo de Quintas',
      subtitle: 'Tu compañero de estudio para dominar progresiones y acordes.',
      nextTip: 'Siguiente',
      prevTip: 'Anterior',
      listenTip: 'Escuchar ejemplo',
      contextKeyPrefix: 'En la tonalidad elegida',
      tips: [
        {
          id: 'circle-clockwise',
          category: 'circle',
          title: 'Sentido horario = +1 sostenido (Quintas)',
          body: 'Cada paso horario sube una quinta justa (C → G → D → A) y suma 1 sostenido. ¡El vecino de la derecha siempre es el V grado dominante!',
          exampleLabel: 'Escuchar G7 → C',
          exampleMidi: [55, 59, 62, 65],
        },
        {
          id: 'circle-counter',
          category: 'circle',
          title: 'Sentido antihorario = Subdominante (Cuartas)',
          body: 'Mirar a la izquierda muestra el IV grado. En Do (C), tienes F (IV) a la izquierda y G (V) a la derecha: ¡listo para tocar I–IV–V!',
          exampleLabel: 'Escuchar Fmaj7 (IV)',
          exampleMidi: [53, 57, 60, 64],
        },
        {
          id: 'relative-minor',
          category: 'circle',
          title: 'El anillo interno guarda la Relativa Menor',
          body: 'Cada tono interno comparte las mismas notas que su mayor externo, empezando por el 6.º grado (vi). Cambiar C por Am mantiene dos notas comunes.',
          exampleLabel: 'Escuchar Am7 (vi)',
          exampleMidi: [45, 52, 55, 60],
        },
        {
          id: 'ii-v-i',
          category: 'harmony',
          title: 'Cadencia II–V–I al instante',
          body: 'Usa tres sectores vecinos: el menor relativo del subdominante (ii), el vecino derecho (V) y la tónica (I). En Do: Dm7 → G7 → Cmaj7.',
          exampleLabel: 'Escuchar Dm9',
          exampleMidi: [50, 53, 57, 60, 64],
        },
        {
          id: 'modal-borrowing',
          category: 'voicing',
          title: 'Truco de Bossa y Pop: IV menor (iv6)',
          body: 'Tras tocar el IV mayor (F), pásalo a menor con sexta (Fm6) antes de volver a C. Esa línea cromática (A → Ab → G) aporta nostalgia inmediata.',
          exampleLabel: 'Escuchar Fm6',
          exampleMidi: [53, 56, 60, 62],
        },
      ],
    },
    pdf: {
      generatedBy: 'Generado por CifraLab',
      folderTitle: 'Cuaderno de Proyecto',
      workspaceTitle: 'Cuaderno Completo de Proyectos',
      chordsSection: 'Acordes Guardados',
      tabsSection: 'Tablaturas',
      tuningLabel: 'Afinación',
      notesLabel: 'Notas',
      annotationLabel: 'Anotaciones',
      noItems: 'Sin elementos en esta sección.',
    },
  },
  fr: {
    nav: {
      identifier: 'Identifieur',
      library: 'Bibliothèque',
      circle: 'Cycle des Quintes',
      tablature: 'Tablatures',
      projects: 'Projets',
    },
    controls: {
      language: 'Langue',
      theme: 'Style',
      darkMode: 'Mode sombre',
      lightMode: 'Mode clair',
      guitar: 'Guitare',
      bass: 'Basse',
      piano: 'Piano',
      tuning: 'Accordage :',
      playChord: 'Écouter',
      arpeggiate: 'Arpéger',
      clear: 'Effacer',
      saveToProject: 'Enregistrer',
      exportPdf: 'Exporter PDF',
      exportFolderPdf: 'Exporter Dossier PDF',
      exportAllPdf: 'Tout Exporter PDF',
    },
    identifier: {
      detectedChord: 'Accord identifié',
      emptyPrompt: 'Sélectionnez des notes sur l’instrument ci-dessus pour identifier l’accord.',
      bassLabel: 'Basse',
      notesCount: 'notes',
      activeNotes: 'Notes actives',
      intervals: 'Intervalles',
      alternatives: 'Autres lectures possibles',
      hintEmpty: 'Astuce : placez des accords ouverts, barrés ou renversements pour voir le chiffrage exact.',
      suggestionsTitle: 'Suggestions d’enchaînement',
      suggestionsBasedOn: 'Basé sur {symbol} — cliquez pour écouter ou appliquer.',
      suggestionsDefault: 'Suggestions harmoniques depuis Do Majeur (C).',
      apply: 'Appliquer',
      listenSuggested: 'Écouter l’accord suggéré',
      fretboardHelp: 'Cliquez sur les cases du manche pour former l’accord. Cliquez à nouveau pour étouffer (×).',
      openMarkerHelp: 'Corde à vide : cercle vert',
      frettedMarkerHelp: 'Case jouée : marqueur accentué',
      pianoHelp: 'Cliquez sur les touches pour activer les notes et entendre le timbre.',
      startOctave: 'Octave :',
    },
    library: {
      title: 'Bibliothèque d’Accords et Voicings',
      subtitle: 'Explorez positions ouvertes, barrés, voicings jazz et renversements pour guitare, basse et piano.',
      searchPlaceholder: 'Rechercher (ex : Cmaj7, Am)...',
      typeLabel: 'Type :',
      allQualities: 'Toutes les qualités',
      notesPrefix: 'Notes :',
      degreesPrefix: 'Degrés :',
      listen: 'Écouter',
      loadInStudio: 'Ouvrir au Studio',
      emptySearch: 'Aucun accord trouvé.',
      emptySearchHint: 'Essayez Cmaj7, Dm7, G7 ou réinitialisez le filtre.',
    },
    circle: {
      title: 'Cycle des Quintes Interactif',
      subtitle: 'Cliquez sur une tonalité majeure (anneau externe) ou relative mineure (interne) pour écouter et explorer le champ harmonique.',
      audioTimbre: 'Timbre :',
      listenMajor: 'Écouter',
      listenMinor: 'Écouter',
      harmonicField: 'Champ Harmonique de',
      keySignature: 'Armure',
      relativeMinor: 'Relative mineure',
      degreePrefix: 'Degré',
      openInStudio: 'Ouvrir',
      progressionsTitle: 'Écouter les progressions',
      progressionsSubtitle: 'Testez des cadences harmoniques dans la tonalité choisie.',
      stop: 'Arrêter',
      accidentsNone: '0 altération',
      sharpsUnit: 'dièse(s)',
      flatsUnit: 'bémol(s)',
    },
    tablature: {
      guitarLabel: 'Guitare (6C)',
      bassLabel: 'Basse (4C/5C)',
      playTab: 'Lire la Tab',
      stopTab: 'Arrêter',
      showAscii: 'Exporter ASCII',
      hideAscii: 'Masquer ASCII',
      newTab: 'Nouvelle Tab',
      techniquesLabel: 'Techniques (case active) :',
      stepsUnit: 'temps',
      measureBtn: 'Mesure',
      chordPlaceholder: '·',
      updateHeading: 'Mettre à jour la tablature',
      saveHeading: 'Enregistrer la tablature',
      titleLabel: 'Titre de la tablature',
      titlePlaceholder: 'Ex. : Riff Principal en Mi Mineur',
      folderLabel: 'Dossier projet',
      newFolder: 'Nouveau dossier',
      cancel: 'Annuler',
      create: 'Créer',
      notesLabel: 'Notes d’interprétation',
      notesPlaceholder: 'Ex. : Aller-retour ou palm mute sur les deux premiers temps.',
      saving: 'Enregistrement...',
      saveUpdates: 'Enregistrer',
      saveTabBtn: 'Sauvegarder Tab',
      savedBanner: 'Tablature enregistrée dans le projet.',
      savedSidebarTitle: 'Tablatures Enregistrées',
      emptySidebar: 'Aucune tablature enregistrée pour l’instant.',
      copyAscii: 'Copier ASCII',
      copiedAscii: 'Copié',
      asciiTitle: 'Aperçu texte (ASCII Tab)',
    },
    projects: {
      foldersHeading: 'Dossiers de Projets',
      foldersSubtitle: 'Classez vos accords et tablatures par morceau ou album.',
      newFolderBtn: 'Nouveau Dossier',
      allFolders: 'Tous les Dossiers',
      filterAll: 'Tout',
      filterChords: 'Accords',
      filterTabs: 'Tablatures',
      searchPlaceholder: 'Rechercher accords et tabs...',
      savedChordsTitle: 'Accords Enregistrés',
      savedTabsTitle: 'Tablatures Enregistrées',
      emptyChords: 'Aucun accord enregistré dans ce dossier.',
      emptyTabs: 'Aucune tablature enregistrée dans ce dossier.',
      openInEditor: 'Ouvrir dans l’Éditeur',
      openInIdentifier: 'Ouvrir',
      createFolderBtn: 'Créer Dossier',
      saveFolderBtn: 'Enregistrer',
      folderNameLabel: 'Nom du dossier',
      folderDescLabel: 'Description (optionnel)',
      folderColorLabel: 'Couleur',
      editFolderTitle: 'Modifier le dossier',
      newFolderTitle: 'Nouveau dossier',
    },
    fox: {
      badge: 'Renard Théorique',
      title: 'Astuces Cosy de Théorie & Cycle des Quintes',
      subtitle: 'Votre compagnon de studio pour maîtriser l’harmonie.',
      nextTip: 'Astuce suivante',
      prevTip: 'Précédente',
      listenTip: 'Écouter l’exemple',
      contextKeyPrefix: 'Dans la tonalité choisie',
      tips: [
        {
          id: 'circle-clockwise',
          category: 'circle',
          title: 'Sens horaire = +1 dièse (Quintes)',
          body: 'Chaque pas horaire monte d’une quinte juste (C → G → D → A) et ajoute 1 dièse. Le voisin de droite est toujours l’accord V de dominante !',
          exampleLabel: 'Écouter G7 → C',
          exampleMidi: [55, 59, 62, 65],
        },
        {
          id: 'circle-counter',
          category: 'circle',
          title: 'Sens anti-horaire = Sous-dominante (Quartes)',
          body: 'Regarder à gauche donne tout de suite le degré IV. Autour de C, F (IV) est à gauche et G (V) à droite : vous avez I–IV–V !',
          exampleLabel: 'Écouter Fmaj7 (IV)',
          exampleMidi: [53, 57, 60, 64],
        },
        {
          id: 'relative-minor',
          category: 'circle',
          title: 'L’anneau interne révèle le relatif mineur',
          body: 'L’accord interne partage exactement les mêmes notes que la tonalité majeure externe (6e degré vi). Passer de C à Am conserve 2 notes communes.',
          exampleLabel: 'Écouter Am7 (vi)',
          exampleMidi: [45, 52, 55, 60],
        },
        {
          id: 'ii-v-i',
          category: 'harmony',
          title: 'Repérer la cadence II–V–I',
          body: 'Prenez 3 tranches voisines : le mineur relatif du IV (ii), le voisin droit (V) et la tonique (I). En Do : Dm7 → G7 → Cmaj7 !',
          exampleLabel: 'Écouter Dm9',
          exampleMidi: [50, 53, 57, 60, 64],
        },
        {
          id: 'modal-borrowing',
          category: 'voicing',
          title: 'Astuce Bossa & Pop : IV mineur (iv6)',
          body: 'Après le degré IV majeur (F), transformez-le en mineur 6 (Fm6) avant de résoudre sur C. La descente A → Ab → G crée une couleur chaleureuse.',
          exampleLabel: 'Écouter Fm6',
          exampleMidi: [53, 56, 60, 62],
        },
      ],
    },
    pdf: {
      generatedBy: 'Généré par CifraLab',
      folderTitle: 'Carnet de Projet',
      workspaceTitle: 'Carnet Complet des Projets',
      chordsSection: 'Accords Enregistrés',
      tabsSection: 'Tablatures',
      tuningLabel: 'Accordage',
      notesLabel: 'Notes',
      annotationLabel: 'Annotations',
      noItems: 'Aucun élément dans cette section.',
    },
  },
  de: {
    nav: {
      identifier: 'Erkennung',
      library: 'Bibliothek',
      circle: 'Quintenzirkel',
      tablature: 'Tabulaturen',
      projects: 'Projekte',
    },
    controls: {
      language: 'Sprache',
      theme: 'Design',
      darkMode: 'Nachtmodus',
      lightMode: 'Hellmodus',
      guitar: 'Gitarre',
      bass: 'Bass',
      piano: 'Klavier',
      tuning: 'Stimmung:',
      playChord: 'Anhören',
      arpeggiate: 'Arpeggio',
      clear: 'Leeren',
      saveToProject: 'Speichern',
      exportPdf: 'PDF Export',
      exportFolderPdf: 'Ordner als PDF',
      exportAllPdf: 'Alles als PDF',
    },
    identifier: {
      detectedChord: 'Erkannter Akkord',
      emptyPrompt: 'Wähle Noten auf dem Instrument aus, um den Akkord zu erkennen.',
      bassLabel: 'Bass',
      notesCount: 'Töne',
      activeNotes: 'Aktive Töne',
      intervals: 'Intervalle',
      alternatives: 'Alternative Deutungen',
      hintEmpty: 'Tipp: Greife offene Akkorde, Barrés oder Umkehrungen, um exakte Intervalle zu sehen.',
      suggestionsTitle: 'Passende Folgeakkorde',
      suggestionsBasedOn: 'Basierend auf {symbol} — zum Anhören oder Anwenden klicken.',
      suggestionsDefault: 'Harmonische Vorschläge ausgehend von C-Dur.',
      apply: 'Anwenden',
      listenSuggested: 'Vorgeschlagenen Akkord anhören',
      fretboardHelp: 'Klicke auf Bünde, um Töne zu setzen. Erneuter Klick dämpft die Saite (×).',
      openMarkerHelp: 'Leersaite: grüner Kreis',
      frettedMarkerHelp: 'Gegriffener Bund: Akzent-Marker',
      pianoHelp: 'Klicke auf Tasten, um Akkordtöne umzuschalten und live zu hören.',
      startOctave: 'Oktave:',
    },
    library: {
      title: 'Akkord- & Voicing-Bibliothek',
      subtitle: 'Entdecke offene Griffe, Barrés, Jazz-Voicings und Umkehrungen für Gitarre, Bass und Klavier.',
      searchPlaceholder: 'Akkord suchen (z.B. Cmaj7, Am)...',
      typeLabel: 'Typ:',
      allQualities: 'Alle Akkordtypen',
      notesPrefix: 'Töne:',
      degreesPrefix: 'Stufen:',
      listen: 'Anhören',
      loadInStudio: 'Ins Studio laden',
      emptySearch: 'Keine Akkorde gefunden.',
      emptySearchHint: 'Suche z.B. nach Cmaj7, Dm7, G7 oder setze den Filter zurück.',
    },
    circle: {
      title: 'Interaktiver Quintenzirkel',
      subtitle: 'Klicke auf eine Dur-Tonart (außen) oder Moll-Parallele (innen), um den Akkord zu hören und Stufenakkorde zu sehen.',
      audioTimbre: 'Klangfarbe:',
      listenMajor: 'Spielen',
      listenMinor: 'Spielen',
      harmonicField: 'Stufenakkorde von',
      keySignature: 'Vorzeichen',
      relativeMinor: 'Moll-Parallele',
      degreePrefix: 'Stufe',
      openInStudio: 'Öffnen',
      progressionsTitle: 'Akkordfolgen anhören',
      progressionsSubtitle: 'Teste klassische Kadenzen direkt in der gewählten Tonart.',
      stop: 'Stopp',
      accidentsNone: '0 Vorzeichen',
      sharpsUnit: 'Kreuz(e)',
      flatsUnit: 'b-Vorzeichen',
    },
    tablature: {
      guitarLabel: 'Gitarre (6S)',
      bassLabel: 'Bass (4S/5S)',
      playTab: 'Tab abspielen',
      stopTab: 'Stopp',
      showAscii: 'ASCII Export',
      hideAscii: 'ASCII ausblenden',
      newTab: 'Neue Tab',
      techniquesLabel: 'Techniken (aktives Feld):',
      stepsUnit: 'Schritte',
      measureBtn: 'Takt',
      chordPlaceholder: '·',
      updateHeading: 'Gespeicherte Tabulatur aktualisieren',
      saveHeading: 'Tabulatur im Projekt speichern',
      titleLabel: 'Titel der Tabulatur',
      titlePlaceholder: 'z.B. Hauptriff in E-Moll',
      folderLabel: 'Projektordner',
      newFolder: 'Neuer Ordner',
      cancel: 'Abbrechen',
      create: 'Erstellen',
      notesLabel: 'Spielhinweise (Anschlag, Sound, Tempo)',
      notesPlaceholder: 'z.B. Wechselschlag oder Palm Mute in den ersten zwei Takten.',
      saving: 'Speichern...',
      saveUpdates: 'Änderungen speichern',
      saveTabBtn: 'Tabulatur speichern',
      savedBanner: 'Tabulatur im Projekt gespeichert.',
      savedSidebarTitle: 'Gespeicherte Tabs',
      emptySidebar: 'Noch keine Tabulaturen gespeichert.',
      copyAscii: 'ASCII kopieren',
      copiedAscii: 'Kopiert',
      asciiTitle: 'Textvorschau (ASCII Tab)',
    },
    projects: {
      foldersHeading: 'Projektordner',
      foldersSubtitle: 'Organisiere Akkorde und Tabulaturen nach Song oder Album.',
      newFolderBtn: 'Neuer Ordner',
      allFolders: 'Alle Ordner',
      filterAll: 'Alle',
      filterChords: 'Akkorde',
      filterTabs: 'Tabulaturen',
      searchPlaceholder: 'Akkorde & Tabs suchen...',
      savedChordsTitle: 'Gespeicherte Akkorde',
      savedTabsTitle: 'Gespeicherte Tabulaturen',
      emptyChords: 'Noch keine Akkorde in diesem Ordner.',
      emptyTabs: 'Noch keine Tabulaturen in diesem Ordner.',
      openInEditor: 'Im Editor öffnen',
      openInIdentifier: 'Öffnen',
      createFolderBtn: 'Ordner erstellen',
      saveFolderBtn: 'Speichern',
      folderNameLabel: 'Ordnername',
      folderDescLabel: 'Beschreibung (optional)',
      folderColorLabel: 'Farbmarkierung',
      editFolderTitle: 'Ordner bearbeiten',
      newFolderTitle: 'Neuer Ordner',
    },
    fox: {
      badge: 'Fuchs-Theorieguide',
      title: 'Gemütliche Tipps zu Theorie & Quintenzirkel',
      subtitle: 'Dein Studio-Begleiter für Harmonielehre und Progressionen.',
      nextTip: 'Nächster Tipp',
      prevTip: 'Zurück',
      listenTip: 'Beispiel hören',
      contextKeyPrefix: 'In der gewählten Tonart',
      tips: [
        {
          id: 'circle-clockwise',
          category: 'circle',
          title: 'Im Uhrzeigersinn = +1 Kreuz (Quinten)',
          body: 'Jeder Schritt im Uhrzeigersinn steigt eine reine Quinte auf (C → G → D → A) und fügt ein Kreuz hinzu. Der rechte Nachbar ist immer die Dominante (V)!',
          exampleLabel: 'G7 → C hören',
          exampleMidi: [55, 59, 62, 65],
        },
        {
          id: 'circle-counter',
          category: 'circle',
          title: 'Gegen den Uhrzeigersinn = Subdominante (Quarten)',
          body: 'Ein Blick nach links zeigt sofort die IV. Stufe. Neben C liegen F (IV) links und G (V) rechts — schon hast du I–IV–V!',
          exampleLabel: 'Fmaj7 (IV) hören',
          exampleMidi: [53, 57, 60, 64],
        },
        {
          id: 'relative-minor',
          category: 'circle',
          title: 'Der innere Ring zeigt die Moll-Parallele',
          body: 'Der innere Akkord nutzt exakt dieselben Töne wie die äußere Dur-Tonart ab der 6. Stufe (vi). C nach Am behält zwei gemeinsame Töne.',
          exampleLabel: 'Am7 (vi) hören',
          exampleMidi: [45, 52, 55, 60],
        },
        {
          id: 'ii-v-i',
          category: 'harmony',
          title: 'II–V–I Kadenzen direkt ablesen',
          body: 'Kombiniere drei Nachbarfelder: die Moll-Parallele von IV (ii), den rechten Nachbarn (V) und die Tonika (I). In C: Dm7 → G7 → Cmaj7!',
          exampleLabel: 'Dm9 hören',
          exampleMidi: [50, 53, 57, 60, 64],
        },
        {
          id: 'modal-borrowing',
          category: 'voicing',
          title: 'Bossa- & Pop-Trick: Moll-Subdominante (iv6)',
          body: 'Nach der Dur-IV (F) spiele sie als Moll-6 (Fm6), bevor es zurück nach C geht. Die chromatische Linie A → Ab → G klingt sofort warm und nostalgisch.',
          exampleLabel: 'Fm6 hören',
          exampleMidi: [53, 56, 60, 62],
        },
      ],
    },
    pdf: {
      generatedBy: 'Erstellt mit CifraLab',
      folderTitle: 'Projekt-Songbook',
      workspaceTitle: 'Komplettes Projekt-Songbook',
      chordsSection: 'Gespeicherte Akkorde',
      tabsSection: 'Tabulaturen',
      tuningLabel: 'Stimmung',
      notesLabel: 'Töne',
      annotationLabel: 'Notizen',
      noItems: 'Keine Einträge in diesem Bereich.',
    },
  },
};
