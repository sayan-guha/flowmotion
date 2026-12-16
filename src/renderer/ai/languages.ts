export interface VideoLanguageOption {
  code: string;
  name: string;
  nativeLabel: string;
}

export const DEFAULT_VIDEO_LANGUAGE = 'English';

export const VIDEO_LANGUAGE_OPTIONS: readonly VideoLanguageOption[] = [
  { code: 'en', name: 'English', nativeLabel: 'English' },
  { code: 'hi', name: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'es', name: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', name: 'French', nativeLabel: 'Français' },
  { code: 'de', name: 'German', nativeLabel: 'Deutsch' },
  { code: 'pt', name: 'Portuguese', nativeLabel: 'Português' },
  { code: 'it', name: 'Italian', nativeLabel: 'Italiano' },
  { code: 'ja', name: 'Japanese', nativeLabel: '日本語' },
  { code: 'ko', name: 'Korean', nativeLabel: '한국어' },
  { code: 'zh', name: 'Chinese (Mandarin)', nativeLabel: '中文' },
  { code: 'ar', name: 'Arabic', nativeLabel: 'العربية' },
  { code: 'bn', name: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'ta', name: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'mr', name: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'id', name: 'Indonesian', nativeLabel: 'Bahasa Indonesia' },
  { code: 'ru', name: 'Russian', nativeLabel: 'Русский' },
  { code: 'tr', name: 'Turkish', nativeLabel: 'Türkçe' },
  { code: 'nl', name: 'Dutch', nativeLabel: 'Nederlands' },
];

export interface LocalizedStarterCopy {
  blankSubtitle: string;
  stick: {
    subtitle: string;
    scene1Caption: string;
    scene1Subcaption: string;
    scene2Caption: string;
    scene2Subcaption: string;
  };
  conversation: {
    subtitle: string;
    line1: string;
    line2: string;
  };
  textImage: {
    slide1Headline: string;
    slide1Subheadline: string;
    slide2Badge: string;
    slide2Headline: string;
    slide2Subheadline: string;
  };
  charts: {
    subtitle: string;
    stat1Label: string;
    stat2Label: string;
    stat3Label: string;
    stat3Sublabel: string;
  };
}

const ENGLISH_STARTER_COPY: LocalizedStarterCopy = {
  blankSubtitle: 'Describe your video in AI Chat to get started',
  stick: {
    subtitle: 'Edit scenes in code or prompt AI Chat',
    scene1Caption: 'Meet Your Stick Presenter',
    scene1Subcaption: 'Driven deterministically by useCurrentFrame()',
    scene2Caption: 'Tell Any Story Frame by Frame',
    scene2Subcaption: 'Switch poses, props, and captions anytime',
  },
  conversation: {
    subtitle: 'Animated human conversation',
    line1: 'Did you see the new Flowmotion scenes we just shipped?',
    line2: 'Yes! Everything animates deterministically in React.',
  },
  textImage: {
    slide1Headline: 'Bold Kinetic Typography',
    slide1Subheadline: 'Prompt AI Chat or edit headlines directly on stage',
    slide2Badge: 'Scene 02',
    slide2Headline: 'Smooth Ken Burns Motion',
    slide2Subheadline: 'Works across 16:9, 9:16, and 1:1',
  },
  charts: {
    subtitle: 'Quarterly Performance Snapshot',
    stat1Label: 'Active Users',
    stat2Label: 'Conversion',
    stat3Label: 'ARR',
    stat3Sublabel: 'On target',
  },
};

const LOCALIZED_STARTER_COPY_MAP: Record<string, LocalizedStarterCopy> = {
  English: ENGLISH_STARTER_COPY,
  Hindi: {
    blankSubtitle: 'शुरू करने के लिए AI चैट में अपने वीडियो का विवरण दें',
    stick: {
      subtitle: 'कोड में दृश्य बदलें या AI चैट से प्रॉम्प्ट करें',
      scene1Caption: 'अपने स्टिक प्रस्तुतकर्ता से मिलें',
      scene1Subcaption: 'हर फ्रेम का सटीक React एनीमेशन',
      scene2Caption: 'हर कहानी फ्रेम दर फ्रेम सुनाएँ',
      scene2Subcaption: 'कभी भी पोज़, प्रॉप और कैप्शन बदलें',
    },
    conversation: {
      subtitle: 'एनीमेटेड संवाद दृश्य',
      line1: 'क्या आपने अभी जारी किए गए नए Flowmotion दृश्य देखे?',
      line2: 'हाँ! सब कुछ React में बिल्कुल सटीक एनीमेट होता है।',
    },
    textImage: {
      slide1Headline: 'प्रभावशाली काइनेटिक टाइपो',
      slide1Subheadline: 'AI चैट से बदलें या सीधे मंच पर संपादित करें',
      slide2Badge: 'दृश्य 02',
      slide2Headline: 'स्मूद केन बर्न्स मोशन',
      slide2Subheadline: '16:9, 9:16 और 1:1 में शानदार दिखता है',
    },
    charts: {
      subtitle: 'तिमाही प्रदर्शन सारांश',
      stat1Label: 'सक्रिय उपयोगकर्ता',
      stat2Label: 'कन्वर्ज़न',
      stat3Label: 'वार्षिक आय',
      stat3Sublabel: 'लक्ष्य पर',
    },
  },
  Spanish: {
    blankSubtitle: 'Describe tu video en el chat de IA para comenzar',
    stick: {
      subtitle: 'Edita escenas en código o usa el chat de IA',
      scene1Caption: 'Conoce a tu presentador',
      scene1Subcaption: 'Animación determinista cuadro por cuadro',
      scene2Caption: 'Cuenta cualquier historia',
      scene2Subcaption: 'Cambia poses, objetos y subtítulos al instante',
    },
    conversation: {
      subtitle: 'Conversación humana animada',
      line1: '¿Viste las nuevas escenas de Flowmotion que acabamos de lanzar?',
      line2: '¡Sí! Todo se anima de forma determinista en React.',
    },
    textImage: {
      slide1Headline: 'Tipografía cinética audaz',
      slide1Subheadline: 'Usa el chat de IA o edita titulares directamente',
      slide2Badge: 'Escena 02',
      slide2Headline: 'Movimiento Ken Burns suave',
      slide2Subheadline: 'Compatible con 16:9, 9:16 y 1:1',
    },
    charts: {
      subtitle: 'Resumen de rendimiento trimestral',
      stat1Label: 'Usuarios activos',
      stat2Label: 'Conversión',
      stat3Label: 'Ingresos',
      stat3Sublabel: 'En objetivo',
    },
  },
  French: {
    blankSubtitle: 'Décrivez votre vidéo dans le chat IA pour commencer',
    stick: {
      subtitle: 'Modifiez les scènes en code ou via le chat IA',
      scene1Caption: 'Rencontrez votre présentateur',
      scene1Subcaption: 'Animation déterministe image par image',
      scene2Caption: 'Racontez chaque histoire',
      scene2Subcaption: 'Changez poses, accessoires et titres facilement',
    },
    conversation: {
      subtitle: 'Conversation humaine animée',
      line1: 'As-tu vu les nouvelles scènes Flowmotion que nous venons de publier ?',
      line2: 'Oui ! Tout s’anime de manière déterministe dans React.',
    },
    textImage: {
      slide1Headline: 'Typographie cinétique audacieuse',
      slide1Subheadline: 'Utilisez le chat IA ou éditez directement les titres',
      slide2Badge: 'Scène 02',
      slide2Headline: 'Mouvement Ken Burns fluide',
      slide2Subheadline: 'Adapté aux formats 16:9, 9:16 et 1:1',
    },
    charts: {
      subtitle: 'Aperçu des performances trimestrielles',
      stat1Label: 'Utilisateurs actifs',
      stat2Label: 'Conversion',
      stat3Label: 'Revenu annuel',
      stat3Sublabel: 'Dans la cible',
    },
  },
  German: {
    blankSubtitle: 'Beschreibe dein Video im KI-Chat, um zu starten',
    stick: {
      subtitle: 'Szenen im Code bearbeiten oder per KI-Chat anpassen',
      scene1Caption: 'Triff deinen Strich-Moderator',
      scene1Subcaption: 'Deterministische Animation Bild für Bild',
      scene2Caption: 'Erzähle jede Geschichte',
      scene2Subcaption: 'Posen, Requisiten und Texte jederzeit ändern',
    },
    conversation: {
      subtitle: 'Animiertes Gespräch',
      line1: 'Hast du die neuen Flowmotion-Szenen gesehen, die wir veröffentlicht haben?',
      line2: 'Ja! Alles animiert deterministisch in React.',
    },
    textImage: {
      slide1Headline: 'Dynamische Typografie',
      slide1Subheadline: 'KI-Chat nutzen oder Überschriften direkt bearbeiten',
      slide2Badge: 'Szene 02',
      slide2Headline: 'Sanfte Ken-Burns-Bewegung',
      slide2Subheadline: 'Optimiert für 16:9, 9:16 und 1:1',
    },
    charts: {
      subtitle: 'Quartalsbericht im Überblick',
      stat1Label: 'Aktive Nutzer',
      stat2Label: 'Konversion',
      stat3Label: 'Umsatz',
      stat3Sublabel: 'Im Plan',
    },
  },
  Portuguese: {
    blankSubtitle: 'Descreva seu vídeo no chat de IA para começar',
    stick: {
      subtitle: 'Edite cenas no código ou pelo chat de IA',
      scene1Caption: 'Conheça seu apresentador',
      scene1Subcaption: 'Animação determinística quadro a quadro',
      scene2Caption: 'Conte qualquer história',
      scene2Subcaption: 'Troque poses, objetos e legendas facilmente',
    },
    conversation: {
      subtitle: 'Conversa humana animada',
      line1: 'Você viu as novas cenas do Flowmotion que acabamos de lançar?',
      line2: 'Sim! Tudo é animado de forma determinística no React.',
    },
    textImage: {
      slide1Headline: 'Tipografia cinética marcante',
      slide1Subheadline: 'Use o chat de IA ou edite os títulos diretamente',
      slide2Badge: 'Cena 02',
      slide2Headline: 'Movimento Ken Burns suave',
      slide2Subheadline: 'Funciona em 16:9, 9:16 e 1:1',
    },
    charts: {
      subtitle: 'Resumo de desempenho trimestral',
      stat1Label: 'Usuários ativos',
      stat2Label: 'Conversão',
      stat3Label: 'Receita anual',
      stat3Sublabel: 'Na meta',
    },
  },
  Italian: {
    blankSubtitle: 'Descrivi il tuo video nella chat IA per iniziare',
    stick: {
      subtitle: 'Modifica le scene nel codice o nella chat IA',
      scene1Caption: 'Incontra il tuo presentatore',
      scene1Subcaption: 'Animazione deterministica fotogramma per fotogramma',
      scene2Caption: 'Racconta ogni storia',
      scene2Subcaption: 'Cambia pose, oggetti e testi in qualsiasi momento',
    },
    conversation: {
      subtitle: 'Conversazione animata',
      line1: 'Hai visto le nuove scene di Flowmotion appena pubblicate?',
      line2: 'Sì! Tutto si anima in modo deterministico in React.',
    },
    textImage: {
      slide1Headline: 'Tipografia cinetica decisa',
      slide1Subheadline: 'Chiedi alla chat IA o modifica i titoli sullo stage',
      slide2Badge: 'Scena 02',
      slide2Headline: 'Effetto Ken Burns fluido',
      slide2Subheadline: 'Perfetto in 16:9, 9:16 e 1:1',
    },
    charts: {
      subtitle: 'Panoramica trimestrale',
      stat1Label: 'Utenti attivi',
      stat2Label: 'Conversione',
      stat3Label: 'Ricavi',
      stat3Sublabel: 'In linea',
    },
  },
  Japanese: {
    blankSubtitle: '始めるにはAIチャットで動画の内容を入力してください',
    stick: {
      subtitle: 'コード編集またはAIチャットでシーンを調整',
      scene1Caption: '棒人間プレゼンターが登場',
      scene1Subcaption: 'フレーム単位の決定論的アニメーション',
      scene2Caption: 'あらゆる物語をフレームごとに',
      scene2Subcaption: 'ポーズや小道具、字幕をいつでも変更',
    },
    conversation: {
      subtitle: 'キャラクター会話シーン',
      line1: '新しくリリースしたFlowmotionのシーンを見ましたか？',
      line2: 'はい！Reactで滑らかにフレームアニメーションします。',
    },
    textImage: {
      slide1Headline: '躍動感のあるキネティック文字',
      slide1Subheadline: 'AIチャットやステージ上で直接編集できます',
      slide2Badge: 'シーン 02',
      slide2Headline: '滑らかなケンバーンズ効果',
      slide2Subheadline: '16:9・9:16・1:1に対応',
    },
    charts: {
      subtitle: '四半期パフォーマンス概要',
      stat1Label: 'アクティブユーザー',
      stat2Label: 'コンバージョン',
      stat3Label: '年間売上',
      stat3Sublabel: '目標達成',
    },
  },
  Korean: {
    blankSubtitle: '시작하려면 AI 채팅에서 만들고 싶은 영상을 설명하세요',
    stick: {
      subtitle: '코드나 AI 채팅으로 장면을 편집하세요',
      scene1Caption: '스틱 발표자를 만나보세요',
      scene1Subcaption: '프레임 단위로 정밀하게 제어되는 애니메이션',
      scene2Caption: '모든 이야기를 프레임마다 전달하세요',
      scene2Subcaption: '포즈, 소품, 자막을 언제든 바꿀 수 있습니다',
    },
    conversation: {
      subtitle: '애니메이션 인물 대화',
      line1: '방금 출시한 새로운 Flowmotion 장면을 보셨나요?',
      line2: '네! React에서 모든 것이 정확하게 애니메이션됩니다.',
    },
    textImage: {
      slide1Headline: '강렬한 키네틱 타이포그래피',
      slide1Subheadline: 'AI 채팅으로 수정하거나 무대에서 바로 편집하세요',
      slide2Badge: '장면 02',
      slide2Headline: '부드러운 켄 번즈 모션',
      slide2Subheadline: '16:9, 9:16, 1:1 비율 모두 지원',
    },
    charts: {
      subtitle: '분기별 성과 요약',
      stat1Label: '활성 사용자',
      stat2Label: '전환율',
      stat3Label: '연간 매출',
      stat3Sublabel: '목표 달성',
    },
  },
  'Chinese (Mandarin)': {
    blankSubtitle: '在 AI 对话中描述你的视频即可开始创作',
    stick: {
      subtitle: '在代码中编辑场景或通过 AI 对话生成',
      scene1Caption: '认识你的火柴人讲解员',
      scene1Subcaption: '基于帧的确定性 React 动画',
      scene2Caption: '逐帧讲述精彩故事',
      scene2Subcaption: '随时切换动作、道具与字幕',
    },
    conversation: {
      subtitle: '人物动画对话场景',
      line1: '你看到我们刚刚发布的 Flowmotion 新场景了吗？',
      line2: '看到了！在 React 里一切都能按帧精准动画。',
    },
    textImage: {
      slide1Headline: '震撼动态排版设计',
      slide1Subheadline: '通过 AI 对话或直接在舞台上编辑标题',
      slide2Badge: '场景 02',
      slide2Headline: '流畅肯伯恩斯镜头',
      slide2Subheadline: '全面支持 16:9、9:16 与 1:1',
    },
    charts: {
      subtitle: '季度业绩数据概览',
      stat1Label: '活跃用户',
      stat2Label: '转化率',
      stat3Label: '年经常性收入',
      stat3Sublabel: '达成目标',
    },
  },
  Arabic: {
    blankSubtitle: 'صِف الفيديو الذي تريده في محادثة الذكاء الاصطناعي للبدء',
    stick: {
      subtitle: 'عدّل المشاهد برمجياً أو عبر محادثة الذكاء الاصطناعي',
      scene1Caption: 'تعرّف على مقدّم الشخصيات الخطية',
      scene1Subcaption: 'حركة دقيقة لكل إطار باستخدام React',
      scene2Caption: 'اروِ أي قصة إطاراً بإطار',
      scene2Subcaption: 'بدّل الحركات والعناصر والنصوص في أي وقت',
    },
    conversation: {
      subtitle: 'حوار شخصيات متحرك',
      line1: 'هل شاهدت مشاهد Flowmotion الجديدة التي أطلقناها للتو؟',
      line2: 'نعم! كل شيء يتحرك بدقة تامة داخل React.',
    },
    textImage: {
      slide1Headline: 'طباعة حركية جريئة',
      slide1Subheadline: 'اطلب من الذكاء الاصطناعي أو عدّل العناوين مباشرة',
      slide2Badge: 'المشهد 02',
      slide2Headline: 'حركة كين بيرنز سلسة',
      slide2Subheadline: 'متوافق مع 16:9 و9:16 و1:1',
    },
    charts: {
      subtitle: 'ملخص الأداء الربع سنوي',
      stat1Label: 'المستخدمون النشطون',
      stat2Label: 'معدل التحويل',
      stat3Label: 'الإيرادات السنوية',
      stat3Sublabel: 'وفق الهدف',
    },
  },
  Bengali: {
    blankSubtitle: 'শুরু করতে AI চ্যাটে আপনার ভিডিও সম্পর্কে লিখুন',
    stick: {
      subtitle: 'কোডে দৃশ্য এডিট করুন বা AI চ্যাটে বলুন',
      scene1Caption: 'আপনার স্টিক উপস্থাপকের সাথে পরিচিত হন',
      scene1Subcaption: 'প্রতিটি ফ্রেমে নিখুঁত React অ্যানিমেশন',
      scene2Caption: 'ফ্রেম বাই ফ্রেম গল্প বলুন',
      scene2Subcaption: 'যেকোনো সময় ভঙ্গি ও লেখা বদলান',
    },
    conversation: {
      subtitle: 'অ্যানিমেটেড কথোপকথন',
      line1: 'আমরা সদ্য প্রকাশ করা নতুন Flowmotion দৃশ্যগুলো দেখেছো?',
      line2: 'হ্যাঁ! React-এ সবকিছুই দারুণভাবে অ্যানিমেট হচ্ছে।',
    },
    textImage: {
      slide1Headline: 'উজ্জ্বল কাইনেটিক টাইপোগ্রাফি',
      slide1Subheadline: 'AI চ্যাটে বলুন বা সরাসরি শিরোনাম বদলান',
      slide2Badge: 'দৃশ্য ০২',
      slide2Headline: 'মসৃণ কেন বার্নস মোশন',
      slide2Subheadline: '১৬:৯, ৯:১৬ ও ১:১ অনুপাতে চলে',
    },
    charts: {
      subtitle: 'ত্রৈমাসিক পারফরম্যান্স সারসংক্ষেপ',
      stat1Label: 'সক্রিয় ব্যবহারকারী',
      stat2Label: 'রূপান্তর হার',
      stat3Label: 'বার্ষিক আয়',
      stat3Sublabel: 'লক্ষ্যের পথে',
    },
  },
  Tamil: {
    blankSubtitle: 'தொடங்க AI அரட்டையில் உங்கள் வீடியோவை விவரிக்கவும்',
    stick: {
      subtitle: 'குறியீட்டில் மாற்றவும் அல்லது AI அரட்டையைப் பயன்படுத்தவும்',
      scene1Caption: 'உங்கள் ஸ்டிக் தொகுப்பாளரைச் சந்திக்கவும்',
      scene1Subcaption: 'ஒவ்வொரு பிரேமிலும் துல்லியமான React அனிமேஷன்',
      scene2Caption: 'கதையை பிரேம் பிரேமாகச் சொல்லுங்கள்',
      scene2Subcaption: 'எப்போதும் தோற்றமும் தலைப்புகளும் மாற்றலாம்',
    },
    conversation: {
      subtitle: 'அனிமேஷன் உரையாடல் காட்சி',
      line1: 'நாம் வெளியிட்ட புதிய Flowmotion காட்சிகளைப் பார்த்தீர்களா?',
      line2: 'ஆம்! React-இல் அனைத்தும் துல்லியமாக அனிமேட் ஆகின்றன.',
    },
    textImage: {
      slide1Headline: 'கவர்ச்சியான இயக்க எழுத்துரு',
      slide1Subheadline: 'AI அரட்டை அல்லது நேரடியாக மேடையிலேயே திருத்தவும்',
      slide2Badge: 'காட்சி 02',
      slide2Headline: 'மென்மையான கென் பர்ன்ஸ் இயக்கம்',
      slide2Subheadline: '16:9, 9:16 மற்றும் 1:1 இல் இயங்கும்',
    },
    charts: {
      subtitle: 'காலாண்டு செயல்திறன் சுருக்கம்',
      stat1Label: 'செயலில் உள்ள பயனர்கள்',
      stat2Label: 'மாற்ற விகிதம்',
      stat3Label: 'ஆண்டு வருமானம்',
      stat3Sublabel: 'இலக்கில்',
    },
  },
  Telugu: {
    blankSubtitle: 'ప్రారంభించడానికి AI చాట్‌లో మీ వీడియోను వివరించండి',
    stick: {
      subtitle: 'కోడ్‌లో మార్చండి లేదా AI చాట్‌ను అడగండి',
      scene1Caption: 'మీ స్టిక్ ప్రజెంటర్‌ను కలవండి',
      scene1Subcaption: 'ప్రతి ఫ్రేమ్‌లో ఖచ్చితమైన React యానిమేషన్',
      scene2Caption: 'ప్రతి కథను ఫ్రేమ్ వారీగా చెప్పండి',
      scene2Subcaption: 'ఎప్పుడైనా భంగిమలు మరియు శీర్షికలు మార్చండి',
    },
    conversation: {
      subtitle: 'యానిమేటెడ్ సంభాషణ దృశ్యం',
      line1: 'మనం తాజాగా విడుదల చేసిన Flowmotion దృశ్యాలను చూశారా?',
      line2: 'అవును! React లో అంతా ఖచ్చితంగా యానిమేట్ అవుతుంది.',
    },
    textImage: {
      slide1Headline: 'ఆకర్షణీయమైన కైనెటిక్ టైపోగ్రఫీ',
      slide1Subheadline: 'AI చాట్ లేదా స్టేజ్‌పై నేరుగా మార్చండి',
      slide2Badge: 'దృశ్యం 02',
      slide2Headline: 'మృదువైన కెన్ బర్న్స్ మోషన్',
      slide2Subheadline: '16:9, 9:16 మరియు 1:1 లో పనిచేస్తుంది',
    },
    charts: {
      subtitle: 'త్రైమాసిక పనితీరు సారాంశం',
      stat1Label: 'క్రియాశీల వినియోగదారులు',
      stat2Label: 'మార్పిడి రేటు',
      stat3Label: 'వార్షిక ఆదాయం',
      stat3Sublabel: 'లక్ష్యం మేరకు',
    },
  },
  Marathi: {
    blankSubtitle: 'सुरू करण्यासाठी AI चॅटमध्ये तुमच्या व्हिडिओचे वर्णन करा',
    stick: {
      subtitle: 'कोडमध्ये दृश्य बदला किंवा AI चॅट वापरा',
      scene1Caption: 'तुमच्या स्टिक प्रस्तुतकर्त्याला भेटा',
      scene1Subcaption: 'प्रत्येक फ्रेमचे अचूक React अ‍ॅनिमेशन',
      scene2Caption: 'प्रत्येक गोष्ट फ्रेमनुसार मांडा',
      scene2Subcaption: 'पोज, वस्तू आणि मथळे कधीही बदला',
    },
    conversation: {
      subtitle: 'अ‍ॅनिमेटेड संवाद दृश्य',
      line1: 'आपण नुकतेच आणलेले नवीन Flowmotion दृश्य पाहिले का?',
      line2: 'हो! React मध्ये सर्व काही अगदी अचूक अ‍ॅनिमेट होते.',
    },
    textImage: {
      slide1Headline: 'आकर्षक गतिमान टायपोग्राफी',
      slide1Subheadline: 'AI चॅटने बदला किंवा थेट मंचावर संपादित करा',
      slide2Badge: 'दृश्य 02',
      slide2Headline: 'सहज केन बर्न्स मोशन',
      slide2Subheadline: '16:9, 9:16 आणि 1:1 साठी योग्य',
    },
    charts: {
      subtitle: 'तिमाही कामगिरीचा आढावा',
      stat1Label: 'सक्रिय वापरकर्ते',
      stat2Label: 'रूपांतरण दर',
      stat3Label: 'वार्षिक महसूल',
      stat3Sublabel: 'लक्ष्यावर',
    },
  },
  Indonesian: {
    blankSubtitle: 'Jelaskan video Anda di AI Chat untuk memulai',
    stick: {
      subtitle: 'Edit adegan lewat kode atau AI Chat',
      scene1Caption: 'Kenali Presenter Stik Anda',
      scene1Subcaption: 'Animasi deterministik per frame di React',
      scene2Caption: 'Ceritakan Kisah Frame demi Frame',
      scene2Subcaption: 'Ubah pose, properti, dan teks kapan saja',
    },
    conversation: {
      subtitle: 'Percakapan karakter animasi',
      line1: 'Sudah lihat adegan Flowmotion baru yang baru kita rilis?',
      line2: 'Sudah! Semuanya beranimasi secara deterministik di React.',
    },
    textImage: {
      slide1Headline: 'Tipografi Kinetik Tegas',
      slide1Subheadline: 'Gunakan AI Chat atau edit judul langsung di layar',
      slide2Badge: 'Adegan 02',
      slide2Headline: 'Gerakan Ken Burns Halus',
      slide2Subheadline: 'Mendukung rasio 16:9, 9:16, dan 1:1',
    },
    charts: {
      subtitle: 'Ringkasan Kinerja Kuartalan',
      stat1Label: 'Pengguna Aktif',
      stat2Label: 'Konversi',
      stat3Label: 'Pendapatan Tahunan',
      stat3Sublabel: 'Sesuai target',
    },
  },
  Russian: {
    blankSubtitle: 'Опишите видео в ИИ-чате, чтобы начать',
    stick: {
      subtitle: 'Редактируйте сцены в коде или через ИИ-чат',
      scene1Caption: 'Познакомьтесь с ведущим',
      scene1Subcaption: 'Детерминированная покадровая анимация',
      scene2Caption: 'Расскажите любую историю',
      scene2Subcaption: 'Меняйте позы, объекты и титры в любой момент',
    },
    conversation: {
      subtitle: 'Анимированный диалог персонажей',
      line1: 'Видели новые сцены Flowmotion, которые мы только что выпустили?',
      line2: 'Да! Всё анимируется детерминированно в React.',
    },
    textImage: {
      slide1Headline: 'Выразительная кинетическая типографика',
      slide1Subheadline: 'Напишите в ИИ-чат или правьте текст прямо на сцене',
      slide2Badge: 'Сцена 02',
      slide2Headline: 'Плавный эффект Кена Бёрнса',
      slide2Subheadline: 'Работает в форматах 16:9, 9:16 и 1:1',
    },
    charts: {
      subtitle: 'Квартальный отчёт',
      stat1Label: 'Активные пользователи',
      stat2Label: 'Конверсия',
      stat3Label: 'Годовая выручка',
      stat3Sublabel: 'По плану',
    },
  },
  Turkish: {
    blankSubtitle: 'Başlamak için AI Sohbet’te videonuzu tarif edin',
    stick: {
      subtitle: 'Sahneleri kodda düzenleyin veya AI Sohbet’e yazın',
      scene1Caption: 'Çöp Adam Sunucunuzla Tanışın',
      scene1Subcaption: 'Kare kare deterministik React animasyonu',
      scene2Caption: 'Her Hikâyeyi Kare Kare Anlatın',
      scene2Subcaption: 'Pozları, nesneleri ve yazıları dilediğiniz an değiştirin',
    },
    conversation: {
      subtitle: 'Canlı karakter sohbeti',
      line1: 'Az önce yayınladığımız yeni Flowmotion sahnelerini gördün mü?',
      line2: 'Evet! React içinde her şey kusursuz canlanıyor.',
    },
    textImage: {
      slide1Headline: 'Güçlü Kinetik Tipografi',
      slide1Subheadline: 'AI Sohbet ile düzenleyin veya başlığa tıklayın',
      slide2Badge: 'Sahne 02',
      slide2Headline: 'Akıcı Ken Burns Hareketi',
      slide2Subheadline: '16:9, 9:16 ve 1:1 formatlarıyla uyumlu',
    },
    charts: {
      subtitle: 'Çeyrek Performans Özeti',
      stat1Label: 'Aktif Kullanıcılar',
      stat2Label: 'Dönüşüm',
      stat3Label: 'Yıllık Gelir',
      stat3Sublabel: 'Hedefte',
    },
  },
  Dutch: {
    blankSubtitle: 'Beschrijf je video in de AI-chat om te beginnen',
    stick: {
      subtitle: 'Bewerk scènes in code of via de AI-chat',
      scene1Caption: 'Ontmoet je stick-presentator',
      scene1Subcaption: 'Deterministisch geanimeerd per frame',
      scene2Caption: 'Vertel elk verhaal beeld voor beeld',
      scene2Subcaption: 'Wissel op elk moment van houding, prop en tekst',
    },
    conversation: {
      subtitle: 'Geanimeerd gesprek',
      line1: 'Heb je de nieuwe Flowmotion-scènes gezien die we net hebben uitgebracht?',
      line2: 'Ja! Alles beweegt deterministisch in React.',
    },
    textImage: {
      slide1Headline: 'Krachtige kinetische typografie',
      slide1Subheadline: 'Gebruik de AI-chat of bewerk titels direct op het scherm',
      slide2Badge: 'Scène 02',
      slide2Headline: 'Vloeiende Ken Burns-beweging',
      slide2Subheadline: 'Werkt in 16:9, 9:16 en 1:1',
    },
    charts: {
      subtitle: 'Kwartaaloverzicht prestaties',
      stat1Label: 'Actieve gebruikers',
      stat2Label: 'Conversie',
      stat3Label: 'Jaaromzet',
      stat3Sublabel: 'Op koers',
    },
  },
};

const VOICE_SAMPLE_TEMPLATES: Record<string, (displayVoice: string) => string> = {
  English: (v) => `Hi! I'm ${v}, ready to narrate your Flowmotion video.`,
  Hindi: (v) => `नमस्ते! मैं ${v} हूँ, आपके Flowmotion वीडियो को आवाज़ देने के लिए तैयार हूँ।`,
  Spanish: (v) => `¡Hola! Soy ${v}, listo para narrar tu video de Flowmotion.`,
  French: (v) => `Bonjour ! Je suis ${v}, prêt à narrer votre vidéo Flowmotion.`,
  German: (v) => `Hallo! Ich bin ${v} und bereit, dein Flowmotion-Video zu sprechen.`,
  Portuguese: (v) => `Olá! Eu sou ${v}, pronto para narrar seu vídeo no Flowmotion.`,
  Italian: (v) => `Ciao! Sono ${v}, pronto a narrare il tuo video Flowmotion.`,
  Japanese: (v) => `こんにちは！${v}です。Flowmotion動画のナレーションをお任せください。`,
  Korean: (v) => `안녕하세요! 저는 ${v}입니다. Flowmotion 영상 내레이션을 준비했습니다.`,
  'Chinese (Mandarin)': (v) => `你好！我是 ${v}，准备好为你的 Flowmotion 视频配音了。`,
  Arabic: (v) => `مرحباً! أنا ${v}، جاهز للتعليق الصوتي على فيديو Flowmotion الخاص بك.`,
  Bengali: (v) => `নমস্কার! আমি ${v}, আপনার Flowmotion ভিডিওতে কণ্ঠ দিতে প্রস্তুত।`,
  Tamil: (v) => `வணக்கம்! நான் ${v}, உங்கள் Flowmotion வீடியோவிற்கு குரல் கொடுக்க தயாராக உள்ளேன்.`,
  Telugu: (v) => `నమస్కారం! నేను ${v}, మీ Flowmotion వీడియోకు వాయిస్‌ఓవర్ ఇవ్వడానికి సిద్ధంగా ఉన్నాను.`,
  Marathi: (v) => `नमस्कार! मी ${v}, तुमच्या Flowmotion व्हिडिओला आवाज देण्यासाठी तयार आहे.`,
  Indonesian: (v) => `Halo! Saya ${v}, siap mengisi suara video Flowmotion Anda.`,
  Russian: (v) => `Привет! Я ${v}, готов озвучить ваше видео в Flowmotion.`,
  Turkish: (v) => `Merhaba! Ben ${v}, Flowmotion videonu seslendirmeye hazırım.`,
  Dutch: (v) => `Hallo! Ik ben ${v}, klaar om je Flowmotion-video in te spreken.`,
};

/**
 * Normalizes a language code or display name (e.g. `'hi'` or `'hindi'`) to a canonical display name.
 */
export function normalizeVideoLanguage(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_VIDEO_LANGUAGE;
  const lower = trimmed.toLowerCase();
  const matched = VIDEO_LANGUAGE_OPTIONS.find(
    (opt) => opt.name.toLowerCase() === lower || opt.code.toLowerCase() === lower,
  );
  return matched ? matched.name : trimmed;
}

/**
 * Returns a filesystem/URL-safe short code or slug for a video language (e.g. `'en'`, `'hi'`, `'es'`).
 */
export function getLanguageSlug(language?: string): string {
  const normalized = normalizeVideoLanguage(language);
  const found = VIDEO_LANGUAGE_OPTIONS.find(
    (opt) => opt.name.toLowerCase() === normalized.toLowerCase(),
  );
  if (found) return found.code;
  const cleaned = normalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'en';
}

/**
 * Returns localized starter copy for themed and blank starter compositions.
 */
export function getLocalizedStarterCopy(language?: string): LocalizedStarterCopy {
  const normalized = normalizeVideoLanguage(language);
  return LOCALIZED_STARTER_COPY_MAP[normalized] ?? ENGLISH_STARTER_COPY;
}

/**
 * Returns a localized greeting spoken when previewing a voice sample.
 */
export function getLocalizedVoiceSampleText(voice: string, language?: string): string {
  const cleanVoice = voice.trim().toLowerCase() || 'coral';
  const displayVoice = cleanVoice.charAt(0).toUpperCase() + cleanVoice.slice(1);
  const normalizedLang = normalizeVideoLanguage(language);
  const builder = VOICE_SAMPLE_TEMPLATES[normalizedLang] ?? VOICE_SAMPLE_TEMPLATES.English!;
  return builder(displayVoice);
}

/**
 * Builds LLM system prompt rules enforcing that all on-screen text and narration scripts
 * are written in the user's selected video language.
 */
export function buildLanguageSystemSection(language?: string): string {
  const normalized = normalizeVideoLanguage(language);
  if (normalized === DEFAULT_VIDEO_LANGUAGE) {
    return '';
  }
  return [
    '',
    `## VIDEO LANGUAGE REQUIREMENT: ${normalized}`,
    `CRITICAL LANGUAGE RULE: This video's selected language is **${normalized}**.`,
    `- ALL visible on-screen animation text (titles, subtitles, headings, scene captions, character dialogue speech bubbles, lower-thirds, KPI labels, chart axis/legend labels, badges, and callouts) MUST be written naturally in **${normalized}** (using its proper native script), even if the user prompt is in English.`,
    `- ALL spoken "narrations" script strings MUST also be written naturally in **${normalized}** so voiceover and on-screen text match seamlessly.`,
    `- Keep TypeScript identifiers, React component/prop names, file paths, import paths, CSS properties, and JSON keys in valid ASCII English.`,
  ].join('\n');
}

/**
 * Builds a concise per-turn reminder attached alongside the user prompt when a non-English
 * video language is chosen.
 */
export function buildLanguageUserPromptReminder(language?: string): string {
  const normalized = normalizeVideoLanguage(language);
  if (normalized === DEFAULT_VIDEO_LANGUAGE) {
    return '';
  }
  return [
    '',
    `[VIDEO LANGUAGE: ${normalized}]`,
    `Write all visible on-screen text and any narration/dialogue lines strictly in ${normalized}.`,
  ].join('\n');
}
