// =====================================================================
// EMBER — localisation
// =====================================================================
// The game is authored in English. Every user-facing string goes through tr()
// in main.js, which looks the English source string up in these tables.
// Anything without an entry falls back to English, so a partial table is safe.
//
// Adding a language: add a code to LANGS, add a table to L, done.
// =====================================================================
window.EMBER_LANGS = [
  { id: 'en', name: 'English' },
  { id: 'tr', name: 'Türkçe' },
  { id: 'es', name: 'Español' },
  { id: 'de', name: 'Deutsch' }
];

// Word-level fallbacks applied when there is no exact match. Order matters:
// longer phrases first so they are not broken up by shorter ones.
window.EMBER_WORDS = {
  tr: [
    [' gold', ' altın'], ['Gold', 'Altın'], ['GOLD', 'ALTIN'],
    ['COOLDOWN ', 'BEKLEME '], ['Lv ', 'Sv '], ['LEVEL ', 'SEVİYE '],
    [' KILLS', ' KESİM'], [' runs played', ' oyun'], [' left)', ' kaldı)'],
    ['MAX  (Lv ', 'MAKS  (Sv '], ['Best Lv', 'Rekor Sv'], ['Best ', 'Rekor '],
    ['THREAT ', 'TEHDİT '], ['NEW THREAT: ', 'YENİ TEHDİT: '], [' INCOMING', ' YAKLAŞIYOR']
  ],
  es: [
    [' gold', ' oro'], ['Gold', 'Oro'], ['GOLD', 'ORO'],
    ['COOLDOWN ', 'RECARGA '], ['Lv ', 'Nv '], ['LEVEL ', 'NIVEL '],
    [' KILLS', ' BAJAS'], [' runs played', ' partidas'], [' left)', ' restantes)'],
    ['MAX  (Lv ', 'MÁX  (Nv '], ['Best Lv', 'Mejor Nv'], ['Best ', 'Mejor '],
    ['THREAT ', 'AMENAZA '], ['NEW THREAT: ', 'NUEVA AMENAZA: '], [' INCOMING', ' SE ACERCA']
  ],
  de: [
    [' gold', ' Gold'], ['GOLD', 'GOLD'],
    ['COOLDOWN ', 'ABKLINGZEIT '], ['Lv ', 'St '], ['LEVEL ', 'STUFE '],
    [' KILLS', ' KILLS'], [' runs played', ' Läufe'], [' left)', ' übrig)'],
    ['MAX  (Lv ', 'MAX  (St '], ['Best Lv', 'Best St'], ['Best ', 'Best '],
    ['THREAT ', 'BEDROHUNG '], ['NEW THREAT: ', 'NEUE BEDROHUNG: '], [' INCOMING', ' NÄHERT SICH']
  ]
};

