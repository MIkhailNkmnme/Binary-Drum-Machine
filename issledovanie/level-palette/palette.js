// Учебный кадр с каждым уровнем 0–15. В нём бит равен чётности уровня.
(() => {
  'use strict';
  const levels = Array.from({length: 16}, (_, i) => i);
  const lab = document.querySelector('.lab');
  const level = lab.querySelector('#level');
  for (const n of levels) level.add(new Option(n, n));
  level.value = '6';

  function makeBranch(bit) {
    const panel = document.createElement('fieldset');
    panel.innerHTML = `
      <legend>${bit ? '1 · Нечётные' : '0 · Чётные'}</legend>
      <label>Палитра <select name="palette">
        <option value="bw">Ч/Б</option><option value="gray">Серые</option>
      </select></label>
      <label>Влож. чёт. <select name="depth"><option value="0">Выкл.</option></select></label>
      <span class="step"></span><div class="strip"></div>`;
    const depth = panel.querySelector('[name=depth]');
    for (let d = 1; d <= 32; d++) depth.add(new Option('Разряд ' + d, d));
    depth.value = '2';
    lab.querySelector('#branch-controls').append(panel);
    return {depth, palette: panel.querySelector('[name=palette]'),
      step: panel.querySelector('.step'), strip: panel.querySelector('.strip')};
  }
  const branches = [makeBranch(0), makeBranch(1)];
  function sample(n) {
    const {depth, palette} = branches[n % 2];
    const d = Number(depth.value);
    let value, rule;
    if (d === 0) {
      const cycle = palette.value === 'bw' ? [0, 255, 255, 0] : [32, 69, 106, 144, 181, 218, 250];
      value = cycle[n % cycle.length];
      rule = 'цикл из ' + cycle.length + ', остаток ' + n % cycle.length;
    } else {
      const step = 2 ** d;
      const group = n % step;
      rule = 'группа ' + group + ', ';
      if (palette.value === 'bw') {
        const digit = (n >>> (d - 1)) & 1;
        value = digit * 255;
        rule += 'разряд ' + d + ' = ' + digit;
      } else {
        const members = levels.filter(i => i % step === group);
        const i = members.indexOf(n);
        value = Math.round(255 * i / Math.max(1, members.length - 1));
        rule += 'место ' + (i + 1) + ' из ' + members.length;
      }
    }
    return {n, value, rule};
  }
  function draw(strip, samples, selected) {
    strip.replaceChildren(...samples.map(({n, value}) => {
      const cell = document.createElement('span');
      cell.textContent = n;
      cell.title = 'Уровень ' + n + ' · яркость ' + value;
      cell.setAttribute('aria-label', cell.title);
      cell.style.background = 'rgb(' + [value, value, value].join(',') + ')';
      if (value >= 128) cell.classList.add('light');
      if (n === selected) cell.classList.add('selected');
      return cell;
    }));
  }
  function render() {
    const n = Number(level.value);
    const samples = levels.map(sample);
    branches.forEach(({step, depth, strip}, bit) => {
      step.textContent = Number(depth.value) ? 'Шаг ' + 2 ** Number(depth.value) : 'Обычный цикл';
      draw(strip, samples.filter(s => s.n % 2 === bit), n);
    });
    draw(lab.querySelector('#merged'), samples, n);
    const {value, rule} = samples[n];
    lab.querySelector('#detail').textContent = n + ' = ' + n.toString(2).padStart(4, '0') +
      '₂ · бит ' + n % 2 + ' · ' + rule + ' · яркость ' + value;
  }
  lab.addEventListener('change', render);
  render();
  lab.hidden = false;
})();
