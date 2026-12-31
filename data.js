// Справочники и начальные данные демонстрации. Все люди, компании и заказы вымышлены.
const CATS = [
  ["shirokoformatnaya", "Широкоформатная печать", "Кең форматты баспа", "wide"], ["interernaya", "Интерьерная печать", "Интерьерлік баспа", "interior"], ["konstrukcii", "Наружная реклама", "Сыртқы жарнама", "outdoor"],
  ["plotternaya-rezka", "Плоттерная резка", "Плоттермен кесу", "plotter"], ["rezka-materialov", "Лазерная резка", "Лазермен кесу", "laser"], ["montazh", "Монтаж и установка", "Монтаж және орнату", "mount"], ["vyveski", "Вывески", "Маңдайшалар", "signs"],
  ["bannery-pechat", "Печать баннеров", "Баннер басу"], ["postery", "Печать постеров", "Постер басу"], ["laminaciya", "Ламинация", "Ламинаттау"], ["lyuversy", "Установка люверсов", "Люверс орнату"], ["korob", "Световые короба", "Жарық қораптары"], ["bukvy", "Объёмные буквы", "Көлемді әріптер"], ["tablichki", "Таблички", "Тақтайшалар"], ["makety", "Разработка макетов", "Макет әзірлеу"],
];
const MCATS = [["m-bannery", "Баннеры", "Баннерлер"], ["m-plenki", "Самоклеящиеся плёнки", "Өздігінен жабысатын пленкалар"], ["m-pvh", "ПВХ", "ПВХ"], ["m-akril", "Акрил", "Акрил"], ["m-led", "LED-комплектующие", "LED жинақтауыштары"], ["m-profili", "Металлические профили", "Металл профильдер"], ["m-krepezh", "Крепёж и расходные материалы", "Бекіткіштер мен шығын материалдары"]];
const CITIES = [["astana", "Астана", "Астана"], ["almaty", "Алматы", "Алматы"], ["shymkent", "Шымкент", "Шымкент"], ["karaganda", "Караганда", "Қарағанды"], ["aktobe", "Актобе", "Ақтөбе"], ["atyrau", "Атырау", "Атырау"], ["pavlodar", "Павлодар", "Павлодар"], ["kostanay", "Костанай", "Қостанай"]];

