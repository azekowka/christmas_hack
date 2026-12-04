// Curated swipe deck: 80 gift cards (8 per category) with KZT price ranges for Almaty/Astana retail.
import type { BankCard } from "./types";

export const GIFT_BANK: readonly BankCard[] = [
  // tech
  {
    id: "phone-tripod", emoji: "📱", category: "tech", kzt: [4000, 7500],
    ru: { title: "Штатив для телефона", description: "Видео, фото и звонки без рук, легко убирается в сумку" },
    kk: { title: "Телефонға арналған штатив", description: "Бейне, фото және қолсыз қоңырауға ыңғайлы, сөмкеге оңай сыяды" },
    en: { title: "Phone tripod", description: "Hands-free video, photos and calls, small enough for a bag" },
  },
  {
    id: "braided-charging-cable", emoji: "🔌", category: "tech", kzt: [2500, 5000],
    ru: { title: "Прочный зарядный кабель", description: "Не рвётся и не путается, а нужен каждому каждый день" },
    kk: { title: "Берік зарядтау кабелі", description: "Үзілмейді, шатаспайды, әрі күнде керек болады" },
    en: { title: "Braided charging cable", description: "Does not fray or tangle, and everyone needs one every day" },
  },
  {
    id: "wireless-earbuds", emoji: "🎧", category: "tech", kzt: [12000, 25000],
    ru: { title: "Беспроводные наушники", description: "Музыка и подкасты без проводов в дороге и на тренировке" },
    kk: { title: "Сымсыз құлаққап", description: "Жолда да, жаттығуда да сымсыз музыка мен подкаст тыңдауға" },
    en: { title: "Wireless earbuds", description: "Music and podcasts without wires on the road or at the gym" },
  },
  {
    id: "power-bank", emoji: "🔋", category: "tech", kzt: [9000, 18000],
    ru: { title: "Портативный аккумулятор", description: "Телефон не сядет в самый неподходящий момент" },
    kk: { title: "Портативті аккумулятор", description: "Телефон ең қажет сәтте отырып қалмайды" },
    en: { title: "Portable power bank", description: "The phone will not die at the worst possible moment" },
  },
  {
    id: "bluetooth-speaker", emoji: "🔊", category: "tech", kzt: [10000, 24000],
    ru: { title: "Портативная колонка", description: "Хороший звук на прогулке, на кухне и на даче" },
    kk: { title: "Портативті динамик", description: "Серуенде де, асүйде де, саяжайда да жақсы дыбыс береді" },
    en: { title: "Portable Bluetooth speaker", description: "Good sound for a walk, the kitchen or a picnic" },
  },
  {
    id: "smart-watch", emoji: "⌚", category: "tech", kzt: [40000, 90000],
    ru: { title: "Умные часы", description: "Уведомления, пульс и сон на запястье, на каждый день" },
    kk: { title: "Ақылды сағат", description: "Хабарламалар, пульс және ұйқы бақылауы білекте, күнделікті" },
    en: { title: "Smart watch", description: "Notifications, heart rate and sleep tracking on the wrist" },
  },
  {
    id: "e-reader", emoji: "📖", category: "tech", kzt: [45000, 75000],
    ru: { title: "Электронная книга", description: "Целая библиотека в кармане, глаза не устают" },
    kk: { title: "Электронды кітап", description: "Қалтадағы тұтас кітапхана, көз шаршамайды" },
    en: { title: "E-reader", description: "A whole library in your pocket, easy on the eyes" },
  },
  {
    id: "tablet", emoji: "📲", category: "tech", kzt: [80000, 180000],
    ru: { title: "Планшет", description: "Для кино, учёбы, рисования и чтения в одном устройстве" },
    kk: { title: "Планшет", description: "Кино, оқу, сурет салу және кітап оқу бір құрылғыда" },
    en: { title: "Tablet", description: "Movies, study, drawing and reading in a single device" },
  },

  // books
  {
    id: "paperback-novel", emoji: "📚", category: "books", kzt: [3000, 7000],
    ru: { title: "Роман в мягкой обложке", description: "Хорошая история на несколько вечеров под пледом" },
    kk: { title: "Жұмсақ мұқабалы роман", description: "Көрпе астында бірнеше кешке жетерлік жақсы оқиға" },
    en: { title: "Paperback novel", description: "A good story for a few evenings under a blanket" },
  },
  {
    id: "nice-notebook", emoji: "📓", category: "books", kzt: [3000, 6000],
    ru: { title: "Красивый блокнот", description: "Для планов, идей и записей, которые не хочется терять" },
    kk: { title: "Әдемі жазу дәптері", description: "Жоспарға, идеяға және жоғалтқысыз жазбаларға арналған" },
    en: { title: "Beautiful notebook", description: "For plans, ideas and notes you do not want to lose" },
  },
  {
    id: "art-book", emoji: "🎨", category: "books", kzt: [10000, 20000],
    ru: { title: "Альбом по искусству", description: "Большие красивые страницы, которые приятно листать" },
    kk: { title: "Өнер альбомы", description: "Парақтауға ұнамды үлкен әрі әдемі беттер" },
    en: { title: "Art book", description: "Large, beautiful pages that are a joy to flip through" },
  },
  {
    id: "novel-box-set", emoji: "🗃️", category: "books", kzt: [12000, 25000],
    ru: { title: "Подарочный набор книг", description: "Любимая серия в одной коробке, готова к подарку" },
    kk: { title: "Сыйлық кітаптар жинағы", description: "Сүйікті серия бір қорапта, сыйлауға дайын" },
    en: { title: "Book box set", description: "A favourite series in one box, ready to give" },
  },
  {
    id: "cookbook", emoji: "🍳", category: "books", kzt: [8000, 16000],
    ru: { title: "Книга рецептов", description: "Идеи для ужинов и повод наконец приготовить что-то новое" },
    kk: { title: "Рецепттер кітабы", description: "Кешкі асқа идеялар және жаңа тағам жасауға себеп" },
    en: { title: "Cookbook", description: "Dinner ideas and a reason to finally cook something new" },
  },
  {
    id: "personalized-book", emoji: "💌", category: "books", kzt: [25000, 45000],
    ru: { title: "Книга с вашим именем", description: "Именная история, которую не найти в магазине" },
    kk: { title: "Есіміңіз жазылған кітап", description: "Дүкеннен табылмайтын есімдік әңгіме" },
    en: { title: "Personalized storybook", description: "A story with your name in it that you will not find in a shop" },
  },
  {
    id: "book-subscription", emoji: "📦", category: "books", kzt: [30000, 60000],
    ru: { title: "Книжная подписка на год", description: "Каждый месяц новая отобранная книга в почтовой коробке" },
    kk: { title: "Бір жылдық кітап жазылымы", description: "Әр айда таңдалған жаңа кітап қорапта келеді" },
    en: { title: "Year-long book subscription", description: "A hand-picked book arrives in a box every month" },
  },
  {
    id: "collector-book-set", emoji: "🏛️", category: "books", kzt: [65000, 130000],
    ru: { title: "Коллекционное собрание сочинений", description: "Тома в переплёте, которые украсят любую полку" },
    kk: { title: "Коллекциялық шығармалар жинағы", description: "Кез келген сөреге сән беретін мұқабалы томдар" },
    en: { title: "Collector's edition set", description: "Bound volumes that will make any shelf look good" },
  },

  // home
  {
    id: "scented-candle", emoji: "🕯️", category: "home", kzt: [4000, 9000],
    ru: { title: "Ароматическая свеча", description: "Тёплый запах и уют в доме на долгие вечера" },
    kk: { title: "Хош иісті шам", description: "Үйге жылы иіс пен жайлылық сыйлайды" },
    en: { title: "Scented candle", description: "A warm scent and coziness for long evenings" },
  },
  {
    id: "plant-in-pot", emoji: "🪴", category: "home", kzt: [3000, 8000],
    ru: { title: "Растение в горшке", description: "Неприхотливая зелень, которая оживит подоконник" },
    kk: { title: "Құмырадағы өсімдік", description: "Күтімі жеңіл, терезе алдын жандандыратын жасыл өсімдік" },
    en: { title: "Plant in a pot", description: "Easy-care greenery that brightens up a windowsill" },
  },
  {
    id: "throw-blanket", emoji: "🧣", category: "home", kzt: [9000, 20000],
    ru: { title: "Мягкий плед", description: "Укутаться с книгой или сериалом, когда за окном холодно" },
    kk: { title: "Жұмсақ жамылғы", description: "Сыртта суық кезде кітап немесе сериалмен оранып отыруға" },
    en: { title: "Soft throw blanket", description: "For wrapping up with a book or a show when it is cold outside" },
  },
  {
    id: "table-lamp", emoji: "💡", category: "home", kzt: [10000, 22000],
    ru: { title: "Настольная лампа с тёплым светом", description: "Мягкий свет для чтения и рабочего стола" },
    kk: { title: "Жылы жарықты үстел шамы", description: "Оқуға және жұмыс үстеліне арналған жұмсақ жарық" },
    en: { title: "Warm-light table lamp", description: "Soft light for reading and for the desk" },
  },
  {
    id: "aroma-diffuser", emoji: "🌿", category: "home", kzt: [8000, 16000],
    ru: { title: "Аромадиффузор с маслами", description: "Увлажняет воздух и дарит спокойный запах в комнате" },
    kk: { title: "Майлы хош иіс диффузоры", description: "Ауаны ылғалдап, бөлмеге тыныш иіс береді" },
    en: { title: "Aroma diffuser with oils", description: "Humidifies the air and fills the room with a calm scent" },
  },
  {
    id: "linen-bedding-set", emoji: "🛏️", category: "home", kzt: [25000, 50000],
    ru: { title: "Льняной комплект белья", description: "Дышащая ткань, которая с каждой стиркой мягче" },
    kk: { title: "Зығыр төсек жабдығы", description: "Әр жуған сайын жұмсара түсетін тыныс алатын мата" },
    en: { title: "Linen bedding set", description: "A breathable fabric that gets softer with every wash" },
  },
  {
    id: "air-purifier", emoji: "🌬️", category: "home", kzt: [30000, 60000],
    ru: { title: "Очиститель воздуха", description: "Чистый воздух в комнате, особенно зимой в городе" },
    kk: { title: "Ауа тазартқыш", description: "Бөлмедегі таза ауа, әсіресе қалада қыста" },
    en: { title: "Air purifier", description: "Cleaner air in the room, especially in the city in winter" },
  },
  {
    id: "robot-vacuum", emoji: "🤖", category: "home", kzt: [70000, 150000],
    ru: { title: "Робот-пылесос", description: "Уборка идёт сама, а у вас появляется свободное время" },
    kk: { title: "Робот-шаңсорғыш", description: "Жинау өздігінен жүреді, ал сізге бос уақыт қалады" },
    en: { title: "Robot vacuum cleaner", description: "The floor cleans itself and you get free time back" },
  },

  // care
  {
    id: "hand-cream-set", emoji: "🧴", category: "care", kzt: [3000, 7000],
    ru: { title: "Набор кремов для рук", description: "Спасение для кожи в сухую и морозную погоду" },
    kk: { title: "Қолға арналған кремдер жинағы", description: "Құрғақ әрі аязды күндері теріге жәрдем" },
    en: { title: "Hand cream set", description: "Rescue for skin in dry, frosty weather" },
  },
  {
    id: "sheet-mask-box", emoji: "🧖", category: "care", kzt: [3000, 6500],
    ru: { title: "Набор тканевых масок", description: "Маленький домашний спа-вечер для лица" },
    kk: { title: "Маталы маскалар жинағы", description: "Бет терісіне арналған шағын үйдегі спа кеші" },
    en: { title: "Sheet mask box", description: "A small at-home spa evening for the face" },
  },
  {
    id: "bath-gift-set", emoji: "🛁", category: "care", kzt: [8000, 16000],
    ru: { title: "Набор для ванны", description: "Соль, пена и бомбочки для долгого тёплого отдыха" },
    kk: { title: "Ваннаға арналған жинақ", description: "Ұзақ жылы демалысқа тұз, көбік және бомбалар" },
    en: { title: "Bath gift set", description: "Salts, foam and bath bombs for a long warm soak" },
  },
  {
    id: "silk-pillowcase", emoji: "😴", category: "care", kzt: [9000, 18000],
    ru: { title: "Шёлковая наволочка", description: "Бережна к коже и волосам, спать приятнее" },
    kk: { title: "Жібек жастық тысы", description: "Тері мен шашқа мейірімді, ұйықтау жағымды" },
    en: { title: "Silk pillowcase", description: "Gentle on skin and hair, and it makes sleep nicer" },
  },
  {
    id: "skincare-set", emoji: "✨", category: "care", kzt: [12000, 25000],
    ru: { title: "Набор для ухода за лицом", description: "Базовый уход в красивой коробке для ежедневной рутины" },
    kk: { title: "Бетке күтім жинағы", description: "Күнделікті күтімге арналған әдемі қораптағы негізгі құралдар" },
    en: { title: "Face skincare set", description: "Daily basics in a pretty box for a simple routine" },
  },
  {
    id: "massage-gun-mini", emoji: "💆", category: "care", kzt: [25000, 50000],
    ru: { title: "Массажёр для шеи и плеч", description: "Снимает напряжение после долгого дня за компьютером" },
    kk: { title: "Мойын мен иыққа арналған массажер", description: "Компьютердегі ұзақ күннен кейін кернеуді басады" },
    en: { title: "Neck and shoulder massager", description: "Eases tension after a long day at the computer" },
  },
  {
    id: "ionic-hair-dryer", emoji: "💇", category: "care", kzt: [30000, 60000],
    ru: { title: "Фен с ионизацией", description: "Быстрая сушка и гладкие волосы без лишнего вреда" },
    kk: { title: "Иондағыш шаш кептіргіш", description: "Шашты тез кептіріп, зиянсыз тегістейді" },
    en: { title: "Ionic hair dryer", description: "Fast drying and smooth hair with less damage" },
  },
  {
    id: "seat-massager", emoji: "🪑", category: "care", kzt: [70000, 140000],
    ru: { title: "Массажная накидка на кресло", description: "Расслабляет спину после работы прямо дома" },
    kk: { title: "Креслоға арналған массаж жабындысы", description: "Жұмыстан кейін арқаны үйде босаңсытады" },
    en: { title: "Massage seat cushion", description: "Relaxes the back after work, right at home" },
  },

  // food
  {
    id: "dark-chocolate-box", emoji: "🍫", category: "food", kzt: [3000, 7000],
    ru: { title: "Набор шоколада ручной работы", description: "Небольшая сладкая радость к чаю или кофе" },
    kk: { title: "Қолдан жасалған шоколад жинағы", description: "Шай мен кофеге қосымша шағын тәтті қуаныш" },
    en: { title: "Handmade chocolate box", description: "A small sweet treat for tea or coffee time" },
  },
  {
    id: "tea-sampler", emoji: "🍵", category: "food", kzt: [3500, 7500],
    ru: { title: "Дегустационный набор чая", description: "Несколько сортов, чтобы найти свой любимый вкус" },
    kk: { title: "Шайдың дегустациялық жинағы", description: "Өз сүйікті дәміңді табуға арналған бірнеше сорт" },
    en: { title: "Tea tasting set", description: "A handful of varieties to find a new favourite" },
  },
  {
    id: "specialty-coffee-set", emoji: "☕", category: "food", kzt: [8000, 16000],
    ru: { title: "Набор спешелти-кофе", description: "Свежеобжаренные зёрна из разных стран в одной коробке" },
    kk: { title: "Спешелти кофе жинағы", description: "Әр елдің жаңа қуырылған дәндері бір қорапта" },
    en: { title: "Specialty coffee set", description: "Freshly roasted beans from different origins in one box" },
  },
  {
    id: "nuts-dried-fruit-basket", emoji: "🥜", category: "food", kzt: [10000, 20000],
    ru: { title: "Корзина орехов и сухофруктов", description: "Полезное угощение для всей семьи и гостей" },
    kk: { title: "Жаңғақ пен кептірілген жеміс себеті", description: "Бүкіл отбасы мен қонақтарға пайдалы дәм" },
    en: { title: "Nuts and dried fruit basket", description: "A wholesome treat for the whole family and guests" },
  },
  {
    id: "gourmet-snack-box", emoji: "🧀", category: "food", kzt: [9000, 18000],
    ru: { title: "Гурме-коробка закусок", description: "Сыры, джемы и крекеры для уютного вечера с друзьями" },
    kk: { title: "Гурме тіскебасар қорабы", description: "Достармен жайлы кешке ірімшік, джем және крекер" },
    en: { title: "Gourmet snack box", description: "Cheeses, jams and crackers for a cozy evening with friends" },
  },
  {
    id: "fondue-set", emoji: "🫕", category: "food", kzt: [25000, 50000],
    ru: { title: "Электрический набор для фондю", description: "Сыр или шоколад на столе, и вечер получается особенным" },
    kk: { title: "Фондюге арналған электр жинағы", description: "Үстелде ірімшік не шоколад, кеш ерекше өтеді" },
    en: { title: "Electric fondue set", description: "Cheese or chocolate on the table makes the evening special" },
  },
  {
    id: "premium-gift-hamper", emoji: "🧺", category: "food", kzt: [30000, 55000],
    ru: { title: "Большая подарочная корзина", description: "Сладости, чай, мёд и деликатесы в красивой упаковке" },
    kk: { title: "Үлкен сыйлық себеті", description: "Тәттілер, шай, бал және дәмді тағамдар әдемі орамада" },
    en: { title: "Large gift hamper", description: "Sweets, tea, honey and delicacies in handsome packaging" },
  },
  {
    id: "home-espresso-machine", emoji: "🫘", category: "food", kzt: [70000, 150000],
    ru: { title: "Домашняя кофемашина", description: "Хороший эспрессо по утрам без похода в кофейню" },
    kk: { title: "Үйге арналған кофе машинасы", description: "Таңертең кофеханаға бармай-ақ жақсы эспрессо" },
    en: { title: "Home espresso machine", description: "A proper espresso in the morning without a café trip" },
  },

  // hobby
  {
    id: "puzzle-1000", emoji: "🧩", category: "hobby", kzt: [4000, 8000],
    ru: { title: "Пазл на 1000 деталей", description: "Спокойное занятие на выходные, которое собирают вместе" },
    kk: { title: "1000 бөлшекті пазл", description: "Демалыс күнгі бірге жинайтын тыныш шаруа" },
    en: { title: "1000-piece puzzle", description: "A calm weekend project you can build together" },
  },
  {
    id: "watercolor-set", emoji: "🖌️", category: "hobby", kzt: [4000, 8000],
    ru: { title: "Набор акварели с кистями", description: "Всё нужное, чтобы попробовать рисовать без давления" },
    kk: { title: "Акварель мен қылқалам жинағы", description: "Қысымсыз сурет салып көруге қажеттінің бәрі бар" },
    en: { title: "Watercolor set with brushes", description: "Everything needed to try painting with no pressure" },
  },
  {
    id: "board-game", emoji: "🎲", category: "hobby", kzt: [10000, 22000],
    ru: { title: "Настольная игра", description: "Вечер без телефонов с друзьями или семьёй" },
    kk: { title: "Үстел ойыны", description: "Достармен немесе отбасымен телефонсыз өтетін кеш" },
    en: { title: "Board game", description: "A phone-free evening with friends or family" },
  },
  {
    id: "embroidery-kit", emoji: "🧵", category: "hobby", kzt: [8000, 16000],
    ru: { title: "Набор для вышивки", description: "Нитки, канва и схема, чтобы сделать картину своими руками" },
    kk: { title: "Кесте тігу жинағы", description: "Өз қолыңмен сурет жасауға жіп, кенеп және сызба" },
    en: { title: "Embroidery kit", description: "Thread, canvas and pattern to make a picture by hand" },
  },
  {
    id: "building-set", emoji: "🧱", category: "hobby", kzt: [12000, 25000],
    ru: { title: "Конструктор для взрослых", description: "Медитативная сборка, после которой остаётся красивая модель" },
    kk: { title: "Ересектерге арналған конструктор", description: "Жинаған соң әдемі модель қалатын медитативті іс" },
    en: { title: "Building set for adults", description: "Meditative building that leaves you a handsome model" },
  },
  {
    id: "film-camera", emoji: "📷", category: "hobby", kzt: [25000, 55000],
    ru: { title: "Плёночный фотоаппарат", description: "Кадры с настроением и радость ожидания проявки" },
    kk: { title: "Үлдірлі фотоаппарат", description: "Көңіл-күйі бар кадрлар және жағу күтудің қуанышы" },
    en: { title: "Film camera", description: "Frames with a mood and the joy of waiting for the prints" },
  },
  {
    id: "acoustic-ukulele", emoji: "🎸", category: "hobby", kzt: [25000, 50000],
    ru: { title: "Укулеле для начинающих", description: "Небольшой инструмент, на котором быстро играют первые песни" },
    kk: { title: "Бастаушыларға арналған укулеле", description: "Алғашқы әндерді тез ойнауға болатын шағын аспап" },
    en: { title: "Ukulele for beginners", description: "A small instrument you can play first songs on quickly" },
  },
  {
    id: "digital-piano", emoji: "🎹", category: "hobby", kzt: [70000, 150000],
    ru: { title: "Цифровое пианино", description: "Для тех, кто давно хотел научиться играть, с наушниками" },
    kk: { title: "Цифрлық пианино", description: "Көптен бері ойнауды үйренгісі келгендерге, құлаққабымен" },
    en: { title: "Digital piano", description: "For anyone who has long wanted to learn, with headphone jack" },
  },

  // sport
  {
    id: "resistance-bands", emoji: "💪", category: "sport", kzt: [3000, 7000],
    ru: { title: "Набор фитнес-резинок", description: "Лёгкий способ позаниматься дома или в поездке" },
    kk: { title: "Фитнес резеңкелер жинағы", description: "Үйде немесе сапарда жаттығудың жеңіл жолы" },
    en: { title: "Resistance bands set", description: "An easy way to work out at home or while travelling" },
  },
  {
    id: "sports-bottle", emoji: "🥤", category: "sport", kzt: [3000, 7000],
    ru: { title: "Спортивная бутылка", description: "Держит температуру и всегда рядом на тренировке" },
    kk: { title: "Спорттық бөтелке", description: "Температураны сақтайды, жаттығуда әрдайым қасыңда" },
    en: { title: "Sports water bottle", description: "Keeps its temperature and stays close during training" },
  },
  {
    id: "yoga-mat", emoji: "🧘", category: "sport", kzt: [8000, 16000],
    ru: { title: "Коврик для йоги", description: "Нескользящий коврик для растяжки и спокойных тренировок" },
    kk: { title: "Йогаға арналған кілемше", description: "Созылуға және тыныш жаттығуға арналған тайғанамайтын кілемше" },
    en: { title: "Yoga mat", description: "A non-slip mat for stretching and calm workouts" },
  },
  {
    id: "foam-roller", emoji: "🌀", category: "sport", kzt: [8000, 14000],
    ru: { title: "Массажный ролик", description: "Помогает мышцам восстановиться после нагрузки" },
    kk: { title: "Массаж роликі", description: "Жүктемеден кейін бұлшықеттің қалпына келуіне көмектеседі" },
    en: { title: "Foam roller", description: "Helps muscles recover after a workout" },
  },
  {
    id: "gym-bag", emoji: "🎒", category: "sport", kzt: [10000, 22000],
    ru: { title: "Спортивная сумка", description: "Вместительная, с отделением для обуви и мокрых вещей" },
    kk: { title: "Спорт сөмкесі", description: "Сыйымды, аяқ киім мен дымқыл заттарға бөлімі бар" },
    en: { title: "Gym bag", description: "Roomy, with a compartment for shoes and wet gear" },
  },
  {
    id: "running-shoes", emoji: "👟", category: "sport", kzt: [30000, 60000],
    ru: { title: "Беговые кроссовки", description: "Лёгкая амортизация для пробежек и повседневной носки" },
    kk: { title: "Жүгіруге арналған кроссовка", description: "Жүгіруге және күнделікті киюге жеңіл амортизация" },
    en: { title: "Running shoes", description: "Light cushioning for runs and everyday wear" },
  },
  {
    id: "fitness-band", emoji: "⏱️", category: "sport", kzt: [25000, 50000],
    ru: { title: "Фитнес-браслет", description: "Шаги, пульс и тренировки на запястье, заряд на недели" },
    kk: { title: "Фитнес білезік", description: "Қадам, пульс және жаттығу білекте, заряды апталарға жетеді" },
    en: { title: "Fitness band", description: "Steps, pulse and workouts on the wrist, charge lasts weeks" },
  },
  {
    id: "adjustable-dumbbells", emoji: "🏋️", category: "sport", kzt: [65000, 120000],
    ru: { title: "Наборные гантели", description: "Вес меняется за секунду, домашний зал занимает мало места" },
    kk: { title: "Жиналмалы гантельдер", description: "Салмақ секундта өзгереді, үй залы аз орын алады" },
    en: { title: "Adjustable dumbbells", description: "Weight changes in seconds and takes little space at home" },
  },

  // experience
  {
    id: "cinema-tickets", emoji: "🎬", category: "experience", kzt: [4000, 8000],
    ru: { title: "Билеты в кино на двоих", description: "Вечер с попкорном и новым фильмом на большом экране" },
    kk: { title: "Екі адамға кино билеттері", description: "Попкорн мен жаңа фильмі бар үлкен экрандағы кеш" },
    en: { title: "Cinema tickets for two", description: "An evening of popcorn and a new film on the big screen" },
  },
  {
    id: "board-game-cafe", emoji: "♟️", category: "experience", kzt: [4000, 7500],
    ru: { title: "Вечер в настольном кафе", description: "Играть, пить чай и смеяться с друзьями" },
    kk: { title: "Үстел ойындары кафесіндегі кеш", description: "Достармен ойнап, шай ішіп, күлуге" },
    en: { title: "Evening at a board game café", description: "Play, drink tea and laugh with friends" },
  },
  {
    id: "pottery-workshop", emoji: "🏺", category: "experience", kzt: [10000, 20000],
    ru: { title: "Мастер-класс по гончарному делу", description: "Своими руками слепить чашку и забрать её домой" },
    kk: { title: "Қыш құмыра шеберлік сыныбы", description: "Өз қолыңмен тостаған жасап, үйге алып кетуге" },
    en: { title: "Pottery workshop", description: "Shape a cup with your own hands and take it home" },
  },
  {
    id: "escape-room", emoji: "🔐", category: "experience", kzt: [10000, 20000],
    ru: { title: "Квест-комната для компании", description: "Азарт и командная работа на час, который запомнится" },
    kk: { title: "Топқа арналған квест-бөлме", description: "Есте қалатын бір сағатқа арналған қызық пен командалық жұмыс" },
    en: { title: "Escape room for a group", description: "Thrill and teamwork for an hour you will remember" },
  },
  {
    id: "cooking-masterclass", emoji: "👩‍🍳", category: "experience", kzt: [12000, 25000],
    ru: { title: "Кулинарный мастер-класс", description: "Научиться готовить новое блюдо вместе с шефом" },
    kk: { title: "Тағам дайындау шеберлік сыныбы", description: "Аспазбен бірге жаңа тағам жасауды үйрену" },
    en: { title: "Cooking masterclass", description: "Learn to cook a new dish alongside a chef" },
  },
  {
    id: "spa-certificate", emoji: "💆‍♀️", category: "experience", kzt: [25000, 50000],
    ru: { title: "Сертификат в спа", description: "Массаж и отдых, чтобы перезагрузиться после года" },
    kk: { title: "Спаға сертификат", description: "Жыл соңында қайта қалпына келуге массаж бен демалыс" },
    en: { title: "Spa certificate", description: "A massage and some rest to reset after a long year" },
  },
  {
    id: "photo-session", emoji: "📸", category: "experience", kzt: [25000, 50000],
    ru: { title: "Профессиональная фотосессия", description: "Красивые кадры на память, которые приятно пересматривать" },
    kk: { title: "Кәсіби фотосессия", description: "Қайта көруге жағымды, есте қалатын әдемі кадрлар" },
    en: { title: "Professional photo session", description: "Beautiful keepsake photos that are a pleasure to revisit" },
  },
  {
    id: "weekend-getaway", emoji: "🏔️", category: "experience", kzt: [80000, 200000],
    ru: { title: "Выходные в горах на двоих", description: "Отель, горный воздух и никаких дел на пару дней" },
    kk: { title: "Екі адамға тауда демалыс", description: "Қонақүй, тау ауасы және бір-екі күн ешқандай шаруасыз" },
    en: { title: "Weekend in the mountains for two", description: "A hotel, mountain air and no chores for a couple of days" },
  },

  // style
  {
    id: "knitted-beanie", emoji: "🧢", category: "style", kzt: [3000, 7000],
    ru: { title: "Вязаная шапка", description: "Тёплая и стильная вещь на всю зиму" },
    kk: { title: "Тоқылған бөрік", description: "Бүкіл қысқа жылы әрі сәнді зат" },
    en: { title: "Knitted beanie", description: "A warm and stylish piece for the whole winter" },
  },
  {
    id: "fun-socks-set", emoji: "🧦", category: "style", kzt: [3000, 6500],
    ru: { title: "Набор ярких носков", description: "Тёплая мелочь с характером, которая всегда пригодится" },
    kk: { title: "Түрлі-түсті шұлықтар жинағы", description: "Әрдайым керек болатын мінезі бар жылы ұсақ-түйек" },
    en: { title: "Fun socks set", description: "A warm little thing with character that always gets used" },
  },
  {
    id: "wool-scarf", emoji: "🧣", category: "style", kzt: [9000, 20000],
    ru: { title: "Шерстяной шарф", description: "Мягкий и тёплый, пригодится в любую казахстанскую зиму" },
    kk: { title: "Жүн орамал", description: "Жұмсақ әрі жылы, кез келген қазақстандық қыста керек" },
    en: { title: "Wool scarf", description: "Soft and warm, it will help in any Kazakh winter" },
  },
  {
    id: "leather-cardholder", emoji: "💳", category: "style", kzt: [8000, 16000],
    ru: { title: "Кожаный картхолдер", description: "Компактная вещь на каждый день из натуральной кожи" },
    kk: { title: "Былғары карта ұстағыш", description: "Күнделікті қолданатын табиғи былғарыдан шағын зат" },
    en: { title: "Leather cardholder", description: "A compact everyday piece made of genuine leather" },
  },
  {
    id: "sunglasses", emoji: "🕶️", category: "style", kzt: [10000, 24000],
    ru: { title: "Солнцезащитные очки", description: "Классическая форма, которая подходит почти всем" },
    kk: { title: "Күннен қорғайтын көзілдірік", description: "Барлығына дерлік жарасатын классикалық пішін" },
    en: { title: "Sunglasses", description: "A classic shape that suits almost everyone" },
  },
  {
    id: "crossbody-bag", emoji: "👜", category: "style", kzt: [25000, 50000],
    ru: { title: "Сумка через плечо", description: "Аккуратная и вместительная для города и путешествий" },
    kk: { title: "Иыққа асатын сөмке", description: "Қала мен сапарға ыңғайлы, ықшам әрі сыйымды" },
    en: { title: "Crossbody bag", description: "Neat and roomy, good for the city and for trips" },
  },
  {
    id: "classic-wristwatch", emoji: "🕰️", category: "style", kzt: [30000, 60000],
    ru: { title: "Классические наручные часы", description: "Строгий циферблат, подходящий и к делу, и к вечеру" },
    kk: { title: "Классикалық қол сағаты", description: "Іске де, кешке де жарасатын қатаң циферблат" },
    en: { title: "Classic wristwatch", description: "A clean dial that works for both work and evenings out" },
  },
  {
    id: "cashmere-sweater", emoji: "🧶", category: "style", kzt: [65000, 120000],
    ru: { title: "Кашемировый свитер", description: "Невесомое тепло и мягкость, которую хочется носить каждый день" },
    kk: { title: "Кашемир свитер", description: "Салмағы жоқ жылу мен күн сайын киғің келетін жұмсақтық" },
    en: { title: "Cashmere sweater", description: "Weightless warmth and a softness you want to wear every day" },
  },

  // fun
  {
    id: "party-card-game", emoji: "🃏", category: "fun", kzt: [3500, 7500],
    ru: { title: "Карточная игра для вечеринок", description: "Смех на весь вечер, правила понятны за минуту" },
    kk: { title: "Кеш ойнауға арналған карта ойыны", description: "Бүкіл кеш бойы күлкі, ережесін бір минутта түсінесің" },
    en: { title: "Party card game", description: "Laughs all evening, and the rules take a minute to learn" },
  },
  {
    id: "custom-print-mug", emoji: "🥛", category: "fun", kzt: [3000, 6500],
    ru: { title: "Кружка с вашим принтом", description: "Своя шутка или фото, которая согреет утро" },
    kk: { title: "Өз суретіңіз бар кесе", description: "Таңды жылытатын өз әзіліңіз немесе суретіңіз" },
    en: { title: "Mug with a custom print", description: "Your own joke or photo to warm up the morning" },
  },
  {
    id: "star-projector-lamp", emoji: "🌌", category: "fun", kzt: [8000, 16000],
    ru: { title: "Проектор звёздного неба", description: "Превращает потолок в космос, вечером в комнате волшебно" },
    kk: { title: "Жұлдызды аспан проекторы", description: "Төбені ғарышқа айналдырады, кешкісін бөлме ғажайып болады" },
    en: { title: "Starry sky projector", description: "Turns the ceiling into space and the room into a little magic" },
  },
  {
    id: "karaoke-speaker", emoji: "🎤", category: "fun", kzt: [10000, 22000],
    ru: { title: "Колонка с караоке-микрофоном", description: "Домашнее караоке для друзей и семейных праздников" },
    kk: { title: "Караоке микрофоны бар динамик", description: "Достар мен отбасылық мерекеге арналған үй караокесі" },
    en: { title: "Karaoke speaker with microphone", description: "Home karaoke for friends and family gatherings" },
  },
  {
    id: "retro-arcade-console", emoji: "🕹️", category: "fun", kzt: [10000, 22000],
    ru: { title: "Мини-консоль с ретро-играми", description: "Сотни классических игр, чтобы вспомнить детство" },
    kk: { title: "Ретро ойындары бар мини-консоль", description: "Балалықты еске алуға жүздеген классикалық ойын" },
    en: { title: "Retro arcade mini console", description: "Hundreds of classic games to bring childhood back" },
  },
  {
    id: "pocket-photo-printer", emoji: "🖨️", category: "fun", kzt: [25000, 45000],
    ru: { title: "Карманный принтер для фото", description: "Печатает снимки с телефона за секунды, удобно дарить друзьям" },
    kk: { title: "Қалта фото принтері", description: "Телефоннан суретті секундтарда басады, достарға сыйлауға ыңғайлы" },
    en: { title: "Pocket photo printer", description: "Prints photos from your phone in seconds, easy to hand out" },
  },
  {
    id: "instant-camera", emoji: "📸", category: "fun", kzt: [25000, 50000],
    ru: { title: "Камера мгновенной печати", description: "Снимок в руках через минуту, идеально для встреч и поездок" },
    kk: { title: "Лезде басатын камера", description: "Сурет бір минутта қолда, кездесу мен сапарға тамаша" },
    en: { title: "Instant camera", description: "A photo in hand within a minute, great for meetups and trips" },
  },
  {
    id: "handheld-game-console", emoji: "🎮", category: "fun", kzt: [80000, 200000],
    ru: { title: "Портативная игровая консоль", description: "Любимые игры в дороге, на диване и в гостях" },
    kk: { title: "Портативті ойын консолі", description: "Сүйікті ойындар жолда, диванда және қонақта" },
    en: { title: "Handheld game console", description: "Favourite games on the road, the sofa or at a friend's" },
  },
];
