import { DailyLifeItem } from '../types/clinic';

export interface OccupationProfile {
  id: string;
  label: string;
  shortLabel: string;
  onlyForFemale?: boolean;
  biomechanicalRisks: string[];
  dailyMicroHabits: string[];
  recommendedItemIds: string[];
  autoMatchKeywords: string[];
}

export const OCCUPATION_PROFILES: OccupationProfile[] = [
  {
    id: 'ofis',
    label: 'Ofis / Masa Başı / Bilgisayar Çalışanı',
    shortLabel: 'Ofis / Masa Başı',
    biomechanicalRisks: [
      'Uzun süreli oturmaya bağlı lomber disk basıncı artışı ve kalça fleksör kısalığı',
      'İleri baş postürü (forward head) ve üst trapez / boyun aşırı yüklenmesi',
      'Mouse-klavye kullanımına bağlı el bileği ekstansiyonu ve Karpal Tünel riski',
      'Omuzların öne yuvarlanmasıyla sırt kamburluğu (torakal kifoz) ve nefes sığlaşması',
    ],
    dailyMicroHabits: [
      'Her 30–40 dakikada bir 60 saniye ayağa kalkıp omuzları geriye alın.',
      'Monitör üst kenarını göz hizanıza getirip klavyeyi gövdenize yakın tutun.',
      'Mouse kullanırken bileğinizi kırmadan ön kol hizasında düz (nötr) tutun.',
      'Bel boşluğuna ince bir yastık/rulo havlu koyup ayaklarınızı yere tam basın.',
    ],
    recommendedItemIds: [
      'dl_mouse_ergonomi',
      'dl_monitor_klavye',
      'dl_sandalye_oturus',
      'dl_mikro_mola',
      'dl_laptop_duzeni',
      'dl_telefon_textneck',
      'dl_uyku_yan',
    ],
    autoMatchKeywords: [
      'ofis', 'masa', 'bilgisayar', 'yazılım', 'yazilim', 'mühendis', 'muhendis',
      'muhasebe', 'banka', 'sekreter', 'mimar', 'grafik', 'tasarım', 'call center',
      'çağrı', 'memur', 'avukat', 'yönetici', 'finans', 'it', 'developer', 'evden',
    ],
  },
  {
    id: 'ev_hanimi',
    label: 'Ev Hanımı & Ev İçi Yoğun Tempo',
    shortLabel: 'Ev Hanımı',
    biomechanicalRisks: [
      'Süpürme, paspas ve ütü sırasında öne eğik ve tek yönlü dönmeli bel yüklenmesi',
      'Mutfak tezgahı önünde sabit duruşta bel çukuru artışı ve bacak yorgunluğu',
      'Çamaşır asarken baş üstü uzanmaya bağlı omuz sıkışma (impingement) riski',
      'Market poşeti ve ağır tencere kaldırırken diz bükmeden belden eğilme alışkanlığı',
    ],
    dailyMicroHabits: [
      'Bulaşık ve tezgah başında bir ayağınızı 10–15 cm yüksek bir basamağa koyun.',
      'Süpürge ve paspası belinizi eğmeden, vücudunuza yakın ve adımlayarak kullanın.',
      'Ağır poşetleri tek elde değil, iki ele eşit bölüştürerek taşıyın.',
      'Yerden bir şey alırken belinizden değil diz ve kalçanızdan çömelerek inin.',
    ],
    recommendedItemIds: [
      'dl_supurge_paspas',
      'dl_mutfak_tezgah',
      'dl_utu_ergonomi',
      'dl_camasir_ergonomi',
      'dl_poset_tencere',
      'dl_yatak_kalkis',
    ],
    autoMatchKeywords: [
      'ev hanım', 'ev hanim', 'evde', 'temizlik', 'çocuk bak', 'cocuk bak', 'anne',
      'ev işi', 'ev isi', 'homemaker',
    ],
  },
  {
    id: 'ayakta',
    label: 'Ayakta Uzun Süre Çalışan (Öğretmen, Sağlık, Kuaför, Mağaza)',
    shortLabel: 'Ayakta Çalışan',
    biomechanicalRisks: [
      'Dizleri geriye kilitleyerek ayakta durma sonucu bel çukurunda aşırı sıkışma',
      'Sabit duruşa bağlı baldır venöz dolaşım yavaşlaması, ödem ve ayak tabanı ağrısı',
      'Kuaför/sağlık/tezgah işlerinde öne eğik boyun ve kolların sürekli havada kalması',
      'Sert tabanlı veya yüksek topuklu ayakkabılarda diz-kalça-bel şok yükü artışı',
    ],
    dailyMicroHabits: [
      'Her 10 dakikada bir ağırlığınızı bir ayaktan diğerine yumuşakça aktarın.',
      'Dizlerinizi tam kilitlemek yerine çok hafif gevşek tutarak bel yükünü azaltın.',
      'Mola aralarında 2 dakika ayak bileği pompalama ve topuk yükseltme yapın.',
      'Yumuşak tabanlı, topuk destekli (2–3 cm) ortopedik iş ayakkabısı tercih edin.',
    ],
    recommendedItemIds: [
      'dl_ayakta_agirlik',
      'dl_kuafor_saglik_boyun',
      'dl_ayakkabi_taban',
      'dl_ayakta_venoz_mola',
      'dl_uyku_sirtustu',
    ],
    autoMatchKeywords: [
      'öğretmen', 'ogretmen', 'hemşire', 'hemsire', 'doktor', 'eczacı', 'sağlık',
      'saglik', 'kuaför', 'kuafor', 'berber', 'mağaza', 'magaza', 'satış', 'satis',
      'kasiyer', 'garson', 'aşçı', 'asci', 'şef', 'tezgahtar', 'güvenlik', 'guvenlik',
      'diş hekimi', 'dis hekimi', 'eczane',
    ],
  },
  {
    id: 'sofor',
    label: 'Şoför / Uzun Yol / Saha Çalışanı',
    shortLabel: 'Şoför / Saha',
    biomechanicalRisks: [
      'Araç içi sürekli mikro titreşim + oturma ile lomber disklerde hızlanmış yüklenme',
      'Koltuğun geride/yatık olması nedeniyle boynun öne uzaması ve omuz gerginliği',
      'Aynaları kontrol ederken sert boyun dönüşleri ve tek kolla direksiyon tutuşu',
      'Uzun süreli diz bükülü pozisyonda kalça sertliği ve bacak dolaşım azalması',
    ],
    dailyMicroHabits: [
      'Bel boşluğuna küçük bir rulo yastık yerleştirin, sırtlığı 100–110° dik tutun.',
      'Direksiyonu 9–15 veya 8–16 pozisyonunda omuzlarınız gevşek şekilde kavrayın.',
      'Her 90–120 dakikada bir 5 dakika araçtan inip bel germe ve yürüyüş yapın.',
      'Araçtan inerken iki ayağınızı birlikte dışarı çevirip kalçanızdan dönerek kalkın.',
    ],
    recommendedItemIds: [
      'dl_arac_koltuk',
      'dl_uzun_yol_mola',
      'dl_yuk_donme',
      'dl_yatak_kalkis',
      'dl_uyku_yan',
    ],
    autoMatchKeywords: [
      'şoför', 'sofor', 'sürücü', 'surucu', 'taksi', 'kamyon', 'tır', 'otobüs',
      'kurye', 'plasiyer', 'saha', 'uzun yol', 'kaptan', 'lojistik',
    ],
  },
  {
    id: 'agir_is',
    label: 'Ağır Kaldıran / Depo / Fiziksel İşçi',
    shortLabel: 'Ağır İş / Depo',
    biomechanicalRisks: [
      'Ağır yükleri belden eğilerek kaldırmada akut bel fıtığı ve disk yaralanması riski',
      'Yük elindeyken gövdeyi burma (rotasyon) sonucu omurga ligaman ve disk stresi',
      'Tekrarlayan baş üstü uzanma ve çekme-itme hareketlerinde rotator manşet yıpranması',
      'Gün boyu yüksek mekanik yorgunlukta core kontrol kaybı ve denge zafiyeti',
    ],
    dailyMicroHabits: [
      'Yükü daima gövdenize en yakın noktada tutarak kaldırın.',
      'Dönerken belinizi burmak yerine ayaklarınızla küçük adımlar atarak dönün.',
      'Kaldırmadan önce karnınızı hafifçe sıkıp (brace) nefesinizi tutmadan verin.',
      'İtme her zaman çekmekten daha güvenlidir; ağır kutuları mümkünse itin.',
    ],
    recommendedItemIds: [
      'dl_agir_yuk_kaldirma',
      'dl_yuk_donme',
      'dl_poset_tencere',
      'dl_ayakta_agirlik',
      'dl_uyku_sirtustu',
      'dl_oksurme_canta',
    ],
    autoMatchKeywords: [
      'depo', 'kargo', 'işçi', 'isci', 'inşaat', 'insaat', 'ustası', 'usta', 'teknisyen',
      'tamir', 'montaj', 'fabrika', 'üretim', 'uretim', 'hamal', 'nakliye', 'fiziksel',
      'ağır', 'agir', 'elektrikçi', 'tesisat', 'marangoz', 'kaynak',
    ],
  },
  {
    id: 'hamile_anne',
    label: 'Hamilelik & Yeni Anne / Bebek Bakımı',
    shortLabel: 'Hamilelik / Anne',
    onlyForFemale: true,
    biomechanicalRisks: [
      'Ağırlık merkezinin öne kaymasıyla bel çukuru artışı ve sakroiliak eklem ağrısı',
      'Bebeği beşikten/yerden bel bükerek almaya bağlı bel ve sırt zorlanması',
      'Emzirme sırasında başın öne eğilmesi ve bileğin bükülü kalması (De Quervain tendiniti)',
      'Pelvik taban üzerindeki yük artışı ve diastasis rekti (karın ayrılması) hassasiyeti',
    ],
    dailyMicroHabits: [
      'Bebeği kaldırırken önce dizlerinizi büküp göğsünüze yaklaştırın, sonra kalkın.',
      'Emzirme sırasında sırtınıza ve bebeğin altına mutlaka destek yastığı koyun.',
      'Yataktan kalkarken önce yan dönüp bacaklarınızı sarkıtın, kollarınızla destek alın.',
      'Ayakta beklerken tek ayağa yüklenmekten kaçınıp dizleri hafif yumuşak tutun.',
    ],
    recommendedItemIds: [
      'dl_bebek_kaldirma',
      'dl_emzirme_pozisyon',
      'dl_yatak_kalkis',
      'dl_uyku_yan',
      'dl_poset_tencere',
      'dl_oksurme_canta',
    ],
    autoMatchKeywords: [
      'hamile', 'gebe', 'doğum', 'dogum', 'loğusa', 'lohusa', 'emzir', 'bebek', 'yeni anne',
    ],
  },
  {
    id: 'ogrenci_ekran',
    label: 'Öğrenci / Yoğun Telefon & Tablet Kullanıcısı',
    shortLabel: 'Öğrenci / Ekran',
    biomechanicalRisks: [
      'Başın 45–60° öne eğilmesiyle boyun omurlarına binen 20–27 kg ek yük (Text Neck)',
      'Yatakta veya kanepede kaykılarak ders çalışma sonucu bel düzleşmesi ve sırt ağrısı',
      'Tek omuzda ağır sırt çantası taşımaya bağlı asimetrik omuz ve skolyoz yükü',
      'Başparmak ve bilekte uzun süreli dokunmatik ekran kullanımına bağlı tendinit',
    ],
    dailyMicroHabits: [
      'Telefonu aşağıda tutmak yerine dirseklerinizi gövdeye yaslayıp göz hizasına kaldırın.',
      'Çalışırken her 40 dakikada bir 2 dakika ayağa kalkıp boyun-göğüs açma yapın.',
      'Sırt çantasını her iki omuzda, bel kemeri takılı ve sırta yapışık taşıyın.',
      'Yatakta yüzüstü veya kıvrılarak ders çalışmayın; masa ve kitap yükseltici kullanın.',
    ],
    recommendedItemIds: [
      'dl_telefon_textneck',
      'dl_yatak_tablet',
      'dl_laptop_duzeni',
      'dl_sandalye_oturus',
      'dl_mikro_mola',
      'dl_oksurme_canta',
    ],
    autoMatchKeywords: [
      'öğrenci', 'ogrenci', 'üniversite', 'universite', 'lise', 'sınav', 'sinav',
      'çalışan', 'akademisyen', 'araştırma', 'gamer', 'oyuncu', 'yayıncı',
    ],
  },
];

