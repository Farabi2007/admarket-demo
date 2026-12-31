// Состояние, маршруты и обработка действий. Всё хранится в браузере посетителя.
const KEY = "admarket-demo-1";
let S, Q = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* хранилище недоступно или заполнено: демо работает до перезагрузки */ } };
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
if (!S?.orders) S = seed();
if (!S.auth) Object.assign(S, { auth: 1, me: null, tab: "" }); // сохранённое до появления входа
if (!S.v) { // сохранённое до появления договора и кошелька
  Object.assign(S, { v: 2, cards: {} });
  for (const o of S.orders) if (o.est) o.sig = { v: o.est.v, by: o.paid ? { [o.by]: o.created, [o.con]: o.created } : {} };
}

if (S.v < 3) { // сохранённое до появления дизайна и оплаты в два этапа: старые сметы оплачиваются целиком
  Object.assign(S, { v: 3 });
  for (const o of S.orders) for (const e of [o.est, o.prop]) if (e) e.prepay = e.pay;
}
if (S.v < 5) { // поставщик получает деньги только после завершения сделки
  S.v = 5; delete S.supPay;
  for (const s of S.supplies) if (s.money?.st === "available" && !["completed", "awaiting_payout", "paid_out", "cancelled"].includes(order(s.order)?.status)) delete s.money;
}
if (S.v < 6) { // договор поставки: подтверждённые, но не отгруженные поставки его ещё не подписали
  S.v = 6;
  for (const s of S.supplies) if (s.st === "confirmed") Object.assign(s, { days: s.days || 2, sig: { at: Date.now(), by: {} } });
}

const $ = (q, r = document) => r.querySelector(q);
let shown = "";
function render() {
  const h = decodeURIComponent(location.hash.slice(1)) || "home", m = h.match(/^(order|contract|deed|edit|pay|chat|service|material|company|request)-(.+)$/);
  const view = m ? () => V[m[1]](m[2]) : Object.hasOwn(V, h) ? V[h] : V.home;
  document.documentElement.lang = S.lang;
  const inside = !!S.users[S.me];
  $("#top").innerHTML = inside ? header() : ""; $("#main").innerHTML = inside ? view() : auth(); $("#bottom").innerHTML = inside ? bottom(h) : "";
  for (const f of document.querySelectorAll("form[data-do]")) for (const e of f.elements) {
    if (!e.name || e.type === "file") continue;
    const id = `${f.dataset.do}-${f.dataset.key}-${e.name}`, d = S.drafts[id]; e.id = e.type === "radio" ? `${id}-${e.value || "all"}` : id;
    if (d === undefined || f.dataset.do === "filter") continue;
    if (e.type === "radio") e.checked = e.value === d; else if (e.type === "checkbox") e.checked = d; else e.value = d;
  }
  for (const e of document.querySelectorAll("[data-calc]")) total(e);
  const at = inside ? h : "auth" + S.tab; if (at !== shown) { scrollTo(0, 0); shown = at; }
  const log = $(".chat-log"); if (log) log.scrollTop = log.scrollHeight;
  save();
}
const go = (h) => { if (location.hash === "#" + h) render(); else location.hash = h; };
let timer; const toast = (k, p) => { const e = $("#toast"); e.textContent = t(k, p); e.hidden = false; clearTimeout(timer); timer = setTimeout(() => (e.hidden = true), 3500); };
const n = (v, dec) => { const x = Number(String(v ?? "").replace(/[\s\u00a0]/g, "").replace(",", ".")); return v === "" || v == null ? 0 : Number.isFinite(x) && x >= 0 && (dec || Number.isInteger(x)) && x <= 1e11 ? x : fail(dec ? "Укажите количество" : "Укажите сумму в тенге"); };
const day = (v) => { const x = Number(v); return Number.isInteger(x) && x > 0 && x < 1000 ? x : fail("Укажите срок в днях"); };
const filled = (...v) => { if (v.some((x) => !String(x ?? "").trim())) fail("Заполните обязательные поля"); };
/** Уменьшает фото, чтобы оно поместилось в хранилище браузера */
const shrink = (file) => new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { const k = Math.min(1, 720 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.72)); }; i.onerror = () => { URL.revokeObjectURL(u); no(Object.assign(new Error("Не удалось прочитать изображение: {name}"), { params: { name: file.name } })); }; i.src = u; });
const unitPrice = (p, q) => (p.opt && q >= p.opt[1] ? p.opt[0] : p.price);
function total(e) { const id = +e.form.dataset.key, svc = e.dataset.calc === "service", p = (svc ? S.services : S.products).find((x) => x.id === id), q = Number(e.value.replace(",", ".")) || 0; $("[data-total]", e.form).textContent = kzt(Math.round(q * (svc ? p.price : unitPrice(p, q)))); }
const own = (v, key, cond) => { if (!cond) fail("Недостаточно прав"); return v; };