const HOUR = 36e5, DAY = 24 * HOUR;
function seed() {
  const now = Date.now(), ago = (d) => now - d * DAY;
  const users = {
    aleksey: { role: "customer", name: "Алексей", phone: "+7 700 555 01 01" },
    aigerim: { role: "customer", name: "Айгерим", phone: "+7 700 555 01 02" },
    astana: { role: "contractor", name: "Ержан", company: "Astana Reklama", ok: "verified", phone: "+7 700 555 02 01", about: "Вывески, световые короба и объёмные буквы с монтажом.", gear: "Лазерный станок 1,3 × 2,5 м\nФрезерный станок\nАвтовышка 18 м", cats: ["vyveski", "korob", "bukvy", "montazh", "konstrukcii", "bannery-pechat"] },
    printpro: { role: "contractor", name: "Данияр", company: "Print Pro", ok: "verified", phone: "+7 700 555 02 02", about: "Широкоформатная и интерьерная печать, баннеры, плёнки. Собственный цех.", gear: "Широкоформатный принтер 3,2 м\nЛаминатор 1,6 м\nРежущий плоттер", cats: ["shirokoformatnaya", "bannery-pechat", "interernaya", "postery", "laminaciya", "plotternaya-rezka", "lyuversy"] },
    printcity: { role: "contractor", name: "Марат", company: "Print City", ok: "verified", phone: "+7 700 555 02 03", about: "Полиграфия, постеры и таблички небольшими тиражами.", gear: "Цифровая печатная машина A3+", cats: ["postery", "tablichki"] },
    media: { role: "supplier", name: "Самат", company: "Media Materials", ok: "verified", phone: "+7 700 555 03 01", about: "Баннерные ткани, плёнки и расходные материалы.", cats: ["m-bannery", "m-plenki", "m-krepezh"] },
    signtrade: { role: "supplier", name: "Лаура", company: "SignTrade", ok: "pending", phone: "+7 700 555 03 02", about: "Акрил, ПВХ, LED и алюминиевые профили.", cats: ["m-akril", "m-pvh", "m-led", "m-profili"] },
    admin: { role: "admin", name: "Администратор" },
  };
  const line = (kind, title, price, qty = 1, unit = "компл") => ({ kind, title, price, qty, unit });
  const FULL = ["new", "awaiting_offers", "has_offers", "contractor_selected", "design_review", "design_approved", "estimate_review", "awaiting_payment", "paid", "in_work", "awaiting_acceptance", "awaiting_balance", "completed", "awaiting_payout", "paid_out"];
  const deal = (no, by, con, title, cat, img, m, w, d, daysAgo, until, review, goods) => {
    const items = [...(goods || [line("material", "Материалы", m)]), line("work", "Изготовление", w), ...(d ? [line("delivery", "Доставка и монтаж", d)] : [])];
    const total = m + w + d, fee = Math.round(total * 0.05), path = FULL.slice(0, FULL.indexOf(until) + 1);
    return { no, by, con, type: "proposals", title, desc: title, cat, city: "astana", size: "", qty: 1, unit: "шт", days: 7, budget: null, address: "Астана, демонстрационный адрес", img, docs: [], created: ago(daysAgo + 7), ends: ago(daysAgo + 4), status: until,
      offers: [{ by: con, m, w, d, days: 6, comment: "", st: "ok" }], est: { v: 1, items, days: 6, comment: "", total, fee, bps: 500, pay: total, prepay: m }, prop: null, paid: until === "paid_out" ? total : m, pays: until === "paid_out" ? [{ at: ago(daysAgo + 1), sum: m }, { at: ago(daysAgo), sum: total - m }] : [{ at: ago(daysAgo), sum: m }], designs: [{ v: 1, imgs: [img || "img/posters.webp"], docs: [], text: "", st: "ok", at: ago(daysAgo + 3) }], refunds: [],
      payout: until === "paid_out" ? { sum: total - fee, fee, st: "paid", at: ago(daysAgo - 6) } : null, results: until === "paid_out" ? [img] : [], review: review ? { stars: review[0], text: review[1], st: "ok" } : null, dispute: null, chat: [], sig: { v: 1, by: { [by]: ago(daysAgo + 1), [con]: ago(daysAgo + 1) } },
      hist: path.map((s, i) => [s, ago(daysAgo + 7 - i)]).map(([s, a]) => [s, Math.min(a, now)]) };
  };
  const open = (no, by, type, title, desc, cat, img, size, qty, unit, days, budget, endH, offers) => ({ no, by, con: null, type, title, desc, cat, city: "astana", size, qty, unit, days, budget, address: "Астана, демонстрационный адрес", img, docs: [], created: now - 5 * HOUR, ends: now + endH * HOUR, status: "has_offers", offers, est: null, prop: null, paid: 0, pays: [], refunds: [], payout: null, results: [], review: null, dispute: null, chat: [], hist: [["new", now - 5 * HOUR], ["awaiting_offers", now - 5 * HOUR], ["has_offers", now - 3 * HOUR]] });
  const of = (by, m, w, d, days, comment = "") => ({ by, m, w, d, days, comment, st: "active" });
  return {
    me: null, auth: 1, v: 5, cards: {}, tab: "", lang: "ru", seq: 9, notes: [], fav: {}, drafts: {}, ed: { 8: [line("material", "Материалы", 60000), line("work", "Работа", 90000), line("delivery", "Доставка и монтаж", 20000)] },
    fee: { payer: "contractor", bps: 500 }, cities: CITIES.map((x) => [...x]), cats: CATS.map((x) => [...x]), users,
    orders: [
      deal(1, "aleksey", "printpro", "Баннер на фасад, 4 × 6 м", "bannery-pechat", "img/billboard.webp", 40000, 62000, 18000, 72, "paid_out", [5, "Сделали на день раньше срока, цвета точно по макету."]),
      deal(2, "aigerim", "astana", "Световой короб для аптеки", "korob", "img/coffee.webp", 95000, 130000, 35000, 41, "paid_out", [5, "Аккуратный монтаж, всё подключили сами."]),
      deal(3, "aigerim", "printcity", "Таблички для офиса, 24 шт", "tablichki", null, 20000, 28000, 0, 15, "paid_out", [4, "Качество хорошее, доставку ждали лишний день."]),
      deal(4, "aleksey", "astana", "Вывеска 6 × 2 м с подсветкой и монтажом", "vyveski", "img/coffee.webp", 150000, 300000, 50000, 0, "paid", null, [{ ...line("material", "Акрил молочный 3 мм", 34000, 2, "лист"), pid: 5 }, { ...line("material", "LED-модуль 1,5 Вт, 12 В", 180, 400, "шт"), pid: 6 }, line("material", "Крепёж и расходники", 10000)]),
      open(5, "aleksey", "auction", "Баннерная печать, 3 × 100 м (300 м²)", "Печать уличного баннера одним полотном с проклейкой края и люверсами через 30 см.", "bannery-pechat", "img/billboard.webp", "3 × 100 м", 300, "м²", 2, null, 47, [of("astana", 30000, 25000, 0, 2), of("printpro", 29000, 20500, 0, 2, "Печать в две смены, готовы забрать макет сегодня.")]),
      open(6, "aigerim", "proposals", "Световая вывеска (ресторан)", "Тёплая неоновая надпись на фасад ресторана, крепление к кирпичной стене.", "vyveski", "img/coffee.webp", "2,4 × 1 м", 1, "шт", 5, 320000, 71, [of("astana", 110000, 105000, 35000, 5, "Гарантия на неон 2 года."), of("printpro", 120000, 130000, 30000, 6)]),
      open(7, "aigerim", "auction", "Печать постеров A1 (100 шт.)", "Постеры для выставки, печать с одной стороны, упаковка в тубусы.", "postery", "img/posters.webp", "A1", 100, "шт", 3, null, 71, [of("printcity", 50000, 70000, 0, 3)]),
      { ...open(8, "aleksey", "proposals", "Стенд для выставки, 3 × 2 м", "Мобильный стенд с печатью и подсветкой, монтаж на площадке.", "konstrukcii", "img/posters.webp", "3 × 2 м", 1, "шт", 6, 200000, 40, [{ ...of("printpro", 60000, 90000, 20000, 6), st: "ok" }]), con: "printpro", status: "design_review", designs: [{ v: 1, imgs: ["img/posters.webp"], docs: ["Макет стенда.pdf"], text: "Первый вариант: шрифт и цвета по вашему описанию.", st: "sent", at: now - HOUR }], hist: [["new", now - 5 * HOUR], ["awaiting_offers", now - 5 * HOUR], ["has_offers", now - 4 * HOUR], ["contractor_selected", now - 2 * HOUR], ["design_review", now - HOUR]] },
    ],
    services: [
      { id: 1, by: "astana", cat: "vyveski", title: "Неоновая вывеска под ключ", unit: "шт", price: 95000, min: 1, days: 7, desc: "Гибкий неон на прозрачном акриле, блок питания в комплекте.", img: "img/coffee.webp" },
      { id: 2, by: "printpro", cat: "bannery-pechat", title: "Печать баннера 440 г/м²", unit: "м²", price: 1900, min: 5, days: 2, desc: "Печать 720 dpi, уличные чернила.", img: "img/billboard.webp" },
      { id: 3, by: "printcity", cat: "postery", title: "Печать постеров A1", unit: "шт", price: 1200, min: 10, days: 2, desc: "Плотная бумага 200 г/м², печать с одной стороны.", img: "img/posters.webp" },
      { id: 4, by: "printpro", cat: "laminaciya", title: "Ламинация матовая или глянцевая", unit: "м²", price: 900, min: 5, days: 1, desc: "Холодная ламинация рулоном до 1,5 м.", img: null },
      { id: 5, by: "printpro", cat: "plotternaya-rezka", title: "Плоттерная резка плёнки", unit: "м²", price: 1500, min: 2, days: 1, desc: "Резка по контуру с выборкой.", img: "img/cat-plotter.webp" },
      { id: 6, by: "printpro", cat: "lyuversy", title: "Установка люверсов", unit: "шт", price: 60, min: 50, days: 1, desc: "Люверсы 10 мм, шаг по вашему макету.", img: null },
    ],
    products: [
      { id: 1, by: "media", cat: "m-bannery", title: "Баннерная ткань литая 440 г/м²", unit: "м²", price: 650, opt: [540, 500], min: 50, specs: "Плотность: 440 г/м²\nШирина рулона: 3,2 м\nПоверхность: матовая", stock: "В наличии" },
      { id: 2, by: "media", cat: "m-plenki", title: "Самоклеящаяся плёнка белая глянцевая", unit: "м²", price: 520, opt: [450, 300], min: 10, specs: "Толщина: 100 мкм\nШирина: 1,27 м\nКлей: прозрачный", stock: "В наличии" },
      { id: 3, by: "media", cat: "m-krepezh", title: "Люверсы 10 мм с шайбой", unit: "шт", price: 12, opt: [8, 5000], min: 500, specs: "Материал: латунированная сталь", stock: "В наличии" },
      { id: 4, by: "signtrade", cat: "m-pvh", title: "Лист ПВХ 5 мм", unit: "лист", price: 9800, opt: [8900, 20], min: 1, specs: "Размер: 1,56 × 3,05 м\nТолщина: 5 мм", stock: "В наличии" },
      { id: 5, by: "signtrade", cat: "m-akril", title: "Акрил молочный 3 мм", unit: "лист", price: 34000, opt: [31000, 10], min: 1, specs: "Размер: 2,05 × 3,05 м\nСветопропускание: 30%", stock: "В наличии" },
      { id: 6, by: "signtrade", cat: "m-led", title: "LED-модуль 1,5 Вт, 12 В", unit: "шт", price: 180, opt: [140, 1000], min: 100, specs: "Мощность: 1,5 Вт\nСвет: 6500 К\nЗащита: IP65", stock: "В наличии" },
      { id: 7, by: "signtrade", cat: "m-profili", title: "Алюминиевый профиль для короба 130 мм", unit: "м", price: 2900, opt: null, min: 3, specs: "Ширина: 130 мм\nДлина хлыста: 3 м", stock: "Под заказ" },
    ],
    supplies: [], requests: [{ no: 1, by: "astana", title: "Акрил молочный 3 мм", desc: "Нарезка не нужна, самовывоз возможен.", qty: 20, unit: "лист", order: null, open: true, quotes: { signtrade: null, media: { price: 32500, ship: 15000, days: 3 } } }],
  };
}
