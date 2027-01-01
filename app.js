"use strict";

const example = {
  "version":1,"title":"Канцтовары для офиса","limit":3,
  "shops":[{"name":"Север","fee":"900"},{"name":"Восток","fee":"850"},{"name":"Юг","fee":"2100"}],
  "rows":[
    {"name":"Бумага А4, пачка","qty":"45","prices":["330","375","345"]},
    {"name":"Папка А4, шт.","qty":"80","prices":["70","62","72"]},
    {"name":"Ручка, шт.","qty":"200","prices":["20","15","16"]},
    {"name":"Скотч 48 мм, рулон","qty":"30","prices":["100","103","92"]},
    {"name":"Степлер, шт.","qty":"12","prices":["310","","305"]},
    {"name":"Блокнот, шт.","qty":"60","prices":["115","98","93"]}
  ]
};
const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;")
  .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const money = n => (n/100).toLocaleString("ru-RU", {
  minimumFractionDigits:n%100 ? 2 : 0, maximumFractionDigits:2
}).replaceAll("\u00a0"," ") + " ₽";
const blank = () => ({name:"",qty:"",prices:["","",""]});
let draft, result, unsaved = false;

function loadDraft(data,label) {
  Vin.checkDraft(data);
  // Keep only expected fields on import, never re-export extra file metadata.
  draft = {version:1,title:data.title,limit:data.limit,
    shops:data.shops.map(({name,fee}) => ({name,fee})),
    rows:data.rows.map(({name,qty,prices}) => ({name,qty,prices:[...prices]}))};
  $("title").value = draft.title;
  $("limit").value = draft.limit;
  $("state").textContent = label;
  unsaved = false;
  render();
}

// Keep the focused input in the DOM while typing.
function render() {
  const suppliers = draft.shops.map((s,j) => `<label class="c${j}"><i class="pin"></i>
    <input data-shop="${j}" maxlength="24" aria-label="Поставщик ${j+1}" value="${esc(s.name)}" placeholder="Название"></label>`);
  const fees = draft.shops.map((s,j) =>
    `<input data-fee="${j}" inputmode="decimal" maxlength="20" aria-label="Доставка ${j+1}" placeholder="₽" value="${esc(s.fee)}">`);
  const rows = draft.rows.map((r,i) => `
    <div class="grid row" data-id="${i}">
      <input class="name" aria-label="Товар ${i+1}" placeholder="Позиция и единица" maxlength="70" value="${esc(r.name)}">
      <input class="qty" aria-label="Количество ${i+1}" title="Количество" inputmode="numeric" maxlength="10" placeholder="Кол-во" value="${esc(r.qty)}">
      ${r.prices.map((s,j)=>`<input class="price c${j}" aria-label="Цена ${i+1}, поставщик ${j+1}" inputmode="decimal" data-price="${j}" maxlength="20" value="${esc(s)}" placeholder="—">`).join("")}
      <button class="remove" data-remove="${i}" aria-label="Удалить строку ${i+1}" title="Удалить позицию">×</button>
    </div>`);
  $("matrix").innerHTML = `
    <div class="grid headingrow"><span>Позиция</span><span>Кол-во</span>${suppliers.join("")}</div>
    <div class="grid fees"><span>Доставка за заказ, ₽</span>${fees.join("")}</div>
    ${rows.join("")}`;
  $("add").disabled = draft.rows.length >= 100;
  calculate();
}

