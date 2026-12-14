"use strict";

const numbers = new Intl.NumberFormat("ru");
const shares = new Intl.NumberFormat("ru", {style:"percent", maximumFractionDigits:2});
const balances = new Intl.NumberFormat("ru", {signDisplay:"exceptZero"});
const divisor = document.querySelector("#divisor"), phase = document.querySelector("#phase");
const images = document.querySelectorAll("#phase-figures img");

function table(caption, headers, items) {
  const wrapper = document.createElement("div");
  wrapper.className = "table-scroll";
  wrapper.tabIndex = 0;
  wrapper.setAttribute("aria-label", caption);
  const grid = document.createElement("table");
  wrapper.append(grid);
  grid.createCaption().textContent = caption;
  const head = grid.createTHead().insertRow();
  for (const label of headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    head.append(th);
  }
  const body = grid.createTBody();
  for (const [label, ...values] of items) {
    const row = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = label;
    row.append(th);
    for (const value of values) row.insertCell().textContent = value;
  }
  return wrapper;
}

function bitValues({zero, one, empty}) {
  const total = zero + one;
  return [numbers.format(zero), numbers.format(one), numbers.format(empty),
    total ? shares.format(one / total) : "—", balances.format(one - zero)];
}

const bitHeaders = ["Нули", "Единицы", "Пусто", "Доля единиц", "Баланс"];
const pairHeaders = [1024, 1025].flatMap(frame => bitHeaders.map(name => frame + " · " + name));
const counts = row => [...bitValues(row.first), ...bitValues(row.second), numbers.format(row.changed)];
const key = row => [row.divisor, row.dx, row.dy].join("-");
const shiftLabel = row => "(" + row.dx + ", " + row.dy + ")";

async function loadStudy() {
  const response = await fetch("analysis.json");
  if (!response.ok) throw Error("Data unavailable");
  const data = await response.json();
  const phases = new Map(data.phases.map(row => [key(row), row]));
  const comparison = document.querySelector("#selected-balance");
  const {width, height} = data.enlargedCanvas;

  function showPhase() {
    const row = phases.get(phase.value);
    const size = row.width + " × " + row.height;
    document.querySelector("#phase-size").textContent =
      size + " клеток · холст " + width + " × " + height + " · изменений " + numbers.format(row.changed);
    for (const [index, suffix] of ["1024", "1025", "difference"].entries()) {
      const file = "enlarged/" + phase.value + "-" + suffix + ".png";
      const url = window.pagesMediaURL?.(file) || file;
      images[index].src = url;
      images[index].width = width;
      images[index].height = height;
      images[index].parentElement.href = url;
    }
    comparison.replaceChildren(table("1/" + row.divisor + " · фаза " + shiftLabel(row),
      ["Кадр", ...bitHeaders], [["1024", ...bitValues(row.first)], ["1025", ...bitValues(row.second)]]));
  }

  function showDivisor() {
    const previous = phase.value;
    const rows = data.phases.filter(row => row.divisor === Number(divisor.value));
    phase.replaceChildren(...rows.map(row => new Option(shiftLabel(row), key(row))));
    const candidate = rows.find(row => key(row) === previous) ?? rows.find(row => row.changed > 0) ?? rows[0];
    phase.value = key(candidate);
    showPhase();
  }

  const regions = document.querySelector("#regions");
  const regionHeaders = ["Координаты", ...pairHeaders, "Изменилось"];
  for (const [caption, rows] of [["Полосы по 128 строк", data.bands], ["Левая часть, ось и правая часть", data.columnGroups]]) {
    regions.append(table(caption, regionHeaders, rows.map(row =>
      [row.start === row.end ? String(row.start) : row.start + "–" + row.end, ...counts(row)])));
  }
  const all = document.querySelector("#all-phases");
  for (const k of [2, 3, 4]) {
    all.append(table("Масштаб 1/" + k, ["Фаза", "Размер", ...pairHeaders, "Изменилось"],
      data.phases.filter(row => row.divisor === k).map(row => [shiftLabel(row), row.width + " × " + row.height, ...counts(row)])));
  }
  divisor.addEventListener("change", showDivisor);
  phase.addEventListener("change", showPhase);
  showDivisor();
}

loadStudy().catch(() => { document.querySelector("#data-error").hidden = false; });
