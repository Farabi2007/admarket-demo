// Правила сделки. Каждая функция меняет состояние S или бросает Error с текстом для пользователя.
const LABEL = { new: "Новая заявка", awaiting_offers: "Ожидает предложений", has_offers: "Получены предложения", contractor_selected: "Исполнитель выбран", design_review: "Дизайн на согласовании", design_approved: "Дизайн одобрен", estimate_review: "Смета на согласовании", awaiting_payment: "Ожидает оплаты", paid: "Оплата подтверждена", in_work: "Заказ в работе", awaiting_materials: "Ожидает поставки материалов", awaiting_acceptance: "Ожидает приёмки заказчиком", awaiting_balance: "Принят, ожидает оплаты остатка", completed: "Завершён", awaiting_payout: "Ожидает выплаты", paid_out: "Выплачено", dispute: "Открыт спор", cancelled: "Отменён" };
const BIDDING = ["awaiting_offers", "has_offers"], BUYING = ["paid", "in_work", "awaiting_materials"], FUNDED = [...BUYING, "awaiting_acceptance", "awaiting_balance"], DONE = ["completed", "awaiting_payout", "paid_out"];
const tone = (s) => (DONE.includes(s) ? "green" : s === "dispute" ? "red" : s === "cancelled" ? "gray" : ["design_review", "awaiting_payment", "awaiting_acceptance", "awaiting_balance", "estimate_review", "awaiting_materials"].includes(s) ? "orange" : "blue");

const order = (no) => S.orders.find((o) => o.no === +no);
const me = () => S.users[S.me];
const offerSum = (x) => x.m + x.w + x.d;
const live = (o) => o.offers.filter((x) => x.st === "active");
const best = (o) => (live(o).length ? Math.min(...live(o).map(offerSum)) : null);
const fail = (key, p) => { throw Object.assign(new Error(key), { params: p }); };
const need = (ok, key = "Действие недоступно в текущем статусе") => { if (!ok) fail(key); };
const note = (to, text, p, link) => S.notes.unshift({ to, text, p, link, at: Date.now(), read: false });
const move = (o, s) => { o.status = s; o.hist.push([s, Date.now()]); };
const wants = (o) => Object.entries(S.users).filter(([, u]) => u.role === "contractor" && u.cats.includes(o.cat)).map(([id]) => id);

/** Комиссия от полной суммы, которую платит заказчик */
function calc(items, fee = S.fee) {
  const by = (k) => items.filter((i) => i.kind === k).reduce((a, i) => a + Math.round(i.qty * i.price), 0);
  const material = by("material"), work = by("work"), delivery = by("delivery"), sub = material + work + delivery;
  const cut = fee.payer === "contractor" ? Math.round((sub * fee.bps) / 1e4) : Math.round((sub * 1e4) / (1e4 - fee.bps)) - sub;
  const pay = fee.payer === "contractor" ? sub : sub + cut;
  return { material, work, delivery, total: sub, fee: cut, bps: fee.bps, pay, gets: pay - cut, payer: fee.payer };
}
const net = (o) => o.paid - o.refunds.reduce((a, r) => a + r.sum, 0);
/** Договор действует для текущей версии сметы: новая смета требует новых подписей */
const signedBy = (o, id) => (o.sig?.v === o.est?.v && o.sig?.by[id]) || 0;
const signed = (o) => !!(o.est && signedBy(o, o.by) && signedBy(o, o.con));
/** Договор поставки: покупатель и поставщик подписывают его после подтверждения */
const deedBy = (s, id) => s.sig?.by[id] || 0;
const deedOk = (s) => !!(deedBy(s, s.by) && deedBy(s, s.sup));
const goods = (no) => S.supplies.find((s) => s.no === +no);
/** Переписка заказчика с одним исполнителем: до выбора у каждого своя */
const talk = (o, id) => (id === o.con ? o.chat : o.ask?.[id] || []);
const say = (o, id, msg) => { const m = { by: S.me, at: Date.now(), ...msg }; if (id === o.con) o.chat.push(m); else ((o.ask ||= {})[id] ||= []).push(m); };
/** Сначала заказчик платит за материалы, остаток — после монтажа и приёмки. Без материалов и для готовых услуг вся сумма сразу */
const prepayOf = (staged, material, pay) => (staged && material > 0 ? Math.min(material, pay) : pay);
const staged = (o) => (o.est ? o.est.prepay < o.est.pay : o.prop ? o.prop.prepay < o.prop.pay : o.type !== "fixed");
const full = (o) => o.est.pay - (o.disc || 0);
const rest = (o) => (o.est ? Math.max(0, full(o) - net(o)) : 0);
const due = (o) => (!o.est ? 0 : o.status === "awaiting_balance" ? rest(o) : o.est.prepay - net(o));
/** Поставки, оплаченные деньгами заказчика */
const funded = (o) => S.supplies.filter((s) => s.order === o.no && s.funded && s.st !== "cancelled");
const supplied = (o) => funded(o).reduce((a, s) => a + s.total, 0);
const feeOf = (o, sum) => Math.round((o.est.fee * sum) / o.est.pay);
const getsOf = (o) => (o.payout ? o.payout.sum : o.status === "cancelled" ? 0 : full(o) - feeOf(o, full(o)) - supplied(o));
const toBuy = (o) => o.est.items.filter((i) => i.pid && !S.supplies.some((s) => s.order === o.no && s.pid === i.pid && s.st !== "cancelled"));