function calculate() {
  const expanded = !!$("compare").querySelector("details[open]");
  $("matrix").querySelectorAll(".chosen").forEach(el => el.classList.remove("chosen"));
  try {
    result = Vin.solve(draft);
  } catch (e) {
    result = null;
    $("result").innerHTML = `<div class="error"><strong>Расчёт на паузе</strong><p>${esc(e.message)}</p></div>`;
    $("compare").innerHTML = "";
    $("printout").textContent = "Расчёт не завершён: " + e.message;
    $("jump").textContent = "Проверить ввод ↓";
    $("print").disabled = $("export").disabled = true;
    return;
  }
  $("print").disabled = $("export").disabled = false;
  const {best, single, tips, names, fees, lines, allowed} = result;
  $("jump").textContent = "Итого: " + money(best.total) + " ↓";
  const vendors = p => p.ids.map(j => esc(names[j])).join(" + ");
  lines.forEach((r,i) => {
    $("matrix").querySelector(`[data-id="${r.i}"] [data-price="${best.picks[i]}"]`).classList.add("chosen");
  });
  const saving = !single ? "Ни у одного поставщика нет всех позиций." :
    single.total === best.total ? (draft.limit === 1 ? "Выбран заказ у одного поставщика." : "Можно заказать всё в одном месте.") :
    `<strong>Экономия ${money(single.total-best.total)}</strong>У одного поставщика: «${vendors(single)}» · <span class="rub">${money(single.total)}</span>`;
  const orders = best.ids.map(j => {
    let count = 0, sum = 0;
    lines.forEach((r,i) => {
      if (best.picks[i] === j) { count++; sum += r.qty*r.prices[j]; }
    });
    return `<div class="order c${j}"><div><strong><i class="pin"></i>${esc(names[j])}</strong>
      <span class="sub">Позиций: ${count} · доставка ${money(fees[j])}</span></div><b>${money(sum + fees[j])}</b></div>`;
  });
  const tip = tips.length ? `<div class="tip"><strong>О чём договориться</strong>Если у поставщика «${esc(names[tips[0].j])}» доставка будет дешевле <b>${money(tips[0].threshold)}</b>, заказ с ним станет выгоднее.</div>` : "";
  $("result").innerHTML = `<div class="ticket">
    <span class="kicker">Минимум с доставкой</span><div class="total">${money(best.total)}</div>
    <div class="line"><span>Товары</span><b>${money(best.goods)}</b></div>
    <div class="line"><span>Доставка</span><b>${money(best.shipping)}</b></div>
    <div class="save">${saving}</div>
    </div>
    <section class="card orders"><h2>Где заказать</h2>${orders.join("")}</section>${tip}`;
  $("compare").innerHTML = `<div class="card"><details ${expanded?"open":""}>
    <summary>Сравнить варианты <span>${allowed.length}</span></summary>
    <p class="sub">Самая низкая сумма для каждого возможного состава поставщиков.</p>
    ${allowed.map((p,i) => `<div class="line"><span>${vendors(p)}</span><b>${money(p.total)}</b>
       <span class="delta">${i===0?"Выбран":p.total===best.total?"Та же цена":"+"+money(p.total-best.total)}</span></div>`).join("")}
    </details></div><div class="legend"><i></i>Зелёным отмечены цены выбранного заказа.</div>`;
  $("printout").innerHTML = `<h1>${esc(draft.title || "Закупка")}</h1>
    <p>Вин Закупки · ${new Date().toLocaleDateString("ru-RU")} · расчёт в рублях</p>
    <table><thead><tr><th>Товар</th><th>Количество</th><th>Поставщик</th><th>Цена</th><th>Сумма</th></tr></thead><tbody>
    ${lines.map((r,i) => {
      const j = best.picks[i];
      return `<tr><td>${esc(r.name)}</td><td>${r.qty}</td><td>${esc(names[j])}</td><td>${money(r.prices[j])}</td><td>${money(r.prices[j]*r.qty)}</td></tr>`;
    }).join("")}
    ${best.ids.map(j=>`<tr><td>Доставка</td><td></td><td>${esc(names[j])}</td><td></td><td>${money(fees[j])}</td></tr>`).join("")}
    </tbody></table><h2>Итого с доставкой: ${money(best.total)}</h2>`;
}

function changed() {
  unsaved = true;
  $("state").textContent = "Черновик · не сохранён";
}
$("matrix").addEventListener("input", e => {
  const el = e.target, key = el.dataset;
  if (key.shop !== undefined) draft.shops[key.shop].name = el.value;
  else if (key.fee !== undefined) draft.shops[key.fee].fee = el.value;
  else {
    const row = draft.rows[el.closest(".row").dataset.id];
    if (key.price !== undefined) row.prices[key.price] = el.value;
    else if (el.classList.contains("name")) row.name = el.value;
    else row.qty = el.value;
  }
  changed(); calculate();
});
$("matrix").addEventListener("click", e => {
  const id = e.target.dataset.remove;
  if (id === undefined) return;
  const row = draft.rows[id];
  if ([row.name,row.qty,...row.prices].some(Boolean) && !confirm("Удалить позицию «"+(row.name||(+id+1))+"»?")) return;
  draft.rows.splice(+id, 1);
  if (!draft.rows.length) draft.rows.push(blank());
  changed(); render();
});
$("title").oninput = e => { draft.title = e.target.value; changed(); calculate(); };
$("limit").onchange = e => { draft.limit = Number(e.target.value); changed(); calculate(); };
$("add").onclick = () => {
  if (draft.rows.length >= 100) return;
  draft.rows.push(blank());
  changed(); render();
  $("matrix").querySelector(".row:last-child .name").focus();
};
const mayReplace = () => !unsaved || confirm("Заменить текущий расчёт? Несохранённые изменения пропадут.");
$("sample").onclick = () => { if (mayReplace()) loadDraft(example,"Пример · вымышленные цены"); };
$("fresh").onclick = () => {
  if (mayReplace()) loadDraft({version:1,title:"",limit:3,
    shops:[1,2,3].map(n=>({name:"Склад "+n,fee:"0"})), rows:[blank()]},"Новый расчёт");
};
function download(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text],{type:type+";charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$("save").onclick = () => {
  download(JSON.stringify(draft,null,2),"Вин-расчёт.json","application/json");
  $("state").textContent = "Проверьте файл JSON в загрузках";
  unsaved = false;
};
$("print").onclick = () => { if (result) window.print(); };
$("export").onclick = () => { if (result) download(Vin.csv(draft,result),"Вин-заказ.csv","text/csv"); };
$("open").onclick = () => $("file").click();
$("file").onchange = async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (file.size > 500000) throw Error();
    const data = JSON.parse(await file.text());
    Vin.checkDraft(data);
    if (mayReplace()) loadDraft(data,"Расчёт из файла");
  } catch {
    alert("Не удалось прочитать файл. Выберите JSON из «Вин Закупки» до 500 КБ. Расчёт не заменён.");
  }
};
window.addEventListener("beforeunload", e => {
  if (unsaved) { e.preventDefault(); e.returnValue = true; }
});
loadDraft(example,"Пример · вымышленные цены");
