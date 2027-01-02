const kvSearchForm=`    <button type="button" class="gz-hx" id="sp-find-toggle" aria-controls="sp-find" aria-expanded="false" title="Поиск последовательностей Ромба‑2 и найденные кадры"><span>⌕ Поиск</span></button>
    <div id="sp-find" hidden role="region" aria-label="Поиск по спиралям">
      <div id="sp-find-handle">
        <span>✥　Поиск</span>
        <small>Поле · Кадр · Метод · №</small>
        <button type="button" id="sp-find-window" aria-label="Открыть поиск в отдельном окне" title="Открыть поиск в отдельном окне">↗ Окно</button>
        <button type="button" class="sp-square-key" id="sp-find-home" aria-label="Вернуть размер и положение поиска" title="Вернуть исходный размер и положение поиска">↺</button>
        <button type="button" class="sp-square-key" id="sp-find-hide" aria-label="Свернуть поиск" title="Свернуть поиск">×</button>
        <output id="sp-window-note" role="status" hidden>Окно не открылось. Разрешите всплывающие окна для сайта и нажмите «↗ Окно» ещё раз.</output>
      </div>
      <div id="sp-find-body">
      <div class="sp-query">
        <div class="sp-origin" hidden>
          <label>Исходная № <input id="sp-origin-row" type="number" min="1" value="1"></label>
          <input id="sp-origin" readonly type="text" aria-label="Исходный цикл до поиска строки">
          <small id="sp-origin-size"></small>
        </div>
        <div class="sp-word-editor">
          <div class="sp-mark-clip" aria-hidden="true"><div id="sp-marks"></div></div>
          <textarea id="sp-words" wrap="off" rows="3" spellcheck="false" autocomplete="off" aria-label="Последовательности для поиска, по одной на строку" placeholder="Введите 0 и 1, каждая строка отдельно"></textarea>
        </div>
        <div class="sp-find-row sp-actions">
          <button type="button" id="sp-sequences" aria-controls="sp-seq-list" aria-label="Последовательность" aria-expanded="false"><span>Последоват. ▾</span></button>
          <div id="sp-seq-list" role="group" aria-label="Последовательности поиска" hidden></div>
          <button type="button" id="sp-run" aria-pressed="false" title="Искать в этом кадре и на каждом следующем · Ctrl + Enter"><span>Искать</span></button>
          <button type="button" class="sp-square-key" id="sp-expand-words" aria-expanded="false" aria-controls="sp-full-list" aria-label="Развернуть список строк" title="Развернуть список на всё окно">⛶</button>
          <div class="sp-run-actions">
            <button type="button" id="sp-restart" title="Искать все строки с текущего кадра. Сохранённые кадры останутся в журнале."><span>Заново</span></button>
            <button type="button" id="sp-pause-hit" aria-pressed="false">Пауза при находке</button>
          </div>
        </div>
      </div>
      <dialog id="sp-full-list" aria-label="Искомые строки"></dialog>
      <div class="sp-options">
        <div class="sp-find-row">
          <label for="sp-target">Поле</label>
          <div class="sp-controls">
            <select id="sp-target">
              <option value="3" selected>A+B · Вместе</option>
              <option value="every">Все сразу</option>
              <option value="all">A, B и XOR</option><option value="1">A · Спираль</option>
              <option value="2">B · Зеркало</option><option value="4">XOR</option><option value="0">Источник</option>
            </select>
            <select id="sp-pair-mode" aria-label="Чтение A+B" title="Чтение совмещённой спирали">
              <option value="pair">A затем B</option>
              <option value="all">Все сразу</option>
              <option value="separate">Раздельно</option>
              <option value="or">ИЛИ</option>
              <option value="and">И</option>
            </select>
            <select id="sp-direction" aria-label="Направление поиска">
              <option value="all">Все прямые</option>
              <option value="combined">Все сразу · 4 + 2</option>
              <optgroup label="Сквозная спираль из центра">
                <option value="spiral">↻ ↺ Обе спирали</option>
                <option value="cw">↻ По часовой</option>
                <option value="ccw">↺ Против часовой</option>
              </optgroup>
              <option value="row">→ По рядам</option>
              <option value="col">↓ По столбцам</option><option value="diag">↘ Диагональ</option>
              <option value="antidiag">↙ Противодиагональ</option>
            </select>
          </div>
        </div>
        <div class="sp-find-row">
          <b>△ Поиск</b>
          <div class="sp-controls" id="sp-tri-query">
            <button type="button" id="sp-tri-prefix" aria-pressed="false" title="В каждом из первых N рядов одного треугольника найти соответствующую строку образца подряд в любом месте">Первые N строк</button>
            <label>N <input type="number" id="sp-tri-n" aria-label="Число строк от вершины" min="1" value="3"></label>
            <button type="button" id="sp-tri-sample" title="Заменить образец верхними строками сектора ↑ выбранного поля на текущем кадре">Взять ↑</button>
            <small id="sp-tri-hint" hidden></small>
          </div>
        </div>
        <div class="sp-find-row">
          <b>Фазы</b>
          <div class="sp-controls">
            <select id="sp-phase-scope" aria-label="Где искать">
              <option value="field">Поле</option><option value="plus">Поле + фазы</option><option value="only">Фазы отдельно</option><option value="joined">Через границы</option>
            </select>
            <select id="sp-phase-kind" aria-label="Фазы для поиска">
              <option value="between">Между битами · 4</option><option value="between16">Углы · 4 × 4</option>
              <option value="pack-between">Между · 4 сложены</option><option value="pack-between16">Углы · 16 сложены</option>
              <option value="pack-abcd">CDEF · сложены</option><option value="pack-abcd16">C1–F4 · сложены</option><option value="pack-root">A, B · сложены</option>
              <option value="abcd" selected>CDEF · 4</option><option value="abcd16">C1–F4 · 16</option><option value="root">Все ветви</option>
            </select>
            <button type="button" id="sp-phase-show" title="Выбрать начало обхода, шаг и ячейки">До края</button>
          </div>
        </div>
        <div class="sp-find-row">
          <b>Строка</b>
          <div class="sp-controls">
            <button type="button" title="Пропустить первый бит каждой строки запроса" data-flag="skipFirstBit" aria-pressed="false">Без 1-го бита</button>
            <button type="button" data-flag="inverse" aria-pressed="false">Инверсия</button>
            <button type="button" data-flag="reverse" aria-pressed="false">Реверс</button>
            <button type="button" data-flag="half" aria-pressed="false">Полуинверсия</button>
          </div>
        </div>
        <div class="sp-find-row">
          <b>Маска</b>
          <div class="sp-controls">
            <button type="button" title="Читать все биты линии" data-flag="unmasked" aria-pressed="true">Без маски</button>
            <button type="button" title="Читать второй, четвёртый и следующие чётные биты" class="sp-square-key" data-flag="mask01" aria-pressed="false">01</button>
            <button type="button" title="Читать первый, третий и следующие нечётные биты" class="sp-square-key" data-flag="mask10" aria-pressed="false">10</button>
            <button type="button" title="Сравнивать только биты, совпадающие с реверсом строки" data-flag="rowReverseMask" aria-pressed="false">Маска реверса</button>
          </div>
        </div>
        <div class="sp-find-row">
          <b>Пустоты</b>
          <div class="sp-controls">
            <button type="button" id="sp-empty-source" data-flag="emptySource" aria-pressed="false">Источник · 0</button>
            <button type="button" id="sp-empty-ab" data-flag="emptyAB" aria-pressed="false" aria-label="A+B · 00 и 11 пусты, 01=0, 10=1">A+B · 00 и 11</button>
            <small>01=0, 10=1</small>
          </div>
        </div>
        <div class="sp-cycle">
          <button type="button" id="sp-cycle" aria-pressed="false" title="Начать с 010. Искать строго по порядку и после каждой находки дописывать найденный вариант и повторять цикл на всём квадрате. Повторное нажатие — пауза или продолжение.">АктивПоиск</button>
          <button type="button" id="sp-cycle2" aria-pressed="false" title="Начать с 01. После каждой находки дописать найденный вариант справа и заново заполнить квадрат. Повторное нажатие ставит поиск на паузу или продолжает его.">АктивПоиск2</button>
          <button type="button" id="sp-cycle-manual" aria-pressed="false" title="Остановиться на начальном квадрате 010 или 01. Затем нажимайте → для поиска по одной строке">С шага 0</button>
          <button type="button" id="sp-cycle3" aria-pressed="false" aria-controls="sp-snake" title="Искать строки по кольцу змейки">Актив 3</button>
          <div id="sp-snake" hidden>
            <div><button type="button" id="sp-snake-full">1 · Квадрат 183 × 183</button>
              <button type="button" id="sp-snake-grow">2 · Квадрат растёт</button>
              <button type="button" id="sp-snake-reset">С начала</button>
              <button type="button" id="sp-snake-settings" aria-expanded="true" aria-controls="sp-snake-options">Настройки</button></div>
            <div id="sp-snake-options">
              <label>Искать <select id="sp-snake-rows"><option value="initial">Строки 1–256</option><option value="query">Из поля «Поиск»</option></select></label>
              <label>Промах <select id="sp-snake-rule"><option value="invert">1 · Инверсия всей змейки</option><option value="next">2 · Инверсия следующего</option><option value="row">3 · Инверсия строки</option><option value="first">4 · Инверсия первого бита</option></select></label>
              <div class="sp-snake-paths"><label title="Горизонтали, вертикали и обе диагонали. На краю продолжать с противоположной стороны"><input type="checkbox" id="sp-snake-lines" checked>Все прямые ↻</label>
              <label title="Читать спираль в обе стороны обхода от центра, замыкая конец на начало"><input type="checkbox" id="sp-snake-spirals">Спирали ↻ ↺</label></div>
              <small>Сначала кольцо змейки, затем кадры с 0 до первой находки в A, B, A+B и XOR. Промах только после полного оборота.</small>
              <small>Находка слева, инверсия при промахе справа. В растущем квадрате повторяем результат до края.</small>
            </div>
            <div><button type="button" id="sp-snake-first" title="Шаг 0">⇤</button>
             <button type="button" id="sp-snake-prev" title="Предыдущий шаг">← Назад</button>
             <output id="sp-snake-pos"></output>
             <button type="button" id="sp-snake-next" title="Следующий шаг">Вперёд →</button>
             <button type="button" id="sp-snake-last" title="Последний шаг">⇥</button>
             <button type="button" id="sp-snake-run">▶ Пуск</button>
             <button type="button" id="sp-snake-pause-hit" aria-pressed="false" title="Останавливать автопоиск после каждой находки в Актив 3">Пауза при находке</button>
             <button type="button" id="sp-snake-list" aria-expanded="false">Все шаги</button></div>
            <output id="sp-snake-info"></output>
            <output id="sp-snake-frames" hidden></output>
            <label><b id="sp-snake-before-len"></b><input id="sp-snake-before" type="text" aria-label="Змейка до шага" readonly></label>
            <label><b id="sp-snake-target-len"></b><input id="sp-snake-target" type="text" aria-label="Искомая строка этого шага" readonly></label>
            <label hidden><b id="sp-snake-inverse-len"></b><input id="sp-snake-inverse" type="text" aria-label="Инверсия для добавления справа" readonly></label>
            <output id="sp-snake-note" aria-live="polite"></output>
            <div id="sp-snake-found" hidden>
             <canvas id="sp-snake-map" width="200" height="200" title="Увеличить поле до шага"></canvas>
             <section>
              <strong id="sp-snake-where"></strong>
              <div id="sp-snake-match"></div>
              <div id="sp-snake-tools">
               <button type="button" id="sp-snake-prevbit" aria-label="Предыдущий найденный бит">‹</button>
               <output id="sp-snake-coordinate"></output>
               <button type="button" id="sp-snake-nextbit" aria-label="Следующий найденный бит">›</button>
               <button type="button" id="sp-snake-enlarge">На поле ↗</button>
              </div>
             </section>
            </div>
            <label><b id="sp-snake-len"></b><input id="sp-snake-ring" aria-label="Змейка" type="text" inputmode="numeric" autocomplete="off" spellcheck="false"><button type="button" id="sp-snake-apply">Применить</button></label>
            <div id="sp-snake-dirty" hidden><button type="button" id="sp-snake-cancel">Отменить ввод</button><small>Правка создаст новый шаг вместо последующих. Enter — применить, Esc — отменить.</small></div>
            <label><b id="sp-snake-pending-len"></b><input id="sp-snake-pending" type="text" aria-label="Следующая строка" readonly></label>
            <div><select id="sp-snake-side" aria-label="Куда дописать"><option value="right">Справа</option><option value="left">Слева</option></select>
             <input id="sp-snake-edit" type="text" aria-label="Дописать биты к змейке" placeholder="Биты 0 и 1" inputmode="numeric" autocomplete="off">
             <button type="button" id="sp-snake-add">Дописать</button>
             <button type="button" id="sp-snake-go" title="Дописать и искать следующую строку">Дописать и →</button></div>
            <div id="sp-snake-log" hidden></div>
          </div>
          <input id="sp-period" type="text" readonly hidden aria-label="Цикл Спирали с найденными строками">
          <div id="sp-cycle-steps" role="group" aria-label="Шаги построения цикла" hidden>
            <button type="button" class="sp-square-key" id="sp-cycle-first" title="К началу · Показать исходный цикл, сохранив находки" aria-label="К началу построения">⇤</button>
            <button type="button" class="sp-square-key" id="sp-cycle-prev" title="Предыдущий шаг построения" aria-label="Предыдущий шаг построения">←</button>
            <output id="sp-cycle-position"></output>
            <button type="button" class="sp-square-key" id="sp-cycle-next" title="Следующий шаг · В конце искать до одной новой находки" aria-label="Следующий шаг построения">→</button>
            <button type="button" class="sp-square-key" id="sp-cycle-last" title="К последней находке" aria-label="К последней находке">⇥</button>
            <button type="button" id="sp-cycle-list" aria-controls="sp-cycle-log" aria-expanded="false" title="Показать или скрыть все шаги построения">Все шаги</button>
            <output id="sp-cycle-added"></output>
          </div>
          <div id="sp-cycle-log" hidden role="group" aria-label="Все шаги построения"></div>
          <output id="sp-remaining"></output>
        </div>
      </div>
      <div class="sp-hits">
        <div class="sp-find-row">
          <output id="sp-result" role="status">Каждую строку ищем до первой находки</output>
          <button type="button" id="sp-png" disabled title="Сохранить полный кадр с подсветкой в PNG"><span>↓ PNG</span></button>
        </div>
        <div class="sp-find-row">
          <select id="sp-hit" aria-label="Совпадения в текущем кадре" disabled></select>
          <button type="button" id="sp-locate" disabled title="Приблизить выбранное совпадение"><span>⌖ Показать</span></button>
        </div>
        <div class="sp-find-row">
          <select id="sp-frames" aria-label="Сохранённые кадры Спирали"><option>Найденные кадры</option></select>
          <button type="button" id="sp-restore" disabled title="Открыть сохранённый кадр с подсветкой и настройками поиска"><span>К кадру</span></button>
        </div>
        <div class="sp-find-row"><small id="sp-storage">Кадры с находками сохраняются в этом браузере</small></div>
      </div>
      </div>
      <button type="button" class="sp-square-key" id="sp-find-resize" aria-label="Изменить размер поиска перетаскиванием или стрелками" title="Потяните за угол или нажмите стрелки, чтобы изменить размер">↘</button>
    </div>
`;
const kvSearchSlot=document.getElementById('sp-search-slot');
const kvActiveForm=`
 <button type="button" id="sp-active-toggle" hidden aria-expanded="false" aria-controls="sp-active">АктивПоиски</button>
 <section id="sp-active" role="region" aria-label="АктивПоиски" hidden>
  <div id="sp-active-handle">
   <strong>✥ АктивПоиски</strong>
   <button type="button" id="sp-active-input" aria-expanded="false" title="Изменить общий список строк">Строки</button>
   <button type="button" id="sp-active-search" title="Открыть обычный поиск и настройки полей">Поиск ↗</button>
   <button type="button" id="sp-active-window">↗ Окно</button>
   <button type="button" id="sp-active-home" title="Вернуть окно на место">↺</button>
   <button type="button" id="sp-active-hide" title="Скрыть активные поиски">×</button>
  </div>
  <div id="sp-active-body">
   <div id="sp-active-editor" hidden>
    <label>Общие строки с «Поиском»<textarea id="sp-active-words" wrap="off" rows="3" spellcheck="false"></textarea></label>
    <button type="button" id="sp-active-use">Применить строки</button>
   </div>
   <div class="sp-cycle"></div>
   <output id="sp-active-count"></output>
   <output id="sp-active-result" role="status"></output>
  </div>
  <div id="sp-active-row-title"></div>
  <div id="sp-active-rows" role="list" tabindex="0" aria-labelledby="sp-active-row-title"></div>
 </section>`;