window.EMBER_L = {

// ─────────────────────────────────────────────────────────── TÜRKÇE
tr: {
  'Waking the server, this can take a minute...': 'Sunucu uyandırılıyor, bir dakika sürebilir...',
  'Connecting to server...': 'Sunucuya bağlanılıyor...',
  'Server unreachable': 'Sunucuya ulaşılamadı',
  'Server unreachable — see the server folder': 'Sunucuya ulaşılamadı — server klasörüne bak',
  'Global rank: #': 'Küresel sıra: #',
  'Name updated': 'İsim güncellendi',
  'Code not found': 'Kod bulunamadı',
  'Refreshing...': 'Yenileniyor...',
  'Loading friends...': 'Arkadaşlar yükleniyor...',
  'No friends yet — share your code!': 'Henüz arkadaş yok — kodunu paylaş!',
  'Your friend code: ': 'Arkadaş kodun: ',
  'By score': 'Skora göre',
  'By time': 'Süreye göre',
  'No global scores yet — be the first!': 'Henüz küresel skor yok — ilk sen ol!',
  'Loading...': 'Yükleniyor...',
  '▶  PLAY  (Space)': '▶  OYNA  (Space)',
  'Kill 150 enemies': '150 düşman öldür',
  'Reach level 12 in one run': 'Tek koşuda seviye 12',
  'Defeat 2 bosses': '2 boss yen',
  'Survive 5 minutes': '5 dakika hayatta kal',
  'Reach a x12 combo': 'x12 kombo yap',
  'Collect 200 gold in one run': 'Bir koşuda 200 altın topla',
  'First Spark': 'İlk Kıvılcım',
  'Centurion': 'Yüzbaşı',
  'Giant Slayer': 'Dev Avcısı',
  'Boss Nightmare': 'Boss Kâbusu',
  'Survivor': 'Hayatta Kalan',
  'Collector': 'Koleksiyoncu',
  'Combo Master': 'Kombo Ustası',
  'Ascendant': 'Yükseliş',
  'Gold Baron': 'Altın Babası',
  'Five Souls': 'Beş Ruh',
  'Monolith Breaker': 'Heykel Kırıcı',
  'Stylist': 'Modacı',
  'Aura': 'Aura',
  'Color': 'Renk',
  'preview': 'önizleme',
  'owned': 'sahipsin',
  'selected': 'seçili',
  'Ember Ring': 'Kor Halkası',
  'Orbit': 'Yörünge',
  'Comet': 'Kuyruk',
  'Runes': 'Rün Çemberi',
  'Classic Gold': 'Klasik Altın',
  'Frost': 'Buz',
  'Venom': 'Zehir',
  'Shadow': 'Gölge',
  'Crimson': 'Kızıl',
  'Gilded': 'Altın',
  // menu
  'PLAY  (Space)': 'OYNA  (Space)', 'PLAY  (Enter)': 'OYNA  (Enter)',
  '▲  Permanent Upgrades': '▲  Kalıcı Güçlendirmeler',
  'Profile': 'Profil', 'Abilities': 'Yetenekler', 'Cosmetics': 'Görünüm',
  'Leaderboard': 'Sıralama', 'Settings': 'Ayarlar', 'Achievements': 'Başarımlar', 'Guide': 'Rehber',
  'DAILY QUESTS': 'GÜNLÜK GÖREVLER', 'selected character': 'seçili karakter',
  'N E V E R   G O   O U T': 'K A R A N L I K T A   S Ö N M E',
  '← Back': '← Geri',
  'WASD move • Q/E abilities • auto fire': 'WASD hareket • Q/E yetenek • otomatik ateş',

  // panels
  'PROFILE': 'PROFİL', 'COSMETICS': 'GÖRÜNÜM', 'CHOOSE YOUR CHARACTER': 'KARAKTER SEÇ',
  'PERMANENT UPGRADES': 'KALICI GÜÇLENDİRMELER', 'GUIDE': 'REHBER', 'ABILITIES': 'YETENEKLER',
  'LEADERBOARD': 'SIRALAMA', 'ACHIEVEMENTS': 'BAŞARIMLAR', 'SETTINGS': 'AYARLAR',

  // character select
  'Pick a character and PLAY. Difficulty rises over time — survive as long as you can.':
    'Karakterini seç ve OYNA. Zorluk zamanla artar — dayanabildiğin kadar dayan.',
  'RANGED': 'MENZİL', 'MELEE': 'YAKIN', 'SUPPORT': 'DESTEK',
  '● SELECTED': '● SEÇİLİ', 'select': 'seç',
  'DAMAGE': 'HASAR', 'FIRE RATE': 'ATEŞ HIZI', 'HEALTH': 'CAN',
  'MOVE SPEED': 'HAREKET HIZI', 'SUSTAIN': 'İDAME',
  'BEST SCORE': 'REKOR SKOR', 'never played': 'hiç oynanmadı',
  'Locked characters unlock with account records or gold.': 'Kilitli karakterler rekorla ya da altınla açılır.',
  'Everything you earn is permanent — gold is never lost.': 'Kazandığın her şey kalıcı — altın asla kaybolmaz.',

  // characters
  'Ember': 'Köz', 'Archer': 'Okçu', 'Blademaster': 'Kılıç Ustası', 'Brawler': 'Dövüşçü', 'Medic': 'Doktor',
  'Balanced starting spirit. Throws sparks.': 'Dengeli başlangıç ruhu. Kıvılcım fırlatır.',
  'Long-range piercing arrows. Strong but slow.': 'Uzun menzilli delici oklar. Güçlü ama yavaş.',
  'Wide melee sword arc — mows down crowds in one swing.': 'Geniş kılıç savruluşu — sürüyü tek hamlede biçer.',
  'Huge point-blank fist damage. Armored and tanky.': 'Dibinde dev yumruk hasarı. Zırhlı ve dayanıklı.',
  'Constantly regenerates and steals health on hit.': 'Sürekli can yeniler, vurdukça can çalar.',

  // abilities
  'Used with Q and E in game. Unlock with gold, then bind to a key.':
    'Oyunda Q ve E ile kullanılır. Altınla aç, sonra tuşa ata.',
  'YOUR LOADOUT': 'KUŞANDIKLARIN', 'Click Q or E on a card above to bind it.': 'Atamak için karttaki Q ya da E’ye tıkla.',
  'OWNED  ': 'SAHİP  ', 'empty slot': 'boş yuva',
  'Blink': 'Sıçrama', 'Wind Form': 'Rüzgar Formu', 'Ember Guard': 'Kor Zırhı',
  'Time Freeze': 'Zaman Donması', 'Shockwave': 'Şok Dalgası', 'Black Hole': 'Kara Delik', 'Ash Effigy': 'Kül Kuklası',

  // permanent upgrades
  'Buy permanent power with gold — every run starts with it. It is never lost on death.':
    'Altınla kalıcı güç al — her koşuya bununla başlarsın, ölünce kaybolmaz.',
  'Gold comes from enemies, monoliths and whatever run gold is left when you die.':
    'Altın; düşmanlardan, mezar taşlarından ve koşu sonunda kalandan gelir.',
  '⨯  PERMANENT UPGRADES OFF — turn on': '⨯  KALICI GÜÇLER KAPALI — aç',
  '✓  PERMANENT UPGRADES ON — turn off': '✓  KALICI GÜÇLER AÇIK — kapat',
  'Thick Shell': 'Kalın Kabuk', 'Sharp Ember': 'Keskin Kor', 'Light Feet': 'Hafif Ayak',
  'Quick Hands': 'Çevik El', 'Greedy Soul': 'Açgözlü Ruh', 'Wise Ember': 'Bilge Köz',
  'Ash Skin': 'Kül Derisi', 'Lucky Ember': 'Talihli Köz', 'Second Sight': 'İkinci Görüş',
  'Rise From Ash': 'Küllerden Doğuş',

  // in-run HUD / banners
  'TIME SURVIVED': 'DAYANDIĞIN SÜRE', 'HOLD TO ABANDON RUN': 'BIRAKMAK İÇİN BASILI TUT',
  'CHOOSE AN UPGRADE': 'BİR YÜKSELTME SEÇ', 'COMMON': 'YAYGIN', 'RARE': 'NADİR',
  'EPIC': 'EPİK', 'LEGENDARY': 'EFSANE', 'ITEM': 'İTEM',
  'NEW ITEM FOUND': 'YENİ İTEM BULDUN',
  'WHICH ONE DO YOU DROP?': 'HANGİSİNİ BIRAKACAKSIN?',
  'BURNED OUT': 'SÖNDÜN', 'Menu (Esc)': 'Menü (Esc)',
  'Time': 'Süre', 'Score': 'Skor', 'Level': 'Seviye', 'Damage taken': 'Alınan hasar',
  'CHALLENGE': 'MEYDAN OKUMA', '⚔  ACCEPT  [1]': '⚔  KABUL ET  [1]', 'Decline  [2]': 'Reddet  [2]',

  // settings
  'Audio': 'Ses', 'Master volume': 'Ana ses', 'Music': 'Müzik', 'Video': 'Görüntü',
  'Particle density': 'Parçacık yoğunluğu', 'Glow quality': 'Parlama kalitesi',
  'Screen shake': 'Ekran sarsıntısı', 'Show FPS': 'FPS göster', 'Damage numbers': 'Hasar sayıları',
  'low': 'düşük', 'medium': 'orta', 'high': 'yüksek',
  'Display': 'Ekran', '⛶  Fullscreen': '⛶  Tam Ekran', 'Online': 'Çevrimiçi',
  'Change Server Address': 'Sunucu Adresini Değiştir', 'Data': 'Veri', 'Language': 'Dil',
  'Reset all data': 'Tüm verileri sıfırla', 'Are you sure? Click again': 'Emin misin? Tekrar tıkla',

  // profile / leaderboard
  'Change name': 'İsmi değiştir', 'Best score': 'Rekor skor', 'Best time': 'En iyi süre',
  'Highest level': 'En yüksek seviye', 'Total kills': 'Toplam kesim', 'Runs played': 'Oyun sayısı',
  'Time played': 'Oynama süresi', 'Character records': 'Karakter rekorları', 'Friends': 'Arkadaşlar',
  'Create Online Profile': 'Çevrimiçi Profil Oluştur', 'Add Friend': 'Arkadaş Ekle', 'Refresh': 'Yenile',
  'Local': 'Yerel', 'Global': 'Küresel', 'Name': 'İsim', 'Character': 'Karakter', 'Date': 'Tarih',
  'Enter = confirm     Esc = cancel': 'Enter = onayla     Esc = vazgeç'
},

// ─────────────────────────────────────────────────────────── ESPAÑOL
es: {
  'Waking the server, this can take a minute...': 'Despertando el servidor, puede tardar un minuto...',
  'Connecting to server...': 'Conectando al servidor...',
  'Server unreachable': 'Servidor no disponible',
  'Server unreachable — see the server folder': 'Servidor no disponible — revisa la carpeta server',
  'Global rank: #': 'Rango global: #',
  'Name updated': 'Nombre actualizado',
  'Code not found': 'Código no encontrado',
  'Refreshing...': 'Actualizando...',
  'Loading friends...': 'Cargando amigos...',
  'No friends yet — share your code!': 'Aún no hay amigos — ¡comparte tu código!',
  'Your friend code: ': 'Tu código de amigo: ',
  'By score': 'Por puntos',
  'By time': 'Por tiempo',
  'No global scores yet — be the first!': 'Aún no hay puntuaciones globales — ¡sé el primero!',
  'Loading...': 'Cargando...',
  '▶  PLAY  (Space)': '▶  JUGAR  (Espacio)',
  'Kill 150 enemies': 'Mata 150 enemigos',
  'Reach level 12 in one run': 'Alcanza nivel 12 en una partida',
  'Defeat 2 bosses': 'Derrota 2 jefes',
  'Survive 5 minutes': 'Sobrevive 5 minutos',
  'Reach a x12 combo': 'Consigue un combo x12',
  'Collect 200 gold in one run': 'Consigue 200 de oro en una partida',
  'First Spark': 'Primera Chispa',
  'Centurion': 'Centurión',
  'Giant Slayer': 'Mataxgigantes',
  'Boss Nightmare': 'Pesadilla de Jefes',
  'Survivor': 'Superviviente',
  'Collector': 'Coleccionista',
  'Combo Master': 'Maestro del Combo',
  'Ascendant': 'Ascendente',
  'Gold Baron': 'Barón del Oro',
  'Five Souls': 'Cinco Almas',
  'Monolith Breaker': 'Rompe Monolitos',
  'Stylist': 'Estilista',
  'Aura': 'Aura',
  'Color': 'Color',
  'preview': 'vista previa',
  'owned': 'tienes',
  'selected': 'elegido',
  'Ember Ring': 'Anillo de Brasa',
  'Orbit': 'Órbita',
  'Comet': 'Cometa',
  'Runes': 'Runas',
  'Classic Gold': 'Oro Clásico',
  'Frost': 'Escarcha',
  'Venom': 'Veneno',
  'Shadow': 'Sombra',
  'Crimson': 'Carmesí',
  'Gilded': 'Dorado',
  'PLAY  (Space)': 'JUGAR  (Espacio)', 'PLAY  (Enter)': 'JUGAR  (Enter)',
  '▲  Permanent Upgrades': '▲  Mejoras Permanentes',
  'Profile': 'Perfil', 'Abilities': 'Habilidades', 'Cosmetics': 'Aspecto',
  'Leaderboard': 'Clasificación', 'Settings': 'Ajustes', 'Achievements': 'Logros', 'Guide': 'Guía',
  'DAILY QUESTS': 'MISIONES DIARIAS', 'selected character': 'personaje elegido',
  'N E V E R   G O   O U T': 'N U N C A   T E   A P A G U E S',
  '← Back': '← Atrás',
  'WASD move • Q/E abilities • auto fire': 'WASD mover • Q/E habilidades • disparo automático',

  'PROFILE': 'PERFIL', 'COSMETICS': 'ASPECTO', 'CHOOSE YOUR CHARACTER': 'ELIGE TU PERSONAJE',
  'PERMANENT UPGRADES': 'MEJORAS PERMANENTES', 'GUIDE': 'GUÍA', 'ABILITIES': 'HABILIDADES',
  'LEADERBOARD': 'CLASIFICACIÓN', 'ACHIEVEMENTS': 'LOGROS', 'SETTINGS': 'AJUSTES',

  'Pick a character and PLAY. Difficulty rises over time — survive as long as you can.':
    'Elige un personaje y JUEGA. La dificultad sube con el tiempo — sobrevive lo máximo posible.',
  'RANGED': 'A DISTANCIA', 'MELEE': 'CUERPO A CUERPO', 'SUPPORT': 'APOYO',
  '● SELECTED': '● ELEGIDO', 'select': 'elegir',
  'DAMAGE': 'DAÑO', 'FIRE RATE': 'CADENCIA', 'HEALTH': 'VIDA',
  'MOVE SPEED': 'VELOCIDAD', 'SUSTAIN': 'AGUANTE',
  'BEST SCORE': 'MEJOR PUNTUACIÓN', 'never played': 'nunca jugado',
  'Locked characters unlock with account records or gold.': 'Los personajes bloqueados se desbloquean con récords u oro.',
  'Everything you earn is permanent — gold is never lost.': 'Todo lo que ganas es permanente — el oro nunca se pierde.',

  'Ember': 'Brasa', 'Archer': 'Arquero', 'Blademaster': 'Maestro de Espada', 'Brawler': 'Luchador', 'Medic': 'Médico',
  'Balanced starting spirit. Throws sparks.': 'Espíritu inicial equilibrado. Lanza chispas.',
  'Long-range piercing arrows. Strong but slow.': 'Flechas perforantes de largo alcance. Fuerte pero lenta.',
  'Wide melee sword arc — mows down crowds in one swing.': 'Amplio arco de espada — siega multitudes de un golpe.',
  'Huge point-blank fist damage. Armored and tanky.': 'Daño enorme a quemarropa. Blindado y resistente.',
  'Constantly regenerates and steals health on hit.': 'Se regenera y roba vida al golpear.',

  'Used with Q and E in game. Unlock with gold, then bind to a key.':
    'Se usan con Q y E. Desbloquea con oro y asígnalas a una tecla.',
  'YOUR LOADOUT': 'TU EQUIPO', 'Click Q or E on a card above to bind it.': 'Pulsa Q o E en una carta para asignarla.',
  'OWNED  ': 'TIENES  ', 'empty slot': 'ranura vacía',
  'Blink': 'Parpadeo', 'Wind Form': 'Forma de Viento', 'Ember Guard': 'Guardia de Brasa',
  'Time Freeze': 'Congelar Tiempo', 'Shockwave': 'Onda de Choque', 'Black Hole': 'Agujero Negro', 'Ash Effigy': 'Efigie de Ceniza',

  'Buy permanent power with gold — every run starts with it. It is never lost on death.':
    'Compra poder permanente con oro — cada partida empieza con él y nunca se pierde.',
  'Gold comes from enemies, monoliths and whatever run gold is left when you die.':
    'El oro viene de enemigos, monolitos y lo que te sobre al morir.',
  '⨯  PERMANENT UPGRADES OFF — turn on': '⨯  MEJORAS PERMANENTES OFF — activar',
  '✓  PERMANENT UPGRADES ON — turn off': '✓  MEJORAS PERMANENTES ON — desactivar',
  'Thick Shell': 'Caparazón Grueso', 'Sharp Ember': 'Brasa Afilada', 'Light Feet': 'Pies Ligeros',
  'Quick Hands': 'Manos Rápidas', 'Greedy Soul': 'Alma Codiciosa', 'Wise Ember': 'Brasa Sabia',
  'Ash Skin': 'Piel de Ceniza', 'Lucky Ember': 'Brasa Afortunada', 'Second Sight': 'Segunda Vista',
  'Rise From Ash': 'Renacer de Cenizas',

  'TIME SURVIVED': 'TIEMPO SOBREVIVIDO', 'HOLD TO ABANDON RUN': 'MANTÉN PARA ABANDONAR',
  'CHOOSE AN UPGRADE': 'ELIGE UNA MEJORA', 'COMMON': 'COMÚN', 'RARE': 'RARO',
  'EPIC': 'ÉPICO', 'LEGENDARY': 'LEGENDARIO', 'ITEM': 'OBJETO',
  'NEW ITEM FOUND': 'NUEVO OBJETO', 'WHICH ONE DO YOU DROP?': '¿CUÁL SUELTAS?',
  'BURNED OUT': 'TE APAGASTE', 'Menu (Esc)': 'Menú (Esc)',
  'Time': 'Tiempo', 'Score': 'Puntos', 'Level': 'Nivel', 'Damage taken': 'Daño recibido',
  'CHALLENGE': 'DESAFÍO', '⚔  ACCEPT  [1]': '⚔  ACEPTAR  [1]', 'Decline  [2]': 'Rechazar  [2]',

  'Audio': 'Sonido', 'Master volume': 'Volumen general', 'Music': 'Música', 'Video': 'Vídeo',
  'Particle density': 'Densidad de partículas', 'Glow quality': 'Calidad de brillo',
  'Screen shake': 'Vibración', 'Show FPS': 'Mostrar FPS', 'Damage numbers': 'Números de daño',
  'low': 'baja', 'medium': 'media', 'high': 'alta',
  'Display': 'Pantalla', '⛶  Fullscreen': '⛶  Pantalla completa', 'Online': 'En línea',
  'Change Server Address': 'Cambiar dirección del servidor', 'Data': 'Datos', 'Language': 'Idioma',
  'Reset all data': 'Borrar todos los datos', 'Are you sure? Click again': '¿Seguro? Pulsa otra vez',

  'Change name': 'Cambiar nombre', 'Best score': 'Mejor puntuación', 'Best time': 'Mejor tiempo',
  'Highest level': 'Nivel más alto', 'Total kills': 'Bajas totales', 'Runs played': 'Partidas',
  'Time played': 'Tiempo jugado', 'Character records': 'Récords por personaje', 'Friends': 'Amigos',
  'Create Online Profile': 'Crear perfil en línea', 'Add Friend': 'Añadir amigo', 'Refresh': 'Actualizar',
  'Local': 'Local', 'Global': 'Global', 'Name': 'Nombre', 'Character': 'Personaje', 'Date': 'Fecha',
  'Enter = confirm     Esc = cancel': 'Enter = confirmar     Esc = cancelar'
},

// ─────────────────────────────────────────────────────────── DEUTSCH
de: {
  'Waking the server, this can take a minute...': 'Server wird geweckt, das kann eine Minute dauern...',
  'Connecting to server...': 'Verbinde mit Server...',
  'Server unreachable': 'Server nicht erreichbar',
  'Server unreachable — see the server folder': 'Server nicht erreichbar — siehe server-Ordner',
  'Global rank: #': 'Globaler Rang: #',
  'Name updated': 'Name aktualisiert',
  'Code not found': 'Code nicht gefunden',
  'Refreshing...': 'Wird aktualisiert...',
  'Loading friends...': 'Freunde werden geladen...',
  'No friends yet — share your code!': 'Noch keine Freunde — teile deinen Code!',
  'Your friend code: ': 'Dein Freundescode: ',
  'By score': 'Nach Punkten',
  'By time': 'Nach Zeit',
  'No global scores yet — be the first!': 'Noch keine globalen Punkte — sei der Erste!',
  'Loading...': 'Wird geladen...',
  '▶  PLAY  (Space)': '▶  SPIELEN  (Leer)',
  'Kill 150 enemies': 'Töte 150 Gegner',
  'Reach level 12 in one run': 'Erreiche Stufe 12 in einem Lauf',
  'Defeat 2 bosses': 'Besiege 2 Bosse',
  'Survive 5 minutes': 'Überlebe 5 Minuten',
  'Reach a x12 combo': 'Erreiche ein x12 Combo',
  'Collect 200 gold in one run': 'Sammle 200 Gold in einem Lauf',
  'First Spark': 'Erster Funke',
  'Centurion': 'Zenturio',
  'Giant Slayer': 'Riesentöter',
  'Boss Nightmare': 'Boss-Albtraum',
  'Survivor': 'Überlebender',
  'Collector': 'Sammler',
  'Combo Master': 'Combo-Meister',
  'Ascendant': 'Aufsteiger',
  'Gold Baron': 'Goldbaron',
  'Five Souls': 'Fünf Seelen',
  'Monolith Breaker': 'Monolithbrecher',
  'Stylist': 'Stylist',
  'Aura': 'Aura',
  'Color': 'Farbe',
  'preview': 'Vorschau',
  'owned': 'besitzt',
  'selected': 'gewählt',
  'Ember Ring': 'Glutring',
  'Orbit': 'Orbit',
  'Comet': 'Komet',
  'Runes': 'Runen',
  'Classic Gold': 'Klassisches Gold',
  'Frost': 'Frost',
  'Venom': 'Gift',
  'Shadow': 'Schatten',
  'Crimson': 'Karmesin',
  'Gilded': 'Vergoldet',
  'PLAY  (Space)': 'SPIELEN  (Leer)', 'PLAY  (Enter)': 'SPIELEN  (Enter)',
  '▲  Permanent Upgrades': '▲  Dauerhafte Upgrades',
  'Profile': 'Profil', 'Abilities': 'Fähigkeiten', 'Cosmetics': 'Aussehen',
  'Leaderboard': 'Bestenliste', 'Settings': 'Einstellungen', 'Achievements': 'Erfolge', 'Guide': 'Anleitung',
  'DAILY QUESTS': 'TAGESAUFGABEN', 'selected character': 'gewählter Charakter',
  'N E V E R   G O   O U T': 'N I E   E R L Ö S C H E N',
  '← Back': '← Zurück',
  'WASD move • Q/E abilities • auto fire': 'WASD bewegen • Q/E Fähigkeiten • Autofeuer',

  'PROFILE': 'PROFIL', 'COSMETICS': 'AUSSEHEN', 'CHOOSE YOUR CHARACTER': 'WÄHLE DEINEN CHARAKTER',
  'PERMANENT UPGRADES': 'DAUERHAFTE UPGRADES', 'GUIDE': 'ANLEITUNG', 'ABILITIES': 'FÄHIGKEITEN',
  'LEADERBOARD': 'BESTENLISTE', 'ACHIEVEMENTS': 'ERFOLGE', 'SETTINGS': 'EINSTELLUNGEN',

  'Pick a character and PLAY. Difficulty rises over time — survive as long as you can.':
    'Wähle einen Charakter und SPIELE. Die Schwierigkeit steigt mit der Zeit — überlebe so lange du kannst.',
  'RANGED': 'FERNKAMPF', 'MELEE': 'NAHKAMPF', 'SUPPORT': 'UNTERSTÜTZUNG',
  '● SELECTED': '● GEWÄHLT', 'select': 'wählen',
  'DAMAGE': 'SCHADEN', 'FIRE RATE': 'FEUERRATE', 'HEALTH': 'LEBEN',
  'MOVE SPEED': 'TEMPO', 'SUSTAIN': 'AUSDAUER',
  'BEST SCORE': 'BESTE PUNKTZAHL', 'never played': 'nie gespielt',
  'Locked characters unlock with account records or gold.': 'Gesperrte Charaktere schaltest du mit Rekorden oder Gold frei.',
  'Everything you earn is permanent — gold is never lost.': 'Alles Verdiente bleibt — Gold geht nie verloren.',

  'Ember': 'Glut', 'Archer': 'Bogenschütze', 'Blademaster': 'Klingenmeister', 'Brawler': 'Schläger', 'Medic': 'Medicus',
  'Balanced starting spirit. Throws sparks.': 'Ausgewogener Startgeist. Wirft Funken.',
  'Long-range piercing arrows. Strong but slow.': 'Weitreichende Pfeile. Stark, aber langsam.',
  'Wide melee sword arc — mows down crowds in one swing.': 'Weiter Schwertbogen — mäht Horden in einem Schwung nieder.',
  'Huge point-blank fist damage. Armored and tanky.': 'Enormer Faustschaden auf kurze Distanz. Gepanzert und zäh.',
  'Constantly regenerates and steals health on hit.': 'Regeneriert ständig und stiehlt Leben bei Treffern.',

  'Used with Q and E in game. Unlock with gold, then bind to a key.':
    'Mit Q und E einsetzbar. Mit Gold freischalten und auf eine Taste legen.',
  'YOUR LOADOUT': 'DEINE AUSRÜSTUNG', 'Click Q or E on a card above to bind it.': 'Klicke Q oder E auf einer Karte zum Belegen.',
  'OWNED  ': 'BESITZT  ', 'empty slot': 'leerer Platz',
  'Blink': 'Blinzeln', 'Wind Form': 'Windgestalt', 'Ember Guard': 'Glutschild',
  'Time Freeze': 'Zeitfrost', 'Shockwave': 'Schockwelle', 'Black Hole': 'Schwarzes Loch', 'Ash Effigy': 'Aschebildnis',

  'Buy permanent power with gold — every run starts with it. It is never lost on death.':
    'Kaufe dauerhafte Kraft mit Gold — jeder Lauf startet damit und sie geht nie verloren.',
  'Gold comes from enemies, monoliths and whatever run gold is left when you die.':
    'Gold kommt von Gegnern, Monolithen und dem Rest deines Laufgolds.',
  '⨯  PERMANENT UPGRADES OFF — turn on': '⨯  DAUERHAFTE UPGRADES AUS — an',
  '✓  PERMANENT UPGRADES ON — turn off': '✓  DAUERHAFTE UPGRADES AN — aus',
  'Thick Shell': 'Dicker Panzer', 'Sharp Ember': 'Scharfe Glut', 'Light Feet': 'Leichte Füße',
  'Quick Hands': 'Flinke Hände', 'Greedy Soul': 'Gierige Seele', 'Wise Ember': 'Weise Glut',
  'Ash Skin': 'Aschehaut', 'Lucky Ember': 'Glücksglut', 'Second Sight': 'Zweites Gesicht',
  'Rise From Ash': 'Aus Asche Auferstehen',

  'TIME SURVIVED': 'ÜBERLEBTE ZEIT', 'HOLD TO ABANDON RUN': 'HALTEN ZUM ABBRECHEN',
  'CHOOSE AN UPGRADE': 'WÄHLE EIN UPGRADE', 'COMMON': 'GEWÖHNLICH', 'RARE': 'SELTEN',
  'EPIC': 'EPISCH', 'LEGENDARY': 'LEGENDÄR', 'ITEM': 'GEGENSTAND',
  'NEW ITEM FOUND': 'NEUER GEGENSTAND', 'WHICH ONE DO YOU DROP?': 'WELCHEN LÄSST DU FALLEN?',
  'BURNED OUT': 'ERLOSCHEN', 'Menu (Esc)': 'Menü (Esc)',
  'Time': 'Zeit', 'Score': 'Punkte', 'Level': 'Stufe', 'Damage taken': 'Erlittener Schaden',
  'CHALLENGE': 'HERAUSFORDERUNG', '⚔  ACCEPT  [1]': '⚔  ANNEHMEN  [1]', 'Decline  [2]': 'Ablehnen  [2]',

  'Audio': 'Audio', 'Master volume': 'Gesamtlautstärke', 'Music': 'Musik', 'Video': 'Grafik',
  'Particle density': 'Partikeldichte', 'Glow quality': 'Leuchtqualität',
  'Screen shake': 'Bildschirmwackeln', 'Show FPS': 'FPS anzeigen', 'Damage numbers': 'Schadenszahlen',
  'low': 'niedrig', 'medium': 'mittel', 'high': 'hoch',
  'Display': 'Anzeige', '⛶  Fullscreen': '⛶  Vollbild', 'Online': 'Online',
  'Change Server Address': 'Serveradresse ändern', 'Data': 'Daten', 'Language': 'Sprache',
  'Reset all data': 'Alle Daten löschen', 'Are you sure? Click again': 'Sicher? Nochmal klicken',

  'Change name': 'Namen ändern', 'Best score': 'Beste Punktzahl', 'Best time': 'Beste Zeit',
  'Highest level': 'Höchste Stufe', 'Total kills': 'Kills gesamt', 'Runs played': 'Läufe',
  'Time played': 'Spielzeit', 'Character records': 'Charakter-Rekorde', 'Friends': 'Freunde',
  'Create Online Profile': 'Online-Profil erstellen', 'Add Friend': 'Freund hinzufügen', 'Refresh': 'Aktualisieren',
  'Local': 'Lokal', 'Global': 'Global', 'Name': 'Name', 'Character': 'Charakter', 'Date': 'Datum',
  'Enter = confirm     Esc = cancel': 'Enter = bestätigen     Esc = abbrechen'
}

};
