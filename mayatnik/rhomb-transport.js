// Shared by the pendulum, the embedded Hub scene and the wallpaper player.
// Each host owns its simulation, play loop and saved state.
window.RhombTransport = (() => {
  "use strict";
  const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
  const formatter = new Intl.NumberFormat("ru", {maximumFractionDigits:2});
  const hubSliderThumbWidth = 24;
  const hubSliderThumbHalf = hubSliderThumbWidth / 2;
  function mountSliderOutline(slider) {
    const track = slider.parentElement;
    const clip = slider.id + "-grip-clip";
    track.classList.add("romb-slider-track");
    track.style.setProperty("--slider-thumb-width", `${hubSliderThumbWidth}px`);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("romb-slider-outline");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `
      <defs>
        <clipPath id="${clip}">
          <rect y="0" width="${hubSliderThumbWidth}" height="28"/>
        </clipPath>
      </defs>
      <path class="romb-slider-underlay"/>
      <path class="romb-slider-fill-back"/>
      <path class="romb-slider-fill-forward"/>
      <path class="romb-slider-fill-grip" clip-path="url(#${clip})"/>
      <path class="romb-slider-edge"/>`;
    const [underlay, back, forward, grip, stroke] = svg.querySelectorAll("path");
    slider.before(svg);
    return {track, svg, underlay,
      back, forward, grip, gripWindow:svg.querySelector("rect"), stroke, thumbX:hubSliderThumbHalf};
  }

  function sliderThumbX(width, percent) {
    return hubSliderThumbHalf + Math.max(0, width - hubSliderThumbWidth) * percent / 100;
  }

  function syncSliderOutline(decoration, width, percent) {
    if (decoration.width === width && decoration.percent === percent) return decoration.thumbX;
    const {track, svg, underlay, back, forward, grip, gripWindow, stroke} = decoration;
    const left = hubSliderThumbHalf;
    const center = sliderThumbX(width, percent);
    decoration.width = width;
    decoration.percent = percent;
    decoration.thumbX = center;
    track.style.setProperty("--slider-thumb-x", center + "px");
    if (width > 0) {
      const right = sliderThumbX(width, 100);
      const outline = `M${left} 14 L${center} 1 L${right} 14 L${center} 27 Z`;
      svg.setAttribute("viewBox", `0 0 ${width} 28`);
      underlay.setAttribute("d", outline);
      back.setAttribute("d", `M${left} 14 L${center} 1 V27 Z`);
      forward.setAttribute("d", `M${right} 14 L${center} 1 V27 Z`);
      gripWindow.setAttribute("x", center - left);
      grip.setAttribute("d", outline);
      stroke.setAttribute("d", outline);
    }
    return center;
  }
  function mountStepEditor(input, minus, plus, draftTwo, stepCount, limit) {
    let place = 0;
    function rememberPlace() {
      place = clamp(input.value.length - input.selectionStart, 0, 3);
    }
    function adjust(direction) {
      const value = clamp(stepCount() + direction * 10 ** place, 1, limit());
      input.value = String(value);
      input.dispatchEvent(new Event("change", {bubbles: true}));
      const caret = Math.max(0, input.value.length - place);
      input.setSelectionRange(caret, caret);
    }
    if (draftTwo) {
      input.title = "Число проходов за шаг. Стрелки и колёсико меняют число на единицу.";
      minus.title = "Уменьшить число проходов на один";
      plus.title = "Увеличить число проходов на один";
      minus.setAttribute("aria-label", minus.title);
      plus.setAttribute("aria-label", plus.title);
    } else {
      input.addEventListener("pointerup", rememberPlace);
      input.addEventListener("keyup", event => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") rememberPlace();
      });
    }
    input.addEventListener("input", () => {
      const text = input.value;
      const digits = text.replace(/[^0-9]/g, "");
      if (text !== digits) {
        const caret = text.slice(0, input.selectionStart).replace(/[^0-9]/g, "").length;
        input.value = digits;
        input.setSelectionRange(caret, caret);
      }
      if (!draftTwo) rememberPlace();
    }, true);
    input.addEventListener("keydown", event => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      adjust(event.key === "ArrowUp" ? 1 : -1);
    });
    input.closest(".romb-step-count").addEventListener("wheel", event => {
      if (!event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
          event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest(".romb-frame-step")) return;
      event.preventDefault();
      const increase = event.deltaY < 0;
      if (!(increase ? plus : minus).disabled) adjust(increase ? 1 : -1);
    }, {passive: false});
    for (const [button, direction] of [[minus, -1], [plus, 1]]) {
      button.addEventListener("pointerdown", event => {
        if (event.button === 0 && document.activeElement === input) event.preventDefault();
      });
      button.addEventListener("click", () => adjust(direction));
    }
  }

  // Keep saved step numbers compatible with the original delay curve.
  const speedStops=[0,12,24,36,48,60,72,84,96,104,110,115,116];
  const intervals=speedStops.length-1;
  function speedPosition(step) {
    const nearest=speedStops.reduce((a,b)=>Math.abs(a-step)<=Math.abs(b-step)?a:b);
    return speedStops.indexOf(nearest)/intervals;
  }
  function bindSpeed(speed, speedValue, modern, preview = null, clickMax = false) {
    // In Romb-2 the two fastest modes share the rightmost position.
    // Numeric values and native keyboard increments remain 0…117.
    let speedPointer = null, speedGrip = null, speedLimit = 117;
    let geometry = null, fastPress = null;
    function measure() {
      const rect = speed.getBoundingClientRect();
      return {left:rect.left, width:speed.clientWidth, scale:rect.width ? speed.clientWidth / rect.width : 0};
    }
    const moveSpeedPointer = event => {
      const {left,width,scale} = geometry || measure();
      if (!scale) return;
      const x = (event.clientX - left) * scale;
      const travel = width - hubSliderThumbWidth;
      // Keep the initial value under any part of the pointer. Very narrow mobile
      // tracks still allow a full sweep with a relative horizontal gesture.
      const position = clamp(speedGrip
        ? speedGrip.start + (x - speedGrip.x) / (preview && travel > 0 ? travel : Math.max(90, travel))
        : (x - hubSliderThumbHalf) / Math.max(1, travel), 0, 1);
      if (fastPress && Math.hypot(event.clientX-fastPress.x,event.clientY-fastPress.y)>3) fastPress=null;
      const keep=fastPress || (speedGrip && Math.abs(x-speedGrip.x)<1);
      const value = clickMax ? (keep ? speed.valueAsNumber : speedStops[Math.round(position*intervals)])
        : position >= 0.96 ? speedLimit : Math.round(Math.min(1, position / 0.92) * 116);
      if (preview) {
        preview(value,clickMax ? speedPosition(value) : position,width);
        return value;
      }
      if (speed.valueAsNumber === value) return;
      speed.value = String(value);
      speed.dispatchEvent(new Event("input", {bubbles:true}));
    };
    function startSpeedDrag(event) {
      if (Number(speed.max) !== 117 || event.button !== 0 || speed.disabled || speedPointer!==null) return;
      event.preventDefault();
      speedLimit = modern && !preview && speed.valueAsNumber < 116 ? 116 : 117;
      const bounds=measure();
      if (!bounds.scale) return;
      if (preview) geometry=bounds;
      const atScreen = modern && !preview && speed.valueAsNumber === 116;
      const x=(event.clientX-bounds.left)*bounds.scale;
      const onGrip=event.currentTarget===speedValue || x>=bounds.width-hubSliderThumbWidth;
      if (clickMax && speed.valueAsNumber>=116 && onGrip) fastPress={x:event.clientX,y:event.clientY};
      if (event.currentTarget === speedValue || fastPress || (atScreen && onGrip)) {
        speedGrip={x,start:clickMax ? speedPosition(speed.valueAsNumber)
          : speed.valueAsNumber===117 ? 1 : .92*speed.valueAsNumber/116};
      }
      speedPointer = event.pointerId;
      speed.focus({preventScroll:true});
      speed.setPointerCapture(event.pointerId);
      moveSpeedPointer(event);
    }
    speed.addEventListener("pointerdown",startSpeedDrag);
    if (modern) speedValue.addEventListener("pointerdown",startSpeedDrag);
    speed.addEventListener("pointermove", event => {
      if (event.pointerId === speedPointer) moveSpeedPointer(event);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) speed.addEventListener(type, event => {
      if (event.pointerId !== speedPointer) return;
      let value = type === "pointerup" && !speed.disabled ? moveSpeedPointer(event) : undefined;
      if (fastPress && value!==undefined) value=speed.valueAsNumber===116 ? 117 : 116;
      speedPointer = speedGrip = geometry = fastPress = null;
      if (speed.hasPointerCapture(event.pointerId)) speed.releasePointerCapture(event.pointerId);
      if (preview) {
        if (value === undefined || value === speed.valueAsNumber) {
          preview(null);
          return;
        }
        speed.value = String(value);
        speed.dispatchEvent(new Event("input", {bubbles:true}));
      }
      speed.dispatchEvent(new Event("change", {bubbles:true}));
    });
    if (Number(speed.max) === 117) speed.style.touchAction = "var(--romb-touch-drag, none)";
  }

  function mountControls({byId, draftTwo, modern, mountLibraryMarkerJump, stepRow, addPhase, toggleAdjacent, stepAdjacent}) {
    const speed=byId("romb-speed"), speedValue=byId("romb-speed-value");
    const frameControl=byId("romb-frame-control"), frameSlider=byId("romb-frame-slider");
    const play=byId("romb-play"), stepButton=byId("romb-step"), backButton=byId("romb-step-back");
    const stepMinus=byId("romb-step-minus"), stepPlus=byId("romb-step-plus");
    const playStepButtons=[];
    let playSteps;
    frameControl.classList.add("romb-shared-transport");
    const speedTrack = speed.parentElement;
    speedTrack.classList.remove("gz-hx");
    if (modern) speedValue.replaceChildren();
    speedTrack.append(speedValue);
    speedValue.classList.add("romb-slider-value");
    const speedProgress = document.createElement("span");
    speedProgress.className = "romb-speed-progress";
    speedProgress.setAttribute("aria-hidden", "true");
    speed.before(speedProgress);
    const speedDecoration = mountSliderOutline(speed);
    function updateSpeedHover(event) {
      if (speed.hasAttribute("data-speed-preview")) return;
      const bounds = speed.getBoundingClientRect();
      if (!bounds.width) return;
      const offset = (event.clientX - bounds.left) * speed.clientWidth / bounds.width - speedDecoration.thumbX;
      speedTrack.dataset.sliderHover = offset < -hubSliderThumbHalf ? "back" : offset > hubSliderThumbHalf ? "forward" : "grip";
    }
    for (const type of ["pointerenter", "pointermove", "pointerup"]) speed.addEventListener(type, updateSpeedHover);
    speed.addEventListener("pointerleave", () => { delete speedTrack.dataset.sliderHover; });
    speed.addEventListener("pointercancel", () => { delete speedTrack.dataset.sliderHover; });
    const inlineFrame = document.createElement("span");
    inlineFrame.id = "romb-frame-inline-value";
    inlineFrame.className = "romb-slider-value";
    inlineFrame.setAttribute("aria-hidden", "true");
    const frameProgress = document.createElement("span");
    frameProgress.className = "romb-frame-progress";
    frameProgress.setAttribute("aria-hidden", "true");
    frameSlider.before(frameProgress);
    const frameTrack = frameSlider.parentElement;
    const frameDecoration = mountSliderOutline(frameSlider);
    mountLibraryMarkerJump?.(frameTrack);
    for (const [direction, sourceButton, label] of [["back",backButton,"Шаг назад"],["forward",stepButton,"Шаг вперёд"]]) {
      const zone = document.createElement("button");
      zone.type = "button"; zone.className = "romb-frame-zone"; zone.dataset.direction = direction;
      zone.setAttribute("aria-label",label); zone.title = label;
      zone.addEventListener("click", event => { event.stopPropagation(); sourceButton.click(); });
      frameTrack.append(zone);
    }
    frameSlider.parentElement.append(inlineFrame);
    const targetFrame = document.createElement("span");
    targetFrame.id = "romb-frame-target-value"; targetFrame.className = "romb-slider-value"; targetFrame.hidden = true;
    targetFrame.title = "Заданный кадр"; targetFrame.setAttribute("aria-hidden", "true");
    frameSlider.parentElement.append(targetFrame);
    const transport = play.closest(".romb-play-reset");
    transport.classList.remove("gz-hx", "gz-pair", "gz-split", "romb-step-pair");
    const handset = byId("romb-handset");
    for (const button of [play, byId("romb-reset")]) {
      button.classList.remove("gz-half", "gz-h0", "gz-h1");
      if (!handset || button === play) button.classList.add("romb-transport-diamond");
    }
    const playCell = document.createElement("div");
    playCell.className = "romb-play-cell";
    play.before(playCell);
    playCell.append(play);
    if (draftTwo) {
      playSteps = document.createElement("div");
      playSteps.className = "romb-wave-row-steps";
      playSteps.setAttribute("role", "group");
      for (const [direction, side, source] of [[-1, "back", backButton], [1, "forward", stepButton]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.direction = side;
        button.addEventListener("click", () => stepRow(direction, source));
        playStepButtons.push([direction, button, source]);
        playSteps.append(button);
      }
      playCell.append(playSteps);
      addPhase?.(playCell);
    }
    const scrubber = frameSlider.closest(".romb-frame-scrubber");
    scrubber.prepend(backButton); scrubber.append(stepButton);
    for (const button of [backButton, stepButton]) button.classList.add("romb-transport-diamond");
    stepMinus.textContent = ""; stepPlus.textContent = "";
    for (const button of [play, byId("romb-reset"), backButton, stepButton]) {
      if (handset && button === byId("romb-reset")) continue;
      button.classList.add("romb-double-diamond");
      const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 36 36"); svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("aria-hidden", "true"); svg.classList.add("romb-diamond-outlines");
      const outlines = button === play ? ["18,1 35,18 18,35 1,18"]
        : ["18,1 35,18 18,35 1,18", "18,5 31,18 18,31 5,18"];
      for (const points of outlines) {
        const polygon = document.createElementNS(ns, "polygon");
        polygon.setAttribute("points", points); polygon.setAttribute("vector-effect", "non-scaling-stroke");
        const underlay = polygon.cloneNode(); underlay.classList.add("romb-outline-underlay");
        svg.append(underlay, polygon);
      }
      if (button !== byId("romb-reset")) {
        button.classList.add("romb-filled-arrow");
        const fill = document.createElementNS(ns, "polygon");
        fill.setAttribute("points", button === backButton || button === stepMinus ? "18,7 18,29 7,18" : "18,7 29,18 18,29");
        fill.setAttribute("class", "romb-arrow-fill"); svg.append(fill);
      }
      if (button === play) {
        const pause = document.createElementNS(ns, "path");
        pause.setAttribute("d", "M18 5 11.5 11.5 17 17Z M18 31 24.5 24.5 19 19Z");
        pause.setAttribute("class", "romb-pause-mark"); svg.append(pause);
      }
      button.prepend(svg);
    }
    const resetButton = byId("romb-reset");
    if (draftTwo && handset) {
      const icon = resetButton.querySelector('span[aria-hidden="true"]');
      if (icon) icon.textContent = "X";
    }
    resetButton.setAttribute("aria-label", "Сброс");
    resetButton.title = "Сброс";
    const loopButton = document.createElement("button");
    loopButton.type = "button";
    loopButton.id = "romb-adjacent-loop";
    loopButton.className = "romb-transport-diamond";
    loopButton.innerHTML = '<span aria-hidden="true"></span>';
    loopButton.addEventListener("click", toggleAdjacent);
    const manualButton = document.createElement("button");
    manualButton.type = "button";
    manualButton.id = "romb-adjacent-manual";
    manualButton.className = "romb-transport-diamond";
    manualButton.title = "Переключать два кадра вручную с выбранным шагом";
    manualButton.setAttribute("aria-label", manualButton.title);
    manualButton.innerHTML = '<span aria-hidden="true"></span>';
    manualButton.addEventListener("click", stepAdjacent);
    for (const button of [manualButton, loopButton]) {
      button.classList.add("romb-double-diamond");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 36 36"); svg.setAttribute("aria-hidden", "true");
      svg.classList.add("romb-diamond-outlines");
      svg.innerHTML = '<polygon class="romb-outline-underlay" points="18,1 35,18 18,35 1,18"/><polygon points="18,1 35,18 18,35 1,18"/>';
      button.prepend(svg);
    }
    const loopMenu = document.createElement("div");
    loopMenu.className = "romb-adjacent-menu";
    loopMenu.append(manualButton, loopButton);
    const footerSpeed = speed.closest(".romb-frame-speed");
    return {speedDecoration, frameDecoration, playSteps, playStepButtons, transport, playCell, loopMenu, footerSpeed};
  }

  function mountStrobe({root, byId, draftTwo, manual, auto, grouped=false, fieldId="romb-field"}) {
    const controls = document.createElement("div");
    controls.className = "romb-strobe-shortcuts";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Стробоскоп");

    function button(label, description, action) {
      const control = document.createElement("button");
      control.type = "button";
      control.className = "romb-transport-diamond";
      control.textContent = label;
      control.title = description;
      control.setAttribute("aria-label", description);
      control.setAttribute("aria-controls", fieldId);
      control.setAttribute("aria-pressed", "false");
      control.addEventListener("click", action);
      return control;
    }

    const strobeManualButton = button("ϟ", "Вручную сменить фазу выбранных каналов стробоскопа", manual);
    const strobeAutoButton = button("Авто", "Включить или выключить автоматический стробоскоп", auto);
    const channels = byId("romb-strobe-invert");
    const frequency = byId("romb-strobe-frequency");
    if (grouped) {
      const group = byId("romb-strobe-group");
      group.classList.add("romb-strobe-panel");
      for (const [control, text] of [[strobeManualButton, "Вручную"], [strobeAutoButton, "Авто"]]) {
        control.className = "gz-hx";
        const label = document.createElement("span");
        label.className = "gz-nm";
        label.textContent = text;
        control.replaceChildren(label);
      }
      channels.before(strobeManualButton, strobeAutoButton);
      frequency.classList.remove("romb-transport-diamond");
      frequency.classList.add("gz-hx");
      for (const label of frequency.querySelectorAll("label")) label.querySelector("input").title = label.title;
      return {controls:null, strobeManualButton, strobeAutoButton};
    }
    if (draftTwo) {
      controls.classList.add("romb-strobe-standard");
      frequency.classList.remove("romb-transport-diamond");

      strobeManualButton.className = "romb-strobe-divider romb-strobe-manual";
      frequency.querySelector(".romb-strobe-divider").remove();
      frequency.prepend(strobeManualButton);
      strobeAutoButton.classList.add("romb-strobe-auto");

      channels.className = "romb-strobe-options";
      channels.setAttribute("aria-label", "Каналы и автоматический режим стробоскопа");
      channels.hidden = true;
      for (const control of channels.children) control.className = "romb-transport-diamond";
      channels.append(strobeAutoButton);
      for (const control of [strobeManualButton, ...channels.children]) {
        const outline = document.createElement("span");
        outline.className = "romb-strobe-inner-outline";
        outline.setAttribute("aria-hidden", "true");
        control.append(outline);
      }
      frequency.append(channels);
      controls.append(frequency);

      function showOptions(open) {
        channels.hidden = !open;
        strobeManualButton.setAttribute("aria-expanded", String(open));
      }
      strobeManualButton.title = "Вручную сменить фазу и открыть ЧБ, Цвет и Авто";
      strobeManualButton.setAttribute("aria-label", strobeManualButton.title);
      strobeManualButton.setAttribute("aria-controls", `${fieldId} ${channels.id}`);
      showOptions(false);
      strobeManualButton.addEventListener("click", () => showOptions(true));
      root.addEventListener("pointerdown", event => {
        if (!channels.hidden && !frequency.contains(event.target)) showOptions(false);
      }, {capture:true, passive:true});
      frequency.addEventListener("keydown", event => {
        if (event.key !== "Escape" || channels.hidden) return;
        event.preventDefault();
        event.stopPropagation();
        showOptions(false);
        strobeManualButton.focus({preventScroll:true});
      });
    } else {
      strobeAutoButton.classList.add("romb-strobe-auto");
      channels.className = "romb-strobe-channels";
      for (const control of channels.children) control.className = "romb-transport-diamond";
      const automatic = document.createElement("div");
      automatic.className = "romb-strobe-auto-block";
      automatic.append(frequency, channels, strobeAutoButton);
      controls.append(strobeManualButton, automatic);
    }
    byId("romb-strobe-group").remove();
    return {controls, strobeManualButton, strobeAutoButton};
  }

  function mountBrand({host, byId, draftTwo, branded, controls, mountStrobeShortcuts,
                       onAnchor, onFrameGuide, getFrames, syncFrameSlider, fieldBoard, frameToolsMedia}) {
    const {transport,playCell,loopMenu,footerSpeed}=controls;
    const frameControl=byId("romb-frame-control"), frameSlider=byId("romb-frame-slider");
    const frameLabel=byId("romb-frame"), speed=byId("romb-speed"), play=byId("romb-play");
    const stepButton=byId("romb-step"), backButton=byId("romb-step-back");
    const stepSize=byId("romb-step-size"), stepMinus=byId("romb-step-minus"), stepPlus=byId("romb-step-plus");
    let updateBrandFramePresentation, scrubPreview = null;
    const footer = document.createElement("div");
    footer.id = "romb-hub-watermark";
    footer.className = "romb-shared-transport";
    footer.classList.toggle("romb-standalone-transport", branded);
    footer.setAttribute("role", "group");
    footer.setAttribute("aria-label", "Кадры и воспроизведение");
    byId("romb-speed-caption").textContent = "Скорость";
    speed.setAttribute("aria-label", "Скорость воспроизведения");
    const hubPlayer = host.classList.contains("romb-hub-player");
    const serpBrand = draftTwo && (hubPlayer || document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)"));
    function brandArrow(name, direction, action, step) {
      const button = document.createElement("button"), label = document.createElement("span");
      button.type = "button";
      button.className = "romb-brand-label";
      button.dataset.direction = direction;
      button.title = action;
      button.setAttribute("aria-label", name + " — " + action.toLowerCase());
      if (serpBrand) {
        // At 16 ppem the Serp baseline
        // is 14 and the two remaining rows hold the descenders of р and у.
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        const text = document.createElementNS(ns, "text");
        const width = direction === "back" ? 108 : 146;
        // With baseline 14, the Serp name spans y=0…16 and the domain
        // spans −1…14. Centre the ink of each in its own 16-unit view.
        const top = direction === "forward" ? -1.5 : 0;
        svg.setAttribute("viewBox", "0 " + top + " " + width + " 16");
        svg.setAttribute("width", width);
        svg.setAttribute("height", 16);
        text.setAttribute("y", 14);
        text.textContent = name;
        svg.append(text);
        label.className = "romb-serp-brand";
        label.style.width = (width * 20 / 16) + "px";
        label.append(svg);
      } else window.ZerkaliusWatermark.mountPixelBrand(label, name);
      label.setAttribute("aria-hidden", "true");
      button.append(label);
      button.addEventListener("click", step);
      return button;
    }
    const brandName = brandArrow("Зеркалиус", "back", "Шаг назад", () => backButton.click());
    const brandDomain = brandArrow("1001100.online", "forward", "Шаг вперёд", () => stepButton.click());
    const brandAnchor = document.createElement("div"), brandRight = document.createElement("div");
    const brandLeft = document.createElement("div");
    brandLeft.id = "romb-hub-brand-left";
    brandAnchor.id = "romb-hub-brand-anchor";
    brandRight.id = "romb-hub-brand-right";
    const stepCounter = stepSize.closest(".romb-step-count");
    if (draftTwo) {
      stepCounter.classList.add("romb-diamond-count");
      const diamond = document.createElement("label");
      diamond.htmlFor = stepSize.id;
      diamond.title = stepSize.title;
      stepCounter.prepend(diamond);
      stepMinus.textContent = "−";
      stepPlus.textContent = "+";
      stepMinus.title = stepMinus.getAttribute("aria-label");
      stepPlus.title = stepPlus.getAttribute("aria-label");
    }
    brandRight.append(brandDomain, stepCounter, footerSpeed);
    const handset = byId("romb-handset");
    // The Hub keeps the compact frame guide and the left reset button. Only the
    // touch sizing changes when the screen becomes narrow.
    const hubMobile = hubPlayer &&
      matchMedia("(max-width:900px), (max-width:1024px) and (max-height:640px) and (pointer:coarse)");
    const compact = !!handset || !!hubMobile;
    if (hubMobile) {
      const syncLayout = () => {
        host.classList.toggle("romb-draft-mobile", hubMobile.matches);
      };
      syncLayout();
      hubMobile.addEventListener("change", syncLayout);
    }
    footer.classList.toggle("romb-compact-transport", compact);
    if (handset) {
      // Keep the two frame controls accessible without a hover menu on the transport.
      loopMenu.className = "gz-hx gz-pair gz-split romb-step-pair";
      loopMenu.setAttribute("role","group");
      loopMenu.setAttribute("aria-label","Переключение двух кадров");
      for (const [i,button] of [...loopMenu.children].entries()) {
        button.className = "gz-half gz-h"+i;
        const label = document.createElement("span");
        label.className = "gz-nm";
        label.dataset.userLabel = "";
        label.textContent = i ? "Туда-сюда" : "2 кадра";
        button.replaceChildren(label);
      }
      handset.append(loopMenu);
    } else if (!host.classList.contains("romb-hub-player")) brandRight.append(loopMenu);
    (handset || host.classList.contains("romb-hub-player") ? brandLeft : brandRight).append(byId("romb-reset"));
    brandRight.append(frameLabel);
    if (branded) {
      const shortcuts = mountStrobeShortcuts();
      if (shortcuts) brandLeft.append(shortcuts);
      else footer.classList.add("romb-flat-transport");
    }
    brandLeft.append(frameControl, brandName);
    brandAnchor.append(brandLeft, playCell, brandRight);
    // Reuse both live buttons so playback, disabled states and keyboard
    // activation still have one owner when the phone rotates.
    const passSlot=stepCounter.querySelector(".romb-pass-slot");
    if (handset && passSlot && frameToolsMedia) {
      const [manual,loop]=loopMenu.children;
      const title=loop.firstElementChild;
      const syncTools=()=>{
        const mobile=frameToolsMedia.matches;
        if (mobile===brandAnchor.hasAttribute("data-frame-tools")) return;
        brandAnchor.toggleAttribute("data-frame-tools",mobile);
        if (mobile) {
          loopMenu.className="romb-step-pair";
          manual.className="gz-hx";
          loop.className="romb-frame-alternate";
          loop.innerHTML='<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M10 15H25L21 11 M26 21H11L15 25"/></svg>';
          brandAnchor.append(loop,passSlot);
        } else {
          loopMenu.className="gz-hx gz-pair gz-split romb-step-pair";
          manual.className="gz-half gz-h0";
          loop.className="gz-half gz-h1";
          loop.replaceChildren(title);
          loopMenu.append(loop);
          stepCounter.append(passSlot);
        }
      };
      syncTools();
      frameToolsMedia.addEventListener("change",syncTools);
    }
    onAnchor?.(brandAnchor);
    frameControl.querySelector(".romb-run-steps").remove();
    transport.remove();
    footer.append(brandAnchor);
    host.append(footer);
    if (branded) {
      // Keep the complete control tree: cycle marks and library markers retain their owning references.
      frameControl.classList.add("romb-brand-frame-scrubber");
      brandAnchor.append(frameControl);
      const marker = document.createElement("span");
      marker.id = "romb-brand-frame-marker";
      marker.setAttribute("aria-hidden", "true");
      brandAnchor.append(marker);
      const actualMarker = document.createElement("span");
      actualMarker.id = "romb-brand-actual-frame-marker";
      actualMarker.setAttribute("aria-hidden", "true");
      actualMarker.style.pointerEvents = "none";
      actualMarker.hidden = true;
      brandAnchor.append(actualMarker);
      const targetFrame = document.createElement("output");
      targetFrame.id = "romb-brand-target-frame";
      targetFrame.className = "romb-brand-frame-value";
      targetFrame.setAttribute("aria-label", "Намеченный кадр");
      targetFrame.setAttribute("aria-live", "off");
      const actualFrame = document.createElement("output");
      actualFrame.id = "romb-brand-actual-frame";
      actualFrame.className = "romb-brand-frame-value";
      actualFrame.setAttribute("aria-label", "Рассчитанный кадр");
      actualFrame.setAttribute("aria-live", "off");
      actualFrame.hidden = true;
      // Keep both counters mounted while the marker moves.
      const targetText = targetFrame.appendChild(document.createElement("span")).appendChild(document.createTextNode(""));
      const actualText = actualFrame.appendChild(document.createElement("span")).appendChild(document.createTextNode(""));
      const grip = draftTwo ? document.createElement("i") : null;
      if (grip) {
        grip.id = "romb-brand-frame-grip";
        grip.setAttribute("aria-hidden", "true");
        grip.hidden = frameSlider.disabled;
        targetFrame.append(grip);
        // The number owns its whole strip. Elsewhere, a tap still activates
        // the underlying control until horizontal motion starts.
        const surface = handset || hubMobile ? brandAnchor : targetFrame;
        let drag, skipClick = false;
        function engageFrame() {
          drag.active = true;
          frameControl.toggleAttribute("data-scrubbing",true);
          brandAnchor.toggleAttribute("data-frame-drag",true);
          frameSlider.focus({preventScroll:true});
        }
        surface.addEventListener("pointerdown", event => {
          if (event.button || !event.isPrimary || drag) return;
          skipClick = false;
          const source = event.target.closest("#romb-brand-target-frame, .romb-brand-label, #romb-play, #romb-hub-play-diamond button, .romb-wave-row-steps button, #romb-frame-control");
          if (!source || (!compact && source !== targetFrame) || frameSlider.disabled) return;
          const travel = frameSlider.clientWidth - hubSliderThumbWidth;
          const min = Number(frameSlider.min), max = Number(frameSlider.max);
          if (travel <= 0 || min >= max) return;
          const value = frameSlider.valueAsNumber;
          drag = {id:event.pointerId, source, x:event.clientX, value, min, max, travel,
            origin:frameControl.offsetLeft + hubSliderThumbHalf, scale:(max-min)/travel,
            active:false};
          source.setPointerCapture(event.pointerId);
          if (source === targetFrame) {
            event.preventDefault();
            engageFrame();
          }
        });
        const moveFrame = event => {
          if (event.pointerId !== drag?.id || frameSlider.disabled) return;
          const dx = event.clientX - drag.x;
          if (!drag.active) {
            if (Math.abs(dx) < (event.pointerType === "touch" ? 10 : 4)) return;
            engageFrame();
          }
          // Only the two markers move until release. An input event would
          // rebuild the field, even for a position the pointer just crossed.
          const {origin,min,max,scale,travel,value} = drag;
          const x = origin + clamp((value-min)/scale + dx,0,travel);
          const target = clamp(Math.round(value + dx*scale),min,max);
          const {actual} = getFrames();
          scrubPreview = {x,target};
          updateBrandFramePresentation(x,origin + clamp((actual-min)/scale,0,travel),{actual,target});
        };
        surface.addEventListener("pointermove", moveFrame);
        const finishDrag = event => {
          if (event.pointerId !== drag?.id) return;
          if (event.type === "lostpointercapture" && event.target !== drag.source) return;
          if (event.type === "pointerup") moveFrame(event);
          if (event.type === "pointercancel") scrubPreview = null;
          skipClick = drag.active;
          const target = scrubPreview?.target ?? drag.value;
          const changed = target !== drag.value;
          scrubPreview = null;
          drag = null;
          frameControl.removeAttribute("data-scrubbing");
          brandAnchor.removeAttribute("data-frame-drag");
          if (skipClick) {
            if (changed && !frameSlider.disabled) {
              frameSlider.valueAsNumber = target;
              frameSlider.dispatchEvent(new Event("input",{bubbles:true}));
            }
            syncFrameSlider();
            frameSlider.dispatchEvent(new Event("change",{bubbles:true}));
          }
        };
        // Commit on release even if the browser never reports capture loss.
        for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
          surface.addEventListener(type, finishDrag);
        }
        if (surface === brandAnchor) surface.addEventListener("click", event => {
          if (!compact || !event.detail) return;
          if (!skipClick && !targetFrame.contains(event.target)) return;
          skipClick = false;
          event.preventDefault();
          event.stopImmediatePropagation();
        },true);
      }
      brandAnchor.append(targetFrame, actualFrame);
      const ns = "http://www.w3.org/2000/svg";
      const textMasks = serpBrand ? [] : [brandName, brandDomain].map((button, index) => {
        const svg = button.querySelector("svg"), glyphs = svg?.querySelector("path, text");
        if (!svg || !glyphs) return null;
        const box = svg.viewBox.baseVal;
        const defs = document.createElementNS(ns, "defs"), mask = document.createElementNS(ns, "mask");
        const base = document.createElementNS(ns, "rect"), diamond = document.createElementNS(ns, "polygon");
        mask.id = "romb-brand-frame-text-mask-" + index;
        mask.setAttribute("maskUnits", "userSpaceOnUse");
        mask.setAttribute("x", box.x); mask.setAttribute("y", box.y);
        mask.setAttribute("width", box.width); mask.setAttribute("height", box.height);
        mask.style.maskType = "luminance";
        base.setAttribute("x", box.x); base.setAttribute("y", box.y);
        base.setAttribute("width", box.width); base.setAttribute("height", box.height);
        base.setAttribute("fill", "white");
        diamond.setAttribute("fill", "black"); diamond.setAttribute("fill-opacity", ".75");
        mask.append(base, diamond); defs.append(mask); svg.append(defs);
        glyphs.setAttribute("mask", "url(#" + mask.id + ")");
        return {svg, diamond, box, geometry:null};
      }).filter(Boolean);
      let playBounds;
      // The lower field edge and the anchor are in viewport coordinates.
      // Keep the tip fixed at its original position, independent of stem length.
      const fieldGuide = serpBrand && compact && fieldBoard && onFrameGuide;
      // The right slope belongs to the end of the scale, not the moving thumb.
      const panel = fieldGuide && !hubPlayer ? document.createElementNS(ns, "svg") : null;
      const playEdges = panel && document.createElementNS(ns, "path");
      const speedFace = panel && document.createElementNS(ns,"path");
      const ticks = panel && document.createElementNS(ns,"path");
      if (panel) {
        // The reset label is fixed. Only the frame counter follows the thumb.
        const resetIcon = byId("romb-reset").querySelector('span[aria-hidden="true"]');
        if (resetIcon) resetIcon.textContent = "0";
        panel.classList.add("romb-player-backing");
        panel.setAttribute("aria-hidden", "true");
        playEdges.classList.add("romb-play-extension");
        speedFace.setAttribute("fill","#0b201d");
        speedFace.setAttribute("stroke","none");
        ticks.setAttribute("stroke","#80b9a5");
        ticks.setAttribute("stroke-width","1");
        panel.append(document.createElementNS(ns, "path"), speedFace, ticks, playEdges);
        brandAnchor.prepend(panel);
      }
      let fieldBottom = null;
      function positionFrameGuide() {
        if (!playBounds) return;
        // Work in anchor coordinates. In the draft, the line runs from the
        // field edge (at least the upper vertex) to the frame track.
        const tip = hubPlayer ? playBounds.playTop : playBounds.bottom - playBounds.labelHeight / 2;
        const panelTop = playBounds.playTop - playBounds.height;
        const top = hubPlayer ? (fieldBottom == null ? tip : Math.min(tip,Math.max(0,fieldBottom)+1-playBounds.originY))
          : fieldBottom > 0 ? Math.min(panelTop,fieldBottom-playBounds.originY) : panelTop;
        // Shorten only the visible guide above the strip. Keep the grab zone.
        const base=hubPlayer ? tip : playBounds.playTop;
        const lineTop=base-Math.round(Math.max(0,base-top)/4);
        marker.style.top = lineTop + "px";
        marker.style.height = Math.max(0,tip-lineTop) + "px";
        if (hubPlayer) return;
        // Align the target's bottom with the same horizontal edge as the backing.
        // The dotted guide can grow independently when the field moves.
        brandAnchor.style.setProperty("--frame-line-y", playBounds.playTop - playBounds.bottom + "px");
        // Keep the grab area anchored at the bottom even when the digits move.
        const labelTop = playBounds.bottom - playBounds.labelHeight;
        grip.style.top = Math.min(0, top - labelTop) + "px";
      }
      if (fieldGuide) {
        if (!hubPlayer) marker.style.translate = "none";
        onFrameGuide((bottom, edges = "") => {
          if (playEdges && playEdges.getAttribute("d") !== edges) playEdges.setAttribute("d", edges);
          if (bottom === fieldBottom) return;
          fieldBottom = bottom;
          positionFrameGuide();
        });
      }
      function frameMarkerHeight(x) {
        if (compact) return playBounds.labelHeight;
        if (draftTwo) {
          // Lift the pointer continuously over the central Play diamond.
          const distance = Math.abs(x-(playBounds.left+playBounds.right)/2);
          return Math.max(playBounds.height / 2, playBounds.height - distance);
        }
        const overPlay = x + 1 > playBounds.left && x - 1 < playBounds.right;
        return playBounds.height * (overPlay ? 2 : 1);
      }
      function pointerBase(top) {
        return compact ? playBounds.bottom : top - (draftTwo ? 0 : 3);
      }
      let lastShownFrame, movingLeft = false;
      updateBrandFramePresentation = (x, actualX = x, {actual,target} = getFrames()) => {
        if (scrubPreview) ({x,target} = scrubPreview);
        const targetValue = formatter.format(target ?? actual), actualValue = formatter.format(actual);
        if (targetText.data !== targetValue) targetText.data = targetValue;
        if (actualText.data !== actualValue) actualText.data = actualValue;
        actualMarker.hidden = target === null || target === actual;
        actualFrame.hidden = actualMarker.hidden;
        if (!playBounds) return;
        // Dock the visible zero tip at Reset without changing the slider's range.
        if (panel) {
          const atZero=(target ?? actual)===0 && playBounds.resetX!=null;
          brandAnchor.toggleAttribute("data-at-zero",atZero);
          if (atZero) x=playBounds.resetX;
        }
        if (serpBrand) {
          // In Draft 2 only the frame track and the grip use this coordinate.
          // Inheriting it from the whole player restyles every button per frame.
          (hubPlayer ? brandAnchor : frameControl).style.setProperty("--hub-target-x",x+"px");
          if (!hubPlayer) grip.style.setProperty("--hub-target-x",x+"px");
        }
        if (hubPlayer) {
          // Only the calculated tip travels. Both readouts stay at the destination.
          brandAnchor.style.setProperty("--hub-actual-x",(actualFrame.hidden ? x : actualX)+"px");
          targetFrame.toggleAttribute("data-lower-label",!actualFrame.hidden && x<actualX);
          actualFrame.toggleAttribute("data-lower-label",!actualFrame.hidden && actualX<x);
        }
        if (panel) {
          // Follow the slider, not the replay from an earlier checkpoint.
          // Hold the last direction while the destination stays put.
          const shown = target ?? actual;
          targetFrame.toggleAttribute("data-zero", shown === 0);
          const from = lastShownFrame ?? actual;
          if (shown !== from) movingLeft = shown < from;
          lastShownFrame = shown;
          brandAnchor.toggleAttribute("data-frame-left", movingLeft);
        } else if (draftTwo) {
          // Both positions already include the half-thumb inset and share the anchor origin.
          frameControl.style.setProperty("--frame-gap-width", (actualMarker.hidden ? 0 : Math.abs(x-actualX)) + "px");
          if (!actualMarker.hidden) {
            frameControl.style.setProperty("--frame-gap-left", Math.min(x,actualX) - playBounds.trackLeft + "px");
            frameControl.style.setProperty("--frame-gap-direction", actualX < x ? "90deg" : "270deg");
          }
        }
        const height = frameMarkerHeight(x);
        const markerTop = playBounds.bottom - height, y = markerTop + height / 2;
        if (panel) x=Math.round(x);
        marker.style.left = x - (fieldGuide ? 2 : 1) + "px";
        if (!fieldGuide) {
          marker.style.top = (compact ? markerTop - height : markerTop) + "px";
          marker.style.height = height + "px";
        }
        const actualHeight = frameMarkerHeight(actualX);
        const actualTop = playBounds.bottom - actualHeight;
        const onGuide = compact && draftTwo;
        const targetBase = pointerBase(markerTop), actualBase = pointerBase(actualTop);
        const labelSpacing = draftTwo ? playBounds.labelHeight + 2 : 18;
        let labelLift = 0;
        if (!onGuide && !actualFrame.hidden && Math.abs(actualBase - targetBase) < labelSpacing) {
          const minDistance = draftTwo ? (actualFrame.offsetWidth + targetFrame.offsetWidth) / 2
            : (actualValue.length + targetValue.length) * 4 + 12;
          // Keep the grabbed triangle on its baseline. Only the computed frame moves up.
          if (Math.abs(actualX - x) < minDistance) labelLift = labelSpacing;
        }
        actualMarker.style.left = actualX - 1 + "px";
        actualMarker.style.top = (compact ? actualTop - actualHeight : actualTop) - labelLift + "px";
        actualMarker.style.height = actualHeight + (compact ? 0 : labelLift) + "px";
        targetFrame.style.left = x + "px";
        if (!hubPlayer) targetFrame.style.top = targetBase + "px";
        // Both labels share the destination. The progress marker stays at actualX.
        actualFrame.style.left = (hubPlayer || (onGuide && serpBrand) ? x : actualX) + "px";
        if (!hubPlayer) actualFrame.style.top = onGuide ? "var(--panel-guide)" : actualBase - labelLift + "px";
        if (draftTwo) {
          if (!compact) targetFrame.style.setProperty("--romb-stem-height", height + "px");
        } else {
          frameControl.style.setProperty("--brand-thumb-height", height + 8 + "px");
          frameControl.style.setProperty("--brand-thumb-margin", markerTop - playBounds.trackTop - 4 + "px");
          frameControl.style.setProperty("--brand-thumb-shift", y - playBounds.trackCenter + "px");
        }
        const radius = height / 2;
        for (const {diamond, box, geometry} of textMasks) {
          if (!geometry) continue;
          const {left, top, sx, sy} = geometry;
          diamond.setAttribute("points", [[x,y-radius],[x+radius,y],[x,y+radius],[x-radius,y]]
            .map(([px,py]) => (box.x + (px-left)*sx) + "," + (box.y + (py-top)*sy)).join(" "));
        }
      };
      const positionBrandScrubber = () => {
        const name = brandName.getBoundingClientRect(), domain = brandDomain.getBoundingClientRect();
        const anchor = brandAnchor.getBoundingClientRect(), playRect = playCell.getBoundingClientRect();
        const start = Math.min(name.left, domain.left), top = Math.min(name.top, domain.top, playRect.top);
        if (!name.width || !domain.width) return;
        const button=play.getBoundingClientRect();
        let resetX;
        if (draftTwo && fieldBoard) {
          // Reserve space for the play diamond even above the filled strip.
          const controlsTop = panel ? Math.min(anchor.top,button.top-button.height) : anchor.top;
          const clearance = Math.max(42, Math.ceil(innerHeight - controlsTop) + 6);
          const value = clearance + "px";
          if (fieldBoard.style.getPropertyValue("--romb-bottom-space") !== value)
            fieldBoard.style.setProperty("--romb-bottom-space", value);
        }
        frameControl.style.left = start - anchor.left + "px";
        frameControl.style.top = top - anchor.top + "px";
        // Align the thumb centre with the leading corner of Step on the desktop strip.
        const stepRect = panel && draftTwo ? stepCounter.getBoundingClientRect() : null;
        const end = stepRect?.width && stepRect.left >= Math.max(playRect.right, domain.right)
          ? stepRect.left + hubSliderThumbHalf : Math.max(name.right, domain.right);
        frameControl.style.width = end - start + "px";
        if (brandAnchor.hasAttribute("data-frame-tools")) {
          const origin=anchor.left+brandAnchor.clientLeft;
          brandAnchor.style.setProperty("--frame-tool-start",start-origin+"px");
          brandAnchor.style.setProperty("--frame-tool-end",end-origin+"px");
        }
        frameControl.style.height = Math.max(name.bottom, domain.bottom, playRect.bottom) - top + "px";
        // The mobile anchor has a border and the labels can be taller than Play.
        if (serpBrand) {
          // Keep the large diamond centred on the measured footer cell, including mobile borders.
          brandAnchor.style.setProperty("--hub-strip-depth",button.height+"px");
          brandAnchor.style.setProperty("--hub-play-left",button.left-anchor.left-brandAnchor.clientLeft+"px");
          brandAnchor.style.setProperty("--hub-play-width",button.width+"px");
          brandAnchor.style.setProperty("--draft-play-top",button.top-anchor.top-brandAnchor.clientTop+"px");
        }
        const guideY = button.top + button.height / 2;
        frameControl.style.setProperty("--brand-guide-y", (guideY-frameControl.getBoundingClientRect().top)+"px");
        if (compact && draftTwo) {
          // On wide screens the two wings extend beyond the fixed centre anchor.
          const left = brandLeft.getBoundingClientRect(), right = brandRight.getBoundingClientRect();
          brandAnchor.style.setProperty("--panel-guide", (guideY-anchor.top-brandAnchor.clientTop)+"px");
          brandAnchor.style.setProperty("--panel-left", (left.width ? Math.min(0,left.left-anchor.left) : 0)+"px");
          brandAnchor.style.setProperty("--panel-right", (right.width ? Math.min(0,anchor.right-right.right) : 0)+"px");
          if (serpBrand) {
            // Measure the track here, never on pointermove. On phones both
            // wings use display:contents, so use the controls themselves.
            const reset=byId("romb-reset").getBoundingClientRect();
            const track=speed.parentElement.getBoundingClientRect();
            if (hubPlayer) {
              // On narrow layouts Step sits before the track. Keep its controls clear.
              const step=stepCounter.getBoundingClientRect();
              const stepOnRight=step.width && step.left>=playRect.right;
              const origin=anchor.left+brandAnchor.clientLeft;
              const from=stepOnRight && reset.width ? reset.left+reset.width/2 : start;
              const to=stepOnRight ? step.left+step.width/2 : Math.max(name.right,domain.right);
              brandAnchor.style.setProperty("--hub-play-height",button.height+"px");
              brandAnchor.style.setProperty("--hub-fill-left",from-origin+"px");
              brandAnchor.style.setProperty("--hub-fill-width",to-from+"px");
              brandAnchor.style.setProperty("--hub-fill-start-inset",stepOnRight ? reset.width/2+"px" : "0px");
              brandAnchor.style.setProperty("--hub-fill-end-inset",stepOnRight ? step.width/2+"px" : "0px");
            }
            brandAnchor.toggleAttribute("data-panel-ends",!!(reset.width && track.width));
            if (reset.width && track.width) {
              const left=reset.left-anchor.left-brandAnchor.clientLeft;
              if (panel) {
                playEdges.setAttribute("transform", `translate(${-anchor.left-brandAnchor.clientLeft} ${-anchor.top-brandAnchor.clientTop})`);
                // One closed shape fills and outlines only the lower strip.
                const from=left+reset.width/2;
                const trackX=track.left-anchor.left-brandAnchor.clientLeft;
                const to=trackX+sliderThumbX(track.width,100);
                // Fill between the two end tips, not the edges of the slider hit area.
                frameControl.style.setProperty("--frame-fill-start",from+"px");
                resetX=from;
                const right=to+reset.width/2;
                const y=button.top-anchor.top-brandAnchor.clientTop, bottom=y+button.height;
                const edge=Math.max(bottom,innerHeight-anchor.top-brandAnchor.clientTop);
                const first=trackX+sliderThumbX(track.width,0);
                ticks.setAttribute("d",Array.from({length:intervals+1},(_,i)=>
                  `M${first+(to-first)*i/intervals} ${y+1}v${i%3?2:4}`).join(" "));
                // The black backing runs to the top of Step. Keep the gap before П.
                const ox=anchor.left+brandAnchor.clientLeft;
                const step=stepCounter.querySelector("label")?.getBoundingClientRect();
                const tips=[step,byId("romb-pass-diamond")?.getBoundingClientRect()]
                  .filter(r=>r?.width && r.left-ox>=from && r.right-ox<=to &&
                    Math.abs(r.top-button.top)<2);
                let rim="",previousRight;
                for(const r of tips){
                  if(r===step) rim+=" H"+(r.left-ox+r.width/2);
                  else if(previousRight==null || Math.abs(previousRight-r.left)>1)
                    rim+=" V"+y+" H"+(r.left-ox)+" v"+(r.height/2);
                  if(r!==step) rim+=" L"+(r.left-ox+r.width/2)+" "+y;
                  rim+=" L"+(r.right-ox)+" "+(y+r.height/2);
                  previousRight=r.right;
                }
                const last=tips[tips.length-1];
                // Cut both backing layers to the same slope from the right-hand
                // tip of П to the first tick. The speed and frame hit areas stay put.
                const shoulder=last && first>last.right-ox;
                const corner=shoulder ? " L"+(last.right-ox)+" "+(y+last.height/2) : "";
                if(rim)rim+=shoulder ? " L"+first+" "+y : " V"+y;
                speedFace.setAttribute("d",`M${first} ${y+.5} H${to} L${right-.5} ${bottom} H${first-reset.width/2}${corner} Z`);
                panel.firstElementChild.setAttribute("d",
                  "M"+left+" "+edge+" V"+bottom+" L"+from+" "+y+rim+" H"+to+" L"+right+" "+bottom+" V"+edge+" Z");
              } else {
                brandAnchor.style.setProperty("--reset-start", left+"px");
                brandAnchor.style.setProperty("--reset-half", reset.width/2+"px");
                brandAnchor.style.setProperty("--speed-origin-right", (anchor.right-track.left-brandAnchor.clientLeft)+"px");
              }
            }
          }
          if (serpBrand) brandAnchor.style.setProperty("--strip-height", button.height / 2 + "px");
        }
        playBounds = {resetX,playTop:button.top-anchor.top-brandAnchor.clientTop,
          originY:anchor.top+brandAnchor.clientTop,
          trackLeft:frameControl.offsetLeft, left:playRect.left-anchor.left, right:playRect.right-anchor.left,
          bottom:playRect.bottom-anchor.top, height:playRect.height, labelHeight:targetFrame.offsetHeight, trackTop:top-anchor.top,
          trackCenter:(top+Math.max(name.bottom, domain.bottom, playRect.bottom))/2-anchor.top};
        if (panel) {
          frameControl.style.setProperty("--frame-origin",playBounds.trackLeft+"px");
        }
        if (fieldGuide) positionFrameGuide();
        frameControl.style.setProperty("--brand-track-height", playRect.height + "px");
        for (const entry of textMasks) {
          const rect = entry.svg.getBoundingClientRect();
          entry.geometry = rect.width && rect.height ? {left:rect.left-anchor.left, top:rect.top-anchor.top,
            sx:entry.box.width/rect.width, sy:entry.box.height/rect.height} : null;
        }
        syncFrameSlider();
      };
      const brandResize = new ResizeObserver(positionBrandScrubber);
      for (const element of [brandName, brandDomain, brandAnchor, play]) brandResize.observe(element);
      if (serpBrand) brandResize.observe(speed.parentElement);
      if (hubPlayer || panel) {
        brandResize.observe(byId("romb-reset"));
        brandResize.observe(stepCounter);
      }
      if (handset && draftTwo) for (const wing of [brandLeft, brandRight]) brandResize.observe(wing);
      window.addEventListener("resize", positionBrandScrubber);
      document.addEventListener("fullscreenchange", positionBrandScrubber);
      requestAnimationFrame(positionBrandScrubber);
    }
    return updateBrandFramePresentation;
  }

  function delayAt(speedStep) {
    const position = speedStep / 50 - 1;
    // Keep existing slider settings; the extra 16 positions count down to zero.
    return speedStep > 100 ? Math.max(0, 16 - (speedStep - 100))
      : Math.round(115 * (position <= 0 ? 16 ** -position : (16 / 115) ** position));
  }

  return {delayAt,nextSpeed:step=>speedStops.find(value=>value>step)??(step===116?117:0),speedPosition,hubSliderThumbWidth,hubSliderThumbHalf,sliderThumbX,syncSliderOutline,
          mountControls,mountStrobe,mountBrand,mountStepEditor,bindSpeed};
})();
