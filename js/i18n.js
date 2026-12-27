/* Shagar Tree Co. — Arabic (ar) storefront translation layer.
   English is the source language and the default. Choosing Arabic saves the
   preference (localStorage + cookie), sets <html lang="ar" dir="rtl">, and
   translates the rendered page through the dictionary below plus a
   MutationObserver that catches anything the storefront scripts draw later.
   app.js uses SHAGAR_I18N.t()/te() for sentences with numbers or names in
   them. Long editorial copy (product descriptions, guide articles) stays in
   English. */
(function () {
  'use strict';

  const STORAGE_KEY = 'shagar_lang';

  function readLang() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === 'ar' || v === 'en') return v;
    } catch (err) { /* storage blocked */ }
    const m = new RegExp('(?:^|; )' + STORAGE_KEY + '=([^;]*)').exec(document.cookie || '');
    return m && m[1] === 'ar' ? 'ar' : 'en';
  }

  function writeLang(value) {
    let ok = false;
    try { localStorage.setItem(STORAGE_KEY, value); ok = true; } catch (err) { /* storage blocked */ }
    try {
      document.cookie = STORAGE_KEY + '=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax';
      ok = true;
    } catch (err) { /* cookies blocked */ }
    return ok;
  }

  const lang = readLang();

  /* English → Arabic. Keys are matched against trimmed text nodes and the
     placeholder / aria-label / title / alt attributes. Templates use {name}. */
  const AR = {
    /* ---- Chrome: title, announcement, header, nav ---- */
    'Shagar Tree Co. — Thoughtful trees for every kind of yard': 'Shagar Tree Co. — أشجار مدروسة لكل نوع من الأفنية',
    'Skip to content': 'تخطَّ إلى المحتوى',
    'Winter planting event:': 'عروض موسم الزراعة الشتوي:',
    'with code': 'باستخدام الكود',
    'Shagar Tree Co. home': 'الصفحة الرئيسية لـ Shagar Tree Co.',
    'Primary': 'التنقل الرئيسي',
    'Shop trees': 'تسوّق الأشجار',
    'Categories': 'الفئات',
    'Plant matchmaker': 'مطابق النباتات',
    'Field notes': 'دفتر الحقل',
    'Help': 'مساعدة',
    'Search trees and guides': 'ابحث في الأشجار والأدلة',
    'View saved trees': 'عرض الأشجار المحفوظة',
    'Open shopping cart': 'فتح سلة التسوق',
    'Cart': 'السلة',
    'Open menu': 'فتح القائمة',
    'Sign in': 'تسجيل الدخول',

    /* ---- Hero ---- */
    'Nursery-grown · Hand-inspected · Rooted since 2009': 'من مشتلنا · مفحوصة يدويًا · خبرة منذ 2009',
    'The right tree': 'الشجرة المناسبة',
    'changes everything.': 'تغيّر كل شيء.',
    'From living privacy fences to lemons you pick yourself — meet 22 nursery-grown trees and plants matched to your climate, your space, and your vision.': 'من أسوار الخصوصية الحيّة إلى الليمون الذي تقطفه بنفسك — تعرّف على 22 شجرة ونبتة من مشتلنا تناسب مناخك ومساحتك ورؤيتك.',
    'Shop all trees': 'تسوّق كل الأشجار',
    'Find my match': 'اعثر على نبتتي المناسبة',
    'What’s your growing zone?': 'ما هي منطقة زراعتك؟',
    'Choose your growing zone': 'اختر منطقة الزراعة',
    'Zone 3 · Cold hardy': 'المنطقة 3 · تتحمل البرودة',
    'Zone 4 · Cold hardy': 'المنطقة 4 · تتحمل البرودة',
    'Zone 5 · Cool temperate': 'المنطقة 5 · معتدلة باردة',
    'Zone 6 · Cool temperate': 'المنطقة 6 · معتدلة باردة',
    'Zone 7 · Mild winters': 'المنطقة 7 · شتاء معتدل',
    'Zone 8 · Mild winters': 'المنطقة 8 · شتاء معتدل',
    'Zone 9 · Warm winters': 'المنطقة 9 · شتاء دافئ',
    'Zone 10 · Frost-light': 'المنطقة 10 · صقيع خفيف',
    'Zone 11 · Frost-free': 'المنطقة 11 · بلا صقيع',
    'Growing indoors': 'الزراعة داخل المنزل',
    'Show my trees': 'اعرض أشجاري',
    '/5 from': ' من أصل 5 ·',
    'gardeners': 'بستاني',
    'Grown for real yards': 'مزروعة لأجل حدائق حقيقية',
    'Most loved for privacy': 'الأكثر طلبًا للخصوصية',
    'From': 'يبدأ من',
    'Living fences': 'أسوار حيّة',
    'Home orchards': 'بساتين منزلية',
    'Fall color': 'ألوان الخريف',
    'Pollinator gardens': 'حدائق الملقّحات',
    'Small-space trees': 'أشجار للمساحات الصغيرة',
    'Shade makers': 'صانعات الظل',
    'Indoor jungles': 'غابات داخلية',

    /* ---- Categories section ---- */
    'Shop by type': 'تسوّق حسب النوع',
    'Find your kind of': 'اعثر على نوعك المفضّل من',
    'green.': 'الخضرة.',
    'Eight carefully curated collections, one shared standard: healthy roots, honest advice, and trees that thrive where you plant them.': 'ثماني مجموعات منتقاة بعناية، ومعيار واحد مشترك: جذور صحية، ونصيحة صادقة، وأشجار تزدهر حيث تزرعها.',
    'Browse all 22 varieties': 'تصفّح جميع الأصناف الـ 22',

    /* ---- Shop section ---- */
    'The nursery': 'المشتل',
    'Trees with a place in': 'أشجار لها مكان في',
    'your story.': 'قصتك.',
    'Filter by light, zone, or what you need the plant to do. Every tree ships with a planting guide and our 1-year Arrive Alive Guarantee.': 'صفِّ حسب الإضاءة أو المنطقة أو المهمة التي تريدها من النبتة. كل شجرة تُشحن مع دليل زراعة وضمان الوصول حيًا لمدة عام.',
    'Not sure? Try the matchmaker': 'لست متأكدًا؟ جرّب مطابق النباتات',
    'Search trees': 'ابحث في الأشجار',
    'Search trees, needs, or botanical names…': 'ابحث عن أشجار أو احتياجات أو أسماء نباتية…',
    'Clear search': 'مسح البحث',
    'Sort trees': 'ترتيب الأشجار',
    'Sort: Featured': 'ترتيب: المميزة',
    'Price: Low to high': 'السعر: من الأقل إلى الأعلى',
    'Price: High to low': 'السعر: من الأعلى إلى الأقل',
    'Top rated': 'الأعلى تقييمًا',
    'Name: A–Z': 'الاسم: أ–ي',
    'Browse by category': 'تصفّح حسب الفئة',
    'Filter trees': 'تصفية الأشجار',
    'Filter by light': 'تصفية حسب الإضاءة',
    'Any light': 'أي إضاءة',
    'Full sun': 'شمس كاملة',
    'Part shade': 'ظل جزئي',
    'Shade': 'ظل',
    'Indoor light': 'إضاءة داخلية',
    'Indoor': 'داخلي',
    'Filter by growing zone': 'تصفية حسب منطقة الزراعة',
    'Any zone': 'أي منطقة',
    'Zone 3': 'المنطقة 3',
    'Zone 4': 'المنطقة 4',
    'Zone 5': 'المنطقة 5',
    'Zone 6': 'المنطقة 6',
    'Zone 7': 'المنطقة 7',
    'Zone 8': 'المنطقة 8',
    'Zone 9': 'المنطقة 9',
    'Zone 10': 'المنطقة 10',
    'Zone 11': 'المنطقة 11',
    'Grown indoors': 'يُزرع داخل المنزل',
    'Filter by purpose': 'تصفية حسب الغرض',
    'Any purpose': 'أي غرض',
    'Privacy screen': 'حاجب خصوصية',
    'Shade & fall color': 'ظل وألوان خريفية',
    'Color & blooms': 'ألوان وأزهار',
    'Edible fruit': 'فاكهة صالحة للأكل',
    'Pollinator favorite': 'مفضّل الملقّحات',
    'Low water': 'ماء قليل',
    'Small spaces': 'مساحات صغيرة',
    'Indoor plant': 'نبتة داخلية',
    'Privacy': 'خصوصية',
    'Deer resistant': 'مقاومة للغزلان',
    'Reset all': 'إعادة تعيين الكل',
    'No trees match that combination — yet.': 'لا توجد أشجار تطابق هذا المزيج — حتى الآن.',
    'Try widening your zone or light filter, or clear everything and start fresh.': 'جرّب توسيع نطاق المنطقة أو الإضاءة، أو امسح كل شيء وابدأ من جديد.',
    'Clear all filters': 'مسح كل الفلاتر',
    'Show more trees': 'عرض المزيد من الأشجار',
    'All trees': 'كل الأشجار',

    /* ---- Privacy / bundle section ---- */
    'The living fence edit': 'مجموعة السور الحيّ',
    'Privacy, planted once.': 'خصوصية تُزرع مرة واحدة.',
    'Enjoyed for decades.': 'وتُستمتع بها لعقود.',
    'Meet the 12-tree Green Giant row — our most-loved bundle for turning an open yard into a private retreat. Plant them 5–6 feet apart and let them grow into a lush, evergreen wall that shrugs off wind, heat, and nosy neighbors.': 'تعرّف على صف Green Giant المكوّن من 12 شجرة — مجموعتنا الأكثر حبًا لتحويل الفناء المفتوح إلى ملاذ خاص. ازرعها على مسافة 5–6 أقدام واتركها تنمو جدارًا أخضر كثيفًا يتحدّى الرياح والحرارة والفضوليين من الجيران.',
    'Screens a typical yard in 2–3 growing seasons': 'تحجب فناءً نموذجيًا خلال 2–3 مواسم نمو',
    'Evergreen color, year after year': 'لون أخضر دائم، عامًا بعد عام',
    'Deer-resistant and remarkably low-fuss': 'مقاومة للغزلان وسهلة العناية بشكل ملحوظ',
    'The 12-tree bundle': 'مجموعة الـ 12 شجرة',
    'Add bundle to cart': 'أضف المجموعة إلى السلة',
    'Or browse all evergreens': 'أو تصفّح كل الأشجار دائمة الخضرة',
    'Most popular bundle': 'المجموعة الأكثر شعبية',
    'Planting plan': 'خطة الزراعة',
    '5–6 ft': '5–6 أقدام',
    'apart': 'المسافة بينها',
    '40–60 ft': '40–60 قدمًا',
    'at maturity': 'عند النضج',
    'Zones 5–8': 'المناطق 5–8',
    'hardy': 'تتحمل',

    /* ---- Matchmaker section ---- */
    'Not sure what to plant?': 'لست متأكدًا ماذا تزرع؟',
    'Start here.': 'ابدأ من هنا.',
    'Tell us about your spot and what you want it to do. In four quick questions, we will narrow 22 trees down to your best three — no plant-parent guesswork.': 'أخبرنا عن مكانك وما تريده منه. في أربعة أسئلة سريعة، سنختار لك أفضل ثلاث أشجار من بين 22 — بلا تخمين.',
    'No sign-up, no email needed': 'بلا تسجيل ولا بريد إلكتروني',
    'Instant, honest matches from our growers': 'ترشيحات فورية وصادقة من مزارعينا',
    'Every match links straight to care details': 'كل ترشيح مرتبط مباشرة بتفاصيل العناية',
    'Takes about 30 seconds': 'يستغرق نحو 30 ثانية',
    'How much sun does the spot get?': 'كم من الشمس يحصل عليه المكان؟',
    'A rough guess is fine — most plants forgive a little.': 'التقدير التقريبي يكفي — معظم النباتات تتسامح قليلًا.',
    '6+ hours of direct sun': '6 ساعات أو أكثر من الشمس المباشرة',
    '3–6 hours or dappled light': '3–6 ساعات أو ضوء متخلل',
    'Mostly shade': 'ظل في الغالب',
    'Less than 3 hours of sun': 'أقل من 3 ساعات من الشمس',
    'It’s indoors': 'داخل المنزل',
    'A bright window or sunny room': 'نافذة ساطعة أو غرفة مشمسة',
    'How much room do you have?': 'كم من المساحة لديك؟',
    'Think about the plant at its full-grown size.': 'فكّر في النبتة بحجمها الكامل عند النضج.',
    'A small spot': 'مساحة صغيرة',
    'Patio, balcony, or tight border': 'فناء أو شرفة أو حافة ضيقة',
    'A medium bed': 'حوض متوسط',
    'Room for a 10–20 ft tree': 'مساحة لشجرة بطول 10–20 قدمًا',
    'A big yard': 'فناء كبير',
    'Space for a 30+ ft shade tree': 'مساحة لشجرة ظل بطول 30+ قدمًا',
    'Flexible': 'مرن',
    'Show me the best options': 'أرني أفضل الخيارات',
    'What should this plant do for you?': 'ماذا يجب أن تفعل هذه النبتة من أجلك؟',
    'Pick the job that matters most.': 'اختر المهمة الأهم.',
    'Create privacy': 'توفير الخصوصية',
    'A living screen or hedge': 'حاجز حيّ أو سياج نباتي',
    'Give shade & fall color': 'توفير الظل وألوان الخريف',
    'A canopy tree for the yard': 'شجرة ظليلة للفناء',
    'Bring color & blooms': 'إضافة الألوان والأزهار',
    'Flowers, foliage, or foliage color': 'أزهار أو أوراق ملوّنة',
    'Grow something edible': 'زراعة شيء يؤكل',
    'Homegrown fruit and citrus': 'فاكهة وحمضيات منزلية',
    'Feed pollinators': 'إطعام الملقّحات',
    'Bees, butterflies, and hummingbirds': 'النحل والفراشات والطيور الطنانة',
    'Keep it low-effort': 'أقل جهد ممكن',
    'Tough, drought-tolerant, simple': 'قوية تتحمل الجفاف وسهلة',
    'Where will it grow?': 'أين ستنمو؟',
    'Growing zones are based on your coldest winter. Not sure? Pick the closest.': 'تعتمد مناطق الزراعة على أبرد شتاء في منطقتك. لست متأكدًا؟ اختر الأقرب.',
    'Cold winters': 'شتاء بارد',
    'Zones 3–4 · Northern plains & mountains': 'المناطق 3–4 · السهول الشمالية والجبال',
    'Cool to mild': 'من البارد إلى المعتدل',
    'Zones 5–6 · Northeast & Midwest': 'المناطق 5–6 · الشمال الشرقي والغرب الأوسط',
    'Mild winters': 'شتاء معتدل',
    'Zones 7–8 · Mid-Atlantic & Pacific NW': 'المناطق 7–8 · وسط الأطلسي وشمال غرب المحيط الهادئ',
    'Warm to frost-free': 'من الدافئ إلى الخالي من الصقيع',
    'Zones 9–11 · South & coasts': 'المناطق 9–11 · الجنوب والسواحل',
    'Indoors year-round': 'داخل المنزل طوال العام',
    'Houseplants and tropical pots': 'نباتات منزلية وأصص استوائية',
    'Matchmaker progress': 'تقدم مطابق النباتات',
    'Best match': 'الأنسب',
    'Great fit': 'مناسبة جدًا',
    'Also worth a look': 'تستحق النظر أيضًا',
    'Dense, fast-growing privacy': 'خصوصية كثيفة سريعة النمو',
    'Shade + seasonal color': 'ظل وألوان موسمية',
    'Standout color & blooms': 'ألوان وأزهار لافتة',
    'Homegrown fruit for you': 'فاكهة منزلية لك',
    'A pollinator magnet': 'مغناطيس للملقّحات',
    'Low-water, easy care': 'ماء قليل وعناية سهلة',
    'made for indoor light': 'مناسبة للإضاءة الداخلية',
    'fits a {space} space': 'يناسب مساحة {space}',
    'small': 'صغيرة',
    'medium': 'متوسطة',
    'large': 'كبيرة',
    'Your matches': 'ترشيحاتك',
    'Three trees that fit your spot.': 'ثلاث أشجار تناسب مكانك.',
    'Matched on your light, space, zone, and what you need the plant to do.': 'تمت المطابقة حسب الإضاءة والمساحة والمنطقة والمهمة المطلوبة.',
    'View': 'عرض',
    'Start over': 'ابدأ من جديد',
    'Let’s try that again': 'لنجرّب مرة أخرى',
    'We couldn’t find a match for that combination. Restart and pick a different spot.': 'لم نجد تطابقًا لهذا المزيج. أعد البدء واختر مكانًا مختلفًا.',
    'Question {a} of {b}': 'السؤال {a} من {b}',
    'Back': 'رجوع',
    'Last one — results next': 'السؤال الأخير — النتائج بعدها',
    'Pick the closest option': 'اختر الخيار الأقرب',
    'Browse all {n} trees': 'تصفّح كل الأشجار الـ {n}',

    /* ---- Field notes ---- */
    'A little knowledge.': 'قليل من المعرفة.',
    'A lot of thriving trees.': 'وكثير من الأشجار المزدهرة.',
    'Practical guides from our growers — written for real yards, real weather, and real weekends. Settle in and grow your confidence.': 'أدلة عملية من مزارعينا — مكتوبة لأفنية حقيقية وطقس حقيقي وعطلات حقيقية. استرخِ وزد ثقتك.',
    'Get monthly growing notes': 'احصل على نصائح الزراعة الشهرية',
    'Filter field notes': 'تصفية دفتر الحقل',
    'All': 'الكل',
    'Choosing': 'الاختيار',
    'Planting & Care': 'الزراعة والعناية',
    'Design': 'التصميم',
    'Seasonal': 'موسمي',
    'By the Shagar growers': 'بقلم مزارعي Shagar',
    'By the Shagar growing team': 'بقلم فريق الزراعة في Shagar',
    'Read guide': 'اقرأ الدليل',
    'The takeaway': 'الخلاصة',
    'Shop the trees in this guide': 'تسوّق الأشجار الواردة في هذا الدليل',
    '8 min read': 'قراءة 8 دقائق',
    '7 min read': 'قراءة 7 دقائق',
    '6 min read': 'قراءة 6 دقائق',
    '5 min read': 'قراءة 5 دقائق',
    'How to choose the right tree for your yard': 'كيف تختار الشجرة المناسبة لفنائك',
    'A practical, no-jargon guide to matching a tree to your light, space, soil, and the way you actually want to live outside.': 'دليل عملي بلا مصطلحات معقدة لمطابقة الشجرة مع الإضاءة والمساحة والتربة وطريقة عيشك في الخارج.',
    'Planting day: give your tree its best start': 'يوم الزراعة: امنح شجرتك أفضل بداية',
    'A step-by-step walk through planting a container-grown tree so its roots settle in fast and it thrives from day one.': 'جولة خطوة بخطوة لزراعة شجرة من الأصيص حتى تستقر جذورها بسرعة وتزدهر من اليوم الأول.',
    'USDA hardiness zones, explained simply': 'مناطق الصلابة الزراعية USDA ببساطة',
    'What growing zones really mean, how to find yours, and how to read a plant tag without second-guessing.': 'ما تعنيه مناطق الزراعة فعلًا، وكيف تعرف منطقتك، وكيف تقرأ بطاقة النبتة بثقة.',
    'The living fence: privacy that looks grown, not installed': 'السور الحيّ: خصوصية تبدو طبيعية لا مصطنعة',
    'How to plan, space, and plant an evergreen screen that blocks the neighbors and looks like it has always been there.': 'كيف تخطط وتوزّع وتزرع حاجزًا دائم الخضرة يحجب الجيران ويبدو كأنه كان موجودًا دائمًا.',
    'A year in the garden: seasonal tree care calendar': 'عام في الحديقة: تقويم العناية بالأشجار موسمًا بموسم',
    'A month-by-month look at what trees need through spring, summer, fall, and winter.': 'نظرة شهرًا بشهر على ما تحتاجه الأشجار في الربيع والصيف والخريف والشتاء.',
    'Deer-resistant trees that actually look good': 'أشجار مقاومة للغزلان وجميلة فعلًا',
    'Which trees deer usually leave alone, and simple tricks that protect the ones they do not.': 'أي الأشجار تتركها الغزلان عادة، وحيل بسيطة تحمي ما لا تتركه.',
    'Watering young trees: the first two years matter most': 'ري الأشجار الصغيرة: العامان الأولان هما الأهم',
    'Deep, slow watering beats frequent sprinkles. Here is how much water a young tree really needs.': 'الري العميق البطيء أفضل من الرش المتكرر. إليك كمية الماء التي تحتاجها الشجرة الصغيرة فعلًا.',
    'Small-space trees: big impact on patios and balconies': 'أشجار المساحات الصغيرة: أثر كبير على الأفنية والشرفات',
    'Compact trees and container-friendly picks that deliver shade, fruit, and color without a big yard.': 'أشجار مدمجة وخيارات مناسبة للأصص تمنحك الظل والفاكهة والألوان بلا فناء كبير.',

    /* ---- Seasonal care ---- */
    'Seasonal care': 'العناية الموسمية',
    'Care that keeps on': 'عناية تستمر في',
    'giving.': 'العطاء.',
    'A short seasonal checklist is the easiest upgrade your trees will get all year. Choose a season, then tap off each task as you finish it.': 'قائمة موسمية قصيرة هي أسهل تحسين ستحصل عليه أشجارك طوال العام. اختر موسمًا، ثم علّم كل مهمة عند إنجازها.',
    'Choose a season': 'اختر موسمًا',
    'Spring': 'الربيع',
    'Summer': 'الصيف',
    'Fall': 'الخريف',
    'Winter': 'الشتاء',
    'March – May': 'مارس – مايو',
    'June – August': 'يونيو – أغسطس',
    'September – November': 'سبتمبر – نوفمبر',
    'December – February': 'ديسمبر – فبراير',
    'Wake up and mulch': 'استيقظ وأضف الملش',
    'Prune before buds break, refresh mulch, and plant early so roots settle before summer heat.': 'قلّم قبل تفتح البراعم، وجدّد الملش، وازرع مبكرًا لتستقر الجذور قبل حرارة الصيف.',
    'Prune dead or crossing branches before buds open': 'قلّم الأفرع الميتة أو المتقاطعة قبل تفتح البراعم',
    'Wait for new growth before the first light feeding': 'انتظر النمو الجديد قبل أول تسميد خفيف',
    'Refresh mulch to 2–3 inches, clear of the trunk': 'جدّد الملش بسماكة 2–3 بوصات بعيدًا عن الجذع',
    'Plant early — roots settle before summer heat': 'ازرع مبكرًا — تستقر الجذور قبل حرارة الصيف',
    'Inspect emerging leaves weekly for pests': 'افحص الأوراق الناشئة أسبوعيًا بحثًا عن الآفات',
    'Hold off on heavy pruning for spring bloomers like Kwanzan Cherry until right after they flower.': 'أجّل التقليم الجائر للأزهار الربيعية مثل كرز Kwanzan حتى ما بعد الإزهار مباشرة.',
    'Water smart, not often': 'اروِ بذكاء لا بكثرة',
    'Deep soaks beat daily sprinkles. Keep roots cool with mulch and watch container trees closely.': 'الري العميق أفضل من الرش اليومي. أبقِ الجذور باردة بالملش وراقب أشجار الأصص عن قرب.',
    'Soak deeply once or twice a week in dry spells': 'اروِ بعمق مرة أو مرتين أسبوعيًا في فترات الجفاف',
    'Water early in the morning; keep foliage dry at night': 'اروِ في الصباح الباكر وأبقِ الأوراق جافة ليلًا',
    'Skip nitrogen fertilizer after midsummer': 'توقف عن التسميد النيتروجيني بعد منتصف الصيف',
    'Check container trees daily in heat waves': 'افحص أشجار الأصص يوميًا في موجات الحر',
    'Keep mulch topped up to cool the soil': 'حافظ على تغطية الملش لتبريد التربة',
    'A slow trickle for an hour beats a quick sprinkle every day.': 'تنقيط بطيء لمدة ساعة أفضل من رشة سريعة كل يوم.',
    'Plant now, rest easy': 'ازرع الآن واسترح',
    'Cool air and warm soil make fall the best planting window of the year for most trees.': 'الهواء البارد والتربة الدافئة يجعلان الخريف أفضل نافذة زراعة في العام لمعظم الأشجار.',
    'Plant trees and shrubs while soil is still warm': 'ازرع الأشجار والشجيرات والتربة ما زالت دافئة',
    'Stop fertilizing; keep watering evergreens deeply': 'توقف عن التسميد واستمر في ري دائمات الخضرة بعمق',
    'Rake and remove diseased fallen leaves': 'اجمع الأوراق المتساقطة المريضة وتخلّص منها',
    'Wrap young trunks against rabbits and deer': 'لفّ جذوع الأشجار الصغيرة لحمايتها من الأرانب والغزلان',
    'Water deeply before the ground freezes': 'اروِ بعمق قبل تجمد الأرض',
    'Fall is the best planting season for most trees — roots grow while the top rests.': 'الخريف أفضل موسم زراعة لمعظم الأشجار — تنمو الجذور بينما يستريح الجزء العلوي.',
    'Prune, protect, and plan': 'قلّم واحمِ وخطّط',
    'Dormant branches are easy to read. Shape shade trees now and keep indoor tropicals bright and steady.': 'الأفرع الساكنة سهلة القراءة. شكّل أشجار الظل الآن وأبقِ الاستوائية الداخلية مضيئة ومستقرة.',
    'Prune dormant shade trees while structure is visible': 'قلّم أشجار الظل الساكنة بينما هيكلها ظاهر',
    'Leave spring bloomers alone until after flowering': 'اترك الأزهار الربيعية حتى ما بعد الإزهار',
    'Brush heavy snow off evergreens gently': 'أزل الثلج الكثيف عن دائمات الخضرة بلطف',
    'Move citrus and tropicals to the brightest window': 'انقل الحمضيات والاستوائية إلى أسطع نافذة',
    'Check stakes, ties, and trunk guards': 'افحص الأوتاد والأربطة وحمايات الجذوع',
    'Slack watering for indoor citrus in winter, but never let the root ball go bone-dry.': 'خفف الري عن الحمضيات الداخلية شتاءً، لكن لا تدع كرة الجذور تجف تمامًا.',
    'Grower’s tip:': 'نصيحة المزارع:',
    'Season ready!': 'الموسم جاهز!',
    '{n} to go': 'متبقٍ {n}',
    '{done} of {total} tasks done': '{done} من {total} مهمة مكتملة',
    '{season} checklist complete — your garden thanks you': 'اكتملت قائمة {season} — حديقتك تشكرك',

    /* ---- Why / stats / testimonials ---- */
    '32k+': '+32 ألف',
    'Trees delivered & planted': 'شجرة تم توصيلها وزراعتها',
    'Average rating from': 'متوسط التقييم من',
    'reviews': 'تقييم',
    '1 year': 'سنة واحدة',
    'Arrive Alive replacement promise': 'وعد الاستبدال عند الوصول حيًا',
    'Nursery-grown varieties': 'صنفًا من مشتلنا',
    'Planted & loved': 'مزروعة ومحبوبة',
    'Grown with care.': 'نُزرع بعناية.',
    'Backed for a year.': 'ونضمنها لعام.',
    'We would rather send you one tree that thrives than five that merely survive. That is why every order is hand-inspected, packed for the journey, and guaranteed through its first year.': 'نفضّل أن نرسل لك شجرة واحدة تزدهر على خمس أشجار تكتفي بالبقاء. لهذا يُفحص كل طلب يدويًا، ويُغلّف لرحلة الشحن، ويُضمن طوال عامه الأول.',
    'Rated 5 out of 5': 'تقييم 5 من 5',
    'Our backyard went from a fishbowl to a private park. The Green Giants arrived healthy, packed beautifully, and every single one leafed out.': 'تحوّلت حديقتنا الخلفية من حوض سمك مكشوف إلى حديقة خاصة. وصلت أشجار Green Giant بصحة جيدة وتغليف رائع، وأورقت كلها دون استثناء.',
    'I ordered the Meyer Lemon on a whim. It arrived taller than expected and already had blossoms. We picked our first lemon in March.': 'طلبت شجرة Meyer Lemon بدافع الفضول. وصلت أطول مما توقعت وكانت تحمل أزهارًا. قطفت أول ليمونة في مارس.',
    'I had no idea what to plant in our shady side yard. The matchmaker suggested Bloodgood, and it is now the best-looking thing on our street.': 'لم أكن أعرف ماذا أزرع في الفناء الجانبي الظليل. اقترح عليّ المطابق Bloodgood، وهي الآن أجمل ما في شارعنا.',
    'The Arrive Alive Guarantee': 'ضمان الوصول حيًا',
    'If your tree arrives damaged or fails to thrive in its first year, we replace it — simple as that.': 'إذا وصلت شجرتك تالفة أو لم تزدهر في عامها الأول، نستبدلها — بهذه البساطة.',
    'Read the guarantee': 'اقرأ تفاصيل الضمان',

    /* ---- FAQ ---- */
    'Good to know': 'معلومات مفيدة',
    'Questions,': 'أسئلة،',
    'answered.': 'وأجوبة.',
    'Everything you might want to know before a living, breathing tree arrives at your door. Still unsure? A real plant person is an email away.': 'كل ما قد ترغب في معرفته قبل أن تصل شجرة حيّة إلى بابك. ما زلت غير متأكد؟ فريقنا على بُعد رسالة بريد إلكتروني.',
    'Still have a question?': 'ما زال لديك سؤال؟',
    'Email our plant team at': 'راسل فريق النباتات على',
    '. We reply within one business day, Monday–Saturday.': '. نرد خلال يوم عمل واحد، من الاثنين إلى السبت.',
    'How are your trees shipped?': 'كيف تُشحن أشجاركم؟',
    'Every tree is grown in our nursery, dug or potted with care, and shipped in a specially designed box that keeps the root ball secure and the canopy protected. Orders ship within 1–3 business days and typically arrive in 2–5 days. You will get a tracking link the moment your trees leave the nursery.': 'تُزرع كل شجرة في مشتلنا، وتُعدّ بعناية في الأصيص أو تُقلع بحرص، وتُشحن في صندوق مصمم خصيصًا يحفظ كرة الجذور ويحمي التاج. تُشحن الطلبات خلال 1–3 أيام عمل وتصل عادة خلال 2–5 أيام. ستصلك وصلة تتبع لحظة مغادرة أشجارك المشتل.',
    'When is the best time to plant?': 'ما هو أفضل وقت للزراعة؟',
    'Fall is ideal for most trees — the soil is still warm, the air is cool, and rainfall is more reliable. Spring is the second-best window. Container-grown trees can be planted almost any time as long as you can water them regularly and avoid planting during a heat wave or when the ground is frozen.': 'الخريف مثالي لمعظم الأشجار — فالتربة ما زالت دافئة والهواء بارد والمطر أكثر انتظامًا. الربيع ثاني أفضل نافذة. أما أشجار الأصيص فيمكن زراعتها في أي وقت تقريبًا ما دمت ترويها بانتظام وتتجنب الزراعة أثناء موجة حر أو تجمد الأرض.',
    'What does the Arrive Alive Guarantee cover?': 'ماذا يغطي ضمان الوصول حيًا؟',
    'We guarantee every tree arrives healthy and stays alive for its first full year when planted and cared for as directed. If something goes wrong, send us a photo within 7 days of delivery for transit damage, or within the first year for a tree that fails to thrive. We will replace the tree once or refund it — your choice. Full details are included with your order confirmation.': 'نضمن وصول كل شجرة بصحة جيدة وبقاءها حية طوال عامها الأول عند زراعتها والعناية بها وفق الإرشادات. إذا حدث خطأ ما، أرسل لنا صورة خلال 7 أيام من الاستلام لأضرار الشحن، أو خلال العام الأول لأي شجرة لا تزدهر. سنستبدل الشجرة مرة واحدة أو نعيد ثمنها — الخيار لك. التفاصيل الكاملة مرفقة مع تأكيد طلبك.',
    'How do I pick the right size tree?': 'كيف أختار حجم الشجرة المناسب؟',
    'Choose by the trunk and root ball, not just height. Our 3-gallon trees are usually 2–4 ft tall and establish quickly; 5- and 7-gallon trees give you a head start on privacy. For a screen, remember to plant for mature width, not nursery width — our Field Notes guide on living fences walks you through the spacing math.': 'اختر حسب الجذع وكرة الجذور لا الطول وحده. أشجار الـ 3 جالون عادة بطول 2–4 أقدام وتستقر بسرعة؛ أما 5 و7 جالون فتعطيك بداية أسرع للخصوصية. وللحاجز النباتي، تذكّر أن تزرع حسب العرض عند النضج لا عرض المشتل — ودليلنا في دفتر الحقل عن الأسوار الحيّة يشرح حسابات المسافات خطوة بخطوة.',
    'Will deer eat my trees?': 'هل تأكل الغزلان أشجاري؟',
    'Deer resistance is relative, not absolute. Nellie Stevens Holly, Phenomenal Lavender, Variegated Liriope, May Night Salvia, Japanese Maple, and Mediterranean Fan Palm are rarely browsed in most gardens. Young arborvitae may still need a simple wire guard for their first two winters if deer pressure is heavy. Our guide “Deer-resistant trees that actually look good” has the full list and protection tips.': 'مقاومة الغزلان نسبية لا مطلقة. البهشية Nellie Stevens واللافندر Phenomenal وLiriope المبرقش وسالڤيا May Night والقيقب الياباني ونخيل المروحة المتوسطي نادرًا ما تُرعى في معظم الحدائق. وقد تحتاج أشجار الثوجا الصغيرة إلى حاجز سلكي بسيط في شتائيها الأولين إذا كان ضغط الغزلان شديدًا. دليلنا “أشجار مقاومة للغزلان وجميلة فعلًا” يضم القائمة الكاملة ونصائح الحماية.',
    'Where do you ship?': 'إلى أين تشحنون؟',
    'We currently ship live plants to the contiguous United States. Some citrus and tropicals have state restrictions that are noted at checkout. We do not ship to Alaska or Hawaii because of transit time and agricultural regulations.': 'نشحن حاليًا النباتات الحية إلى الولايات المتحدة المتصلة. لبعض الحمضيات والنباتات الاستوائية قيود في بعض الولايات تُذكر عند الدفع. لا نشحن إلى ألاسكا أو هاواي بسبب مدة الشحن واللوائح الزراعية.',
    'Can you help me choose the right tree?': 'هل يمكنكم مساعدتي في اختيار الشجرة المناسبة؟',
    'Of course. Try the Plant Matchmaker above for an instant shortlist, or email hello@shagar.garden with a photo of your spot, your zone, and how much sun it gets. A real member of our plant team will reply within one business day.': 'بالطبع. جرّب مطابق النباتات أعلاه للحصول على قائمة فورية، أو راسل hello@shagar.garden مع صورة لمكانك ومنطقتك وكمية الشمس التي تصله. سيرد عليك أحد أعضاء فريق النباتات خلال يوم عمل واحد.',
    'What if I need to change or cancel my order?': 'ماذا لو احتجت إلى تعديل طلبي أو إلغائه؟',
    'Email us within 24 hours of ordering (or before you receive a tracking number) and we will happily adjust or cancel your order. Once a tree is on the truck, we cannot reroute living plants, but we will help however we can.': 'راسلنا خلال 24 ساعة من الطلب (أو قبل استلام رقم التتبع) وسنعدّل طلبك أو نلغيه بكل سرور. بعد أن تصبح الشجرة على الشاحنة لا يمكننا تغيير مسار النباتات الحية، لكننا سنساعد بأي طريقة ممكنة.',

    /* ---- Newsletter ---- */
    'The growing notes': 'نصائح الزراعة',
    'Good things come to those who': 'الأشياء الجميلة تأتي لمن',
    'grow.': 'يزرعون.',
    'One thoughtful email a month: what to plant now, what to prune, and first dibs on seasonal favorites. No spam, ever.': 'رسالة واحدة مدروسة شهريًا: ماذا تزرع الآن، وماذا تقلّم، وأولوية في مفضلات الموسم. بلا إزعاج، دائمًا.',
    'Email address': 'البريد الإلكتروني',
    'Join the list': 'انضم إلى القائمة',
    'Join 18,000 gardeners. Unsubscribe anytime with one click.': 'انضم إلى 18,000 بستاني. إلغاء الاشتراك بنقرة واحدة في أي وقت.',
    'You’re on the list!': 'أنت الآن في القائمة!',
    'Welcome aboard — your first growing notes will land at': 'أهلًا بك — ستصل أول نصائح الزراعة إلى',
    'next month. (Demo: no email was actually sent.)': 'الشهر المقبل. (عرض تجريبي: لم يُرسل أي بريد فعليًا.)',
    'You’re subscribed to the growing notes': 'تم اشتراكك في نصائح الزراعة',

    /* ---- Footer ---- */
    'Thoughtful trees for every kind of yard. Grown with patience, shipped with care, and backed by people who actually dig in the dirt.': 'أشجار مدروسة لكل نوع من الأفنية. تُزرع بالصبر، وتُشحن بعناية، ويدعمها أشخاص يعملون في التراب فعلًا.',
    '1-year Arrive Alive Guarantee': 'ضمان الوصول حيًا لمدة عام',
    'Learn & grow': 'تعلّم وازرع',
    'Seasonal care calendar': 'تقويم العناية الموسمية',
    'How to choose a tree': 'كيف تختار شجرة',
    'Hardiness zones, explained': 'شرح مناطق الصلابة',
    'Shipping & delivery': 'الشحن والتوصيل',
    'Arrive Alive Guarantee': 'ضمان الوصول حيًا',
    'Changes & cancellations': 'التعديلات والإلغاءات',
    'Plant advice': 'استشارة نباتية',
    'Contact us': 'اتصل بنا',
    '© 2026 Shagar Tree Co. A demo storefront made for plant people. No real orders are processed.': '© 2026 Shagar Tree Co. متجر تجريبي صُنع لمحبي النباتات. لا تُنفَّذ طلبات حقيقية.',
    'Accepted payment methods': 'طرق الدفع المقبولة',

    /* ---- Mobile nav ---- */
    'Site menu': 'قائمة الموقع',
    'Close menu': 'إغلاق القائمة',
    'Mobile navigation': 'التنقل للجوال',
    '22 nursery-grown varieties': '22 صنفًا من مشتلنا',
    'Find your kind of green': 'اعثر على نوعك من الخضرة',
    'Your best three trees in 30 seconds': 'أفضل ثلاث أشجار خلال 30 ثانية',
    'Guides for real yards': 'أدلة لأفنية حقيقية',
    'A year-round checklist': 'قائمة على مدار العام',
    'Help & FAQs': 'المساعدة والأسئلة الشائعة',
    'Shipping, guarantee, and more': 'الشحن والضمان والمزيد',
    'Need a hand choosing?': 'تحتاج مساعدة في الاختيار؟',

    /* ---- Cart, search, quick view, wishlist ---- */
    'Your order': 'طلبك',
    'Your cart': 'سلة التسوق',
    'Close cart': 'إغلاق السلة',
    'Your cart is feeling light': 'سلتك خفيفة الآن',
    'Add a tree or two — future shade, privacy, and fresh lemons start here.': 'أضف شجرة أو اثنتين — الظل والخصوصية والليمون الطازج تبدأ من هنا.',
    'Browse the nursery': 'تصفّح المشتل',
    'Subtotal': 'المجموع الفرعي',
    'Shipping': 'الشحن',
    'Total': 'الإجمالي',
    'Free': 'مجاني',
    'Qty': 'الكمية',
    'Remove': 'إزالة',
    'Save': 'حفظ',
    'Saved': 'محفوظ',
    'Quick view': 'نظرة سريعة',
    'Details': 'التفاصيل',
    'Choose a size': 'اختر الحجم',
    'Mature height': 'الارتفاع عند النضج',
    'Mature width': 'العرض عند النضج',
    'Growth rate': 'معدل النمو',
    'Light': 'الإضاءة',
    'Hardy zones': 'مناطق الصلابة',
    'Water': 'الري',
    'Deer': 'الغزلان',
    'Care': 'العناية',
    'Decrease quantity': 'إنقاص الكمية',
    'Increase quantity': 'زيادة الكمية',
    'Ships in 1–3 business days': 'يُشحن خلال 1–3 أيام عمل',
    'Nursery-grown, hand-inspected': 'من مشتلنا، مفحوص يدويًا',
    '1-year guarantee': 'ضمان لمدة عام',
    'Nothing saved yet': 'لا شيء محفوظ بعد',
    'Tap the heart on any tree to keep it here while you make up your mind.': 'اضغط على القلب في أي شجرة لحفظها هنا ريثما تقرر.',
    'Saved for later': 'محفوظ لوقت لاحق',
    'Your wishlist': 'قائمة أمنياتك',
    'Search Shagar Tree Co.': 'البحث في Shagar Tree Co.',
    'Search trees, needs, or guides…': 'ابحث عن أشجار أو احتياجات أو أدلة…',
    'Close search': 'إغلاق البحث',
    'Popular right now': 'الأكثر شيوعًا الآن',
    'Privacy screens': 'حواجز الخصوصية',
    'Fruit trees': 'أشجار فاكهة',
    'Pollinators': 'الملقّحات',
    'Houseplants': 'نباتات منزلية',
    'Or jump straight to a need': 'أو انتقل مباشرة إلى حاجة',
    'Try “privacy”, “lemon”, “lavender”, “hydrangea”, “shade”, or “indoor”.': 'جرّب “privacy” أو “lemon” أو “lavender” أو “hydrangea” أو “shade” أو “indoor”.',
    'Trees & plants': 'الأشجار والنباتات',
    'Close tree details': 'إغلاق تفاصيل الشجرة',
    'Close guide': 'إغلاق الدليل',
    'Close saved trees': 'إغلاق الأشجار المحفوظة',
    'Close checkout': 'إغلاق الدفع',

    /* ---- Checkout ---- */
    'Secure checkout': 'دفع آمن',
    'Almost': 'أوشكت',
    'rooted.': 'على التجذّر.',
    'Enter your delivery details below. This is a demo storefront — no payment is collected and no order ships.': 'أدخل تفاصيل التوصيل أدناه. هذا متجر تجريبي — لا يُستلم أي دفع ولا يُشحن أي طلب.',
    '1 · Contact': '1 · التواصل',
    '2 · Shipping address': '2 · عنوان الشحن',
    '3 · Delivery': '3 · التوصيل',
    'First name': 'الاسم الأول',
    'Last name': 'اسم العائلة',
    'Street address': 'عنوان الشارع',
    'City': 'المدينة',
    'Governorate': 'المحافظة',
    'Select governorate': 'اختر المحافظة',
    'Alexandria': 'الإسكندرية',
    'Aswan': 'أسوان',
    'Asyut': 'أسيوط',
    'Beheira': 'البحيرة',
    'Beni Suef': 'بني سويف',
    'Cairo': 'القاهرة',
    'Dakahlia': 'الدقهلية',
    'Damietta': 'دمياط',
    'Faiyum': 'الفيوم',
    'Gharbia': 'الغربية',
    'Giza': 'الجيزة',
    'Ismailia': 'الإسماعيلية',
    'Kafr El Sheikh': 'كفر الشيخ',
    'Luxor': 'الأقصر',
    'Matrouh': 'مطروح',
    'Minya': 'المنيا',
    'Monufia': 'المنوفية',
    'New Valley': 'الوادي الجديد',
    'North Sinai': 'شمال سيناء',
    'Port Said': 'بور سعيد',
    'Qalyubia': 'القليوبية',
    'Qena': 'قنا',
    'Red Sea': 'البحر الأحمر',
    'Sharqia': 'الشرقية',
    'Sohag': 'سوهاج',
    'South Sinai': 'جنوب سيناء',
    'Suez': 'السويس',
    'Phone': 'الهاتف',
    '(optional)': '(اختياري)',
    'Standard delivery': 'توصيل عادي',
    'Arrives in 3–6 business days · hand-inspected': 'يصل خلال 3–6 أيام عمل · مفحوص يدويًا',
    'Priority delivery': 'توصيل سريع',
    'Arrives in 1–2 business days': 'يصل خلال 1–2 يوم عمل',
    'No card details are requested and no payment is taken. A real order would be covered by our 1-year Arrive Alive Guarantee.': 'لا نطلب بيانات البطاقة ولا نستلم أي دفع. الطلب الحقيقي يشمله ضمان الوصول حيًا لمدة عام.',
    'Place demo order ·': 'إتمام الطلب التجريبي ·',
    'Order summary': 'ملخص الطلب',
    'Standard': 'عادي',
    'Priority': 'سريع',
    '1–2 business days': '1–2 يوم عمل',
    '3–6 business days': '3–6 أيام عمل',
    'Thanks!': 'شكرًا!',
    'Thanks, {name}!': 'شكرًا، {name}!',
    'A confirmation was sent to {email}. Your {n} plants will be hand-inspected and shipped within 1–3 business days.': 'أُرسل تأكيد إلى {email}. ستُفحص {n} نباتات يدويًا وتُشحن خلال 1–3 أيام عمل.',
    'A confirmation was sent to {email}. Your {n} plant will be hand-inspected and shipped within 1–3 business days.': 'أُرسل تأكيد إلى {email}. ستُفحص النبتة يدويًا وتُشحن خلال 1–3 أيام عمل.',
    'Order number': 'رقم الطلب',
    'Delivery': 'التوصيل',
    'Items': 'المنتجات',
    'Total (demo)': 'الإجمالي (تجريبي)',
    'Keep exploring': 'واصل الاستكشاف',
    'How the guarantee works': 'كيف يعمل الضمان',
    'This was a demo order — no payment was collected and nothing will ship.': 'كان هذا طلبًا تجريبيًا — لم يُستلم أي دفع ولن يُشحن أي شيء.',

    /* ---- Customer account & auth ---- */
    'Sign in to view your account': 'تسجيل الدخول لعرض حسابك',
    'Create account': 'إنشاء حساب',
    'Sign out': 'تسجيل الخروج',
    'My account': 'حسابي',
    'Close sign in': 'إغلاق تسجيل الدخول',
    'Close account': 'إغلاق الحساب',
    'Welcome back': 'أهلًا بعودتك',
    'Sign in to your Shagar account to see your orders and check out faster.': 'سجّل الدخول إلى حسابك في Shagar لعرض طلباتك وإتمام الشراء بشكل أسرع.',
    'Create your account': 'أنشئ حسابك',
    'Create an account to track your orders and check out faster. It’s optional — guest checkout always works.': 'أنشئ حسابًا لتتبع طلباتك وإتمام الشراء بشكل أسرع. الأمر اختياري — الشراء كزائر متاح دائمًا.',
    'Email': 'البريد الإلكتروني',
    'Password': 'كلمة المرور',
    'At least 8 characters': '8 أحرف على الأقل',
    'New here? Create an account': 'جديد هنا؟ أنشئ حسابًا',
    'Already have an account? Sign in': 'لديك حساب بالفعل؟ سجّل الدخول',
    'Enter a valid email address.': 'أدخل بريدًا إلكترونيًا صحيحًا.',
    'Enter your password.': 'أدخل كلمة المرور.',
    'Please enter your first and last name.': 'يرجى إدخال الاسم الأول واسم العائلة.',
    'Use at least 8 characters.': 'استخدم 8 أحرف على الأقل.',
    'Could not reach the server. Please try again.': 'تعذّر الوصول إلى الخادم. حاول مرة أخرى.',
    'Welcome back, {name}!': 'أهلًا بعودتك، {name}!',
    'Welcome, {name}! Your account is ready.': 'أهلًا {name}! حسابك جاهز.',
    'You have been signed out.': 'تم تسجيل خروجك.',
    'Hi, {name}': 'مرحبًا، {name}',
    'Member since': 'عضو منذ',
    'Your orders': 'طلباتك',
    'Loading orders…': 'جارٍ تحميل الطلبات…',
    'No orders yet — they will appear here after you check out while signed in.': 'لا توجد طلبات بعد — ستظهر هنا بعد إتمام الشراء وأنت مسجّل الدخول.',
    'Could not load your orders.': 'تعذّر تحميل طلباتك.',
    '{n} item': '{n} عنصر',
    '{n} items': '{n} عناصر',
    '{n} plant': '{n} نبتة',
    '{n} plants': '{n} نباتات',
    'Remove {name} from saved trees': 'إزالة {name} من الأشجار المحفوظة',
    'Save {name} to saved trees': 'حفظ {name} في الأشجار المحفوظة',
    'Quick add {name} to cart': 'إضافة {name} سريعًا إلى السلة',
    'Remove {name} from cart': 'إزالة {name} من السلة',
    'Decrease quantity of {name}': 'إنقاص كمية {name}',
    'Increase quantity of {name}': 'زيادة كمية {name}',
    'Remove filter: {label}': 'إزالة الفلتر: {label}',
    'Search: “{query}”': 'بحث: “{query}”',
    'Copy promo code {code}': 'نسخ كود الخصم {code}',
    'Switch to Arabic': 'التبديل إلى العربية',
    'Switch to English': 'التبديل إلى الإنجليزية',

    /* ---- Dynamic storefront messages (used through SHAGAR_I18N.te) ---- */
    '{name} added to your cart': 'تمت إضافة {name} إلى سلتك',
    '{name} removed from your cart': 'تمت إزالة {name} من سلتك',
    '{name} saved for later': 'تم حفظ {name} لوقت لاحق',
    '{name} removed from saved trees': 'تمت إزالة {name} من الأشجار المحفوظة',
    'Showing {category}': 'عرض: {category}',
    'Showing plants that thrive indoors': 'عرض النباتات التي تزدهر داخل المنزل',
    'Showing plants hardy in Zone {zone}': 'عرض النباتات المتحملة للمنطقة {zone}',
    'Showing picks for “{purpose}”': 'عرض اختيارات “{purpose}”',
    'Showing {shown} of {total} trees': 'عرض {shown} من أصل {total} شجرة',
    'Showing {shown} of {total} tree': 'عرض {shown} من أصل {total} شجرة',
    'No trees match': 'لا توجد أشجار مطابقة',
    'Show more trees ({n})': 'عرض المزيد من الأشجار ({n})',
    '{n} variety': 'صنف واحد',
    '{n} varieties': '{n} صنفًا',
    '({n} reviews)': '({n} تقييم)',
    'From {price}': 'يبدأ من {price}',
    '{n} saved trees — ready when you are.': '{n} أشجار محفوظة — جاهزة متى شئت.',
    '{n} saved tree — ready when you are.': 'شجرة واحدة محفوظة — جاهزة متى شئت.',
    '{n} found': 'النتائج: {n}',
    'No matches for “{query}”': 'لا نتائج لـ “{query}”',
    'Browse all {n} trees': 'تصفّح كل الأشجار الـ {n}',
    'Add {n} more plant to unlock {p}% off. Your discount applies automatically.': 'أضف نبتة واحدة أخرى لتفعيل خصم {p}%. يُطبَّق الخصم تلقائيًا.',
    'Add {n} more plants to unlock {p}% off. Your discount applies automatically.': 'أضف {n} نباتات أخرى لتفعيل خصم {p}%. يُطبَّق الخصم تلقائيًا.',
    '{p}% off applied to {n} plants — nice work.': 'تم تطبيق خصم {p}% على {n} نباتات — عمل رائع.',
    'applied — {p}% off {m}+ plants': 'مُطبَّق — خصم {p}% على {m}+ نباتات',
    'Have a code? Try {code} for {p}% off orders of {m}+ plants.': 'لديك كود؟ جرّب {code} لخصم {p}% على الطلبات من {m}+ نباتات.',
    '{code} · {p}% off': '{code} · خصم {p}%',
    'You’ve unlocked free shipping!': 'لقد فعّلت الشحن المجاني!',
    'Every plant in this order ships free.': 'كل نبتة في هذا الطلب تُشحن مجانًا.',
    'You’re {amount} away from free shipping.': 'تبقّى {amount} للحصول على شحن مجاني.',
    'Enter a promo code first.': 'أدخل كود الخصم أولًا.',
    '{code} applied — {p}% off your order': 'تم تطبيق {code} — خصم {p}% على طلبك',
    '{code} saved — add {n} more plant to unlock {p}% off': 'تم حفظ {code} — أضف نبتة أخرى لتفعيل خصم {p}%',
    '{code} saved — add {n} more plants to unlock {p}% off': 'تم حفظ {code} — أضف {n} نباتات أخرى لتفعيل خصم {p}%',
    '“{code}” isn’t a valid code. Try {promo} for {p}% off orders of {m}+ plants.': '“{code}” ليس كودًا صحيحًا. جرّب {promo} لخصم {p}% على الطلبات من {m}+ نباتات.',
    'Promo code removed': 'تمت إزالة كود الخصم',
    'Use code {code} at checkout for {pitch}': 'استخدم الكود {code} عند الدفع للحصول على {pitch}',
    'Code {code} copied — {pitch}': 'تم نسخ الكود {code} — {pitch}',
    '{p}% off orders of {m}+ plants': 'خصم {p}% على الطلبات من {m}+ نباتات',
    'Copy promo code {code}': 'نسخ كود الخصم {code}',
    '{p}% off {m}+ plants': 'خصم {p}% على {m}+ نباتات',
    'Free shipping over {price}': 'شحن مجاني للطلبات فوق {price}',
    'The {n}-tree bundle': 'مجموعة الـ {n} شجرة',
    'Save {price}': 'وفّر {price}',
    '{n} plant in this order, each hand-inspected before it ships.': 'نبتة واحدة في هذا الطلب، تُفحص يدويًا قبل الشحن.',
    '{n} plants in this order, each hand-inspected before it ships.': '{n} نباتات في هذا الطلب، يُفحص كل منها يدويًا قبل الشحن.',
    'Order placed — your confirmation is on its way': 'تم تسجيل الطلب — التأكيد في طريقه إليك',

    /* ---- Catalog: categories ---- */
    'Evergreen Trees': 'أشجار دائمة الخضرة',
    'Privacy that stays, season after season.': 'خصوصية تدوم، موسمًا بعد موسم.',
    'Shade Trees': 'أشجار الظل',
    'Cooler summers, fiery autumn finales.': 'صيف أبرد وختام خريفي ناري.',
    'Flowering Trees': 'أشجار مزهرة',
    'A front-row seat to spring.': 'مقعد في الصف الأول للربيع.',
    'Fruit Trees': 'أشجار الفاكهة',
    'Snack-sized harvests at home.': 'حصاد بحجم الوجبة الخفيفة في المنزل.',
    'Palms & Tropicals': 'النخيل والنباتات الاستوائية',
    'Trade ordinary for resort.': 'بدّل العادي بأجواء المنتجعات.',
    'Shrubs & Hedges': 'الشجيرات والسياجات',
    'The shape of your landscape.': 'شكل حديقتك.',
    'Perennials & Grasses': 'نباتات معمرة وأعشاب',
    'Color that comes back every year.': 'ألوان تعود كل عام.',
    'Bring the outside in.': 'أدخل الخارج إلى بيتك.',

    /* ---- Catalog: products ---- */
    'Thuja Green Giant Arborvitae': 'شجرة الثوجا Green Giant',
    'Thuja Green Giant': 'ثوجا Green Giant',
    'Meyer Lemon Tree': 'شجرة الليمون Meyer',
    'Bloodgood Japanese Maple': 'القيقب الياباني Bloodgood',
    'Endless Summer Hydrangea': 'هيدرانجيا Endless Summer',
    'Phenomenal Lavender': 'لافندر Phenomenal',
    'Emerald Green Arborvitae': 'ثوجا Emerald Green',
    'Kwanzan Flowering Cherry': 'الكرز المزهر Kwanzan',
    'Washington Navel Orange': 'البرتقال Washington Navel',
    'Monstera Deliciosa': 'مونستيرا Monstera Deliciosa',
    'Chinese Pistache': 'الفستق الصيني',
    'Little Gem Southern Magnolia': 'الماغنوليا الجنوبية Little Gem',
    'American Pillar Arborvitae': 'ثوجا American Pillar',
    'Leyland Cypress': 'سرو Leyland',
    'Nellie Stevens Holly': 'البهشية Nellie Stevens',
    'Tri-Color Dappled Willow': 'صفصاف Tri-Color',
    'Variegated Liriope': 'نبات Liriope المبرقش',
    'Mediterranean Fan Palm': 'نخيل المروحة المتوسطي',
    'Areca Palm': 'نخيل Areca',
    'Thuja Junior Giant': 'ثوجا Junior Giant',
    'Spring Glory Forsythia': 'الفورسيثيا Spring Glory',
    'May Night Salvia': 'سالڤيا May Night',
    'Red Ti Plant': 'نبتة Ti الحمراء',
    'The Living Fence Bundle': 'مجموعة السور الحيّ',
    '12 × Thuja Green Giant · 3 Gal. (3–4 ft)': '12 × ثوجا Green Giant · 3 جالون (3–4 أقدام)',

    /* ---- Catalog: badges ---- */
    'Airy & bright': 'خفيفة ومشرقة',
    'Best seller': 'الأكثر مبيعًا',
    'Blooms all season': 'تزهر طوال الموسم',
    'Color all season': 'لون طوال الموسم',
    'Compact giant': 'عملاق مدمج',
    'Edging essential': 'أساسي للحواف',
    'Evergreen blooms': 'تزهر طوال العام',
    'Fall fireworks': 'ألعاب نارية خريفية',
    'Fast screen': 'حاجز سريع',
    'First sign of spring': 'أول بشائر الربيع',
    'Home harvest': 'حصاد منزلي',
    'It-plant classic': 'الكلاسيكية المحبوبة',
    'Landscape icon': 'أيقونة الحدائق',
    'Living color': 'لون حيّ',
    'Long bloomer': 'إزهار طويل',
    'Narrow privacy': 'خصوصية ضيقة',
    'Pollinator magnet': 'مغناطيس الملقّحات',
    'Spring showstopper': 'نجمة الربيع',
    'Tidy & narrow': 'أنيقة وضيقة',
    'Tough & sculptural': 'قوية ومجسمة',
    'Winter berries': 'توت الشتاء',

    /* ---- Catalog: product summaries ---- */
    'The gold standard for fast, year-round privacy — dense, glossy, and remarkably low-fuss.': 'المعيار الذهبي للخصوصية السريعة طوال العام — كثيفة ولامعة وسهلة العناية بشكل ملحوظ.',
    'A prolific, nearly thornless lemon tree that fruits indoors and out.': 'شجرة ليمون غزيرة الإنتاج شبه خالية من الأشواك، تثمر داخل المنزل وخارجه.',
    'Deep burgundy leaves all summer, then a fiery crimson finale in fall.': 'أوراق عنابية داكنة طوال الصيف، ثم خاتمة قرمزية نارية في الخريف.',
    'Big blue or pink mophead blooms from spring through fall — on both old and new wood.': 'أزهار كبيرة زرقاء أو وردية من الربيع حتى الخريف — على الأفرع القديمة والجديدة معًا.',
    'Silvery foliage and masses of fragrant violet blooms that hum with bees all summer.': 'أوراق فضية وكتل من الأزهار البنفسجية العطرة يطنّ حولها النحل طوال الصيف.',
    'A slim, tidy evergreen that makes a polished hedge without swallowing the yard.': 'شجرة دائمة الخضرة نحيلة وأنيقة تصنع سياجًا منسّقًا دون أن تبتلع الفناء.',
    'Clouds of ruffled pink blossoms turn every spring into an event.': 'غيوم من الأزهار الوردية المموّجة تجعل كل ربيع حدثًا مميزًا.',
    'Sweet, seedless oranges from your own sunny patio or backyard.': 'برتقال حلو بلا بذور من فنائك المشمس أو حديقتك الخلفية.',
    'Statement split leaves make this easy-going tropical an instant room-maker.': 'أوراق مشقوقة لافتة تجعل هذه النبتة الاستوائية الهادئة نجمة الغرفة فورًا.',
    'A tough, drought-tolerant shade tree that turns molten orange-red every autumn.': 'شجرة ظل قوية تتحمل الجفاف وتتحول إلى برتقالي محمر متوهج كل خريف.',
    'Big, creamy white flowers on a compact evergreen tree — Southern charm without the sprawl.': 'أزهار بيضاء كريمية كبيرة على شجرة دائمة الخضرة مدمجة — سحر جنوبي بلا تمدد مفرط.',
    'A columnar evergreen that delivers a tall privacy wall in a footprint under five feet wide.': 'شجرة دائمة الخضرة عمودية تمنحك حاجز خصوصية عاليًا في مساحة عرضها أقل من خمسة أقدام.',
    'The speed-demon screen for large yards that need privacy — fast.': 'الحاجز فائق السرعة للأفنية الكبيرة التي تحتاج خصوصية — وبسرعة.',
    'Glossy, spiny leaves and bright red winter berries — a stately evergreen with four-season interest.': 'أوراق لامعة شوكية وتوت أحمر زاهٍ في الشتاء — دائمة خضرة فخمة تلفت النظر في الفصول الأربعة.',
    'Mottled pink, cream, and green foliage lights up the garden from spring to frost.': 'أوراق مرقّطة بالوردي والكريمي والأخضر تضيء الحديقة من الربيع حتى الصقيع.',
    'Grass-like green and cream stripes with violet flower spikes — the hardest-working border plant.': 'أوراق شريطية خضراء وكريمية كالعشب مع سنابل زهور بنفسجية — نبتة الحواف الأكثر عطاءً.',
    'A cold-hardy, clumping palm with architectural fan fronds and a rugged, sculptural form.': 'نخلة متكتلة تتحمل البرد بأوراق مروحية هندسية وشكل قوي منحوت.',
    'Feathery, arching fronds turn any bright room or shaded patio into a holiday.': 'أوراق ريشية منحنية تحوّل أي غرفة مضيئة أو فناء مظلل إلى أجواء عطلة.',
    'All the vigor and rich color of Green Giant in a more compact, backyard-friendly form.': 'كل قوة ولون Green Giant الغني في شكل أكثر اندماجًا يناسب الأفنية.',
    'A burst of golden-yellow bloom in early spring, weeks before most plants wake up.': 'انفجار من الأزهار الصفراء الذهبية في أوائل الربيع، قبل أن تستيقظ معظم النباتات بأسابيع.',
    'Deep violet spikes that bloom for weeks and keep pollinators coming back for more.': 'سنابل بنفسجية داكنة تزهر لأسابيع وتُبقي الملقّحات تعود للمزيد.',
    'Hot pink, burgundy, and bronze foliage brings a tropical jolt indoors or to the patio.': 'أوراق وردية صارخة وعنابية وبرونزية تضفي لمسة استوائية داخل المنزل أو على الفناء.',

    /* ---- Catalog: specs ---- */
    'Bright, indirect light': 'ضوء ساطع غير مباشر',
    'Full sun to full shade': 'من الشمس الكاملة إلى الظل الكامل',
    'Full sun to part shade': 'من الشمس الكاملة إلى الظل الجزئي',
    'Part sun to dappled shade': 'شمس جزئية إلى ظل متخلل',
    'Indoors · 10–12 outside': 'داخل المنزل · 10–12 في الخارج',
    'Zones 10–11 · indoors': 'المناطق 10–11 · داخل المنزل',
    'Zones 3–8': 'المناطق 3–8',
    'Zones 4–8': 'المناطق 4–8',
    'Zones 4–9': 'المناطق 4–9',
    'Zones 5–9': 'المناطق 5–9',
    'Zones 5–10': 'المناطق 5–10',
    'Zones 6–9': 'المناطق 6–9',
    'Zones 6–10': 'المناطق 6–10',
    'Zones 7–9': 'المناطق 7–9',
    'Zones 7–11': 'المناطق 7–11',
    'Zones 8–11 · pots 4–7': 'المناطق 8–11 · في الأصص 4–7',
    'Zones 9–11 · indoors': 'المناطق 9–11 · داخل المنزل',
    'Outdoors in Zones 10–12 · indoors anywhere': 'في الخارج بالمناطق 10–12 · وداخل المنزل في أي مكان',
    'Zones 10–11 outdoors · indoors in cooler zones': 'المناطق 10–11 في الخارج · وداخل المنزل في المناطق الأبرد',
    'Zones 8–11 outdoors · 4–7 in patio pots': 'المناطق 8–11 في الخارج · 4–7 في أصص الفناء',
    'Zones 9–11 outdoors · indoors in cooler zones': 'المناطق 9–11 في الخارج · وداخل المنزل في المناطق الأبرد',
    '12–18 in': '12–18 بوصة',
    '18–24 in': '18–24 بوصة',
    '24–30 in': '24–30 بوصة',
    '24–36 in': '24–36 بوصة',
    '2–3 ft': '2–3 أقدام',
    '3–4 ft': '3–4 أقدام',
    '3–5 ft': '3–5 أقدام',
    '3–6 ft': '3–6 أقدام',
    '4–5 ft': '4–5 أقدام',
    '5–6 ft': '5–6 أقدام',
    '6–8 ft': '6–8 أقدام',
    '6–10 ft': '6–10 أقدام',
    '8–12 ft': '8–12 قدمًا',
    '10–15 ft': '10–15 قدمًا',
    '12–15 ft': '12–15 قدمًا',
    '12–20 ft': '12–20 قدمًا',
    '15–20 ft': '15–20 قدمًا',
    '15–25 ft': '15–25 قدمًا',
    '20–25 ft': '20–25 قدمًا',
    '20–30 ft': '20–30 قدمًا',
    '25–35 ft': '25–35 قدمًا',
    '3–5 ft indoors': '3–5 أقدام داخل المنزل',
    '4–6 ft indoors': '4–6 أقدام داخل المنزل',
    '6–8 ft indoors': '6–8 أقدام داخل المنزل',
    '3–6 ft indoors · 6–10 ft outdoors': '3–6 أقدام داخل المنزل · 6–10 أقدام في الخارج',
    '6–8 ft indoors · 20–30 ft outdoors': '6–8 أقدام داخل المنزل · 20–30 قدمًا في الخارج',
    '10–15 ft in ground · 5–7 ft in a pot': '10–15 قدمًا في الأرض · 5–7 أقدام في الأصيص',
    '12–20 ft in ground · 6–8 ft in a pot': '12–20 قدمًا في الأرض · 6–8 أقدام في الأصيص',
    '8–12 ft in ground · 4–6 ft in a pot': '8–12 قدمًا في الأرض · 4–6 أقدام في الأصيص',
    '1–2 ft per year': '1–2 قدم سنويًا',
    '2 ft per year': 'قدمان سنويًا',
    '2–3 ft per year': '2–3 أقدام سنويًا',
    '3–4 ft per year': '3–4 أقدام سنويًا',
    '3–5 ft per year': '3–5 أقدام سنويًا',
    '6–9 in per year': '6–9 بوصات سنويًا',
    'About 1 ft per year': 'نحو قدم واحدة سنويًا',
    'Fast, shrubby perennial': 'معمرة سريعة النمو كثيفة',
    'Fast-growing perennial': 'معمرة سريعة النمو',
    'Slow spreader': 'انتشار بطيء',
    'Every 1–2 weeks': 'كل 1–2 أسبوع',
    'Keep lightly moist': 'أبقِها رطبة قليلًا',
    'Low once established': 'قليل بعد التأسيس',
    'Low to medium': 'قليل إلى متوسط',
    'Medium': 'متوسط',
    'Medium to wet': 'متوسط إلى رطب',
    'Medium, drought tolerant': 'متوسط، يتحمل الجفاف',
    'Regular': 'بانتظام',
    'Not applicable indoors': 'لا ينطبق داخل المنزل',
    'Occasionally browsed': 'قد تُرعى أحيانًا',
    'Rarely browsed': 'نادرًا ما تُرعى',
    'Easy care': 'عناية سهلة',
    'Moderate care': 'عناية متوسطة',
    '1 Gal.': '1 جالون',
    '2 Gal.': '2 جالون',
    '3 Gal.': '3 جالون',
    '5 Gal.': '5 جالون',
    '7 Gal.': '7 جالون',
    '10 Gal.': '10 جالون',
    '6 in pot': 'أصيص 6 بوصات',
    '10 in pot': 'أصيص 10 بوصات',
    '14 in pot': 'أصيص 14 بوصة',
    '10–12 in tall': '10–12 بوصة طولًا',
    '10–14 in tall': '10–14 بوصة طولًا',
    '12–15 in tall': '12–15 بوصة طولًا',
    '14–18 in tall': '14–18 بوصة طولًا',
    '18–24 in tall': '18–24 بوصة طولًا',
    '2–3 ft tall': '2–3 أقدام طولًا',
    '3–4 ft tall': '3–4 أقدام طولًا',
    '4–5 ft tall': '4–5 أقدام طولًا',
    '5–6 ft tall': '5–6 أقدام طولًا',
    '6–7 ft tall': '6–7 أقدام طولًا',
    '8–9 ft tall': '8–9 أقدام طولًا',

    /* ---- Cart, checkout, account extras ---- */
    'Promo code': 'كود الخصم',
    'Apply': 'تطبيق',
    'Add to cart': 'أضف إلى السلة',
    'Checkout securely': 'الدفع بأمان',
    'Covered by our 1-year Arrive Alive Guarantee': 'مشمول بضمان الوصول حيًا لمدة عام',
    'The Living Fence Bundle added to your cart': 'تمت إضافة مجموعة السور الحيّ إلى سلتك',
    'Your trees are': 'أشجارك',
    'on their way.': 'في طريقها إليك.',
    'Name': 'الاسم',
    'That email or password is not correct.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'An account with this email already exists. Try signing in.': 'يوجد حساب بهذا البريد الإلكتروني بالفعل. جرّب تسجيل الدخول.',
    'Password must be at least 8 characters.': 'يجب أن تكون كلمة المرور 8 أحرف على الأقل.',
    'Password is too long.': 'كلمة المرور طويلة جدًا.',
    'Enter your first name.': 'أدخل اسمك الأول.',
    'Enter your last name.': 'أدخل اسم العائلة.',
    'Too many attempts. Please wait a few minutes and try again.': 'محاولات كثيرة جدًا. انتظر بضع دقائق ثم حاول مرة أخرى.',
    'Too many attempts. Please try again shortly.': 'محاولات كثيرة جدًا. حاول مرة أخرى بعد قليل.',
    'The field notes': 'دفتر الحقل',
    'grow': 'ازرع',
    'A practical, no-jargon guide to matching a tree to your light, space, soil, and the way you actually want to live outside.': 'دليل عملي بلا مصطلحات معقدة لمطابقة الشجرة مع الإضاءة والمساحة والتربة والطريقة التي تريد فعلًا أن تعيش بها في حديقتك.',
    'The hole, the backfill, the first soak — a clear step-by-step for planting a nursery tree the way growers do.': 'الحفرة، وردم التراب، والريّة الأولى — خطوات واضحة خطوة بخطوة لزراعة شجرة من المشتل بالطريقة التي يفعلها المزارعون.',
    'What the numbers really measure, how to read them, and how to choose trees that thrive in your corner of the map.': 'ما الذي تقيسه هذه الأرقام فعلًا، وكيف تقرأها، وكيف تختار أشجارًا تزدهر في منطقتك من الخريطة.',
    'How to choose, space, and shape an evergreen screen that feels like part of the garden — not a green wall dropped in a hurry.': 'كيف تختار حاجزًا دائم الخضرة وتوزّع مسافاته وتشكّله ليبدو جزءًا من الحديقة — لا جدارًا أخضر زُرع على عجل.',
    'A simple month-by-month rhythm for healthier trees — from spring mulching and summer deep soaks to fall planting and winter pruning.': 'إيقاع بسيط شهرًا بشهر لأشجار أكثر صحة — من تغطية التربة في الربيع والريّ العميق في الصيف إلى الزراعة في الخريف والتقليم في الشتاء.',
    'What “deer-resistant” really means, which trees earn their keep, and how to protect young plants without turning your yard into a fortress.': 'ما الذي تعنيه «مقاومة الغزلان» حقًا، وأي الأشجار تستحق مكانها، وكيف تحمي النباتات الصغيرة دون أن تحوّل حديقتك إلى حصن.',
    'How much, how often, and how to read your soil — so your new tree grows deep roots instead of depending on the sprinkler.': 'كم تسقي، وكم مرة، وكيف تقرأ تربتك — لتضرب شجرتك الجديدة جذورًا عميقة بدلًا من الاعتماد على الرشّاش.',
    'You do not need an acre. Choose the right pot and the right compact tree, and a tiny terrace can hold a living focal point.': 'لست بحاجة إلى فدان كامل. اختر الأصيص المناسب والشجرة المدمجة المناسبة، وستستطيع شرفة صغيرة أن تحتضن نقطة جذب حيّة.'
  };

  /* ---------- Lookup with light normalization (quotes, whitespace) ---------- */

  const normKey = (s) => s.replace(/\s+/g, ' ').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').trim();

  const NORM = Object.create(null);
  Object.keys(AR).forEach((k) => {
    const n = normKey(k);
    if (!(n in NORM)) NORM[n] = AR[k];
  });

  function lookup(body) {
    if (Object.prototype.hasOwnProperty.call(AR, body)) return AR[body];
    const n = normKey(body);
    if (n in NORM) return NORM[n];
    return null;
  }

  /* t('phrase') — returns the Arabic phrase when Arabic is active. */
  function t(str) {
    const s = String(str == null ? '' : str);
    if (lang !== 'ar') return s;
    const hit = lookup(s);
    return hit == null ? s : hit;
  }

  /* te('template {name}', { name: 'value' }) — t() plus {placeholder} substitution. */
  function te(template, vars) {
    const out = t(template);
    if (!vars) return out;
    return out.replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m));
  }

  /* ---------- DOM translation ---------- */

  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1 };

  function translateRaw(raw) {
    if (!raw) return raw;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    if (!m || !m[2]) return raw;
    const hit = lookup(m[2]);
    if (hit == null) return raw;
    return m[1] + hit + m[3];
  }

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const next = translateRaw(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }

  function translateAttr(el, name) {
    const raw = el.getAttribute(name);
    if (!raw) return;
    const next = translateRaw(raw);
    if (next !== raw) el.setAttribute(name, next);
  }

  function translateTree(node) {
    if (!node) return;
    if (node.nodeType === 3) { translateTextNode(node); return; }
    if (node.nodeType !== 1) return;
    if (SKIP_TAGS[node.tagName]) return;
    if (node.hasAttribute && node.hasAttribute('data-no-i18n')) return;
    for (let i = 0; i < ATTRS.length; i += 1) {
      if (node.hasAttribute(ATTRS[i])) translateAttr(node, ATTRS[i]);
    }
    for (let c = node.firstChild; c; c = c.nextSibling) translateTree(c);
  }

  function startTranslating() {
    translateTree(document.documentElement);
    const mo = new MutationObserver((muts) => {
      for (let i = 0; i < muts.length; i += 1) {
        const m = muts[i];
        if (m.type === 'characterData') translateTextNode(m.target);
        else if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j += 1) translateTree(m.addedNodes[j]);
        } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
          translateAttr(m.target, m.attributeName);
        }
      }
    });
    mo.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS,
    });
  }

  function applyDocument() {
    const root = document.documentElement;
    root.setAttribute('lang', lang === 'ar' ? 'ar' : 'en');
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    const btn = document.getElementById('lang-toggle');
    if (btn) {
      btn.textContent = lang === 'ar' ? 'English' : 'العربية';
      btn.setAttribute('aria-label', lang === 'ar' ? 'التبديل إلى الإنجليزية' : 'التبديل إلى العربية');
      btn.setAttribute('title', lang === 'ar' ? 'Switch to English' : 'العربية');
    }
  }

  function setLang(next) {
    const target = next === 'ar' ? 'ar' : 'en';
    if (target === lang) return;
    if (!writeLang(target)) return;
    location.reload();
  }

  window.SHAGAR_I18N = { lang: lang, t: t, te: te, setLang: setLang };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyDocument);
  else applyDocument();

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target.closest('#lang-toggle') : null;
    if (target) {
      e.preventDefault();
      setLang(lang === 'ar' ? 'en' : 'ar');
    }
  });

  if (lang === 'ar') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startTranslating);
    else startTranslating();
  }
})();