if(kvSearchSlot){
 kvSearchSlot.outerHTML=kvSearchForm+kvActiveForm;
 const active=document.getElementById('sp-active'),controls=active.querySelector('.sp-cycle');
 const find=document.getElementById('sp-find'),old=find.querySelector('.sp-cycle');
 const remaining=old.querySelector('#sp-remaining');
 old.replaceWith(remaining);
 controls.append(...old.children);
 controls.after(find.querySelector('.sp-origin'));
}
const kvLocalSearch=location.protocol==='file:'&&document.getElementById('sp-local-worker');
const kvSearchWorker=kvLocalSearch?URL.createObjectURL(new Blob([kvLocalSearch.textContent],{type:'text/javascript'})):
 new URL('../../mayatnik/mayatnik-rhomb-sequence-search.js?v=1263',document.currentScript.src);

function kvSequenceChoices(sierpinski,limit=Infinity){
 const full=Math.min(256,Math.ceil(limit/2)),compact=Math.min(256,limit);
 let carpet=0;
 while(carpet<5&&3**(carpet+1)<=limit)carpet++;
 // Expand the full light cone by one cell at each edge. Keep edge zeros.
 function automaton(rule){
  const rows=['1'];
  while(rows.length<full){
   const prev=rows[rows.length-1];
   let line='',neighbours=0;
   for(let i=0;i<prev.length+2;i++){
    neighbours=((neighbours<<1)&7)|Number(prev[i]||0);
    line+=(rule>>neighbours)&1;
   }
   rows.push(line);
  }
  return rows;
 }
 const defaultRows=sierpinski('serp90',full);
 return [
  ['90',defaultRows],
  ['30',automaton(30)],
  ['60',automaton(60)],
  ['Начальная',ZZ_INITIAL_ROWS,true],
  ['Фибоначчи',KvSearchSource.fibonacci(256)],
  ['Слово Фибоначчи',KvSearchSource.fibonacciWords],
  ['Серп · Сжатый',sierpinski('serp',compact)],
  ['Серп · Перевёрнутый',sierpinski('serp-up',compact)],
  ['Серп · Инверсия',sierpinski('serp-not',compact)],
  ['Серп · Ромб',sierpinski('serp-rhomb',full)],
  ['Серп · Ромб ↓ 90',sierpinski('serp-down',full)],
  ['Серп · Ковёр',sierpinski('serp-carpet',carpet)]
 ];
}