const Deal = {
  create(f) {
    const o = { no: S.seq++, by: S.me, con: null, type: "proposals", size: "", docs: [], img: null, budget: null, address: "", created: Date.now(), ends: null, status: "new", offers: [], est: null, prop: null, paid: 0, pays: [], refunds: [], payout: null, results: [], review: null, dispute: null, chat: [], hist: [["new", Date.now()]], ...f };
    S.orders.push(o);
    if (o.type === "fixed") note(o.con, "Новый заказ вашей услуги: {title}", { title: o.title }, "order-" + o.no);
    else { move(o, "awaiting_offers"); for (const id of wants(o)) note(id, "Новый подходящий заказ: {title}", { title: o.title }, "order-" + o.no); }
    return o;
  },
  edit(o, f) {
    need(BIDDING.includes(o.status)); Object.assign(o, f);
    for (const x of live(o)) note(x.by, "Заказчик изменил заказ №{n}. Проверьте своё предложение", { n: o.no }, "order-" + o.no);
  },
  offer(o, x) {
    need(BIDDING.includes(o.status) && Date.now() < o.ends, "Приём предложений завершён");
    const sum = offerSum(x), min = best(o);
    if (!sum) fail("Укажите стоимость");
    if (o.type === "auction" && min !== null && sum >= min) fail("В аукционе новая цена должна быть ниже текущей: {n} ₸", { n: num(min) });
    o.offers = o.offers.filter((y) => y.by !== S.me);
    o.offers.push({ ...x, by: S.me, st: "active" });
    if (o.status !== "has_offers") move(o, "has_offers");
    note(o.by, "Новое предложение по заказу №{n}", { n: o.no }, "order-" + o.no);
  },
  counter(o, by, sum, text) {
    need(BIDDING.includes(o.status) && o.type === "proposals"); const x = o.offers.find((y) => y.by === by); if (!sum) fail("Укажите сумму в тенге"); if (sum >= offerSum(x)) fail("Ваша цена должна быть ниже предложения исполнителя: {n} ₸", { n: num(offerSum(x)) });
    x.ct = { sum, text, st: "open" }; note(by, "Заказчик предлагает свою цену по заказу №{n}: {sum} ₸", { n: o.no, sum: num(sum) }, "order-" + o.no);
  },
  /** Скидку исполнитель делает на работу, потом на доставку, потом на материалы */
  answer(o, yes) {
    const x = o.offers.find((y) => y.by === S.me); need(BIDDING.includes(o.status) && x?.ct?.st === "open", "Заказчик не предлагал цену"); x.ct.st = yes ? "ok" : "no";
    if (yes) { let cut = offerSum(x) - x.ct.sum; for (const k of ["w", "d", "m"]) { const c = Math.min(x[k], cut); x[k] -= c; cut -= c; } }
    note(o.by, yes ? "Исполнитель согласился на вашу цену по заказу №{n}" : "Исполнитель не согласился на вашу цену по заказу №{n}", { n: o.no }, "order-" + o.no);
  },
  withdraw(o) { o.offers = o.offers.filter((y) => y.by !== S.me); if (!live(o).length) move(o, "awaiting_offers"); },
  select(o, by) {
    need(BIDDING.includes(o.status)); const x = o.offers.find((y) => y.by === by); x.st = "ok"; o.chat = o.ask?.[by] || []; o.con = by; move(o, "contractor_selected");
    S.ed[o.no] = [["material", "Материалы", x.m], ["work", "Работа", x.w], ["delivery", "Доставка и монтаж", x.d]].filter((r) => r[2]).map(([kind, title, price]) => ({ kind, title, qty: 1, unit: "компл", price }));
    for (const y of live(o)) note(y.by, "Заказчик выбрал другого исполнителя по заказу №{n}", { n: o.no }, "order-" + o.no);
    note(by, "Вас выбрали исполнителем заказа №{n}. Отправьте дизайн на согласование", { n: o.no }, "order-" + o.no);
  },
  design(o, imgs, docs, text) {
    need(o.type !== "fixed" && ["contractor_selected", "design_review", "design_approved"].includes(o.status)); if (!imgs.length && !docs.length) fail("Приложите файл дизайна");
    const L = (o.designs ||= []); for (const x of L) if (x.st === "sent" || x.st === "ok") x.st = "old";
    L.push({ v: L.length + 1, imgs, docs, text, st: "sent", at: Date.now() }); if (o.status !== "design_review") move(o, "design_review");
    note(o.by, "Дизайн по заказу №{n} готов. Посмотрите и одобрите его", { n: o.no }, "order-" + o.no);
  },
  judge(o, ok, text) {
    need(o.status === "design_review"); if (!ok && !text) fail("Напишите, что нужно изменить в дизайне"); const x = o.designs.at(-1); x.st = ok ? "ok" : "no"; x.note = text; move(o, ok ? "design_approved" : "contractor_selected");
    note(o.con, ok ? "Дизайн по заказу №{n} одобрен. Рассчитайте материалы и отправьте смету" : "Заказчик просит изменить дизайн по заказу №{n}", { n: o.no }, "order-" + o.no);
  },
  release(o) {
    need(["contractor_selected", "design_review", "design_approved", "estimate_review", "awaiting_payment"].includes(o.status) && !o.paid);
    if (o.type === "fixed") return this.cancel(o, "");
    o.offers.forEach((x) => { if (x.by === o.con) x.st = "declined"; }); (o.ask ||= {})[o.con] = o.chat; o.chat = []; o.designs = []; o.con = null; o.est = o.prop = null; o.ends = Math.max(o.ends, Date.now() + DAY); move(o, live(o).length ? "has_offers" : "awaiting_offers");
  },
  confirmFixed(o) { need(o.status === "new"); move(o, "contractor_selected"); this.estimate(o, o.fixed, o.days, ""); },
  estimate(o, items, days, comment) {
    const c = calc(items); if (!c.total || items.some((i) => !i.title.trim())) fail("Добавьте в смету хотя бы одну позицию с ценой");
    if (o.status === "contractor_selected" && o.type !== "fixed") fail("Сначала согласуйте дизайн с заказчиком");
    need(["contractor_selected", "design_approved", "estimate_review", "awaiting_payment", ...BUYING].includes(o.status));
    if (c.material < supplied(o)) fail("У поставщиков уже заказано материалов на {n} ₸. Материалы в смете не могут стоить меньше", { n: num(supplied(o)) });
    const two = o.paid ? o.est.prepay < o.est.pay : o.type !== "fixed", prepay = o.paid && two && !c.material ? Math.min(o.est.prepay, c.pay) : prepayOf(two, c.material, c.pay);
    o.prop = { v: (o.prop?.v ?? o.est?.v ?? 0) + 1, items: items.map((i) => ({ ...i })), days, comment, total: c.total, fee: c.fee, bps: c.bps, pay: c.pay, prepay };
    o.remark = "";
    if (!o.paid && o.status !== "estimate_review") move(o, "estimate_review");
    note(o.by, "Смета по заказу №{n} ждёт вашего решения", { n: o.no }, "order-" + o.no);
  },
  approve(o) {
    need(o.prop); o.est = o.prop; o.prop = null; o.sig = { v: o.est.v, by: {} }; const d = due(o);
    note(o.con, "Смета по заказу №{n} согласована. Подпишите договор", { n: o.no }, "order-" + o.no);
    if (d > 0) { if (o.status !== "awaiting_payment") { o.back = o.paid ? o.status : null; move(o, "awaiting_payment"); } }
    else if (d < 0) o.refunds.push({ sum: -d, at: Date.now(), why: "Возврат разницы по смете" });
    if (d <= 0 && o.status === "awaiting_payment") move(o, o.back || "paid");
  },
  decline(o, text) { need(o.prop); if (!text) fail("Напишите, что нужно изменить в смете"); o.remark = text; o.prop = null; if (!o.paid) move(o, o.type === "fixed" ? "contractor_selected" : "design_approved"); note(o.con, "Смета по заказу №{n} отклонена", { n: o.no }, "order-" + o.no); },
  sign(o) {
    need(o.est && [o.by, o.con].includes(S.me) && o.status !== "cancelled"); need(!signedBy(o, S.me), "Вы уже подписали договор");
    o.sig.by[S.me] = Date.now(); const to = S.me === o.by ? o.con : o.by;
    note(to, signed(o) ? "Договор по заказу №{n} подписан обеими сторонами" : "Вторая сторона подписала договор по заказу №{n}. Теперь ваша подпись", { n: o.no }, "contract-" + o.no);
  },
  pay(o) {
    need(signed(o), "Сначала договор должны подписать обе стороны"); need(["awaiting_payment", "awaiting_balance"].includes(o.status) && due(o) > 0, "Заказ уже оплачен"); const d = due(o); o.paid += d; o.pays.push({ sum: d, at: Date.now() });
    if (o.status === "awaiting_balance") return this.finish(o);
    move(o, "paid"); if (o.back && o.back !== "paid") move(o, o.back); o.back = null;
    note(o.con, "ОПЛАТА ПОДТВЕРЖДЕНА. МОЖНО ПРИСТУПАТЬ К ВЫПОЛНЕНИЮ ЗАКАЗА №{n}", { n: o.no }, "order-" + o.no);
  },
  start(o) { need(o.status === "paid"); move(o, "in_work"); this.sync(o); note(o.by, "Исполнитель приступил к заказу №{n}", { n: o.no }, "order-" + o.no); },
  result(o, imgs) { need(o.status === "in_work"); if (o.prop) fail("Сначала дождитесь решения заказчика по новой смете"); if (!imgs.length) fail("Добавьте хотя бы одно фото готовой работы"); o.results = imgs; move(o, "awaiting_acceptance"); note(o.by, "Работа по заказу №{n} готова. Проверьте и примите её", { n: o.no }, "order-" + o.no); },
  rework(o, text) { need(o.status === "awaiting_acceptance"); if (!text) fail("Заполните обязательные поля"); say(o, o.con, { text }); move(o, "in_work"); note(o.con, "Заказчик вернул заказ №{n} на доработку", { n: o.no }, "order-" + o.no); },
  /** Заказчик ещё должен остаток — ждём оплату, иначе закрываем сделку */
  settle(o) { if (rest(o) > 0) { move(o, "awaiting_balance"); note(o.con, "Работа по заказу №{n} принята. Ждём от заказчика оплату остатка", { n: o.no }, "order-" + o.no); note(o.by, "Работа по заказу №{n} принята. Оплатите остаток", { n: o.no }, "order-" + o.no); } else this.finish(o); },
  /** Поставщики получают деньги только при закрытии сделки и только за отгруженное */
  payAll(o) {
    for (const s of funded(o)) if (["new", "confirmed"].includes(s.st)) { s.st = "cancelled"; note(s.sup, "Поставка №{n} отменена: заказ закрыт", { n: s.no }, "supplies"); }
      else if (!s.money) { s.money = { st: "available" }; note(s.sup, "Поставка №{n} оплачена. Деньги в кошельке", { n: s.no }, "finance"); }
  },
  finish(o) {
    this.payAll(o);
    const sum = net(o), fee = feeOf(o, sum);
    move(o, "completed"); move(o, "awaiting_payout"); o.payout = { sum: sum - fee - supplied(o), fee, st: "available", at: Date.now() };
    note(o.con, "Заказ №{n} принят. Деньги в кошельке: их можно вывести", { n: o.no }, "finance");
  },
  accept(o) { need(o.status === "awaiting_acceptance"); this.settle(o); },
  cashoutSupply(s) { need(s.sup === S.me && s.money?.st === "available", "Сейчас нечего выводить"); need(S.cards[S.me], "Сначала привяжите карту Kaspi"); s.money.st = "processing"; },
  paySupply(s) { need(s.money?.st === "processing"); s.money.st = "paid"; note(s.sup, "Деньги за поставку №{n} зачислены на карту", { n: s.no }, "finance"); },
  cashout(o) { need(o.con === S.me && o.payout?.st === "available", "Сейчас нечего выводить"); need(S.cards[S.me], "Сначала привяжите карту Kaspi"); o.payout.st = "processing"; },
  payout(o) { need(o.payout?.st === "processing"); o.payout.st = "paid"; o.payout.at = Date.now(); move(o, "paid_out"); note(o.con, "Деньги по заказу №{n} зачислены на карту", { n: o.no }, "finance"); },
  cancel(o, why) { if (net(o)) fail("Заказ уже оплачен. Для отмены откройте спор"); o.why = why; move(o, "cancelled"); for (const u of [o.by, o.con]) if (u && u !== S.me) note(u, "Заказ №{n} отменён", { n: o.no }, "order-" + o.no); },
  dispute(o, text) { need(FUNDED.includes(o.status), "Спор можно открыть только по оплаченному заказу"); if (!text) fail("Заполните обязательные поля"); o.dispute = { by: S.me, text, was: o.status, st: "open", at: Date.now() }; move(o, "dispute"); for (const u of [o.by, o.con, "admin"]) if (u !== S.me) note(u, "По заказу №{n} открыт спор. Деньги остаются в резерве", { n: o.no }, "order-" + o.no); },
  resolve(o, how, sum, text) {
    need(o.dispute?.st === "open", "Спор уже закрыт"); if (!text) fail("Заполните обязательные поля");
    if (how === "split" && !(sum > 0)) fail("Укажите сумму возврата"); if (how === "split" && full(o) - sum - feeOf(o, full(o) - sum) < supplied(o)) fail("Скидка слишком большая: на материалы уже потрачено {n} ₸", { n: num(supplied(o)) });
    if (how === "resume") move(o, o.dispute.was); else if (how === "refund") {
      this.payAll(o);
      const back = net(o) - supplied(o); if (back > 0) o.refunds.push({ sum: back, at: Date.now(), why: "Возврат по решению спора" }); move(o, "cancelled");
    } else { if (how === "split") { o.disc = (o.disc || 0) + sum; const back = net(o) - full(o); if (back > 0) o.refunds.push({ sum: back, at: Date.now(), why: "Спор" }); } this.settle(o); }
    Object.assign(o.dispute, { st: "resolved", how, note: text }); for (const u of [o.by, o.con]) note(u, "Спор по заказу №{n} решён", { n: o.no }, "order-" + o.no);
  },
  review(o, stars, text) { need(DONE.includes(o.status), "Отзыв можно оставить после завершения заказа"); if (!stars) fail("Поставьте оценку"); o.review = { stars, text, st: "pending" }; },
  supply(x) {
    const o = x.order && order(x.order); if (o) { need(BUYING.includes(o.status), "Материалы можно заказать, когда заказчик их оплатит"); if (calc(o.est.items).material) { const left = Math.min(calc(o.est.items).material, o.est.pay - o.est.fee) - supplied(o); if (x.total > left) fail("Поставка дороже оплаченных материалов: осталось {n} ₸. Отправьте заказчику новую смету", { n: num(Math.max(0, left)) }); x.funded = true; } }
    const s = { no: S.supplies.length + 1, by: S.me, st: "new", at: Date.now(), ...x }; S.supplies.push(s); note(s.sup, "Поставка №{n}: статус изменён", { n: s.no }, "supplies"); if (o) { if (o.status === "paid") move(o, "in_work"); this.sync(o); } return s;
  },
  /** Незавершённые поставки держат заказ в «Ожидает поставки материалов» */
  sync(o) { const wait = S.supplies.some((s) => s.order === o.no && !["delivered", "cancelled"].includes(s.st)); if (wait && o.status === "in_work") move(o, "awaiting_materials"); if (!wait && o.status === "awaiting_materials") move(o, "in_work"); },
  /** Срок входит в договор, поэтому поставщик называет его при подтверждении */
  confirmSupply(s, days) {
    need(s.st === "new" && s.sup === S.me); s.days = days; s.st = "confirmed"; s.sig = { at: Date.now(), by: {} };
    note(s.by, "Поставка №{n} подтверждена. Подпишите договор", { n: s.no }, "deed-" + s.no);
  },
  signDeed(s) {
    need(s.st === "confirmed" && [s.by, s.sup].includes(S.me)); need(!deedBy(s, S.me), "Вы уже подписали договор"); s.sig.by[S.me] = Date.now(); const to = S.me === s.by ? s.sup : s.by;
    if (!deedOk(s)) return note(to, "Вторая сторона подписала договор по поставке №{n}. Теперь ваша подпись", { n: s.no }, "deed-" + s.no);
    for (const id of [s.by, s.sup]) note(id, "Договор по поставке №{n} подписан обеими сторонами. Поставщик может отгружать", { n: s.no }, "supplies");
  },
  supplyTo(s, st) { if (st === "shipped") need(deedOk(s), "Сначала договор должны подписать обе стороны"); s.st = st; note(S.me === s.sup ? s.by : s.sup, "Поставка №{n}: статус изменён", { n: s.no }, "supplies"); if (s.order) this.sync(order(s.order)); },
};
/** Чей сейчас ход: от этого зависит подсказка «Продолжить как…» */
function turn(o) {
  const s = o.status;
  if (o.prop) return o.by;
  if ((s === "awaiting_payment" || s === "awaiting_balance") && !signed(o)) return signedBy(o, o.by) ? o.con : o.by;
  if (o.paid && BUYING.includes(s) && !signed(o)) return signedBy(o, o.by) ? o.con : o.by;
  if (o.payout?.st === "available") return o.con;
  if (s === "new" || s === "contractor_selected" || s === "design_approved" || s === "paid" || s === "in_work") return o.con;
  if (s === "awaiting_materials") { const x = S.supplies.find((y) => y.order === o.no && ["new", "confirmed"].includes(y.st)); return x && !(x.st === "confirmed" && deedBy(x, x.sup) && !deedBy(x, x.by)) ? x.sup : o.con; }
  if (s === "has_offers") { const x = live(o).find((y) => y.ct?.st === "open"); if (x && S.me === o.by) return x.by; }
  if (s === "has_offers" || s === "design_review" || s === "awaiting_balance" || s === "awaiting_payment" || s === "awaiting_acceptance") return o.by;
  if (s === "awaiting_offers") return wants(o).find((k) => S.users[k].own) ?? wants(o)[0] ?? "astana";
  if (s === "awaiting_payout" || s === "dispute") return "admin";
  return null;
}
