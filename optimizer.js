/* Vin Zakupki · MIT. Inputs are decimal strings; all calculations use integer kopecks. */
"use strict";

const Vin = (() => {
  function money(input, field) {
    const s = input.trim();
    if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,2})?$/.test(s))
      throw Error(field + ": укажите рубли и до двух знаков после запятой.");
    const [rub, frac = ""] = s.replace(/\s/g,"").split(/[,.]/);
    const value = Number(rub) * 100 + Number(frac.padEnd(2, "0"));
    if (value > 100000000) throw Error(field + ": максимум 1 000 000 ₽.");
    return value;
  }

  // A file can contain a work in progress. Validate its shape before replacing the current draft.
  function checkDraft(d) {
    const str = (v, max) => typeof v === "string" && v.length <= max && !/[\x00-\x1f\x7f]/.test(v);
    const three = x => Array.isArray(x) && x.length === 3;
    if (d?.version !== 1 || !str(d.title, 64) || ![1,2,3].includes(d.limit) ||
        !three(d.shops) || !d.shops.every(s => str(s?.name, 24) && str(s?.fee, 20)) ||
        !Array.isArray(d.rows) || d.rows.length < 1 || d.rows.length > 100 ||
        !d.rows.every(r => str(r?.name, 70) && str(r?.qty, 10) && three(r?.prices) &&
                           r.prices.every(p => str(p, 20))))
      throw Error("Нужен файл расчёта «Вин Закупки» версии 1, от 1 до 100 строк.");
  }

  function solve(d) {
    checkDraft(d);
    const names = d.shops.map(s => s.name.trim());
    if (names.some(n => !n) || new Set(names.map(n => n.toLowerCase())).size !== 3)
      throw Error("Дайте поставщикам три разных названия.");
    const fees = d.shops.map((s, j) => money(s.fee, "Доставка · " + names[j]));
    const lines = [];
    d.rows.forEach((r, i) => {
      const row = "Строка " + (i+1);
      const name = r.name.trim(), qty = r.qty.trim();
      if (![name, qty, ...r.prices].some(v => v.trim())) return;
      if (!name) throw Error(row + ": укажите название товара.");
      if (!/^\d{1,5}$/.test(qty) || +qty < 1) throw Error(row + ": количество от 1 до 99 999 целых единиц.");
      const prices = r.prices.map((s,j) => s.trim() ? money(s,row+" · "+names[j]) : null);
      if (prices.every(p => p === null)) throw Error(row + ": нет ни одной цены.");
      lines.push({name, qty:+qty, prices, i});
    });
    if (!lines.length) throw Error("Заполните первую позицию, чтобы увидеть расчёт.");

    // Keep only the cheapest prefix for each exact set of suppliers already used.
    let states = new Map([[0, {goods:0, picks:[]}]]);
    for (const line of lines) {
      const next = new Map();
      for (const [mask, state] of states) {
        line.prices.forEach((price,j) => {
          if (price === null) return;
          const key = mask | (1 << j);
          const goods = state.goods + price * line.qty;
          if (!next.has(key) || goods < next.get(key).goods)
            next.set(key, {goods, picks:state.picks.concat(j)});
        });
      }
      states = next;
    }
    const plans = [];
    for (const [mask, state] of states) {
      const ids = [0,1,2].filter(j => mask & (1 << j));
      const shipping = ids.reduce((v,j) => v+fees[j],0);
      plans.push({...state,mask,ids,shipping,total:state.goods+shipping});
    }
    plans.sort((a,b) => a.total-b.total || a.ids.length-b.ids.length || a.mask-b.mask);
    const allowed = plans.filter(p => p.ids.length <= d.limit);
    if (!allowed.length) throw Error("При таком лимите не собрать заказ. Увеличьте число поставщиков.");
    const best = allowed[0];
    const single = allowed.find(p => p.ids.length === 1);
    // For any plan using supplier j, changing its fee moves the total one-for-one.
    const tips = [];
    for (const j of [0,1,2]) {
      if (best.ids.includes(j)) continue;
      const other = allowed.find(p => p.ids.includes(j));
      if (!other) continue;
      const threshold = best.total - other.total + fees[j];
      if (threshold > 0) tips.push({j, threshold});
    }
    tips.sort((a,b) => b.threshold-a.threshold);
    return {names, fees, lines, best, single, tips, allowed};
  }

  function csv(d, result) {
    const {names,fees,lines,best} = result;
    const rub = n => Math.floor(n/100)+","+String(n%100).padStart(2,"0");
    const rows = [["Расчёт",d.title],["Позиция","Количество","Поставщик","Цена за ед., ₽","Сумма, ₽"]];
    lines.forEach((r,i) => {
      const j = best.picks[i];
      rows.push([r.name,r.qty,names[j],rub(r.prices[j]),rub(r.prices[j]*r.qty)]);
    });
    best.ids.forEach(j => rows.push(["Доставка","",names[j],"",rub(fees[j])]));
    rows.push(["Итого","","","",rub(best.total)]);
    // Prevent untrusted names from becoming spreadsheet formulas.
    function cell(x) {
      let s = String(x);
      if (/^[\s\u200b-\u200f]*[=+@\-＝＋＠－]/u.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"','""') + '"';
    }
    return "\uFEFF"+rows.map(row => row.map(cell).join(";")).join("\r\n")+"\r\n";
  }
  return {checkDraft,solve,csv};
})();
if (typeof module !== "undefined" && module.exports) module.exports = Vin;