const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");
/** Создаёт аккаунт после подтверждения email или входа через Google и Apple */
function join(f, via) {
  const firm = f.role !== "customer", cats = Object.keys(f).filter((k) => k.startsWith("c_") && f[k]).map((k) => k.slice(2));
  const id = "u" + Date.now(); S.users[id] = { role: f.role, name: f.name.trim(), phone: "+7 700 555 09 09", city: f.city, own: true, ...(f.email ? { email: f.email } : {}), ...(via ? { via } : {}), ...(firm ? { company: f.company.trim(), ok: "pending", about: "", cats } : {}) }; S.me = id;
  if (f.role === "supplier") for (const r of S.requests) if (r.open) { r.quotes[id] = null; note(id, "Запрос цены №{n}: {title}", { n: r.no, title: r.title }, "request-" + r.no); }
  if (f.role === "contractor") for (const o of S.orders) if (BIDDING.includes(o.status) && cats.includes(o.cat)) note(id, "Новый подходящий заказ: {title}", { title: o.title }, "order-" + o.no);
  S.tab = "login"; return "Готово";
}

/** Формы. Возврат: [сообщение, куда перейти] */
const DO = {
  register(f) {
    const firm = f.role !== "customer", cats = Object.keys(f).filter((k) => k.startsWith("c_") && f[k]).map((k) => k.slice(2)); filled(f.name); if (firm) { filled(f.company); if (!cats.length) fail("Отметьте хотя бы одно направление"); }
    if (S.tab === "via") return [join(f, S.via), "cabinet"];
    const email = f.email.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Проверьте email");
    if (Object.values(S.users).some((u) => u.email === email)) fail("Этот email уже зарегистрирован");
    S.pending = { f: { ...f, email }, code: newCode(), left: 5 }; S.tab = "code"; return ["Код отправлен"];
  },
  code(f) {
    const p = S.pending, c = f.code.replace(/\D/g, ""); if (c.length !== 6) fail("Код состоит из 6 цифр");
    if (p.left < 1) fail("Попытки закончились. Запросите новый код");
    if (c !== p.code) { p.left--; save(); fail("Неверный код. Осталось попыток: {n}", { n: p.left }); }
    S.pending = null; return [join(p.f), "cabinet"];
  },
  addItem(f) {
    filled(f.title, f.cat); const sup = me().role === "supplier", list = sup ? S.products : S.services, price = n(f.price) || fail("Укажите сумму в тенге"), min = n(f.min, 1) || 1;
    list.unshift({ id: Math.max(...list.map((x) => x.id)) + 1, by: S.me, cat: f.cat, title: f.title.trim(), unit: f.unit, price, min, img: null, ...(sup ? { specs: f.desc, opt: null, stock: "В наличии" } : { desc: f.desc, days: day(f.days) }) }); return ["Сохранено"];
  },
  filter(f, key) { Q[key] = { q: f.q, city: f.city, cat: f.cat, type: f.type, sort: f.sort }; go(key); return []; },
  async newOrder(f, _, files) {
    filled(f.title, f.cat, f.desc); const qty = n(f.qty, 1) || fail("Укажите количество"), budget = n(f.budget) || null, d = day(f.days), img = files.photo?.[0] ? await shrink(files.photo[0]) : null;
    const o = Deal.create({ type: f.type, title: f.title.trim(), desc: f.desc.trim(), cat: f.cat, city: f.city, size: f.size, qty, unit: f.unit, days: d, budget, address: f.address, img, docs: (files.docs || []).map((x) => x.name), ends: Date.now() + 3 * DAY });
    return ["Заказ опубликован", "order-" + o.no];
  },
  async editOrder(f, k, files) {
    filled(f.title, f.cat, f.desc); const o = own(order(k), k, order(k).by === S.me), img = files.photo?.[0] ? await shrink(files.photo[0]) : o.img;
    Deal.edit(o, { title: f.title.trim(), desc: f.desc.trim(), cat: f.cat, city: f.city, size: f.size, qty: n(f.qty, 1) || fail("Укажите количество"), unit: f.unit, days: day(f.days), budget: n(f.budget) || null, address: f.address, img, docs: files.docs?.length ? files.docs.map((x) => x.name) : o.docs });
    return ["Сохранено", "order-" + k];
  },
  search(f) { Q.search = f.q; return []; },
  offer(f, k) { Deal.offer(order(k), { m: n(f.m), w: n(f.w), d: n(f.d), days: day(f.days), comment: f.comment }); return ["Предложение отправлено"]; },
  estimate(f, k) { const o = order(k); Deal.estimate(o, S.ed[k].map((i) => ({ ...i, qty: n(i.qty, 1), price: n(i.price) })), day(f.days), f.text); return ["Смета отправлена заказчику"]; },
  counter(f, a) { const [k, by] = a.split(":"); Deal.counter(order(k), by, n(f.sum), f.text.trim()); return ["Цена отправлена исполнителю"]; },
  async design(f, k, files) { const L = (files.photo || []).slice(0, 5), pics = L.filter((x) => x.type.startsWith("image/")); Deal.design(order(k), await Promise.all(pics.map(shrink)), L.filter((x) => !pics.includes(x)).map((x) => x.name), f.text.trim()); return ["Дизайн отправлен заказчику"]; },
  judge(f, k) { Deal.judge(order(k), false, f.text.trim()); return ["Дизайн возвращён исполнителю"]; },
  buyAll(f, k) {
    filled(f.address); const o = order(k), L = toBuy(o); if (!L.length) fail("Все материалы из каталога уже заказаны");
    for (const i of L) Deal.supply({ sup: S.products.find((p) => p.id === i.pid).by, pid: i.pid, title: i.title, qty: i.qty, unit: i.unit, total: Math.round(i.qty * i.price), order: o.no, address: f.address }); return ["Заказ отправлен поставщикам"];
  },
  ownPrice(f, k) {
    const p = S.products.find((x) => x.id === +k), price = n(f.price) || fail("Укажите сумму в тенге"), qty = n(f.qty, 1); if (qty < p.min) fail("Минимальный объём: {n}", { n: p.min }); if (price >= unitPrice(p, qty)) fail("Ваша цена должна быть ниже цены в каталоге: {n} ₸", { n: num(unitPrice(p, qty)) });
    const r = { no: S.requests.length + 1, by: S.me, title: p.title, desc: "", qty, unit: p.unit, order: +f.order || null, open: true, quotes: { [p.by]: null }, ct: { [p.by]: { price, st: "open" } } }; S.requests.push(r);
    note(p.by, "Покупатель предлагает свою цену по запросу №{n}: {sum} ₸", { n: r.no, sum: num(price) }, "request-" + r.no); return ["Цена отправлена поставщику", "request-" + r.no];
  },
  counterQuote(f, a) {
    const [k, id] = a.split(":"), r = S.requests.find((x) => x.no === +k), price = n(f.price) || fail("Укажите сумму в тенге"), q = r.quotes[id]; if (!r.open) fail("Запрос закрыт"); if (price >= q.price) fail("Ваша цена должна быть ниже цены поставщика: {n} ₸", { n: num(q.price) });
    (r.ct ||= {})[id] = { price, st: "open" }; note(id, "Покупатель предлагает свою цену по запросу №{n}: {sum} ₸", { n: r.no, sum: num(price) }, "request-" + r.no); return ["Цена отправлена поставщику"];
  },
  decline(f, k) { const p = n(f.price); Deal.decline(order(k), [p && kzt(p) + ".", f.text.trim()].filter(Boolean).join(" ")); return ["Смета возвращена исполнителю"]; },
  async result(_, k, files) { const o = order(k), imgs = await Promise.all((files.photo || []).slice(0, 5).map(shrink)); Deal.result(o, imgs); return ["Работа отправлена на приёмку"]; },
  rework(f, k) { Deal.rework(order(k), f.text.trim()); return []; },
  dispute(f, k) { Deal.dispute(order(k), f.text.trim()); return []; },
  resolve(f, k) { Deal.resolve(order(k), f.how, n(f.sum), f.text.trim()); return ["Спор решён"]; },
  review(f, k) { Deal.review(order(k), +f.stars, f.text.trim()); return ["Спасибо! Отзыв появится после проверки"]; },
  async chat(f, k, files) { const [no, id] = k.split("~"), o = order(no), x = files.file?.[0]; if (id !== o.con && !BIDDING.includes(o.status)) fail("Переписка закрыта: выбран другой исполнитель"); if (!f.text.trim() && !x) fail("Введите сообщение"); const img = x?.type.startsWith("image/") ? await shrink(x) : null; say(o, id, { text: f.text.trim(), file: x?.name, img }); const to = S.me === o.by ? id : o.by; note(to, "Новое сообщение: {title}", { title: `№${o.no} · ${o.title}` }, `chat-${o.no}~${id}`); return []; },
  orderService(f, k) {
    const s = S.services.find((x) => x.id === +k), qty = n(f.qty, 1); if (qty < s.min) fail("Минимальный объём: {n}", { n: s.min }); const price = n(f.price); if (price && price >= s.price) fail("Ваша цена должна быть ниже цены в каталоге: {n} ₸", { n: num(s.price) });
    const o = Deal.create({ type: "fixed", con: s.by, title: s.title, desc: f.text || s.desc, cat: s.cat, city: "astana", qty, unit: s.unit, days: s.days, address: f.address, img: s.img, fixed: [{ kind: "work", title: s.title, qty, unit: s.unit, price: price || s.price }], ...(price ? { list: Math.round(s.price * qty) } : {}) });
    return ["Готово", "order-" + o.no];
  },
  orderProduct(f, k) {
    const p = S.products.find((x) => x.id === +k), qty = n(f.qty, 1); if (qty < p.min) fail("Минимальный объём: {n}", { n: p.min }); filled(f.address);
    Deal.supply({ sup: p.by, pid: p.id, title: p.title, qty, unit: p.unit, total: Math.round(qty * unitPrice(p, qty)), order: +f.order || null, address: f.address }); return ["Готово", "supplies"];
  },
  confirmSupply(f, k) { Deal.confirmSupply(goods(k), day(f.days)); return ["Поставка подтверждена. Подпишите договор", "deed-" + k]; },
  newRequest(f) {
    filled(f.title); const qty = n(f.qty, 1) || fail("Укажите количество"), to = Object.keys(S.users).filter((id) => f["to_" + id]); if (!to.length) fail("Выберите хотя бы одного поставщика");
    const r = { no: S.requests.length + 1, by: S.me, title: f.title.trim(), desc: f.desc, qty, unit: f.unit, order: null, open: true, quotes: Object.fromEntries(to.map((id) => [id, null])) }; S.requests.push(r);
    for (const id of to) note(id, "Запрос цены №{n}: {title}", { n: r.no, title: r.title }, "request-" + r.no); return ["Готово", "request-" + r.no];
  },
  quote(f, k) { const r = S.requests.find((x) => x.no === +k); if (!r.open) fail("Запрос закрыт"); delete r.ct?.[S.me]; r.quotes[S.me] = { price: n(f.price) || fail("Укажите сумму в тенге"), ship: n(f.ship), days: day(f.days) }; note(r.by, "Поставщик ответил на запрос №{n}", { n: r.no }, "request-" + r.no); return ["Цена отправлена"]; },
  fee(f) { const p = Number(String(f.pct).replace(",", ".")); if (f.pct === "" || !(p >= 0 && p <= 50)) fail("Процент от 0 до 50"); S.fee = { payer: f.payer, bps: Math.round(p * 100) }; return ["Тариф сохранён. Он действует для новых смет"]; },
  addDict(f, k) { filled(f.ru, f.kk); if (S[k].some((c) => c[1].toLowerCase() === f.ru.trim().toLowerCase())) fail(k === "cities" ? "Такой город уже есть" : "Такая категория уже есть"); S[k].push(["x" + Date.now(), f.ru.trim(), f.kk.trim()]); return ["Сохранено"]; },
};
/** Заполняет форму заказа данными существующего */
const draft = (id, o) => { for (const k of ["type", "title", "cat", "city", "desc", "size", "qty", "unit", "address", "days", "budget"]) S.drafts[`${id}-${k}`] = String(o[k] ?? ""); };
/** Кнопки */
const ACT = {
  as(id) { S.me = id; if (me().role === "supplier" && location.hash.startsWith("#order-")) go("supplies"); }, reset() { try { localStorage.removeItem(KEY); } catch { /* нет доступа */ } const l = S.lang; S = seed(); S.lang = l; Q = {}; go("home"); },
  enter(id) { S.me = id; go(homeOf()); }, logout() { S.me = null; S.tab = "login"; }, tab(k) { S.tab = k; if (S.pending) { for (const x in S.pending.f) S.drafts["register-reg-" + x] = S.pending.f[x]; S.pending = null; } },
  resend() { Object.assign(S.pending, { code: newCode(), left: 5 }); return "Новый код отправлен"; },
  social(p) { const id = Object.keys(S.users).find((k) => S.users[k].via === p); if (id) return ACT.enter(id); S.via = p; S.tab = "via"; },
  lang() { S.lang = S.lang === "ru" ? "kk" : "ru"; }, fav(k) { S.fav[k] = !S.fav[k]; }, cat(c) { Q.services = { cat: c }; }, clear(k) { Q[k] = { city: "" }; },
  sort(a) { const [k, v] = a.split(":"); Q["s" + k] = v; }, edit(k) { draft("editOrder-" + k, order(k)); go("edit-" + k); }, repeat(k) { draft("newOrder-new", order(k)); go("new-order"); return "Заполнено по прошлому заказу. Проверьте и опубликуйте"; },
  judge(k) { Deal.judge(order(k), true, ""); return "Дизайн одобрен"; }, sampleDesign(k) { const o = order(k); Deal.design(o, [o.img || "img/coffee.webp"], [], ""); return "Дизайн отправлен заказчику"; },
  answer(a) { const [k, y] = a.split(":"); Deal.answer(order(k), y === "1"); return "Ответ отправлен заказчику"; },
  answerQuote(a) { const [k, y] = a.split(":"), r = S.requests.find((x) => x.no === +k), c = r.ct[S.me]; c.st = y === "1" ? "ok" : "no"; if (y === "1") r.quotes[S.me].price = c.price; note(r.by, y === "1" ? "Поставщик согласился на вашу цену по запросу №{n}" : "Поставщик не согласился на вашу цену по запросу №{n}", { n: r.no }, "request-" + r.no); return "Ответ отправлен покупателю"; },
  paySupply(k) { Deal.paySupply(S.supplies.find((x) => x.no === +k)); return "Выплачено"; },
  approve(k) { Deal.approve(order(k)); return "Смета согласована"; }, release(k) { Deal.release(order(k)); }, cancel(k) { Deal.cancel(order(k), ""); }, confirmFixed(k) { Deal.confirmFixed(order(k)); }, start(k) { Deal.start(order(k)); }, accept(k) { Deal.accept(order(k)); if (due(order(k)) > 0 && signed(order(k))) go("pay-" + k); }, withdraw(k) { Deal.withdraw(order(k)); },
  samplePhoto(k) { const o = order(k); Deal.result(o, [o.img || "img/billboard.webp"]); return "Работа отправлена на приёмку"; },
  select(a) { const [k, by] = a.split(":"); Deal.select(order(k), by); }, pay(k) { Deal.pay(order(k)); go("order-" + k); return "Оплата подтверждена"; }, payFail(k) { go("order-" + k); return "Банк отклонил платёж. Попробуйте ещё раз"; }, payout(k) { Deal.payout(order(k)); return "Выплачено"; },
  sign(k) { Deal.sign(order(k)); return signed(order(k)) ? "Договор подписан обеими сторонами" : "Договор подписан"; }, card() { S.cards[S.me] = "Kaspi Gold •• 1234"; return "Карта привязана (имитация)"; },
  cashout(k) { for (const o of S.orders.filter((x) => (k === "all" ? x.con === S.me && x.payout?.st === "available" : x.no === +k))) Deal.cashout(o); if (k === "all") for (const s of S.supplies.filter((x) => x.sup === S.me && x.money?.st === "available")) Deal.cashoutSupply(s); return "Деньги отправлены. Партнёр подтвердит зачисление"; },
  readAll() { S.notes.forEach((x) => { if (x.to === S.me) x.read = true; }); }, read(i) { S.notes[i].read = true; },
  confirmSupply(k) { Deal.confirmSupply(goods(k), goods(k).days); go("deed-" + k); return "Поставка подтверждена. Подпишите договор"; },
  signDeed(k) { Deal.signDeed(goods(k)); return deedOk(goods(k)) ? "Договор подписан обеими сторонами" : "Договор подписан"; },
  supply(a) { const [k, st] = a.split(":"); Deal.supplyTo(S.supplies.find((x) => x.no === +k), st); },
  takeQuote(a) { const [k, id] = a.split(":"), r = S.requests.find((x) => x.no === +k), q = r.quotes[id]; Deal.supply({ sup: id, title: r.title, qty: r.qty, unit: r.unit, total: Math.round(q.price * r.qty) + q.ship, ship: q.ship, days: q.days, order: r.order, address: "" }); q.st = "ok"; r.open = false; go("supplies"); return "Готово"; },
  modReview(a) { const [k, st] = a.split(":"); order(k).review.st = st; }, verify(a) { const [id, st] = a.split(":"); S.users[id].ok = st; },
  edAdd(k) { S.ed[k].push({ kind: "work", title: "", qty: 1, unit: "шт", price: 0 }); }, edDel(a) { const [k, i] = a.split(":"); S.ed[k].splice(+i, 1); },
};
/** Перерисовка закрывает диалог, поэтому открытый редактор сметы открываем снова */
function redraw(keep) { const i = keep ? [...document.querySelectorAll("dialog")].findIndex((d) => d.open) : -1; render(); if (i >= 0) document.querySelectorAll("dialog")[i]?.showModal(); }
function run(name, arg) { try { const msg = ACT[name](arg); redraw(name.startsWith("ed")); if (msg) toast(msg); } catch (e) { if (!e.params && !KK[e.message]) console.error(e); toast(e.message, e.params); } }
function ask(text, yes) {
  const d = document.createElement("dialog"); d.innerHTML = `<div class="dialog-in"><h2></h2><div class="row"><button class="btn" data-yes></button><button class="btn ghost" data-close></button></div></div>`;
  $("h2", d).textContent = text; $("[data-yes]", d).textContent = t("Подтвердить"); $("[data-close]", d).textContent = t("Назад"); $("[data-yes]", d).onclick = () => { d.close(); yes(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"), o = e.target.closest("[data-open]"), c = e.target.closest("[data-close]"), menu = $(".menu[open]");
  if (menu && !e.target.closest(".menu")) menu.open = false;
  if (o) o.nextElementSibling.showModal();
  if (c) c.closest("dialog").close();
  if (b) { const { act: a, arg, ask: q } = b.dataset; if (q) ask(q, () => run(a, arg)); else if (b.tagName === "A") { ACT[a](arg); if (b.getAttribute("href") === location.hash) render(); } else run(a, arg); }
});
document.addEventListener("submit", async (e) => {
  const f = e.target; if (!f.dataset.do) return; e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1;
  const err = $(".alert.error[role=alert],.chat-form>.alert", f), key = f.dataset.key, name = f.dataset.do, files = {}, v = {};
  for (const x of f.elements) if (x.type === "file") files[x.name] = [...x.files]; else if (x.name && (x.type !== "radio" || x.checked)) v[x.name] = x.type === "checkbox" ? x.checked : x.value;
  try {
    const [msg, to] = await DO[name](v, key, files);
    for (const id in S.drafts) if (id.startsWith(`${name}-${key}-`)) delete S.drafts[id];
    if (to) go(to); else if (name !== "filter") render();
    if (msg) toast(msg);
  } catch (x) { if (!x.params && !KK[x.message]) console.error(x); if (err) { err.textContent = t(x.message, x.params); err.hidden = false; } }
  finally { delete f.dataset.busy; }
});
document.addEventListener("input", (e) => {
  const x = e.target, f = x.form, ed = x.dataset.ed;
  if (ed) { const [k, i, p] = ed.split(":"); S.ed[k][i][p] = x.value; $(`[data-sums="${k}"]`).innerHTML = edSums(k); return save(); }
  if (x.dataset.calc) total(x);
  if (x.type === "file") { const h = $("[data-hint]", x.closest("label")); if (h && x.files.length) h.textContent = [...x.files].map((y) => y.name).join(", "); return; }
  if (f?.dataset.do && !["filter", "search"].includes(f.dataset.do) && x.name) { S.drafts[`${f.dataset.do}-${f.dataset.key}-${x.name}`] = x.type === "checkbox" ? x.checked : x.value; save(); }
});
document.addEventListener("change", (e) => {
  const x = e.target;
  if (x.name === "role" && x.form?.dataset.do === "register") { render(); document.getElementById(x.id)?.focus(); }
  if (x.id === "city") { S.city = x.value; Q = {}; go("orders"); }
  if (x.dataset.pick && x.value) { const p = S.products.find((y) => y.id === +x.value); S.ed[x.dataset.pick].push({ kind: "material", pid: p.id, title: p.title, qty: p.min, unit: p.unit, price: p.price }); redraw(true); }
});
addEventListener("hashchange", render);
render();