// Журнал и адаптер к штатному worker поиска Ромба-2.
function createSpiralSearch(dialog,host){
 'use strict';
 const workerURL=kvSearchWorker;
 const custom=!!host.fields;
 const active=()=>custom?dialog.isConnected:dialog.open;
 // Оба окна могут переехать в другой документ независимо.
 const controls=new Map(Array.from(dialog.querySelectorAll('#sp-find [id],#sp-active [id]'),node=>[node.id,node]));
 const el=name=>controls.get('sp-'+name)||dialog.querySelector('#sp-'+name);
 const toggle=host.toggle||el('find-toggle'),panel=el('find'),words=el('words'),run=el('run');
 const pairMode=el('pair-mode'),direction=el('direction'),target=el('target'),pause=el('pause-hit');
 const pressed=button=>button.getAttribute('aria-pressed')==='true';
 const setPressed=(button,on)=>button.setAttribute('aria-pressed',String(!!on));
 const flags=[...panel.querySelectorAll('[data-flag]')];
 const emptySource=el('empty-source'),emptyAB=el('empty-ab');
 const scope=el('phase-scope'),kind=el('phase-kind'),showPhases=el('phase-show');
 const inspector=host.inspector,crossButton=el('cross-search');
 function joinedMode(){
  if(!inspector)return;
  const joined=scope.value==='joined';
  setPressed(crossButton,joined);
  if(!joined){inspector.joinSize(null);return}
  if(target.value==='0')target.value='1';
  if(!inspector.tight){
   const path=+kind.value?'abcd':kind.value.replace(/^pack-/,'');
   kind.value='pack-'+path;
   inspector.set(kind.value,inspector.step,false,inspector.filter,inspector.start,true,true);
   syncStep();
  }
 }
 if(!inspector)scope.closest('.sp-find-row').remove();
 else{
  for(const n of [4,16,64,128,256,512,1024,2048])kind.add(new Option('Обычные · '+n,n));
  inspector.onshow=()=>{if(!detached()&&innerWidth<1100&&!panel.hidden)expand(false);else place()};
  inspector.search=()=>{
   expand(true);
   if(scope.value==='field'){scope.value='only';updateOptions(scope)}
   if(!detached())scope.focus({preventScroll:true});
  };
  crossButton.onclick=()=>{
   scope.value='joined';scope.onchange();
   inspector.search();
  };
  scope.onchange=()=>{
   if(scope.value==='field'&&inspector.packed){
    kind.value=kind.value.slice(5);inspector.set(kind.value,inspector.step,false,inspector.filter);syncStep();
   }
   joinedMode();updateOptions(scope);
  };
  kind.onchange=()=>{
   if(scope.value==='joined'&&+kind.value)scope.value='only';
   if(scope.value==='field')scope.value='only';
   if(kind.value.includes('between'))inspector.set(kind.value,1,false,'all','center');
   else inspector.set(kind.value,0,false);
   joinedMode();syncStep();updateOptions(kind);
  };
  showPhases.onclick=()=>inspector.show(true);
  inspector.onchange=tight=>{
   kind.value=inspector.kind;syncStep();
   if(tight)scope.value='joined';
   else if((!inspector.tight&&scope.value==='joined')||(scope.value==='field'&&(inspector.packed||kind.value.includes('between'))))scope.value='only';
   joinedMode();
   if(scope.value!=='field')updateOptions(kind);else{syncFieldUrl();remember()}
  };
 }
 function syncStep(){
  const from={center:'A',neighbor:'B',both:'A и B'}[inspector.start];
  const label=+kind.value?'Показать':from+' · '+(inspector.step?'Шаг '+inspector.step:'До края');
  showPhases.textContent=label+(inspector.filter==='shared'?' · Общ.':inspector.filter==='single'?' · Од.':'');
 }
 function loadPhases(p){
  if(!inspector)return;
  scope.value=['only','plus','joined'].includes(p.phaseSearch)?p.phaseSearch:'field';
  const tight=p.phaseTight===true||p.phaseTight==='1';
  if(tight&&p.phaseSearch!=='plus'&&p.phaseSeparate!=='1'&&p.phaseSeparate!==true)scope.value='joined';
  kind.value=[...kind.options].some(o=>o.value===p.phaseKind)?p.phaseKind:'abcd';
  const half=kind.value.includes('between');
  if((kind.value.startsWith('pack-')||half&&!p.phaseSearch)&&scope.value==='field')scope.value='only';
  const legacy=p.v==='271'||p.phaseSearch&&p.text!==undefined;
  const step=p.phaseStep==null&&half?1:Number(p.phaseStep)||0;
  const joined=scope.value==='joined';
  if(joined&&!kind.value.startsWith('pack-'))kind.value='pack-'+(+kind.value?'abcd':kind.value);
  inspector.set(kind.value,step,false,p.phaseCells||'all',p.phaseStart||(legacy||half?'center':'both'),kind.value.startsWith('pack-'),tight||joined);
  joinedMode();inspector.joinSize(joined?p.joinedSize:null);syncStep();
 }
 const viewSource=el('view-source'),viewAB=el('view-ab');
 if(custom){
  el('cycle').hidden=el('cycle2').hidden=el('cycle3').hidden=true;
  emptySource.closest('.sp-find-row').hidden=true;
  target.replaceChildren(...host.fields.map(([id,label])=>new Option(label,String(id))));
  panel.setAttribute('aria-label','Поиск по Квадроромбу');
  el('frames').setAttribute('aria-label','Сохранённые кадры Квадроромба');
 }else{
  viewSource.onclick=()=>emptySource.click();
  viewAB.onclick=()=>emptyAB.click();
 }
 function syncEmpties(){
  pairMode.hidden=pressed(emptyAB)||!hasPair(target.value);
  if(custom)return;
  viewSource.setAttribute('aria-pressed',String(pressed(emptySource)));
  viewAB.setAttribute('aria-pressed',String(pressed(emptyAB)));
  host.setEmpties(pressed(emptySource),pressed(emptyAB));
 }
 const prefix=el('tri-prefix'),depth=el('tri-n'),hint=el('tri-hint'),sample=el('tri-sample');
 if(!host.triangleQuery)prefix.closest('.sp-find-row').remove();
 function prefixUI(){
  if(!host.triangleQuery)return;
  const exact=pressed(prefix);
  panel.classList.toggle('sp-prefix',exact);
  hint.hidden=!exact;
  hint.textContent='Каждую строку образца ищем в любом месте своего ряда';
  for(const control of [direction,scope,kind,showPhases,...flags.filter(b=>b!==emptyAB),el('cycle'),el('cycle2'),el('cycle3')])control.disabled=exact;
 }
 const skip=flags.find(node=>node.dataset.flag==='skipFirstBit');
 const result=el('result'),list=el('hit'),locate=el('locate'),png=el('png');
 const frames=el('frames'),restore=el('restore'),storage=el('storage');
 const labels=host.labels||['Источник','A','B','A+B','XOR'],arrows={0:'→',2:'↓',1:'↘','-1':'↙',cw:'↻',ccw:'↺'};
 const spiralModes={spiral:['cw','ccw'],cw:['cw'],ccw:['ccw']};
 const example70=!custom&&new URLSearchParams(location.search).get('cycleSteps')==='70';
 const prefKey=host.prefKey||'kvadrotron:spiral:search:v1'+(example70?':steps70':'');
 const workers=[];
 const hasPair=id=>!custom&&(id==='3'||id==='every');
 const readings={empty:'01=0, 10=1',pair:'A затем B',or:'ИЛИ',and:'И',separate:'Раздельно',all:'Все сразу'};
 let settings=null,busy=false,hits=[],chosen=-1,series=null,queued=0,restoring=0;
 let firstOpen=true,pass=null,queryKey='';
 const passKey=prefKey+':pass';
 const remaining=el('remaining');
 // The search is a floating tool window, independent of the player.
 const handle=el('find-handle'),home=el('find-home'),positionKey=prefKey+':position';
 const grip=el('find-resize'),sizeKey=prefKey+':size';
 const popButton=el('find-window'),windowNote=el('window-note'),body=el('find-body');
 const detached=()=>panel.ownerDocument!==document;
 const view=host.view||dialog.querySelector('.sp-view');
 const heading=host.heading||dialog.querySelector('header');
 if(host.triangleQuery)view.append(panel);
 let pos=[.5,0],drag=null,sizing=null;
 // Separate floating tool. The query and the canvas stay in the original document.
 const activePanel=el('active'),activeToggle=el('active-toggle');
 const output=el('active-result'),activeCount=el('active-count'),activeBody=el('active-body');
 const aw=name=>el('active-'+name);
 const rowList=aw('rows'),rowTitle=aw('row-title');
 let displayedRows=null,currentRow=-1;
 // Keep a small visible page per attempt, even for million-bit rings.
 const attempts=[];
 function attemptLine(i,e){
  const doc=rowList.ownerDocument,line=doc.createElement('div');
  line.className='sp-attempt';
  const make=(tag,text,where=line)=>{
   const node=doc.createElement(tag);node.textContent=text;where.append(node);return node;
  };
  const jump=make('button','Шаг '+(i+1));
  jump.type='button';jump.title='Показать результат этого шага';jump.onclick=()=>snakeMove(i+1);
  const n=i?snake.log[i-1].length:1,extra=e.type==='miss'?e.source.length:0;
  const action={miss:'промах',hit:'найдено',edit:'правка',hand:'ввод'}[e.type];
  make('small',action+(e.grid?' · '+e.grid.field+' '+e.grid.dir:e.type==='hit'?' · №'+(e.pos+1):'')+' · до '+bitSize(n)+(extra?' + '+extra:'')+(e.side?' ↻ '+e.length:''));
  const bits=make('code',''),size=144,total=n+extra,marks=SpiralLayout.matchRanges(e,n);
  let offset=0,prev,next,range;
  function page(start){
   offset=start;
   const end=Math.min(total,start+size),before=snake.valueAt(i),mask=snake.valueAt(i,true);
   bits.replaceChildren();
   const part=before.slice(start,end),colour=mask.slice(start,end);
   const style=i=>colour[i]+Number(marks.some(([a,b])=>start+i>=a&&start+i<b));
   for(let i=0,j;i<part.length;i=j){
    const flag=style(i);
    for(j=i+1;j<part.length&&style(j)===flag;j++){}
    const container=flag[1]==='1'?make('mark','',bits):bits;
    if(flag[0]==='1')make('em',part.slice(i,j),container);
    else container.append(part.slice(i,j));
   }
   if(end>n){
    make('i',start>n?'… ':' + ',bits);
    make('em',e.bits.slice(Math.max(0,start-n),end-n),bits);
   }
   if(range){
    range.textContent=(start+1)+'–'+end+' / '+total;
    prev.disabled=!start;next.disabled=end===total;
   }
  }
  if(total>size){
   prev=make('button','‹');range=make('small','');next=make('button','›');
   prev.type=next.type='button';
   prev.title='Предыдущие биты';next.title='Следующие биты';
   prev.onclick=()=>page(offset-size);next.onclick=()=>page(offset+size);
  }
  page(marks.length?Math.floor(e.pos/size)*size:0);
  return line;
 }
 function showAttempts(plan){
  const count=plan?.shown||0;
  while(attempts.length&&(attempts.length>count||attempts.at(-1).entry!==plan.log[attempts.length-1]))
   attempts.pop().line.remove();
  while(attempts.length<count){
   const i=attempts.length,entry=plan.log[i],line=attemptLine(i,entry);
   const id=entry.index-Number(entry.type==='hit');
   rowList.children[Math.min(id,plan.rows.length-1)].append(line);
   attempts.push({entry,line});
  }
 }
 function displayRows(rows,index=-1,source='Из поля «Поиск»',plan=null){
  if(!rowList)return;
  if(rows!==displayedRows){
   const doc=rowList.ownerDocument,fragment=doc.createDocumentFragment();
   for(const [i,bits] of rows.entries()){
    const item=doc.createElement('div'),num=doc.createElement('b'),value=doc.createElement('span');
    item.setAttribute('role','listitem');
    num.textContent=i+1;value.textContent=bits;
    item.append(num,value);fragment.append(item);
   }
   attempts.length=0;rowList.replaceChildren(fragment);rowList.scrollTop=0;
   displayedRows=rows;currentRow=-1;
  }
  rowTitle.textContent=source+' · '+rows.length+' стр.'+(index<0?'':index===rows.length?' · Все найдены':' · Ищем №'+(index+1));
  if(plan){
   const legend=rowList.ownerDocument.createElement('em');
   legend.textContent='инверсия';rowTitle.append(' · ',legend);
  }
  const changed=attempts.length!==(plan?.shown||0)||attempts.length&&attempts.at(-1).entry!==plan?.log[attempts.length-1];
  showAttempts(plan);
  if(index===currentRow&&!changed)return;
  rowList.children[currentRow]?.removeAttribute('aria-current');
  const item=rowList.children[index];
  if(item){
   item.setAttribute('aria-current','step');
   const focus=item.querySelector('.sp-attempt:last-child')||item;
   const dy=focus.getBoundingClientRect().top-rowList.getBoundingClientRect().top;
   if(dy<0||dy+focus.offsetHeight>rowList.clientHeight)
    rowList.scrollTop+=dy-Math.max(0,(rowList.clientHeight-focus.offsetHeight)/2);
  }else if(index===rows.length)rowList.scrollTop=rowList.scrollHeight;
  currentRow=index;
 }
 function queryRows(){
  return words.value.split(/\r?\n/).map(line=>line.replace(/\s/g,'')).filter(Boolean);
 }
 let activeTool,activeResize,activePos=[1,0];
 function placeActive(){
  if(!activePanel||activePanel.hidden||activeTool?.active())return;
  const rail=side=>parseFloat(view.style.getPropertyValue('--rail-'+side))||0;
  const x=rail('left'),y=Math.max(heading.offsetHeight,parseFloat(view.style.getPropertyValue('--sp-top-row'))||0)+3;
  const width=Math.max(0,innerWidth-x-rail('right')),height=Math.max(0,innerHeight-y-rail('bottom'));
  activePanel.style.maxWidth=width+'px';activePanel.style.maxHeight=height+'px';
  activePanel.style.left=x+Math.round(activePos[0]*(width-activePanel.offsetWidth))+'px';
  activePanel.style.top=y+Math.round(activePos[1]*(height-activePanel.offsetHeight))+'px';
  return [x,y,width-activePanel.offsetWidth,height-activePanel.offsetHeight];
 }
 function showActive(show){
  if(!activePanel)return;
  if(activeTool.active()){if(show)activeTool.focus();return}
  if(!show){stopSnake();if(cycle?.running)pauseCycle('Пауза')}
  activePanel.hidden=!show;activeToggle.setAttribute('aria-expanded',String(show));
  if(show){
   if(!panel.hidden&&panel.ownerDocument===document&&panel.offsetWidth+activePanel.offsetWidth<innerWidth-100&&pos[0]===.5){
    pos=[0,pos[1]];place();
   }
   placeActive();
  }
 }
 if(activePanel){
  view.append(activePanel);
  const key=prefKey+':active-window';
  try{
   const data=JSON.parse(localStorage.getItem(key));
   if(data?.pos?.length===2&&data.pos.every(n=>n>=0&&n<=1))activePos=data.pos;
  }catch{}
  const head=aw('handle'),windowBtn=aw('window');
  activeTool=mountSpiralWindow(activePanel,{
   title:'АктивПоиски',appName:host.appName,bodyId:'spiral',styles:['grozd.css','spiral.css','spiral-groups.css'],
   after(win){
    windowBtn.textContent=win?'↙ Назад':'↗ Окно';
    activeToggle.setAttribute('aria-expanded',String(!win&&!activePanel.hidden));
    if(!win)placeActive();
   },
   blocked(){output.textContent='Разрешите всплывающие окна и нажмите «↗ Окно» ещё раз.'}
  });
  activeToggle.onclick=()=>showActive(activePanel.hidden||activeTool.active());
  aw('hide').onclick=()=>showActive(false);
  aw('search').onclick=()=>expand(true);
  aw('home').onclick=()=>{
   activePos=[1,0];activePanel.style.width=activePanel.style.height='';
   try{localStorage.removeItem(key)}catch{}placeActive();
  };
  windowBtn.onclick=()=>activeTool.active()?activeTool.dock():activeTool.open(Math.max(440,activePanel.offsetWidth),Math.max(370,activePanel.offsetHeight));
  aw('input').onclick=()=>{
   const editor=aw('editor');editor.hidden=!editor.hidden;
   aw('input').setAttribute('aria-expanded',String(!editor.hidden));
   if(!editor.hidden){aw('words').value=words.value;aw('words').focus()}
  };
  aw('use').onclick=()=>{
   const wasSnake=!!snake;
   words.value=aw('words').value;words.oninput();remember();aw('input').click();
   if(wasSnake){sc('rows').value='query';openSnake()}
  };
  let hold;
  head.onpointerdown=e=>{
   if(e.button!==0||activeTool.active()||e.target.closest('button'))return;
   const {left,top}=activePanel.getBoundingClientRect();
   hold=[e.clientX-left,e.clientY-top];head.setPointerCapture(e.pointerId);
  };
  head.onpointermove=e=>{
   if(!hold)return;
   const [x,y,w,h]=placeActive();
   const clamp=v=>Math.min(1,Math.max(0,v));
   activePos=[w?clamp((e.clientX-hold[0]-x)/w):0,h?clamp((e.clientY-hold[1]-y)/h):0];placeActive();
  };
  head.onlostpointercapture=()=>{hold=null;try{localStorage.setItem(key,JSON.stringify({pos:activePos}))}catch{}};
  activeResize=new ResizeObserver(placeActive);activeResize.observe(view);activeResize.observe(activePanel);
  view.addEventListener('spiraldock',placeActive);
  for(const [a,b] of [[activePanel,panel],[panel,activePanel]])a.addEventListener('pointerdown',()=>{
   if(a.ownerDocument===document){a.style.zIndex='10';b.style.zIndex='8'}
  },true);
 }

 function setSize(w,h){
  panel.style.width=w+'px';panel.style.height=h+'px';
 }
 try{
  const size=JSON.parse(localStorage.getItem(sizeKey));
  if(Array.isArray(size)&&size.length===2&&size.every(n=>Number.isFinite(n)&&n>0))setSize(...size);
 }catch{}
 try{
  const saved=JSON.parse(localStorage.getItem(positionKey));
  if(Array.isArray(saved)&&saved.length===2&&saved.every(Number.isFinite))pos=saved;
 }catch{}
 function limits(){
  // Keep the entire movable strip reachable, including the return drag.
  // Do not overwrite the user's chosen window size when the edge changes.
  const rail=side=>parseFloat(view.style.getPropertyValue('--rail-'+side))||0;
  const left=rail('left'),right=rail('right'),bottom=rail('bottom');
  const top=(custom?heading.getBoundingClientRect().bottom:Math.max(heading.offsetHeight,parseFloat(view.style.getPropertyValue('--sp-top-row'))||0))+3;
  panel.style.setProperty('--find-left',left+'px');
  panel.style.setProperty('--find-right',right+'px');
  panel.style.setProperty('--find-top',top+'px');
  return {left,top,w:Math.max(0,innerWidth-panel.offsetWidth-left-right),h:Math.max(0,innerHeight-panel.offsetHeight-top-bottom)};
 }
 function place(){
  if(detached()||panel.hidden||!active())return;
  const {left,top,w,h}=limits();
  const diagram=inspector&&document.getElementById('sp-abcd-panel');
  let x=left+w*pos[0];
  if(diagram?.offsetWidth&&innerWidth>=1100&&!drag&&!sizing&&pos[0]===.5){
   const room=diagram.getBoundingClientRect().left-panel.offsetWidth-6;
   if(room>=left)x=Math.min(x,room);
  }
  panel.style.left=x+'px';panel.style.top=top+h*pos[1]+'px';
 }
 function savePosition(){
  try{localStorage.setItem(positionKey,JSON.stringify(pos))}catch{}
 }
 // Keep the opposite corner in place while the editor grows.
 function resizeWindow(box,dw,dh){
  setSize(Math.min(innerWidth,Math.max(0,box.width+dw)),Math.min(innerHeight,Math.max(0,box.height+dh)));
  const {left,top,w,h}=limits();
  pos=[w?Math.min(1,Math.max(0,(box.left-left)/w)):.5,h?Math.min(1,Math.max(0,(box.top-top)/h)):0];
  place();
 }
 function saveSize(){
  savePosition();
  try{localStorage.setItem(sizeKey,JSON.stringify([panel.offsetWidth,panel.offsetHeight]))}catch{}
 }
 grip.onpointerdown=e=>{
  if(drag||sizing||e.button!==0||!e.isPrimary)return;
  hideMenu();
  sizing={id:e.pointerId,box:panel.getBoundingClientRect(),x:e.clientX,y:e.clientY};
  grip.setPointerCapture(e.pointerId);
 };
 grip.onpointermove=e=>{
  if(sizing?.id!==e.pointerId)return;
  resizeWindow(sizing.box,e.clientX-sizing.x,e.clientY-sizing.y);
 };
 grip.onlostpointercapture=e=>{
  if(sizing?.id!==e.pointerId)return;
  sizing=null;saveSize();
 };
 grip.onkeydown=e=>{
  const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  resizeWindow(panel.getBoundingClientRect(),...delta);saveSize();
 };
 home.onclick=()=>{
  pos=[.5,0];panel.style.width=panel.style.height='';body.scrollTop=0;
  try{localStorage.removeItem(sizeKey)}catch{}
  place();savePosition();
 };
 handle.ondblclick=e=>{if(!detached()&&!e.target.closest('button'))home.click()};
 el('find-hide').onclick=()=>toggle.click();
 panel.addEventListener('pointerdown',e=>{
  if(detached()||drag||sizing||e.button!==0||!e.isPrimary||e.target.closest('button,select,input,label,textarea,#sp-full-list,.sp-word-editor'))return;
  hideMenu();
  const box=panel.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX-box.left,y:e.clientY-box.top};
  panel.setPointerCapture(e.pointerId);panel.classList.add('moving');
 });
 panel.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const {left,top,w,h}=limits(),bound=x=>Math.max(0,Math.min(1,x));
  if(w)pos[0]=bound((e.clientX-drag.x-left)/w);
  if(h)pos[1]=bound((e.clientY-drag.y-top)/h);
  place();
 });
 panel.addEventListener('lostpointercapture',e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;panel.classList.remove('moving');savePosition();
 });
 const tracker=new ResizeObserver(place);
 tracker.observe(panel);tracker.observe(view);
 tracker.observe(heading);
 view.addEventListener('spiraldock',place);
 window.addEventListener('resize',place);
 // Keep original row indices. Skipping an entry must not renumber later hits.
 // Old pendulum journals kept the pendulum frame in the series and
 // indexed by spiral shift only. Convert on read without rewriting the archive.
 function frameKeys(state){
  if(state[0]!=='pend'||!state[5])return step=>step;
  const k=state[5];
  if(state[2]===spiralPendulumLength(state[1],k,state[7]==='rhomb'||state.includes('bottom=0')))state[2]=0;
  state[5]=0;
  return step=>k+'/'+step;
 }
 function frameLabel(step){
  return typeof step==='string'?'М'+step.replace('/','/С'):'Кадр '+step;
 }
 // Negative results are valid for the rest of this pass. Bound their
 // in-memory cache independently of the number of frames in a long film.
 const emptyFrames=new Set();
 function begin(state,step){
  emptyFrames.clear();
  const total=settings.prefix?settings.nRows:settings.rows.filter(row=>row.length>Number(settings.skipFirstBit)).length;
  pass={state,queryKey,total,first:step,seen:new Set(),frames:new Map()};
  series=null;
 }
 function samePass(state){
  return pass?.queryKey===queryKey&&state.length===pass.state.length&&state.every((v,i)=>v===pass.state[i]);
 }
 function rememberPass(){
  try{
   const frames=[...pass.frames].map(([step,found])=>[step,found.map(pack)]);
   sessionStorage.setItem(passKey,JSON.stringify({...pass,seen:[...pass.seen],frames}));
  }catch{try{sessionStorage.removeItem(passKey)}catch{}}
 }
 function resume(){
  try{
   const saved=JSON.parse(sessionStorage.getItem(passKey));
   if(saved){
    const key=frameKeys(saved.state);
    pass={...saved,first:key(saved.first),seen:new Set(saved.seen),
     frames:new Map(saved.frames.map(([step,found])=>[key(step),found.map(unpack)]))};
   }
  }catch{pass=null}
 }
 function progress(){
  showMarks();
  const left=pass.total-pass.seen.size;
  remaining.textContent='Найдено '+pass.seen.size+' из '+pass.total+' · '+(left?'Осталось '+left:'Готово');
  toggle.dataset.total=String(pass.seen.size);
 }

 const sequences=el('sequences'),menu=el('seq-list');
 const sets=kvSequenceChoices(host.sierpinski),defaultRows=sets[0][1];
 const choices=sets.map(([name,rows,omitFirst=false])=>{
  const button=document.createElement('button'),text=rows.join('\n');
  button.type='button';button.textContent=name;
  const count=document.createElement('small');
  count.textContent=rows.length+' стр.';button.append(count);
  button.title=omitFirst?'Ромб‑2 · Без первого бита':rows.slice(0,3).map(line=>line.length>20?line.slice(0,20)+'…':line).join(' · ');
  button.onclick=()=>{
   hideMenu(true);host.stop();clearMarks();
   words.value=text;words.scrollTop=words.scrollLeft=0;
   setPressed(skip,omitFirst);presets();start();
  };
  menu.append(button);
  return {button,text,name};
 });
 let sequenceName;
 const marks=el('marks'),marked=new Map();
 let lineMarks=[],markedPass=null;
 words.value=defaultRows.join('\n');
 function presets(){
  const value=words.value;
  numberLines(value);
  sequenceName='Свой список';
  for(const {button,text,name} of choices){
   button.setAttribute('aria-pressed',String(value===text));
   if(value===text)sequenceName=/^\d+$/.test(name)?'Правило '+name:name;
  }
  sequences.title='Выбрано · '+sequenceName;
  if(rowList)displayRows(queryRows());
 }
 presets();
 function hideMenu(focus=false){
  menu.hidden=true;sequences.setAttribute('aria-expanded','false');
  if(focus)sequences.focus({preventScroll:true});
 }
 sequences.onclick=()=>{
  if(!menu.hidden){hideMenu();return}
  menu.hidden=false;sequences.setAttribute('aria-expanded','true');
  const rect=sequences.parentElement.getBoundingClientRect();
  const bounds=(full.open?full:body).getBoundingClientRect();
  const below=bounds.bottom-rect.bottom,over=rect.top-bounds.top;
  const above=below<menu.scrollHeight+6&&over>below;
  menu.classList.toggle('above',above);
  menu.style.maxHeight=Math.max(52,(above?over:below)-4)+'px';
  (menu.querySelector('[aria-pressed=true]')||menu.firstElementChild).focus();
 };
 menu.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();hideMenu(true);return}
  const i=choices.findIndex(item=>item.button===e.target),n=choices.length;
  const next={ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[e.key];
  if(next!==undefined){e.preventDefault();choices[next].button.focus()}
 };
 function dismissMenu(e){
  if(!menu.hidden&&!menu.contains(e.target)&&!sequences.contains(e.target))hideMenu();
 }
 dialog.addEventListener('pointerdown',dismissMenu,true);
 dialog.addEventListener('focusin',dismissMenu);
 // Mirror the editor with the same font and available width. The gutter
 // and highlights follow soft wraps without adding characters to the query.
 function numberLines(text){
  clearMarks();lineMarks=[];
  const fragment=document.createDocumentFragment();
  for(const line of text.split('\n')){
   const row=document.createElement('span');
   if(line.trim()){lineMarks.push(row);row.dataset.number=lineMarks.length}
   row.textContent=line;fragment.append(row);
  }
  marks.replaceChildren(fragment);
  alignMarks();
 }
 function alignMarks(){marks.style.transform='translateY('+(-words.scrollTop)+'px)'}
 function sizeMarks(){
  marks.parentElement.style.height=words.clientHeight+'px';
  marks.style.width=(words.clientWidth+words.offsetLeft)+'px';
  alignMarks();
 }
 words.addEventListener('scroll',alignMarks,{passive:true});
 const marksTracker=new ResizeObserver(sizeMarks);marksTracker.observe(words);
 // The gutter has no editable characters. Scroll it together with the bits.
 marks.addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY||words.scrollHeight<=words.clientHeight)return;
  const unit=e.deltaMode===1?16:e.deltaMode===2?words.clientHeight:1;
  words.scrollTop+=e.deltaY*unit;e.preventDefault();
 },{passive:false});
 function clearMarks(){
  for(const mark of marked.values()){
   mark.classList.remove('found','picked');mark.querySelector('.sp-match')?.remove();
  }
  marked.clear();markedPass=null;
 }
 function method(hit){
  const flags=hit.variantFlags,label=hit.variantLabel||'';
  // Older saved frames only have the full Russian name of the variant.
  const inverse=flags?.inverse??label.includes('полная инверсия');
  const reverse=flags?.reverse??label.includes('реверс');
  const half=flags?.half??/полуинверсия|среднего|только среднего/.test(label);
  const mask=flags?.positionMask||hit.positionMask||label.match(/по маске (01|10)/)?.[1]||'';
  const variant=(half?'½':'')+(inverse?'И':'')+(reverse?'Р':'')||'Пр';
  return arrows[hit.dir]+' '+variant+(settings.rowReverseMask?'М':'')+mask+(settings.skipFirstBit?'−1':'');
 }
 function addMatch(mark,hit,step){
  const badge=document.createElement('em'),field=document.createElement('b');
  const xy=document.createElement('small'),frame=document.createElement('i');
  badge.className='sp-match';
  const kind=hit.reading||(hit.field===3?settings.pairMode:null);
  field.textContent=hit.field===0?(settings.emptySource?'Исх1':'Исх'):
   hit.field===3?({or:'A∨B',and:'A∧B',empty:'A≠B'}[kind]||'A+B'):labels[hit.field];
  if(hit.joinedLabel)field.textContent=hit.joinedLabel.includes(' → ')?'Стык':'Фаза';
  if(hit.phaseName)field.textContent=SpiralPhases.label(hit.phaseName).split('/')[0].replace(/^\d+ · /,'№');
  xy.textContent=hit.c/hit.scale+','+hit.r+(hit.layers?.[0]||'');
  const pend=typeof step==='string';
  frame.textContent=pend?frameLabel(step):'к'+step;
  badge.append(field,xy,frame,method(hit));
  badge.title=(hit.joinedLabel?'Вплотную · '+hit.joinedLabel+' · ':hit.phaseName?'Фаза '+SpiralPhases.label(hit.phaseName)+' · ':'')+(pend?'Маятник '+step.replace('/',' · Спираль '):'Кадр '+step)+' · '+labels[hit.field]+(kind?' · '+readings[kind]:'')+
   ' · X '+hit.c/hit.scale+', Y '+hit.r+(hit.layers?' · начало '+hit.layers[0]:'')+
   ' · '+arrows[hit.dir]+' '+hit.variantLabel+(settings.rowReverseMask?' · маска реверса':'')+
   (settings.skipFirstBit?' · без 1-го бита':'');
  mark.append(badge);
 }
 function showMarks(){
  if(markedPass!==pass){
   clearMarks();markedPass=pass;
   query.toggleAttribute('data-pend',pass.state[0]==='pend');
  }
  if(marked.size===pass.seen.size)return;
  for(const [step,batch] of pass.frames)for(const hit of batch){
   const mark=lineMarks[hit.i];
   if(!mark||marked.has(hit.i))continue;
   addMatch(mark,hit,step);
   mark.classList.add('found');marked.set(hit.i,mark);
  }
  // An old archive may only have the row number, with no matching frame.
  for(const index of pass.seen){
   const mark=lineMarks[index];
   if(!mark||marked.has(index))continue;
   mark.classList.add('found');marked.set(index,mark);
  }
 }
 const full=el('full-list'),query=words.closest('.sp-query'),expandWords=el('expand-words');
 function resizeList(open){
  if(full.open===open)return;
  hideMenu();
  const y=words.scrollTop;
  const anchor=[...marks.children].find(row=>row.offsetTop+row.offsetHeight>y);
  if(open){
   full.append(query);full.showModal();
  }else{
   full.close();full.before(query);
  }
  words.wrap=open?'soft':'off';
  expandWords.textContent=open?'↙':'⛶';
  expandWords.title=open?'Свернуть список · Esc':'Развернуть список на всё окно';
  expandWords.setAttribute('aria-label',open?'Свернуть список строк':'Развернуть список строк');
  expandWords.setAttribute('aria-expanded',String(open));
  expandWords.focus({preventScroll:true});
  sizeMarks();
  words.scrollLeft=0;words.scrollTop=anchor?.offsetTop||0;alignMarks();
 }
 expandWords.onclick=()=>resizeList(!full.open);
 full.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();resizeList(false)}
 };
 full.oncancel=e=>{e.preventDefault();resizeList(false)};
 let scroll,windowTracker;
 const toolWindow=mountSpiralWindow(panel,{
  title:'Поиск',appName:host.appName,bodyId:'spiral',styles:['grozd.css','spiral.css','spiral-groups.css'],
  before(){
   resizeList(false);hideMenu();windowTracker?.disconnect();windowTracker=null;
   scroll=[words.scrollTop,words.scrollLeft,body.scrollTop];
   drag=sizing=null;panel.classList.remove('moving');
  },
  after(win){
   popButton.textContent=win?'↙ В '+(host.appName||'Спираль'):'↗ Окно';
   popButton.setAttribute('aria-label',win?'Вернуть поиск в '+(host.appName||'Спираль'):'Открыть поиск в отдельном окне');
   popButton.title=popButton.getAttribute('aria-label');
   toggle.setAttribute('aria-expanded',String(!win&&!panel.hidden));
   if(win){
    win.document.addEventListener('pointerdown',dismissMenu,true);
    win.document.addEventListener('focusin',dismissMenu);
    windowTracker=new win.ResizeObserver(sizeMarks);windowTracker.observe(words);
   }else place();
   words.scrollTop=scroll[0];words.scrollLeft=scroll[1];body.scrollTop=scroll[2];
   sizeMarks();
   if(active()&&!panel.hidden)popButton.focus({preventScroll:true});
  },
  blocked(){windowNote.hidden=false}
 });
 popButton.onclick=()=>{
  windowNote.hidden=true;
  if(toolWindow.active())toolWindow.dock();
  else toolWindow.open(Math.max(420,panel.offsetWidth),Math.max(420,panel.offsetHeight));
 };
 function pointToRow(index){
  marks.querySelector('.picked')?.classList.remove('picked');
  const mark=marked.get(index)||(cycle&&lineMarks[index]);if(!mark)return;
  mark.classList.add('picked');words.scrollLeft=0;
  const top=mark.offsetTop;
  if(top<words.scrollTop||top+mark.offsetHeight+8>words.scrollTop+words.clientHeight){
   words.scrollTop=Math.max(0,top-20);alignMarks();
  }
 }

 function prefs(){
  return {...(host.triangleQuery?{prefix:pressed(prefix),nRows:depth.valueAsNumber||0}:{}),...(inspector?{phaseSearch:scope.value,phaseTight:inspector.tight,phaseSeparate:scope.value==='only'&&inspector.tight,phaseKind:kind.value,phaseStep:inspector.step,phaseCells:inspector.filter,phaseStart:inspector.start}:{}),text:words.value,target:target.value,pairMode:hasPair(target.value)?pairMode.value:undefined,mode:direction.value,pause:pressed(pause),
   ...Object.fromEntries(flags.map(node=>[node.dataset.flag,pressed(node)]))};
 }
 function apply(p){
  loadPhases(p);
  setPressed(prefix,p.prefix);depth.value=p.nRows??3;
  pairMode.value=p.pairMode||'pair';pairMode.hidden=!hasPair(p.target);
  words.value=p.text;presets();target.value=p.target;direction.value=p.mode;setPressed(pause,p.pause);
  for(const node of flags)setPressed(node,p[node.dataset.flag]);
  syncEmpties();prefixUI();
 }
 function remember(){
  try{localStorage.setItem(prefKey,JSON.stringify({...prefs(),default90:true,combined:true,enabled:!!settings&&!cycle,open:!panel.hidden}))}catch{}
 }
 function message(text,error=false){
  const target=output&&(snake||cycle||(!activePanel.hidden&&panel.hidden))?output:result;
  target.classList.toggle('error',error);target.textContent=text;
 }
 function storageNote(text,error=false){
  storage.classList.toggle('error',error);storage.textContent=text;
 }
 function expand(show){
  if(detached()){if(show)toolWindow.focus();return}
  if(!show){resizeList(false);hideMenu();windowNote.hidden=true}
  panel.hidden=!show;if(inspector)host.draw();toggle.setAttribute('aria-expanded',String(show));
  if(show){place();page(0);if(activePanel&&!activePanel.hidden&&!activeTool.active())showActive(true)}
  remember();
 }
 function options(singleStage=false){
  const p=prefs(),lines=p.text.split(/\r?\n/).map(line=>line.replace(/\s/g,''));
  if(p.prefix&&!singleStage){
   if(!Number.isInteger(p.nRows)||p.nRows<1||p.nRows>(host.side()-1)/2)throw Error('N должно быть от 1 до '+((host.side()-1)/2)+'.');
   const config={...p,rows:lines.slice(0,p.nRows),phaseSearch:'field',skipFirstBit:false,triangleLines:true};
   host.triangleQuery(config,'validate');
   return config;
  }
  const rows=lines.filter(Boolean);
  if(!singleStage&&host.triangleView?.()&&p.phaseSearch==='field'&&p.target!=='0')p.triangleLines=true;
  if(['only','joined'].includes(p.phaseSearch)&&p.target==='0')throw Error('Для фаз выберите спираль A, B, A+B или XOR.');
  if(!rows.length||rows.length>4096||rows.some(row=>!/^[01]{1,4096}$/.test(row))||
     rows.reduce((n,row)=>n+row.length,0)>1000000){
   words.setAttribute('aria-invalid','true');
   throw Error('Нужны строки из 0 и 1, до 4096 строк по 4096 бит, всего до 1 000 000 бит.');
  }
  if(!singleStage&&p.skipFirstBit&&rows.every(row=>row.length===1))throw Error('Снимите «Без 1-го бита» или введите более длинную строку.');
  if(!p.unmasked&&!p.mask01&&!p.mask10)throw Error('Выберите чтение без маски, 01 или 10.');
  if(p.phaseSearch==='joined'){
   p.joinedSize=host.phaseViewport();inspector.joinSize(p.joinedSize);
  }
  return {...p,rows,skipSpaces:true,dense:true};
 }
 function setRunning(value){
  settings=value;
  if(value)queryKey=JSON.stringify({...value,pause:false,first:undefined,once:undefined});
  else remaining.textContent='';
  run.setAttribute('aria-pressed',String(!!value));
  run.firstElementChild.textContent=value?'Остановить':'Искать';
  toggle.classList.toggle('on',!!value);
  remember();
 }
 function stopWorkers(){
  for(const worker of workers)worker.terminate();
  workers.length=0;
 }
 function cancel(){
  clearTimeout(queued);queued=0;
  if(busy)stopWorkers();
  busy=false;
 }
 function clear(redraw=true){
  marks.querySelector('.picked')?.classList.remove('picked');
  hits=[];chosen=-1;list.removeAttribute('title');list.replaceChildren(new Option('Совпадения',''));
  png.disabled=list.disabled=locate.disabled=true;
  if(navigatorBar)navigatorBar.hidden=true;
  toggle.dataset.total=settings&&pass?String(pass.seen.size):'';
  if(redraw)host.draw();
 }
 function disable(){
  leaveCycle();cancel();setRunning(null);clear();
  message(pressed(prefix)?'Ищем строку образца в каждом ряду от вершины':'Каждую строку ищем до первой находки');
 }
 function start(reset=false){
  leaveCycle();
  if(reset){clearMarks();remaining.textContent='';pass=null;try{sessionStorage.removeItem(passKey)}catch{}}
  cancel();words.removeAttribute('aria-invalid');
  try{setRunning(options());changed()}
  catch(error){disable();storageNote('');message(error.message,true)}
 }
 function triangleName(hit){
  const t=hit.tri;
  return t?'△ '+'↑→↓←'[t.q]+(t.axis?' · B '+SpiralAxis.get(t.axis).sign:'')+' · ':'';
 }
 function describe(hit){
  if(hit.tri?.rows)return labels[hit.field]+' · '+triangleName(hit)+(hit.reading?readings[hit.reading]+' · ':'')+
   'Первые '+hit.tri.rows+' стр. · '+hit.n+' бит';
  const x=hit.c/hit.scale;
  const kind=hit.reading||((hit.field===3&&settings?.pairMode!=='all')?settings?.pairMode:null);
  return triangleName(hit)+(hit.joinedLabel?'Вплотную · '+hit.joinedLabel+' · ':hit.phaseName?'Фаза '+SpiralPhases.label(hit.phaseName)+' · ':'')+labels[hit.field]+(kind?' · '+readings[kind]:'')+' №'+(hit.i+1)+' '+arrows[hit.dir]+' '+hit.n+' бит · '+hit.text+
   ' · '+hit.variantLabel+' · X '+x+', Y '+hit.r+(hit.layers?' · начало '+hit.layers[0]:'');
 }
 // Coordinates in the source can have a half-cell X. Only the integer
 // doubled lattice is packed in that case. A missing cell is always -1.
 function points(hit){
  const out=[];
  if(hit.tri?.rows)return SpiralTriangleQuery.points(hit);
  for(let i=0;i<hit.n;i++){
   const p=hit.cells?hit.cells[i]:hit.start+i*hit.step;
   out.push([(p%hit.width)/hit.scale,Math.floor(p/hit.width),hit.layers?.[i]]);
  }
  return out;
 }
 function display(found,step,replay=false){
  busy=false;hits=found;chosen=-1;
  hits.sort((a,b)=>b.n-a.n||a.i-b.i||a.field-b.field);
  if(settings.prefix){
   clearMarks();
   if(hits.length)for(let i=0;i<settings.nRows;i++){
    const mark=lineMarks[i];if(mark){mark.classList.add('found');marked.set(i,mark)}
   }
   remaining.textContent='От вершины · '+settings.nRows+' стр.';
   toggle.dataset.total=String(hits.length);
  }else progress();
  message(frameLabel(step)+(hits.length&&pressed(pause)?' · Пауза':'')+' · '+(replay?'Сохранено ':settings.prefix?'Совпадений ':'Новых ')+hits.length);
  if(!hits.length&&settings.prefix)storageNote('В этом кадре нет треугольника со всеми строками образца');
  else if(!hits.length)storageNote(pass.seen.size===pass.total?'Все строки найдены':'Новых строк нет · кадр не записан');
  else if(replay)storageNote('Показаны сохранённые совпадения');
  if(hits.length){
   const options=document.createDocumentFragment();
   for(const hit of hits){
    const text=describe(hit),opt=new Option(text);
    opt.title=text;options.append(opt);
   }
   list.replaceChildren(options);list.title=describe(hits[0]);
   list.disabled=png.disabled=locate.disabled=false;
   if(!replay&&(pressed(pause)||(!settings.prefix&&pass.seen.size===pass.total)))host.stop();
   if(pressed(pause)||replay){chosen=0;pointToRow(hits[0].i)}
   if(host.triangleView?.()||hits[0].tri){
    syncNavigator();
    if(chosen>=0&&pressed(pause)&&panel.hidden&&host.historyVisible())locate.click();
   }
  }
  host.draw();
 }
 function fail(error){
  host.stop();stopWorkers();disable();
  message('Поиск прерван · '+error.message,true);expand(true);
 }
 // Flatten one family of lines at a time. The worker searches rows only,
 // so a match never wraps from the end of one line into the next.
 function pairLines(a,b,dir){
  const n=a.width,width=n*2,height=Math.abs(dir)===1?n*2-1:n;
  const values=new Int8Array(width*height).fill(-1);
  const cell=new Int32Array(width*height).fill(-1);
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k++){
   const line=dir===0?y:dir===2?x:dir===1?y-x+n-1:x+y;
   const at=line*width+2*(dir===0?x:y);
   values[at]=a.values[k];values[at+1]=b.values[k];
   cell[at]=cell[at+1]=k;
  }
  function decode(hit){
   const cells=[],layers=[];
   for(let i=0;i<hit.n;i++){
    const pos=hit.cells?hit.cells[i]:hit.start+i*hit.step;
    const k=cell[pos],layer=pos&1;
    if(k<0||(layer?b:a).values[k]!==Number(hit.text[i]))throw Error('Нарушен порядок битов A+B');
    cells.push(k);layers.push(layer?'B':'A');
   }
   const start=cells[0];
   return {...hit,field:3,width:n,scale:1,dir,cells,start,step:null,layers:layers.join(''),c:start%n,r:Math.floor(start/n)};
  }
  return {width,height,values,decode};
 }
 // Each complete route is one worker row. A turn never interrupts a
 // match, but the two directions cannot join at their endpoints.
 function spiralLines(field,a,b,dirs){
  const routes=dirs.map(dir=>host.spiralPath(field,a,dir));
  const channels=b?2:1,width=Math.max(1,routes[0].length*channels),height=routes.length;
  const values=new Int8Array(width*height).fill(-1);
  let at=0;
  for(const route of routes)for(const p of route){
   values[at++]=a.values[p];
   if(b)values[at++]=b.values[p];
  }
  function decode(hit){
   const cells=[],layers=[];
   const row=Math.floor((hit.cells?.[0]??hit.start)/width);
   for(let i=0;i<hit.n;i++){
    const pos=hit.cells?hit.cells[i]:hit.start+i*hit.step;
    const offset=pos-row*width,second=b&&(offset&1);
    const p=routes[row][Math.floor(offset/channels)];
    if((second?b:a).values[p]!==Number(hit.text[i]))throw Error('Нарушен порядок битов спирали');
    cells.push(p);
    if(b)layers.push(second?'B':'A');
   }
   const start=cells[0];
   return {...hit,field,dir:dirs[row],width:a.width,scale:a.scale,cells,start,step:null,
    layers:b?layers.join(''):undefined,c:start%a.width,r:Math.floor(start/a.width)};
  }
  return {width,height,values,decode};
 }
 function logic(a,b,mode){
  const values=new Int8Array(a.values.length).fill(-1);
  for(let i=0;i<values.length;i++){
   const x=a.values[i],y=b.values[i];
   if(x>=0&&y>=0)values[i]=mode==='or'?(x|y):(x&y);
  }
  return {...a,values};
 }
 // Each lane searches one field or one reading. The first round runs
 // concurrently. Later pair directions skip every row already accepted.
 function searchRounds(path=settings.mode){
  // Finish the four straight directions before starting either spiral.
  // Both passes share the same frame, excluded rows and saved result.
  if(path==='combined')return searchRounds('all').concat(searchRounds('spiral'));
  const {target:id,pairMode:mode}=settings;
  if(custom)return host.targets(id).map(field=>[{field,mode:path}]);
  const every=id==='every',mixed=every||mode==='all';
  const first=[],rest=[];
  if(hasPair(id)&&settings.emptyAB){
   first.push({field:3,reading:'empty'});
   if(every)first.push({field:1},{field:2},{field:4},{field:0});
  }else if(hasPair(id)){
   if(mode==='pair'||mode==='all'){
    const dirs={all:[0,2,1,-1],row:[0],col:[2],diag:[1],antidiag:[-1]};
    const tasks=(spiralModes[path]?[null]:dirs[path]).map(dir=>({field:3,reading:'pair',dir}));
    first.push(tasks.shift());rest.push(...tasks);
   }
   if(every||mode==='all'||mode==='separate'){
    first.push({field:1},{field:2});
   }
   for(const reading of ['or','and'])if(mode==='all'||mode===reading)first.push({field:3,reading});
   if(every)first.push({field:4},{field:0});
  }else if(id==='all')first.push({field:1},{field:2},{field:4});
  else first.push({field:Number(id)});
  for(const task of [...first,...rest])task.mode=path;
  return mixed?[first,...rest.map(task=>[task])]:[...first,...rest].map(task=>[task]);
 }
 // Both seeds use the variant actually matched by the worker.
 const cycleModes=new Map([['cycle','010'],['cycle2','01']]);
 const period=el('period'),origin=el('origin'),originRow=el('origin-row');
 const manual=el('cycle-manual');
 manual.hidden=custom;
 manual.onclick=()=>setPressed(manual,!pressed(manual));
 const cycleSteps=el('cycle-steps'),stepLog=el('cycle-log'),stepList=el('cycle-list');
 const firstStep=el('cycle-first'),prevStep=el('cycle-prev'),nextStep=el('cycle-next'),lastStep=el('cycle-last');
 const stepPosition=el('cycle-position'),stepAdded=el('cycle-added');
 const cycleKey=prefKey+':cycle';
 let cycle=null,writingCycle=false,inVolume=false;
 // Сначала читаем кольцо, затем выбранные пути текущего кадра.
 const snakeButton=el('cycle3'),box=el('snake'),sc=id=>el('snake-'+id);
 const snakeKey=prefKey+':snake',snakeLog=sc('log'),rule=sc('rule'),edit=sc('edit');
 let snake=null,grow=false,timer=0,turn=null;
 function stopSnake(){
  clearTimeout(timer);timer=0;sc('run').textContent='▶ Пуск';
  if(turn){turn=null;sc('next').disabled=false;sc('frames').hidden=true}
 }
 function closeSnake(){
  if(!snake)return;
  stopSnake();located=null;snake=null;box.hidden=true;manual.hidden=custom;
  setPressed(snakeButton,false);snakeLog.replaceChildren();displayRows(queryRows());
 }
 function bitSize(n){
  return n+' '+(n%100>=11&&n%100<=14?'бит':[2,3,4].includes(n%10)?'бита':'бит');
 }
 function snakeTitle(e){
  if(!e)return 'Начало · 0';
  const brief=t=>t.length<25?t:t.slice(0,12)+'…'+t.slice(-8);
  if(e.type==='edit')return 'Змейка изменена вручную · '+brief(e.bits);
  if(e.type==='hand')return 'Вручную '+(e.left?'слева':'справа')+' · '+brief(e.bits);
  if(e.grid){
   const {field,dir,x,y,layer,wrap}=e.grid;
   return '№'+e.index+' · кадр '+(e.grid.frame||0)+' · '+field+' '+dir+' · столбец '+(x+1)+' · строка '+(y+1)+(layer?' · с '+layer:'')+(wrap?' · через край':'')+' · добавлено слева';
  }
  if(e.type==='hit')return '№'+e.index+' · кольцо · '+brief(e.bits)+' с позиции '+(e.pos+1)+(e.wrap?' через стык':'')+' · добавлено слева';
  const extra=e.bits.slice(0,e.source.length);
  return '№'+(e.index+1)+' · промах · '+(e.rule==='invert'?'вся змейка ':'')+brief(e.source)+' → '+brief(extra)+' справа'+
   (e.side?' · повтор до '+e.side+' × '+e.side+' · +'+bitSize(e.bits.length):'');
 }
 function snakeSave(){
  try{sessionStorage.setItem(snakeKey,JSON.stringify({grow,paths:pathMode(),fullInversion:true,rule:rule.value,source:sc('rows').value,
   text:words.value,shown:snake.shown,log:snake.log}))}catch{}
 }
 // The result square has a new prefix. Show the match on its original square.
 const foundBox=sc('found'),mapCanvas=sc('map'),ribbon=sc('match');
 let located=null,bitIndex=0;
 function paintLocation(){
  if(!located)return;
  const {n,cells,picture}=located,ctx=mapCanvas.getContext('2d');
  const size=mapCanvas.width=mapCanvas.height=foundBox.classList.contains('expanded')?Math.max(500,n):240;
  const margin=14,span=size-2*margin,u=span/n;
  ctx.fillStyle='#08141e';ctx.fillRect(0,0,size,size);
  ctx.translate(margin,margin);ctx.imageSmoothingEnabled=false;
  ctx.globalAlpha=.65;ctx.drawImage(picture,0,0,span,span);ctx.globalAlpha=1;
  for(const [i,{x,y}] of cells.entries()){
   const w=Math.max(u,7),l=(x+.5)*u-w/2,t=(y+.5)*u-w/2;
   ctx.strokeStyle='#10191c';ctx.lineWidth=2;ctx.strokeRect(l,t,w,w);
   ctx.fillStyle=i===bitIndex?'#71ffac':'#ffdc55';ctx.fillRect(l,t,w,w);
  }
  const {x,y}=cells[bitIndex],r=Math.max(12,u*.65);
  const w=Math.max(u,7);
  ctx.fillStyle='#71ffac';ctx.fillRect((x+.5)*u-w/2,(y+.5)*u-w/2,w,w);
  for(const [width,color] of [[5,'#081019'],[2,'#71ffac']]){
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
   const cx=(x+.5)*u,cy=(y+.5)*u;
   ctx.arc(cx,cy,r,0,Math.PI*2);
   if(u<12){
    ctx.moveTo(cx-r-16,cy);ctx.lineTo(cx-r,cy);ctx.moveTo(cx+r,cy);ctx.lineTo(cx+r+16,cy);
    ctx.moveTo(cx,cy-r-16);ctx.lineTo(cx,cy-r);ctx.moveTo(cx,cy+r);ctx.lineTo(cx,cy+r+16);
   }
   ctx.stroke();
  }
 }
 function chooseBit(i){
  const {cells}=located;
  bitIndex=(i+cells.length)%cells.length;
  const {x,y,layer,bit}=cells[bitIndex];
  sc('coordinate').textContent=(bitIndex+1)+'/'+cells.length+' · '+(layer?layer+' ':'')+bit+' · ст. '+(x+1)+' · стр. '+(y+1);
  ribbon.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const node=ribbon.children[bitIndex];node.setAttribute('aria-current','true');
  ribbon.scrollLeft=node.offsetLeft-ribbon.clientWidth/2;
  paintLocation();
 }
 function enlargeLocation(expand){
  foundBox.classList.toggle('expanded',expand);
  sc('enlarge').textContent=expand?'↙ К шагу':'На поле ↗';
  if(expand)stopSnake();
  paintLocation();
 }
 sc('enlarge').onclick=mapCanvas.onclick=()=>enlargeLocation(!foundBox.classList.contains('expanded'));
 sc('prevbit').onclick=()=>{stopSnake();chooseBit(bitIndex-1)};
 sc('nextbit').onclick=()=>{stopSnake();chooseBit(bitIndex+1)};
 ribbon.onclick=e=>{
  if(located&&e.target.dataset.bit!==undefined){stopSnake();chooseBit(+e.target.dataset.bit)}
 };
 function showLocation(e,before){
  located=null;enlargeLocation(false);
  foundBox.hidden=e?.type!=='hit';
  if(foundBox.hidden)return;
  const doc=foundBox.ownerDocument,where=sc('where'),grid=e.grid;
  mapCanvas.hidden=sc('tools').hidden=!grid;
  ribbon.replaceChildren();ribbon.scrollLeft=0;
  function write(tag,value){
   const part=doc.createElement(tag);part.textContent=value;ribbon.append(part);return part;
  }
  if(!grid){
   const n=before.length,end=(e.pos+e.bits.length-1)%n;
   where.textContent='В змейке до шага · №'+(e.pos+1)+(e.bits.length>1?' → №'+(end+1):'')+(e.wrap?' · через стык':'');
   if(!e.wrap)write('span',before.slice(Math.max(0,e.pos-8),e.pos));
   for(let i=0;i<e.bits.length;){
    const k=Math.min(e.bits.length-i,n-(e.pos+i)%n);
    if(i)write('i','│').title='Стык кольца';
    write('mark',e.bits.slice(i,i+k));i+=k;
   }
   if(!e.wrap)write('span',before.slice(end+1,end+9));
   return;
  }
  const n=grid.width||SpiralLayout.snakeSide(before.length,grow);
  where.textContent=grid.field+' '+grid.dir+' · до шага · '+n+' × '+n+' · кадр '+(grid.frame||0);
  if(!Number.isInteger(n)||n<1||n>1001){foundBox.hidden=true;return}
  const field=SpiralLayout.matchField(before,e,KvSearchSource.squarePath(n),SpiralAxis.map(n,grid.axis));
  if(!field){
   mapCanvas.hidden=sc('tools').hidden=true;
   where.textContent='Не удалось восстановить поле этого шага';return;
  }
  const picture=doc.createElement('canvas');picture.width=picture.height=n;
  const ctx=picture.getContext('2d'),image=ctx.createImageData(n,n);
  const palette=[[35,55,68],[78,206,235],[251,126,158],[255,209,94],[186,150,250]];
  const ink={A:1,B:2,XOR:4}[grid.field];
  for(let p=0;p<field.pixels.length;p++){
   const v=field.pixels[p],rgb=palette[v&&ink?ink:v];
   image.data.set(rgb,p*4);image.data[p*4+3]=255;
  }
  ctx.putImageData(image,0,0);
  located={cells:field.cells,picture,n};
  for(const [i,c] of field.cells.entries()){
   const tag=write('mark',c.bit);tag.dataset.bit=i;
   tag.title=(c.layer?c.layer+' · ':'')+'Столбец '+(c.x+1)+' · строка '+(c.y+1);
  }
  chooseBit(0);
 }
 function drawSnake(){
  const {index,ring,rows,log,shown}=snake,n=SpiralLayout.snakeSide(ring.length,grow);
  writingCycle=true;
  try{host.setCycle(ring,n,'cycle3')}finally{writingCycle=false}
  const last=log[shown-1],pending=rows[index];
  sc('frames').hidden=!last?.frames;
  if(last?.frames)sc('frames').textContent=(last.grid?'Найдено на кадре '+last.grid.frame:'Полный оборот без находки')+
    ' · проверено '+last.frames.checked+' из '+last.frames.total;
  displayRows(rows,index,sc('rows').value==='query'?'Из поля «Поиск»':'Начальные строки',snake);
  sc('pos').textContent='Шаг '+shown+'/'+log.length;
  sc('info').textContent='Поле '+n+' × '+n+' · Найдено '+index+' из '+rows.length+
   (ring.length>n*n?' · В квадрате первые '+n*n+' бит':'');
  const before=last?.type==='edit'?snake.valueAt(shown-1):last?(last.left?ring.slice(last.bits.length):ring.slice(0,-last.bits.length)):ring;
  const i=last?.type==='hit'?index-1:index;
  const fields=[['before','До',before],['target','Ищем №'+(i+1),rows[i]],
   ['inverse','Инверсия',last?.type==='miss'?last.bits.slice(0,last.source.length):''],
   ['ring','Змейка',ring],['pending','Далее №'+(index+1),pending]];
  for(const [id,label,text] of fields){
   const input=sc(id);
   input.value=text||'';input.title=id==='ring'?'Редактируйте 0 и 1 прямо здесь. Enter — применить':'Нажмите, чтобы выделить все биты';
   input.parentElement.hidden=!text||id==='before'&&!last||id==='pending'&&i===index;
   sc(id==='ring'?'len':id+'-len').textContent=label+' · '+bitSize(text?.length||0);
   input.scrollLeft=id==='ring'&&last&&!last.left?input.scrollWidth:0;
  }
  sc('dirty').hidden=true;sc('apply').disabled=true;
  if(last?.type==='hit'&&!last.grid){
   const from=last.pos,to=Math.min(before.length,from+last.bits.length);
   sc('before').setSelectionRange(from,to);
   if(before.length>35)sc('before').scrollLeft=Math.max(0,from-5)*8;
  }
  showLocation(last,before);
  sc('note').textContent=snakeTitle(last)+(last?.wrap?' · '+(last.pos+1)+' → '+((last.pos+last.bits.length-1)%before.length+1):'');
  message(pending?'По кругу · Следующий поиск №'+(index+1):'Все строки найдены');
  setPressed(sc('full'),!grow);setPressed(sc('grow'),grow);
  sc('first').disabled=sc('prev').disabled=!shown;
  sc('last').disabled=shown===log.length;
  sc('next').disabled=sc('run').disabled=!pending&&shown===log.length;
  if(!snakeLog.hidden){
   for(let i=snakeLog.childElementCount;i<=log.length;i++){
    const b=document.createElement('button');b.type='button';b.dataset.i=i;
    b.textContent=i+' · '+bitSize(log[i-1]?.length||1)+' · '+snakeTitle(log[i-1]);
    snakeLog.append(b);
   }
   snakeLog.querySelector('[aria-current]')?.removeAttribute('aria-current');
   const b=snakeLog.children[shown];b.setAttribute('aria-current','step');
   snakeLog.scrollTop=b.offsetTop-snakeLog.offsetTop;
  }
  snakeSave();
 }
 function snakeRows(){
  return sc('rows').value==='initial'?KvSearchSource.extend(ZZ_INITIAL_ROWS.slice(1,71),256):queryRows();
 }
 function openSnake(saved=null){
  host.stop();stopSnake();
  try{
   if(saved){
    sc('lines').checked=!!((saved.paths??1)&1);sc('spirals').checked=!!(saved.paths&2);
    grow=saved.grow;rule.value=saved.rule==='first'&&!saved.fullInversion?'invert':saved.rule;sc('rows').value=saved.source}
   const next=SpiralLayout.snakePlan(snakeRows(),saved?.log);
   if(saved)next.seek(saved.shown);
   cancel();leaveCycle();clearMarks();setRunning(null);clear();
   snake=next;box.hidden=false;manual.hidden=true;setPressed(snakeButton,true);
   edit.value='';snakeLog.replaceChildren();drawSnake();
   if(activeBody)activeBody.scrollTop=0;
  }catch(err){message(err.message,true)}
 }
 function restoreSnake(){
  const {state}=host.snapshot();
  if(custom||state[0]!=='cycle3')return false;
  grow=state[1]!==183;
  const fromQuery=new URLSearchParams(location.search).get('snakeRows')==='query';
  sc('rows').value=fromQuery?'query':'initial';
  try{
   const saved=JSON.parse(sessionStorage.getItem(snakeKey));
   if(saved&&(!fromQuery||saved.source==='query'||state[5]!=='0')&&['initial','query'].includes(saved.source)&&
      (saved.source==='initial'||saved.text===words.value)){
    sc('rows').value=saved.source;
    const check=SpiralLayout.snakePlan(snakeRows(),saved.log);check.seek(saved.shown);
    if(check.ring===state[5]&&SpiralLayout.snakeSide(check.ring.length,saved.grow)===state[1]){
     openSnake(saved);return true;
    }
   }
  }catch{}
  sc('rows').value=fromQuery?'query':'initial';
  if(state[5]==='0'){openSnake();return true}
  message('Кольцо из ссылки · «Актив 3» начнёт со змейки 0');return true;
 }
 function snakeMove(i){
  if(!snake)return;
  stopSnake();host.stop();edit.value='';snake.seek(i);drawSnake();
 }
 function pathMode(){return Number(sc('lines').checked)+2*Number(sc('spirals').checked)}
 function scanSettings(){
  const {state}=host.snapshot();
  const axis=state.find(s=>typeof s==='string'&&s.startsWith('bAxis='));
  return {axis:axis?.slice(6)||'diag',both:state[3]==='both',mode:pathMode()};
 }
 function scanLabel(job){
  return 'Кадр '+(job.scan.checked-1)+' · проверено '+job.scan.checked+' из '+job.scan.total+' · строка №'+(snake.index+1);
 }
 function pauseTurn(){
  if(!turn){stopSnake();return}
  clearTimeout(timer);timer=0;
  sc('run').textContent='▶ Продолжить';
  sc('next').disabled=false;
  sc('frames').textContent='Пауза · '+scanLabel(turn);
 }
 function scanBatch(){
  const job=turn;
  if(!job)return;
  const {scan,axis,both,mode,auto}=job;
  try{
   const end=performance.now()+14;
   do{scan.next()}while(!scan.done&&performance.now()<end);
   if(scan.done){
    const hit=scan.hit&&{...scan.hit,axis};
    const frames={checked:scan.checked,total:scan.total,axis,both};
    stopSnake();
    snake.step(rule.value,grow,()=>hit,mode,frames);
    continueSnake(auto);
    return;
   }
   writingCycle=true;
   try{host.moveCycle(scan.checked-1)}finally{writingCycle=false}
   sc('frames').hidden=false;
   sc('frames').textContent=scanLabel(job);
   sc('run').textContent='Ⅱ Пауза';sc('next').disabled=true;
   timer=setTimeout(scanBatch,0);
  }catch(err){stopSnake();message(err.message,true)}
 }
 function resumeTurn(){
  host.stop();sc('next').disabled=true;
  scanBatch();
 }
 function continueSnake(auto){
  drawSnake();
  if(!auto||sc('next').disabled)return;
  if(snake.misses>=Math.max(2,snake.rows[snake.index]?.length||0)){
   message('Пауза · Повторные промахи. Допишите биты или смените правило.');return;
  }
  if(pressed(sc('pause-hit'))&&snake.log[snake.shown-1]?.type==='hit'){
   sc('run').textContent='▶ Продолжить';
   message('Пауза · Найдена №'+snake.index+' · Далее №'+(snake.index+1));
   return;
  }
  sc('run').textContent='Ⅱ Пауза';timer=setTimeout(()=>advance(true),250);
 }
 for(const id of ['lines','spirals'])sc(id).onchange=()=>{stopSnake();snakeSave()};
 function advance(auto=false){
  if(!snake||!applySnake())return;
  if(turn&&!timer){resumeTurn();return}
  stopSnake();host.stop();
  try{
   const next=snake.log[snake.shown],row=snake.rows[snake.index];
   const {mode,axis,both}=scanSettings();
   const recalculate=next?.type==='miss'&&(!!next.side!==grow||next.rule!==rule.value)||
    (next?.type==='miss'||next?.grid)&&((next.mode??0)!==mode||mode&&
      (!next.frames||next.frames.axis!==axis||next.frames.both!==both||next.frames.total!==host.side()**2));
   if(next&&!recalculate)snake.seek(snake.shown+1);
   else{
    if(next)snakeLog.replaceChildren();
    if(row&&mode&&!SpiralLayout.snakePosition(snake.ring,row)){
     const n=host.side();
     const scan=SpiralLayout.fieldCycle(row,snake.ring,KvSearchSource.squarePath(n),SpiralAxis.map(n,axis),mode,both);
     turn={scan,axis,both,mode,auto};scanBatch();return;
    }
    snake.step(rule.value,grow,null,mode);
   }
   continueSnake(auto);
  }catch(err){stopSnake();message(err.message,true)}
 }
 function appendBits(go){
  if(!snake||!applySnake())return;
  stopSnake();host.stop();
  try{
   const bits=edit.value.replace(/\s/g,'');
   if(!/^[01]+$/.test(bits))throw Error('Введите биты 0 или 1.');
   snake.add(bits,sc('side').value==='left');edit.value='';
   snakeLog.replaceChildren();drawSnake();
   if(go)advance();
  }catch(err){message(err.message,true)}
 }
 function applySnake(){
  if(!snake)return false;
  if(sc('ring').value===snake.ring)return true;
  stopSnake();host.stop();
  try{
   const bits=sc('ring').value.replace(/\s/g,'');
   if(!/^[01]+$/.test(bits))throw Error('Змейка должна содержать хотя бы один бит. Разрешены только 0 и 1.');
   snake.replace(bits);snakeLog.replaceChildren();drawSnake();return true;
  }catch(err){sc('note').textContent=err.message;return false}
 }
 sc('ring').onfocus=stopSnake;
 sc('ring').oninput=()=>{
  stopSnake();
  const value=sc('ring').value.replace(/\s/g,'');
  sc('apply').disabled=sc('dirty').hidden=sc('ring').value===snake.ring;
  sc('len').textContent='Змейка · '+bitSize(value.length);
 };
 sc('ring').onkeydown=e=>{
  if(!['Enter','Escape'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Enter')applySnake();else drawSnake();
 };
 sc('apply').onclick=applySnake;
 sc('cancel').onclick=drawSnake;
 for(const input of box.querySelectorAll('input[readonly]'))input.onclick=()=>input.select();
 snakeButton.onclick=()=>{if(snake){closeSnake();message('Актив 3 закрыт')}else openSnake()};
 sc('first').onclick=()=>snakeMove(0);
 sc('last').onclick=()=>snakeMove(snake.log.length);
 sc('prev').onclick=()=>snakeMove(snake.shown-1);
 sc('next').onclick=()=>edit.value.trim()?appendBits(true):advance();
 sc('pause-hit').onclick=()=>setPressed(sc('pause-hit'),!pressed(sc('pause-hit')));
 sc('run').onclick=()=>timer?pauseTurn():turn?resumeTurn():advance(true);
 sc('reset').onclick=()=>openSnake();
 sc('rows').onchange=()=>openSnake();
 rule.onchange=()=>{stopSnake();snakeSave()};
 edit.onfocus=stopSnake;
 edit.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();appendBits(false)}};
 sc('add').onclick=()=>appendBits(false);sc('go').onclick=()=>appendBits(true);
 for(const id of ['full','grow'])sc(id).onclick=()=>{stopSnake();host.stop();grow=id==='grow';drawSnake()};
 sc('settings').onclick=()=>{
  sc('options').hidden=!sc('options').hidden;
  sc('settings').setAttribute('aria-expanded',String(!sc('options').hidden));
 };
 sc('list').onclick=()=>{
  stopSnake();snakeLog.hidden=!snakeLog.hidden;
  sc('list').setAttribute('aria-expanded',String(!snakeLog.hidden));drawSnake();
  if(!snakeLog.hidden)snakeLog.scrollIntoView({block:'nearest'});
 };
 snakeLog.onclick=e=>{const b=e.target.closest('[data-i]');if(b)snakeMove(+b.dataset.i)};
 function leaveCycle(){
  closeSnake();
  if(!cycle)return;
  if(activeCount)activeCount.textContent='';
  displayRows(queryRows());
  cancel();cycle=null;settings=null;
  manual.hidden=custom;cycleSteps.hidden=stepLog.hidden=true;stepLog.replaceChildren();stepList.setAttribute('aria-expanded','false');
  for(const id of cycleModes.keys())setPressed(el(id),false);
  toggle.classList.remove('on');
  query.removeAttribute('data-cycle');origin.parentElement.hidden=period.hidden=true;
  for(const item of marks.querySelectorAll('.sp-prefix'))item.remove();
  clearMarks();remaining.textContent='';toggle.dataset.total='';
  try{sessionStorage.removeItem(cycleKey)}catch{}
 }
 function showOrigin(index){
  originRow.value=index+1;
  origin.value=cycle.plan.prefix(index);
  el('origin-size').textContent=origin.value.length+' бит';
  origin.scrollLeft=origin.scrollWidth;
 }
 originRow.onchange=()=>{
  if(!cycle)return;
  const i=Math.max(0,Math.min(+originRow.max-1,Math.floor(+originRow.value)-1));
  showOrigin(i);pointToRow(i);
 };
 origin.onclick=()=>origin.select();
 period.onclick=()=>period.select();
 function markOrigin(i,follow=true){
  const row=lineMarks[i],prefix=cycle.plan.prefix(i);
  const item=document.createElement('i');
  item.className='sp-prefix';
  item.textContent=prefix.length<=14?prefix:prefix.slice(0,3)+'…'+prefix.slice(-10);
  item.onclick=()=>{if(cycle){showOrigin(i);origin.focus();origin.select()}};
  row.append(item);
  originRow.max=i+1;
  if(follow&&(i===0||+originRow.value===i&&origin.ownerDocument.activeElement!==origin))showOrigin(i);
 }
 // index — число находок. При просмотре меняется только shown, журнал остаётся целым.
 function stepDescription(i){
  if(!i)return 'Начало · '+cycleModes.get(cycle.kind);
  const {hit,step,added}=cycle.log[i-1],row=cycle.config.rows[i-1];
  const phase=hit.joinedLabel||(hit.phaseName?SpiralPhases.label(hit.phaseName):'');
  const field=hit.reading==='and'?'A И B':hit.reading==='or'?'A ИЛИ B':
   hit.reading==='empty'?'A≠B':labels[hit.field];
  return [row+' → '+(added??row),hit.variantLabel,field,phase,arrows[hit.dir],'кадр '+step].filter(Boolean).join(' · ');
 }
 function updateStepLog(){
  if(stepLog.hidden)return;
  for(let i=stepLog.childElementCount;i<=cycle.index;i++){
   const b=document.createElement('button');
   b.type='button';b.dataset.step=i;
   b.textContent='Шаг '+i+' · '+cycle.plan.prefix(i).length+' бит · '+stepDescription(i);
   stepLog.append(b);
  }
  stepLog.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const b=stepLog.children[cycle.shown];
  b.setAttribute('aria-current','step');
  const y=b.getBoundingClientRect().top-stepLog.getBoundingClientRect().top;
  if(y<0||y+b.offsetHeight>stepLog.clientHeight)stepLog.scrollTop+=y;
 }
 function showStep(i){
  const row=Math.max(0,i-1);
  showOrigin(row);pointToRow(row);
 }
 function cycleProgress(){
  const {index,plan,config}=cycle,n=config.rows.length;
  const i=cycle.shown;
  manual.hidden=true;cycleSteps.hidden=false;
  stepPosition.textContent='Шаг '+i+'/'+index;
  firstStep.disabled=prevStep.disabled=i===0&&!cycle.running;
  nextStep.disabled=i===n||cycle.running&&cycle.single;
  lastStep.disabled=i===index&&!cycle.running;
  stepAdded.textContent=stepDescription(i);stepAdded.title=stepAdded.textContent;
  updateStepLog();
  toggle.dataset.total=index;
  displayRows(config.rows,i);
  activeCount.textContent=cycle.label+' · Найдено '+index+' из '+n+' · Цикл '+period.value.length+' из '+plan.total+
   ' бит · '+plan.side+' × '+plan.side+' = '+plan.side**2;
 }
 function saveCycle(){
  try{sessionStorage.setItem(cycleKey,JSON.stringify({kind:cycle.kind,text:cycle.config.text,log:cycle.log,shown:cycle.shown,retry:cycle.retry}))}catch{}
 }
 function pauseCycle(note){
  cancel();cycle.running=false;cycleProgress();
  for(const id of cycleModes.keys())setPressed(el(id),false);
  toggle.classList.remove('on');
  settings=null;host.saveCycle();saveCycle();remember();message(note);
 }
 function writeCycle(reset){
  writingCycle=true;
  try{
   if(reset){
    period.value=cycle.plan.prefix(cycle.shown);
    period.scrollLeft=period.scrollWidth;
    host.setCycle(period.value,cycle.plan.side,cycle.kind);
    cycleProgress();saveCycle();
   }else host.moveCycle(cycle.step);
  }finally{writingCycle=false}
 }
 function seekCycle(i){
  host.stop();
  if(cycle.running)pauseCycle('Пауза');
  cycle.shown=i;cycle.step=0;cycle.retry=false;
  writeCycle(true);showStep(i);
  message('Шаг '+i+' · '+stepDescription(i));
 }
 firstStep.onclick=()=>seekCycle(0);
 prevStep.onclick=()=>seekCycle(Math.max(0,cycle.shown-1));
 lastStep.onclick=()=>seekCycle(cycle.index);
 nextStep.onclick=()=>{
  if(cycle.shown<cycle.index)seekCycle(cycle.shown+1);
  else if(cycle.running){cycle.single=true;cycleProgress()}
  else startCycle(cycle.kind,false,true);
 };
 stepList.onclick=()=>{
  if(cycle.running)pauseCycle('Пауза');
  stepLog.hidden=!stepLog.hidden;
  stepList.setAttribute('aria-expanded',String(!stepLog.hidden));updateStepLog();
  if(!stepLog.hidden){
   const overflow=activeCount.getBoundingClientRect().bottom-activeBody.getBoundingClientRect().bottom;
   if(overflow>0)activeBody.scrollTop+=Math.ceil(overflow)+4;
  }
 };
 stepLog.onclick=e=>{
  const b=e.target.closest('button[data-step]');
  if(b)seekCycle(+b.dataset.step);
 };
 function showCycleHit(hit,step){
  const mark=lineMarks[hit.i];
  addMatch(mark,hit,step);mark.classList.add('found');marked.set(hit.i,mark);
  mark.querySelector('.sp-match').title+=' · Добавлено '+(cycle.log[hit.i].added??cycle.config.rows[hit.i]);
 }
 function planCycle(config,kind,log=[]){
  const plan=SpiralLayout.cyclePlan(config.rows,cycleModes.get(kind));
  // Old saved periods always used the input rows, even on reverse hits.
  log.forEach(({added},i)=>plan.append(i,added??config.rows[i]));
  if((config.phaseSearch!=='field'&&config.phaseKind?.includes('between'))||
     (config.phaseSearch==='joined'&&config.phaseKind?.includes('abcd'))){
   const reach=(config.phaseKind.endsWith('16')?1:0)+(config.phaseStart==='center'?0:1);
   plan.side=Math.max(plan.side,2*(reach+1)+1);
  }
  return plan;
 }
 function setupCycle(config,kind,log=[]){
  cancel();leaveCycle();clearMarks();pass=null;series=null;
  settings=config;clear();
  const plan=planCycle(config,kind,log);
  cycle={kind,label:el(kind).textContent,plan,config,log,step:0,index:log.length,shown:log.length,running:false};
  query.removeAttribute('data-pend');query.setAttribute('data-cycle','');
  origin.parentElement.hidden=period.hidden=false;
  for(let i=0;i<log.length;i++){
   markOrigin(i,false);
   showCycleHit(log[i].hit,log[i].step);
  }
  if(log.length<config.rows.length)markOrigin(log.length,false);
  showOrigin(Math.min(log.length,config.rows.length-1));
  period.value=plan.prefix(log.length);cycleProgress();sizeMarks();
  pointToRow(Math.min(log.length,config.rows.length-1));
 }
 function restoreCycle(){
  if(custom)return false;
  const {state,step}=host.snapshot(),kind=state[0];
  if(!cycleModes.has(kind))return false;
  try{
   const saved=JSON.parse(sessionStorage.getItem(cycleKey));
   const fresh=state[5]===cycleModes.get(kind)&&!(saved?.kind===kind&&saved.text===words.value&&
    (saved.shown??saved.log.length)===0);
   const data=fresh?{log:[]}:saved;
   if(!fresh&&(!data||(data.kind??'cycle')!==kind||data.text!==words.value))return false;
   const config=options(true),plan=planCycle(config,kind,data.log),shown=data.shown??data.log.length;
   if(state[1]!==plan.side||state[2]!==plan.side**2||data.log.length>config.rows.length||
      !Number.isInteger(shown)||shown<0||shown>data.log.length||state[5]!==plan.prefix(shown))return false;
   setupCycle(config,kind,data.log);cycle.step=step;cycle.retry=data.retry;settings=null;
   if(shown<cycle.index){
    cycle.shown=shown;period.value=plan.prefix(shown);period.scrollLeft=period.scrollWidth;
    cycleProgress();showStep(shown);message('Шаг '+shown+' · '+stepDescription(shown));return true;
   }
   message(cycle.index===config.rows.length?'Все строки найдены':cycle.label+' · Пауза · №'+(cycle.index+1));
   return true;
  }catch{return false}
 }
 function startCycle(kind,reset=false,single=false){
  host.stop();words.removeAttribute('aria-invalid');
  try{
   if(!reset&&cycle?.kind===kind&&cycle.shown<cycle.index){
    seekCycle(cycle.index);
    if(cycle.index===cycle.config.rows.length)return;
   }
   if(reset||cycle?.kind!==kind||cycle.index===cycle.config.rows.length){
    const manualStart=!cycle&&pressed(manual);
    setupCycle(options(true),kind);writeCycle(true);
    if(manualStart){
     setPressed(manual,false);setPressed(run,false);run.firstElementChild.textContent='Искать';
     pauseCycle('Шаг 0 · Начало '+period.value+' · Нажмите → для поиска первой строки');return;
    }
   }else if(cycle.retry){
    cycle.step=0;cycle.retry=false;writeCycle(false);
   }
   settings=cycle.config;cycle.running=true;cycle.single=single;cycleProgress();
   setPressed(el(kind),true);setPressed(run,false);
   run.firstElementChild.textContent='Искать';toggle.classList.add('on');
   remember();queued=setTimeout(scan,0);
  }catch(error){disable();message(error.message,true)}
 }
 for(const id of cycleModes.keys())el(id).onclick=()=>{
  if(cycle?.kind===id&&cycle.running)pauseCycle('Пауза · Строка №'+(cycle.index+1));
  else startCycle(id);
 };
 function cycleResult(state,step,hit){
  busy=false;
  const {config,plan,index}=cycle;
  if(hit){
   hit.i=index;
   // Journal geometry belongs to the pre-append square.
   saveFrame(state,cycle.label+' · №'+(index+1)+' · '+sequenceName,step,[hit]);
   const {field,reading,dir,variantFlags,variantLabel,c,r,scale,layers}=hit;
   // The worker already applied both transforms in the right order.
   // A bit excluded from the query keeps its original place in the row.
   const row=config.rows[index],prefix=config.skipFirstBit&&row.length>1?row[0]:'';
   const added=variantFlags?.inverse||variantFlags?.reverse?prefix+hit.text:row;
   plan.append(index,added);
   cycle.log.push({step,added,hit:{i:index,phaseName:hit.phaseName,joinedLabel:hit.joinedLabel,field,reading,dir,variantFlags,variantLabel,c,r,scale,layers:layers?.[0]}});
   showCycleHit(hit,step);
   cycle.index++;cycle.shown=cycle.index;cycle.step=0;
   if(cycle.index<config.rows.length)markOrigin(cycle.index);
   pointToRow(Math.min(cycle.index,config.rows.length-1));
   writeCycle(true);
   if(cycle.single)showStep(cycle.index);
   if(cycle.index===config.rows.length){pauseCycle('Все строки найдены · '+config.rows.length+(hit.joinedLabel?' · '+hit.joinedLabel:''));return}
   if(cycle.single||pressed(pause)){pauseCycle('Найдена №'+(index+1)+(hit.joinedLabel?' · '+hit.joinedLabel:hit.phaseName?' · Фаза '+SpiralPhases.label(hit.phaseName):'')+' · Пауза перед №'+(index+2));return}
  }else{
   // A static source, or stationary A, cannot change on later shifts.
   if(step+1===plan.side**2||config.target==='0'||config.target==='1'&&state[3]!=='both'){
    cycle.retry=true;
    pauseCycle('№'+(index+1)+' не найдена · Дальше не искали');return;
   }
   cycle.step=step+1;writeCycle(false);
  }
  queued=setTimeout(scan,0);
 }
 let phasePlan;
 function scan(){
  queued=0;
  if(!active()||!settings)return;
  busy=true;
  try{
   const {frameKey:step,state,title}=host.snapshot();
   let request=settings;
   if(settings.prefix&&!cycle){
    if(!samePass(state))begin(state,step);
    const found=host.triangleQuery(settings);
    if(found.length){
     pass.seen=new Set(settings.rows.map((_,i)=>i));
     pass.frames.set(step,found);
     if(pass.frames.size>256)pass.frames.delete(pass.frames.keys().next().value);
    }
    display(found,step);
    if(found.length)saveFrame(state,title+' · Первые '+settings.nRows+' стр.',step,found);
    return;
   }
   if(cycle){
    const word=settings.rows[cycle.index];
    request={...settings,text:word,rows:[word],skipFirstBit:settings.skipFirstBit&&word.length>1};
   }else{
    if(!samePass(state)){begin(state,step);rememberPass()}
    if(markedPass!==pass)progress();
    const saved=pass.frames.get(step);
    if(saved||emptyFrames.has(step)||pass.seen.size===pass.total){display(saved||[],step,true);return}
   }
   const excluded=new Set(cycle?[]:pass.seen),found=[];
   let rounds=searchRounds();
   const joined=settings.phaseSearch==='joined';
   if(inspector&&['only','plus','joined'].includes(settings.phaseSearch)&&settings.target!=='0'){
    const key=[host.side(),settings.phaseKind,settings.phaseStep,settings.phaseCells,settings.phaseStart,joined,settings.joinedSize].join('/');
    if(phasePlan?.key!==key){
     const blocks=SpiralPhases.tiles(host.side(),settings.phaseKind,settings.phaseStep,settings.phaseCells,settings.phaseStart);
     const tiles=joined&&blocks.length?[SpiralPhases.joined(SpiralPhases.layout(blocks,
      host.side()===1?'root':settings.phaseKind.slice(5),...settings.joinedSize,true))]:SpiralPhases.distinct(blocks);
     phasePlan={key,tiles};
    }
    const tiles=phasePlan.tiles;
    if(!tiles.length&&settings.phaseSearch!=='plus')throw Error('Для этих фаз не хватает клеток. Увеличьте квадрат или выберите «До края».');
    const extra=[];
    // Bound the temporary route buffers for large fields. Identical
    // subtrees share a single scan and keep all their phase names.
    for(const batch of rounds)for(const task of batch){
     if(!task.field)continue;
     let group=[],size=0;
     for(const tile of tiles){
      if(size&&size+tile.w*tile.h>300000){extra.push([{...task,tiles:group}]);group=[];size=0}
      size+=tile.w*tile.h;group.push(tile);
     }
     if(group.length)extra.push([{...task,tiles:group}]);
    }
    rounds=settings.phaseSearch==='plus'?rounds.concat(extra):extra;
    if(cycle&&(joined||settings.phaseSearch==='only'&&tiles[0]?.radius)){
     // A longer word cannot fit after any shift. Avoid cycling through
     // every frame of a large square for a 2 × 2 neighbourhood.
     let capacity=0;
     for(const batch of rounds)for(const task of batch)for(const tile of task.tiles){
      const length=spiralModes[task.mode]?tile.w*tile.h:Math.max(tile.w,tile.h);
      capacity=Math.max(capacity,length*(task.reading==='pair'?2:1));
     }
     if(request.text.length-Number(request.skipFirstBit)>capacity){
      cycle.retry=true;
      pauseCycle('№'+(cycle.index+1)+' · До '+capacity+' бит на пути. Увеличьте шаг или выберите «До края».');
      return;
     }
    }
   }
   if(settings.triangleLines){
    const lanes=[];
    for(const batch of rounds)for(const task of batch){
     if(!task.field||spiralModes[task.mode]){lanes.push([task]);continue}
     for(const axis of task.field===1?[null]:SpiralTriangleQuery.axes)lanes.push([{...task,axis,triangle:true}]);
    }
    rounds=lanes;
   }
   const label=(settings.phaseSearch&&settings.phaseSearch!=='field'?' · Фазы '+kind.selectedOptions[0].text+(+settings.phaseKind?'':' · '+showPhases.textContent):'')+(settings.target==='every'?' · Все поля':'')+
    (hasPair(settings.target)?' · A+B '+readings[settings.emptyAB?'empty':settings.pairMode]:'')+
    (settings.emptySource?' · Источник без 0':'')+(settings.mode==='combined'||spiralModes[settings.mode]?' · '+direction.selectedOptions[0].text:'');
   while(workers.length>rounds[0].length)workers.pop().terminate();
   const query={...request,mode:'row'};
   let baseSources;
   function next(){
    if(cycle&&(!rounds.length||found.length)){cycleResult(state,step,found[0]);return}
    if(!cycle&&(!rounds.length||excluded.size===pass.total)){
     if(found.length){
      pass.seen=excluded;pass.frames.set(step,found);rememberPass();
     }else{
      if(emptyFrames.size>=4096)emptyFrames.delete(emptyFrames.values().next().value);
      emptyFrames.add(step);
     }
     display(found,step);
     if(found.length)saveFrame(state,sequenceName+' · '+title+label,step,found);
     return;
    }
    const tasks=rounds.shift(),results=[],skip=[...excluded];
    let remaining=tasks.length;
    const where=settings.target==='every'?'Все поля':'Все чтения A+B';
    message((tasks[0].tiles?'Фазы · ':'')+(cycle?'№'+(cycle.index+1)+' · ':'')+frameLabel(step)+' · Поиск · '+(remaining>1?where:labels[tasks[0].field])+'…');
    tasks.forEach(({field,reading,dir,mode,tiles,triangle,axis},lane)=>{
     const engine=workers[lane]??=new Worker(workerURL);
     const sources=field===3&&reading!=='empty'?
      (triangle?[host.plane(1),host.plane(2,axis)]:(baseSources??=[host.plane(1),host.plane(2)])):null;
     // Never transfer a shared buffer needed for decoding paired positions.
     const route=spiralModes[mode],paired=reading==='pair';
     const grid=paired?sources[0]:field===3&&reading!=='empty'?logic(...sources,reading):host.plane(field,axis);
     const {width,height,values,scale,decode,workerMode}=triangle?
      SpiralTriangleQuery.lines(grid,paired?sources[1]:null,paired?({0:'row',2:'col',1:'diag','-1':'antidiag'})[dir]:mode,axis):tiles?SpiralPhases.lines(tiles,grid,paired?sources[1]:null,mode,dir):route?spiralLines(field,grid,paired?sources[1]:null,route):
      paired?pairLines(...sources,dir):grid;
     engine.onmessage=({data})=>{
      if(workers[lane]!==engine||data.progress)return;
      if(data.error){fail(Error(data.error));return}
      try{
       results[lane]=data.result.found.map(hit=>decode?{...decode(hit),field,reading}:{...hit,field,width,scale,reading});
       if(--remaining)return;
       // Resolve simultaneous matches in a stable order, never by worker speed.
       for(const batch of results)for(const hit of batch){
        if(excluded.has(hit.i))continue;
        excluded.add(hit.i);found.push(hit);
       }
       next();
      }catch(error){fail(error)}
     };
     engine.onerror=e=>{if(workers[lane]===engine)fail(Error(e.message||'Не удалось загрузить поиск Ромба‑2'))};
     engine.postMessage({width,height,values,settings:workerMode?{...request,mode:workerMode}:decode?query:{...request,mode},skip,includeUnmasked:settings.unmasked},[values.buffer]);
    });
   }
   next();
  }catch(error){fail(error)}
 }
 function changed(delay=0,redraw=true){
  if(writingCycle||inVolume)return;
  if(snake){
   const {state}=host.snapshot();
   if(state[0]==='cycle3'&&state[5]===snake.ring){if(turn)stopSnake();return}
   closeSnake();
  }
  restoring++;
  if(cycle){
   const {state,step}=host.snapshot();
   if(state[0]!==cycle.kind||state[5]!==period.value||state[2]!==cycle.plan.side**2)leaveCycle();
   else{
    cycle.step=step;cycle.retry=true;
    if(cycle.running)pauseCycle(cycle.label+' · Пауза · №'+(cycle.index+1));
    return;
   }
  }
  if(!settings){
   if(markedPass&&!samePass(host.snapshot().state))clearMarks();
   return;
  }
  cancel();clear(redraw);message('Поиск…');
  // Keep the transport on this frame until all requested projections finish.
  queued=setTimeout(scan,delay);
 }
 // Save the exact source and query once per series. Do not accumulate
 // screenshots, repeated copies of long custom texts or a DOM node per step.
 let database,pageIndex=0,pageToken=0;
 const pageSize=50;
 function connect(){
  return database??=new Promise((resolve,reject)=>{
   const request=indexedDB.open(host.database||'kvadrotron-spiral-frames',1);
   request.onupgradeneeded=()=>{
    const db=request.result;
    db.createObjectStore('series',{autoIncrement:true});
    const store=db.createObjectStore('frames',{keyPath:['group','step']});
    store.createIndex('summary',['time','total','title']);
   };
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>resolve(request.result);
  });
 }
 function read(request){
  return new Promise((resolve,reject)=>{
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
 }
 // Compare the full query and source inside a single read/write transaction.
 // Restarts and other tabs reuse the same key, even for a large custom source.
 function seriesKey(db,signature){
  const store=db.transaction('series','readwrite').objectStore('series');
  return new Promise((resolve,reject)=>{
   const request=store.openCursor(null,'prev');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const cursor=request.result;
    if(!cursor)resolve(read(store.add(signature)));
    else if(cursor.value===signature)resolve(cursor.key);
    else cursor.continue();
   };
  });
 }
 // Store only the properties needed for exact replay. Masked paths retain
 // every actual coordinate instead of assuming a fixed stride over holes.
 function pack(h){
  return [h.field,h.i,h.dir,h.text,h.variantLabel,h.start,h.step,h.cells,h.width,h.scale,h.layers,h.reading,h.variantFlags,h.phaseName,h.branchNames,h.joinedLabel,h.tri,h.n];
 }
 function unpack([field,i,dir,text,variantLabel,start,step,cells,width,scale,layers,reading,variantFlags,phaseName,branchNames,joinedLabel,tri,n]){
  return {field,i,dir,text,variantLabel,start,step,cells,width,scale,layers,reading,variantFlags,phaseName,branchNames,joinedLabel,tri,n:n??text.length,c:start%width,r:Math.floor(start/width)};
 }
 async function saveFrame(state,title,step,found){
  const signature=JSON.stringify([state,{...settings,pause:pressed(pause),once:true,first:cycle?step:pass.first}]);
  const seen=cycle?[found[0].i]:[...pass.seen];
  if(series?.signature!==signature)series={signature,seen:new Set()};
  const current=series;
  if(current.seen.has(step)){storageNote(frameLabel(step)+' уже в журнале');return}
  current.seen.add(step);
  try{
   const db=await connect();
   current.key??=cycleModes.has(state[0])?read(db.transaction('series','readwrite').objectStore('series').add(signature)):seriesKey(db,signature);
   const group=await current.key;
   const tx=db.transaction('frames','readwrite');
   const done=new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Запись прервана'));
   });
   tx.objectStore('frames').put({group,step,title,time:Date.now(),seen,total:found.length,found:found.map(pack)});
   await done;
   storageNote(frameLabel(step)+' сохранён в этом браузере');
   if(!panel.hidden&&pageIndex===0)page(0);
  }catch(error){
   current.seen.delete(step);if(series===current)series=null;
   host.stop();storageNote(frameLabel(step)+' не сохранён · '+error.message,true);
   if(panel.hidden)expand(true);
  }
 }
 async function page(index){
  const token=++pageToken;
  try{
   const db=await connect();
   const store=db.transaction('frames').objectStore('frames');
   const count=await read(store.count());
   if(token!==pageToken)return;
   pageIndex=Math.max(0,Math.min(index,Math.ceil(count/pageSize)-1));
   const request=db.transaction('frames').objectStore('frames').index('summary').openKeyCursor(null,'prev');
   const entries=[];
   let skip=pageIndex*pageSize;
   request.onsuccess=()=>{
    if(token!==pageToken)return;
    const cursor=request.result;
    if(cursor&&skip){cursor.advance(skip);skip=0;return}
    if(cursor&&entries.length<pageSize){
     const [group,step]=cursor.primaryKey,[,total,title]=cursor.key;
     entries.push(new Option(frameLabel(step)+' · '+total+' · '+title+' · №'+group,group+':'+step));
     cursor.continue();return;
    }
    const old=frames.value;
    if(pageIndex)entries.unshift(new Option('↑ Новее','newer'));
    if(cursor)entries.push(new Option('↓ Ранее','older'));
    frames.replaceChildren(new Option('Найденные кадры · '+count,''),...entries);
    if(entries.some(opt=>opt.value===old&&old.includes(':')))frames.value=old;
    restore.disabled=!frames.value;
   };
   request.onerror=()=>storageNote('Не удалось открыть журнал',true);
  }catch(error){storageNote('Журнал недоступен · '+error.message,true)}
 }
 frames.onpointerdown=()=>host.stop();
 frames.onchange=()=>{
  host.stop();
  if(frames.value==='older'||frames.value==='newer'){page(pageIndex+(frames.value==='older'?1:-1));return}
  restore.disabled=!frames.value;
 };
 // Old journal entries have a cumulative list of indices, but only this
 // frame's paths. Recover the earlier batches in search order, even when
 // the player went backwards, jumped, or passed through frame zero.
 function earlierFrames(db,record){
  const seen=record.seen||[],batches=new Map();
  if(seen.length<=record.found.length)return [];
  // A group can use numeric shifts or string keys such as "3/1".
  const range=IDBKeyRange.bound([record.group],[record.group+1],false,true);
  return new Promise((resolve,reject)=>{
   const request=db.transaction('frames').objectStore('frames').openCursor(range);
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const cursor=request.result;
    if(!cursor){
     resolve([...batches.values()].filter(Boolean).sort((a,b)=>a.seen.length-b.seen.length));
     return;
    }
    const row=cursor.value,n=row.seen?.length;
    if(row.time<=record.time&&n>0&&n<seen.length&&row.seen.every((i,j)=>i===seen[j])){
     // Repeated searches can share a journal key. Leave ambiguous rows unlabelled.
     batches.set(n,batches.has(n)?null:row);
    }
    cursor.continue();
   };
  });
 }
 restore.onclick=async()=>{
  host.stop();leaveCycle();cancel();
  const token=++restoring;
  const [group,id]=frames.value.split(':');
  const key=[Number(group),id.includes('/')?id:Number(id)];
  try{
   const db=await connect();
   const [record,signature]=await Promise.all([
    read(db.transaction('frames').objectStore('frames').get(key)),
    read(db.transaction('series').objectStore('series').get(key[0]))
   ]);
   if(token!==restoring)return;
   const earlier=await earlierFrames(db,record);
   if(token!==restoring)return;
   const [state,config]=JSON.parse(signature);
   const frame=frameKeys(state),step=frame(record.step),first=frame(config.first??record.step);
   settings=null;clear();
   host.restore(state.slice(),step);
   apply(config);syncFieldUrl();setRunning(config);
   if(!samePass(state)||pass.first!==first)begin(state,first);
   series={signature,key:Promise.resolve(record.group),seen:new Set([step])};
   for(const row of earlier)if(!pass.frames.has(frame(row.step)))pass.frames.set(frame(row.step),row.found.map(unpack));
   const saved=record.found.map(unpack);
   for(const i of record.seen||[])pass.seen.add(i);
   for(const hit of saved)pass.seen.add(hit.i);
   pass.frames.set(step,saved);rememberPass();
   display(saved,step,true);
   storageNote('Открыт '+frameLabel(step)+' · '+record.title);
  }catch(error){if(token===restoring)storageNote('Кадр недоступен · '+error.message,true)}
 };


 const navigatorBar=host.triangleQuery?document.createElement('div'):null;
 if(navigatorBar){
  navigatorBar.id='sp-hit-nav';navigatorBar.hidden=true;
  navigatorBar.innerHTML='<button type="button" title="Предыдущая находка">◀</button><button type="button" title="Перейти к выбранной находке"></button><button type="button" title="Следующая находка">▶</button>';
  view.append(navigatorBar);
  const [previous,show,next]=navigatorBar.children;
  function navigate(delta){
   if(!hits.length)return;
   list.selectedIndex=(Math.max(0,chosen)+delta+hits.length)%hits.length;
   locate.click();
  }
  previous.onclick=()=>navigate(-1);next.onclick=()=>navigate(1);show.onclick=()=>navigate(0);
 }
 function syncNavigator(){
  if(!navigatorBar)return;
  const show=hits.length&&(host.triangleView()||hits[0].tri);
  navigatorBar.hidden=!show;
  if(!show)return;
  const [previous,button,next]=navigatorBar.children;
  previous.disabled=next.disabled=hits.length<2;
  const index=Math.max(0,chosen),hit=hits[index];
  button.textContent='⌖ '+(index+1)+' / '+hits.length+' · '+labels[hit.field]+(hit.tri?' '+'↑→↓←'[hit.tri.q]+(hit.tri.axis?' '+SpiralAxis.get(hit.tri.axis).sign:''):'');
  button.title=describe(hit);
 }
 function select(){
  host.stop();chosen=list.selectedIndex;syncNavigator();
  const hit=hits[chosen];if(!hit)return;
  pointToRow(hit.i);list.title=describe(hit);host.draw();
 }
 list.onpointerdown=host.stop;
 list.onchange=select;
 locate.onclick=()=>{
  select();
  const hit=hits[chosen];if(hit){
   if(hit.phaseName&&!inspector?.packed)inspector?.show(true);
   if((host.triangleView?.()||hit.tri)&&!detached())expand(false);
   host.reveal(hit.field,points(hit),hit.phaseName,hit.branchNames,hit);
   syncNavigator();
  }
 };
 function paint(fields,exporting=false){
  function draw(hit,selected){
   const cells=points(hit);
   if(!exporting&&host.triangleView?.()){
    host.markTriangle(hit,cells,selected);return;
   }
   if(host.paintHit){host.paintHit(fields,hit,cells,selected,exporting);return}
   const targets=!pressed(emptyAB)&&(hit.field===1||hit.field===2)?[hit.field,3]:[hit.field];
   const triple=fields.findIndex(f=>f.triple);
   if(hit.field&&triple>=0&&!targets.includes(triple))targets.push(triple);
   const largeXor=fields.findIndex(f=>f.largeXor);
   if(hit.field===4&&largeXor>=0)targets.push(largeXor);
   const delta=fields.findIndex(f=>f.delta);
   if(hit.field>=1&&hit.field<=3&&delta>=0&&!targets.includes(delta))targets.push(delta);
   for(const i of targets){
    const field=fields[i];if(field.section.hidden)continue;
    for(const f of field.branches||(field.noBase?field.corners:field.corners?[field,...field.corners]:[field])){
     if(f.tile&&hit.phaseName&&hit.phaseName!==f.tile.id)continue;
     const {ctx,u}=f;
     ctx.save();ctx.strokeStyle=selected?'#fff':'#67ff80';
     ctx.lineWidth=exporting&&u<6?1:selected?Math.max(2,Math.min(4,u/5)):Math.max(1,Math.min(3,u/6));
     for(let j=0;j<cells.length;j++){
      let [x,y,layer]=cells[j];
      if(f.tile){
       if(hit.branchNames&&hit.branchNames[j]!==f.name)continue;
       const xy=f.tile.local(y*hit.width+x);if(!xy)continue;
       [x,y]=xy;
      }else if(f!==field){
       if(x%f.nx!==f.rx||y%f.ny!==f.ry)continue;
       x=Math.floor(x/f.nx);y=Math.floor(y/f.ny);
      }
      const part=layer==='B'?1:layer==='A'?0:null;
      const split=field.triple||field.pair||field.delta;
      const channel=split?([null,0,1,part,2][hit.field]??null):part;
      const w=channel===null?u:u/2,h=split?w:u;
      const l=f.x+x*u+(channel===1?w:0),t=f.y+y*u+(channel===2?h:0);
      if(l+w<0||l>=f.W||t+h<0||t>=f.H)continue;
      if(u<6&&!exporting){
       const size=Math.max(selected?4:2,u);
       ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(l+(w-size)/2,t+(h-size)/2,size,size);
      }else{
       const pad=Math.min(w/4,ctx.lineWidth/2);
       ctx.fillStyle=selected?'#ffffff42':'#67ff8038';ctx.fillRect(l,t,w,h);
       ctx.strokeRect(l+pad,t+pad,w-2*pad,h-2*pad);
      }
     }
     ctx.restore();
    }
   }
  }
  if(inspector&&!exporting&&!host.triangleView?.())inspector.mark(hits[chosen]||hits[0]);
  hits.forEach((hit,i)=>{if(i!==chosen)draw(hit,false)});
  if(chosen>=0)draw(hits[chosen],true);
 }
 png.onclick=()=>{
  host.stop();
  try{
   const {step,title}=host.snapshot();
   const canvas=host.image(title,step,paint);
   canvas.toBlob(blob=>{
    if(!blob){storageNote('Не удалось записать PNG',true);return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=(host.filePrefix||'spiral')+'-'+step+'.png';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   },'image/png');
  }catch(error){storageNote('PNG · '+error.message,true)}
 };
 toggle.onclick=()=>{if(!toolWindow.focus())expand(panel.hidden)};
 run.onclick=()=>{if(settings&&!cycle){host.stop();disable()}else start()};
 el('restart').onclick=()=>{host.stop();if(cycle)startCycle(cycle.kind,true);else start(true)};
 words.oninput=()=>{
  host.stop();clearMarks();presets();setPressed(skip,false);words.removeAttribute('aria-invalid');disable();
  message('Нажмите «Искать» или Ctrl + Enter');
 };
 words.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();start()}
 };
 function syncFieldUrl(){
  if(custom)return;
  const url=new URL(location.href);
  if(inspector){
   url.searchParams.set('phaseSearch',scope.value);
   if(inspector.tight)url.searchParams.set('phaseTight','1');else url.searchParams.delete('phaseTight');
   if(inspector.tight&&scope.value==='only')url.searchParams.set('phaseSeparate','1');else url.searchParams.delete('phaseSeparate');
   url.searchParams.set('phaseKind',kind.value);
   url.searchParams.set('phaseStep',inspector.step);
   url.searchParams.set('phaseCells',inspector.filter);
   url.searchParams.set('phaseStart',inspector.start);
  }
  if(pressed(prefix))url.searchParams.set('triRows',depth.value);else url.searchParams.delete('triRows');
  url.searchParams.set('direction',direction.value);
  url.searchParams.set('empty',String(Number(pressed(emptySource))+2*Number(pressed(emptyAB))));
  url.searchParams.set('field',target.value==='3'?'ab':target.value);
  if(hasPair(target.value))url.searchParams.set('pair',pairMode.value);
  else url.searchParams.delete('pair');
  history.replaceState(history.state,'',url);
 }
 for(const button of [...flags,pause])button.onclick=()=>{
  setPressed(button,!pressed(button));
  if(button===pause)remember();
  else updateOptions(button);
 };
 for(const control of [target,direction,pairMode])control.onchange=()=>updateOptions(control);
 prefix.onclick=()=>{
  host.stop();setPressed(prefix,!pressed(prefix));prefixUI();updateOptions(prefix);
 };
 depth.onchange=()=>{host.stop();updateOptions(depth)};
 sample.onclick=()=>{
  host.stop();
  try{
   const lines=host.triangleQuery(prefs(),'sample');
   disable();clearMarks();words.value=lines.join('\n');words.scrollTop=0;presets();
   setPressed(prefix,true);prefixUI();syncFieldUrl();remember();words.removeAttribute('aria-invalid');
   message('Взят сектор ↑ · Нажмите «Искать»');
  }catch(e){message(e.message,true)}
 };
 function updateOptions(control){
  syncEmpties();prefixUI();
  if(control===prefix||control===depth)syncFieldUrl();
  if(control===target&&target.value==='every')pairMode.value='all';
  if(control===scope||control===kind||control===target||control===pairMode||control===direction||control===emptySource||control===emptyAB)syncFieldUrl();
  if(cycle){
   if(cycle.running)pauseCycle('Настройки изменены · Пауза');
   try{cycle.config=options(true);cycle.retry=true;saveCycle();remember()}catch(error){disable();message(error.message,true)}
  }else{clearMarks();if(settings)start();else remember()}
 }
 function opened(){
  if(firstOpen){
   firstOpen=false;
   let saved;
   try{saved=JSON.parse(localStorage.getItem(prefKey))}catch{}
   // Upgrade the previous built-in default once, preserving hand-entered lists.
   if(saved&&!saved.default90&&saved.text===ZZ_INITIAL_ROWS.join('\n')){saved.text=defaultRows.join('\n');saved.skipFirstBit=false}
   if(saved&&!saved.combined&&saved.target==='all')saved.target='3';
   // Пример из начальных строк 1…70 хранится отдельно от рабочего списка.
   if(example70&&(!saved||host.snapshot().state[5]==='01')){
    saved=null;
    apply({text:ZZ_INITIAL_ROWS.slice(1,71).join('\n'),phaseSearch:'only',phaseKind:'abcd16',
     phaseStep:0,phaseCells:'all',phaseStart:'center',target:'every',pairMode:'all',mode:'all',
     unmasked:true,mask01:true,mask10:true,reverse:true,inverse:true});
   }else if(saved)apply({...saved,phaseStart:saved.phaseStart||'both'});
   else if(inspector)syncStep();
   const params=new URLSearchParams(custom?'':location.search);
   if(inspector){
    if(params.has('phaseSearch')||params.has('phaseKind')||params.has('phaseStep')||params.has('phaseCells')||params.has('phaseStart'))loadPhases(Object.fromEntries(params));
    inspector.show(params.get('abcd')==='1',false);
   }
   const field=params.get('field'),reading=params.get('pair'),mode=params.get('direction');
   if([...direction.options].some(opt=>opt.value===mode))direction.value=mode;
   const id=field==='ab'?'3':field;
   if([...target.options].some(opt=>opt.value===id)){
    target.value=id;pairMode.hidden=!hasPair(id);
    pairMode.value=[...pairMode.options].some(opt=>opt.value===reading)?reading:field==='every'?'all':'pair';
   }
   if(/^[0-3]$/.test(params.get('empty'))){
    const mask=Number(params.get('empty'));
    setPressed(emptySource,(mask&1));setPressed(emptyAB,(mask&2));
   }
   syncEmpties();
   if(host.triangleQuery&&params.has('triRows')){
    setPressed(prefix,true);depth.value=params.get('triRows');if(!saved?.prefix)setPressed(pause,true);
   }
   prefixUI();resume();
   const direct=new URLSearchParams(location.search).get('find')==='1';
   const activeRoute=!custom&&['cycle','cycle2','cycle3'].includes(host.snapshot().state[0]);
   expand(!activeRoute&&(direct||params.get('find')==='open'||!!saved?.open));
   if(activeRoute)showActive(true);
   if(!restoreSnake()&&!restoreCycle()){
    // A shared field contains its period but no other person's query or hit log.
    if(!custom&&host.snapshot().state[0]==='cycle2')message('Поле АктивПоиска2 · Для нового поиска нажмите «АктивПоиск2»');
    else if((direct&&!custom)||saved?.enabled&&params.get('find')!=='open')start();
   }
  }else changed();
 }
 return {opened,changed,paint,words:()=>words.value,waiting:()=>busy||!!queued,
  projectionChanged(){
   if(!settings||cycle||settings.prefix||settings.phaseSearch!=='field'||settings.target==='0')return;
   if(!!settings.triangleLines!==host.triangleView())start();
  },
  pauseFor3D(){
   stopSnake();
   if(cycle?.running)pauseCycle(cycle.label+' · Пауза для 3D');
   // A background 2D match must not stop the independent volume search.
   inVolume=true;cancel();
  },
  returnFrom3D(){inVolume=false;changed()},
  close(){stopSnake();activeTool?.dock();inVolume=false;if(cycle?.running)pauseCycle(cycle.label+' · Пауза');toolWindow.dock();resizeList(false);hideMenu();restoring++;cancel();stopWorkers()},
  destroy(){
   this.close();activeResize?.disconnect();activeTool?.destroy();view.removeEventListener('spiraldock',placeActive);tracker.disconnect();marksTracker.disconnect();toolWindow.destroy();
   view.removeEventListener('spiraldock',place);window.removeEventListener('resize',place);
   database?.then(db=>db.close(),()=>{});
  },
  escape(){if(detached()||panel.hidden||full.open)return false;expand(false);dialog.querySelector('[data-name=find] .zgh-head')?.focus();return true}};
}