export function detectOccupationProfile(
  occupation?: string,
  sittingHours?: number,
  isPregnantOrPostpartum?: boolean,
  gender?: string
): OccupationProfile | null {
  const isMale = gender === 'Erkek';

  if (isPregnantOrPostpartum && !isMale) {
    return OCCUPATION_PROFILES.find((p) => p.id === 'hamile_anne') || null;
  }

  const normalized = String(occupation || '').trim().toLocaleLowerCase('tr-TR');
  if (normalized) {
    for (const profile of OCCUPATION_PROFILES) {
      if (isMale && profile.onlyForFemale) continue;
      if (profile.autoMatchKeywords.some((kw) => normalized.includes(kw))) {
        return profile;
      }
    }
  }

  if (typeof sittingHours === 'number' && sittingHours >= 6) {
    return OCCUPATION_PROFILES.find((p) => p.id === 'ofis') || null;
  }

  return null;
}

export const DAILY_LIFE_CATALOG: DailyLifeItem[] = [
  // ================= OFİS & MASA BAŞI ERGONOMİSİ (5) =================
  {
    id: 'dl_mouse_ergonomi',
    title: 'Mouse Tutuşu ve El Bileği Nötr Ergonomisi (Karpal Tünel Koruma)',
    category: 'ofis_masabasi',
    occupations: ['Ofis Çalışanı', 'Yazılımcı', 'Muhasebeci', 'Öğrenci'],
    targetRegions: ['El Bileği', 'Ön Kol', 'Omuz', 'Boyun'],
    svgAnimationType: 'nerve_glide',
    summary:
      'Mouse kullanırken el bileğini yukarı kırmak veya yan tarafa bükmek sinir sıkışmasına (Karpal Tünel) ve dirsek ağrısına yol açar. Ön kol ve el bileği aynı düz çizgide olmalıdır.',
    steps: [
      'Mouse’u klavyenin hemen yanına, gövdenize yakın mesafeye yerleştirin; kolunuzu öne veya yana uzatmayın.',
      'Dirseğiniz yaklaşık 90–100° bükülü ve masa/kolçak üzerinde hafif destekli olsun.',
      'El bileğinizi masaya yaslayıp yukarı kırmak yerine tüm ön kolunuzu yumuşakça hareket ettirin.',
      'Avuç içiyle mouse’u sıkmadan parmaklarınızı gevşek bırakın; mümkünse dikey (ergonomik) mouse tercih edin.',
    ],
    doList: [
      'El bileği düz (nötr) çizgide tutulur.',
      'Tıklama baskısı hafif ve omuz gevşek olur.',
      'Her 45 dakikada 30 saniye el bileği esnetme ve açıp kapama yapılır.',
    ],
    dontList: [
      'Bilek ucunu masanın sert kenarına bastırmayın.',
      'Mouse’u gövdeden çok uzakta veya koltuksuz boşlukta kullanmayın.',
      'Mouse’u parmak uçlarıyla sıkarak kavramayın.',
    ],
    cautions: 'Elde uyuşma, karıncalanma veya gece uyandıran parmak ağrısı varsa Fzt. Hilal Kaleli’ye mutlaka bildirin.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Küçük ve yumuşak bir ön kol desteği bileği düzleştirerek sinir basısını hızla azaltır.',
    frequencyHint: 'Tüm bilgisayar çalışma süresince',
    safeFor: ['boyun_fitigi', 'kifoz_postur', 'omuz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_monitor_klavye',
    title: 'Monitör & Klavye Yüksekliği (Boyun Düzleşmesi Önleme)',
    category: 'ofis_masabasi',
    occupations: ['Ofis Çalışanı', 'Yazılımcı', 'Tasarımcı', 'Öğrenci'],
    targetRegions: ['Boyun', 'Üst Sırt', 'Omuz'],
    svgAnimationType: 'chin_tuck',
    summary:
      'Ekranın aşağıda olması başın sürekli öne eğilmesine ve boyun kaslarının aşırı gerilmesine sebep olur. Göz hizası doğru ayarlandığında boyun yükü %50’ye kadar azalır.',
    steps: [
      'Sandalyeye dik oturduğunuzda monitörün üst 1/3’lük çizgisi tam göz hizanıza gelmelidir.',
      'Monitör ile yüzünüz arasında yaklaşık bir kol boyu (50–70 cm) mesafe bırakın.',
      'Klavye masa kenarından 10–15 cm içeride, omuzlarınız rahatça aşağıda duracak şekilde konumlandırılmalıdır.',
      'Çift monitör kullanıyorsanız ana ekranı tam karşınıza, diğerini en fazla 30° yanına yerleştirin.',
    ],
    doList: [
      'Çene hafif içeride, baş gövde üzerinde dengede durur.',
      'Klavye ayakları kapalı veya çok hafif eğimli kullanılır.',
      'Ekran yazıları okunaklı boyutta ayarlanarak öne eğilme önlenir.',
    ],
    dontList: [
      'Ekrana bakmak için boynunuzu öne doğru uzatmayın.',
      'Monitörü sürekli yan açıda konumlandırıp boynunuzu dönük tutmayın.',
      'Omuzlarınızı yukarı çekerek yazı yazmayın.',
    ],
    cautions: 'Boyun fıtığı veya baş dönmesi olan kişilerde yüksek monitör yerine tam göz hizası çok kritiktir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Ekranı göz hizasına almak için altına kitap veya basit bir yükseltici koymak en hızlı çözümdür.',
    frequencyHint: 'Masa başı kurulumunda sabit ayar',
    safeFor: ['boyun_fitigi', 'kifoz_postur', 'skolyoz', 'omuz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_sandalye_oturus',
    title: 'Sandalyede Lomber Destekli Doğru Oturma Duruşu',
    category: 'ofis_masabasi',
    occupations: ['Ofis Çalışanı', 'Bankacı', 'Muhasebeci', 'Öğrenci'],
    targetRegions: ['Bel', 'Sırt', 'Kalça'],
    svgAnimationType: 'pelvic_tilt',
    summary:
      'Sandalye ucuna kaykılarak oturmak bel fıtığı disk basıncını en üst seviyeye çıkarır. Bel boşluğunu desteklemek omurganın doğal "S" eğrisini korur.',
    steps: [
      'Kalçanızı sandalyenin en arka kısmına kadar yaslayarak oturun.',
      'Bel boşluğunuza sandalyenin bel desteğini veya ince rulo havlu/lomber yastığı yerleştirin.',
      'Kalça ve dizleriniz yaklaşık 90–100° açıda, ayaklarınız yere tam basacak yükseklikte olmalıdır.',
      'Diz arkası ile koltuk kenarı arasında 2–3 parmak boşluk bırakın.',
    ],
    doList: [
      'Ayaklar yere tam basar (kısa boyluysanız ayak desteği kullanılır).',
      'Sırt yaslama kısmı omuz küreklerine kadar destek verir.',
      'Bacak bacak üstüne atmadan simetrik oturulur.',
    ],
    dontList: [
      'Koltuk ucunda belinizi yuvarlayarak (kamburlaşarak) oturmayın.',
      'Ayaklarınızı boşlukta sarkıtmayın.',
      'Uzun süre aynı taraftan bacak bacak üstüne atmayın.',
    ],
    cautions: 'Akut bel fıtığı döneminde tek seferde 30 dakikadan uzun kesintisiz oturmaktan kaçının.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: En iyi oturuş bile uzun süre sabit kalırsa yorucudur; küçük pozisyon değişiklikleri iyidir.',
    frequencyHint: 'Gün boyu otururken',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'skolyoz', 'kifoz_postur', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_mikro_mola',
    title: '30 Dakikada Bir Mikro Mola & Omuz Gevşetme Rutini',
    category: 'ofis_masabasi',
    occupations: ['Ofis Çalışanı', 'Yazılımcı', 'Öğrenci', 'Bankacı'],
    targetRegions: ['Boyun', 'Omuz', 'Sırt', 'Bel'],
    svgAnimationType: 'scapular_retraction',
    summary:
      'Kas yorgunluğu ve disk sıkışmasını önlemenin en etkili yolu 30–40 dakikada bir 60 saniyelik aktif mola vermektir.',
    steps: [
      '30–40 dakikada bir telefon/bilgisayar hatırlatıcısıyla ayağa kalkın.',
      'Kürek kemiklerinizi yavaşça geriye ve aşağı doğru yaklaştırıp 5 saniye tutun (5 tekrar).',
      'Derin burun nefesi alarak göğsünüzü açın, omuzlarınızı kulaklarınızdan uzaklaştırın.',
      'Kısa bir su alma yürüyüşü yapıp bakışlarınızı 20 saniye uzağa (en az 6 metre) dinlendirin.',
    ],
    doList: [
      'Kısa ama sık molalar verilir.',
      'Göz, boyun ve bel birlikte dinlendirilir.',
      'Nefes tutmadan yavaş diyafram nefesi alınır.',
    ],
    dontList: [
      '2–3 saat kesintisiz yerinden kalkmadan çalışmayın.',
      'Mola sırasında yine başınızı telefona eğmeyin.',
    ],
    cautions: 'Baş dönmesi hissederseniz oturur pozisyonda omuz çevirme ve nefesle başlayın.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Küçük 1 dakikalık molalar, akşam yapılan 1 saatlik esnemeden daha fazla koruma sağlar.',
    frequencyHint: 'Her 30–40 dakikada 1 dakika',
    safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'boyun_fitigi', 'skolyoz', 'kifoz_postur', 'omuz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_laptop_duzeni',
    title: 'Laptop Kullanımında Yükseltici & Harici Klavye Düzeni',
    category: 'ofis_masabasi',
    occupations: ['Ofis Çalışanı', 'Yazılımcı', 'Öğrenci', 'Freelancer'],
    targetRegions: ['Boyun', 'Sırt', 'El Bileği'],
    svgAnimationType: 'wall_angel',
    summary:
      'Laptopla doğrudan masada çalışmak ekran ile klavye birbirine bağlı olduğu için boyun düzleşmesinin en sık sebebidir.',
    steps: [
      '1 saatten uzun laptop kullanımlarında laptopu yükseltici stand veya kalın kitap üzerine koyun.',
      'Ekranın üst kısmını göz hizanıza getirip harici klavye ve mouse bağlayın.',
      'Evde koltukta veya yatakta kucağa koyarak uzun süre laptop kullanmayın.',
    ],
    doList: [
      'Ekran ve klavye birbirinden ayrılır.',
      'Taşınabilir hafif katlanır laptop standı kullanılır.',
    ],
    dontList: [
      'Başınızı 45° öne eğerek laptop ekranına bakmayın.',
      'Koltukta sırt desteği olmadan bükülmüş şekilde çalışmayın.',
    ],
    cautions: 'Boyun ve kürek kemiği arası yanması yaşayanlarda ilk düzeltilmesi gereken alışkanlıktır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Evden çalışan danışanlarımda en hızlı rahatlamayı laptop yükselticisi ile görüyorum.',
    frequencyHint: '1 saati aşan tüm laptop kullanımlarında',
    safeFor: ['boyun_fitigi', 'kifoz_postur', 'skolyoz', 'omuz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= EV HANIMI & EV İŞLERİ (5) =================
  {
    id: 'dl_supurge_paspas',
    title: 'Süpürge & Paspas Tutuşunda Bel Koruma Tekniği',
    category: 'ev_hanimi',
    occupations: ['Ev Hanımı', 'Temizlik Görevlisi'],
    targetRegions: ['Bel', 'Omuz', 'Sırt'],
    svgAnimationType: 'general',
    summary:
      'Süpürgeyi uzak mesafeye uzatarak ve belden eğilerek kullanmak bel fıtığı ağrısını en hızlı tetikleyen ev içi harekettir.',
    steps: [
      'Süpürge veya paspas sapının göğüs-çene hizanızda olduğundan emin olun; kısa sap kullanmayın.',
      'Bir ayağınızı öne, bir ayağınızı arkaya koyarak (adım duruşu) denge sağlayın.',
      'İleri-geri hareketi belinizden değil, dizlerinizi hafif bükerek ağırlığınızı önden arkaya aktararak yapın.',
      'Koltuk altlarını süpürürken belden eğilmek yerine diz üstüne çökün veya tek dizinizi yere koyun.',
    ],
    doList: [
      'Süpürge başlığı gövdeye yakın alanda çalıştırılır.',
      'İleri giderken ayakla adım atılır, bel düz tutulur.',
      'İki elle dönüşümlü tutularak tek omuz yükü dengelenir.',
    ],
    dontList: [
      'Belinizi 45° öne büküp gövdeyi sağa-sola burmayın.',
      'Tek kolla aşırı uzak noktalara uzanmayın.',
    ],
    cautions: 'Akut bel ağrısında tüm evi tek seferde süpürmek yerine oda oda bölerek mola verin.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Süpürürken "el değil ayaklar hareket etsin" kuralı belinizi yarı yarıya korur.',
    frequencyHint: 'Her süpürme ve paspas işinde',
    safeFor: ['bel_fitigi', 'skolyoz', 'kifoz_postur', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_mutfak_tezgah',
    title: 'Mutfak Tezgahı ve Bulaşıkta Ayak Basamağı Duruşu',
    category: 'ev_hanimi',
    occupations: ['Ev Hanımı', 'Aşçı', 'Mutfak Çalışanı'],
    targetRegions: ['Bel', 'Boyun', 'Diz', 'Ayak'],
    svgAnimationType: 'pelvic_tilt',
    summary:
      'Tezgah önünde uzun süre sabit dikilmek bel çukurunun derinleşmesine ve bel ağrısına yol açar. Basit bir ayak basamağı bel yükünü anında azaltır.',
    steps: [
      'Tezgaha mümkün olduğunca yakın durun; gövdenizi öne eğmek zorunda kalmayın.',
      'Bir ayağınızı tezgah altındaki 10–15 cm yüksek bir basamağa veya açılmış alt dolap kenarına koyun.',
      'Her 10–15 dakikada bir diğer ayağınızı basamağa alarak tarafları değiştirin.',
      'Kesme tahtası kullanırken dirsekleriniz rahat 90° bükülü pozisyonda olsun.',
    ],
    doList: [
      'Ayak basamağı ile bel çukuru nötrlenir.',
      'Tezgah altında yumuşak yorgunluk önleyici mat kullanılır.',
      'Omuzlar aşağıda, boyun dik tutulur.',
    ],
    dontList: [
      'Dizleri geriye kilitleyip belinizi çukurlaştırmayın.',
      'Uzun süre bulaşık yıkarken başınızı aşırı aşağı düşürmeyin.',
    ],
    cautions: 'Alt dolap kapağına basarken kayma riskine karşı kaymaz alçak basamak kullanın.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Küçük bir katlanır ayak basamağı mutfakta en ucuz ve en etkili bel dostudur.',
    frequencyHint: 'Bulaşık ve yemek hazırlığı boyunca',
    safeFor: ['bel_fitigi', 'hamilelik', 'dogum_sonrasi', 'diz_meniskus', 'skolyoz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_utu_ergonomi',
    title: 'Ütü Yaparken Omurga ve Omuz Yükünü Azaltma',
    category: 'ev_hanimi',
    occupations: ['Ev Hanımı', 'Terzi'],
    targetRegions: ['Bel', 'Omuz', 'El Bileği', 'Boyun'],
    svgAnimationType: 'scapular_retraction',
    summary:
      'Alçak ütü masasında uzun süre eğik durmak bel ve omuz ağrısı yapar. Masa yüksekliği ve duruş açısı doğru olmalıdır.',
    steps: [
      'Ütü masasını kalça hizanızın hemen üstüne (dirseğiniz hafif bükülü rahat uzanacak yükseklik) ayarlayın.',
      'Tek ayağınızı alçak bir basamağa koyun veya yüksek bir tabureye yaslanarak çalışın.',
      'Ütüyü baskıyla değil sıcaklıkla kaydırın; kolunuzu omuzdan değil gövdeyle hafif adımlayarak yönlendirin.',
    ],
    doList: [
      'Ütüleme 20–30 dakikalık parçalara bölünür.',
      'Hafif su hazneli ütü tercih edilerek bilek korunur.',
    ],
    dontList: [
      'Ütünün üzerine abanarak omuz ve bileğe yük bindirmeyin.',
      'Tek seferde 1 saat aralıksız ayakta ütü yapmayın.',
    ],
    cautions: 'Omuz sıkışması veya tenisçi dirseği olanlar hafif ütü ve kısa seanslar tercih etmelidir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Ütü yaparken arada bir iki omuzu geriye çevirip nefes almak boyun gerginliğini önler.',
    frequencyHint: 'Tüm ütü seanslarında',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'omuz', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_camasir_ergonomi',
    title: 'Çamaşır Asma, Makine Boşaltma ve Katlama Ergonomisi',
    category: 'ev_hanimi',
    occupations: ['Ev Hanımı'],
    targetRegions: ['Bel', 'Omuz', 'Diz'],
    svgAnimationType: 'glute_bridge',
    summary:
      'Yerden ağır ıslak çamaşır sepeti kaldırmak ve baş üstüne uzanmak hem bel hem omuz eklemini zorlar.',
    steps: [
      'Çamaşır makinesini boşaltırken belinizden eğilmek yerine dizlerinizi büküp çömelin veya alçak bir tabureye oturun.',
      'Sepeti yere koymak yerine sandalye/tabure üzerine koyarak boyun-bel eğilmesini azaltın.',
      'Çamaşır asarken kolları baş üstüne aşırı kaldırmak yerine kurutmalığı göğüs-omuz hizasında ayarlayın.',
    ],
    doList: [
      'Ağır ıslak çamaşırlar küçük parçalara bölünerek taşınır.',
      'Makine kapağı önünde çömelme/oturma kullanılır.',
    ],
    dontList: [
      'Dolu ve ıslak sepeti belinizden eğilerek tek hamlede kaldırmayın.',
      'Baş üstü ip hizasına sürekli parmak ucunda uzanmayın.',
    ],
    cautions: 'Hamilelikte ıslak ağır sepetleri kaldırmaktan kaçının ve omuz hizası üstü asma yapmayın.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Çamaşır sepetini bir sandalye üzerine koymak günde onlarca gereksiz eğilmeyi bitirir.',
    frequencyHint: 'Makine boşaltma ve asma sırasında',
    safeFor: ['bel_fitigi', 'omuz', 'hamilelik', 'dogum_sonrasi', 'diz_meniskus', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_poset_tencere',
    title: 'Market Poşeti ve Ağır Tencereyi Güvenli Kaldırma & Taşıma',
    category: 'ev_hanimi',
    occupations: ['Ev Hanımı', 'Ağır İş', 'Günlük Yaşam'],
    targetRegions: ['Bel', 'Omuz', 'Diz', 'El Bileği'],
    svgAnimationType: 'clamshell',
    summary:
      'Tek elde ağır poşet taşımak omurgayı yana büker. Ağırlığı iki ele bölüştürmek ve gövdeye yakın tutmak omurga dengesini korur.',
    steps: [
      'Market poşetlerini sağ ve sol ele eşit ağırlıkta bölüştürün; mümkünse tekerlekli pazar arabası kullanın.',
      'Ağır tencere veya tepsiyi fırından/ocaktan alırken önce gövdenizi yaklaştırın ve iki elle tutun.',
      'Kaldırırken nefesinizi tutmadan verin ve belinizi düz tutarak bacaklarınızdan güç alın.',
    ],
    doList: [
      'Simetrik yük dağılımı (iki el eşit veya sırt çantası).',
      'Yük daima göbeğe/göğse yakın taşınır.',
    ],
    dontList: [
      'Tek elle 5–10 kg poşet taşıyarak belinizi yana eğmeyin.',
      'Fırından tepsi alırken kolları tamamen uzatıp belden bükülmeyin.',
    ],
    cautions: 'Bel fıtığı ve hamilelikte tek elle 3 kg üzeri taşıma önerilmez.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: "İki kez yürümek, bir kez beli incitmekten çok daha iyidir."',
    frequencyHint: 'Alışveriş ve mutfakta ağır kaldırmada',
    safeFor: ['bel_fitigi', 'skolyoz', 'hamilelik', 'dogum_sonrasi', 'omuz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= AYAKTA UZUN SÜRE ÇALIŞANLAR (4) =================
  {
    id: 'dl_ayakta_agirlik',
    title: 'Ayakta Uzun Süre Çalışmada Ağırlık Aktarma & Diz Kilitlememe',
    category: 'ayakta_calisan',
    occupations: ['Öğretmen', 'Hemşire', 'Mağaza Çalışanı', 'Kuaför'],
    targetRegions: ['Bel', 'Diz', 'Kalça', 'Ayak'],
    svgAnimationType: 'calf_raise',
    summary:
      'Dizleri tam arkaya kilitleyip hareketsiz beklemek bel omurlarını sıkıştırır ve kan dolaşımını yavaşlatır.',
    steps: [
      'Ayaklarınız omuz genişliğinde, ağırlık her iki ayak tabanına eşit dağılmış olsun.',
      'Dizlerinizi tam kilitlemek yerine mikro düzeyde yumuşak bırakın.',
      'Her 5–10 dakikada bir hafifçe sağ-sol bacak arasında ağırlık aktarın.',
      'Tezgah veya duvar varsa arada bir tek ayağınızı alçak bir desteğe koyun.',
    ],
    doList: [
      'Karın kaslarında hafif (%15) destek aktif tutulur.',
      'Ağırlık sık sık iki bacak arasında değiştirilir.',
    ],
    dontList: [
      'Tek kalçaya yaslanarak (yana eğik) uzun süre durmayın.',
      'Dizlerinizi geriye kilitleyip göbeğinizi öne itmeyin.',
    ],
    cautions: 'Bel kayması veya hamilelikte dizleri kilitlemeden duruş özellikle kritiktir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Dizlerin 2° gevşek olması bile bel yükünde gözle görülür rahatlama sağlar.',
    frequencyHint: 'Ayakta geçirilen tüm çalışma saatlerinde',
    safeFor: ['bel_fitigi', 'diz_meniskus', 'hamilelik', 'dogum_sonrasi', 'skolyoz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_kuafor_saglik_boyun',
    title: 'Kuaför, Sağlık ve Tezgah Başında Boyun & Omuz Koruma',
    category: 'ayakta_calisan',
    occupations: ['Kuaför', 'Diş Hekimi', 'Hemşire', 'Eczacı', 'Aşçı'],
    targetRegions: ['Boyun', 'Omuz', 'Üst Sırt'],
    svgAnimationType: 'chin_tuck',
    summary:
      'Kolların omuz hizasında uzun süre havada kalması ve başın aşağı eğilmesi rotator manşet yıpranması ve boyun fıtığı riskini artırır.',
    steps: [
      'İş alanını veya müşteri koltuğunu mümkün olduğunca dirsek hizanıza yükseltin.',
      'Dirseklerinizi gövdenize yakın tutmaya çalışın; kollarınızı omuz üstünde uzun süre tutmayın.',
      'İşlem aralarında 3 kez derin nefes alıp kürek kemiklerinizi geriye yaklaştırın.',
    ],
    doList: [
      'Ayarlanabilir koltuk/tabure ile iş yüksekliği bedene göre ayarlanır.',
      'Omuzlar mümkün olduğunca aşağıda ve gevşek bırakılır.',
    ],
    dontList: [
      'Başınızı yana büküp omzunuzu yukarı kaldırarak telefon/malzeme tutmayın.',
      'Omuz hizasının üstünde kesintisiz fön/işlem yapmayın.',
    ],
    cautions: 'Gece omuz üzerine yatarken artan ağrı varsa rotator manşet değerlendirmesi yapılmalıdır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Çalışma koltuğunun yüksekliğini 5 cm ayarlamak gün sonu boyun ağrısını büyük ölçüde önler.',
    frequencyHint: 'Her işlem ve hasta/müşteri arasında',
    safeFor: ['boyun_fitigi', 'omuz', 'kifoz_postur', 'skolyoz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_ayakkabi_taban',
    title: 'Ayak Tabanı, Topuk ve Ortopedik Ayakkabı Seçimi',
    category: 'ayakta_calisan',
    occupations: ['Öğretmen', 'Hemşire', 'Mağaza Çalışanı', 'Garson'],
    targetRegions: ['Ayak', 'Diz', 'Bel'],
    svgAnimationType: 'calf_raise',
    summary:
      'Dümdüz sert tabanlı veya 5 cm üzeri topuklu ayakkabılar yerden gelen şoku doğrudan dizlere ve bel omurlarına iletir.',
    steps: [
      'İş yerinde 2–3 cm hafif topuklu, şok emici orta tabanlı ve geniş burunlu ayakkabı seçin.',
      'Düz tabanlık veya topuk dikeni eğiliminiz varsa kişiye uygun tabanlık desteği kullanın.',
      'Sabit durulan tezgah önüne yumuşak anti-fatigue (yorgunluk önleyici) mat yerleştirin.',
    ],
    doList: [
      'Topuk arkası sağlam ve destekli ayakkabı tercih edilir.',
      'Ayakkabılar aşındığında (özellikle tek tarafı yenildiğinde) değiştirilir.',
    ],
    dontList: [
      'Uzun mesai saatlerinde babet, ince terlik veya yüksek topuk giymeyin.',
      'Dar burunlu ayakkabıyla parmakları sıkıştırmayın.',
    ],
    cautions: 'Sabah ilk adımda şiddetli topuk ağrısı varsa plantar fasiit açısından değerlendirilmelidir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Vücudun temeli ayaklardır; iyi bir ayakkabı diz ve bel tedavisinin sessiz ortağıdır.',
    frequencyHint: 'Günlük iş ayakkabısı seçiminde',
    safeFor: ['diz_meniskus', 'bel_fitigi', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_ayakta_venoz_mola',
    title: 'Ayakta Çalışanlar İçin 2 Dakikalık Dolaşım & Bel Rahatlatma',
    category: 'ayakta_calisan',
    occupations: ['Öğretmen', 'Hemşire', 'Mağaza Çalışanı', 'Kuaför'],
    targetRegions: ['Baldır', 'Bel', 'Ayak'],
    svgAnimationType: 'calf_raise',
    summary:
      'Gün boyu ayakta kalmaya bağlı bacak ağırlığı, ödem ve bel sertliğini teneffüs/molalarda 2 dakikada hafifletin.',
    steps: [
      '10–15 kez yavaşça parmak ucuna yükselip inerek baldır pompasını çalıştırın.',
      'Bir duvara yaslanıp dizleri hafif bükerek bel boşluğunu duvara bastırıp bırakın (5 tekrar).',
      'İmkanınız varsa öğle veya gün sonu molasında bacaklarınızı 10 dakika kalp seviyesine yükseltin.',
    ],
    doList: [
      'Baldır kasları ritmik kasılma-gevşeme ile kanı kalbe pompalar.',
      'Bol su tüketimiyle dolaşım desteklenir.',
    ],
    dontList: [
      'Mola boyunca tamamen hareketsiz dikilmeye devam etmeyin.',
    ],
    cautions: 'Varis veya yoğun ödem varsa hekim önerisiyle kompresyon çorabı değerlendirilebilir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: 15 tekrarlık topuk yükseltme bile akşam oluşan bacak şişliğini ciddi oranda azaltır.',
    frequencyHint: 'Her molada 2 dakika',
    safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'diz_meniskus', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= AĞIR İŞ & ŞOFÖR / UZUN YOL (4) =================
  {
    id: 'dl_agir_yuk_kaldirma',
    title: 'Yerden Ağır Yük Kaldırma (Kalçadan Menteşe / Hip Hinge)',
    category: 'agir_is_sofor',
    occupations: ['Depo Çalışanı', 'Teknisyen', 'Ağır İş', 'Ev Hanımı'],
    targetRegions: ['Bel', 'Kalça', 'Diz'],
    svgAnimationType: 'glute_bridge',
    summary:
      'Bel düz iken kalçayı geriye itip dizleri bükerek kaldırmak, lomber disklere binen yükü katbekat düşürür.',
    steps: [
      'Ayaklarınızı yükün iki yanına omuz genişliğinde sağlam yerleştirin.',
      'Belinizi kamburlaştırmadan kalçanızı geriye itip dizlerinizi bükerek yüke yaklaşın.',
      'Yükü gövdenize en yakın noktadan kavrayın, karnınızı hafif sıkın.',
      'Nefes verirken bacaklarınız ve kalçanızdan yeri iterek doğrulun.',
    ],
    doList: [
      'Omurga doğal ve düz çizgisini korur.',
      'Yük göğse/göbeğe yapışık taşınır.',
    ],
    dontList: [
      'Dizleri düz tutup belinizi C şeklinde bükerek yük kaldırmayın.',
      'Kaldırırken ani sarsma ve nefes tutma yapmayın.',
    ],
    cautions: 'Bel fıtığı geçmişi varsa tek seferde kaldırılacak yükü sınırlandırın veya destek isteyin.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: "Belinle değil, kalça ve bacaklarınla kaldır" prensibi hayat kurtarır.',
    frequencyHint: 'Yerden her ağırlık kaldırmada',
    safeFor: ['bel_fitigi', 'skolyoz', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_yuk_donme',
    title: 'Yük Taşırken Gövdeyi Döndürmeme (Ayakla Dönüş Kuralı)',
    category: 'agir_is_sofor',
    occupations: ['Depo Çalışanı', 'Kargo', 'Teknisyen', 'Şoför'],
    targetRegions: ['Bel', 'Sırt', 'Kalça'],
    svgAnimationType: 'thoracic_rotation',
    summary:
      'Disk yaralanmalarının en büyük kısmı "öne eğilme + gövdeyi burma" hareketinin aynı anda yapıldığı anda oluşur.',
    steps: [
      'Yükü elinizde tutarken yön değiştirmeniz gerekiyorsa önce belinizi kilitleyip dik durun.',
      'Gövdenizi sağa veya sola burmak yerine ayaklarınızla küçük adımlar atarak hedefe dönün.',
      'Yükü bırakacağınız yere tam cepheden baktıktan sonra bacaklarınızı bükerek bırakın.',
    ],
    doList: [
      'Burun, göbek deliği ve ayak uçları her zaman aynı yöne bakar.',
      'Yüksekten eşya alırken dönmek yerine adım atılır.',
    ],
    dontList: [
      'Elinizde kutu/poşet varken ayaklar sabitken belden dönmeyin.',
      'Bagajdan veya arka koltuktan ağır çanta uzanıp burularak çekmeyin.',
    ],
    cautions: 'Akut bel tutulması ve fıtık hastaları için en katı korunma kuralıdır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Araç bagajı veya arka koltuktan eşya alırken bu kuralı unutmayın.',
    frequencyHint: 'Taşıma ve yükleme sırasında her zaman',
    safeFor: ['bel_fitigi', 'skolyoz', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_arac_koltuk',
    title: 'Araç Koltuğu, Bel Desteği, Direksiyon ve Ayna Ayarı',
    category: 'agir_is_sofor',
    occupations: ['Şoför', 'Saha Çalışanı', 'Günlük Sürücü'],
    targetRegions: ['Bel', 'Boyun', 'Omuz', 'Diz'],
    svgAnimationType: 'chin_tuck',
    summary:
      'Yanlış ayarlanmış araç koltuğu kısa şehir içi sürüşlerde bile siyatik ve boyun tutulmasını tetikleyebilir.',
    steps: [
      'Pedallara tam bastığınızda dizleriniz hafif bükülü (tam düz değil) olacak mesafede oturun.',
      'Sırtlık açısını 100–110° dik ayarlayın ve bel boşluğunu küçük bir destek yastığıyla doldurun.',
      'Baş desteğini başınızın arka kısmına 2–3 cm yakın, tepe hizası kafa tepesiyle eşit ayarlayın.',
      'Direksiyonu omuzlar rahat aşağıda, dirsekler hafif bükülü şekilde 9–15 veya 8–16 pozisyonunda tutun.',
    ],
    doList: [
      'Arka cepteki kalın cüzdan sürüş öncesi çıkarılır (siyatik baskısını önler!).',
      'İki el dengeli şekilde direksiyon alt-orta kısmında tutulur.',
    ],
    dontList: [
      'Koltuğu aşırı yatık kullanıp boynunuzu öne germeyin.',
      'Arka cebinizde cüzdan varken uzun süre oturmayın.',
    ],
    cautions: 'Siyatik ağrısı olan sürücülerde debriyaj/fren mesafesi çok kritik olduğundan koltuk çok geride olmamalıdır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Arka cepteki cüzdanı çıkarmak bile birçok sürücüde kalça-bacak ağrısını azaltır.',
    frequencyHint: 'Her sürüş öncesi koltuk kontrolü',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'skolyoz', 'kifoz_postur', 'hamilelik', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_uzun_yol_mola',
    title: 'Uzun Yol Şoförleri İçin Mola ve Bel/Boyun Koruma Rutini',
    category: 'agir_is_sofor',
    occupations: ['Şoför', 'Uzun Yol Sürücüsü', 'Saha Satış'],
    targetRegions: ['Bel', 'Boyun', 'Kalça', 'Baldır'],
    svgAnimationType: 'cat_cow',
    summary:
      'Araç içi titreşim disklerin sıvı kaybını hızlandırır. Düzenli mola verip omurgayı açmak bel ağrısını önler.',
    steps: [
      'Her 90–120 dakikada bir 5 dakika güvenli bir alanda durup araçtan inin.',
      'Ellerinizi belinize koyarak geriye doğru 5 kez yumuşakça esneyin (ağrısız aralıkta).',
      '10 kez omuz çevirme ve 1–2 dakika hafif tempo yürüyüş yaparak kalçayı ve bacakları açın.',
      'Araçtan inerken iki bacağınızı birlikte kapıdan dışarı çevirip kalçanızdan dönerek ayağa kalkın.',
    ],
    doList: [
      'Uzun yolculukta düzenli su içilerek disk hidrasyonu desteklenir.',
      'İnişte ve binişte gövde burulmaz.',
    ],
    dontList: [
      '3–4 saat kesintisiz direksiyon başında kalmayın.',
      'Tek bacağı dışarı atıp gövdeyi çevirerek araçtan inmeyin.',
    ],
    cautions: 'Geriye esneme bacağa yayılan ağrıyı artırırsa esneme yapmayın, sadece yürüyüş yapın.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Kısa 5 dakikalık molalar yolculuk sonrası bel tutulmasını önlemenin altın anahtarıdır.',
    frequencyHint: 'Her 90–120 dakikalık sürüşte',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'skolyoz', 'hamilelik', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= UYKU & YATAK ERGONOMİSİ (4) =================
  {
    id: 'dl_uyku_sirtustu',
    title: 'Sırtüstü Yatışta Diz Altı Yastık ile Bel Boşluğu Rahatlatma',
    category: 'uyku_yatak',
    occupations: ['Tüm Bireyler', 'Bel Fıtığı', 'Ofis Çalışanı'],
    targetRegions: ['Bel', 'Boyun', 'Kalça'],
    svgAnimationType: 'pelvic_tilt',
    summary:
      'Sırtüstü bacaklar düz yatarken kalça fleksörleri beli yukarı çekerek boşluğu artırır. Diz altına konulan yastık beli anında rahatlatır.',
    steps: [
      'Sırtüstü yattığınızda iki dizinizin altına orta kalınlıkta bir yastık veya rulo battaniye koyun.',
      'Boyun yastığınızın yalnızca başınızı değil, boyun kavisinizi de tam doldurduğundan emin olun.',
      'Kollarınızı gövde yanında rahat veya göğüs üzerinde gevşek bırakın.',
    ],
    doList: [
      'Bel omurları yatağa yumuşakça oturur.',
      'Sabah tutukluğu ve gece bel ağrısı azalır.',
    ],
    dontList: [
      'Sırtüstü yatarken çok yüksek çift yastık kullanmayın.',
      'Hamilelikte (16. haftadan sonra) uzun süre düz sırtüstü yatmayın.',
    ],
    cautions: 'Hamilelikte sırtüstü yerine sol yan yatış ve diz arası yastık tercih edilmelidir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Akut bel ağrısında diz altı yastık gece uykusunu çok rahatlatır.',
    frequencyHint: 'Her gece sırtüstü yatarken',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'dogum_sonrasi', 'diz_meniskus', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_uyku_yan',
    title: 'Yan Yatışta Diz Arası Yastık ve Omurga Hizalama',
    category: 'uyku_yatak',
    occupations: ['Tüm Bireyler', 'Hamileler', 'Bel & Kalça Ağrısı'],
    targetRegions: ['Bel', 'Kalça', 'Diz', 'Boyun'],
    svgAnimationType: 'clamshell',
    summary:
      'Yan yatarken üstteki bacağın öne düşmesi leğen kemiğini ve bel omurlarını gece boyunca burkar. Diz arası yastık bu burkulmayı sıfırlar.',
    steps: [
      'Dizlerinizi hafifçe (cenin pozisyonuna yakın ama aşırı kıvrılmadan) bükün.',
      'İki diziniz ve ayak bilekleriniz arasına orta sertlikte bir yastık yerleştirin.',
      'Baş yastığınızın yüksekliğini omuz genişliğinize göre seçin; burun-çene-göğüs kemiği aynı düz çizgide olmalıdır.',
      'Hamilelikte tercihen sol yan yatın ve karın altına ince bir destek yastığı ekleyin.',
    ],
    doList: [
      'Omurga baştan kuyruk sokumuna düz yatay çizgide kalır.',
      'Kalça eklemi ve siyatik sinir gerilmez.',
    ],
    dontList: [
      'Alçak/çökmüş yastıkta başı yana düşürerek uyumayın.',
      'Üst bacağı yastıksız yatağa öne doğru sarkıtmayın.',
    ],
    cautions: 'Omuz ağrısı olanlar ağrılı omzun üzerine yatmamalı, üstteki kol altına da küçük bir yastık almalıdır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Kaliteli uyku omurganın kendini onardığı en değerli zamandır; diz arası yastığı mutlaka deneyin.',
    frequencyHint: 'Her gece yan yatarken',
    safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'boyun_fitigi', 'diz_meniskus', 'skolyoz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_yastik_secim',
    title: 'Boyun Fıtığı ve Düzleşmesinde Doğru Yastık Yüksekliği',
    category: 'uyku_yatak',
    occupations: ['Boyun Ağrısı', 'Ofis Çalışanı', 'Tüm Bireyler'],
    targetRegions: ['Boyun', 'Omuz'],
    svgAnimationType: 'chin_tuck',
    summary:
      'Boynu havada bırakan veya çeneyi göğse bastıran yastıklar gece boyunca boyun kaslarının kasılmasına ve sabah baş ağrısına yol açar.',
    steps: [
      'Yastığın alt kenarı omuzlarınıza değmeli; omuzlarınız yastığın üstüne çıkmamalıdır.',
      'Sırtüstü yatışta orta-alçak, yan yatışta ise omuz genişliğini dolduran orta-yüksek yastık kullanın.',
      'Yüzüstü yatmaktan kaçının; bu pozisyon boynu saatlerce maksimum dönüşte kilitler.',
    ],
    doList: [
      'Visko/ortopedik konturlu yastık boyun boşluğunu destekler.',
      'Sabah boyun tutulması ve omuz gerginliği belirgin azalır.',
    ],
    dontList: [
      'Çift yastık üst üste koyup boynunuzu bükmeyin.',
      'Yüzüstü uyuyarak boyun eklemlerini döndürmeyin.',
    ],
    cautions: 'Yeni yastığa alışmak 5–7 gün sürebilir; ani değil kademeli geçiş yapın.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Yastık alırken sırtüstü değil, en çok hangi pozisyonda uyuyorsanız ona göre deneyin.',
    frequencyHint: 'Her gece uyurken',
    safeFor: ['boyun_fitigi', 'kifoz_postur', 'omuz', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_yatak_kalkis',
    title: 'Bel/Boyun Ağrısında Yataktan Güvenli (Log-Roll) Kalkış Tekniği',
    category: 'uyku_yatak',
    occupations: ['Bel Fıtığı', 'Hamileler', 'Doğum Sonrası', 'Tüm Bireyler'],
    targetRegions: ['Bel', 'Boyun', 'Karın'],
    svgAnimationType: 'general',
    summary:
      'Sabah yataktan doğrudan mekik çeker gibi kalkmak disk içi basıncı aniden yükseltir. "Kütük gibi yuvarlanma" (Log-Roll) tekniği en güvenli kalkıştır.',
    steps: [
      'Sırtüstü yatarken dizlerinizi büküp ayak tabanlarınızı yatağa basın.',
      'Omuzlarınız ve kalçanız aynı anda dönecek şekilde tüm gövdenizle yan tarafınıza dönün.',
      'Ayaklarınızı yatak kenarından aşağı sarkıtırken üstteki eliniz ve alttaki dirseğinizden yeri iterek gövdenizi yan kaldırın.',
      'Yatak kenarında 5–10 saniye oturup dengenizi sağladıktan sonra bacaklarınızdan güç alarak kalkın.',
    ],
    doList: [
      'Yatağa girerken de aynı hareket tersinden uygulanır.',
      'Sabahları kalkmadan önce yatakta birkaç kez derin nefes ve ayak bileği hareketi yapılır.',
    ],
    dontList: [
      'Yataktan doğrudan öne bükülerek (mekik gibi) fırlamayın.',
      'Yalnızca boyun kaslarınızla başınızı yukarı çekmeyin.',
    ],
    cautions: 'Diastasis rekti (karın ayrılması), hamilelik ve bel ameliyatı sonrası zorunlu kalkış tekniğidir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Özellikle sabah ilk 1 saat diskler suyla dolu ve hassas olduğu için bu teknik çok değerlidir.',
    frequencyHint: 'Her yatış ve kalkışta',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'hamilelik', 'dogum_sonrasi', 'skolyoz', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= TELEFON & EKRAN KULLANIMI (2) =================
  {
    id: 'dl_telefon_textneck',
    title: 'Telefon Kullanımında "Text Neck" (Cep Boynu) Önleme & Göz Hizası Tutuşu',
    category: 'telefon_ekran',
    occupations: ['Tüm Bireyler', 'Öğrenci', 'Ofis Çalışanı'],
    targetRegions: ['Boyun', 'Üst Sırt', 'El Bileği', 'Başparmak'],
    svgAnimationType: 'chin_tuck',
    summary:
      'Baş 60° öne eğildiğinde boyun omurlarına yaklaşık 27 kg (8 yaşındaki bir çocuğun ağırlığı kadar) ek yük biner.',
    steps: [
      'Telefonu bel veya göbek hizasında tutmak yerine dirseklerinizi gövdenize yaslayıp ekranı göğüs-göz hizasına kaldırın.',
      'Gözlerinizle hafif aşağı bakarak çenenizi öne uzatmadan boynunuzu dik tutun.',
      'Uzun mesajları tek başparmakla yazmak yerine iki elle tutun veya sesli dikte kullanın.',
    ],
    doList: [
      'Her 15–20 dakikada baş geriye hafif çekilir (Chin Tuck).',
      'İki el veya telefon tutucu stand kullanılarak başparmak korunur.',
    ],
    dontList: [
      'Başınızı göğsünüze düşürerek saatlerce sosyal medya kaydırmayın.',
      'Telefonu omuz ile kulak arasına sıkıştırarak konuşmayın.',
    ],
    cautions: 'Elde uyuşma veya kürek kemiği arasında yanma varsa ekran süresi aralıklarla bölünmelidir.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Telefonu yalnızca 10–15 cm yukarı kaldırmak boyun yükünü yarı yarıya azaltır.',
    frequencyHint: 'Her telefon kullanımında',
    safeFor: ['boyun_fitigi', 'kifoz_postur', 'skolyoz', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_yatak_tablet',
    title: 'Yatakta veya Koltukta Tablet/Telefon İzleme Ergonomisi',
    category: 'telefon_ekran',
    occupations: ['Öğrenci', 'Tüm Bireyler'],
    targetRegions: ['Boyun', 'Bel', 'Üst Sırt'],
    svgAnimationType: 'wall_angel',
    summary:
      'Yatakta boynun altına çift yastık koyup eğik şekilde dizi/video izlemek hem boyun fıtığı hem bel ağrısının en gizli sebeplerindendir.',
    steps: [
      'Koltukta oturuyorsanız belinize mutlaka küçük bir yastık destekleyin ve ayaklarınızı yere veya pufa basın.',
      'Tablet izlerken dizleriniz üzerine ince bir yastık veya tablet standı koyarak ekranı yükseltin.',
      'Yatakta uzun süre izleme yapacaksanız baş-boyun-bel hattını koruyan eğimli destek yastığı kullanın.',
    ],
    doList: [
      'Uzun videolar masa veya dik destekli koltukta izlenir.',
      'Pozisyon her 20–30 dakikada değiştirilir.',
    ],
    dontList: [
      'Yatakta yüzüstü dirseklere dayanıp başı geriye atarak ekran izlemeyin.',
      'Kanepede kaykılarak boyun kırık şekilde saatlerce kalmayın.',
    ],
    cautions: 'Sabah boyun tutulması ve kol uyuşması varsa yatakta telefon/tablet kullanımı bırakılmalıdır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Yatakta 15 dakikadan fazla ekran izlememek hem omurganızı hem uyku kalitenizi korur.',
    frequencyHint: 'Dinlenme ve video izleme sırasında',
    safeFor: ['boyun_fitigi', 'bel_fitigi', 'kifoz_postur', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= HAMİLELİK & YENİ ANNE BAKIMI (2 — Kadınlara Özel) =================
  {
    id: 'dl_bebek_kaldirma',
    title: 'Bebeği Beşikten ve Yerden Bel Koruyarak Kucağa Alma',
    category: 'hamilelik_anne',
    occupations: ['Yeni Anne', 'Hamile / Doğum Sonrası'],
    targetRegions: ['Bel', 'Omuz', 'El Bileği', 'Pelvis'],
    svgAnimationType: 'glute_bridge',
    onlyForFemale: true,
    summary:
      'Günde onlarca kez bebeği beşikten veya yerden belden eğilerek almak doğum sonrası bel ağrısının ve diastasisin en yaygın nedenidir.',
    steps: [
      'Beşik kenarı ayarlanabiliyorsa indirerek mesafeyi kısaltın; gövdenizi beşiğe en yakın konuma getirin.',
      'Ayaklarınızı omuz genişliğinde açın, dizlerinizi ve kalçanızı bükerek alçalın.',
      'Bebeği önce gövdenize tamamen yaklaştırın, nefes verirken bacaklarınızdan güç alarak kalkın.',
      'Bebeği taşırken tek kalçanızın üzerine oturtmak yerine iki kolla dengeli veya ergonomik kanguru ile taşıyın.',
    ],
    doList: [
      'Yerden kaldırırken tek diz üstüne çömelip kalkma (lunge) kullanılır.',
      'Karın ve pelvik taban nefes verişle hafif desteklenir.',
    ],
    dontList: [
      'Bebeği kollarınız düz uzanmış halde belinizden eğilerek kaldırmayın.',
      'Bebeği hep aynı kalçada taşıyıp omurgayı yana bükmeyin.',
    ],
    cautions: 'Sezaryen sonrası ilk 6–8 haftada bebek dışındaki ağır nesnelerden kaçının.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Her kaldırışta "önce sarıl, sonra kalk" alışkanlığı belinizi ve sırtınızı korur.',
    frequencyHint: 'Bebeği her kucağa alışta',
    safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_emzirme_pozisyon',
    title: 'Emzirme Pozisyonunda Sırt, Boyun ve Bilek Desteği',
    category: 'hamilelik_anne',
    occupations: ['Yeni Anne', 'Doğum Sonrası'],
    targetRegions: ['Boyun', 'Üst Sırt', 'El Bileği', 'Bel'],
    svgAnimationType: 'scapular_retraction',
    onlyForFemale: true,
    summary:
      'Bebeğe doğru eğilerek emzirmek yerine "bebeği göğse getirmek" annedeki boyun, sırt ve anne bileği (De Quervain) ağrılarını önler.',
    steps: [
      'Arkanızı tam destekleyen rahat bir koltuğa oturun, belinize ve ayak altınıza destek koyun.',
      'Kucağınıza sert bir emzirme yastığı veya katlanmış yastık koyarak bebeği göğüs hizanıza yükseltin.',
      'Omuzlarınızı geriye ve aşağı gevşetin; bebeğin başını el bileğinizi aşırı bükmeden ön kolunuzla destekleyin.',
    ],
    doList: [
      'Her emzirmede sırt ve ayak desteği kullanılır.',
      'Göğsünüzü değil bebeğinizi yastıkla yükseltirsiniz.',
      'Emzirme sonrası 30 saniye kürek kemiği sıkma ve omuz esnetme yapılır.',
    ],
    dontList: [
      'Boynunuzu tamamen aşağı düşürüp saatlerce hareketsiz kalmayın.',
      'Başparmak ve bileği gererek bebeğin kafasını saatlerce desteklemeyin.',
    ],
    cautions: 'Başparmak kökünde batıcı ağrı (De Quervain) hissederseniz erken dönemde fizyoterapistinize danışın.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Emzirme koltuğunun yanında her zaman bir bardak su ve küçük bir bel yastığı bulundurun.',
    frequencyHint: 'Her emzirme ve biberon beslenmesinde',
    safeFor: ['hamilelik', 'dogum_sonrasi', 'boyun_fitigi', 'kifoz_postur', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },

  // ================= GÜNLÜK HAREKET ALIŞKANLIKLARI (2) =================
  {
    id: 'dl_ayakkabi_merdiven',
    title: 'Ayakkabı/Çorap Giyme ve Merdiven İnip Çıkmada Diz-Bel Koruma',
    category: 'gunluk_alis',
    occupations: ['Tüm Bireyler', 'Bel Fıtığı', 'Diz Menisküs'],
    targetRegions: ['Bel', 'Diz', 'Kalça'],
    svgAnimationType: 'general',
    summary:
      'Sabah ayakkabı bağlamak için eğilmek ve merdivende dizi içe kaçırmak günlük hayatın en sık ağrı tetikleyicilerindendir.',
    steps: [
      'Çorap ve ayakkabı giyerken mutlaka oturun; ayağınızı diğer dizinizin üstüne alın veya uzun saplı çekecek kullanın.',
      'Merdiven çıkarken diz kapağınızı ayak parmak uçlarınızla aynı yönde tutun ve ağırlığı topuk/kalçadan verin.',
      'Ağrılı diz varsa "iyileşmiş/sağlam bacakla çık, ağrılı bacakla in" kuralını uygulayın.',
    ],
    doList: [
      'Çekecek ve oturma taburesi kapı girişinde hazır bulundurulur.',
      'Merdivende gerektiğinde tırabzandan hafif destek alınır.',
    ],
    dontList: [
      'Ayakta dizler düzken öne eğilip ayakkabı bağlamayın.',
      'Merdiven inerken koşar adım veya dizleri içe bükerek inmeyin.',
    ],
    cautions: 'Akut menisküs kilitlenmesinde merdiven çıkışı mümkün olduğunca sınırlandırılmalıdır.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: Uzun saplı bir ayakkabı çekeceği sabahları belinizi korumanın en pratik yoludur.',
    frequencyHint: 'Günlük giyinme ve merdiven kullanımında',
    safeFor: ['bel_fitigi', 'diz_meniskus', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
  {
    id: 'dl_oksurme_canta',
    title: 'Çanta Taşıma Dengesi ve Öksürme/Hapşırmada Bel Kilidi Tekniği',
    category: 'gunluk_alis',
    occupations: ['Tüm Bireyler', 'Öğrenci', 'Ofis Çalışanı'],
    targetRegions: ['Bel', 'Boyun', 'Omuz'],
    svgAnimationType: 'pelvic_tilt',
    summary:
      'Öne eğik halde hapşırmak ani disk fıtıklaşmalarının sürpriz sebebidir. Tek omuz çanta ise omurga eğriliğini ve omuz ağrısını artırır.',
    steps: [
      'Hapşırırken veya öksürürken öne eğilmek yerine gövdenizi dikleştirip başınızı hafif yana/yukarı yönlendirin ve karnınızı nazikçe sıkın.',
      'Çanta seçerken hafif ve çift askılı sırt çantası veya çapraz takılan orta boy çanta tercih edin.',
      'Çantanızın toplam ağırlığı vücut ağırlığınızın %10’unu geçmemelidir.',
    ],
    doList: [
      'Öksürme anında bel düz ve core kası hafif aktiftir.',
      'Omuz çantası kullanılıyorsa sık sık omuz değiştirilir.',
    ],
    dontList: [
      'Belinizi bükerek veya otururken öne eğilerek hapşırmayın.',
      'Ağır laptop çantasını hep aynı omuzda taşımayın.',
    ],
    cautions: 'Bel fıtığında hapşırırken bacağa vuran elektriklenme olursa başı dik tutma kuralına sıkı uyun.',
    clinicianNote: 'Fzt. Hilal Kaleli Notu: "Hapşırırken duvara/yukarı bak" alışkanlığı ani bel tutulmalarını önler.',
    frequencyHint: 'Günlük yaşamın her anında',
    safeFor: ['bel_fitigi', 'boyun_fitigi', 'skolyoz', 'kifoz_postur', 'hamilelik', 'dogum_sonrasi', 'eklem_dostu'],
    source: 'Fzt. Hilal Kaleli Klinik • Ergonomi Kütüphanesi',
  },
];
