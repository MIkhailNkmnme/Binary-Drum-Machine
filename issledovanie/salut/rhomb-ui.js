// Generated from mayatnik/romb-2.html v588 by sync-rhomb.py. Edit the source or adapter.
window.SalutUI = {
  transport:String.raw`<div class="romb-frame-control" id="romb-frame-control">
      <div class="romb-frame-row">
        <div class="romb-run-steps" data-user-label role="group" aria-label="Пуск, сброс и шаги">
          <div class="gz-hx gz-pair gz-split romb-step-pair romb-play-reset" role="group" aria-label="Пуск и сброс">
            <button type="button" class="gz-half gz-h0" id="romb-play" aria-pressed="false" aria-keyshortcuts="Space">
              <span id="romb-play-icon" aria-hidden="true">▶</span><span id="romb-play-label">Пуск</span>
            </button>
            <button type="button" class="gz-half gz-h1" id="romb-reset"><span aria-hidden="true">↺</span><span>Сброс</span></button>
          </div>
          <div class="romb-step-count" role="group" aria-label="Шаги">
            <button type="button" class="romb-frame-step" id="romb-step-back" aria-label="Шаг назад" aria-keyshortcuts="ArrowLeft">◂</button>
            <button type="button" id="romb-step-minus" aria-label="Уменьшить число проходов по выбранному разряду" disabled>‹</button>
            <input id="romb-step-size" aria-label="Проходов за шаг" type="text" inputmode="numeric" maxlength="5"
              role="spinbutton" aria-valuemin="1" aria-valuemax="16384" aria-valuenow="1" value="1"
              title="Число проходов за шаг. Стрелки и колёсико меняют выбранный разряд.">
            <button type="button" id="romb-step-plus" aria-label="Увеличить число проходов по выбранному разряду">›</button>
            <button type="button" class="romb-frame-step" id="romb-step" aria-label="Шаг вперёд" aria-keyshortcuts="ArrowRight">▸</button>
          </div>
        </div>
        <div class="romb-frame-scrubber">
          <div class="romb-frame-track">
            <input id="romb-frame-slider" class="romb-frame-slider" type="range" min="0" max="2047" step="1" value="1" aria-label="Кадр Маятника">
            <span class="romb-cycle-risks" aria-hidden="true" hidden></span>
            <span class="romb-cycle-values" hidden>
              <span class="romb-cycle-start"></span><span class="romb-cycle-return"></span>
            </span>
          </div>
          <p id="romb-frame" class="progress"><span id="romb-frame-prefix"></span><span id="romb-frame-scale"></span><span id="romb-frame-suffix"></span></p>
        </div>
        <label class="romb-setting romb-frame-speed"><span><span id="romb-speed-caption">Скорость</span> · <span id="romb-speed-value">115 мс</span></span>
          <span class="gz-hx value-control">
            <input id="romb-speed" type="range" min="0" max="117" value="50" aria-label="Скорость анимации">
          </span>
        </label>
      </div>
    </div>
<div class="romb-control-group romb-strobe-group" data-romb-group="strobe" id="romb-strobe-group" role="group" aria-label="Стробоскоп">
        <div class="romb-group-title" data-icon="ϟ">Стробоскоп</div>
        <div class="gz-hx gz-pair gz-split romb-step-pair romb-strobe-selection" id="romb-strobe-invert" role="group" aria-label="Инверсия: исходные биты и раскраска">
          <button type="button" class="gz-half gz-h0" id="romb-strobe-bits" aria-pressed="false" aria-controls="romb-field"
            title="Включить или выключить стробоскоп для базовых цветов битов 0 и 1" aria-label="Стробоскоп для базовых цветов битов 0 и 1"><span class="gz-nm">ЧБ</span></button>
          <button type="button" class="gz-half gz-h1" id="romb-strobe-paint" aria-pressed="false" aria-controls="romb-field"
            title="Включить или выключить стробоскоп для раскраски, заливок и цветных контуров" aria-label="Стробоскоп для раскраски"><span class="gz-nm">Цвет</span></button>
        </div>
        <div id="romb-strobe-frequency" class="romb-transport-diamond romb-strobe-frequency" role="group" aria-label="Частота стробоскопа: число смен на заданное число кадров">
          <label title="Число смен инверсии">
            <input id="romb-strobe-numerator" type="number" inputmode="numeric" min="1" max="9999" step="1" value="1" aria-label="Число смен инверсии">
          </label>
          <span class="romb-strobe-divider" aria-hidden="true">/</span>
          <label title="Число кадров. При значении 1 стробоскоп работает и на паузе.">
            <input id="romb-strobe-denominator" type="number" inputmode="numeric" min="1" max="9999" step="1" value="1" aria-label="Число кадров для заданного числа смен">
          </label>
        </div>
      </div>`,
  view:String.raw`<div class="romb-control-group romb-view-group" data-romb-group="view" id="romb-field-view-group" role="group" aria-label="Вид поля">
        <div class="romb-group-title" data-icon="◇">Вид</div>
        <div class="gz-hx gz-pair gz-split romb-step-pair romb-parity" role="group" aria-label="Показ чётных и нечётных строк поля">
          <button type="button" class="gz-half gz-h0" data-romb-row-visibility="even" aria-pressed="true" aria-controls="romb-field"
            aria-label="Показывать чётные строки" title="Включить или скрыть чётные строки, считая первую строку номером 1"><span class="gz-nm">Чёт</span></button>
          <button type="button" class="gz-half romb-parity-swap" id="romb-row-swap" aria-controls="romb-field"
            title="Переключать чётные и нечётные строки. Из всех строк сначала оставить чётные." aria-label="Сменить чётность строк"><span aria-hidden="true">⇄</span></button>
          <button type="button" class="gz-half gz-h1" data-romb-row-visibility="odd" aria-pressed="true" aria-controls="romb-field"
            aria-label="Показывать нечётные строки" title="Включить или скрыть нечётные строки, считая первую строку номером 1"><span class="gz-nm">Нечёт</span></button>
        </div>
        <button type="button" class="gz-hx" id="romb-pack-rows" data-user-label aria-pressed="false" aria-controls="romb-field"
          title="Сдвинуть строки вверх · убрать пропуски после выбора Чёт / Нечёт. Строки из нулей остаются. Повторное нажатие возвращает промежутки."
          aria-label="Сдвинуть видимые строки вверх без пропусков"><span class="gz-ic" aria-hidden="true">⇈</span><span class="gz-nm">Сдвигъ</span></button>
        <div class="gz-hx gz-pair gz-split romb-step-pair romb-gap-pair" role="group" aria-label="Заполнение скрытых строк">
          <button type="button" class="gz-half gz-h0" data-row-fill="down" aria-pressed="false" aria-controls="romb-field"
            title="Копировать каждую видимую строку в скрытую строку под ней" aria-label="Копировать строки вниз"><span class="gz-nm">Копия ↓</span></button>
          <button type="button" class="gz-half gz-h1" id="romb-row-previous" data-row-fill="previous" aria-pressed="false" aria-controls="romb-field romb-row-pin" aria-expanded="false"
            title="Заполнить скрытые строки из предыдущего кадра. Ромб справа закрепляет эти строки." aria-label="Строки из предыдущего кадра"><span class="gz-nm">Пред.</span></button>
          <button type="button" class="romb-view-mode" id="romb-row-pin" popover="manual" hidden aria-pressed="false" aria-controls="romb-field"
            title="Закрепить строки предыдущего кадра" aria-label="Закрепить строки предыдущего кадра">
            <svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/>
              <path class="romb-pin-head" d="M16 14H28L26 22L29 25H15L18 22Z" stroke-linejoin="round"/><path d="M22 25V32"/>
            </svg>
          </button>
        </div>
        <div class="gz-hx gz-pair gz-split romb-pattern-pair romb-color-pair romb-toggle-color-pair" id="romb-field-unfold-controls" role="group" aria-label="Впрямление текущего поля">
          <button type="button" class="gz-half gz-h0" id="romb-field-unfold" data-user-label aria-pressed="false" aria-controls="romb-field"
            title="Прижать рисунок к краю или поднять узор под треугольниками. Нажмите ещё раз, чтобы вернуть исходный вид." aria-label="Впрямление текущего поля">
            <span class="gz-nm" data-user-label>Впрямление</span>
          </button>
          <details class="romb-route-picker romb-color-picker" id="romb-field-unfold-picker">
            <summary class="gz-half gz-h1" title="Направление, преобразования и раскраска впрямления" aria-label="Настройки впрямления поля" aria-controls="romb-field-unfold-options"><span class="gz-ic" aria-hidden="true">⌄</span></summary>
            <div class="romb-route-options" id="romb-field-unfold-options" role="group" aria-label="Впрямление на месте">
              <div class="gz-hx gz-pair gz-split romb-step-pair" role="group" aria-label="Прижать столбцы">
                <button type="button" class="gz-half gz-h0" data-field-unfold="up" data-user-label aria-pressed="false" aria-controls="romb-field"
                  title="Прижать каждый столбец к верхнему краю по первому биту сверху"><span class="gz-nm">Верх</span></button>
                <button type="button" class="gz-half gz-h1" data-field-unfold="down" data-user-label aria-pressed="false" aria-controls="romb-field"
                  title="Прижать каждый столбец к нижнему краю по первому биту снизу"><span class="gz-nm">Низ</span></button>
              </div>
              <button type="button" class="gz-hx" data-field-unfold="triangleUp" data-user-label aria-pressed="false" aria-controls="romb-field"
                title="Поднять узор под каждым чёрным треугольником остриём вниз до его верхней грани" aria-label="Поднять узор под треугольниками вверх"><span class="gz-nm">▼ Вверх</span></button>
              <div class="gz-hx gz-pair gz-split romb-step-pair" role="group" aria-label="Прижать строки">
                <button type="button" class="gz-half gz-h0" data-field-unfold="left" data-user-label aria-pressed="false" aria-controls="romb-field"
                  title="Прижать каждую строку к левому краю по первому биту слева"><span class="gz-nm">Лево</span></button>
                <button type="button" class="gz-half gz-h1" data-field-unfold="right" data-user-label aria-pressed="false" aria-controls="romb-field"
                  title="Прижать каждую строку к правому краю по первому биту справа"><span class="gz-nm">Право</span></button>
              </div>
              <div class="gz-hx gz-pair gz-split romb-step-pair" role="group" aria-label="Отражение и поворот">
                <button type="button" class="gz-half gz-h0" data-field-unfold="mirrored" aria-pressed="false" aria-controls="romb-field"
                  title="Отразить впрямление слева направо" aria-label="Зеркало"><span class="gz-nm">Зеркало</span></button>
                <button type="button" class="gz-half gz-h1" data-field-unfold="turned" aria-pressed="false" aria-controls="romb-field"
                  title="Повернуть впрямление на 180 градусов" aria-label="Повернуть на 180 градусов"><span class="gz-nm">180°</span></button>
              </div>
              <div class="gz-hx gz-pair gz-split romb-step-pair" role="group" aria-label="Сравнение с оригиналом">
                <button type="button" class="gz-half gz-h0" data-field-unfold="xor" aria-pressed="false" aria-controls="romb-field"
                  title="Вычислить XOR впрямления с оригиналом в тех же координатах"><span class="gz-nm">XOR</span></button>
                <button type="button" class="gz-half gz-h1" data-field-unfold="original" aria-pressed="true" aria-controls="romb-field"
                  title="Выключить впрямление и показать исходное поле" aria-label="Оригинал"><span class="gz-nm">Оригинал</span></button>
              </div>
              <div class="gz-hx gz-pair gz-split romb-step-pair romb-exclusive-pair" role="group" aria-label="Раскраска впрямлённого поля">
                <button type="button" class="gz-half gz-h0" data-field-unfold="sourceColor" aria-pressed="true" aria-controls="romb-field"
                  title="Перемещать цвет вместе с битом исходного поля" aria-label="Сохранить исходный цвет бита"><span class="gz-nm">С битом</span></button>
                <button type="button" class="gz-half gz-h1" data-field-unfold="recolor" aria-pressed="false" aria-controls="romb-field"
                  title="Пересчитывать раскраску по новому расположению битов на каждом кадре" aria-label="Пересчитать раскраску после впрямления"><span class="gz-nm">↻ Цвет</span></button>
              </div>
            </div>
          </details>
        </div>
        <div class="gz-hx gz-pair gz-split romb-step-pair romb-parity romb-board-parity" role="group" aria-label="Чётные и нечётные клетки шахматной сетки">
          <button type="button" class="gz-half gz-h0" data-board-visibility="even" aria-pressed="true" aria-controls="romb-field"
            title="Показать или скрыть чётные клетки шахматной сетки, включая верхнюю левую" aria-label="Чётная половина шахматной сетки"><span class="gz-nm">Чёт</span></button>
          <button type="button" class="gz-half romb-parity-swap" id="romb-board-swap" aria-controls="romb-field"
            title="Сменить половину шахматной сетки. Из всех клеток сначала оставить чётные." aria-label="Сменить половину шахматной сетки"><span aria-hidden="true">▦</span></button>
          <button type="button" class="gz-half gz-h1" data-board-visibility="odd" aria-pressed="true" aria-controls="romb-field"
            title="Показать или скрыть нечётные клетки шахматной сетки" aria-label="Нечётная половина шахматной сетки"><span class="gz-nm">Нечёт</span></button>
        </div>
        <button type="button" class="gz-hx romb-board-parity" id="romb-board-previous" aria-pressed="false" aria-controls="romb-field"
          title="В скрытые клетки шахматной сетки взять те же места предыдущего кадра" aria-label="Шахматка из предыдущего кадра"><span class="gz-ic" aria-hidden="true">▦</span><span class="gz-nm">Пред. шахм.</span></button>
        <details class="romb-route-picker" id="romb-column-picker" hidden>
          <summary class="gz-hx" aria-controls="romb-column-options" aria-label="Прореживание столбцов от оси"
            title="Прореживание столбцов от оси. Первый столбец по обе стороны оси считается нечётным.">
            <span class="gz-nm">Столбцы</span><span class="gz-ic" aria-hidden="true">⌄</span>
          </summary>
          <div class="romb-route-options" id="romb-column-options">
            <div role="group" aria-label="Какие столбцы скрыть">
              <button type="button" class="gz-hx" data-romb-column-parity="all" aria-pressed="true" aria-controls="romb-field"
                aria-label="Показать все столбцы" title="Показать все столбцы"><span class="gz-nm">Все столбцы</span></button>
              <button type="button" class="gz-hx" data-romb-column-parity="even" aria-pressed="false" aria-controls="romb-field"
                aria-label="Скрыть чётные столбцы слева и справа от оси" title="Скрыть чётные столбцы слева и справа от оси"><span class="gz-nm">Чётные</span></button>
              <button type="button" class="gz-hx" data-romb-column-parity="odd" aria-pressed="false" aria-controls="romb-field"
                aria-label="Скрыть нечётные столбцы слева и справа от оси" title="Скрыть нечётные столбцы слева и справа от оси"><span class="gz-nm">Нечётные</span></button>
              <button type="button" class="gz-hx" data-romb-column-parity="leftEven" aria-pressed="false" aria-controls="romb-field"
                aria-label="Скрыть чётные столбцы слева и нечётные справа от оси" title="Скрыть чётные столбцы слева и нечётные справа от оси"><span class="gz-nm">Л чёт · П нечёт</span></button>
              <button type="button" class="gz-hx" data-romb-column-parity="leftOdd" aria-pressed="false" aria-controls="romb-field"
                aria-label="Скрыть нечётные столбцы слева и чётные справа от оси" title="Скрыть нечётные столбцы слева и чётные справа от оси"><span class="gz-nm">Л нечёт · П чёт</span></button>
            </div>
            <div role="group" aria-label="Что делать со скрытыми столбцами">
              <button type="button" class="gz-hx" data-romb-column-action="hide" aria-pressed="true" aria-controls="romb-field"
                aria-label="Оставить выбранные столбцы пустыми" title="Оставить выбранные столбцы пустыми"><span class="gz-nm">Пропуски</span></button>
              <button type="button" class="gz-hx" data-romb-column-action="pack" aria-pressed="false" aria-controls="romb-field"
                aria-label="Сдвинуть видимые столбцы к оси, убрав пропуски" title="Сдвинуть видимые столбцы к оси, убрав пропуски"><span class="gz-nm">Сжать к оси</span></button>
              <button type="button" class="gz-hx" data-romb-column-action="copy" aria-pressed="false" aria-controls="romb-field"
                aria-label="Заполнить пропуски копиями соседних столбцов по направлению к оси" title="Заполнить пропуски копиями соседних столбцов по направлению к оси"><span class="gz-nm">Копия к оси</span></button>
              <button type="button" class="gz-hx" data-romb-column-action="previous" aria-pressed="false" aria-controls="romb-field"
                aria-label="Подставить на место скрытых столбцов те же столбцы предыдущего кадра" title="Подставить на место скрытых столбцов те же столбцы предыдущего кадра"><span class="gz-nm">Пред. кадр</span></button>
            </div>
          </div>
        </details>
        <div class="gz-hx gz-pair gz-split gz-wl romb-pattern-pair romb-skip-rows" id="romb-trim-controls" role="group" aria-label="Сдвинуть столбцы к оси">
          <button type="button" class="gz-half gz-h0" id="romb-trim-columns" aria-pressed="false" aria-controls="romb-field"
            title="Убрать по N столбцов слева и справа от оси и сдвинуть остальные к середине. Повторное нажатие возвращает все столбцы."
            aria-label="Убрать столбцы с обеих сторон оси и сдвинуть остальные к середине"><span class="gz-nm">К оси</span></button>
          <label class="gz-half gz-h1" title="Число убираемых столбцов с каждой стороны оси">
            <input type="number" id="romb-trim-count" min="1" step="1" value="1" inputmode="numeric"
              aria-label="Сколько столбцов убрать с каждой стороны оси" aria-controls="romb-field">
          </label>
        </div>
        <div class="gz-hx gz-pair gz-split romb-step-pair" role="group" aria-label="Скрыть шахматки без касания по стороне">
          <button type="button" class="gz-half gz-h0" data-romb-hide-checker="0" aria-pressed="false" aria-controls="romb-field"
            aria-label="Скрыть шахматки 0" title="Скрыть нули, у которых нет соседнего нуля по стороне"><span class="gz-nm">Шахм. 0</span></button>
          <button type="button" class="gz-half gz-h1" data-romb-hide-checker="1" aria-pressed="false" aria-controls="romb-field"
            aria-label="Скрыть шахматки 1" title="Скрыть единицы, у которых нет соседней единицы по стороне"><span class="gz-nm">Шахм. 1</span></button>
        </div>
        <button type="button" id="romb-field-axis-a" class="gz-hx" data-user-label aria-pressed="false" aria-controls="romb-field-axis" hidden
          title="Заменить вертикальный пунктир осью А между клетками. На нечётном шаге ось сохраняет положение чётного шага"><span class="gz-ic" aria-hidden="true">│</span><span class="gz-nm">Ось А</span></button>
        <button type="button" class="gz-hx" id="romb-turn-field" hidden aria-pressed="false" aria-controls="romb-field"
          title="Повернуть всё поле на 90° по часовой стрелке. Текущий угол 0°." aria-label="Повернуть всё поле на 90° по часовой стрелке. Текущий угол 0°.">
          <span class="gz-ic" aria-hidden="true">↻</span><span class="gz-nm">Поворот</span><span data-field-angle data-user-label>0°</span>
        </button>
        <div id="romb-phase-layout" class="gz-hx gz-pair gz-split romb-pattern-pair" role="group" aria-label="Четыре выборки 1/2: углы или сетка 2×2">
          <button type="button" id="romb-corner-phases" class="gz-half gz-h0" aria-pressed="false" title="Четыре угловые выборки. Берётся каждый второй пиксель поля, вывод в натуральном масштабе 1/1."><span class="gz-nm">Углы</span></button>
          <button type="button" id="romb-phase-grid" class="gz-half gz-h1" aria-pressed="false" title="Четыре разные выборки 1/2 вместе сеткой 2×2 на всё поле и в видео, без усреднения"><span class="gz-nm">2×2</span></button>
        </div>
        <div id="romb-phase-cycle-controls" hidden>
          <button type="button" id="romb-phase-cycle" class="gz-hx" aria-pressed="false" aria-expanded="false" aria-controls="romb-phase-order romb-field"
            title="Показывать в основном поле четыре фазы 1/2 по очереди, затем переходить к следующему кадру"><span class="gz-nm">Цикл фаз</span></button>
          <output id="romb-phase-order" aria-label="Очередь фаз" hidden></output>
        </div>
        <button type="button" id="romb-corner-tips-down" class="gz-hx" aria-pressed="false" disabled
          title="Повернуть две угловые фазы вершинами вниз. При масштабе меньше 1/1 над каждой показан малый треугольник, оригинал в центре"><span class="gz-nm">Углы ↓</span></button>
        <div id="romb-phase-rhomb-controls" class="gz-hx gz-pair romb-mode-colors" role="group" aria-label="2Рмба: исходные ромбы; XR2 или XNR2: только результат">
          <button type="button" id="romb-phase-rhombs" class="gz-half gz-h0" aria-pressed="false"
            aria-label="Два ромба без среднего результата" title="Собрать два исходных ромба без среднего результата. Повтор — выключить вид ромбов.">
            <span class="gz-nm">2Рмба</span>
          </button>
          <button type="button" id="romb-phase-blend-xor" class="gz-half" data-romb-phase-blend="xor" aria-pressed="false"
            aria-label="Только результат XOR двух ромбов" title="Показать только результирующий ромб XOR: разные биты дают 1. Повтор — выключить вид ромбов.">
            <span class="gz-nm">XR2</span>
          </button>
          <button type="button" id="romb-phase-blend-xnor" class="gz-half gz-h1" data-romb-phase-blend="xnor" aria-pressed="false"
            aria-label="Только результат XNOR двух ромбов" title="Показать только результирующий ромб XNOR: одинаковые биты дают 1. Повтор — выключить вид ромбов.">
            <span class="gz-nm">XNR2</span>
          </button>
        </div>
        <button type="button" class="gz-hx" id="romb-copy-rhombs" aria-pressed="false" title="Показать копию левого ромба сверху, правого снизу: четыре ромба образуют большой ромб. Без отражения и изменения построения." aria-label="Показать копии ромбов сверху и снизу"><span class="gz-ic" aria-hidden="true">◇</span><span class="gz-nm">Копии</span></button>
        <div class="gz-hx gz-pair gz-split romb-step-pair" id="romb-vertex-flash-controls" role="group" aria-label="Вспышка, точки встречи и рамки">
          <button type="button" class="gz-half gz-h0" id="romb-vertex-flash" aria-pressed="false"
            title="Цветная вспышка фигуры нового хода, затухание за 1,3 секунды" aria-label="Цветная вспышка">
            <span class="gz-nm">Вспышка</span>
          </button>
          <button type="button" class="gz-half" id="romb-vertex-meeting" aria-pressed="false" hidden
            title="Подсветить клин между внутренними краями вспышек до точки их встречи. Верх и низ отдельно."
            aria-label="Точки встречи"><span class="gz-nm">Точки</span></button>
          <button type="button" class="gz-half gz-h1" id="romb-vertex-outline" aria-pressed="false"
            title="Пунктирные рамки текущего хода: чёрный, белый, красный, зелёный, синий; толщина 1 физический пиксель без сглаживания. На паузе сохраняются и участвуют в стробоскопе канала Цвет. Можно включить вместе со вспышкой. В Черновике 2 показывают размеры участков диагоналей 45° у пересечений." aria-label="Пунктирные рамки текущего хода: ЧБ и RGB">
            <span class="gz-nm">Рамки</span>
          </button>
        </div>
        <button type="button" class="gz-hx" id="romb-settings-reset" data-reset-all-settings
          title="Вернуть все настройки Хаба и Ромбового Маятника к умолчаниям: параметры, цвета, слои и расположение кнопок. Сохранить резервную копию и перезагрузить страницу."
          aria-label="Сброс всех настроек"><span class="gz-ic" aria-hidden="true">↺</span><span class="gz-nm">Сброс всё</span></button>
        <div id="romb-side-palette-target" class="romb-select-control" hidden>
          <select id="romb-side-palette-rhomb" aria-label="Палитра ромба" hidden>
            <option value="0" title="Исходный ромб">Оснва</option>
            <option value="1" title="Ромб из левой половины">Лево</option>
            <option value="2" title="Ромб из правой половины">Право</option>
          </select>
          <details class="romb-route-picker" data-romb-picker="romb-side-palette-rhomb">
            <summary class="gz-hx" title="Палитра ромба" aria-label="Палитра ромба"><span class="gz-nm">Оснва</span><span class="gz-ic" aria-hidden="true">⌄</span></summary>
            <div class="romb-route-options" role="group" aria-label="Палитра ромба"></div>
          </details>
        </div>
        <div id="romb-bit-palette" class="gz-hx gz-pair romb-bit-palette" role="group" aria-label="Цвета битов">
          <details class="romb-route-picker romb-color-picker" data-romb-color="0" data-romb-bit-color>
            <summary class="gz-half" title="Цвет бита 0" aria-label="Цвет бита 0"><span>0</span><span class="romb-color-swatch" aria-hidden="true"></span></summary>
            <div class="romb-route-options romb-color-options" role="group" aria-label="Цвет бита 0"></div>
            <input id="romb-bit-zero" type="hidden" value="#21627e">
          </details>
          <button id="romb-bit-palette-swap" class="gz-half" type="button" title="Поменять цвета битов 0 и 1" aria-label="Поменять цвета битов 0 и 1">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
              <path d="M2 5h12m-3-3 3 3-3 3M14 11H2m3-3-3 3 3 3"/>
            </svg>
          </button>
          <details class="romb-route-picker romb-color-picker" data-romb-color="1" data-romb-bit-color>
            <summary class="gz-half" title="Цвет бита 1" aria-label="Цвет бита 1"><span>1</span><span class="romb-color-swatch" aria-hidden="true"></span></summary>
            <div class="romb-route-options romb-color-options" role="group" aria-label="Цвет бита 1"></div>
            <input id="romb-bit-one" type="hidden" value="#e1f2ec">
          </details>
        </div>
        <div id="romb-side-bit-palette" class="gz-hx gz-pair romb-bit-palette" role="group" aria-label="Цвета битов выбранной достройки" hidden>
          <details class="romb-route-picker romb-color-picker" data-romb-color="0" data-romb-side-bit-color>
            <summary class="gz-half" title="Цвет бита 0 в выбранной достройке" aria-label="Цвет бита 0 в выбранной достройке"><span>0</span><span class="romb-color-swatch" aria-hidden="true"></span></summary>
            <div class="romb-route-options romb-color-options" role="group" aria-label="Цвет бита 0 в выбранной достройке"></div>
            <input id="romb-side-bit-zero" type="hidden" value="#21627e">
          </details>
          <button id="romb-side-bit-reset" class="gz-half" type="button" title="Вернуть достройке раскраску исходного ромба" aria-label="Вернуть достройке раскраску исходного ромба">↺</button>
          <details class="romb-route-picker romb-color-picker" data-romb-color="1" data-romb-side-bit-color>
            <summary class="gz-half" title="Цвет бита 1 в выбранной достройке" aria-label="Цвет бита 1 в выбранной достройке"><span>1</span><span class="romb-color-swatch" aria-hidden="true"></span></summary>
            <div class="romb-route-options romb-color-options" role="group" aria-label="Цвет бита 1 в выбранной достройке"></div>
            <input id="romb-side-bit-one" type="hidden" value="#e1f2ec">
          </details>
        </div>
        <div id="romb-field-background" class="gz-hx gz-pair romb-mode-colors" role="group" aria-label="Фон поля: белый, исходный градиент или чёрный">
          <button type="button" class="gz-half gz-h0" data-romb-background="white" aria-pressed="false" aria-controls="romb-board"
            title="Белый фон поля" aria-label="Белый фон поля">
            <span class="romb-color-swatch" aria-hidden="true"></span>
          </button>
          <button type="button" class="gz-half" data-romb-background="default" aria-pressed="true" aria-controls="romb-board"
            title="Исходный синий градиент поля" aria-label="Исходный синий градиент поля">
            <span class="romb-color-swatch" aria-hidden="true"></span>
          </button>
          <button type="button" class="gz-half gz-h1" data-romb-background="black" aria-pressed="false" aria-controls="romb-board"
            title="Чёрный фон поля" aria-label="Чёрный фон поля">
            <span class="romb-color-swatch" aria-hidden="true"></span>
          </button>
        </div>
      </div>`,
  rail:String.raw`<div id="romb-view-group" class="romb-view-modes" role="group" aria-label="Дзен и масштаб поля">
      <svg class="romb-view-frame-defs" aria-hidden="true"><defs>
        <path id="romb-view-frame" d="M22 1 43 22 22 43 1 22Z"/>
        <path id="romb-view-frame-inner" d="M22 5 39 22 22 39 5 22Z"/>
      </defs></svg>
      <output id="romb-zoom-readout" aria-live="off" aria-label="Текущий масштаб">1/1</output>
      <div class="romb-view-buttons" role="group" aria-label="Масштаб, Дзен и сведения">
      <button type="button" class="romb-view-mode" id="romb-zoom-in" data-romb-zoom="2" aria-controls="romb-field" aria-describedby="romb-zoom-readout"
        title="Увеличить масштаб на один шаг" aria-label="Увеличить масштаб на один шаг"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">+</span></button>
      <button type="button" class="romb-view-mode" id="romb-zen" aria-pressed="false" aria-controls="romb-board"
        title="Открыть Дзен с кнопками" aria-label="Режим Дзен" aria-description="Открыть Дзен с кнопками"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">Дзнъ</span></button>
      <button type="button" class="romb-view-mode" id="romb-zoom-out" data-romb-zoom="0.5" aria-controls="romb-field" aria-describedby="romb-zoom-readout"
        title="Уменьшить масштаб на один шаг" aria-label="Уменьшить масштаб на один шаг"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">−</span></button>
      <button type="button" class="romb-view-mode" id="romb-exact" aria-pressed="true" aria-controls="romb-field"
        title="Установить масштаб 1/1 и включить ограничение уменьшения" aria-label="Масштаб один к одному"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">1/1</span></button>
      <button type="button" class="romb-view-mode" id="romb-reduced-zoom" aria-pressed="false" aria-controls="romb-comparison"
        title="При уменьшении показывать только фазы в натуральном размере. Ctrl + колесо меняет шаг выборки." aria-label="Показывать только фазы при уменьшении"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">&lt;1/1</span></button>
      <button type="button" class="romb-view-mode" id="romb-plain-zoom" aria-pressed="false" aria-controls="romb-field" aria-label="Уменьшить текущее поле без фаз"
        title="Уменьшить текущее поле на один шаг, в том числе ниже 1/1. Масштаб указан красным."><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">−</span></button>
      <button type="button" class="romb-view-mode" id="romb-fixed-exact-zoom" aria-pressed="false" aria-controls="romb-field" aria-label="Зафиксировать масштаб один к одному"
        title="Фиксировать 1/1: один бит на один физический пиксель. Повторное нажатие снимает фиксацию."><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">Фиксъ</span></button>
      <button type="button" class="romb-view-mode" id="romb-overview-toggle" aria-pressed="true" aria-controls="romb-overview"
        title="Миникарта · показать или скрыть уменьшенную копию всего поля" aria-label="Миникарта всего поля"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">▥</span></button>
      <button type="button" class="romb-view-mode" id="romb-loupe" aria-pressed="false" aria-keyshortcuts="L Escape" aria-controls="romb-field"
        aria-label="Лупа" title="Лупа с перекрестием. L — открыть, Esc — закрыть"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">⌕</span></button>
      <button type="button" class="romb-view-mode" id="romb-bit-digits" aria-pressed="false" aria-controls="romb-field"
        title="Показывать 1 и 0 в ячейках от 8/1. В СтороныЧерёд и Аниматрице приближает до 8/1" aria-label="Цифры 1 и 0 на битах"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">1/0</span></button>
      <button type="button" class="romb-view-mode" id="romb-statistics-toggle" aria-pressed="false" aria-controls="romb-statistics"
        title="Открыть единый ромб со сведениями о кадре и статистикой битов" aria-label="Сведения и статистика кадра"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">?</span></button>
      </div>
      <button type="button" class="romb-view-mode" id="romb-side-presets" aria-label="Заготовки" title="Заготовки"
        aria-controls="romb-presets-gallery" aria-haspopup="dialog" aria-expanded="false" hidden><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">▣</span></button>
      <div id="romb-workspace" hidden>
        <output id="romb-workspace-name" aria-live="off" aria-label="Текущий режим"></output>
        <button type="button" class="romb-view-mode" id="romb-main-groups" aria-pressed="false"
          aria-controls="romb-controls" aria-describedby="romb-workspace-name" aria-label="Показать основные группы">
          <svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">☰</span>
        </button>
      </div>
    </div>
<div id="romb-bit-mark-shortcuts" role="group" aria-label="Квадратные метки и сетка" hidden>
      <button type="button" class="romb-view-mode" id="romb-bit-centers" aria-pressed="false" aria-controls="romb-field"
        title="От масштаба 8/1 отмечать единицы сплошным квадратом антицвета, а нули рамкой антицвета" aria-label="Квадратные метки единиц и нулей"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">■</span></button>
      <button type="button" class="romb-view-mode" id="romb-bit-grid" aria-pressed="false" aria-controls="romb-field" hidden
        title="Показывать сетку с шагом в четверть клетки от масштаба 16/1" aria-label="Мелкая сетка по квадрату нуля"><svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg><span aria-hidden="true">▦</span></button>
    </div>
<div id="romb-field-actions" role="group" aria-label="Управление кадрами под полем" hidden>
          <div class="romb-field-action-zone" data-lower-zone="back">
            <button type="button" class="romb-field-action" data-romb-field-action="back" aria-label="Шаг назад"></button>
            <span class="romb-field-shade" aria-hidden="true"></span>
          </div>
          <div class="romb-field-action-zone" data-lower-zone="forward">
            <button type="button" class="romb-field-action" data-romb-field-action="forward" aria-label="Шаг вперёд"></button>
            <span class="romb-field-shade" aria-hidden="true"></span>
          </div>
          <div class="romb-field-action-zone">
            <button type="button" class="romb-field-action" data-romb-field-action="play" aria-label="Пуск" aria-pressed="false"></button>
            <span class="romb-field-shade" aria-hidden="true"></span>
          </div>
          <svg class="romb-dimension-layer" aria-hidden="true">
            <g id="romb-field-width" hidden><path/><path class="romb-measure-extension"/><text/></g>
            <g id="romb-field-height" hidden><path/><path class="romb-measure-extension"/><text/></g>
          </svg>
        </div>`,
  void:String.raw`<button type="button" class="gz-hx" id="romb-void-levels" data-user-label aria-pressed="false"
          title="Уровни П · С кадра 0 залить пустоты всего поля. При разделении пустоты цвет меняется. Ноль получает цвет пустоты, единица сохраняет свой."
          aria-label="Уровни П · Раскраска пустот и нулей с кадра 0"><span class="gz-ic" aria-hidden="true">◇</span><span class="gz-nm">Урвни П</span></button>`,
  css:".romb-field-action-zone:not([hidden]) { display:contents; }\n    .romb-field-action, .romb-field-shade {\n      position:fixed; left:var(--romb-zone-left); top:var(--romb-zone-top);\n      width:var(--romb-zone-width); height:var(--romb-zone-height);\n    }\n    .romb-field-action {\n      z-index:2; padding:0; border:0; background:transparent;\n      cursor:pointer; touch-action:var(--romb-touch-pan-y, pan-y);\n    }\n    #romb-field-actions .romb-field-action { cursor:pointer; }\n    #rhomb-pendulum:has([data-romb-field-action=\"back\"]:is(:hover,:focus-visible)) .romb-brand-label[data-direction=\"back\"],\n    #rhomb-pendulum:has([data-romb-field-action=\"forward\"]:is(:hover,:focus-visible)) .romb-brand-label[data-direction=\"forward\"] { filter:brightness(1.4); }\n    #rhomb-pendulum:has([data-romb-field-action=\"play\"]:is(:hover,:focus-visible)) #romb-play {\n      filter:brightness(1.65) drop-shadow(0 0 5px #68efff);\n    }\n    #rhomb-pendulum:has([data-romb-field-action=\"play\"]:is(:hover,:focus-visible)) #romb-play :is(.romb-arrow-fill,.romb-pause-mark) {\n      fill:#42fff2;\n    }\n    .romb-field-shade {\n      z-index:0; background:#0004; pointer-events:none;\n      mask-image:linear-gradient(#000,#000), var(--romb-field-action-glyph);\n      mask-size:100% 100%, var(--romb-field-action-size) var(--romb-field-action-size);\n      mask-position:center; mask-repeat:no-repeat; mask-composite:exclude;\n    }\n    .romb-field-action:is(:hover,:focus-visible) + .romb-field-shade { background:#0006; }\n    .romb-field-action:active:not([aria-disabled=\"true\"]) + .romb-field-shade { background:#0008; }\n    .romb-field-action:focus-visible { outline:1px solid #8deaff; outline-offset:-1px; }\n    .romb-field-action[data-romb-field-action=\"back\"] + .romb-field-shade {\n      --romb-field-action-glyph:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M60 12 22 50 60 88 M80 12 42 50 80 88' fill='none' stroke='black' stroke-width='6'/%3E%3C/svg%3E\");\n    }\n    .romb-field-action[data-romb-field-action=\"forward\"] + .romb-field-shade {\n      --romb-field-action-glyph:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M40 12 78 50 40 88 M20 12 58 50 20 88' fill='none' stroke='black' stroke-width='6'/%3E%3C/svg%3E\");\n    }\n    .romb-field-action[data-romb-field-action=\"play\"] + .romb-field-shade {\n      --romb-field-action-glyph:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M28 16 84 50 28 84Z'/%3E%3C/svg%3E\");\n    }\n    .romb-field-action[data-romb-field-action=\"play\"][aria-pressed=\"true\"] + .romb-field-shade {\n      --romb-field-action-glyph:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M29 16h14v68H29z M57 16h14v68H57z'/%3E%3C/svg%3E\");\n    }\n    .romb-field-action-zone[data-lower-zone] > * { clip-path:var(--romb-side-clip); }\n    .romb-field-action-zone[data-lower-zone] .romb-field-shade {\n      z-index:1; background:#7194a0;\n      -webkit-mask:var(--romb-field-action-glyph) var(--romb-arrow-x) var(--romb-side-icon-y) /\n        var(--romb-field-action-size) var(--romb-field-action-size) no-repeat;\n      mask:var(--romb-field-action-glyph) var(--romb-arrow-x) var(--romb-side-icon-y) /\n        var(--romb-field-action-size) var(--romb-field-action-size) no-repeat;\n    }\n    .romb-field-action-zone[data-lower-zone=\"back\"] { --romb-arrow-x:34%; }\n    .romb-field-action-zone[data-lower-zone=\"forward\"] { --romb-arrow-x:66%; }\n    .romb-field-action-zone[data-lower-zone] .romb-field-action:is(:hover,:focus-visible) + .romb-field-shade {\n      background:#9dd9e4;\n    }\n    .romb-field-action-zone[data-lower-zone] .romb-field-action:active + .romb-field-shade {\n      background:#c0f8ff;\n    }\n    .romb-field-action[data-romb-field-action=\"play\"], .romb-field-action[data-romb-field-action=\"play\"] + .romb-field-shade {\n      clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);\n    }\n    .romb-field-action[data-romb-field-action=\"play\"] { z-index:4; }\n    .romb-field-action[data-romb-field-action=\"play\"] + .romb-field-shade { z-index:3; background:rgb(116 202 218 / 23%); }\n    .romb-field-action[data-romb-field-action=\"play\"]:is(:hover,:focus-visible) + .romb-field-shade { background:rgb(116 202 218 / 40%); }\n    @keyframes romb-field-play-blink {\n      0%, 100% { opacity:1; }\n      50% { opacity:.42; }\n    }\n    @media (prefers-reduced-motion:no-preference) {\n      .romb-field-action[data-romb-field-action=\"play\"][aria-pressed=\"true\"] + .romb-field-shade {\n        animation:romb-field-play-blink 1.2s steps(1,end) infinite;\n      }\n    }\n    .romb-zen #romb-field-actions { display:none; }\n.romb-foldable .zgh-head.zgh-mini { width: 34px; padding: 0; clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }\n    .romb-foldable .zgh-head.zgh-mini::before { content: none; }\n    .romb-draft-two .romb-foldable .zgh-head.zgh-mini {\n      clip-path:none;\n      mask:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 24'%3E%3Cpath d='M17 0 34 12 17 24 0 12Z'/%3E%3C/svg%3E\") center / 100% 100% no-repeat;\n    }\n    .romb-group-panel {\n      position: relative; isolation: isolate; width: var(--gz-w); padding-block: 2px 4px;\n    }\n    .romb-group-panel::before {\n      content: \"\"; position: absolute; inset: 0; z-index: -1; pointer-events: none;\n      background: #0e1116;\n      clip-path: polygon(5px 0, calc(100% - 5px) 0, 100% 8px, 100% calc(100% - 8px),\n        calc(100% - 5px) 100%, 5px 100%, 0 calc(100% - 8px), 0 8px);\n    }\n    .romb-group-panel[hidden] { display: none; }\n    .romb-draft-controls .romb-foldable[data-romb-draft-open-up] {\n      display:flex; flex-flow:column-reverse nowrap; align-items:flex-start; gap:0;\n    }\n    .romb-draft-controls:not([data-romb-draft-flow]) .romb-foldable > .romb-group-panel {\n      box-sizing:border-box; max-height:calc(100vh - var(--gz-h) - var(--romb-bottom-space,42px));\n      overflow:auto; overscroll-behavior:contain;\n    }\n    .romb-group-content {\n      display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; justify-items: start; overflow-wrap: anywhere;\n    }\n    .romb-group-content > * { min-width: 0; max-width: 100%; }\n    .romb-group-content::after {\n      content: \"\"; width: var(--gz-w); height: 10px; background: var(--c);\n      clip-path: polygon(0 0, 10% 100%, 90% 100%, 100% 0, calc(100% - 2px) 0,\n        calc(90% - 1px) calc(100% - 1px), calc(10% + 1px) calc(100% - 1px), 2px 0);\n    }\n.romb-field-loupe {\n      position:absolute; z-index:12; box-sizing:content-box; pointer-events:none;\n      padding:0; border:0; outline:1px solid #9ed9eb; background:#0b1620;\n      box-shadow:0 0 0 2px #10212d;\n    }\n    :is(.romb-field-loupe,.romb-loupe-crosshair)[hidden] { display:none!important; }\n    .romb-loupe-crosshair {\n      position:absolute; z-index:13; width:19px; height:19px;\n      transform:translate(-50%,-50%); pointer-events:none;\n    }\n    .romb-loupe-crosshair::before, .romb-loupe-crosshair::after {\n      content:\"\"; position:absolute; background:#fff; box-shadow:0 0 0 1px #050a10;\n    }\n    .romb-loupe-crosshair::before { inset:9px 0; }\n    .romb-loupe-crosshair::after { inset:0 9px; }\n    #romb-field[data-romb-loupe-pointer]:not(:active) { cursor:none!important; }\n    .romb-field-loupe > canvas {\n      display:block; width:100%!important; height:100%!important; min-width:0!important; min-height:0!important;\n      image-rendering:pixelated; pointer-events:none;\n    }\n.romb-draft-name {\n      position:absolute; top:0; left:0; z-index:60;\n      display:flex; align-items:center; gap:2px;\n      width:var(--gz-w); height:var(--gz-h); margin:0;\n      color:#c3eaf0; font:700 16px/1.05 Consolas,monospace; pointer-events:none;\n    }\n    .romb-draft-hub {\n      position:relative; display:grid; place-items:center; flex:0 0 16px; height:100%;\n      color:#d4efff; text-decoration:none; pointer-events:auto;\n    }\n    .romb-draft-hub::before, .romb-draft-hub::after {\n      content:\"\"; position:absolute; inset:0; background:#a8d7ee;\n      clip-path:polygon(0 0,100% 50%,0 100%); pointer-events:none;\n    }\n    .romb-draft-hub::after { inset:2px 3px 2px 1px; background:#101a24; }\n    .romb-draft-hub:is(:hover,:focus-visible)::after { background:#263746; }\n    .romb-draft-hub span { position:relative; margin-inline-end:5px; }\n    .romb-draft-reload {\n      box-sizing:border-box; flex:1 1 0; min-width:0; height:100%; padding:0; border:0;\n      display:flex; align-items:center; white-space:nowrap;\n      background:transparent; color:inherit; font:inherit;\n      pointer-events:auto; cursor:pointer; user-select:none;\n    }\n    .romb-draft-reload:is(:hover,:focus-visible) { color:#fff; }\n    .romb-draft-reload:focus-visible { outline:1px solid #c3eaf0; outline-offset:-1px; }\n    .romb-draft-caption { display:flex; flex:none; align-items:baseline; gap:4px; pointer-events:none; }\n    .romb-draft-name small { color:#ffd166; font:600 13px/1.1 Consolas,monospace; }\n.romb-view-modes {\n      --romb-mode-size: 44px;\n      position: fixed; z-index: 4; right: max(8px, env(safe-area-inset-right));\n      top: 50%; transform: translateY(-50%);\n      display: flex; flex-direction: column; gap: 4px;\n      pointer-events: none;\n    }\n    .romb-draft-two .romb-view-modes {\n      --romb-rail-recess: calc(var(--romb-mode-size) / 4);\n      right:calc(env(safe-area-inset-right, 0px) - var(--romb-rail-recess));\n    }\n    #romb-zoom-readout {\n      position:absolute; right:0; bottom:calc(100% + 4px); min-width:var(--romb-mode-size);\n      box-sizing:border-box; padding:2px 4px; background:#000; color:#83e78f;\n      text-align:center; font-size:14px; line-height:18px; font-variant-numeric:tabular-nums;\n      white-space:nowrap; pointer-events:none; user-select:none;\n    }\n    #romb-zoom-readout[data-reduced=\"true\"] { top:calc(100% + 4px); bottom:auto; color:#ff7272; }\n    .romb-draft-two #romb-zoom-readout { right:var(--romb-rail-recess); }\n    .romb-draft-two #rhomb-pendulum[data-workspace] #romb-view-group {\n      max-height:calc(100dvh - 104px - env(safe-area-inset-bottom,0px));\n    }\n.romb-view-frame-defs { position:absolute; width:0; height:0; }\n    .romb-view-mode {\n      position: relative; isolation: isolate;\n      flex:none;\n      width: var(--romb-mode-size); height: var(--romb-mode-size); padding: 0; border: 0;\n      clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);\n      background: #101a24ed; color: #d4efff;\n      font: 24px/1 system-ui, sans-serif; cursor: pointer; pointer-events: auto;\n    }\n    .romb-view-mode[aria-pressed] { font-size:10px; }\n    .romb-view-mode svg {\n      position:absolute; inset:0; width:100%; height:100%; fill:none; stroke:currentColor;\n      stroke-width:1; z-index:-1; pointer-events:none;\n    }\n    .romb-view-mode .romb-view-inner { visibility:hidden; }\n    .romb-view-mode:is([aria-pressed=\"true\"], :active) .romb-view-inner { visibility:visible; }\n    .romb-view-mode:is(:hover, :focus-visible, [aria-pressed=\"true\"]) { color:#65d8e1; background:#203844; }\n    .romb-draft-two button.romb-view-mode { clip-path:none; background:transparent; --romb-view-face:#101a24ed; }\n    .romb-draft-two .romb-view-mode:is(:hover, :focus-visible, [aria-pressed=\"true\"]) { --romb-view-face:#203844; }\n    .romb-draft-two .romb-view-mode::before {\n      content:\"\"; position:absolute; inset:0; z-index:-2; background:var(--romb-view-face);\n      clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);\n    }\n.romb-view-buttons {\n      display:flex; flex-direction:column; gap:4px; max-height:calc(100dvh - 64px);\n      overflow-y:auto; overflow-x:hidden; scrollbar-width:none; pointer-events:auto;\n    }\n    .romb-view-buttons::-webkit-scrollbar { display:none; }\n    .romb-view-modes:has(> #romb-side-presets:not([hidden])) .romb-view-buttons { max-height:calc(100dvh - 112px); }"
};
