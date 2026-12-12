/* Ромбовый Маятник v0.304 */
(() => {
  "use strict";

  const root = document.getElementById("rhomb-pendulum");
  const draftTwo = document.documentElement.classList.contains("romb-draft-two");
  const watermark = window.ZerkaliusWatermark;
  let watermarkHidden = false;

  function hideWatermark(hidden = true) {
    watermarkHidden = hidden;
    root.classList.toggle("romb-watermark-hidden", hidden);
  }
  const byId = id => root.querySelector("#" + id);
  const canvas = byId("romb-field");
  const fieldBoard = byId("romb-board");
  const turnFieldButton = draftTwo ? byId("romb-turn-field") : null;
  const fieldAngleLabel = turnFieldButton?.querySelector("[data-field-angle]");
  let fieldQuarterTurns = 0;
  const fieldBackgroundButtons = byId("romb-field-background").querySelectorAll("[data-romb-background]");
  const fieldStage = byId("romb-field-stage");
  const fieldAxis = draftTwo ? byId("romb-field-axis") : null;
  const fieldAxisPaths = fieldAxis?.querySelectorAll("path");
  const fieldAxisAButton = fieldAxis ? byId("romb-field-axis-a") : null;
  let showFieldAxisA = false;
  let fieldAxisAOffset = null;
  const vertexMeasures = draftTwo ? byId("romb-vertex-measures") : null;
  const vertexRulers = vertexMeasures?.querySelectorAll("g");
  const diagonalRulerTemplate = vertexRulers?.[0]?.cloneNode(true);
  const diagonalRulers = [];
  const vertexReadout = draftTwo ? byId("romb-vertex-readout") : null;
  const vertexGapTitle = vertexReadout?.querySelector("#romb-vertex-gap-title");
  const measureTip = draftTwo ? byId("romb-measure-tip") : null;
  let measuredVertexBounds = null;
  let previousVertexBounds = [];
  let measuredFrameDiagonals = [];
  let constructionWidthCache = null;
  const fieldActions = draftTwo ? byId("romb-field-actions") : null;
  const fieldActionButtons = fieldActions?.querySelectorAll("button") ?? [];
  const fieldWidthRuler = fieldActions?.querySelector("#romb-field-width");
  const fieldHeightRuler = fieldActions?.querySelector("#romb-field-height");
  const dimensionLines = new Map();
  let fieldDimensions, measurePointer, highlightedMeasure;
  let draftZoomBounds, playSteps;
  const playStepButtons = [];
  const assemblyGroup = byId("romb-assembly-group");
  const fourPendulums = window.MayatnikFourPendulums;
  const assemblyButtons = [["sides", byId("romb-assembly-sides")], ["square", byId("romb-assembly-square")],
    ["center", byId("romb-assembly-center")], ["four", byId("romb-assembly-four")]];
  const assemblyNames = {sides:"СтороныЧерёд", square:"РомбоКвадрат", center:"Центр", four:"Маятник"};
  const assemblyOnlyButton = byId("romb-assembly-only");
  const sideLayoutPicker = byId("romb-assembly-side-layout-picker");
  const sideLayoutSummary = sideLayoutPicker?.querySelector("summary");
  const sideTileButtons = [...(sideLayoutPicker?.querySelectorAll(".romb-side-tile") ?? [])];
  const sideLayouts = ["column", "diagonal-left", "diagonal-right", "diamond"];
  const sideWorkbench = byId("romb-side-workbench"), sideEditorPanel = byId("romb-free-sides");
  const sideColors = ["#86efff", "#ffd38c", "#c8afff", "#ff9ea0"];
  const sideLabels = ["левой половины первого ромба", "правой половины первого ромба",
    "левой половины второго ромба", "правой половины второго ромба"];
  const sideChoices = [];
  let sideEditor, freeSideBlend = "xor";
  const defaultSideTileOrder = [0, 2, 3, 1];
  const centerOptions = byId("romb-assembly-center-options");
  const centerExtendButton = byId("romb-center-extend");
  const centerLevelInput = byId("romb-center-level");
  const centerCornersButton = byId("romb-center-corners");
  const centerSeamsButton = byId("romb-center-seams");
  const centerFramesButton = byId("romb-center-frames");
  const maxCenterLevel = 8;
  const centerPositions = [
    ["center", "Центръ", [[-1, 0], [1, 0], [0, 1]]],
    ["top", "Верхъ", [[-1, 0], [0, -1], [1, 0]]],
    ["left", "Лево", [[-1, 0], [0, 1], [-1, 2]]],
    ["right", "Право", [[1, 0], [1, 2], [0, 1]]],
    ["bottom", "Низъ", [[0, 1], [1, 2], [-1, 2]]]
  ];
  const centerChoices = {copy:"Копия", mirror:"Отражение", zero:"0", one:"1", empty:"Пусто", none:"Нет"};
  const centerDefaults = {center:"copy", top:"mirror", left:"mirror", right:"mirror", bottom:"mirror"};
  const centerReflections = {
    left: ([x, y]) => [-2 - x, y],
    right: ([x, y]) => [2 - x, y],
    bottom: ([x, y]) => [x, 4 - y]
  };
  const centerPickers = [];
  let centerPieces = {...centerDefaults}, centerExtended = false, centerLevel = 1, centerCorners = false;
  let centerSeamColors = false, centerSeamCache;
  let showCenterFrames = true;
  const centerOutlineLevels = [];
  const assemblyField = byId("romb-assembly-field"), assemblyDivider = byId("romb-assembly-divider");
  const assemblyLeft = byId("romb-assembly-left"), assemblyLeftDivider = byId("romb-assembly-left-divider");
  const assemblyCanvas = byId("romb-assembly-canvas");
  const assemblyLeftCanvas = byId("romb-assembly-left-canvas");
  const assemblyExtra = byId("romb-assembly-extra");
  const assemblyExtraCanvases = [byId("romb-assembly-extra-left"), byId("romb-assembly-extra-right")];
  let selectedAssembly = "", showAssemblyOnly = false, assemblyPixels, squareSeedCache;
  let sideAssemblyLayout = "column";
  let sideTileOrder = [...defaultSideTileOrder];
  let sideTileTransforms = sideTileOrder.map(() => ({mirrored:false, turned:false}));
  let showFourFrames = true;
  let centerAssemblyPath, centerAssemblyPointer = null;
  const overview = byId("romb-overview");
  const overviewMap = byId("romb-overview-map");
  const overviewCanvas = byId("romb-overview-canvas");
  const overviewWindow = byId("romb-overview-window");
  const overviewButton = byId("romb-overview-toggle");
  const bitDigitsButton = byId("romb-bit-digits");
  const bitCentersButton = draftTwo ? byId("romb-bit-centers") : null;
  const bitGridButton = draftTwo ? byId("romb-bit-grid") : null;
  let openBitMarkShortcuts;
  const bitPalette = [byId("romb-bit-zero"), byId("romb-bit-one")];
  const bitPaletteDefaults = bitPalette.map(input => input.value);
  const repeatPalette = [...root.querySelectorAll("[data-romb-repeat-tone]")];
  const repeatPaletteDefaults = repeatPalette.map(input => input.value);
  const bitPaletteGroup = byId("romb-bit-palette");
  const sidePaletteTarget = byId("romb-side-palette-target");
  const sidePaletteSelect = byId("romb-side-palette-rhomb");
  const sidePaletteGroup = byId("romb-side-bit-palette");
  const sidePaletteInputs = [byId("romb-side-bit-zero"), byId("romb-side-bit-one")];
  const sidePaletteReset = byId("romb-side-bit-reset");
  let sideBitPalettes = [null, null];
  const bitContoursButton = byId("romb-bit-contours");
  const cellContoursButton = byId("romb-cell-contours");
  const cellContourFilter = byId("romb-cell-contour-filter");
  const cellContourButtons = [byId("romb-cell-contour-zero"), byId("romb-cell-contour-one")];
  const diagonalFillButton = byId("romb-diagonal-fill");
  const diagonalPaletteBox = byId("romb-diagonal-palette");
  const diagonalPalette = [byId("romb-diagonal-zero"), byId("romb-diagonal-one")];
  const diagonalPaletteDefaults = diagonalPalette.map(input => input.value);
  const contourFillButton = byId("romb-contour-fill");
  const contourFillOnlyButton = byId("romb-contour-fill-only");
  const contourFillFilters = byId("romb-contour-fill-filters");
  const contourFillBitButtons = [byId("romb-contour-fill-zero"), byId("romb-contour-fill-one")];
  const contourFillColorButtons = contourFillFilters.querySelectorAll("[data-romb-fill-color]");
  const contourPaletteButton = byId("romb-contour-palette-toggle");
  const contourPalettePanel = byId("romb-contour-palette");
  const contourPalette = Array.from(contourPalettePanel.querySelectorAll("[data-romb-contour-tone]"));
  const contourPaletteDefaults = contourPalette.map(input => input.value);
  const wheelZoomZone = byId("romb-wheel-zone");
  const comparison = byId("romb-comparison");
  const averagePanel = byId("romb-average-panel");
  const phasePanel = byId("romb-phase-panel");
  const phaseList = byId("romb-phase-list");
  const phaseDepthGroup = byId("romb-phase-depth"), phaseDouble = byId("romb-phase-double");
  const phaseShallower = byId("romb-phase-shallower"), phaseDepthLabel = byId("romb-phase-depth-label");
  const phasePage = byId("romb-phase-page");
  const phaseSizeButton = byId("romb-phase-size");
  const halfPhaseLayoutPicker = byId("romb-half-phase-layout");
  const halfPhaseLayoutSelect = byId("romb-half-phase-layout-choice");
  const phaseCycleButton = byId("romb-phase-cycle");
  const bookGroup = byId("romb-book-group"), bookButton = byId("romb-book-toggle");
  const bookPanel = byId("romb-book-controls"), bookPosition = byId("romb-book-position");
  const phaseOrderPanel = byId("romb-phase-order");
  const freePhaseBlendPicker = byId("romb-free-phase-operation");
  const freePhaseBlendSelect = byId("romb-free-phase-blend");
  const freePhasePanel = byId("romb-free-phases");
  const leftPhaseColumn = byId("romb-assembly-phases-left");
  const rightPhaseColumn = byId("romb-assembly-phases-right");
  const assemblyPhaseSlots = leftPhaseColumn && rightPhaseColumn ? [leftPhaseColumn.firstElementChild,
    rightPhaseColumn.firstElementChild, leftPhaseColumn.lastElementChild, rightPhaseColumn.lastElementChild] : [];
  let phaseFullSize = false, phaseOriginalButton;
  const phaseOptions = [];
  let phaseFactor = 0, phaseKey = "", phaseTiles = [], averageTile;
  let samplePhaseFactor = 0;
  const plainPhaseIndices = new Map();
  let plainPhaseButton;
  let nestedPhaseFactor = 2;
  let halfPhaseLayout = "column", freePhaseBlend = "xor", freeHalfPhases;
  const manualPhaseOrders = new Map();
  const manualPhaseHint = byId("romb-manual-phase-hint");
  let phaseCycleEnabled = false, phaseOrder = [0, 1, 2, 3], subframe = 0;
  let bookControls, bookEnabled = false, bookOffset = 0, beforeBookView = null;
  let scrollToBook = false;
  let cycleTile, sequenceJustEnabled = false;
  let halfPhaseFocus = null, scrollToHalfPhases = false, halfPhaseRulerSpace = 0, halfPhaseRulerLimit = Infinity;
  let showRhombCopies = false;
  let rhombCopyScratch;
  let videoPresetDefaults;
  let phaseDialog, phaseViewerCanvas, phaseViewerTitle, phaseViewerTile, phaseReturnButton;
  const frameLabel = byId("romb-frame");
  const framePrefix = byId("romb-frame-prefix");
  const frameScale = byId("romb-frame-scale");
  const frameSuffix = byId("romb-frame-suffix");
  const announcement = byId("romb-announcement");
  const context = canvas.getContext("2d");
  if (!context) {
    byId("romb-controls").disabled = true;
    frameLabel.textContent = "Браузер не смог создать холст для битового поля.";
    return;
  }

  const size = byId("romb-size");
  const width = byId("romb-width");
  const heightFactor = byId("romb-height");
  const widthMinusOneButton = draftTwo ? byId("romb-width-minus-one") : null;
  let widthSubtractOne = draftTwo ? true : undefined;
  const fieldSizeSelects = {x: width, y: heightFactor};
  const horizontalMotion = byId("romb-horizontal-motion");
  const verticalMotion = byId("romb-vertical-motion");
  const jointRoute = byId("romb-route");
  const verticalWrapButton = byId("romb-wrap-y");
  const fieldSizeOptions = [1, 1.5, 2, 4, 8, "unlimited", "fraction"];
  const defaultFraction = {numerator: 3, denominator: 2, adjustment: -1};
  const fractions = {x: defaultFraction, y: defaultFraction};
  const appliedSizes = {};
  const halves = {x: byId("romb-horizontal-halves"), y: byId("romb-vertical-halves")};
  const halfButtons = {
    x: root.querySelectorAll('[data-romb-halves="x"] button'),
    y: root.querySelectorAll('[data-romb-halves="y"] button')
  };
  const motionModes = ["off", "double", "inward", "sync", "pendulum"];
  const horizontalModes = [...motionModes, "recenter"];
  const routeNames = {cw: "по часовой", ccw: "против часовой", cross: "крестом",
    "spiral-cw": "спираль по часовой", "spiral-ccw": "спираль против часовой"};
  const rememberedModes = {x: "pendulum", y: "pendulum"};
  const stepSize = byId("romb-step-size");
  const stepMinus = byId("romb-step-minus");
  const stepPlus = byId("romb-step-plus");
  const maxStep = Number(stepSize.getAttribute("aria-valuemax"));
  const speed = byId("romb-speed");
  const speedValue = byId("romb-speed-value");
  const play = byId("romb-play");
  const playIcon = byId("romb-play-icon");
  const playLabel = byId("romb-play-label");
  const stepButton = byId("romb-step");
  const backButton = byId("romb-step-back");
  const fieldActionSources = {back: backButton, forward: stepButton, play};
  const frameSlider = byId("romb-frame-slider");
  const hubSliderThumbWidth = 24;
  const hubSliderThumbHalf = hubSliderThumbWidth / 2;
  const hubSliderLabelGap = 4;
  let frameDecoration, speedDecoration;
  let updateBrandFramePresentation;
  const centerScrollBandMaxWidth = 128;
  let fieldCenterReferenceHeight = 0;
  let fieldTopScrollSpace = 0;
  const frameControl = byId("romb-frame-control");
  const frameControls = [frameControl];
  const cycleNote = byId("romb-cycle-note");
  const combineMode = byId("romb-combine");
  const flipSecond = byId("romb-flip");
  const exactZoomButton = byId("romb-exact");
  const reducedZoomButton = byId("romb-reduced-zoom");
  const plainZoomButton = byId("romb-plain-zoom");
  const fixedExactZoomButton = byId("romb-fixed-exact-zoom");
  const buildModeButtons = root.querySelectorAll("[data-romb-build-mode]");
  const coinSquareButton = byId("romb-coin-square");
  const triangleButton = byId("romb-triangle");
  const triangleSideButtons = root.querySelectorAll("[data-romb-triangle-side]");
  const fractalGroup = byId("romb-fractal-group");
  const fractalUpperButton = byId("romb-fractal-upper");
  const fractalLowerButton = byId("romb-fractal-lower");
  const fractalLowerRateInput = byId("romb-fractal-lower-rate");
  const fractalDownButtons = root.querySelectorAll("[data-romb-fractal-down]");
  let fractalLowerRate = {numerator:1, denominator:1};
  const fractalLevelInput = byId("romb-fractal-level");
  let shownScaleLabel = "1/1", sentScaleLabel = "";
  const fractalTierColorsButton = byId("romb-fractal-tier-colors");
  const fractalMirrorFixedButton = byId("romb-fractal-mirror-fixed");
  const fractalMirrorLiveButton = byId("romb-fractal-mirror-down");
  const fractalMirrorRuleButton = byId("romb-fractal-mirror-rule");
  const fractalMirrorRules = {copy: "Копия", xor: "XOR", xnor: "XNOR", and: "AND"};
  let fractalMirrorMode = "off", fractalMirrorRule = "copy";
  const rowColorsButton = byId("romb-row-colors");
  const rowVisibilityButtons = root.querySelectorAll("[data-romb-row-visibility]");
  const rowFillButtons = root.querySelectorAll("[data-row-fill]");
  const previousRowsButton = byId("romb-row-previous");
  const rowPinButton = byId("romb-row-pin");
  const boardVisibilityButtons = root.querySelectorAll("[data-board-visibility]");
  const boardSwapButton = byId("romb-board-swap");
  const boardPreviousButton = byId("romb-board-previous");
  const packRowsButton = byId("romb-pack-rows");
  const fieldUnfoldButton = byId("romb-field-unfold");
  const fieldUnfoldPicker = byId("romb-field-unfold-picker");
  const fieldUnfoldChoices = root.querySelectorAll("[data-field-unfold]");
  const checkerButtons = root.querySelectorAll("[data-romb-hide-checker]");
  const frameDifferenceButton = byId("romb-frame-difference");
  const vertexFlashButton = byId("romb-vertex-flash");
  const vertexOutlineButton = byId("romb-vertex-outline");
  const vertexMeetingButton = draftTwo ? byId("romb-vertex-meeting") : null;
  if (vertexMeetingButton) {
    vertexMeetingButton.hidden = false;
    vertexMeetingButton.parentElement.classList.remove("gz-split", "romb-step-pair");
    vertexMeetingButton.parentElement.classList.add("romb-mode-colors");
  }
  const strobeBitsButton = byId("romb-strobe-bits"), strobePaintButton = byId("romb-strobe-paint");
  const strobeNumeratorInput = byId("romb-strobe-numerator"), strobeDenominatorInput = byId("romb-strobe-denominator");
  const strobeFrequency = byId("romb-strobe-frequency");
  let strobeBits = false, strobePaint = false, strobeAuto = true, strobeRendering = false;
  let strobeNumerator = 1, strobeDenominator = 1;
  let strobeFrameMode = "off", strobeScope = "frame", strobeFrameRaster;
  let strobeAutoButton, strobeManualButton;
  const strobe = {phase:0, progress:0, lastTime:0, frame:null, inverted:false, manual:false};
  const vertexOverlay = byId("romb-vertex-overlay");
  let showVertexFlash = false, showVertexOutline = false, vertexFlashFrame = -1, vertexFlashRaf = 0, vertexFlashView = null;
  let vertexFlashes = [], vertexOutlineFrame = -1, vertexOutlineShapes = null;
  let showVertexMeetingPoints = false, vertexMeetingFrame = -1, vertexMeetingShapes = [];
  let vertexFlashMasks, vertexFlashPause = null;
  let libraryEntries = [], libraryMarkers = [], libraryMarkerKey = "";
  let frameLibrary, libraryJump, libraryRestoring = false;
  let linkLibrary;
  const libraryMarks = document.createElement("span");
  libraryMarks.className = "romb-library-marks";
  libraryMarks.setAttribute("aria-hidden", "true");
  frameSlider.parentElement.append(libraryMarks);
  let fractalTiles;
  let alternateRowColors = false, alternateFractalTiers = false, rowVisibility = "all";
  let packRows = false, rowLayout;
  let rowFill = "off", boardVisibility = "all", boardPrevious = false;
  let pinnedRows = null, pendingRowPin = null;
  const fieldUnfold = {enabled:false, upward:false, mirrored:false, turned:false, xor:false};
  let hiddenCheckerBits = 0;
  const reflectedLowerButton = byId("romb-reflected-lower");
  const lowerLeftTurnButton = byId("romb-lower-left-turn");
  const reflectedLowerInverseButton = byId("romb-reflected-lower-inverse");
  const middleRowButtons = [[byId("romb-middle-row-duplicate"), "duplicate"], [byId("romb-middle-row-solid"), "solid"]];
  const alternateDirectionButton = byId("romb-alternate-xor");
  const vertexRouteButtons = root.querySelectorAll("[data-romb-vertex-route]");
  const vertexAntistepButton = byId("romb-vertex-antistep");
  const vertexBothSidesButton = byId("romb-vertex-both-sides");
  const clockwiseVertices = [0, 1, 3, 2], clockwiseTriangle = [0, 1, 2];
  const vertexOrders = {ordinary: [0], cw: clockwiseVertices, ccw: [0, 2, 3, 1],
    lower: [1, 2], baseUp: [0], topSides: [0, 2, 0, 1], cwRhomb: clockwiseVertices, opposing: clockwiseVertices};
  const triangleVertexOrders = {cw: clockwiseTriangle, ccw: [0, 2, 1], opposing: clockwiseTriangle};
  const vertexCombinedControls = byId("romb-vertex-combined");
  const vertexCombinedButtons = vertexCombinedControls?.querySelectorAll("[data-romb-vertex-combined]") ?? [];
  const combinedVertexRoutes = ["cwRhomb", "opposing"];
  let combinedVertexRoute = "cwRhomb", triangleBeforeClockwiseRhomb = null;
  const patternPalette = byId("romb-pattern-palette");
  const colorPreset = byId("romb-color-preset");
  const colorPresets = window.MayatnikRhombColorPresets;
  for(const preset of colorPresets) {
    const option=document.createElement("option");option.value=preset.id;option.textContent=preset.name;
    option.title=preset.description;colorPreset.append(option);
  }
  const patternMode = byId("romb-pattern-mode");
  const patternBasicButton = byId("romb-pattern-colors");
  const patternThirdButton = byId("romb-pattern-colors-three");
  const patternFourthButton = byId("romb-pattern-colors-four");
  const patternAxisColor = byId("romb-pattern-axis-color");
  const patternAxisPicker = byId("romb-pattern-axis-picker");
  const patternFourthColor = byId("romb-pattern-fourth-color");
  const patternFourthPicker = byId("romb-pattern-fourth-picker");
  const adjacentFillButton = byId("romb-adjacent-fill");
  const adjacentFillColor = byId("romb-adjacent-fill-color");
  const apexPaintButton = byId("romb-apex-paint");
  const previousApexPaintButton = byId("romb-apex-paint-previous");
  const triangleLevelsButton = byId("romb-triangle-levels");
  const apexPaintColor = byId("romb-apex-paint-color");
  const defaultApexColor = "#ff0000";
  const secondApexPaintColor = byId("romb-apex-paint-color-second");
  const defaultSecondApexColor = "#00bfff";
  const apexPaintColors = [apexPaintColor, secondApexPaintColor];
  const axisSearchButton = byId("romb-axis-search");
  const axisSearchMinimum = byId("romb-axis-search-minimum");
  const axisSearchCount = byId("romb-axis-search-count");
  const axisSearchFilters = [...root.querySelectorAll("[data-axis-search-filter]")];
  const cornerPhasesButton = byId("romb-corner-phases");
  const cornerTipsDownButton = byId("romb-corner-tips-down");
  const phaseGridButton = byId("romb-phase-grid");
  const phaseRhombsButton = byId("romb-phase-rhombs");
  const phaseRhombBlendButtons = root.querySelectorAll("[data-romb-phase-blend]");
  let sequenceSearch, erasureOrigin;
  const sequenceInks = new Uint32Array(new Uint8Array([188,140,0,255,255,223,58,255,229,183,22,255,255,245,157,255]).buffer);
  let axisSearch = {minimum:16,kinds:7,directions:7};
  let cornerSourceImage, cornerSourceWords, cornerSourceSamples, reflectedCornerRaster, pairRaster;
  const axisPattern = 3, adjacentPattern = 4;
  let patternThirdMode = false, patternFourthMode = false;
  const patternArea = byId("romb-pattern-area");
  const symmetryButton = byId("romb-paint-symmetry");
  let beforeSymmetry = null;
  const patternExcludeTopButton = byId("romb-pattern-exclude-top");
  const patternSkipRowsInput = byId("romb-pattern-skip-rows");
  const patternSideColumnsButton = byId("romb-pattern-side-columns");
  const patternAxisButtons = root.querySelectorAll("[data-romb-color-axis]");
  let patternAxisMask = null;
  const patternColors = [byId("romb-pattern-zero"), byId("romb-pattern-one")];
  const transitionPaletteBox = byId("romb-transition-palette");
  const transitionLevelsInput = byId("romb-transition-levels");
  const transitionPalette = [byId("romb-transition-a"), byId("romb-transition-b")];
  const transitionPaletteDefaults = transitionPalette.map(input => input.value);
  const pngButton = byId("romb-save-png");
  const pngStatus = byId("romb-png-status");
  const shareButton = byId("romb-share");
  let sharingScene = false;
  const libraryShareButton = draftTwo ? byId("romb-library-share") : null;
  const shareStatus = byId("romb-share-status");
  const shareUrlInput = byId("romb-share-url");
  let libraryShareFeedbackTimer;
  const recordButton = byId("romb-record");
  const videoButton = byId("romb-record-video");
  const gifCountLabel = byId("romb-gif-count");
  const gifDifference = byId("romb-gif-difference");
  const gifStatus = byId("romb-record-status");
  const gifCropButton = byId("romb-gif-crop");
  const gifCropLockButton = byId("romb-gif-crop-lock");
  const gifCycleButton = byId("romb-gif-cycle");
  const gifTrack = byId("romb-gif-track");
  const gifSliders = [byId("romb-gif-first"), byId("romb-gif-last")];
  const gifNumbers = [byId("romb-gif-first-value"), byId("romb-gif-last-value")];
  const combinedView = byId("romb-combined-view");
  const combinedCanvas = byId("romb-combined");
  const combinedContext = combinedCanvas.getContext("2d");
  const edgeButtons = {
    wrap: byId("romb-wrap"),
    joinLeft: byId("romb-join-left"),
    joinRight: byId("romb-join-right"),
    reverseAtContact: byId("romb-reverse-contact"),
    bounceAtContact: byId("romb-bounce-contact"),
    bounceInsideAtContact: byId("romb-bounce-inside-contact"),
    markRepeats: byId("romb-mark-repeats"),
    patternOnly: byId("romb-pattern-only"),
    patternTransitions: byId("romb-pattern-transitions"),
    counterStep: byId("romb-counter-step")
  };
  const inline = root.hasAttribute("data-romb-inline");
  const query = new URLSearchParams(location.search);
  const assemblyFormat = ["video", "gif"].includes(query.get("assemble")) ? query.get("assemble") : null;
  const comparePane = query.get("compare-pane");
  const variantPane = !inline && window.parent !== window && ["1", "ring"].includes(comparePane);
  const ringComparisonPane = variantPane && comparePane === "ring";
  const variantDialog = document.getElementById("romb-variant-dialog");
  const hubMode = query.get("hub");
  const hubFour = !inline && hubMode === "four";
  const hubScene = !inline && window.parent !== window && hubMode === "scene";
  const hubTriangleFeed = hubScene && query.get("triangleLayer") === "1";
  const sidePhaseLayout = !!phaseSizeButton && !inline && !variantPane && !hubFour && !hubScene;
  const trianglePair = window.MayatnikRhombTrianglePair;
  const referenceFrame = hubScene && !hubTriangleFeed ? query.get("referenceFrame") : null;
  const hubMessageOrigin = location.protocol === "file:" ? "null" : location.origin;
  const hubTargetOrigin = hubMessageOrigin === "null" ? "*" : hubMessageOrigin;
  const frameLibraryRequests = new Map();
  let nextFrameLibraryRequest = 0;
  const hubVisualDefaults = {patternColors: true, patternOnly: true, patternTransitions: true,
    patternArea: "sides", transitionLevels: 4, patternSideColumns: true,
    patternExcludeTop: false, patternSkipRows: 1, speed: 80,
    transitionPalette: ["#ffe900", "#121414"], patternPalette: ["#ff0000", "#1a1e1b"]};
  const pairwiseLowerByDefault = !inline && !hubFour && !hubScene;
  const options = {wrap: false, wrapY: false, joinLeft: false, joinRight: false, reverseAtContact: false, bounceAtContact: false, bounceInsideAtContact: false,
    markRepeats: false, patternColors: false, patternOnly: false, patternTransitions: false, largeAreaFill: false, colorHoleCounts: false, fillHoles: false, fillBetween: false, fillBetweenFour: false, fillBetweenVertical: true, fillBetweenHorizontal: true, showFrameInfo: false,
    patternExcludeTop: false, patternSideColumns: false, adjacentFill: false, apexPaint: false, apexPaintPrevious: false, triangleLevels: false,
    searchAxes: false, cornerPhases: false, cornerGrid: false, cornerGridMirrorBottom: false, cornerGridBottomFirst: false, cornerRhombs: false, cornerRhombBlend: "xor", cornerTipsDown: false,
    counterStep: false, square: false, coinSquare: false, triangleOnly: false, triangleSide: "both", singleMiddleRow: true,
    lowerPairXor: pairwiseLowerByDefault, lowerLeftTurn: false, reflectedLowerInverse: false, middleRowMode: "single",
    zeroBottomTip: false, alternateXor: false, buildMode: "xor",
    vertexRoute: "ordinary", vertexAntistep: false, vertexBothSides: false,
    fractalUpper: false, fractalLower: false, fractalRhombs: false, fractalLevel: 1, fractalDownMode: "off"};
  const overviewContext = !hubFour ? overviewCanvas?.getContext("2d") : null;
  const storageKey = draftTwo ? "zerk_mayatnik_rhomb_draft_two" : hubTriangleFeed ? "zerk_hub_triangle_scene_settings" : hubScene ? (query.get("preset") === "fractal" ? "zerk_hub_fractal_scene_settings" : "zerk_hub_rhomb_scene_settings") : "zerk_mayatnik_rhomb";
  const reloadKey = draftTwo ? "zerk_mayatnik_rhomb_draft_two_reload" : "zerk_mayatnik_rhomb_reload";
  const mainTab = pairwiseLowerByDefault && window.parent === window && !assemblyFormat;
  const mobileDraft = draftTwo && mainTab
    ? window.matchMedia?.("(max-width: 640px), (max-width: 900px) and (pointer: coarse)")
    : null;
  if (mobileDraft && window.visualViewport) {
    const updatePageZoom = () => root.toggleAttribute("data-romb-page-zoomed", window.visualViewport.scale > 1.01);
    window.visualViewport.addEventListener("resize", updatePageZoom);
    updatePageZoom();
  }
  // Both the standalone field and the ring comparison use the same viewport rotation.
  const fieldTurn = draftTwo && (mainTab || ringComparisonPane)
    ? window.MayatnikRhombViewTurn?.mount({root, board:fieldBoard, stage:fieldStage, canvas,
      getTurns:() => fieldQuarterTurns}) : null;
  let loupeViewport;
  const loupeButton = byId("romb-loupe");
  const loupe = draftTwo && mainTab && loupeButton
    ? window.MayatnikRhombLoupe?.mount({stage:fieldStage, fieldCanvas:canvas, button:loupeButton, sample:sampleLoupe, orientation:fieldTurn})
    : null;
  const hasFieldAxisA = Boolean(fieldAxisAButton && mainTab);
  const separateHalfPhases = draftTwo && mainTab;
  const phasePreviewRoot = byId("romb-phase-previews");
  const gifOrderDetails = byId("romb-gif-phase-order");
  let revealGifOrder = false;
  const phasePreviews = separateHalfPhases && phasePreviewRoot
    ? window.MayatnikRhombPhasePreview?.mount(phasePreviewRoot, {open:openPhasePreview, download:downloadFrameFile, onOrderChange:save}) : null;
  const frameLibraryControls = byId("romb-frame-library-controls");
  const hasFrameLibrary = frameLibraryControls && (mainTab || (hubScene && !hubTriangleFeed)) &&
    window.MayatnikRhombFrameLibrary;
  if (hasFrameLibrary) frameLibraryControls.hidden = false;
  const hubStepKey = "zerk_hub_four_step";
  const hubPlayButtons = hubFour ? [[-1, byId("romb-hub-play-back")], [1, byId("romb-hub-play-forward")]] : [];
  let hubRenderer, hubActive = false, hubAxes = false, hubVertical = false;
  let sentFractalState = null;
  let hubTriangles = false, triangleBitmap = null, triangleViewport = null, sentHubPlaying = null;
  let sentCropShortcut = null;
  let rhombTriangleBitmap = null, feedBusy = false, feedDirty = false, feedRequest = null;
  let feedPreparation = Promise.resolve(), feedWanted = null;
  let trianglePairSettings = trianglePair?.defaults, trianglePairLength = "2";
  let trianglePairGeometry = trianglePair?.geometry(trianglePairSettings, trianglePairLength);
  let layerWaiting = false, layerCommit = false, layerFrame = -1, layerRequest = 0;
  let layerGridKey = "", requestedGridKey = "", feedGrid = null;
  let hubLayers = {rhomb:{enabled:true,alpha:1},triangle:{enabled:false,alpha:.55},compare:{enabled:false,alpha:.55}};
  let hubLayerOrder = ["rhomb", "triangle", "compare"];
  let hubLayerBlend = "transparent";
  const layerBases = new WeakMap(), layerMixers = new WeakMap();
  let resumeHubScene = hubScene && !hubTriangleFeed && !referenceFrame;
  const maxFrame = MayatnikEdgeFlow.MAX_FRAME;
  const shareCodeLimit = 400000;
  const formatter = new Intl.NumberFormat("ru", {maximumFractionDigits: 2});
  const digitMinScale = 8;
  const bitCenterHoleSide = 1 / 4;
  const bitGridMinScale = 4 / bitCenterHoleSide;
  const contourMinScale = 2;
  const digitRows = [
    [0b111, 0b101, 0b101, 0b101, 0b111],
    [0b010, 0b110, 0b010, 0b010, 0b111]
  ];
  const [darkDigit, lightDigit, contourInk, secondContourInk] = new Uint32Array(new Uint8Array([
    7, 19, 30, 255, 255, 255, 255, 255, 255, 204, 100, 255, 119, 221, 255, 255
  ]).buffer);
  const regionOutlineInks = new Uint32Array(new Uint8Array([
    // One uses red and green. Zero uses blue and black.
    255, 74, 74, 255, 102, 245, 112, 255, 111, 164, 255, 255, 0, 0, 0, 255
  ]).buffer);
  const contourCellBudget = 4 * 1024 * 1024;
  const swatch = document.createElement("canvas").getContext("2d", {willReadFrequently: true});
  const areaFillButton = byId("romb-area-fill"), areaFillMin = byId("romb-area-fill-min"), areaFillPalette = byId("romb-area-fill-palette");
  const areaFillPainter = window.MayatnikRhombAreaFill?.create();
  const waveAreaFillPainter = window.MayatnikRhombAreaFill?.create();
  const holeCountPainter = window.MayatnikRhombAreaFill?.createHoleCounts?.();
  const maxHoleCount = window.MayatnikRhombAreaFill?.maxHoleColors ?? 255;
  const holeCountButton = byId("romb-hole-count"), holeCountInput = byId("romb-hole-count-max");
  const holeCountPalette = byId("romb-hole-count-palette"), holeCountShiftButton = byId("romb-hole-count-shift");
  const holeCountStatus = byId("romb-hole-count-status");
  let holeCountLimit = 3, holeCountShift = 0, holeCountInkKey, holeCountInks;
  const sideGapPainter = window.MayatnikRhombAreaFill?.createSideGaps?.();
  const emptyFills = [
    {key:"fillHoles", button:byId("romb-fill-holes"), painter:window.MayatnikRhombAreaFill?.createHoles?.()},
    {key:"fillBetween", button:byId("romb-fill-between"), painter:sideGapPainter, opposite:"fillBetweenFour"},
    {key:"fillBetweenFour", button:byId("romb-fill-between-four"), painter:sideGapPainter, opposite:"fillBetween"}
  ];
  const sideGapDirections = [
    {key:"fillBetweenVertical", button:byId("romb-fill-between-vertical")},
    {key:"fillBetweenHorizontal", button:byId("romb-fill-between-horizontal")}
  ];
  let areaFillThreshold = 16, areaFillPaletteKey, areaFillInks;
  const triangleLevelCache = new WeakMap();
  let trianglePalette;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const view = {x: 0, y: 0, scale: null, gifCrop: {enabled: false, locked: false, area: null}};
  const coinView = {x: 0, y: 0, scale: null, gifCrop: {enabled: false, locked: false, area: null}};
  const videoFormats = [
    {id:"fhd", label:"Full HD", width:1920, height:1080, color:"#77dcb0"},
    {id:"qhd", label:"QHD", width:2560, height:1440, color:"#72c8ff"},
    {id:"uhd", label:"4К UHD", width:3840, height:2160, color:"#ffce70"},
    {id:"dci", label:"4К DCI", width:4096, height:2160, color:"#d8a4ff"}
  ];
  let videoGuides = new Set();
  const recordingPreview = {};
  let recordingPhasePreview;
  function fixedVideoFormat(camera = view) {
    return camera.gifCrop.enabled && videoFormats.find(format => format.id === camera.gifCrop.format);
  }
  let zoomMode = "fixed";
  let fieldBackground = "default";
  let showOverview = true, overviewImage, overviewWords, overviewSamples;
  const railStatisticsButton = byId("romb-statistics-toggle");
  const statisticsEdge = draftTwo && mainTab ? byId("romb-statistics-edge") : null;
  const statisticsButton = statisticsEdge ? statisticsEdge.querySelector("button") : railStatisticsButton;
  if (statisticsEdge) {
    railStatisticsButton.hidden = true;
    railStatisticsButton.removeAttribute("id");
    statisticsButton.id = "romb-statistics-toggle";
  }
  const statisticsPanel = byId("romb-statistics");
  const statisticsShareButton = byId("romb-statistics-share");
  const statisticsColors = byId("romb-statistics-colors");
  const statisticsHoleColors = byId("romb-statistics-hole-colors");
  const statisticsValues = new Map(Array.from(statisticsPanel?.querySelectorAll("[data-statistic]") ?? [],
    element => [element.dataset.statistic, element]));
  const fieldReadout = draftTwo && mainTab ? byId("romb-field-readout") : null;
  if (fieldReadout && statisticsButton) {
    statisticsButton.setAttribute("aria-controls", fieldReadout.id);
    statisticsButton.title = "Показать сведения о постройке";
  }
  const fieldReadoutValues = new Map();
  let fieldReadoutColors, fieldReadoutHoleColors, fieldReadoutVisible = false;
  let showStatistics = false, statisticsState, statisticsPaintRevision = 0;
  let holeColorFocus = null, screenHoleFocus = null;
  const holeFocusMasks = new WeakMap();
  const bitShareFormat = new Intl.NumberFormat("ru", {style:"percent", maximumFractionDigits:1});
  let showBitDigits = false, showBitCenters = false, showBitGrid = false;
  let showBitContours = false, showCellContours = false, showContourFill = false;
  let contourFillOnly = false, contourPaletteOpen = false, contourPaletteInks;
  let cellContourBits = 0b11, contourFillBits = 0b11, contourFillColors = 0b1111;
  let showDiagonalFill = false, diagonalColors;
  let contourScratch = [{}, {}];
  let overviewNavigation, overviewPlacement;
  let cornerCopyImage;
  const cornerCopies = [];
  let gifFullCycle = false;
  let gifControlsDirty = true;
  const gifRange = [0, 64];
  const mirrors = [];
  const selectPickers = [];
  const colorPickers = [];
  const popupPickers = [];
  let coinFrameInfo, recording;
  let liveRecorder;
  let liveInsetEnabled = false, liveInsetArea = null, liveCropSelected = 1;
  let field, depth, frame, column, branches, routeWrap;
  let builder, beforeBuilder, builderCamera;
  function toggleBuilderPhases() {
    if (!multiplePhaseView()) {
      builderCamera = {scale:view.scale,x:view.x,y:view.y,top:window.scrollY};
      reducedZoomButton.click();
      return;
    }
    scrollToHalfPhases = false;
    setFieldZoomMode("plain");
    samplePhaseFactor = 0;
    if (builderCamera) {
      const {x,y,scale,top} = builderCamera;
      Object.assign(view,{x,y,scale});
      window.scrollTo({top,behavior:"instant"});
    } else {
      fit();
      fieldStage.scrollIntoView({block:"start"});
    }
    syncEdgeButtons();
    save();
    redraw();
  }
  const compactBuilder = matchMedia("(max-width:790px), (pointer:coarse)");
  function fitBuilderField() {
    const bounds = projectedBounds();
    const mobile = compactBuilder.matches;
    const width = mobile ? fieldStage.clientWidth - 16 : innerWidth - 90;
    const height = innerHeight - (mobile ? builder.inset + 84 : 260);
    const room = Math.min(Math.max(100,width)/(bounds.right-bounds.left),
      Math.max(100,height)/(bounds.bottom-bounds.top)) * (devicePixelRatio||1);
    fit(room>=1 ? Math.floor(room) : 1/Math.ceil(1/Math.max(.001,room)));
  }
  function switchBuilderScene(enter,mode) {
    const key = storageKey + "_before_builder";
    if (enter === null) {
      beforeBuilder = captureShareScene();
      try { sessionStorage.setItem(key,JSON.stringify(beforeBuilder)); } catch {}
      return;
    }
    builderCamera = null;
    if (enter) {
      if (mode==="xor" || mode==="xnor") options.buildMode=mode;
      selectedAssembly = "";
      options.fractalUpper = options.fractalLower = options.triangleOnly = options.cornerPhases = false;
      options.fractalDownMode = "off";
      showRhombCopies = false;
      if (options.vertexRoute === "baseUp") setVertexRoute("ordinary");
      view.gifCrop = {...view.gifCrop,enabled:false,format:""};
      samplePhaseFactor = 0;
      setFieldZoomMode("plain");
      reset();
      fitBuilderField();
      if (!zen) fieldStage.scrollIntoView({block:"start"});
    } else {
      let prior = beforeBuilder;
      if (!prior) try { prior = JSON.parse(sessionStorage.getItem(key)); } catch {}
      beforeBuilder = null;
      if (prior) {
        const scene = validateSharedScene(prior);
        restore(scene.settings);
        reset(scene);
      } else reset();
    }
    save();
    redraw();
  }

  function rebuildBuilder() {
    stop();
    pinnedRows = pendingRowPin = null;
    field.val.fill(-1);
    checkpoints.clear();
    previousFrameBits = frameDifference = differenceAnchor = patternMarks = null;
    sequenceSearch?.resetErasures();
    initializeRun();
    configureCycle();
    advanceFrame();
    syncEdgeButtons();
    syncTransport();
    announcePosition();
    redraw();
  }
  let showFrameDifference = false, previousFrameBits, frameDifference, screenDifference, differenceAnchor = null;
  let fieldWave, waveExporter, wavePaintSource, wavePaintPass, activeWaveBlock, replayApexAfterWave = false;
  const waveUnfoldPicker = byId("romb-wave-unfold-picker");
  const waveOriginalButton = byId("romb-wave-unfold-original");
  const waveFoldColumnsButton = draftTwo ? byId("romb-wave-fold-columns") : null;
  const waveUnfoldModeButtons = waveUnfoldPicker?.querySelectorAll("[data-wave-unfold-mode]") ?? [];
  const waveUnfoldSections = waveUnfoldPicker ? ["down", "up"].map(direction =>
    waveUnfoldPicker.querySelector(`[data-wave-unfold-settings="${direction}"]`)) : [];
  const waveUnfoldPlaceInputs = waveUnfoldSections.map(section => section.querySelector("select"));
  const waveUnfoldPresets = {vertical:["bottom", "top"], sides:["right", "left"]};
  const waveUnfoldPlacesAllowed = ["top", "right", "bottom", "left"];
  const waveColumnTops = new WeakMap();
  const waveLabels = draftTwo ? byId("romb-wave-labels") : null;
  const waveEditor = draftTwo ? byId("romb-wave-field-editor") : null;
  let showWaveUnfold = true, showWaveUnfoldUp = false, showWaveOriginal = true;
  let waveColumnFolds = 0;
  let waveUnfoldCopies = null;
  let waveUnfoldPlaces = [...waveUnfoldPresets.vertical];
  let waveUnfoldEffects = waveUnfoldPlaces.map(() => ({mirrored:false, turned:false, xor:false}));
  let extraWaveUnfolds = [], waveUnfoldOrder = [];
  let selectedWaveUnfold = null, waveSwapPending = false, waveUnfoldViewport = null, revealWaveUnfold = false;
  let wavePartScratch;
  let privateRunDepth = 0;
  let waveCompositionCanvas;
  let waveVertexCanvas, waveVertexRaf = 0;
  const waveVertexStates = new Map();
  let waveReadyScene = null;
  function rememberWaveReadyScene() {
    if (!libraryRestoring && !pendingAnimatrix && !pending && seekTarget === null &&
        !fieldResize && fieldWave?.values && !fieldWave.busy)
      waveReadyScene = JSON.parse(JSON.stringify({settings:currentSettings(),
        routes:[routeChanges, verticalRouteChanges, reversalChanges, bounceChanges, insideBounceChanges]
          .map(changes => [...changes])}));
  }
  const waveSourceControls = '[data-romb-group="size"], [data-romb-group="horizontal"], [data-romb-group="vertical"], [data-romb-group="route"], [data-romb-group="pendulum-route"], [data-romb-group="edge"], [data-romb-group="fractal"], [data-romb-group="assemblies"]';
  const waveSourceLocks = new Map();
  function syncWaveSourceControls() {
    const busy = !!(pendingAnimatrix || (fieldWave?.values && (fieldWave.busy || fieldResize || liveRecorder?.active)));
    if (busy) {
      for (const node of root.querySelectorAll(waveSourceControls)) {
        if (!waveSourceLocks.has(node)) waveSourceLocks.set(node, node.inert);
        node.inert = true;
      }
    } else {
      for (const [node, inert] of waveSourceLocks) node.inert = inert;
      waveSourceLocks.clear();
    }
  }
  let wavePhaseCards = [], wavePhaseObserver;
  let collectingWaveSource = false;
  let pendingAnimatrix = null;
  let apexWave = null, apexPaintInks, initialApexSeeds = null;
  let narrowPassField;
  let fieldResize;
  let openFieldWidth = false;
  let openFieldHeight = false;
  let legacyHorizontalEdges = hubFour;
  let routeWrapY, verticalRouteChanges, jointPoints, spiral;
  let routeChanges, reversalChanges, routeReverse, checkpoints, checkpointLimit, checkpointInterval, seekTarget;
  let bounceChanges, routeBounce;
  let insideBounceChanges, routeInsideBounce, bounceContactSide;
  let cycle, reportedCycle, normalSliderMax, cycleMarkKey;
  let pixels, words, flatSamples, colorWords, colorKey;
  let patternPainter, patternPainterWidth, patternMarks;
  const paintPriorities = new WeakMap();
  const paintBitPlanes = new WeakMap();
  let paintBitTarget = null;
  // Screen-only scope for the original field shown beside independently colored phases.
  let renderingPhaseSource = false;
  let patternSkipRows = 1;
  let transitionLevels = 0;
  let firstPaintedRow, endPaintedRow;
  let renderRhombs = [];
  let combinedPixels, combinedWords;
  let frameRequest = 0;
  let pendingSharedView = null;
  let playing = false;
  let adjacentLoop = null;
  let manualAdjacentBase = null;
  let playDirection = 1;
  let pending = 0;
  let queuedSearchStep = null;
  let finishStepBeforePainting = false;
  let nextBatchAt = 0;
  let nextPaintAt = 0;
  let dirty = false;
  let fieldError = "";
  let zen = false, leaveZen;
  let delay = 115;

  function stepCount() {
    return clamp(Math.round(Number(stepSize.value)) || 1, 1, maxStep);
  }

  function syncStepArrows() {
    const count = stepCount();
    if (draftTwo) {
      const digits = String(stepSize.value.length || 1);
      if (stepSize.style.getPropertyValue("--romb-step-digits") !== digits) {
        stepSize.style.setProperty("--romb-step-digits", digits);
      }
    }
    stepMinus.disabled = count <= 1;
    stepPlus.disabled = count >= maxStep;
    if (stepSize.getAttribute("aria-valuenow") !== String(count)) stepSize.setAttribute("aria-valuenow", String(count));
  }

  function mountStepEditor(input, minus, plus) {
    let place = 0;
    function rememberPlace() {
      place = clamp(input.value.length - input.selectionStart, 0, 3);
    }
    function adjust(direction) {
      const value = clamp(stepCount() + direction * 10 ** place, 1, maxStep);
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

  function updateSpeed() {
    const speedStep = speed.valueAsNumber;
    const unlimited = speedStep === 117;
    root.classList.toggle("romb-speed-unlimited", unlimited);
    const position = speedStep / 50 - 1;
    // Keep existing slider settings; the extra 16 positions count down to zero.
    delay = speedStep > 100 ? Math.max(0, 16 - (speedStep - 100))
      : Math.round(115 * (position <= 0 ? 16 ** -position : (16 / 115) ** position));
    const delayText = delay + " миллисекунд между шагами";
    if (hubScene || mainTab) {
      const rate = unlimited ? "макс." : delay > 0 ? (1000 / delay).toLocaleString("ru-RU", {maximumFractionDigits: 1}) : "экран";
      if (draftTwo && mainTab) {
        const number=speedValue.firstElementChild || speedValue.appendChild(document.createElement("span"));
        number.textContent=rate;
      } else speedValue.textContent=rate;
      speed.title = unlimited ? "Неограниченная скорость · последовательный расчёт без задержки"
        : delay > 0 ? "Около " + rate + " кадр/с" : "Один шаг на обновление экрана · 0 мс. Для максимума отпустите и потяните вправо ещё раз";
      speed.setAttribute("aria-valuetext", speed.title + " · " + delayText);
    } else {
      speedValue.textContent = unlimited ? "макс." : formatter.format(delay) + " мс";
      speed.setAttribute("aria-valuetext", unlimited ? "Неограниченная скорость" : delayText);
    }
    positionSpeedLabel();
  }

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

  function positionSpeedLabel() {
    if (!speedDecoration) return;
    const width = speed.clientWidth;
    const nativeProgress = 100 * (speed.valueAsNumber - Number(speed.min)) / Math.max(1, Number(speed.max) - Number(speed.min));
    const progress = Number(speed.max) === 117 ? speed.valueAsNumber === 117 ? 100 : 92 * speed.valueAsNumber / 116 : nativeProgress;
    speed.style.setProperty("--speed-thumb-shift", ((progress - nativeProgress) * Math.max(0, width - hubSliderThumbWidth) / 100) + "px");
    const thumb = syncSliderOutline(speedDecoration, width, progress);
    speedDecoration.track.style.setProperty("--speed-progress", progress + "%");
    if (draftTwo && mainTab) {
      speedValue.style.left = thumb + "px";
      return;
    }
    const labelWidth = speedValue.offsetWidth;
    const gap = hubSliderThumbHalf + hubSliderLabelGap;
    const left = [thumb + gap, thumb - gap - labelWidth].find(x => x >= 0 && x + labelWidth <= width);
    speedValue.style.left = (left ?? clamp(thumb - labelWidth / 2, 0, Math.max(0, width - labelWidth))) + "px";
    speedValue.classList.toggle("romb-slider-value-lower", left === undefined);
  }

  function restoreMask(value, all) {
    return Number.isInteger(value) && value >= 0 && value <= all ? value : all;
  }

  function syncBitColors() {
    root.style.setProperty("--romb-zero", bitPalette[0].value);
    root.style.setProperty("--romb-one", bitPalette[1].value);
  }

  function syncSidePaletteControls() {
    if (!sidePaletteSelect) return;
    const active = selectedAssembly === "sides";
    const side = Number(sidePaletteSelect.value) - 1;
    const custom = active && side >= 0;
    sidePaletteTarget.hidden = !active;
    bitPaletteGroup.hidden = custom;
    sidePaletteGroup.hidden = !custom;
    if (!custom) return;
    const tones = sideBitPalettes[side];
    sidePaletteReset.disabled = !tones;
    sidePaletteInputs.forEach((input, bit) => {
      const value = tones?.[bit] ?? bitPalette[bit].value;
      if (input.value !== value) input.value = value;
    });
  }

  function restore(saved) {
    if (!saved) return;
    builder?.restore(saved.rhombBuilder);
    options.bounceAtContact = saved.bounceAtContact === true;
    options.bounceInsideAtContact = saved.bounceInsideAtContact === true;
    if (hubScene) saved = {...hubVisualDefaults, ...saved};
    options.fractalUpper = options.fractalLower = false;
    if (Array.from(size.options).some(option => Number(option.value) === saved.rows)) size.value = saved.rows;
    if (fieldSizeOptions.includes(saved.factor)) width.value = saved.factor;
    widthSubtractOne = typeof saved.widthSubtractOne === "boolean" ? saved.widthSubtractOne
      : draftTwo ? saved.factor !== 1.5 : undefined;
    for (const [key, select, name] of [["y", verticalMotion, "verticalMotion"], ["x", horizontalMotion, "horizontalMotion"]]) {
      if (!select) continue;
      const previous = saved[name] ?? (key === "x" ? (isVertical() ? "off" : saved.counterStep ? "outward" : "pendulum") : "off");
      const mode = previous === "outward" ? "sync" : previous;
      if ((key === "x" ? horizontalModes : motionModes).includes(mode)) select.value = mode;
      if (halves[key]) {
        const legacy = previous === "off" ? saved.rememberedModes?.[key] : previous;
        halves[key].value = saved.halves?.[key] ?? (["outward", "inward"].includes(legacy) ? "apart" : "together");
      }
    }
    fractions.x = restoreFraction(saved.widthFraction);
    fractions.y = restoreFraction(saved.heightFraction);
    if (heightFactor) heightFactor.value = fieldSizeOptions.includes(saved.heightFactor)
      ? saved.heightFactor : isVertical() && [2, 4].includes(saved.factor) ? saved.factor : 2;
    if (jointRoute && Object.hasOwn(routeNames, saved.jointRoute)) jointRoute.value = saved.jointRoute;
    for (const key of ["x", "y"]) {
      const previous = saved.rememberedModes?.[key];
      const mode = previous === "outward" ? "sync" : previous;
      if ((key === "x" ? horizontalModes : motionModes).includes(mode) && mode !== "off") {
        rememberedModes[key] = mode;
      }
    }
    if (Number.isSafeInteger(saved.step)) stepSize.value = clamp(saved.step, 1, maxStep);
    if (Number.isSafeInteger(saved.speed)) speed.value = clamp(saved.speed, 0, Number(speed.max));
    if (["off", "overlay", "xor", "and"].includes(saved.combination)) combineMode.value = saved.combination;
    if (typeof saved.flipSecond === "boolean") flipSecond.checked = saved.flipSecond;
    beforeSymmetry = null;
    if (patternArea && Array.from(patternArea.options).some(option => option.value === saved.patternArea)) {
      patternArea.value = saved.patternArea;
      patternMarks = null;
    }
    if (Array.isArray(saved.patternPalette)) {
      patternColors.forEach((input, bit) => {
        const tone = saved.patternPalette[bit];
        if (typeof tone === "string" && /^#[0-9a-f]{6}$/i.test(tone)) input.value = tone;
      });
    }
    patternFourthMode = saved.patternFourthMode === true;
    patternThirdMode = patternFourthMode || saved.patternThirdMode === true;
    patternAxisColor.value = typeof saved.patternAxisColor === "string" && /^#[0-9a-f]{6}$/i.test(saved.patternAxisColor)
      ? saved.patternAxisColor : patternAxisColor.defaultValue;
    patternFourthColor.value = typeof saved.patternFourthColor === "string" && /^#[0-9a-f]{6}$/i.test(saved.patternFourthColor)
      ? saved.patternFourthColor : patternFourthColor.defaultValue;
    bitPalette.forEach((input, bit) => {
      const tone = saved.bitPalette?.[bit];
      input.value = typeof tone === "string" && /^#[0-9a-f]{6}$/i.test(tone) ? tone.toLowerCase() : bitPaletteDefaults[bit];
    });
    syncBitColors();
    for (const [inputs, defaults, tones] of [
      [repeatPalette, repeatPaletteDefaults, saved.repeatPalette],
      [transitionPalette, transitionPaletteDefaults, saved.transitionPalette ?? saved.patternPalette],
      [diagonalPalette, diagonalPaletteDefaults, saved.diagonalPalette],
      [contourPalette, contourPaletteDefaults, saved.contourPalette]
    ]) {
      inputs.forEach((input, index) => {
        const tone = tones?.[index];
        input.value = typeof tone === "string" && /^#[0-9a-f]{6}$/i.test(tone) ? tone : defaults[index];
      });
    }
    sequenceSearch?.restore(saved.sequenceSearch);
    options.searchAxes = saved.searchAxes === true;
    options.cornerPhases = saved.cornerPhases === true;
    options.cornerRhombs = saved.cornerRhombs === true;
    options.cornerRhombBlend = ["off", "xor", "xnor"].includes(saved.cornerRhombBlend) ? saved.cornerRhombBlend : "xor";
    options.cornerGrid = saved.cornerGrid === true && !options.cornerRhombs;
    options.cornerTipsDown = saved.cornerTipsDown === true && !options.cornerRhombs && !options.cornerGrid;
    axisSearch = {
      minimum:Number.isSafeInteger(saved.axisSearch?.minimum) ? clamp(saved.axisSearch.minimum,2,16384) : 16,
      kinds:restoreMask(saved.axisSearch?.kinds,7), directions:restoreMask(saved.axisSearch?.directions,7)
    };
    options.adjacentFill = saved.adjacentFill === true;
    options.apexPaint = saved.apexPaint === true;
    if (apexPaintColor) apexPaintColor.value = /^#[0-9a-f]{6}$/i.test(saved.apexPaintColor ?? "") ? saved.apexPaintColor : defaultApexColor;
    if (secondApexPaintColor) secondApexPaintColor.value = /^#[0-9a-f]{6}$/i.test(saved.apexPaintColorSecond ?? "") ? saved.apexPaintColorSecond : defaultSecondApexColor;
    adjacentFillColor.value = /^#[0-9a-f]{6}$/i.test(saved.adjacentFillColor ?? "") ? saved.adjacentFillColor : "#000000";
    // The old master switch could be off while its channels were selected.
    const legacyStrobe = saved.strobeEnabled;
    strobeAuto = saved.strobeAuto !== false;
    strobeBits = legacyStrobe !== false && (saved.strobeBits ?? legacyStrobe) === true;
    strobePaint = legacyStrobe !== false && (saved.strobePaint ?? legacyStrobe) === true;
    strobeNumerator = validStrobePart(saved.strobeNumerator) ? saved.strobeNumerator : 1;
    strobeDenominator = validStrobePart(saved.strobeDenominator) ? saved.strobeDenominator : 1;
    strobeFrameMode = draftTwo && mainTab && ["odd", "even"].includes(saved.strobeFrameMode) ? saved.strobeFrameMode : "off";
    strobeScope = draftTwo && mainTab && saved.strobeScope === "meeting" ? "meeting" : "frame";
    resetStrobe();
    // Older scenes may contain only the retired fractal-specific switches.
    showVertexFlash = (saved.showVertexFlash ?? saved.fractalFlash) === true;
    showVertexOutline = (saved.showVertexOutline ?? saved.showFractalFrames) === true;
    showVertexMeetingPoints = draftTwo && saved.showVertexMeetingPoints === true;
    alternateRowColors = (saved.alternateRowColors ?? saved.alternateFractalRows) === true;
    rowVisibility = ["even", "odd"].includes(saved.rowVisibility) ? saved.rowVisibility : "all";
    packRows = draftTwo && mainTab && saved.packRows === true;
    rowFill = draftTwo && mainTab && !packRows && rowVisibility !== "all" &&
      ["down","previous"].includes(saved.rowFill) ? saved.rowFill : "off";
    boardVisibility = draftTwo && mainTab && ["even","odd"].includes(saved.boardVisibility) ? saved.boardVisibility : "all";
    boardPrevious = boardVisibility !== "all" && saved.boardPrevious === true;
    for (const key of Object.keys(fieldUnfold)) {
      fieldUnfold[key] = draftTwo && mainTab && saved.fieldUnfold?.[key] === true;
    }
    hiddenCheckerBits = Number.isInteger(saved.hiddenCheckerBits) ? saved.hiddenCheckerBits & 3 : 0;
    alternateFractalTiers = saved.alternateFractalTiers === true;
    fractalMirrorMode = ["off", "fixed", "live"].includes(saved.fractalMirrorMode) ? saved.fractalMirrorMode
      : saved.fractalMirrorDown === true ? "live" : "off";
    fractalMirrorRule = Object.hasOwn(fractalMirrorRules, saved.fractalMirrorRule) ? saved.fractalMirrorRule : "copy";
    const assembly = saved.selectedAssembly ?? (saved.showSideAssembly === true ? "sides" : "");
    selectedAssembly = !inline && !hubScene && !hubFour && (!variantPane || ringComparisonPane) && assemblyButtons.some(([id, button]) =>
      button && id === assembly && (id !== "four" || fourPendulums)) ? assembly : "";
    showAssemblyOnly = saved.showAssemblyOnly === true;
    sideAssemblyLayout = sideLayouts.includes(saved.sideAssemblyLayout) ? saved.sideAssemblyLayout : "column";
    freeSideBlend = ["xor","and","xnor"].includes(saved.freeSideBlend) ? saved.freeSideBlend : "xor";
    if (sideEditor) {
      const points = saved.freeSidePositions;
      sideEditor.restore(window.MayatnikRhombFreePhases.validPositions(points) &&
        points.every(([x,y]) => Math.max(Math.abs(x), Math.abs(y)) <= maxFrame) ? points : null);
    }
    const tileOrder = saved.sideTileOrder;
    sideTileOrder = Array.isArray(tileOrder) && tileOrder.length === 4 && tileOrder.every(index => defaultSideTileOrder.includes(index))
      ? [...tileOrder] : [...defaultSideTileOrder];
    sideTileTransforms = sideTileOrder.map((_, index) => ({
      mirrored:saved.sideTileTransforms?.[index]?.mirrored === true,
      turned:saved.sideTileTransforms?.[index]?.turned === true
    }));
    sideBitPalettes = [0, 1].map(side => {
      const tones = saved.sideBitPalettes?.[side];
      return Array.isArray(tones) && tones.length === 2 &&
        tones.every(tone => typeof tone === "string" && /^#[0-9a-f]{6}$/i.test(tone))
        ? tones.map(tone => tone.toLowerCase()) : null;
    });
    if (sidePaletteSelect) sidePaletteSelect.value = "0";
    showFourFrames = saved.showFourFrames !== false;
    centerPieces = {...centerDefaults};
    centerExtended = saved.centerExtended === true;
    centerLevel = Number.isSafeInteger(saved.centerLevel) ? clamp(saved.centerLevel, 1, maxCenterLevel) : 1;
    centerCorners = saved.centerCorners === true;
    centerSeamColors = saved.centerSeamColors === true;
    showCenterFrames = saved.showCenterFrames !== false;
    for (const [id] of centerPositions) {
      const choice = saved.centerPieces?.[id];
      if (Object.hasOwn(centerChoices, choice)) centerPieces[id] = choice;
    }
    contourPaletteOpen = saved.contourPaletteOpen === true;
    areaFillThreshold = Number.isSafeInteger(saved.areaFillThreshold) ? Math.max(0, saved.areaFillThreshold) : 16;
    if (areaFillMin) areaFillMin.value = areaFillThreshold;
    if (areaFillPalette && Object.hasOwn(window.MayatnikRhombAreaFill?.palettes ?? {}, saved.areaFillPalette ?? "")) areaFillPalette.value = saved.areaFillPalette;
    updateSpeed();
    for (const key of Object.keys(options)) if (typeof saved[key] === "boolean") options[key] = saved[key];
    options.cornerGridMirrorBottom = options.cornerGrid && !options.cornerRhombs && saved.cornerGridMirrorBottom === true;
    options.cornerGridBottomFirst = options.cornerGridMirrorBottom && saved.cornerGridBottomFirst === true;
    options.apexPaintPrevious = options.apexPaint && saved.apexPaintPrevious === true;
    options.triangleLevels = draftTwo && !hubScene && !hubFour && (saved.triangleLevels ?? saved.voidPaint) === true && !options.apexPaint;
    options.colorHoleCounts = saved.colorHoleCounts === true;
    showFrameDifference = mainTab && saved.showFrameDifference === true;
    previousFrameBits = frameDifference = null;
    holeColorFocus = null;
    holeCountLimit = validHoleCount(saved.holeCountLimit) ? saved.holeCountLimit : 3;
    if (holeCountInput) holeCountInput.value = holeCountLimit;
    if (holeCountPalette) {
      const name = saved.holeCountPalette;
      holeCountPalette.value = Object.hasOwn(window.MayatnikRhombAreaFill?.palettes ?? {}, name) ? name : "classic";
    }
    holeCountShift = Number.isSafeInteger(saved.holeCountShift) && saved.holeCountShift >= 0 &&
      saved.holeCountShift < maxHoleCount ? saved.holeCountShift : 0;
    options.fillHoles = saved.fillHoles === true;
    options.fillBetweenFour = saved.fillBetweenFour === true;
    options.fillBetween = saved.fillBetween === true && !options.fillBetweenFour;
    options.fillBetweenVertical = saved.fillBetweenVertical !== false;
    options.fillBetweenHorizontal = saved.fillBetweenHorizontal !== false;
    options.buildMode = ["xor", "xnor", "or", "and"].includes(saved.buildMode) ? saved.buildMode
      : saved.buildAnd === true ? "and" : "xor";
    options.triangleOnly = !hubFour && saved.triangleOnly === true;
    options.triangleSide = !hubFour && ["left", "right"].includes(saved.triangleSide) ? saved.triangleSide : "both";
    options.lowerPairXor = !hubFour && saved.lowerPairXor === true;
    const customRhomb = draftTwo && !hubFour;
    options.lowerLeftTurn = customRhomb && saved.lowerLeftTurn === true;
    const customMirror = customRhomb && !options.lowerPairXor;
    options.reflectedLowerInverse = customMirror && saved.reflectedLowerInverse === true;
    // Only the explicit new setting enables duplication in a saved scene.
    setMiddleRowMode((customMirror && saved.middleRowMode === "duplicate") || (customRhomb && saved.middleRowMode === "solid")
      ? saved.middleRowMode : "single");
    options.zeroBottomTip = !hubFour && !options.lowerPairXor && saved.zeroBottomTip === true;
    options.alternateXor = !hubFour && saved.alternateXor === true;
    options.vertexRoute = !hubFour && Object.hasOwn(vertexOrders, saved.vertexRoute) ? saved.vertexRoute : "ordinary";
    if (options.vertexRoute === "baseUp") options.triangleOnly = true;
    combinedVertexRoute = combinedVertexRoutes.includes(options.vertexRoute) ? options.vertexRoute
      : saved.combinedVertexRoute === "opposing" ? "opposing" : "cwRhomb";
    triangleBeforeClockwiseRhomb = null;
    if (options.vertexRoute === "cwRhomb") {
      triangleBeforeClockwiseRhomb = ["both", "left", "right"].includes(saved.triangleBeforeClockwiseRhomb)
        ? saved.triangleBeforeClockwiseRhomb : options.triangleOnly ? options.triangleSide : null;
      options.triangleOnly = false;
      options.triangleSide = "both";
    }
    options.vertexAntistep = !hubFour && saved.vertexAntistep === true;
    options.vertexBothSides = !hubFour && saved.vertexBothSides === true;
    options.fractalUpper = !hubFour && saved.fractalUpper === true;
    options.fractalLower = !hubFour && !hubTriangleFeed && saved.fractalLower === true;
    options.fractalDownMode = !hubFour && !hubTriangleFeed && ["parallel", "cascade"].includes(saved.fractalDownMode) ? saved.fractalDownMode : "off";
    fractalLowerRate = normalizeFractalLowerRate(saved.fractalLowerRate) ?? {numerator:1, denominator:1};
    if (options.fractalLower && ["four", "square"].includes(selectedAssembly)) selectedAssembly = "";
    if (selectedAssembly === "sides") {
      if (fractalActive() || options.vertexRoute === "baseUp") selectedAssembly = "";
      else {
        options.triangleOnly = false;
        options.triangleSide = "both";
      }
    }
    if (usesTriangleAssembly() && !upperTriangleOnly()) selectedAssembly = "";
    options.fractalRhombs = saved.fractalRhombs !== false;
    options.fractalLevel = Number.isInteger(saved.fractalLevel) ? clamp(saved.fractalLevel, 1, 10) : 1;
    if (typeof saved.patternOnly !== "boolean") options.patternOnly = false;
    if (typeof saved.patternTransitions !== "boolean") options.patternTransitions = false;
    if (typeof saved.patternExcludeTop !== "boolean") options.patternExcludeTop = false;
    if (typeof saved.patternSideColumns !== "boolean") options.patternSideColumns = false;
    patternAxisMask = [0, 1, 2, 3].includes(saved.patternAxisMask) ? saved.patternAxisMask : null;
    patternSkipRows = Number.isSafeInteger(saved.patternSkipRows) ? clamp(saved.patternSkipRows, 1, maxFrame) : 1;
    if (patternSkipRowsInput) patternSkipRowsInput.value = patternSkipRows;
    transitionLevels = Number.isSafeInteger(saved.transitionLevels) ? clamp(saved.transitionLevels, 0, maxFrame) : 0;
    if (transitionLevelsInput) transitionLevelsInput.value = transitionLevels;
    patternPainter = patternMarks = null;
    if (typeof saved.wrapY !== "boolean") options.wrapY = !!saved.wrap;
    showWaveOriginal = saved.showWaveOriginal !== false;
    waveColumnFolds = Number.isSafeInteger(saved.waveColumnFolds) && saved.waveColumnFolds >= 0 ? saved.waveColumnFolds : 0;
    waveUnfoldCopies = ["up", "down"].includes(saved.waveUnfoldCopies) ? saved.waveUnfoldCopies : null;
    showWaveUnfoldUp = saved.waveUnfoldUp === true;
    showWaveUnfold = saved.showWaveUnfold === undefined ? !showWaveUnfoldUp : saved.showWaveUnfold !== false;
    const places = saved.waveUnfoldPlaces;
    waveUnfoldPlaces = Array.isArray(places) && places.length === 2 && places[0] !== places[1] &&
      places.every(place => waveUnfoldPlacesAllowed.includes(place))
      ? [...places] : [...waveUnfoldPresets[saved.waveUnfoldLayout === "sides" ? "sides" : "vertical"]];
    waveUnfoldEffects = waveUnfoldPlaces.map((_, index) => waveUnfoldEffectSettings(saved.waveUnfoldEffects?.[index]));
    const extras = new Map();
    for (const item of Array.isArray(saved.extraWaveUnfolds) ? saved.extraWaveUnfolds : []) {
      if (!Number.isSafeInteger(item?.id) || item.id < 1 || !["up", "down"].includes(item.direction)) continue;
      extras.set(item.id, {id:item.id, direction:item.direction, ...waveUnfoldEffectSettings(item)});
    }
    extraWaveUnfolds = waveUnfoldCopies ? [] : [...extras.values()];
    waveUnfoldOrder = Array.isArray(saved.waveUnfoldOrder)
      ? [...new Set(saved.waveUnfoldOrder.filter(key => key === "up" || key === "down" || extras.has(key)))] : [];
    selectedWaveUnfold = waveUnfoldViewport = null;
    waveSwapPending = revealWaveUnfold = false;
    syncWaveUnfoldButtons();
    syncWaveFieldEditor();
    zoomMode = saved.fixedExactZoom === true ? (separateHalfPhases ? "fixed" : "locked") : saved.plainReducedZoom === true ? "plain" : saved.allowReducedZoom === true ? "compare" : "fixed";
    plainPhaseIndices.clear();
    if (separateHalfPhases && saved.plainPhaseIndices && typeof saved.plainPhaseIndices === "object") {
      for (const [key, index] of Object.entries(saved.plainPhaseIndices)) {
        const factor = Number(key);
        if (Number.isSafeInteger(factor) && factor >= 2 && factor <= maxFrame &&
            Number.isSafeInteger(index) && index >= 0 && index < factor * factor) plainPhaseIndices.set(factor, index);
      }
    }
    phaseFullSize = saved.phaseFullSize === true;
    nestedPhaseFactor = Number.isSafeInteger(saved.nestedPhaseFactor) && saved.nestedPhaseFactor >= 2 &&
      Number.isInteger(Math.log2(saved.nestedPhaseFactor)) ? saved.nestedPhaseFactor : 2;
    phasePreviews?.restoreOrder(saved.phaseGifOrder);
    manualPhaseOrders.clear();
    if (separateHalfPhases && saved.manualPhaseOrders && typeof saved.manualPhaseOrders === "object") {
      for (const [key, ids] of Object.entries(saved.manualPhaseOrders)) {
        const factor = Number(key);
        if (!Number.isSafeInteger(factor) || factor < 2 || !Number.isSafeInteger(factor * factor) || !Array.isArray(ids)) continue;
        const valid = [...new Set(ids.filter(id => Number.isSafeInteger(id) && id >= 0 && id < factor * factor))];
        if (valid.length) manualPhaseOrders.set(factor, valid);
      }
    }
    halfPhaseLayout = ["column", "grid", "free", "manual"].includes(saved.halfPhaseLayout) ? saved.halfPhaseLayout
      : saved.halfPhasesAroundCenter === true ? "grid" : "column";
    if (halfPhaseLayout === "free" && !freeHalfPhases) halfPhaseLayout = "column";
    bookControls?.restore(saved.rhombBook?.settings);
    beforeBookView = null;
    bookEnabled = !!bookControls && saved.rhombBook?.enabled === true;
    bookOffset = [0, 1, 2, 3].includes(saved.rhombBook?.offset) ? saved.rhombBook.offset : 0;
    phaseCycleEnabled = separateHalfPhases && !bookEnabled && !!phaseCycleButton && saved.phaseCycleEnabled === true;
    if (phaseCycleEnabled) zoomMode = "compare"; // Older scenes stored the cycle independently.
    const order = saved.phaseOrder;
    phaseOrder = Array.isArray(order) && order.length === 4 && [0, 1, 2, 3].every(id => order.includes(id))
      ? [...order] : [0, 1, 2, 3];
    subframe = 0;
    freePhaseBlend = ["xor", "and", "xnor"].includes(saved.freePhaseBlend) ? saved.freePhaseBlend : "xor";
    halfPhaseLayoutSelect.value = halfPhaseLayout;
    freePhaseBlendSelect.value = freePhaseBlend;
    freeHalfPhases?.restore(saved.freePhasePositions);
    halfPhaseFocus = null;
    samplePhaseFactor = Number.isSafeInteger(saved.samplePhaseFactor) && saved.samplePhaseFactor >= 2 && saved.samplePhaseFactor <= 64
      ? saved.samplePhaseFactor : 0;
    showRhombCopies = saved.showRhombCopies === true;
    fieldQuarterTurns = draftTwo && [1, 2, 3].includes(saved.fieldQuarterTurns) ? saved.fieldQuarterTurns : 0;
    fieldBackground = saved.fieldBackground === "white" || saved.fieldBackground === "black"
      ? saved.fieldBackground : "default";
    showOverview = saved.showOverview !== false;
    showStatistics = !fieldReadout && (saved.showStatistics === true || saved.showFrameInfo === true);
    options.showFrameInfo = showStatistics;
    showBitCenters = draftTwo && saved.showBitCenters === true;
    showBitDigits = !showBitCenters && saved.showBitDigits === true;
    showBitGrid = draftTwo && saved.showBitGrid === true;
    showFieldAxisA = draftTwo && saved.showFieldAxisA === true;
    showDiagonalFill = saved.showDiagonalFill === true;
    showBitContours = saved.showBitContours === true;
    showContourFill = saved.showContourFill === true;
    showCellContours = saved.showCellContours === true;
    cellContourBits = restoreMask(saved.cellContourBits, 0b11);
    contourFillOnly = saved.contourFillOnly === true;
    contourFillBits = restoreMask(saved.contourFillBits, 0b11);
    contourFillColors = restoreMask(saved.contourFillColors, 0b1111);
    gifFullCycle = saved.gifFullCycle === true;
    view.gifCrop = restoreGifCrop(saved.gifCrop);
    videoGuides = new Set(Array.isArray(saved.videoGuides) ? saved.videoGuides.filter(id => videoFormats.some(format => format.id === id)) : []);
    coinView.gifCrop = restoreGifCrop(saved.coinGifCrop);
    view.scale = limitPixelScale(view.scale, view);
    gifControlsDirty = true;
    if (Array.isArray(saved.gifRange) && Number.isSafeInteger(saved.gifRange[0]) && Number.isSafeInteger(saved.gifRange[1])) {
      gifRange[0] = Math.max(0, saved.gifRange[0]);
      gifRange[1] = Math.max(gifRange[0], saved.gifRange[1]);
    }
  }

  function currentSettings() {
    const heightChoice = heightFactor?.value || width.value;
    return {
      ...(builder?.active ? {rhombBuilder:builder.capture()} : {}),
      rows: Number(size.value), factor: ["unlimited", "fraction"].includes(width.value) ? width.value : Number(width.value),
      step: stepCount(), speed: Number(speed.value),
      verticalMotion: verticalMotion.value, halves: {x: halves.x?.value, y: halves.y?.value},
      horizontalMotion: horizontalMode(),
      heightFactor: ["unlimited", "fraction"].includes(heightChoice) ? heightChoice : Number(heightChoice),
      widthFraction: fractions.x, heightFraction: fractions.y,
      widthSubtractOne,
      jointRoute: jointRoute?.value || "cw", rememberedModes: {...rememberedModes},
      combination: combineMode.value, flipSecond: flipSecond.checked,
      patternArea: patternArea?.value, patternPalette: patternColors.map(input => input.value), patternAxisMask,
      patternThirdMode, patternFourthMode, patternAxisColor: patternAxisColor.value, patternFourthColor: patternFourthColor.value,
      axisSearch:{...axisSearch}, sequenceSearch:sequenceSearch?.capture(),
      adjacentFillColor: adjacentFillColor.value, apexPaintColor: apexPaintColor?.value ?? defaultApexColor,
      apexPaintColorSecond: secondApexPaintColor?.value ?? defaultSecondApexColor,
      bitPalette: bitPalette.map(input => input.value),
      repeatPalette: repeatPalette.map(input => input.value),
      sideBitPalettes: sideBitPalettes.map(tones => tones?.slice() ?? null),
      areaFillThreshold, areaFillPalette: areaFillPalette?.value, holeCountLimit,
      holeCountPalette: holeCountPalette?.value, holeCountShift,
      transitionPalette: transitionPalette.map(input => input.value),
      patternSkipRows, transitionLevels,
      cellContourBits, contourFillBits, contourFillColors, contourFillOnly,
      contourPaletteOpen, contourPalette: contourPalette.map(input => input.value),
      showDiagonalFill, diagonalPalette: diagonalPalette.map(input => input.value),
      ...(draftTwo ? {fieldQuarterTurns} : {}), fieldBackground, showVertexFlash, showVertexOutline, showVertexMeetingPoints,
      showFrameDifference, alternateRowColors, alternateFractalTiers, rowVisibility, packRows, hiddenCheckerBits,
      ...(draftTwo && mainTab ? {fieldUnfold:{...fieldUnfold}, rowFill, boardVisibility, boardPrevious} : {}),
      fractalLowerRate: {...fractalLowerRate},
      fractalMirrorMode, fractalMirrorRule,
      selectedAssembly, showAssemblyOnly, sideAssemblyLayout, sideTileOrder:[...sideTileOrder],
      ...(sideEditor ? {freeSideBlend, freeSidePositions:sideEditor.capture()} : {}),
      sideTileTransforms:sideTileTransforms.map(tile => ({...tile})), showFourFrames, centerPieces: {...centerPieces}, centerExtended, centerLevel, centerCorners, centerSeamColors, showCenterFrames,
      strobeBits, strobePaint, strobeAuto, strobeNumerator, strobeDenominator, strobeFrameMode, strobeScope,
      combinedVertexRoute, triangleBeforeClockwiseRhomb,
      allowReducedZoom: zoomMode === "compare", plainReducedZoom: zoomMode === "plain", fixedExactZoom: zoomMode === "locked", phaseFullSize, samplePhaseFactor,
      halfPhaseLayout, freePhaseBlend, freePhasePositions: freeHalfPhases?.capture(),
      ...(separateHalfPhases ? {manualPhaseOrders:Object.fromEntries(manualPhaseOrders), phaseGifOrder:phasePreviews?.captureOrder()} : {}),
      ...(separateHalfPhases ? {phaseCycleEnabled, phaseOrder:[...phaseOrder], nestedPhaseFactor, plainPhaseIndices:Object.fromEntries(plainPhaseIndices)} : {}),
      ...(bookControls ? {rhombBook:{enabled:bookEnabled, offset:bookOffset, settings:bookControls.capture()}} : {}),
      ...(draftTwo ? {showWaveUnfold, waveUnfoldUp:showWaveUnfoldUp, showWaveOriginal, waveColumnFolds, waveUnfoldCopies,
        waveUnfoldLayout:currentWaveUnfoldLayout(), waveUnfoldPlaces:[...waveUnfoldPlaces],
        extraWaveUnfolds:extraWaveUnfolds.map(item => ({...item})), waveUnfoldOrder:[...waveUnfoldOrder],
        waveUnfoldEffects:waveUnfoldEffects.map(effect => ({...effect}))} : {}),
      showOverview, showStatistics, showFieldAxisA, showBitDigits, showBitCenters, showBitGrid, showBitContours, showCellContours, showContourFill, showRhombCopies,
      gifFullCycle, gifRange: [...gifRange], videoGuides:[...videoGuides], gifCrop: view.gifCrop, coinGifCrop: coinView.gifCrop, ...options,
      buildAnd: options.buildMode === "and"
    };
  }

  function save() {
    statisticsPaintRevision++;
    if (assemblyFormat || variantPane) return;
    if (hubFour) {
      try { localStorage.setItem(hubStepKey, String(stepCount())); } catch { /* Optional preferences. */ }
      return;
    }
    const settings = currentSettings();
    if (inline) {
      window.openai?.setWidgetState?.({modelContent: settings})?.catch(() => {});
      return;
    }
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Optional preferences. */ }
  }

  let presetGallery;

  // Video presets have no editable shapes. Build the starting geometry from
  // their field, split axes and motion. Saved builder scenes bypass this path.
  function buildPresetGeometry() {
    const vertical=isVertical(), split=splitAxis(vertical?"y":"x");
    const motion=vertical ? verticalMotion.value : horizontalMode();
    const triangle=options.triangleOnly || fractalActive();
    options.fractalUpper=options.fractalLower=options.triangleOnly=false;
    options.fractalDownMode="off";
    selectedAssembly="";
    const {rows,columns:W,height:H}=fieldSize();
    const h=Math.min(rows-Number(options.singleMiddleRow),H,W+W%2);
    const x=Math.floor((W-1)/2),y=(h-1)/2+Math.floor((H-h)/2);
    const span=vertical ? Math.floor((H-h)/2) : Math.floor((W-h)/2);
    const mode=isJoint() ? jointRoute.value : motion==="off" || span<=0 ? "stop"
      : motion==="recenter" ? "pendulum" : motion;
    const delta=mode==="stop" ? 0 : Math.max(0,span);
    const item={x,y,h,mode,cut:triangle?"top":"full",ox:(W-1)/2,oy:(H-1)/2,
      dx:vertical?0:delta,dy:vertical?delta:0};
    const items=[item];
    if (split && !triangle) {
      item.cut="top";
      if (mode==="inward") {
        item.mode="sync";
        item.x-=item.dx;item.y-=item.dy;
        item.dx*=2;item.dy*=2;
      }
      items.push({...item,cut:"bottom",dx:-item.dx,dy:-item.dy,
        x:2*item.ox-item.x,y:vertical ? 2*item.oy-item.y : item.y});
    }
    builder.restore({items});
    switchBuilderScene(true);
  }

  function mountVideoPresets() {
    const group = byId("romb-video-presets");
    if (!group) return;
    if (hubFour || hubTriangleFeed || assemblyFormat || inline) {
      group.remove();
      return;
    }
    const presets = window.MayatnikRhombVideoPresets;
    if (!Array.isArray(presets)) return;
    const cards = [];
    const gallery = document.createElement("dialog");
    gallery.id = "romb-presets-gallery";
    gallery.setAttribute("aria-labelledby", "romb-presets-gallery-title");
    const title = document.createElement("h2");
    title.id = "romb-presets-gallery-title";
    title.textContent = "Заготовки";
    const header = document.createElement("div"), tabs = document.createElement("div"), panel = document.createElement("div");
    header.className = "romb-presets-header";
    tabs.className = "romb-presets-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Темы и настройки заготовок");
    panel.className = "romb-presets-choices";
    panel.id = "romb-presets-choices";
    panel.setAttribute("role", "tabpanel");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "romb-presets-close";
    close.title = "Закрыть галерею и вернуться к полю без выбора заготовки";
    close.setAttribute("aria-label", "Закрыть галерею заготовок");
    close.autofocus = true;
    close.textContent = "×";
    const status = document.createElement("p");
    status.className = "romb-presets-status";
    status.setAttribute("role", "status");
    status.hidden = true;
    header.append(tabs, close, status);
    gallery.append(title, header, panel);
    document.body.append(gallery);
    let opener, openerExpanded, applying = false;
    const storage="zerk_romb_builder_presets_v1";
    const projects = byId("romb-builder-projects");
    const form=document.createElement("form");
    form.className="rb-preset-form";
    form.hidden=true;
    form.innerHTML='<input type="text" maxlength="72" placeholder="Название кнопки" aria-label="Название кнопки заготовки" required>'+
      '<button type="submit">Сохранить</button><span></span>';
    const name=form.querySelector("input"), hint=form.querySelector("span");
    header.insertBefore(form,status);
    function localPresets() {
      const entries=JSON.parse(localStorage.getItem(storage) || "[]");
      if (!Array.isArray(entries)) throw Error("Не удалось прочитать заготовки.");
      return entries;
    }
    function open(trigger, personal=false) {
      if (gallery.open) return;
      opener = trigger ?? document.activeElement;
      openerExpanded = opener?.getAttribute("aria-expanded");
      status.hidden = true;
      if (builder) {
        const id=personal ? "builder" : tabOptions.find(t=>t.tab.getAttribute("aria-selected")==="true")?.id;
        selectTab(id);
      }
      gallery.showModal();
      document.body.classList.add("romb-presets-gallery-open");
      opener?.setAttribute("aria-expanded", "true");
      close.focus({preventScroll:true});
      if (mobileDraft?.matches) {
        tabs.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest", inline:"nearest"});
      }
    }
    function dismiss() { if (!applying) gallery.close(); }
    presetGallery = {open, get active() { return gallery.open; }};
    close.addEventListener("click", dismiss);
    gallery.addEventListener("cancel", event => { if (applying) event.preventDefault(); });
    gallery.addEventListener("keydown", event => event.stopPropagation());
    gallery.addEventListener("close", () => {
      document.body.classList.remove("romb-presets-gallery-open");
      if (openerExpanded === null) opener?.removeAttribute("aria-expanded");
      else if (openerExpanded !== undefined) opener?.setAttribute("aria-expanded", openerExpanded);
      if (opener?.isConnected) opener.focus({preventScroll:true});
    });
    const launcher = document.createElement("button");
    launcher.type = "button";
    launcher.className = "gz-hx";
    const launcherLabel = document.createElement("span");
    launcherLabel.className = "gz-nm";
    launcherLabel.textContent = "Заготовки";
    launcher.append(launcherLabel);
    launcher.setAttribute("aria-haspopup", "dialog");
    launcher.setAttribute("aria-controls", gallery.id);
    launcher.addEventListener("click", () => open(launcher));
    group.append(launcher);
    // Keep the old group's collapsed/pinned state while using its heading as the launcher.
    group.addEventListener("click", event => {
      const heading = event.target.closest?.(".zgh-head");
      if (!heading || event.button !== 0 || event.target.closest(".zgh-pin")) return;
      heading.setAttribute("aria-haspopup", "dialog");
      event.preventDefault();
      event.stopImmediatePropagation();
      open(heading);
    }, true);
    // Merge nested preferences against fresh engine defaults, never the last scene.
    const merge = (base, source) => {
      const result = {...base};
      for (const [key, value] of Object.entries(source)) {
        if (["__proto__", "constructor", "prototype"].includes(key)) continue;
        result[key] = value && typeof value === "object" && !Array.isArray(value)
          ? merge(base?.[key] ?? {}, value) : value;
      }
      return result;
    };
    function addCard(preset, personal=false) {
      if (!preset?.scene?.settings || typeof preset.name !== "string") return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "romb-preset-card";
      button.dataset.videoPreset = preset.id;
      button.title = preset.name + (preset.description ? " · " + preset.description : "");
      button.setAttribute("aria-label", "Применить заготовку: " + button.title);
      const caption = document.createElement("span");
      caption.className = "romb-preset-caption";
      caption.textContent = preset.shortName || preset.name;
      button.addEventListener("click", () => applyPreset(personal && !builder?.editing));
      async function applyPreset(onField) {
        if (applying) return;
        applying = true;
        close.disabled = true;
        status.hidden = false;
        status.textContent = "Открывается заготовка…";
        cards.forEach(card => { card.button.disabled = true; });
        try {
          const source = JSON.parse(JSON.stringify(preset.scene));
          const settings = merge(JSON.parse(JSON.stringify(videoPresetDefaults)), source.settings);
          if (!source.settings.rhombBuilder) delete settings.rhombBuilder;
          else if (onField) settings.rhombBuilder.projectId = preset.id;
          else delete settings.rhombBuilder.projectId;
          // Keep the existing legacy migrations before restoring current controls.
          if (!Object.hasOwn(source.settings, "buildMode") && Object.hasOwn(source.settings, "buildAnd")) {
            settings.buildMode = source.settings.buildAnd ? "and" : "xor";
          }
          for (const [axis, key] of [["x", "horizontalMotion"], ["y", "verticalMotion"]]) {
            if (source.settings[key] === "outward" && source.settings.halves?.[axis] === undefined) settings.halves[axis] = "apart";
          }
          const routes = source.routes ?? ["wrap", "wrapY", "reverseAtContact", "bounceAtContact", "bounceInsideAtContact"]
            .map(key => [[0, settings[key] === true]]);
          const scene = validateSharedScene({version:2, settings, frame:source.frame ?? 0,
            lap:source.lap ?? 0, routes, phase:source.phase,
            ...(source.animatrix ? {animatrix:source.animatrix} : {}),
            ...(preset.restoreView ? {cameras:source.cameras, scrollTop:source.scrollTop} : {})});
          stop();
          resumeHubScene = false;
          if (recording) recording.cancelled = true;
          liveRecorder?.stop();
          // Let the existing recording finalizers release their canvases first.
          while (recording || liveRecorder?.active) await new Promise(resolve => setTimeout(resolve, 25));
          liveRecorder?.dismiss();
          stop();
          resumeHubScene = false;
          const adapt=builder?.editing && !scene.settings.rhombBuilder;
          if (builder && !builder.active && scene.settings.rhombBuilder) switchBuilderScene(null);
          restore(scene.settings);
          if (adapt) buildPresetGeometry();
          else reset(scene, {legacyEdges:false});
          if (builder?.active) builder.persist();
          else save();
          if (mainTab) saveReloadScene();
          showShareStatus((adapt ? "Начальная схема · " : "Заготовка · ") + preset.name);
          if (gallery.open) gallery.close("preset");
        } catch (error) {
          const message = "Заготовка не открыта · " + (error.message || String(error));
          status.textContent = message;
          showShareStatus(message);
        } finally {
          applying = false;
          close.disabled = false;
          cards.forEach(card => { card.button.disabled = false; });
          if (gallery.open) close.focus({preventScroll:true});
        }
      }
      if (preset.scene.settings.rhombBuilder) {
        if (personal && projects && builder && preset.id) {
          const launch = document.createElement("button"), label = document.createElement("span");
          launch.type = "button";
          launch.className = "gz-hx";
          launch.dataset.builderProject = preset.id;
          launch.dataset.userLabel = "";
          launch.setAttribute("aria-pressed", String(builder.projectId === preset.id));
          launch.title = preset.name + " · показать конструкцию на поле. Повторное нажатие возвращает прежний Маятник.";
          launch.setAttribute("aria-label",preset.name);
          label.className = "gz-nm";
          label.textContent = preset.name;
          launch.append(label);
          launch.addEventListener("click", () => {
            if (applying || recording || liveRecorder?.active || fieldResize || libraryRestoring) return;
            if (builder.projectId === preset.id) {
              builder.leave();
              if (mainTab) saveReloadScene();
            } else applyPreset(true);
          });
          projects.hidden = false;
          (projects.querySelector(".romb-group-content") || projects).append(launch);
        }
        const box=document.createElement("div");
        box.className="rb-saved";
        const scene=preset.scene, shapes=scene.settings.rhombBuilder.items;
        const preview=window.MayatnikRhombBuilder.preview(shapes,preset.width,preset.height);
        const meta=document.createElement("small");
        meta.textContent="N "+scene.settings.rows+" · фигур "+shapes.length+" · кадр "+scene.frame;
        button.append(preview,caption,meta);
        const download=document.createElement("button");
        download.type="button";
        download.textContent="Скачать JSON";
        download.setAttribute("aria-label","Скачать JSON · "+preset.name);
        download.addEventListener("click",()=>{
          const link=document.createElement("a");
          link.href=URL.createObjectURL(new Blob([JSON.stringify(preset,null,2)],{type:"application/json"}));
          link.download=preset.name+".json";
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        });
        box.append(button,download);
        panel.prepend(box);
        cards.push({button,preset,box});
        return;
      }
      cards.push({button, preset});
      const preview = window.MayatnikRhombPresetPreviews?.create(preset);
      if (preview) {
        preview.alt = "";
        button.append(preview);
      }
      button.append(caption);
      panel.append(button);
    }
    for (const preset of presets) {
      if (!preset?.scene?.settings?.rhombBuilder || builder) addCard(preset);
    }
    if (builder) {
      try { for (const saved of localPresets()) addCard(saved,true); } catch {}
      form.addEventListener("submit",event=>{
        event.preventDefault();
        if (applying || !builder.editing) return;
        status.hidden=false;
        try {
          const entries=localPresets(), label=name.value.trim();
          if (!label) throw Error("Введите название кнопки.");
          if (entries.some(item=>item.name===label)) throw Error("Такое имя уже есть. Выберите другое название.");
          const preset={id:"builder-"+Date.now(),theme:"builder",name:label,restoreView:true,
            width:field.W,height:field.H,scene:JSON.parse(JSON.stringify(captureShareScene()))};
          localStorage.setItem(storage,JSON.stringify([...entries,preset]));
          addCard(preset,true);
          builder.showProject(preset.id);
          builder.persist();
          if (mainTab) saveReloadScene();
          name.value="";
          gallery.close("preset");
          projects?.querySelector(':scope > .zgh-head[aria-expanded="false"]')?.click();
          showShareStatus("Конструктор · " + label);
          redraw();
        } catch(error) {
          status.textContent="Не сохранено · "+error.message;
        }
      });
    }
    const themes = [
      ["motion", "Движение"], ["color", "Раскраска"], ["fractal", "Фракталы"],
      ["phases", "Фазы"], ["animatrix", "Аниматрица"], ["binoculars", "Бинокли"], ["axes", "Оси"]
    ];
    const filters = [
      ["all", "Все", () => true],
      ["builder","Конструктор",preset=>!!preset.scene.settings.rhombBuilder],
      ...themes.map(([id, label]) => [id, label, preset => preset.theme === id]),
      ["holes", "Дырки", ({scene:{settings}}) => settings.colorHoleCounts || settings.fillHoles],
      ["strobe", "Стробоскоп", ({scene:{settings}}) => settings.strobeBits || settings.strobePaint]
    ];
    const tabOptions = filters.filter(([id, , matches]) => id==="builder" ? !!builder : cards.some(({preset}) => matches(preset)))
      .map(([id, label, matches]) => {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.id = "romb-presets-tab-" + id;
        tab.textContent = label;
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-controls", panel.id);
        tab.addEventListener("click", () => selectTab(id));
        tabs.append(tab);
        return {id, tab, matches};
      });
    const tabKey = "romb-presets-gallery-tab";
    function selectTab(id, focus = false) {
      const selected = tabOptions.find(option => option.id === id) ?? tabOptions[0];
      if (!selected) return;
      for (const option of tabOptions) {
        option.tab.setAttribute("aria-selected", String(option === selected));
        option.tab.tabIndex = option === selected ? 0 : -1;
      }
      panel.setAttribute("aria-labelledby", selected.tab.id);
      for (const {button,preset,box} of cards) (box||button).hidden=!selected.matches(preset);
      form.hidden=!builder?.editing && selected.id!=="builder";
      name.hidden=form.querySelector("button").hidden=selected.id!=="builder" || !builder?.editing;
      hint.textContent=selected.id!=="builder"
        ? "В конструктор загружается начальная схема с размерами и настройками, без монтажа и готовых кадров."
        : builder?.editing ? "После сохранения конструкция появится на поле. Кнопки хранятся в этом браузере."
        : "Для сохранения новой кнопки откройте конструктор.";
      status.hidden=true;
      panel.scrollTop = 0;
      try { localStorage.setItem(tabKey, selected.id); } catch { /* Optional preferences. */ }
      if (focus) selected.tab.focus();
    }
    tabs.addEventListener("keydown", event => {
      const index = tabOptions.findIndex(({tab}) => tab === event.target);
      if (index < 0) return;
      const last = tabOptions.length - 1;
      const next = {ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home:0, End:last}[event.key];
      if (!Number.isInteger(next)) return;
      event.preventDefault();
      selectTab(tabOptions[next].id, true);
    });
    let savedTab = "all";
    try { savedTab = localStorage.getItem(tabKey) ?? savedTab; } catch { /* Optional preferences. */ }
    selectTab(savedTab);
    group.hidden = false;
  }

  function fractalActive() {
    return options.fractalUpper || options.fractalLower || options.fractalDownMode !== "off";
  }

  function isVertical() {
    return !hubFour && !fractalActive() && verticalMotion.value !== "off";
  }

  function horizontalMode() {
    return hubFour ? "pendulum" : horizontalMotion?.value || (isVertical() ? "off" : options.counterStep ? "sync" : "pendulum");
  }

  function isHorizontal() {
    return !fractalActive() && horizontalMode() !== "off";
  }

  function canAdvanceFrames() {
    return builder?.active || selectedAssembly === "four" || fractalActive() || isHorizontal() || isVertical() || usesVertexRoute();
  }

  function isJoint() {
    return isHorizontal() && isVertical();
  }

  function splitAxis(key) {
    return !hubFour && !fractalActive() &&
      (halves[key]?.value === "apart" || (key === "x" && !horizontalMotion && options.counterStep));
  }

  function pairedMotion() {
    if (fractalActive()) return false;
    const mode = isVertical() ? verticalMotion.value : horizontalMode();
    return !isJoint() && (["pendulum", "double", "inward"].includes(mode) ||
      (mode === "sync" && splitAxis(isVertical() ? "y" : "x")));
  }

  function bounceContactDistance() {
    // Exact vertex-to-vertex extent of outlinePolygon, including the middle row.
    return isVertical() ? rhombRows() : 2 * depth - 1;
  }

  function bounceUnavailable(inside = false) {
    const vertical = isVertical();
    const mode = vertical ? verticalMotion.value : horizontalMode();
    if (hubFour || hubTriangleFeed || selectedAssembly === "square" || selectedAssembly === "four" ||
        fractalActive() || options.triangleOnly || usesVertexRoute() || isJoint() ||
        splitAxis(vertical ? "y" : "x") || !["pendulum", "double", "inward"].includes(mode)) {
      return "Отскок доступен для целых ромбов по одной оси: Маятник, 2 подряд или Навстречу; половины вместе, обычные вершины.";
    }
    const open = vertical ? openFieldHeight : openFieldWidth;
    if (!open && (vertical ? currentWrapY() : currentWrap())) {
      return "Для отскока выключите сквозной ход по оси движения.";
    }
    const reach = vertical ? verticalPositions() - 1 : field.W - 2 * horizontalMargin() - 1;
    if (!inside && !open && reach <= bounceContactDistance()) {
      return "Для отскока увеличьте поле: двум целым ромбам нужно место, чтобы разойтись.";
    }
    return "";
  }

  function bounceActive() {
    return outerBounceActive() || insideBounceActive();
  }

  function outerBounceActive() {
    return currentBounce() && !bounceUnavailable();
  }

  function insideBounceActive() {
    return currentInsideBounce() && !bounceUnavailable(true);
  }

  function updateBounceContactSide() {
    const distance = separation(), contact = bounceContactDistance();
    if (distance !== contact) bounceContactSide = distance < contact ? -1 : 1;
    // At an exact contact keep the side from which the pair arrived. Without
    // this memory, enabling both faces reflects twice on successive frames.
    else if (!bounceContactSide) bounceContactSide = insideBounceActive() && !outerBounceActive() ? -1 : 1;
  }

  function motionKey() {
    const adjustment = presetWidthSubtractsOne(width.value, widthSubtractOne);
    const changedWidth = adjustment !== presetWidthSubtractsOne(width.value);
    const widthKey = changedWidth ? widthPresetLabel(width.value) : width.value;
    return [...(builder?.active ? ["builder",builder.key()] : []),size.value, widthKey, width.value === "fraction" ? fractionLabel("x") : "",
      heightFactor?.value, heightFactor?.value === "fraction" ? fractionLabel("y") : "",
      horizontalMode(), verticalMotion.value,
      splitAxis("x"), splitAxis("y"), jointRoute?.value, legacyHorizontalEdges,
      options.triangleOnly, options.triangleSide, options.singleMiddleRow, options.lowerPairXor, options.zeroBottomTip, options.alternateXor,
      options.vertexRoute, options.vertexAntistep, options.vertexBothSides,
      options.fractalUpper, options.fractalLevel, options.fractalDownMode, ...(options.fractalLower ? ["lower", fractalLowerRate.numerator, fractalLowerRate.denominator] : []),
      ...(options.lowerLeftTurn && canTurnLowerLeft() ? ["turn-lower-left"] : []),
      ...(options.reflectedLowerInverse ? ["inverse-lower"] : []), ...(options.middleRowMode === "solid" ? ["solid-middle"] : [])].join("|");
  }

  function setMiddleRowMode(mode) {
    options.middleRowMode = mode;
    options.singleMiddleRow = mode !== "duplicate";
  }

  function fieldLength(rows, factor, subtractOne = factor !== 1.5) {
    return factor * rows - Number(subtractOne);
  }

  function presetWidthSubtractsOne(value, setting) {
    const factor = Number(value);
    return factor ? setting ?? (factor !== 1.5) : undefined;
  }

  function widthPresetLabel(value) {
    const factor = Number(value);
    return (factor === 1 ? "" : formatter.format(factor)) + "N" +
      (presetWidthSubtractsOne(value, widthSubtractOne) ? "−1" : "");
  }

  function fractionAdjustment(fraction) {
    return fraction.adjustment ?? -Number(fraction.subtractOne);
  }

  function validFraction(fraction) {
    return fraction && [fraction.numerator, fraction.denominator].every(value => Number.isSafeInteger(value) && value > 0) &&
      (Number.isSafeInteger(fraction.adjustment) ||
        (fraction.adjustment === undefined && typeof fraction.subtractOne === "boolean"));
  }

  function restoreFraction(saved) {
    if (!validFraction(saved)) return defaultFraction;
    return {numerator: saved.numerator, denominator: saved.denominator, adjustment: fractionAdjustment(saved)};
  }

  function signedAdjustment(value) {
    return value < 0 ? "−" + Math.abs(value) : value > 0 ? "+" + value : "0";
  }

  function fractionLabel(axis) {
    const {numerator, denominator, adjustment} = fractions[axis];
    return "(" + numerator + "/" + denominator + ")N" + (adjustment ? signedAdjustment(adjustment) : "");
  }

  function fractionLength(rows, fraction) {
    const {numerator, denominator} = fraction;
    return Number(BigInt(rows) * BigInt(numerator) / BigInt(denominator) + BigInt(fractionAdjustment(fraction)));
  }

  function fieldSize(axis, choice, fraction, subtractOne = widthSubtractOne) {
    if (hubTriangleFeed) {
      const {width: columns, height} = trianglePairGeometry;
      return {rows: 2 * height, columns, height, openWidth: false, openHeight: false, widthError: "", heightError: "", error: ""};
    }
    const rows = Number(size.value);
    if (selectedAssembly === "four") return fourPendulums.dimensions(rows);
    return measureField({
      rows, widthChoice: axis === "x" ? choice : width.value, heightChoice: axis === "y" ? choice : heightFactor?.value,
      widthFraction: axis === "x" ? fraction : fractions.x, heightFraction: axis === "y" ? fraction : fractions.y,
      widthSubtractOne: subtractOne,
      horizontal: isHorizontal() || usesVertexRoute(), vertical: isVertical() || usesVertexRoute(), rhombHeight: rhombRows(rows / 2)
    });
  }

  function measureField({rows, widthChoice, heightChoice, widthFraction, heightFraction, widthSubtractOne, horizontal, vertical, rhombHeight}) {
    const widthFactor = Number(widthChoice) || 2;
    const openWidth = horizontal && widthChoice === "unlimited";
    const openHeight = vertical && heightChoice === "unlimited";
    const heightMultiplier = Number(heightChoice) || (openHeight ? 2 : Math.max(2, widthFactor));
    const customWidth = widthChoice === "fraction", customHeight = heightChoice === "fraction";
    const requestedWidth = customWidth ? fractionLength(rows, widthFraction)
      : fieldLength(rows, widthFactor, presetWidthSubtractsOne(widthChoice, widthSubtractOne));
    const requestedHeight = customHeight ? fractionLength(rows, heightFraction)
      : fieldLength(rows, heightMultiplier);
    const rawColumns = horizontal ? requestedWidth : rows - 1;
    const rawHeight = vertical ? requestedHeight : rhombHeight;
    const cells = MayatnikEdgeFlow.MAX_CELLS;
    const widthLimit = clamp(Math.floor(cells / Math.max(1, rawHeight)), 1, maxFrame);
    const heightLimit = clamp(Math.floor(cells / Math.max(1, rawColumns)),
      horizontal && customWidth ? 1 : 8 * rows - 1, maxFrame);
    const widthError = customWidth && (requestedWidth < 1 || requestedWidth > widthLimit)
      ? "Дробь должна давать от 1 до " + formatter.format(widthLimit) + " столбцов." : "";
    const heightError = customHeight && (requestedHeight < 1 || requestedHeight > heightLimit)
      ? "Дробь должна давать от 1 до " + formatter.format(heightLimit) + " строк." : "";
    const columns = horizontal && customWidth ? clamp(rawColumns, 1, widthLimit) : rawColumns;
    const height = vertical && customHeight ? clamp(rawHeight, 1, heightLimit) : rawHeight;
    const error = (horizontal && widthError) || (vertical && heightError) || "";
    return {rows, columns, height, openWidth, openHeight, widthError, heightError, error};
  }

  function reset(shared, {legacyEdges = hubFour || shared?.version === 1, preparedField, savedRun, keepScale = false} = {}) {
    phasePreviews?.clear();
    pinnedRows = pendingRowPin = null;
    subframe = 0;
    pendingAnimatrix = null;
    fieldWave?.close();
    previousFrameBits = frameDifference = null;
    differenceAnchor = null;
    halfPhaseFocus = null;
    const initialScale = keepScale || (mainTab && selectedAssembly)
      ? view.scale : inline || hubFour || variantPane ? null : 1;
    sequenceSearch?.resetErasures();
    if (shared?.animatrix) sequenceSearch?.restoreManyErasures(shared);
    clearVertexFlash();
    resetStrobe();
    clearAreaFillHistory();
    pendingSharedView = shared ?? null;
    fieldResize = null;
    stop();
    fieldError = "";
    patternMarks = null;
    const {rows, columns, height, openWidth, openHeight, error} = fieldSize();
    fieldError = error;
    appliedSizes.x = width.value;
    appliedSizes.y = heightFactor?.value;
    legacyHorizontalEdges = legacyEdges;
    narrowPassField = null;
    openFieldWidth = openWidth;
    openFieldHeight = openHeight;
    if (preparedField) {
      field = preparedField;
      patternPainter = null;
    } else if (field?.W === columns && field.H === height) field.val.fill(-1);
    else {
      field = MAYATNIK.field(columns, height, "empty");
      patternPainter = null;
    }
    depth = rows / 2;
    builder?.fit();
    routeChanges = shared?.routes[0] ?? new Map([[0, options.wrap]]);
    verticalRouteChanges = shared?.routes[1] ?? new Map([[0, options.wrapY]]);
    reversalChanges = shared?.routes[2] ?? new Map([[0, options.reverseAtContact]]);
    bounceChanges = shared?.routes[3] ?? new Map([[0, options.bounceAtContact]]);
    insideBounceChanges = shared?.routes[4] ?? new Map([[0, options.bounceInsideAtContact]]);
    checkpoints = new Map();
    updateCheckpointBudget();
    normalSliderMax = savedRun?.sliderMax ?? Math.min(maxFrame, (isJoint() ? 4 : 2) * Math.max(columns, height) + 1);
    cycle = null;
    configureCycle();
    initializeRun();
    if (savedRun) {
      restoreCheckpoint(shared.frame, {...savedRun, width: field.W, height: field.H, bits: field.val});
      differenceAnchor = frame;
      if (cycle && savedRun.cycle) Object.assign(cycle, savedRun.cycle, {lap: shared.lap});
    }
    if (bookEnabled && frameSequenceActive() && !keepScale && !shared?.cameras?.[0]) fitBook();
    else fit(initialScale);
    fitCoin(keepScale ? coinView.scale : null);
    if (savedRun) {
      pendingAnimatrix = fieldWave ? shared?.animatrix ?? null : null;
      syncTransport();
      syncEdgeButtons();
      announcePosition();
      redraw();
      return;
    }
    if (shared) {
      seek(shared.frame, shared.lap);
      pendingAnimatrix = fieldWave ? shared.animatrix ?? null : null;
      return;
    }
    advanceFrame();
    syncTransport();
    syncEdgeButtons();
    announcePosition();
    redraw();
  }

  async function rebuildForParameters(preparedField, {keepRoutes = false, savedErasures} = {}) {
    const animatrix = fieldWave?.captureState();
    if (!animatrix) { reset(undefined, {preparedField, keepScale:draftTwo}); return; }
    const scene = captureShareScene();
    scene.animatrix = {...scene.animatrix, ...animatrix, sources:animatrix.sources.map(source => ({...source,
      lap:keepRoutes ? source.lap : 0}))};
    if (keepRoutes && savedErasures) scene.animatrix.erasures = savedErasures;
    if (!keepRoutes) {
      scene.lap = scene.animatrix.sourceLap = 0;
      scene.routes = ["wrap", "wrapY", "reverseAtContact", "bounceAtContact", "bounceInsideAtContact"]
        .map(name => new Map([[0, options[name]]]));
      delete scene.animatrix.erasures;
    } else scene.routes = scene.routes.map(changes => new Map(changes));
    // Explicit imports and Reset retain their normal semantics. Only a source
    // parameter edit carries the N starts, matrix pass and camera into reset.
    scene.frame = scene.animatrix.sourceFrame;
    // Controls have already changed their values. The last painted ready scene
    // supplies the old generator settings/routes for an exact failure rollback.
    const oldScene = waveReadyScene ?? captureShareScene();
    const previous = {scene:validateSharedScene(JSON.parse(JSON.stringify({...captureShareScene(),
      settings:oldScene.settings, routes:oldScene.routes}))),
      run:{...captureMotionState(), apexWave, sliderMax:normalSliderMax, cycle:cycle ? {...cycle} : null},
      checkpoints, erasureOrigin, search:sequenceSearch?.captureSession(), replayApexAfterWave,
      previousFrameBits, frameDifference, screenDifference, differenceAnchor, playing, playDirection, adjacentLoop};
    let snapshot = null, changed = false;
    const inert = root.inert, blockKeys = event => { event.preventDefault(); event.stopImmediatePropagation(); };
    try {
      fieldResize = null;
      snapshot = fieldWave.captureReadySnapshot(field.val.length + (preparedField?.val.length ?? 0));
      if (!snapshot) throw new Error("Дождитесь готового результата Аниматрицы.");
      previous.field = {W:field.W, H:field.H, val:field.val.slice()};
      libraryRestoring = true; root.inert = true;
      window.addEventListener("keydown", blockKeys, true);
      replayApexAfterWave = false; changed = true;
      reset(scene, {preparedField, keepScale:true, legacyEdges:legacyHorizontalEdges});
      while (pendingAnimatrix || pending || seekTarget !== null || fieldWave.busy)
        await new Promise(resolve => requestAnimationFrame(resolve));
      const ready = fieldWave.captureReadyState();
      if (!ready || ready.pass !== scene.animatrix.pass || ready.mode !== scene.animatrix.mode ||
          !sameWaveFlow(ready, scene.animatrix) ||
          ready.apexSeed !== (scene.animatrix.apexSeed ?? "source") ||
          ready.controlSource !== scene.animatrix.controlSource || ready.sources.length !== scene.animatrix.sources.length ||
          ready.sources.some((source, index) => source.frame !== scene.animatrix.sources[index].frame ||
            source.lap !== scene.animatrix.sources[index].lap)) {
        throw new Error(fieldError || "Не удалось пересчитать все блоки Аниматрицы.");
      }
      restoreSharedView(scene); pendingSharedView = null;
      save();
    } catch (error) {
      restore(previous.scene.settings);
      if (changed) {
        replayApexAfterWave = false;
        reset({...previous.scene, animatrix:undefined}, {preparedField:previous.field, savedRun:previous.run});
        fieldWave.restoreReadySnapshot(snapshot);
        previousFrameBits = previous.previousFrameBits; frameDifference = previous.frameDifference;
        screenDifference = previous.screenDifference; differenceAnchor = previous.differenceAnchor;
        playing = previous.playing; playDirection = previous.playDirection; adjacentLoop = previous.adjacentLoop;
        replayApexAfterWave = previous.replayApexAfterWave;
      } else {
        [routeChanges, verticalRouteChanges, reversalChanges, bounceChanges, insideBounceChanges] = previous.scene.routes;
      }
      sequenceSearch?.restoreSession(previous.search, field, waveSearchContext());
      checkpoints = previous.checkpoints; erasureOrigin = previous.erasureOrigin;
      configureCycle();
      if (cycle && previous.run.cycle) Object.assign(cycle, previous.run.cycle);
      restoreSharedView(previous.scene); pendingSharedView = null;
      fieldError = "Настройки не применены · " + (error.message || String(error));
      announcement.textContent = fieldError;
      save();
    } finally {
      if (snapshot) fieldWave.releaseReadySnapshot(snapshot);
      root.inert = inert; libraryRestoring = false;
      window.removeEventListener("keydown", blockKeys, true);
      rememberWaveReadyScene(); syncWaveSourceControls(); syncEdgeButtons(); syncTransport(); syncFrameSlider(); redraw();
    }
  }

  async function chooseFieldDimension(axis, value, fraction = fractions[axis], subtractOne = widthSubtractOne) {
    fieldWave?.pause();
    fieldResize = null;
    fieldError = "";
    stop();
    const select = fieldSizeSelects[axis];
    const {columns, height, error} = fieldSize(axis, value, fraction, subtractOne);
    if (error) {
      fieldError = error;
      redraw();
      return;
    }
    const active = usesVertexRoute() || (axis === "x" ? isHorizontal() : isVertical());
    const sameAdjustment = axis !== "x" ||
      presetWidthSubtractsOne(value, subtractOne) === presetWidthSubtractsOne(value, widthSubtractOne);
    if (selectedAssembly === "four" || !active || (select.value === value && fraction === fractions[axis] && sameAdjustment)) {
      fractions[axis] = fraction;
      if (axis === "x") widthSubtractOne = subtractOne;
      select.value = value;
      appliedSizes[axis] = value;
      syncEdgeButtons();
      save();
      redraw();
      return;
    }

    const choice = {};
    fieldResize = choice;
    if (recording) recording.cancelled = true;
    cycleNote.textContent = "Подготовка поля " + formatter.format(columns) + " × " + formatter.format(height) + "…";
    cycleNote.hidden = false;
    syncTransport();

    // Let the picker close before allocating; fill large arrays between UI tasks.
    const yieldToPage = () => new Promise(resolve => setTimeout(resolve, 0));
    await yieldToPage();
    if (fieldResize !== choice) return;
    if (!fieldWave?.values) {
      checkpoints.clear();
      narrowPassField = patternMarks = patternPainter = null;
    }
    let val;
    try {
      val = new Int8Array(columns * height);
      const chunk = 8 * 1024 * 1024;
      for (let start = 0; start < val.length; start += chunk) {
        val.fill(-1, start, Math.min(val.length, start + chunk));
        if (start + chunk < val.length) {
          await yieldToPage();
          if (fieldResize !== choice) return;
        }
      }
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      fieldResize = null;
      fieldError = "Браузеру не хватило памяти для поля такого размера. Поле сохранено.";
      syncTransport();
      redraw();
      return;
    }
    fractions[axis] = fraction;
    if (axis === "x") widthSubtractOne = subtractOne;
    select.value = value;
    rebuildForParameters({W: columns, H: height, val});
    save();
  }

  function narrowHorizontal() {
    return isHorizontal() && field.W < 2 * depth;
  }

  function horizontalMargin() {
    return legacyHorizontalEdges || openFieldWidth || narrowHorizontal() ? 0 : depth - 1;
  }

  function horizontalCenter() {
    return Math.floor((field.W - 1) / 2);
  }

  function upperTriangleOnly() {
    return fractalActive() || options.triangleOnly;
  }

  function fractalTileHeight(radius, level = options.fractalLevel) {
    return radius / 2 ** Math.min(level, 10, Math.floor(Math.log2(radius)));
  }

  function rhombRows(radius = depth) {
    if (fractalActive()) return radius + (options.fractalRhombs ? fractalTileHeight(radius) : 0);
    return upperTriangleOnly() ? radius : 2 * radius - Number(options.singleMiddleRow);
  }

  function narrowVertical() {
    return isVertical() && field.H < rhombRows();
  }

  function verticalFirst() {
    return narrowVertical() ? 1 - depth : 0;
  }

  function verticalPositions() {
    return narrowVertical() ? field.H : field.H - rhombRows() + 1;
  }

  function verticalCenter() {
    return verticalFirst() + Math.floor((verticalPositions() - 1) / 2);
  }

  function initializeRun() {
    rowLayout = null;
    holeCountPainter?.clear();
    apexWave = null;
    triangleLevelCache.delete(field);
    fieldAxisAOffset = 0;
    statisticsState = null;
    for (const {painter} of emptyFills) painter?.clear();
    if (!collectingWaveSource) sequenceSearch?.invalidate();
    invalidateContourRegions();
    firstPaintedRow = field.H;
    endPaintedRow = 0;
    initializeMotion();
    const centerX = horizontalCenter();
    const centerY = verticalCenter();
    jointPoints = [{center: centerX, top: centerY}, {center: centerX, top: centerY}];
    spiral = {x: 0, y: 0, leg: 0, walked: 0, length: 1};
    routeWrapY = verticalRouteChanges.get(0);
    if (isJoint()) return;
    if (horizontalMode() === "inward") {
      const first = openFieldWidth ? centerX - 2 * depth + 1 : horizontalMargin();
      branches[1] = {column: first, direction: 1};
      branches[0] = {column: field.W - 1 - first, direction: -1};
    }
    if (!isVertical()) return;
    const center = verticalCenter();
    if (verticalMotion.value === "inward") {
      const first = openFieldHeight ? center - depth + 1 : verticalFirst();
      const last = openFieldHeight ? center + rhombRows() - depth : verticalFirst() + verticalPositions() - 1;
      branches[1] = {column: first, direction: 1};
      branches[0] = {column: last, direction: -1};
    } else {
      branches[0].column = branches[1].column = center;
    }
  }

  function initializeMotion() {
    const anchor = horizontalCenter();
    column = anchor;
    branches = [{column: anchor, direction: 1}, {column: anchor, direction: -1}];
    routeWrap = routeChanges.get(0);
    routeReverse = reversalChanges.get(0);
    routeBounce = bounceChanges.get(0);
    routeInsideBounce = insideBounceChanges.get(0);
    bounceContactSide = 0;
    frame = 0;
  }

  function currentWrap() {
    const run = waveSourceRun();
    return routeChanges.get(run?.frame ?? frame) ?? run?.routeWrap ?? routeWrap;
  }

  function currentWrapY() {
    const run = waveSourceRun();
    return verticalRouteChanges.get(run?.frame ?? frame) ?? run?.routeWrapY ?? routeWrapY;
  }

  function changeRoute(wrap) {
    changeMotion(routeChanges, wrap);
  }

  function currentReverse() {
    const run = waveSourceRun();
    return reversalChanges.get(run?.frame ?? frame) ?? run?.routeReverse ?? routeReverse;
  }

  function currentBounce() {
    const run = waveSourceRun();
    return bounceChanges.get(run?.frame ?? frame) ?? run?.routeBounce ?? routeBounce;
  }

  function currentInsideBounce() {
    const run = waveSourceRun();
    return insideBounceChanges.get(run?.frame ?? frame) ?? run?.routeInsideBounce ?? routeInsideBounce;
  }

  function waveSourceRun() {
    return !privateRunDepth && !activeWaveBlock && fieldWave?.values ? fieldWave.blocks[fieldWave.sourceControl ?? 0]?.run : null;
  }

  function changeMotion(changes, value) {
    const source = waveSourceRun();
    if (source) {
      const previous = captureShareScene();
      const savedErasures = previous.animatrix?.erasures;
      if (savedErasures) {
        savedErasures.source = (savedErasures.source ?? []).filter(event => event.pass <= source.frame);
        savedErasures.events = savedErasures.events.filter(event =>
          previous.animatrix.sources[event.block].frame <= source.frame);
        savedErasures.next = savedErasures.next.map((next, index) =>
          previous.animatrix.sources[index].frame <= source.frame ? next : 0);
      }
      for (const at of changes.keys()) if (at >= source.frame) changes.delete(at);
      changes.set(source.frame, value);
      rebuildForParameters(undefined, {keepRoutes:true, savedErasures});
      return;
    }
    sequenceSearch?.discardErasuresAfter(frame);
    sequenceSearch?.restart();
    // A new choice at a rewound frame replaces the route from that point on.
    for (const at of changes.keys()) if (at >= frame) changes.delete(at);
    changes.set(frame, value);
    discardCheckpointsFrom(frame + 1);
    configureCycle();
  }

  function horizontalCycle(wrap, reverse) {
    const {W, H} = field;
    // Same fixed routes and starts as the published 160-variant calculation.
    const routePeriod = reverse ? 4 * (H - 1) : wrap ? 2 * W : 4 * (W - 1);
    const and = options.buildMode === "and";
    const start = and
      ? reverse ? 2 * (H - 1) : wrap ? 2 * W : 2 * (W - 1)
      : reverse ? H : W;
    const knownPeriod = and ? routePeriod : routePeriod * H / 2;
    return {start, routePeriod, knownPeriod};
  }

  function configureCycle() {
    gifControlsDirty = true;
    reportedCycle = null;
    // The first, centered pass is identical in both edge modes.
    const wrap = routeChanges.get(1) ?? routeChanges.get(0);
    const reverse = reversalChanges.get(1) ?? reversalChanges.get(0);
    if (builder?.active || sequenceSearch?.altersField() || selectedAssembly === "square" || selectedAssembly === "four" || fractalActive() || options.triangleOnly || options.singleMiddleRow || options.lowerPairXor || options.zeroBottomTip ||
        options.reflectedLowerInverse || options.middleRowMode !== "single" || alternatesDirection() || usesVertexRoute() ||
        [...bounceChanges.values()].some(Boolean) || [...insideBounceChanges.values()].some(Boolean) ||
        !["xor", "and"].includes(options.buildMode) || (!legacyHorizontalEdges && !reverse) || !["2", "4"].includes(width.value) ||
        widthSubtractOne === false ||
        isVertical() || horizontalMode() !== "pendulum" || splitAxis("x") ||
        [...reversalChanges].some(([at, value]) => at > 1 && value !== reverse) ||
        [...routeChanges].some(([at, value]) => at > 1 && value !== wrap)) {
      cycle = null;
      return;
    }
    const {start, routePeriod, knownPeriod} = horizontalCycle(wrap, reverse);
    reportedCycle = {start, returned: start + knownPeriod};
    if (options.buildMode === "and" || reverse || options.apexPaint) {
      cycle = null;
      return;
    }
    if (cycle?.wrap === wrap) return;
    // Keep live wrap/rewind behaviour separate from the known reference.
    const period = field.H <= 128 ? knownPeriod : 0;
    cycle = {wrap, start, routePeriod, period, lap: 0, reference: null};
  }

  function observeCycle() {
    if (!cycle || frame < cycle.start) return;
    const elapsed = frame - cycle.start;
    if (elapsed === 0 && !cycle.reference) {
      const bits = new Uint8Array(Math.ceil(field.val.length / 8));
      for (let i = 0; i < field.val.length; i++) {
        if (field.val[i] === 1) bits[i >> 3] |= 1 << (i & 7);
      }
      cycle.reference = {bits, column, branches: branches.map(branch => ({...branch}))};
      return;
    }
    const {reference, routePeriod} = cycle;
    if (!elapsed || !reference || elapsed % (cycle.period || routePeriod)) return;
    const geometryMatches = column === reference.column && branches.every((branch, i) =>
      branch.column === reference.branches[i].column && branch.direction === reference.branches[i].direction);
    const bitsMatch = geometryMatches && field.val.every((bit, i) => bit === ((reference.bits[i >> 3] >> (i & 7)) & 1));
    if (!bitsMatch) {
      cycle.period = 0;
      return;
    }
    cycle.period = elapsed;
    cycle.lap++;
    checkpoints.delete(frame);
    frame = cycle.start;
    if (seekTarget !== null) seekTarget = cycle.start + (seekTarget - cycle.start) % elapsed;
    announcePosition();
  }

  function syncRhombCopyButton() {
    const copyButton = byId("romb-copy-rhombs");
    if (copyButton) {
      const reason = rhombCopiesUnavailable();
      copyButton.disabled = !!reason || !!recording || !!liveRecorder?.active;
      copyButton.setAttribute("aria-pressed", String(showRhombCopies && !reason));
      copyButton.title = reason || "Копии ромбов: левый сверху, правый снизу, без поворота и отражения";
      copyButton.setAttribute("aria-label", copyButton.title);
    }
  }

  function syncEdgeButtons() {
    builder?.sync();
    syncRhombCopyButton();
    syncPhaseOrder();
    if (mainTab) {
      const recordingLive = !!liveRecorder?.active;
      for (const [id, button] of assemblyButtons) {
        if (!button) continue;
        const unavailable = assemblyUnavailable(id);
        button.disabled = !!unavailable || recordingLive;
        button.title = unavailable || button.dataset.assemblyHelp;
        button.setAttribute("aria-pressed", String(selectedAssembly === id && !unavailable));
      }
      if (assemblyOnlyButton) {
        assemblyOnlyButton.disabled = !selectedAssembly || recordingLive;
        assemblyOnlyButton.setAttribute("aria-pressed", String(!!isolatedAssembly()));
      }
      if (sideLayoutPicker) {
        sideLayoutPicker.hidden = selectedAssembly !== "sides";
        const disabled = sideLayoutPicker.hidden || recordingLive;
        sideLayoutSummary.setAttribute("aria-disabled", String(disabled));
        if (disabled && sideLayoutPicker.open) sideLayoutPicker.open = false;
        for (const [index, button] of sideTileButtons.entries()) {
          const number = String(sideTileOrder[index] + 1), label = button.firstElementChild;
          if (label.textContent !== number) label.textContent = number;
          const {mirrored, turned} = sideTileTransforms[index];
          const labelText = `Ромб ${number} ${button.dataset.position}` +
            (mirrored ? ", отражён сверху вниз" : "") + (turned ? ", повёрнут на 180°" : "");
          button.setAttribute("aria-label", labelText);
          button.title = labelText;
          button.disabled = disabled;
        }
      }
      syncSidePaletteControls();
      if (centerOptions) centerOptions.hidden = selectedAssembly !== "center";
      if (centerExtendButton) {
        centerExtendButton.disabled = recordingLive;
        centerExtendButton.setAttribute("aria-pressed", String(centerExtended));
      }
      if (centerLevelInput) {
        centerLevelInput.disabled = recordingLive;
        centerLevelInput.value = centerLevel;
      }
      if (centerCornersButton) {
        centerCornersButton.disabled = recordingLive;
        centerCornersButton.setAttribute("aria-pressed", String(centerCorners));
      }
      centerSeamsButton?.setAttribute("aria-pressed", String(centerSeamColors));
      centerFramesButton?.setAttribute("aria-pressed", String(showCenterFrames));
      for (const {id, label, select, picker} of centerPickers) {
        select.value = centerPieces[id];
        select.disabled = selectedAssembly !== "center";
        const choice = centerChoices[select.value];
        picker.dataset.fixedLabel = `${label} · ${choice === "Отражение" ? "Отраж." : choice}`;
      }
    }
    if (hubScene && !hubTriangleFeed && sentFractalState !== fractalActive()) {
      sentFractalState=fractalActive();
      window.parent.postMessage({type:"zerk-hub-fractal-state",active:sentFractalState},hubTargetOrigin);
    }
    // Standalone information lives only in the diamond panel; Hub retains its own readout.
    frameLabel.hidden = !(hubScene || hubFour) || !options.showFrameInfo;
    areaFillButton?.setAttribute("aria-pressed", String(options.largeAreaFill));
    holeCountButton?.setAttribute("aria-pressed", String(options.colorHoleCounts));
    if (holeCountShiftButton) {
      const first = holeCountShift % holePaletteSize() + 1;
      const label = `Сдвинуть порядок цветов дырок. Сейчас первым идёт цвет №${first}.`;
      holeCountShiftButton.title = label;
      holeCountShiftButton.setAttribute("aria-label", label);
    }
    for (const {key, button} of [...emptyFills, ...sideGapDirections]) button?.setAttribute("aria-pressed", String(options[key]));
    for (const [key, button] of Object.entries(edgeButtons)) {
      if (!button) continue;
      const pressed = String(optionEnabled(key));
      if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    }
    patternPalette.hidden = false;
    const symmetryOn = options.patternColors && patternArea.value === "patterns";
    symmetryButton?.setAttribute("aria-pressed", String(symmetryOn));
    if (!symmetryOn) beforeSymmetry = null;
    patternBasicButton.setAttribute("aria-pressed", String(options.patternColors && !patternThirdMode));
    patternThirdButton.setAttribute("aria-pressed", String(options.patternColors && patternThirdMode && !patternFourthMode));
    patternFourthButton.setAttribute("aria-pressed", String(options.patternColors && patternFourthMode));
    patternAxisPicker.hidden = false;
    patternFourthPicker.hidden = false;
    transitionPaletteBox.hidden = false;
    if (transitionLevelsInput) transitionLevelsInput.disabled = !options.patternColors || !options.patternTransitions;
    axisSearchButton.setAttribute("aria-pressed",String(options.searchAxes));
    axisSearchMinimum.value=String(axisSearch.minimum);
    const cornerView = options.cornerPhases && !options.cornerGrid && !options.cornerRhombs;
    const tipsDownAvailable = fixedTriangleCornerPhases();
    const tipsDown = tipsDownAvailable && options.cornerTipsDown;
    cornerPhasesButton.setAttribute("aria-pressed", String(cornerView && !tipsDown));
    if (cornerTipsDownButton) {
      cornerTipsDownButton.disabled = !tipsDownAvailable;
      cornerTipsDownButton.setAttribute("aria-pressed", String(cornerView && tipsDown));
    }
    phaseGridButton.setAttribute("aria-pressed",String(options.cornerPhases && options.cornerGrid));
    phaseRhombsButton?.setAttribute("aria-pressed",String(options.cornerPhases && options.cornerRhombs && options.cornerRhombBlend === "off"));
    for (const button of phaseRhombBlendButtons) button.setAttribute("aria-pressed",String(options.cornerPhases && options.cornerRhombs && options.cornerRhombBlend===button.dataset.rombPhaseBlend));
    for(const button of axisSearchFilters) button.setAttribute("aria-pressed",
      String(!!(axisSearch[button.dataset.axisSearchFilter] & Number(button.dataset.axisSearchBit))));
    if(!options.searchAxes) axisSearchCount.textContent="Найдено: 0";
    adjacentFillButton.setAttribute("aria-pressed", String(options.adjacentFill));
    apexPaintButton?.setAttribute("aria-pressed", String(options.apexPaint && !options.apexPaintPrevious));
    previousApexPaintButton?.setAttribute("aria-pressed", String(options.apexPaint && options.apexPaintPrevious));
    triangleLevelsButton?.setAttribute("aria-pressed", String(options.triangleLevels));
    patternArea.disabled = !options.patternColors && !options.adjacentFill && !options.apexPaint && !options.searchAxes;
    edgeButtons.patternOnly.disabled = !options.patternColors;
    edgeButtons.patternTransitions.disabled = !options.patternColors;
    patternExcludeTopButton.disabled = !options.patternColors;
    syncColorPickers();
    patternExcludeTopButton?.setAttribute("aria-pressed", String(options.patternExcludeTop));
    if (patternSkipRowsInput) patternSkipRowsInput.disabled = !options.patternColors || !options.patternExcludeTop;
    const axesMask = patternAxisMask ?? (frame ? rowAxisGeometry(fieldWave?.source ?? field).primary?.kind : null) ?? 2;
    for (const button of patternAxisButtons) {
      const active = options.patternColors && (axesMask & Number(button.dataset.rombColorAxis));
      button.setAttribute("aria-pressed", String(Boolean(active)));
    }
    if (patternSideColumnsButton) {
      patternSideColumnsButton.disabled = !options.patternColors || !(axesMask & 2);
      patternSideColumnsButton.setAttribute("aria-pressed", String(options.patternSideColumns && !patternSideColumnsButton.disabled));
    }
    edgeButtons.counterStep.disabled = isVertical() || fractalActive();
    exactZoomButton?.setAttribute("aria-pressed", String(zoomMode === "fixed"));
    reducedZoomButton?.setAttribute("aria-pressed", String(zoomMode === "compare" && (!frameSequenceActive() || multiplePhaseView())));
    plainZoomButton?.setAttribute("aria-pressed", String(zoomMode === "plain"));
    fixedExactZoomButton?.setAttribute("aria-pressed", String(zoomMode === "locked"));
    syncScaleModeCluster();
    if (turnFieldButton && fieldTurn && fieldBoard.dataset.quarterTurns !== String(fieldQuarterTurns)) {
      fieldBoard.dataset.quarterTurns = String(fieldQuarterTurns);
      turnFieldButton.hidden = false;
      fieldAngleLabel.textContent = fieldQuarterTurns * 90 + "°";
      turnFieldButton.title = "Повернуть всё поле на 90° по часовой стрелке. Текущий угол " + fieldAngleLabel.textContent + ".";
      turnFieldButton.setAttribute("aria-label", turnFieldButton.title);
      turnFieldButton.setAttribute("aria-pressed", String(fieldQuarterTurns !== 0));
    }
    if (fieldBoard.dataset.fieldBackground !== fieldBackground) fieldBoard.dataset.fieldBackground = fieldBackground;
    for (const button of fieldBackgroundButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.rombBackground === fieldBackground));
    }
    overviewButton?.setAttribute("aria-pressed", String(showOverview));
    const showReadout = showStatistics;
    statisticsButton?.setAttribute("aria-pressed", String(showReadout));
    if (fieldReadout) {
      fieldReadout.hidden = !showReadout;
      const dialog = fieldReadout.closest("dialog");
      if (dialog && dialog.open !== showReadout) {
        if (showReadout) {
          dialog.showModal();
          fieldReadout.scrollTop = 0;
          if (mobileDraft?.matches) shadeUnusedControls(true);
        } else {
          shadeUnusedControls(false);
          dialog.close();
        }
      }
      if (fieldReadout.hasAttribute("data-builder")!==!!builder?.active) {
        fieldReadout.toggleAttribute("data-builder",!!builder?.active);
        byId("romb-field-readout-title").textContent=builder?.active ? "Итог конструкции" : "Сведения";
        if (statisticsButton) {
          const title=builder?.active ? "Показать итог конструкции" : "Показать сведения о постройке";
          statisticsButton.title=title;
          statisticsButton.setAttribute("aria-label",title);
        }
      }
      statisticsButton?.setAttribute("aria-expanded", String(showReadout));
    }
    fieldAxisAButton?.setAttribute("aria-pressed", String(showFieldAxisA));
    bitDigitsButton?.setAttribute("aria-pressed", String(showBitDigits));
    bitCentersButton?.setAttribute("aria-pressed", String(showBitCenters));
    bitGridButton?.setAttribute("aria-pressed", String(showBitGrid));
    if (bitGridButton && bitGridButton.hidden === showBitCenters) {
      bitGridButton.hidden = !showBitCenters;
      if (showBitCenters) openBitMarkShortcuts?.();
    }
    bitContoursButton?.setAttribute("aria-pressed", String(showBitContours));
    cellContoursButton?.setAttribute("aria-pressed", String(showCellContours));
    cellContourFilter.hidden = false;
    for (const button of cellContourButtons) button.disabled = !showCellContours;
    for (const [buttons, mask] of [[cellContourButtons, cellContourBits], [contourFillBitButtons, contourFillBits]]) {
      buttons.forEach((button, bit) => {
        button.setAttribute("aria-pressed", String(Boolean(mask & (1 << bit))));
      });
    }
    contourFillButton?.setAttribute("aria-pressed", String(showContourFill));
    contourFillFilters.hidden = false;
    for (const button of contourFillFilters.querySelectorAll("button")) button.disabled = !showContourFill;
    contourFillOnlyButton.setAttribute("aria-pressed", String(contourFillOnly));
    contourPalettePanel.hidden = !contourPaletteOpen;
    contourPaletteButton.setAttribute("aria-expanded", String(contourPaletteOpen));
    contourPaletteButton.classList.toggle("gz-on", contourPaletteOpen);
    for (const button of contourFillColorButtons) {
      const index = Number(button.dataset.rombFillColor) - 1;
      button.setAttribute("aria-pressed", String(Boolean(contourFillColors & (1 << index))));
      const swatch = button.firstElementChild;
      const tone = contourPalette[index].value;
      if (swatch.dataset.tone !== tone) {
        swatch.dataset.tone = tone;
        swatch.style.backgroundColor = tone;
      }
    }
    diagonalFillButton?.setAttribute("aria-pressed", String(showDiagonalFill));
    diagonalPaletteBox.hidden = false;
    gifCropButton?.setAttribute("aria-pressed", String(view.gifCrop.enabled));
    if (gifCropButton) gifCropButton.disabled = !!liveRecorder?.active;
    if (hubScene && !hubTriangleFeed) {
      const available = canHideLiveFrames();
      if (available !== sentCropShortcut) {
        sentCropShortcut = available;
        window.parent.postMessage({type:"zerk-hub-crop-shortcut", available}, hubTargetOrigin);
      }
    }
    syncGifCropLockButton(gifCropLockButton, view);
    for (const button of buildModeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.rombBuildMode === options.buildMode));
    }
    strobeBitsButton?.setAttribute("aria-pressed", String(strobeBits));
    strobePaintButton?.setAttribute("aria-pressed", String(strobePaint));
    const hasStrobeChannel = strobeBits || strobePaint;
    strobeAutoButton?.setAttribute("aria-pressed", String(strobeAuto && hasStrobeChannel));
    if (strobeManualButton) {
      strobeManualButton.disabled = !draftTwo && !hasStrobeChannel;
      strobeManualButton.setAttribute("aria-pressed", String(!strobeAuto && strobe.manual && hasStrobeChannel));
    }
    if (document.activeElement !== strobeNumeratorInput && strobeNumeratorInput.valueAsNumber !== strobeNumerator) strobeNumeratorInput.value = strobeNumerator;
    if (document.activeElement !== strobeDenominatorInput && strobeDenominatorInput.valueAsNumber !== strobeDenominator) strobeDenominatorInput.value = strobeDenominator;
    updateStrobeFrequencyWidth();
    vertexFlashButton?.setAttribute("aria-pressed", String(showVertexFlash));
    vertexMeetingButton?.setAttribute("aria-pressed", String(showVertexMeetingPoints));
    vertexOutlineButton?.setAttribute("aria-pressed", String(fieldFramesVisible()));
    coinSquareButton?.setAttribute("aria-pressed", String(options.coinSquare));
    rowColorsButton?.setAttribute("aria-pressed", String(alternateRowColors));
    packRowsButton?.setAttribute("aria-pressed", String(packRows));
    fieldUnfoldButton?.setAttribute("aria-pressed", String(fieldUnfold.enabled));
    for (const button of fieldUnfoldChoices) {
      const key = button.dataset.fieldUnfold;
      const selected = key === "original" ? !fieldUnfold.enabled :
        key === "up" || key === "down" ? fieldUnfold.enabled && fieldUnfold.upward === (key === "up") :
        fieldUnfold[key];
      button.setAttribute("aria-pressed", String(selected));
    }
    for (const button of rowVisibilityButtons) {
      const selected = rowVisibility === button.dataset.rombRowVisibility;
      button.setAttribute("aria-pressed", String(rowVisibility === "all" || selected));
      button.setAttribute("aria-disabled", String(selected));
    }
    for (const button of boardVisibilityButtons) {
      const selected = boardVisibility === button.dataset.boardVisibility;
      button.setAttribute("aria-pressed", String(boardVisibility === "all" || selected));
      button.setAttribute("aria-disabled", String(selected));
    }
    for (const button of rowFillButtons) button.setAttribute("aria-pressed", String(rowFill === button.dataset.rowFill));
    syncRowPin();
    boardPreviousButton?.setAttribute("aria-pressed", String(boardPrevious));
    for (const button of checkerButtons) {
      button.setAttribute("aria-pressed", String(Boolean(hiddenCheckerBits & (1 << button.dataset.rombHideChecker))));
    }
    if (frameDifferenceButton) {
      frameDifferenceButton.hidden = !mainTab;
      frameDifferenceButton.disabled = !!selectedAssembly;
      frameDifferenceButton.setAttribute("aria-pressed", String(showFrameDifference));
      if (!frameDifferenceButton.dataset.help) frameDifferenceButton.dataset.help = frameDifferenceButton.title;
      frameDifferenceButton.title = showFrameDifference && frame === differenceAnchor
        ? frameDifferenceButton.dataset.help + " У опорного кадра нет сохранённого предыдущего. Сделайте шаг вперёд."
        : frameDifferenceButton.dataset.help;
    }
    if (fractalGroup) {
      fractalUpperButton.setAttribute("aria-pressed", String(options.fractalUpper));
      fractalLowerButton?.setAttribute("aria-pressed", String(options.fractalLower));
      for (const button of fractalDownButtons) button.setAttribute("aria-pressed", String(button.dataset.rombFractalDown === options.fractalDownMode));
      if (fractalLowerRateInput && document.activeElement !== fractalLowerRateInput) fractalLowerRateInput.value = fractalLowerRateLabel();
      fractalLevelInput.disabled = !fractalActive();
      fractalTierColorsButton.setAttribute("aria-pressed", String(fractalActive() && alternateFractalTiers));
      fractalTierColorsButton.disabled = !fractalActive();
      if (fractalMirrorFixedButton && fractalMirrorLiveButton && fractalMirrorRuleButton) {
        fractalMirrorFixedButton.disabled = fractalMirrorLiveButton.disabled = !options.fractalUpper;
        fractalMirrorFixedButton.setAttribute("aria-pressed", String(options.fractalUpper && fractalMirrorMode === "fixed"));
        fractalMirrorLiveButton.setAttribute("aria-pressed", String(options.fractalUpper && fractalMirrorMode === "live"));
        fractalMirrorRuleButton.disabled = !options.fractalUpper || fractalMirrorMode !== "live";
        const name = fractalMirrorRules[fractalMirrorRule];
        const label = "Операция живого зеркала — " + name;
        if (fractalMirrorRuleButton.getAttribute("aria-label") !== label) {
          fractalMirrorRuleButton.querySelector(".gz-nm").textContent = name;
          fractalMirrorRuleButton.setAttribute("aria-label", label);
        }
      }
      fractalLevelInput.max = fractalLevelLimit();
      if (fractalLevelInput.valueAsNumber !== fractalLevel()) fractalLevelInput.value = fractalLevel();
    }
    triangleButton.disabled = fractalActive();
    triangleButton.setAttribute("aria-pressed", String(builder?.active ? builder.side==="top" : options.triangleOnly && triangleSide() === "both"));
    for (const button of triangleSideButtons) {
      button.disabled = fractalActive();
      button.setAttribute("aria-pressed", String((builder?.active ? builder.side : triangleSide()) === button.dataset.rombTriangleSide));
    }
    reflectedLowerButton.disabled = fractalActive() || options.triangleOnly;
    reflectedLowerButton.setAttribute("aria-pressed", String(!options.lowerPairXor && !options.reflectedLowerInverse));
    if (lowerLeftTurnButton) {
      lowerLeftTurnButton.disabled = !canTurnLowerLeft();
      lowerLeftTurnButton.setAttribute("aria-pressed", String(options.lowerLeftTurn && !lowerLeftTurnButton.disabled));
      lowerLeftTurnButton.title = lowerLeftTurnButton.disabled
        ? "Доступно для целого ромба с одной средней строкой, попарным XOR снизу и обычным ходом от верхней вершины"
        : "От центра вниз скопировать биты левой половины среднего ряда и строить XOR влево";
    }
    reflectedLowerInverseButton.disabled = reflectedLowerButton.disabled || selectedAssembly === "four";
    reflectedLowerInverseButton.setAttribute("aria-pressed", String(options.reflectedLowerInverse));
    for (const [button, mode] of middleRowButtons) {
      button.disabled = reflectedLowerInverseButton.disabled || (mode === "duplicate" && options.lowerPairXor);
      button.setAttribute("aria-pressed", String(!button.disabled && options.middleRowMode === mode));
    }
    alternateDirectionButton.disabled = !canAlternateDirection();
    alternateDirectionButton.setAttribute("aria-pressed", String(alternatesDirection()));
    const combinedVertices = combinedVertexRoutes.includes(options.vertexRoute);
    for (const button of vertexRouteButtons) {
      button.disabled = fractalActive();
      const route = button.dataset.rombVertexRoute;
      button.setAttribute("aria-pressed", String(route === options.vertexRoute ||
        (combinedVertices && (route === "cw" || route === "ccw"))));
    }
    if (vertexCombinedControls) vertexCombinedControls.hidden = !combinedVertices;
    for (const button of vertexCombinedButtons) {
      button.disabled = fractalActive();
      button.setAttribute("aria-pressed", String(button.dataset.rombVertexCombined === options.vertexRoute));
    }
    for (const [button, key] of [[vertexAntistepButton, "vertexAntistep"], [vertexBothSidesButton, "vertexBothSides"]]) {
      button.disabled = fractalActive() || !usesVertexRoute();
      button.setAttribute("aria-pressed", String(usesVertexRoute() && options[key]));
    }
    const both = isJoint();
    for (const [key, select, id] of [["x", horizontalMotion, "romb-horizontal-enabled"], ["y", verticalMotion, "romb-vertical-enabled"]]) {
      if (!select) continue;
      const active = !fractalActive() && select.value !== "off";
      if (halves[key]) halves[key].disabled = !active;
      for (const button of halfButtons[key]) {
        button.disabled = !active;
        button.setAttribute("aria-pressed", String(button.value === (halves[key]?.value || "together")));
      }
      if (active) rememberedModes[key] = select.value;
      const toggle = byId(id);
      if (toggle) {
        toggle.disabled = fractalActive();
        toggle.setAttribute("aria-pressed", String(active));
      }
      if (fieldSizeSelects[key]) fieldSizeSelects[key].disabled = fractalActive();
      select.disabled = both || fractalActive();
      select.title = both ? "При двух включённых осях движение задаёт общий маршрут. Этот одноосевой вариант сохранён."
        : key === "x" ? "Горизонтальный ход половин или целого ромба" : "Вертикальный ход половин или целого ромба";
    }
    if (byId("romb-route-group")) byId("romb-route-group").hidden = !both;
    if (hubScene) size.disabled = !!recording || !!liveRecorder?.active || !!fieldResize;
    syncSelectPickers(both);
    verticalWrapButton?.setAttribute("aria-pressed", String(!openFieldHeight && currentWrapY()));
    if (verticalWrapButton) verticalWrapButton.disabled = !isVertical() || openFieldHeight;
    const openWidth = openFieldWidth;
    edgeButtons.wrap.disabled = !isHorizontal() || openWidth;
    edgeButtons.joinLeft.disabled = edgeButtons.joinRight.disabled = openWidth || fractalActive();
    edgeButtons.reverseAtContact.disabled = !pairedMotion();
    if (edgeButtons.bounceAtContact) {
      const unavailable = bounceUnavailable();
      edgeButtons.bounceAtContact.disabled = !!unavailable;
      edgeButtons.bounceAtContact.title = unavailable ||
        "Отскок: при сближении ромбы отражаются друг от друга; меняются ход фигур и расчёт узора. Имеет приоритет над Разворотом.";
    }
    if (edgeButtons.bounceInsideAtContact) {
      const unavailable = bounceUnavailable(true);
      edgeButtons.bounceInsideAtContact.disabled = !!unavailable;
      edgeButtons.bounceInsideAtContact.title = unavailable ||
        "Внутренний отскок: пересекающиеся ромбы отражаются от рамок при расхождении и остаются внутри контакта. Меняет ход и узор. Обе половины вместе отражают со стороны входа; имеют приоритет над Разворотом.";
    }
    syncMirrors();
  }

  function optionEnabled(key) {
    if (key === "wrap") return !openFieldWidth && currentWrap();
    if (key === "joinLeft" || key === "joinRight") return !fractalActive() && !openFieldWidth && options[key];
    if (key === "reverseAtContact") return currentReverse();
    if (key === "bounceAtContact") return outerBounceActive();
    if (key === "bounceInsideAtContact") return insideBounceActive();
    return options[key];
  }

  function separation() {
    return Math.abs(branches[0].column - branches[1].column);
  }

  function moveBranch(branch, positions, first, wrap) {
    if (!frame || positions === 1) return false;
    const previous = branch.column;
    const next = previous + branch.direction;
    branch.column = positions === null ? next : first + MayatnikEdgeFlow.mapColumn(next - first, positions, !wrap);
    if (!wrap && branch.column !== next) branch.direction *= -1;
    return Math.abs(branch.column - previous) === 1;
  }

  function buildPass(upperColumn, lowerColumn, mode, upperTop = 0, lowerTop = 0,
      corner = vertexCorner(options.vertexRoute, options.triangleOnly, frame)) {
    invalidateContourRegions();
    const radius = depth - 1;
    const foldX = foldsPassHorizontally() && (Math.min(upperColumn, lowerColumn) < radius ||
      Math.max(upperColumn, lowerColumn) + radius >= field.W);
    const rows = rhombRows();
    const top = options.triangleOnly ? upperTop : Math.min(upperTop, lowerTop + depth);
    const bottom = options.triangleOnly ? upperTop + rows : Math.max(upperTop + depth, lowerTop + rows);
    const foldY = narrowVertical() && (top < 0 || bottom > field.H);
    firstPaintedRow = foldY ? 0 : Math.min(firstPaintedRow, top);
    endPaintedRow = foldY ? field.H : Math.max(endPaintedRow, bottom);
    const fromBottom = corner === 3 ||
      (alternatesDirection() && frame % 2 === 1);
    const draw = options.triangleOnly && options.vertexRoute === "baseUp" ? drawBaseUpTriangle
      : fromBottom ? drawUpwardPass : drawPass;
    if (foldX || foldY || triangleSide() !== "both") {
      drawNarrowPass(upperColumn, lowerColumn, mode, upperTop, lowerTop, foldX, draw, corner);
    } else {
      draw(field, depth, upperColumn, lowerColumn, mode, upperTop, lowerTop, options, corner);
    }
    if (initialApexSeeds) {
      let x = upperColumn, y = upperTop;
      if (fromBottom) {
        x = lowerColumn;
        y = lowerTop + rows - 1;
      } else if (corner === 1 || corner === 2) {
        x += (corner === 1 ? 1 : -1) * radius;
        y += radius;
      }
      if (foldX) x = MayatnikEdgeFlow.mapColumn(x, field.W, !routeWrap);
      if (foldY) y = MayatnikEdgeFlow.mapColumn(y, field.H, !routeWrapY);
      if (x >= 0 && x < field.W && y >= 0 && y < field.H) initialApexSeeds.add(y * field.W + x);
    }
  }

  function canAlternateDirection() {
    return !upperTriangleOnly() && !usesVertexRoute() &&
      (options.buildMode === "xor" || options.buildMode === "xnor");
  }

  function canTurnLowerLeft() {
    return draftTwo && !hubFour && !hubTriangleFeed && !upperTriangleOnly() && selectedAssembly !== "four" &&
      options.singleMiddleRow && options.lowerPairXor &&
      options.buildMode === "xor" && options.vertexRoute === "ordinary" && !options.alternateXor;
  }

  function alternatesDirection() {
    return options.alternateXor && canAlternateDirection();
  }

  function usesVertexRoute() {
    return !fractalActive() && options.vertexRoute !== "ordinary";
  }

  function usesVertexSides() {
    return usesVertexRoute() && options.vertexBothSides;
  }

  function foldsPassHorizontally() {
    return narrowHorizontal() || (usesVertexRoute() && !openFieldWidth);
  }

  function vertexSequence(order, triangleOnly) {
    return (triangleOnly && triangleVertexOrders[order]) || vertexOrders[order];
  }

  function vertexCorner(order, triangleOnly, at) {
    const corners = vertexSequence(order, triangleOnly);
    return corners[at % corners.length];
  }

  function triangleSide() {
    return options.triangleOnly && !fractalActive() ? options.triangleSide : "both";
  }

  function drawNarrowPass(upperColumn, lowerColumn, mode, upperTop, lowerTop, foldX, draw, corner) {
    const {W, H, val} = field;
    const rows = rhombRows();
    const padding = foldX ? depth - 1 : 0;
    const side = triangleSide();
    const startColumn = side === "both" ? -padding : Math.max(-padding, upperColumn - depth + 1);
    const endColumn = side === "both" ? W + padding : Math.min(W + padding, upperColumn + depth);
    const wide = endColumn - startColumn;
    const copyLeft = Math.max(0, startColumn), copyRight = Math.min(W, endColumn);
    if (narrowPassField?.W !== wide || narrowPassField.H !== rows) {
      narrowPassField = MAYATNIK.field(wide, rows, "empty");
    }
    const working = narrowPassField.val;
    working.fill(-1);
    for (let row = 0; row < rows; row++) {
      const from = (row < depth ? upperTop : lowerTop) + row;
      if (from >= 0 && from < H) {
        working.set(val.subarray(from * W + copyLeft, from * W + copyRight), row * wide + copyLeft - startColumn);
      }
    }
    // Use the usual neighbors across the center during this pass, then write only the selected half.
    draw(narrowPassField, depth, upperColumn - startColumn, lowerColumn - startColumn, mode, 0, 0, options, corner);

    for (const fold of [false, true]) {
      for (let row = 0; row < rows; row++) {
        const upper = row < depth;
        const center = upper ? upperColumn : lowerColumn;
        const radius = upper ? row : rows - 1 - row;
        const left = side === "right" ? center + (radius & 1) : center - radius;
        const right = side === "left" ? center - (radius & 1) : center + radius;
        const step = row === depth - 1 && options.middleRowMode === "solid" && !options.triangleOnly ? 1 : 2;
        const first = left < 0 ? (step === 1 ? 0 : left & 1) : left;
        const destinationRow = (upper ? upperTop : lowerTop) + row;
        const outside = destinationRow < 0 || destinationRow >= H;
        const source = row * wide - startColumn;
        if (!fold) {
          if (!outside) {
            const world = destinationRow * W;
            for (let c = first; c <= right && c < W; c += step) val[world + c] = working[source + c];
          }
          continue;
        }
        if (!outside && (!foldX || (left >= 0 && right < W))) continue;
        const world = MayatnikEdgeFlow.mapColumn(destinationRow, H, !routeWrapY) * W;
        const start = foldX ? left : first;
        const end = foldX ? right : Math.min(right, W - 1);
        for (let c = start; c <= end; c += step) {
          if (!outside && c >= 0 && c < W) continue;
          const bit = working[source + c];
          if (bit < 0) continue;
          const i = world + MayatnikEdgeFlow.mapColumn(c, W, !routeWrap);
          val[i] = MAYATNIK.accumulateBit(val[i], bit, mode);
        }
      }
    }
  }

  function neighboringXor(bits, row, column, width) {
    const left = column - 1, right = column + 1;
    const leftBit = left >= 0 && left < width && bits[row + left] === 1;
    const rightBit = right >= 0 && right < width && bits[row + right] === 1;
    return leftBit ^ rightBit;
  }

  function drawCornerCone(field, center, tipRow, length, corner, mode) {
    const {W, H, val} = field;
    const sign = corner === 1 ? 1 : -1;
    const apexX = center + sign * (length - 1);
    const apexY = tipRow + length - 1;
    const apex = apexY * W + apexX;
    if (apexX < 0 || apexX >= W || apexY < 0 || apexY >= H) return;
    if (val[apex] === -1) val[apex] = 1;
    // Follow the triangular lattice from the chosen corner to the opposite side.
    // One edge is horizontal and the other leads toward the original tip.
    for (let row = 1; row < length; row++) {
      let x = apexX - 2 * sign * row;
      let y = apexY;
      for (let step = 0; step <= row; step++, x += sign, y--) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const across = x + 2 * sign, towardTip = x + sign, parentY = y + 1;
        const a = (row === 1 && step === 0) || (across >= 0 && across < W && val[y * W + across] === 1);
        const b = (row === 1 && step === 1) ||
          (towardTip >= 0 && towardTip < W && parentY < H && val[parentY * W + towardTip] === 1);
        const i = y * W + x;
        val[i] = MAYATNIK.accumulateBit(val[i], a ^ b, mode);
      }
    }
  }

  function drawBaseUpTriangle({W, val}, depth, center, _lowerColumn, mode, top) {
    const radius = depth - 1;
    const left = center - radius;
    const base = (top + radius) * W;
    for (let c = left < 0 ? left & 1 : left; c <= center + radius && c < W; c += 2) {
      const i = base + c;
      if (val[i] < 0) val[i] = MAYATNIK.seedConeBit(radius, (c - left) / 2);
    }
    for (let r = radius - 1; r >= 0; r--) {
      const row = (top + r) * W;
      const start = center - r;
      for (let c = start < 0 ? start & 1 : start; c <= center + r && c < W; c += 2) {
        const i = row + c;
        val[i] = MAYATNIK.accumulateBit(val[i], neighboringXor(val, row + W, c, W), mode);
      }
    }
  }

  function drawUpwardPass(field, depth, upperColumn, lowerColumn, mode, upperTop, lowerTop, passOptions) {
    const {singleMiddleRow, lowerPairXor, middleRowMode} = passOptions;
    const {W, val} = field;
    const lowerLast = depth - 1 - Number(singleMiddleRow);
    const bottomRow = (lowerTop + depth + lowerLast) * W;
    const apex = bottomRow + lowerColumn;
    if (val[apex] === -1) val[apex] = 1;
    for (let r = 1; r <= lowerLast; r++) {
      const row = bottomRow - r * W;
      const left = lowerColumn - r;
      const right = Math.min(lowerColumn + r, W - 1);
      for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
        const i = row + c;
        val[i] = MAYATNIK.accumulateBit(val[i], neighboringXor(val, row + W, c, W), mode);
      }
    }

    const lowerBase = (lowerTop + depth) * W;
    const upperBase = (upperTop + depth - 1) * W;
    const shift = lowerColumn - upperColumn;
    // The two halves can occupy the same physical row while crossing.
    const copyBase = lowerBase === upperBase || (lowerPairXor && !singleMiddleRow && lowerBase === upperBase - W);
    const seed = copyBase ? val.slice(lowerBase, lowerBase + W) : val;
    const seedRow = copyBase ? 0 : lowerBase;
    const left = upperColumn - depth + 1;
    const right = Math.min(upperColumn + depth - 1, W - 1);
    for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
      const source = c + shift;
      const sourceBit = source >= 0 && source < W ? seed[seedRow + source] : -1;
      const contribution = singleMiddleRow ? neighboringXor(seed, seedRow, source, W)
        : Number(sourceBit === 1);
      const i = upperBase + c;
      val[i] = middleRowMode === "duplicate" ? sourceBit : MAYATNIK.accumulateBit(val[i], contribution, mode);
    }

    const pairInversion = Number(mode === "xnor");
    for (let r = depth - 2; r >= 0; r--) {
      const row = (upperTop + r) * W;
      const left = upperColumn - r;
      const right = Math.min(upperColumn + r, W - 1);
      const fromLowerBase = lowerPairXor && !singleMiddleRow && r === depth - 2;
      const parents = fromLowerBase ? seed : val;
      const parentRow = fromLowerBase ? seedRow : row + W;
      const offset = fromLowerBase ? shift : 0;
      let prefix = 0;
      for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
        const contribution = lowerPairXor ? neighboringXor(parents, parentRow, c + offset, W) ^ pairInversion
          : (prefix ^= c > 0 && val[parentRow + c - 1] === 1);
        const i = row + c;
        val[i] = MAYATNIK.accumulateBit(val[i], contribution, mode);
      }
    }
    finishMiddleAndLower(field, depth, upperColumn, lowerColumn, upperTop, lowerTop, passOptions);
  }

  function drawPass(field, depth, upperColumn, lowerColumn, mode, upperTop, lowerTop, passOptions = {},
      corner = vertexCorner(passOptions.vertexRoute ?? "ordinary", passOptions.triangleOnly, frame)) {
    const {singleMiddleRow = true, triangleOnly} = passOptions;
    const {W, H, val} = field;
    const rows = 2 * depth - Number(singleMiddleRow);
    if (corner) drawCornerCone(field, upperColumn, upperTop, depth, corner, mode);
    else {
      const upperField = H === rows ? field : {W, H: depth, val: val.subarray(upperTop * W, (upperTop + depth) * W)};
      MAYATNIK.cone(upperField, upperColumn, depth, null, undefined, null, undefined, mode);
    }
    if (triangleOnly) return;

    if (passOptions.lowerLeftTurn && canTurnLowerLeft()) {
      drawTurnedLowerLeft(field, depth, upperColumn, lowerColumn, upperTop, lowerTop);
    } else {
      drawLowerPass(field, depth, upperColumn, lowerColumn, mode, upperTop, lowerTop, passOptions);
    }
    finishMiddleAndLower(field, depth, upperColumn, lowerColumn, upperTop, lowerTop, passOptions);
  }

  function finishMiddleAndLower({W, val}, depth, upperColumn, lowerColumn, upperTop, lowerTop,
      {singleMiddleRow = true, reflectedLowerInverse, middleRowMode, triangleOnly}) {
    if (triangleOnly) return;
    if (middleRowMode === "solid") {
      const radius = depth - 1, left = upperColumn - radius + 1;
      const row = (upperTop + radius) * W;
      for (let c = left < 0 ? left & 1 : left; c < Math.min(W, upperColumn + radius); c += 2) {
        // Reflect the direct bit immediately to the left of this gap.
        const source = 2 * upperColumn - (c - 1);
        if (source >= 0 && source < W && val[row + source] >= 0) val[row + c] = val[row + source];
      }
    }
    if (!reflectedLowerInverse) return;
    // Invert the completed narrowing rows after their parents have been read.
    const rows = 2 * depth - Number(singleMiddleRow);
    for (let r = depth + Number(!singleMiddleRow); r < rows; r++) {
      const radius = rows - 1 - r, left = lowerColumn - radius;
      const row = (lowerTop + r) * W;
      for (let c = left < 0 ? left & 1 : left; c <= Math.min(W - 1, lowerColumn + radius); c += 2) {
        if (val[row + c] >= 0) val[row + c] ^= 1;
      }
    }
  }

  function drawTurnedLowerLeft({W, val}, depth, upperColumn, lowerColumn, upperTop, lowerTop) {
    const radius = depth - 1;
    const upperBase = (upperTop + radius) * W, lowerBase = (lowerTop + radius) * W;
    // Freeze the incoming row before split halves or neighbouring passes can overlap it.
    const base = new Int8Array(2 * radius + 1).fill(-1);
    const left = Math.max(0, upperColumn - radius), end = Math.min(W, upperColumn + radius + 1);
    if (left < end) base.set(val.subarray(upperBase + left, upperBase + end), left - upperColumn + radius);

    // Ordinary right-hand cells can depend on the entire original left half.
    // Successive shrinking rows alternate parity, so both fit in one row buffer.
    const ordinary = base.slice();
    for (let dy = 1; dy <= radius; dy++) {
      const span = radius - dy, row = lowerBase + dy * W;
      for (let dx = -span; dx <= span; dx += 2) {
        const x = lowerColumn + dx, k = radius + dx;
        if (x < 0 || x >= W) {
          ordinary[k] = -1;
          continue;
        }
        const contribution = Number(ordinary[k - 1] === 1) ^ Number(ordinary[k + 1] === 1);
        ordinary[k] = MAYATNIK.accumulateBit(val[row + x], contribution, "xor");
        if (dx > 0) val[row + x] = ordinary[k];
      }
    }

    // Visit the same checkerboard sites by columns. The horizontal base stays
    // fixed, the spine copies its bits from the centre out, and interior cells
    // accumulate the XOR of the two preceding vertical neighbours exactly once.
    for (let distance = 0; distance < radius; distance++) {
      const x = lowerColumn - distance;
      if (x < 0) break;
      if (x >= W) continue;
      const height = radius - distance;
      for (let dy = 2 - (height & 1); dy <= height; dy += 2) {
        const i = lowerBase + dy * W + x;
        if (distance === 0) {
          val[i] = Number(base[radius - dy] === 1);
        } else {
          const above = dy === 1 ? base[radius - distance + 1] : val[i - W + 1];
          const below = val[i + W + 1];
          const hasParentColumn = x + 1 < W;
          const contribution = Number(hasParentColumn && above === 1) ^ Number(hasParentColumn && below === 1);
          val[i] = MAYATNIK.accumulateBit(val[i], contribution, "xor");
        }
      }
    }
  }

  function drawLowerPass(field, depth, upperColumn, lowerColumn, mode, upperTop, lowerTop,
      {singleMiddleRow = true, lowerPairXor = false, middleRowMode, zeroBottomTip = false} = {}) {
    const {W, val} = field;
    const rows = 2 * depth - Number(singleMiddleRow);
    const shift = upperColumn - lowerColumn;
    const topRow = (upperTop + depth - 1) * W;
    const lowerRow = (lowerTop + depth) * W;
    const firstNarrow = depth + Number(!singleMiddleRow);
    // Split halves can write into the same field row as the upper triangle's base.
    const seed = (lowerRow === topRow && (singleMiddleRow || lowerPairXor)) ||
        (lowerPairXor && (lowerTop + firstNarrow) * W === topRow)
      ? val.slice(topRow, topRow + W) : val;
    const seedRow = seed === val ? topRow : 0;
    if (singleMiddleRow && !lowerPairXor) {
      const radius = depth - 2;
      const left = lowerColumn - radius;
      const right = Math.min(lowerColumn + radius, W - 1);
      let prefix = 0;
      for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
        const source = c - 1 + shift;
        prefix ^= c > 0 && source >= 0 && source < W && seed[seedRow + source] === 1;
        const i = lowerRow + c;
        val[i] = MAYATNIK.accumulateBit(val[i], prefix, mode);
      }
    } else if (!singleMiddleRow) {
      // Copy the widest row onto the lower axis before narrowing.
      const left = lowerColumn - depth + 1;
      const right = Math.min(lowerColumn + depth - 1, W - 1);
      for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
        const i = lowerRow + c;
        const source = c + shift;
        const bit = source >= 0 && source < W ? seed[seedRow + source] : -1;
        val[i] = middleRowMode === "duplicate" ? bit : MAYATNIK.accumulateBit(val[i], Number(bit === 1), mode);
      }
    }

    if (lowerPairXor) {
      const pairInversion = Number(mode === "xnor");
      for (let r = firstNarrow; r < rows; r++) {
        const first = r === firstNarrow;
        const row = (lowerTop + r) * W;
        const parents = first ? seed : val;
        const parentRow = first ? seedRow : row - W;
        const offset = first ? shift : 0;
        const radius = rows - 1 - r;
        const left = lowerColumn - radius;
        const right = Math.min(lowerColumn + radius, W - 1);
        for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
          const i = row + c;
          const contribution = neighboringXor(parents, parentRow, c + offset, W) ^ pairInversion;
          val[i] = MAYATNIK.accumulateBit(val[i], contribution, mode);
        }
      }
      return;
    }

    // XOR prefixes reverse the growing rule. Missing cells to the left
    // contribute zero, including the left parent of column zero.
    for (let r = depth + 1; r < rows; r++) {
      const radius = rows - 1 - r;
      const left = lowerColumn - radius;
      const right = Math.min(lowerColumn + radius, W - 1);
      let prefix = 0;
      const row = (lowerTop + r) * W;
      for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
        const i = row + c;
        prefix ^= c > 0 && val[i - W - 1] === 1;
        const contribution = prefix ^ Number(zeroBottomTip && radius === 0);
        val[i] = MAYATNIK.accumulateBit(val[i], contribution, mode);
      }
    }
  }

  function mountScaleExample() {
    const section = byId("scale-example");
    if (!section) return;
    const styles = getComputedStyle(root);
    const colors = ["--romb-zero", "--romb-one"].map(name => styles.getPropertyValue(name).trim());
    const reference = section.querySelector("figure[data-rows]");
    const referenceHeight = Number(reference.dataset.rows) - 1;
    for (const figure of section.querySelectorAll("figure[data-rows]")) {
      const height = Number(figure.dataset.rows);
      const example = MAYATNIK.field(height - 1, height - 1, "empty");
      const center = (example.W - 1) / 2;
      drawPass(example, height / 2, center, center, false, 0, 0, {lowerPairXor: true});
      const target = figure.querySelector("canvas");
      const ctx = target.getContext("2d");
      if (!ctx) continue;
      const buttons = figure.querySelectorAll("button");
      let selected = figure.querySelector('[aria-pressed="true"]');

      function sizeOnScreen() {
        const ratio = devicePixelRatio || 1;
        target.style.width = target.width / ratio + "px";
        target.style.height = target.height / ratio + "px";
      }

      function render() {
        const match = selected.hasAttribute("data-match-height");
        const scale = match ? Math.max(1, Math.round(referenceHeight / example.H)) : Number(selected.dataset.scale);
        const block = Number(selected.dataset.block || 1);
        const rows = Math.round(example.H * scale), columns = Math.round(example.W * scale);
        target.width = columns * block;
        target.height = rows * block;
        sizeOnScreen();
        for (let y = 0; y < rows; y++) {
          const row = Math.floor((y + 0.5) / scale) * example.W;
          for (let x = 0; x < columns; x++) {
            const col = Math.floor((x + 0.5) / scale);
            let bit = example.val[row + col];
            if (bit < 0 && scale < 1 && col + 1 < example.W) bit = example.val[row + col + 1];
            if (bit >= 0) {
              ctx.fillStyle = colors[bit];
              ctx.fillRect(x * block, y * block, block, block);
            }
          }
        }
        for (const button of buttons) button.setAttribute("aria-pressed", String(button === selected));
        const cell = scale < 1 ? block : scale;
        const difference = target.height - referenceHeight;
        const comparison = difference === 0 ? " · высота как при 1/1" :
          " · на " + Math.abs(difference) + " пикс. " + (difference < 0 ? "ниже" : "выше");
        figure.querySelector("output").textContent = (scale < 1 ? rows : example.H) + " × " +
          cell + " = " + target.height + " пикс." + comparison;
      }

      for (const button of buttons) button.addEventListener("click", () => {
        selected = button;
        if (button.hasAttribute("data-match-height")) reference.querySelector('[data-scale="1"]').click();
        render();
      });
      window.addEventListener("resize", sizeOnScreen);
      render();
    }
  }

  function mountSectionStrips() {
    const key = "romb-sections-open";
    const sections = [...root.querySelectorAll("details.romb-disclosure")];
    let openIds;
    try { openIds = JSON.parse(localStorage.getItem(key)); } catch { /* Optional preferences. */ }
    if (Array.isArray(openIds)) {
      for (const section of sections) section.open = openIds.includes(section.id);
    }

    for (const section of sections) section.addEventListener("toggle", () => {
      const current = sections.filter(panel => panel.open).map(panel => panel.id);
      try { localStorage.setItem(key, JSON.stringify(current)); } catch { /* Optional preferences. */ }
      if (section === combinedView || section === averagePanel || section === phasePanel) redraw();
    });

    const scaleExample = byId("scale-example");
    function openScaleExample() {
      if (scaleExample && location.hash === "#scale-example") scaleExample.open = true;
    }
    openScaleExample();
    window.addEventListener("hashchange", openScaleExample);
    root.querySelector('a[href="#scale-example"]')?.addEventListener("click", () => {
      if (scaleExample) scaleExample.open = true;
    });
  }

  function advancePass() {
    initialApexSeeds = options.apexPaint && !apexWave ? new Set() : null;
    try {
      advanceBits();
      if (options.apexPaint) advanceApexPaint();
    } finally {
      initialApexSeeds = null;
    }
  }

  function advanceApexPaint() {
    const {W, H, val} = field;
    if (!apexWave) {
      const seeds = [...(initialApexSeeds ?? [])].filter(i => val[i] >= 0).sort((a, b) => a - b);
      // Assemblies drawn outside buildPass keep their original single-source behavior.
      if (!seeds.length) {
        const first = Math.max(0, Math.min(firstPaintedRow, H - 1)) * W;
        const earliest = endPaintedRow > firstPaintedRow ? first : 0;
        for (let i = earliest; i < val.length; i++) {
          if (val[i] < 0) continue;
          seeds.push(i);
          break;
        }
      }
      if (seeds.length) apexWave = seeds.map((i, index) => {
        const seed = new Set([i]);
        return {bit: val[i], color: index % 2, cells: seed, front: seed};
      });
      return;
    }
    apexWave = advanceApexWaves(apexWave, field);
  }

  function advanceApexWaves(waves, source) {
    const next = waves.map(wave => advanceApexWave(wave, source));
    const phases = phaseApexStates.get(waves);
    if (phases?.size) {
      const updated = new Map();
      for (const [key, phase] of phases) {
        const {factor, offsetX, offsetY} = phase;
        const W = Math.ceil(source.W / factor), H = Math.ceil(source.H / factor);
        if (phase.W !== W || phase.H !== H) continue;
        const value = i => {
          const x = (i % W) * factor + offsetX, y = Math.floor(i / W) * factor + offsetY;
          return x < source.W && y < source.H ? source.val[y * source.W + x] : -1;
        };
        updated.set(key, {...phase, waves:phase.waves.map(wave => advanceApexWave(wave, phase, false, value))});
      }
      phaseApexStates.set(next, updated);
    }
    return next;
  }

  function advanceApexWave(wave, source = field, sameBits = false, value = i => source.val[i]) {
    const {W, H} = source;
    const {bit, color, cells, front} = wave;
    if (!cells.size) return wave;
    const next = sameBits ? cells : new Set();
    const fresh = new Set();
    if (!sameBits) for (const i of cells) if (value(i) === bit) next.add(i);
    const selected = patternArea.value;
    const mode = selected === "patterns" ? "corners" : selected;
    const move = ({c, r}, dx, dy) => {
      c += dx;
      r += dy;
      return c >= 0 && c < W && r >= 0 && r < H ? {c, r} : null;
    };
    const match = ({c, r}) => value(r * W + c) === bit;
    const spread = ({seed, neighbours}) => neighbours(seed, ({c, r}) => {
      const i = r * W + c;
      if (value(i) !== bit || next.has(i)) return;
      next.add(i);
      fresh.add(i);
    });
    for (const i of front) {
      // The source matched the seed when it joined the front on the previous frame.
      if (!options.apexPaintPrevious && value(i) !== bit) continue;
      window.MayatnikCellArea.select({
        seed: {c:i % W, r:Math.floor(i / W)}, bit, mode, topology:"square", move, match, flood:spread
      });
    }
    // A cell passes on its color once, on the frame after it is first colored.
    return {bit, color, cells: next, front: fresh};
  }

  function offsetApexWave(wave, previousWidth, x, y) {
    if (!wave || (!x && !y)) return wave;
    const offset = source => {
      const cells = new Set();
      for (const i of source) cells.add((Math.floor(i / previousWidth) + y) * field.W + i % previousWidth + x);
      return cells;
    };
    return wave.map(source => ({...source, cells: offset(source.cells), front: offset(source.front)}));
  }

  function advanceBuilder() {
    invalidateContourRegions();
    const corner = vertexCorner(options.vertexRoute,false,frame);
    const corners = new Set([alternatesDirection() && frame%2 ? 3 : corner]);
    if (options.vertexRoute === "opposing") corners.add(vertexCorner("ccw",false,frame));
    const shift = usesVertexRoute() && options.vertexAntistep && frame ? (frame%2 ? 1 : -1) : 0;
    const offsets = usesVertexSides() ? [shift-1,shift+1] : [shift];
    const pass = builder.advance(frame,options.buildMode,(tile,d,from)=>{
      const singleMiddleRow = tile.H%2 === 1;
      const settings = {...options,triangleOnly:false,singleMiddleRow,lowerLeftTurn:false,
        middleRowMode:singleMiddleRow ? (options.middleRowMode==="solid" ? "solid" : "single") : "duplicate"};
      const draw = from===3 ? drawUpwardPass : drawPass;
      draw(tile,d,d,d,options.buildMode,0,0,settings,from);
    },corners,offsets,initialApexSeeds,fieldRowOrigin());
    column = pass.column;
    firstPaintedRow = Math.min(firstPaintedRow,pass.first);
    endPaintedRow = Math.max(endPaintedRow,pass.last);
    frame++;
  }

  function advanceBits() {
    if (builder?.active) return advanceBuilder();
    if (selectedAssembly === "four") {
      fourPendulums.advance(field, frame, (pass, extent) => {
        drawPass(pass, extent, extent, extent, options.buildMode, 0, 0, {singleMiddleRow: true, lowerPairXor: true});
      });
      frame++;
      return;
    }
    if (hubTriangleFeed) {
      const [left, right] = trianglePairPoints(frame);
      const distance = Math.abs(right.center - left.center);
      // Opposite checkerboard parities use disjoint cells during this pass.
      if (distance >= 2 * depth - 1 || distance % 2 === 1) {
        passAt(left);
        passAt(right);
      } else {
        simultaneousPasses(left, right);
      }
      column = left.center;
      frame++;
      return;
    }
    if (fractalActive()) {
      advanceFractal();
      return;
    }
    routeReverse = currentReverse();
    routeBounce = currentBounce();
    routeInsideBounce = currentInsideBounce();
    const watchContact = pairedMotion() && routeReverse && !bounceActive();
    const contact = isJoint() ? advanceJoint() : advanceAxis(watchContact);
    if (contact) {
      for (const branch of branches) branch.direction *= -1;
    }
    if (frame === 1 && selectedAssembly === "square" && !assemblyUnavailable("square")) seedSquareField();
  }

  function fractalLevelLimit() {
    return Math.min(10, Math.floor(Math.log2(depth)));
  }

  function fractalLevel() {
    return Math.min(fractalLevelLimit(), options.fractalLevel);
  }

  function fractalLayout() {
    const level = fractalLevel();
    if (fractalTiles?.depth === depth && fractalTiles.level === level && fractalTiles.lower === options.fractalLower) return fractalTiles;
    const positions = new Int16Array(2 * 3 ** level);
    const gaps = [];
    let index = 0;
    function subdivide(center, top, height, remaining) {
      if (!remaining) {
        positions[index++] = center;
        positions[index++] = top;
        return;
      }
      const half = height / 2;
      // The inward edges of the two bottom children own the boundary cells.
      // The space strictly between them is an inverted cone of half - 1 rows.
      if (options.fractalLower && half > 1) gaps.push({center, top: top + half, height: half - 1});
      subdivide(center, top, half, remaining - 1);
      subdivide(center - half, top + half, half, remaining - 1);
      subdivide(center + half, top + half, half, remaining - 1);
    }
    subdivide(depth - 1, 0, depth, level);
    fractalTiles = {depth, level, lower: options.fractalLower, height: depth / 2 ** level, positions, gaps};
    return fractalTiles;
  }

  function advanceFractal() {
    if (frame === 0) {
      MAYATNIK.cone(field, depth - 1, depth, null, undefined, null, undefined, options.buildMode);
      firstPaintedRow = 0;
      endPaintedRow = depth;
    } else {
      const layout = fractalLayout();
      if (options.fractalDownMode !== "off") advanceFractalWhole(options.fractalDownMode, options.buildMode);
      if (options.fractalUpper) advanceFractalTiles(layout, options.buildMode);
      if (options.fractalLower) advanceFractalGaps(layout, options.buildMode);
    }
    invalidateContourRegions();
    frame++;
  }

  function fractalTileCenter(layout, index, elapsed = Math.max(0, frame - 1)) {
    const start = layout.positions[index], top = layout.positions[index + 1];
    if (!top) return start; // The one uppermost triangle never moves.
    const anchor = depth - 1, direction = start < anchor ? 1 : -1;
    // All peers at this height share anchor-top ... anchor+top as their limits.
    return anchor - top + MayatnikEdgeFlow.mapColumn(start - anchor + top + elapsed * direction, 2 * top + 1, true);
  }

  function advanceFractalWhole(kind, rule) {
    const {W, H, val} = field, anchor = depth - 1, bottom = Math.min(depth, H) - 1;
    // Descending writes read untouched parents: mathematically one simultaneous step.
    // Ascending writes intentionally use the newly calculated row above.
    const start = kind === "parallel" ? bottom : 1, end = kind === "parallel" ? 0 : bottom + 1;
    const direction = kind === "parallel" ? -1 : 1;
    for (let row = start; row !== end; row += direction) {
      const parent = (row - 1) * W, offset = row * W;
      const left = Math.max(0, anchor - row), right = Math.min(W - 1, anchor + row);
      for (let col = left; col <= right; col += 2) {
        const a = col > anchor - row ? val[parent + col - 1] : -1;
        const b = col < anchor + row ? val[parent + col + 1] : -1;
        if (a < 0 && b < 0) { val[offset + col] = -1; continue; }
        const x = Number(a === 1), y = Number(b === 1);
        val[offset + col] = rule === "xnor" ? 1 ^ x ^ y : rule === "or" ? x | y : rule === "and" ? x & y : x ^ y;
      }
    }
    firstPaintedRow = 0;
    endPaintedRow = Math.min(depth, H);
  }

  function fractalPassPolygon(center, top, height) {
    const tip = center + 0.5, radius = height - 0.5;
    let polygon = [[tip, top], [tip + radius, top + height], [tip - radius, top + height]];
    const parentTip = depth - 0.5, slope = parentTip / depth;
    // Outlines and flashes also stay within the common triangle.
    for (const [a, b, c] of [[0,1,0], [0,-1,depth], [1,slope,-parentTip], [-1,slope,parentTip]]) {
      const clipped = [];
      for (let i = 0; i < polygon.length; i++) {
        const previous = polygon[(i + polygon.length - 1) % polygon.length], point = polygon[i];
        const before = a * previous[0] + b * previous[1] + c, after = a * point[0] + b * point[1] + c;
        const wasInside = before >= 0, isInside = after >= 0;
        if (wasInside !== isInside) {
          const t = before / (before - after);
          clipped.push([previous[0] + t * (point[0] - previous[0]), previous[1] + t * (point[1] - previous[1])]);
        }
        if (isInside) clipped.push(point);
      }
      polygon = clipped;
    }
    return polygon;
  }

  function advanceFractalTiles(layout, mode) {
    const {height, positions} = layout, {W, val} = field;
    const center = height - 1;
    const scratch = layout.scratch ??= MAYATNIK.field(2 * height - 1, height, "empty");
    const work = scratch.val;
    for (let i = 0; i < positions.length; i += 2) {
      const y = positions[i + 1];
      if (!y) continue;
      const x = fractalTileCenter(layout, i, frame);
      work.fill(-1);
      for (let row = 0; row < height; row++) {
        const from = (y + row) * W + x - row;
        work.set(val.subarray(from, from + 2 * row + 1), row * scratch.W + center - row);
      }
      drawPass(scratch, height, center, center, mode, 0, 0, {triangleOnly:true});
      for (let row = 0; row < height; row++) {
        const origin = (y + row) * W + x, sample = row * scratch.W + center;
        for (let cell = -row; cell <= row; cell += 2) val[origin + cell] = work[sample + cell];
      }
    }
  }

  function normalizeFractalLowerRate(rate) {
    if (!rate || ![rate.numerator, rate.denominator].every(value => Number.isSafeInteger(value) && value > 0 && value <= 1000000) ||
        rate.numerator > 64 * rate.denominator) return null;
    let a = rate.numerator, b = rate.denominator;
    while (b) [a, b] = [b, a % b];
    return {numerator:rate.numerator / a, denominator:rate.denominator / a};
  }

  function parseFractalLowerRate(text) {
    const value = text.trim().replace(/\s/g, "").replace(",", ".");
    if (/^\d+\/\d+$/.test(value)) {
      const [numerator, denominator] = value.split("/").map(Number);
      return normalizeFractalLowerRate({numerator, denominator});
    }
    if (!/^\d+(?:\.\d{1,4})?$/.test(value)) return null;
    const denominator = 10 ** (value.split(".")[1]?.length ?? 0);
    return normalizeFractalLowerRate({numerator:Math.round(Number(value) * denominator), denominator});
  }

  function fractalLowerRateLabel() {
    return String(fractalLowerRate.numerator) + (fractalLowerRate.denominator === 1 ? "" : "/" + fractalLowerRate.denominator);
  }

  function fractalLowerSteps(elapsed) {
    return Math.floor(Math.max(0, elapsed) * fractalLowerRate.numerator / fractalLowerRate.denominator);
  }

  function fractalGapRadius(height, elapsed) {
    // Two rows per step keep the tip on the same checkerboard lattice.
    return height - 1 - 2 * MayatnikEdgeFlow.mapColumn(elapsed, (height + 1) / 2, true);
  }

  function fractalGapPolygon({center, top, height}, elapsed) {
    const count = fractalGapRadius(height, fractalLowerSteps(elapsed)) + 1;
    const tip = center + 0.5, radius = count - 0.5;
    return [[tip - radius, top], [tip + radius, top], [tip, top + count]];
  }

  function advanceFractalGaps({gaps}, mode) {
    const {W, val} = field;
    // Held frames neither move the lower figures nor accumulate XOR again.
    for (let step = fractalLowerSteps(frame - 1) + 1, last = fractalLowerSteps(frame); step <= last; step++) {
      for (const {center, top, height} of gaps) {
        const radius = fractalGapRadius(height, step);
        const tip = top + radius;
        const apex = tip * W + center;
        if (val[apex] < 0) val[apex] = 1;
        for (let distance = 1; distance <= radius; distance++) {
          const row = (tip - distance) * W, parent = row + W;
          const left = center - distance, right = center + distance;
          for (let col = left; col <= right; col += 2) {
            // Use the unit seed at the tip and read only parents inside this pass.
            const bit = distance === 1 ? 1
              : (col > left && val[parent + col - 1] === 1) ^ (col < right && val[parent + col + 1] === 1);
            const index = row + col;
            val[index] = MAYATNIK.accumulateBit(val[index], bit, mode);
          }
        }
      }
    }
  }

  function updateCheckpointBudget() {
    const bytes = field.val.length +
      (apexWave ?? []).reduce((bytes, wave) => bytes + (wave.cells.size + wave.front.size) * 32, 0);
    checkpointLimit = Math.min(12, Math.floor(96 * 1024 * 1024 / bytes));
    checkpointInterval = Math.max(16, Math.floor(field.W / (2 * Math.max(1, checkpointLimit))));
    while (checkpoints.size > checkpointLimit) checkpoints.delete(checkpoints.keys().next().value);
  }

  function copyCenteredField(bits, columns, rows, target) {
    const x = (target.W - columns) / 2, y = (target.H - rows) / 2;
    if (!x) {
      target.val.set(bits, y * target.W);
      return;
    }
    for (let row = 0; row < rows; row++) {
      target.val.set(bits.subarray(row * columns, (row + 1) * columns), (row + y) * target.W + x);
    }
  }

  function unlimitedSizeLimit(otherSize) {
    const maxCells = openFieldWidth && openFieldHeight ? MayatnikEdgeFlow.MAX_CELLS
      : Math.max(MayatnikEdgeFlow.MAX_CELLS, (8 * depth - 1) * otherSize);
    const maximum = Math.floor(maxCells / otherSize);
    return maximum % 2 ? maximum : maximum - 1;
  }

  function growFieldToReach(xReach, yReach) {
    const {W, H, val} = field;
    const needWidth = xReach == null ? W : 2 * (xReach + depth - 1) + 1;
    const needHeight = yReach == null ? H : 2 * (yReach + depth) + 1;
    if (needWidth <= W && needHeight <= H) return;
    const message = "Достигнут предел памяти для растущего поля. Уменьшите высоту ромба или размер поля.";
    const widthLimit = unlimitedSizeLimit(Math.max(H, needHeight));
    if (needWidth > widthLimit && needWidth > W) throw new RangeError(message);
    const columns = needWidth > W ? Math.min(widthLimit, Math.max(needWidth, 2 * W + 1)) : W;
    const heightLimit = unlimitedSizeLimit(columns);
    if (needHeight > heightLimit && needHeight > H) throw new RangeError(message);
    const rows = needHeight > H ? Math.min(heightLimit, Math.max(needHeight, 2 * H + 1)) : H;
    let expanded;
    try {
      expanded = MAYATNIK.field(columns, rows, "empty");
    } catch (error) {
      if (error instanceof RangeError) throw new RangeError(message);
      throw error;
    }
    copyCenteredField(val, W, H, expanded);
    const x = (columns - W) / 2, y = (rows - H) / 2;
    areaFillPainter?.inherit(field, expanded);
    field = expanded;
    apexWave = offsetApexWave(apexWave, W, x, y);
    if (initialApexSeeds) initialApexSeeds = new Set([...initialApexSeeds]
      .map(i => (Math.floor(i / W) + y) * field.W + i % W + x));
    column += x;
    for (const branch of branches) branch.column += isVertical() ? y : x;
    for (const point of jointPoints) {
      point.center += x;
      point.top += y;
    }
    if (endPaintedRow > firstPaintedRow) {
      firstPaintedRow += y;
      endPaintedRow += y;
    } else firstPaintedRow = rows;
  }

  function frameDifferenceEnabled() {
    return mainTab && showFrameDifference && !selectedAssembly && !fieldWave?.values;
  }

  function needsPreviousRows() {
    return !privateRunDepth && !fieldWave?.values &&
      ((rowFill === "previous" && rowVisibility !== "all") ||
       (boardPrevious && boardVisibility !== "all"));
  }

  function currentFrameDifference() {
    return frameDifferenceEnabled() ? recordedFrameDifference() : null;
  }

  function recordedFrameDifference() {
    return frameDifference && frameDifference.field === field && frameDifference.at === frame &&
      frameDifference.lap === (cycle?.lap ?? 0) ? frameDifference : null;
  }

  function syncRowPin() {
    if (!rowPinButton || !previousRowsButton) return;
    const fixed = !!pinnedRows;
    const label = fixed ? "Открепить строки кадра " + pinnedRows.at + " и снова брать предыдущий кадр"
      : "Закрепить строки предыдущего кадра в пропусках";
    rowPinButton.setAttribute("aria-pressed", String(fixed));
    rowPinButton.setAttribute("aria-label", label);
    rowPinButton.title = label;
    previousRowsButton.toggleAttribute("data-pinned",fixed);
    previousRowsButton.title = fixed ? "Закреплены строки кадра " + pinnedRows.at + ". Нажмите ромб справа, чтобы открепить."
      : "Заполнить скрытые строки из предыдущего кадра. Ромб справа закрепляет эти строки.";
  }

  function pinPreviousRows(previous) {
    pendingRowPin = null;
    const {width,height,firstRow,endRow,bits,at} = previous;
    // Retire this buffer from the live difference renderer before the next step reuses it.
    if (previousFrameBits === bits) previousFrameBits = null;
    pinnedRows = {width,height,firstRow,endRow,bits,at:at-1};
    cachePinnedRows(pinnedRows);
    syncRowPin();
  }

  function advanceFrame() {
    patternMarks = null;
    const previous = field;
    let previousBits = null;
    const keepRows = needsPreviousRows();
    const firstRow = firstPaintedRow, endRow = endPaintedRow;
    if (keepRows || frameDifferenceEnabled() || (multiplePhaseView() && !selectedAssembly && !fieldWave?.values)) {
      frameDifference = null;
      try {
        if (previousFrameBits?.length !== field.val.length) previousFrameBits = new Int8Array(field.val.length);
        previousFrameBits.set(field.val);
        previousBits = previousFrameBits;
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        previousFrameBits = frameDifference = null;
        if (showFrameDifference) {
          showFrameDifference = false;
          syncEdgeButtons();
          save();
          fieldError = "Не хватает памяти для карты разницы кадров.";
        }
        if (keepRows) {
          if (rowFill === "previous") rowFill = "off";
          boardPrevious = false;
          syncEdgeButtons();
          save();
          fieldError = "Не хватает памяти для строк предыдущего кадра.";
        }
      }
    } else if (!showFrameDifference) previousFrameBits = frameDifference = null;
    if (hasFieldAxisA && frame % 2 === 0) fieldAxisAOffset = measureFieldAxisAOffset();
    advancePass();
    differenceAnchor = null;
    sequenceSearch?.replayErasure(field, frame);
    if (field !== previous) patternPainter = null;
    if (field !== previous || options.apexPaint) updateCheckpointBudget();
    if (checkpointLimit && (adjacentLoop || frame % checkpointInterval === 0) && !checkpoints.has(frame)) {
      if (checkpoints.size === checkpointLimit) checkpoints.delete(checkpoints.keys().next().value);
      checkpoints.set(frame, {...captureMotionState(), apexWave, bits: field.val.slice(), width: field.W, height: field.H});
    }
    observeCycle();
    if (previousBits) {
      frameDifference = {field, at:frame, lap:cycle?.lap ?? 0, bits:previousBits, width:previous.W, height:previous.H, firstRow, endRow,
        dx:(field.W - previous.W) / 2, dy:(field.H - previous.H) / 2};
      if (pendingRowPin === frame && !privateRunDepth && rowFill === "previous") pinPreviousRows(frameDifference);
    }
  }

  function offsetPass(point, offset) {
    if (!offset) return point;
    const column = point.center + offset;
    const center = openFieldWidth ? column : MayatnikEdgeFlow.mapColumn(column, field.W, !routeWrap);
    return {...point, center};
  }

  function vertexStepPoint(point, at) {
    return usesVertexRoute() && options.vertexAntistep && at > 0
      ? offsetPass(point, at % 2 === 1 ? 1 : -1) : point;
  }

  function vertexSideReach() {
    return Number(usesVertexRoute() && options.vertexAntistep) + Number(usesVertexSides());
  }

  function axisPoint(branch, at = frame) {
    const point = isVertical() ? {center: horizontalCenter(), top: branch.column} : {center: branch.column, top: 0};
    return vertexStepPoint(point, at);
  }

  function lowerPoint(upper) {
    const center = isHorizontal() && splitAxis("x") ? field.W - 1 - upper.center : upper.center;
    if (!isVertical() || !splitAxis("y")) return {center, top: upper.top};
    const first = verticalFirst();
    const mirror = 2 * verticalCenter() - upper.top;
    const top = openFieldHeight ? mirror : first + MayatnikEdgeFlow.mapColumn(mirror - first, verticalPositions(), !routeWrapY);
    return {center, top};
  }

  function drawRhomb(upper, lower) {
    if (options.triangleOnly) lower = upper;
    const corner = vertexCorner(options.vertexRoute, options.triangleOnly, frame);
    const counterCorner = options.vertexRoute === "opposing"
      ? vertexCorner("ccw", options.triangleOnly, frame) : corner;
    if (corner === counterCorner) {
      buildPass(upper.center, lower.center, options.buildMode, upper.top, lower.top, corner);
      return;
    }
    // Shared vertices make one pass. Opposite vertices read the same field.
    simultaneousPasses(upper, upper, lower, lower,
      (first, last) => buildPass(first.center, last.center, options.buildMode, first.top, last.top, corner),
      (first, last) => buildPass(first.center, last.center, options.buildMode, first.top, last.top, counterCorner));
  }

  function passAt(upper, lower = lowerPoint(upper)) {
    if (!usesVertexSides()) {
      drawRhomb(upper, lower);
      return;
    }
    simultaneousPasses(offsetPass(upper, -1), offsetPass(upper, 1),
      offsetPass(lower, -1), offsetPass(lower, 1), drawRhomb);
  }

  // Both tips read the same pre-frame field. Save the rows touched by the
  // first pass, then combine its XOR or AND contribution with the second.
  function simultaneousPasses(first, second, lower = lowerPoint(first), secondLower = lowerPoint(second),
      draw = passAt, drawSecond = draw) {
    if (draw === drawSecond && first.center === second.center && first.top === second.top &&
        lower.center === secondLower.center && lower.top === secondLower.top) {
      draw(first, lower);
      return;
    }
    const {W, val} = field;
    const mode = options.buildMode;
    const parity = mode === "xor" || mode === "xnor";
    const inversion = Number(mode === "xnor");
    const top = options.triangleOnly ? first.top : Math.min(first.top, lower.top + depth);
    const rows = rhombRows();
    const bottom = options.triangleOnly ? first.top + rows : Math.max(first.top + depth, lower.top + rows);
    const narrow = foldsPassHorizontally();
    const narrowHeight = narrowVertical();
    const sidePadding = draw === passAt && usesVertexSides() ? 1 : 0;
    const saved = narrowHeight ? [{start: 0, data: val.slice()}] : [];
    for (let row = top; !narrowHeight && row < bottom; row++) {
      const upperRow = row - first.top;
      const lowerRow = row - lower.top;
      let left = W, right = -1;
      if (upperRow >= 0 && upperRow < depth) {
        left = first.center - upperRow;
        right = first.center + upperRow;
      }
      if (lowerRow >= depth && lowerRow < rows) {
        const radius = rows - lowerRow - 1;
        left = Math.min(left, lower.center - radius);
        right = Math.max(right, lower.center + radius);
      }
      if (left > right) continue;
      left -= sidePadding;
      right += sidePadding;
      if (narrow && (left < 0 || right >= W)) {
        left = 0;
        right = W - 1;
      }
      const start = row * W + Math.max(0, left);
      saved.push({start, data: val.slice(start, row * W + Math.min(W, right + 1))});
    }
    draw(first, lower);
    for (const {start, data} of saved) {
      for (let i = 0; i < data.length; i++) {
        const old = data[i], next = val[start + i];
        val[start + i] = old;
        if (next === old) data[i] = -1;
        else data[i] = old >= 0 && parity ? old ^ next ^ inversion : next;
      }
    }
    drawSecond(second, secondLower);
    for (const {start, data} of saved) {
      for (let i = 0; i < data.length; i++) {
        if (data[i] >= 0) val[start + i] = MAYATNIK.accumulateBit(val[start + i], data[i], mode);
      }
    }
  }

  function recenterReach() {
    const figureWidth = triangleSide() === "both" ? 2 * depth - 1 : depth;
    if (openFieldWidth) return figureWidth;
    // On fixed fields both branches must reach the same distance.
    const available = horizontalCenter() - horizontalMargin();
    return Math.min(figureWidth, Math.max(0, available));
  }

  function recenterPhase(at) {
    return at % (2 * recenterReach() + 1);
  }

  function advanceCenteredSweep() {
    const phase = recenterPhase(frame);
    const left = Math.ceil(phase / 2);
    if (openFieldWidth) growFieldToReach(left + vertexSideReach(), null);
    const center = horizontalCenter();
    branches[0].column = center + Math.floor(phase / 2);
    branches[1].column = center - left;
    const point = axisPoint(branches[phase % 2]);
    column = point.center;
    passAt(point);
    frame++;
  }

  function advanceBouncingBranches(upper, twoTracks, positions, first) {
    // With only the original outer switch, preserve its existing transition
    // exactly, including release of an initially overlapping pair.
    if (insideBounceActive() && (!outerBounceActive() || bounceContactSide < 0)) {
      advanceInsideBouncingBranches(upper, twoTracks, positions, first);
    } else advanceOuterBouncingBranches(upper, twoTracks, positions, first);
  }

  function advanceInsideBouncingBranches(upper, twoTracks, positions, first) {
    const moving = twoTracks ? [0, 1] : [branches.indexOf(upper)];
    const trial = branches.map(branch => ({...branch}));
    for (const index of moving) moveBranch(trial[index], positions, first, false);
    const distance = separation(), contact = bounceContactDistance();
    const signedAfter = trial[0].column - trial[1].column;
    const after = Math.abs(signedAfter);
    // Outside pairs may enter freely when only the inner face is enabled.
    // Inside pairs may cross centers; only their outgoing boundary is solid.
    if (distance <= contact && after > distance && after >= contact) {
      for (const branch of trial) branch.direction *= -1;
      if (after > contact && distance < contact) {
        const order = Math.sign(signedAfter);
        const preferred = [frame % 2, 1 - frame % 2].find(index => moving.includes(index) &&
          (index === 0 ? order : -order) * (trial[index].column - branches[index].column) > 0);
        // The two one-cell steps can overshoot by one. Keep only the step
        // reaching the exact integer contact, as in the original outer rule.
        for (let index = 0; index < trial.length; index++) {
          if (index !== preferred) trial[index].column = branches[index].column;
        }
      } else if (after > contact) {
        for (let index = 0; index < trial.length; index++) trial[index].column = branches[index].column;
        const outgoing = trial.map(branch => ({...branch}));
        for (const index of moving) moveBranch(trial[index], positions, first, false);
        if (Math.abs(trial[0].column - trial[1].column) > contact) {
          for (let index = 0; index < trial.length; index++) Object.assign(trial[index], outgoing[index]);
        }
      }
    }
    for (let index = 0; index < branches.length; index++) Object.assign(branches[index], trial[index]);
  }

  function advanceOuterBouncingBranches(upper, twoTracks, positions, first) {
    const moving = twoTracks ? [0, 1] : [branches.indexOf(upper)];
    const trial = branches.map(branch => ({...branch}));
    for (const index of moving) moveBranch(trial[index], positions, first, false);
    const before = branches[0].column - branches[1].column;
    const order = Math.sign(before);
    const after = order * (trial[0].column - trial[1].column);
    const distance = Math.abs(before);
    const contact = bounceContactDistance();
    // Initially coincident/overlapping figures may separate. Only approaching
    // motion collides, so an outgoing contact does not reverse again next frame.
    if (order && after < distance && after <= contact) {
      for (const branch of trial) branch.direction *= -1;
      if (after < contact && distance > contact) {
        // Two approaching one-cell steps can straddle contact by one cell.
        // Advance just one branch to exact contact, alternating the tie-break
        // by frame parity. Both directions have already been reflected.
        const preferred = [frame % 2, 1 - frame % 2].find(index => moving.includes(index) &&
          (index === 0 ? order : -order) * (trial[index].column - branches[index].column) < 0);
        for (let index = 0; index < trial.length; index++) {
          if (index !== preferred) trial[index].column = branches[index].column;
        }
      } else if (after < contact) {
        // Reflect from an existing contact (or release an initial overlap).
        // Never draw a deeper overlapping pass before detecting the collision.
        for (let index = 0; index < trial.length; index++) trial[index].column = branches[index].column;
        const outgoing = trial.map(branch => ({...branch}));
        for (const index of moving) moveBranch(trial[index], positions, first, false);
        const reflected = order * (trial[0].column - trial[1].column);
        if (reflected < Math.min(distance, contact)) {
          // A wall can block the reflected step. Wait at these integer positions
          // with outgoing directions until the other branch makes room.
          for (let index = 0; index < trial.length; index++) Object.assign(trial[index], outgoing[index]);
        }
      }
    }
    for (let index = 0; index < branches.length; index++) Object.assign(branches[index], trial[index]);
  }

  function advanceAxis(watchContact) {
    const vertical = isVertical();
    const mode = vertical ? verticalMotion.value : horizontalMode();
    routeWrap = currentWrap();
    routeWrapY = currentWrapY();
    if (mode === "recenter") {
      advanceCenteredSweep();
      return false;
    }
    const wrap = vertical ? routeWrapY : routeWrap;
    const before = branches[0].column - branches[1].column;
    const split = splitAxis(vertical ? "y" : "x");
    const upper = mode === "pendulum" ? branches[frame % 2] : branches[1];
    const twoTracks = mode === "double" || mode === "inward" || (mode === "sync" && split);
    const openAxis = vertical ? openFieldHeight : openFieldWidth;
    if (openAxis) {
      const center = vertical ? verticalCenter() : horizontalCenter();
      const nextReach = branch => {
        if (bounceActive()) {
          // A collision may reverse the proposed step, so reserve either side.
          const delta = branch.column - center;
          return (vertical && (twoTracks || !split) ? Math.max(-delta, delta - 1) : Math.abs(delta)) + Number(frame > 0);
        }
        const delta = branch.column + (frame ? branch.direction : 0) - center;
        return vertical && (twoTracks || !split) ? Math.max(-delta, delta - 1) : Math.abs(delta);
      };
      const reach = twoTracks ? Math.max(nextReach(upper), nextReach(branches[0])) : nextReach(upper);
      growFieldToReach(vertical ? null : reach + vertexSideReach(), vertical ? reach : null);
    }
    const first = vertical ? verticalFirst() : horizontalMargin();
    const positions = openAxis ? null : vertical ? verticalPositions() : field.W - 2 * first;
    updateBounceContactSide();
    let moved = false, otherMoved = false;
    if (bounceActive()) advanceBouncingBranches(upper, twoTracks, positions, first);
    else {
      moved = mode !== "off" && moveBranch(upper, positions, first, wrap);
      otherMoved = twoTracks && moveBranch(branches[0], positions, first, wrap);
    }
    updateBounceContactSide();
    if (!twoTracks && mode !== "pendulum") branches[0] = {...upper};
    const point = axisPoint(upper);
    column = point.center;
    if (mode === "double" || (mode === "inward" && !split)) simultaneousPasses(point, axisPoint(branches[0]));
    else if (twoTracks) passAt(point, axisPoint(branches[0]));
    else passAt(point);
    frame++;
    if (!watchContact || !moved || (twoTracks && !otherMoved)) return false;
    const after = branches[0].column - branches[1].column;
    if (vertical && twoTracks && split && mode !== "double")
      return before !== 0 && (after === 0 || Math.sign(after) !== Math.sign(before));
    const contact = (vertical ? rhombRows() : 2 * depth) - 1;
    return mode === "inward" ? Math.abs(before) > contact && Math.abs(after) <= contact
      : Math.abs(before) < contact && Math.abs(after) >= contact;
  }

  function advanceJoint() {
    routeWrap = currentWrap();
    routeWrapY = currentWrapY();
    const mode = jointRoute?.value || "cw";
    const openWidth = openFieldWidth;
    let dx = 0, dy = 0;
    const spiralStep = frame && mode.startsWith("spiral");
    if (spiralStep) {
      const directions = mode === "spiral-ccw" ? [[0, -1], [-1, 0], [0, 1], [1, 0]]
        : [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const [x, y] = directions[spiral.leg % 4];
      dx = spiral.x + x;
      dy = spiral.y + y;
    } else if (frame) {
      const directions = mode === "cross" ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
        : mode === "ccw" ? [[0, -1], [-1, 0], [0, 1], [1, 0]]
          : [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const radius = Math.floor((frame - 1) / 4) + 1;
      const [x, y] = directions[(frame - 1) % 4];
      dx = x * radius;
      dy = y * radius;
    }
    if (openWidth || openFieldHeight) {
      growFieldToReach(openWidth ? Math.abs(dx) + vertexSideReach() : null, openFieldHeight ? Math.abs(dy) : null);
    }
    if (spiralStep) {
      spiral.x = dx;
      spiral.y = dy;
      if (++spiral.walked === spiral.length) {
        spiral.walked = 0;
        spiral.leg++;
        if (spiral.leg % 2 === 0) spiral.length++;
      }
    }
    const center = horizontalCenter() + dx;
    const first = horizontalMargin();
    const top = verticalCenter() + dy;
    const firstRow = verticalFirst();
    const point = {
      center: openWidth ? center : first + MayatnikEdgeFlow.mapColumn(center - first, field.W - 2 * first, !routeWrap),
      top: openFieldHeight ? top : firstRow + MayatnikEdgeFlow.mapColumn(top - firstRow, verticalPositions(), !routeWrapY)
    };
    jointPoints[frame % 2] = point;
    const placed = vertexStepPoint(point, frame);
    column = placed.center;
    passAt(placed);
    frame++;
    return false;
  }

  function retreatHubFrame() {
    const {W, H, val} = field;
    const target = frame - 1;
    if (target === 0) {
      val.fill(-1);
      initializeMotion();
      return;
    }

    // The Hub keeps the XOR wrap route fixed. Its first W apices fill a
    // contiguous interval, so the earlier unfilled cells can be recovered.
    const apex = column;
    const anchor = (W - 1) / 2;
    const full = target >= W;
    const leftmost = anchor - Math.floor(target / 2);
    const rightmost = anchor + Math.floor((target - 1) / 2);
    const firstOfParity = leftmost + ((apex - leftmost) & 1);
    const lastOfParity = rightmost - ((rightmost - apex) & 1);

    // Undo bottom-up to read the same updated parents as the forward pass.
    for (let r = H - 1; r >= 1; r--) {
      const radius = Math.min(r, H - 1 - r);
      const left = apex - radius;
      const right = Math.min(apex + radius, W - 1);
      const row = r * W;
      let prefix = 0;
      for (let c = left < 0 ? left & 1 : left; c <= right; c += 2) {
        const upper = row - W + c;
        const upperLeft = c > 0 && val[upper - 1] === 1;
        let contribution;
        if (r < depth) contribution = upperLeft ^ (c + 1 < W && val[upper + 1] === 1);
        else if (r === depth) contribution = Number(val[upper] === 1);
        else contribution = prefix ^= upperLeft;
        const wasFilled = full || (firstOfParity <= lastOfParity && c >= firstOfParity - radius && c <= lastOfParity + radius);
        val[row + c] = wasFilled ? val[row + c] ^ contribution : -1;
      }
    }
    if (!full) val[apex] = -1;
    const branch = branches[target % 2];
    branch.column = MayatnikEdgeFlow.mapColumn(apex - branch.direction, W, false);
    frame = target;
    column = branches[(target - 1) % 2].column;
  }

  function discardCheckpointsFrom(at) {
    for (const saved of checkpoints.keys()) if (saved >= at) checkpoints.delete(saved);
  }

  function findCheckpoint(target, start) {
    let checkpoint = null;
    for (const [at, saved] of checkpoints) {
      if (at > start && at <= target) {
        if (hasFieldAxisA && at % 2 === 1 && saved.fieldAxisAOffset == null) continue;
        start = at;
        checkpoint = {at, saved};
      }
    }
    return checkpoint;
  }

  function restoreCheckpoint(at, checkpoint) {
    rowLayout = null;
    holeCountPainter?.clear();
    if (!collectingWaveSource) sequenceSearch?.invalidate();
    for (const {painter} of emptyFills) painter?.clear();
    invalidateContourRegions();
    const x = (field.W - checkpoint.width) / 2;
    const y = (field.H - checkpoint.height) / 2;
    fieldAxisAOffset = Number.isSafeInteger(checkpoint.fieldAxisAOffset) && Math.abs(checkpoint.fieldAxisAOffset) <= field.W
      ? checkpoint.fieldAxisAOffset : null;
    apexWave = options.apexPaint ? offsetApexWave(checkpoint.apexWave ?? null, checkpoint.width, x, y) : null;
    triangleLevelCache.delete(field);
    if (x || y) {
      field.val.fill(-1);
      copyCenteredField(checkpoint.bits, checkpoint.width, checkpoint.height, field);
    } else if (field.val !== checkpoint.bits) field.val.set(checkpoint.bits);
    const hasPaintedRows = checkpoint.endPaintedRow > checkpoint.firstPaintedRow;
    firstPaintedRow = hasPaintedRows ? checkpoint.firstPaintedRow + y : field.H;
    endPaintedRow = hasPaintedRows ? checkpoint.endPaintedRow + y : 0;
    const branchOffset = isVertical() ? y : x;
    branches = checkpoint.branches.map(item => ({...item, column: item.column + branchOffset}));
    column = checkpoint.column + x;
    routeWrap = checkpoint.routeWrap;
    routeWrapY = checkpoint.routeWrapY;
    jointPoints = checkpoint.jointPoints.map(point => ({center: point.center + x, top: point.top + y}));
    spiral = {...checkpoint.spiral};
    routeReverse = checkpoint.routeReverse;
    routeBounce = checkpoint.routeBounce ?? false;
    routeInsideBounce = checkpoint.routeInsideBounce ?? false;
    bounceContactSide = checkpoint.bounceContactSide ?? 0;
    frame = at;
  }

  function rememberAdjacentFrame() {
    if (!checkpointLimit || checkpoints.has(frame)) return;
    if (checkpoints.size >= checkpointLimit) checkpoints.delete(checkpoints.keys().next().value);
    checkpoints.set(frame, {...captureMotionState(), apexWave, bits: field.val.slice(), width: field.W, height: field.H});
  }

  function seek(target, lap = cycle && target >= cycle.start ? cycle.lap : 0, keepPlayback = false, preserveWave = false) {
    if (pendingRowPin !== target) pendingRowPin = null;
    if (!keepPlayback) phasePreviews?.clear();
    subframe = 0;
    if (!preserveWave) {
      pendingAnimatrix = null;
      fieldWave?.close();
    }
    sequenceSearch?.invalidate();
    if (!keepPlayback) stop();
    clearVertexFlash();
    fieldError = "";
    patternMarks = null;
    if (cycle) cycle.lap = lap;
    // A checkpoint at the target does not contain the preceding frame.
    const keepAnchor = target === frame && target === differenceAnchor;
    const needPrevious = (frameDifferenceEnabled() || needsPreviousRows()) && target > 0 && !keepAnchor &&
      (frame !== target || !recordedFrameDifference());
    const latest = needPrevious ? target - 1 : target;
    const current = frame <= latest ? frame : 0;
    const checkpoint = findCheckpoint(latest, current);
    const start = checkpoint?.at ?? current;
    const retreat = hubFour && target < frame && frame - target < target - start;
    if (target !== frame || needPrevious) frameDifference = differenceAnchor = null;
    if (!retreat && checkpoint) {
      restoreCheckpoint(start, checkpoint.saved);
      sequenceSearch?.replayErasure(field, frame);
    } else if (!retreat && frame > latest) {
      field.val.fill(-1);
      initializeRun();
    }
    pending = target - frame;
    seekTarget = pending ? target : null;
    syncTransport();
    syncEdgeButtons();
    if (!pending) announcePosition();
    redraw();
  }

  function searchBlocksStep() {
    return hasSequenceField() && sequenceSearch?.blocksStep(field, frame, cycle?.lap ?? 0);
  }

  function deferStepForSearch(step) {
    if (!hasSequenceField() || !sequenceSearch?.waitsForFrames() || (!pending && !searchBlocksStep())) return false;
    setPlaying(false);
    if (pending) finishStepBeforePainting = true;
    queuedSearchStep = step;
    syncTransport();
    schedule();
    return true;
  }

  function stepForward() {
    if (fieldWave?.values) return fieldWave.seek(Math.min(maxFrame, (fieldWave.target ?? fieldWave.transportFrame) + stepCount()));
    if (deferStepForSearch(stepForward)) return;
    if (frameSequenceActive()) {
      if (pending) return;
      stop();
      if (stepWithinFrame(1)) return;
    }
    if (!pending && frame === maxFrame) {
      syncTransport();
      return;
    }
    const count = bookEnabled && frameSequenceActive() ? 1 : stepCount();
    if (hubFour) {
      seek(Math.min(maxFrame, (seekTarget ?? frame) + count));
      finishStepBeforePainting = pending !== 0;
      return;
    }
    stop();
    pending = count;
    finishStepBeforePainting = true;
    syncTransport();
    schedule();
  }

  function stepBack() {
    if (fieldWave?.values) return fieldWave.seek(Math.max(0, (fieldWave.target ?? fieldWave.transportFrame) - stepCount()));
    if (deferStepForSearch(stepBack)) return;
    const cycling = frameSequenceActive();
    if (cycling) {
      if (pending) return;
      stop();
      if (stepWithinFrame(-1)) return;
    }
    const position = seekTarget ?? frame;
    const completed = cycle?.period ? cycle.lap * cycle.period : 0;
    const target = Math.max(0, position + completed - (bookEnabled && cycling ? 1 : stepCount()));
    const lap = cycle?.period ? Math.max(0, Math.floor((target - cycle.start) / cycle.period)) : 0;
    seek(target - (cycle?.period || 0) * lap, lap);
    if (cycling) {
      subframe = lastSubframe();
      syncTransport();
    }
    finishStepBeforePainting = pending !== 0;
  }

  function chooseBuildMode(mode) {
    if (mode === options.buildMode) return;
    const target = seekTarget ?? frame;
    options.buildMode = mode;
    if (fieldWave?.values) { rebuildForParameters(); save(); return; }
    sequenceSearch?.resetErasures();
    fieldError = "";
    field.val.fill(-1);
    checkpoints.clear();
    initializeRun();
    configureCycle();
    save();
    seek(target, 0);
  }

  function projectBox(start, end, bottom, square, top = 0) {
    if (!square) return {left: start, top, right: end, bottom};
    const s = Math.SQRT1_2;
    return {left: (start + top) * s, top: (top - end) * s, right: (end + bottom) * s, bottom: (bottom - start) * s};
  }

  function pageField() {
    return !zen && !hubFour && !hubScene && !inline && !variantPane;
  }

  function fieldColumns(columns = field.W) {
    if (field?.phaseRaster) return {start:0, end:columns, origin:0};
    const half = Math.floor(columns / 2);
    if (openFieldWidth) return {start: -half, end: half + 1, origin: half};
    if (fractalActive()) return {start: 0, end: columns, origin: 0};
    return {start: options.joinLeft ? -half : 0, end: columns + (options.joinRight ? half : 0), origin: 0};
  }

  function fieldRowOrigin(rows = field.H) {
    if (field?.phaseRaster) return 0;
    return openFieldHeight ? (rows - (4 * depth - 1)) / 2 : 0;
  }

  function fullFieldBounds(columns = field.W, rows = field.H) {
    if (paintScene.packed?.source === field && columns===field.W && rows===field.H) return paintScene.packed.bounds;
    if (rhombCopiesActive()) return rhombCopyBounds();
    if (selectedAssembly === "four") return fourPendulums.bounds(field, !showAssemblyOnly);
    if (fractalActive()) rows = options.fractalUpper && fractalMirrorMode !== "off" ? depth + fractalTileHeight(depth) : Math.min(rows, depth);
    const {start, end} = fieldColumns(columns);
    const origin = fieldRowOrigin(rows);
    return projectBox(start, end, rows - origin, options.square, -origin);
  }

  function projectedBounds() {
    const packed = packedFieldRows();
    if (packed) return packed.bounds;
    if (frameSequenceActive() && field) {
      if (bookEnabled) return window.MayatnikRhombBook.bounds(field, bookControls.projection);
      const width = Math.ceil(field.W / 2), height = Math.ceil(field.H / 2);
      const cx = field.W / 2 - fieldColumns().origin, cy = field.H / 2 - fieldRowOrigin();
      const center = projectBox(cx, cx, cy, options.square, cy);
      const left = Math.round(center.left - width / 2), top = Math.round(center.top - height / 2);
      return {left, top, right:left + width, bottom:top + height};
    }
    if (fieldWave?.values) {
      return waveFieldLayout().bounds;
    }
    if (rhombCopiesActive()) return rhombCopyBounds();
    const assemblyBounds = assemblyResultBounds(isolatedAssembly());
    if (assemblyBounds) return assemblyBounds;
    if (selectedAssembly === "four") return fullFieldBounds();
    if (hubScene && !hubTriangleFeed && hubLayers.triangle.enabled) {
      const {width, height} = trianglePairGeometry;
      const center = horizontalCenter() - fieldColumns().origin;
      const left = center - Math.floor((width - 1) / 2);
      const pair = projectBox(left, left + width, height, options.square);
      if (!hubLayers.rhomb.enabled && !hubLayers.compare.enabled) return pair;
      const host = fullFieldBounds();
      return {left: Math.min(host.left, pair.left), right: Math.max(host.right, pair.right),
        top: Math.min(host.top, pair.top), bottom: Math.max(host.bottom, pair.bottom)};
    }
    if (builder?.active || fractalActive() || !pageField() || view.gifCrop.enabled || narrowVertical()) return fullFieldBounds();
    const {start, end} = fieldColumns();
    const origin = fieldRowOrigin();
    if (endPaintedRow > firstPaintedRow) {
      const copyLast = rowFill === "down" && canPackRows() && endPaintedRow < field.H &&
        ((endPaintedRow - 1) & 1) === renderedRowParity(origin);
      return projectBox(start, end, endPaintedRow + Number(copyLast) - origin, options.square, firstPaintedRow - origin);
    }
    const top = verticalCenter() - origin;
    return projectBox(start, end, top + rhombRows(), options.square, top);
  }

  // Render from the allocated array while the viewport and crop keep stable coordinates.
  function fieldRaster(x, y, scale, bounds) {
    const selection = fieldSelection();
    if (paintScene.packed?.source === field) {
      const {rows, unfold} = paintScene.packed;
      return {x,y,bounds:{...bounds, rowMap:rows},unfold,selection};
    }
    const origin = fieldRowOrigin();
    if (!origin) return {x, y, bounds, selection};
    const dx = options.square ? origin * Math.SQRT1_2 : 0;
    const dy = options.square ? dx : origin;
    return {x: x - dx * scale, y: y - dy * scale, selection,
      bounds: {left: bounds.left + dx, right: bounds.right + dx, top: bounds.top + dy, bottom: bounds.bottom + dy}};
  }

  function coinBounds() {
    const side = triangleSide();
    const left = side === "right" ? depth - 1 : 0;
    const right = side === "left" ? depth : 2 * depth - 1;
    return projectBox(left, right, rhombRows(), options.coinSquare);
  }

  function restoreGifCrop(saved) {
    const area = saved?.area;
    const valid = area && [area.left, area.top, area.right, area.bottom].every(Number.isSafeInteger) &&
      area.left < area.right && area.top < area.bottom;
    const format = videoFormats.some(item => item.id === saved?.format) ? saved.format : "";
    return {enabled: saved?.enabled === true, locked: !format && !!valid && saved?.locked === true, area: valid ? {...area} : null, format};
  }

  function gifCropLimits(camera) {
    const bounds = camera === view ? (fieldWave?.values && fieldWave.blocks.length ? waveFieldLayout().bounds
      : assemblyResultBounds(isolatedAssembly()) ?? fullFieldBounds()) : coinBounds();
    const {left, top, right, bottom} = bounds;
    return {left: Math.floor(left), top: Math.floor(top), right: Math.ceil(right), bottom: Math.ceil(bottom)};
  }

  function confineGifCrop(area, limits) {
    const width = Math.min(area.right - area.left, limits.right - limits.left);
    const height = Math.min(area.bottom - area.top, limits.bottom - limits.top);
    const left = clamp(area.left, limits.left, limits.right - width);
    const top = clamp(area.top, limits.top, limits.bottom - height);
    return {left, top, right: left + width, bottom: top + height};
  }

  function initialGifCrop(camera, element, limits, fraction = .5) {
    let {left, top, right, bottom} = limits;
    const rect = element.getBoundingClientRect();
    if (camera.raster && rect.width && rect.height) {
      const {x, y, scale} = camera.raster;
      const dx = element.width / rect.width, dy = element.height / rect.height;
      const visibleLeft = Math.max(left, (-rect.left * dx - x) / scale, -x / scale);
      const visibleTop = Math.max(top, (-rect.top * dy - y) / scale, -y / scale);
      const visibleRight = Math.min(right, ((innerWidth - rect.left) * dx - x) / scale, (element.width - x) / scale);
      const visibleBottom = Math.min(bottom, ((innerHeight - rect.top) * dy - y) / scale, (element.height - y) / scale);
      if (visibleLeft < visibleRight && visibleTop < visibleBottom) {
        ({left, top, right, bottom} = {left: visibleLeft, top: visibleTop, right: visibleRight, bottom: visibleBottom});
      }
    }
    const width = Math.max(1, Math.floor((right - left) * fraction));
    const height = Math.max(1, Math.floor((bottom - top) * fraction));
    const start = Math.round((left + right - width) / 2), from = Math.round((top + bottom - height) / 2);
    return {left: start, top: from, right: start + width, bottom: from + height};
  }

  function gifCropArea(camera, element) {
    const limits = gifCropLimits(camera);
    const {gifCrop} = camera;
    const format = fixedVideoFormat(camera);
    if (format) {
      const source = gifCrop.area ?? initialGifCrop(camera, element, limits, 1);
      const left = Math.round(source.left), top = Math.round(source.top);
      return gifCrop.area = {left,top,right:left+format.width,bottom:top+format.height};
    }
    const area = confineGifCrop(gifCrop.area ?? initialGifCrop(camera, element, limits), limits);
    if (!gifCrop.locked || !gifCrop.area) gifCrop.area = area;
    return area;
  }

  function toggleGifCrop(camera, element) {
    if (camera === view && liveRecorder?.active) return;
    camera.gifCrop.enabled = !camera.gifCrop.enabled;
    if (camera.gifCrop.enabled) gifCropArea(camera, element);
    camera.scale = limitPixelScale(camera.scale, camera);
    syncEdgeButtons();
    save();
    redraw();
  }

  function syncGifCropLockButton(button, camera) {
    button.disabled = camera === view && liveRecorder?.active;
    button.hidden = !camera.gifCrop.enabled || !!fixedVideoFormat(camera);
    const pressed = String(camera.gifCrop.locked);
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
  }

  function toggleGifCropLock(camera, element) {
    if (camera === view && liveRecorder?.active) return;
    if (!camera.gifCrop.enabled || fixedVideoFormat(camera)) return;
    if (!camera.gifCrop.locked) gifCropArea(camera, element);
    camera.gifCrop.locked = !camera.gifCrop.locked;
    syncEdgeButtons();
    syncMirrors();
    save();
    redraw();
  }

  function canEditGifCrop(camera) {
    return camera.gifCrop.enabled && !camera.gifCrop.locked;
  }

  function liveInsetBounds() {
    if (isolatedAssembly() || selectedAssembly === "four") return null;
    if (!liveInsetEnabled || !view.gifCrop.enabled) return null;
    const main = gifCropArea(view, canvas);
    const width = Math.max(1, Math.floor((main.right - main.left) / 4)), height = main.bottom - main.top;
    const left = Math.round(liveInsetArea?.left ?? main.right - width);
    const top = Math.round(liveInsetArea?.top ?? main.top);
    const area = {left, top, right:left + width, bottom:top + height};
    liveInsetArea = fixedVideoFormat() ? area : confineGifCrop(area, gifCropLimits(view));
    return liveInsetArea;
  }

  function paintLiveInset(context, camera, x, y, scale, ratio) {
    if (camera !== view) return;
    const area = liveInsetBounds();
    if (!area) return;
    context.save();
    context.strokeStyle = "#0b1620";
    context.lineWidth = 3 * ratio;
    const left = x + area.left * scale, top = y + area.top * scale;
    const width = (area.right - area.left) * scale, height = (area.bottom - area.top) * scale;
    context.strokeRect(left, top, width, height);
    context.strokeStyle = "#ffe900";
    context.lineWidth = ratio;
    context.setLineDash([5 * ratio, 4 * ratio]);
    context.strokeRect(left, top, width, height);
    context.fillStyle = "#ffe900";
    context.font = 14 * ratio + "px sans-serif";
    context.shadowColor = "#000";
    context.shadowBlur = 3 * ratio;
    context.fillText("2", left + 5 * ratio, top + 18 * ratio);
    context.restore();
  }

  function syncVideoFormatControls() {
    const format = videoFormats.find(item => item.id === view.gifCrop.format);
    const label = byId("romb-video-format-label");
    if (label) label.textContent = format?.label ?? "Область";
    for (const button of document.querySelectorAll("[data-video-format]")) {
      button.setAttribute("aria-pressed",String(button.dataset.videoFormat === (format?.id ?? "")));
      button.disabled = !!liveRecorder?.active;
    }
    for (const button of document.querySelectorAll("[data-video-guide]")) {
      const format = videoFormats.find(item => item.id === button.dataset.videoGuide);
      const enabled = view.gifCrop.enabled && videoGuides.has(format.id);
      button.setAttribute("aria-pressed",String(enabled));
      button.style.setProperty("--guide-color",format.color);
      const label = format.label + " · " + format.width + " × " + format.height + " — рамка " + (enabled ? "включена; нажмите, чтобы скрыть" : "выключена; нажмите, чтобы показать");
      button.title = label;
      button.setAttribute("aria-label",label);
    }
  }

  function paintVideoGuides(context, area, x, y, scale, ratio) {
    const cx = (area.left+area.right)/2, cy = (area.top+area.bottom)/2;
    context.save(); context.font = 12*ratio + "px sans-serif"; context.textBaseline = "bottom";
    for (const format of videoFormats) {
      if (!videoGuides.has(format.id)) continue;
      const left = x+(cx-format.width/2)*scale, top = y+(cy-format.height/2)*scale;
      const width = format.width*scale, height = format.height*scale;
      context.strokeStyle = "#000"; context.lineWidth = 3*ratio; context.strokeRect(left,top,width,height);
      context.strokeStyle = format.color; context.lineWidth = ratio; context.strokeRect(left,top,width,height);
      const label = format.label + " · " + format.width + " × " + format.height;
      const labelWidth = context.measureText(label).width;
      context.fillStyle = "#000"; context.fillRect(left,top-18*ratio,labelWidth+8*ratio,18*ratio);
      context.fillStyle = format.color; context.fillText(label,left+4*ratio,top-3*ratio);
    }
    context.restore();
  }

  function syncRecordingOverview(job) {
    if (rhombCopiesActive() || selectedAssembly === "four" || !showOverview || !overviewContext || job.isInset) { job.overview = null; return; }
    job.overview ??= {};
    Object.assign(job.overview, {width:job.width, height:job.height, video:true,
      background:getComputedStyle(overviewMap).backgroundColor, styles:getComputedStyle(root)});
  }

  function paintRecordingPhases(context, area, displayScale) {
    const width=area.right-area.left,height=area.bottom-area.top;
    if(!recordingPhasePreview || recordingPhasePreview.image.width!==width || recordingPhasePreview.image.height!==height) {
      const surface=document.createElement("canvas");surface.width=width;surface.height=height;
      const image=new ImageData(width,height);
      recordingPhasePreview={surface,context:surface.getContext("2d"),image,
        words:new Uint32Array(image.data.buffer),samples:createFlatSamples(width,true)};
    }
    const preview=recordingPhasePreview,marks=livePatternMarks();
    const geometry={width,height,scale:1,bounds:area,x:-area.left,y:-area.top};
    const fullLayout=fullPhaseLayout();
    const savedStrobe=strobeRendering;
    let rectangles;
    try {
      strobeRendering=strobeActive() && strobe.inverted;
      const raster = fieldRaster(geometry.x,geometry.y,1,area);
      paintFieldColors(raster,1,width,height,marks,preview.words,preview.samples);
      paintScopedStrobe(raster, geometry.x, geometry.y, 1, width, height, marks, preview.words);
      let source=preview.words;
      if (!fullLayout) {
        preview.sourceWords ??= new Uint32Array(preview.words.length);
        preview.sourceWords.set(preview.words);
        preview.words.fill(0);
        source=preview.sourceWords;
      }
      rectangles=composeCornerPhases(preview.words,geometry,marks,source);
    } finally {strobeRendering=savedStrobe;}
    preview.context.putImageData(preview.image,0,0);
    if (fullLayout) {
      for (const box of rectangles) context.drawImage(preview.surface, box.x, box.y, box.width, box.height,
        box.x, box.y, box.width, box.height);
      return;
    }
    const screenWidth = Math.floor(width * displayScale), screenHeight = Math.floor(height * displayScale);
    const {cornerSize} = window.MayatnikRhombCornerPhases;
    context.save();
    context.scale(1 / displayScale, 1 / displayScale);
    const {e, f} = context.getTransform();
    context.translate(Math.round(e) - e, Math.round(f) - f);
    for (const [index, box] of rectangles.entries()) {
      const right = index % 2, bottom = index >= 2;
      const w = cornerSize(box.width, screenWidth, right, width > screenWidth);
      const h = cornerSize(box.height, screenHeight, bottom, height > screenHeight);
      if (!w || !h) continue;
      const srcX = box.x + (right ? box.width - w : 0);
      const srcY = box.y + (bottom ? box.height - h : 0);
      context.drawImage(preview.surface, srcX, srcY, w, h,
        right ? screenWidth - w : 0, bottom ? screenHeight - h : 0, w, h);
    }
    context.restore();
  }

  function paintRecordingPreview(context, area, x, y, scale) {
    const width = area.right-area.left, height = area.bottom-area.top;
    Object.assign(recordingPreview, {width,height,bounds:area});
    syncRecordingOverview(recordingPreview);
    const overlay = fullPhaseLayout() ? null : recordingPreview.overview;
    if (overlay) paintRecordingOverview(recordingPreview,livePatternMarks());
    context.save();
    context.translate(x+area.left*scale,y+area.top*scale);
    context.scale(scale,scale);
    context.beginPath(); context.rect(0,0,width,height); context.clip();
    context.imageSmoothingEnabled = false;
    if (overlay) {
      context.save();
      // A second recording area replaces the right quarter before the watermark.
      if (liveInsetEnabled) {
        context.beginPath(); context.rect(0,0,width-Math.floor(width/4),height); context.clip();
      }
      context.drawImage(overlay.canvas,overlay.left,overlay.top);
      context.restore();
    }
    if (selectedAssembly !== "four" && options.cornerPhases && !hubTriangleFeed) paintRecordingPhases(context,area,scale);
    if (hubScene && !hubTriangleFeed) paintVideoWatermark(context,width,height);
    context.restore();
  }

  function paintGifCrop(context, element, camera, x, y, scale, ratio) {
    camera.raster = {x, y, scale};
    const editing = canEditGifCrop(camera);
    element.classList.toggle("romb-crop-mode", editing);
    const area = camera.gifCrop.enabled ? gifCropArea(camera, element) : null;
    if (camera === view) {
      syncVideoFormatControls();
      const button = byId("romb-live-wide");
      const pressed = String(!!area && (area.right-area.left)*9 === (area.bottom-area.top)*16);
      if (button && button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed",pressed);
    }
    if (!area) return;
    if (camera === view) {
      paintVideoGuides(context,area,x,y,scale,ratio);
      if (!isolatedAssembly()) paintRecordingPreview(context,area,x,y,scale);
    }
    const left = x + area.left * scale, top = y + area.top * scale;
    const right = x + area.right * scale, bottom = y + area.bottom * scale;
    context.save();
    context.strokeStyle = "#0b1620";
    context.lineWidth = 3 * ratio;
    context.strokeRect(left, top, right - left, bottom - top);
    context.strokeStyle = "#fff";
    context.lineWidth = ratio;
    context.setLineDash(editing && !fixedVideoFormat(camera) ? [5 * ratio, 4 * ratio] : []);
    context.strokeRect(left, top, right - left, bottom - top);
    if (camera === view) {
      const label = (area.right - area.left) + " × " + (area.bottom - area.top) + " · видео 1/1";
      context.font = 12 * ratio + "px sans-serif";
      context.textBaseline = "top";
      const pad = 4 * ratio, labelWidth = context.measureText(label).width + 2 * pad;
      const labelX = clamp(left + pad, pad, Math.max(pad, element.width - labelWidth - pad));
      const labelY = clamp(camera===view && options.cornerPhases ? top-24*ratio : top+pad, pad, Math.max(pad, element.height - 22 * ratio));
      context.fillStyle = "rgba(0,0,0,.85)";
      context.fillRect(labelX, labelY, labelWidth, 20 * ratio);
      context.fillStyle = "#fff";
      context.fillText(label, labelX + pad, labelY + pad);
    }
    if (!editing || fixedVideoFormat(camera) || camera === view && liveRecorder?.active) {
      context.restore();
      paintLiveInset(context, camera, x, y, scale, ratio);
      return;
    }
    context.setLineDash([]);
    context.fillStyle = "#fff";
    context.strokeStyle = "#0b1620";
    const handle = 8 * ratio;
    for (const px of [left, right]) {
      for (const py of [top, bottom]) {
        context.fillRect(px - handle / 2, py - handle / 2, handle, handle);
        context.strokeRect(px - handle / 2, py - handle / 2, handle, handle);
      }
    }
    context.restore();
    paintLiveInset(context, camera, x, y, scale, ratio);
  }

  function limitPixelScale(scale, camera) {
    if (camera === view && bookEnabled && frameSequenceActive()) return scale;
    // Lock the physical raster even when fitting, restoring a scene or framing video.
    if (camera === view && zoomMode === "locked") return 1;
    if (camera === view && separateHalfPhases) {
      if (zoomMode === "compare") return 1;
      if (zoomMode === "fixed" && scale !== null) return Math.max(1, scale);
    }
    if (scale !== null && camera === view && hubScene && !hubTriangleFeed && !camera.gifCrop.enabled) return Math.max(zoomMode === "fixed" ? 1 : 1/4,scale);
    return scale !== null && camera === view && zoomMode === "fixed" && !camera.gifCrop.enabled ? Math.max(1, scale) : scale;
  }

  function canCompareScale() {
    if (separateHalfPhases || fieldWave?.values) return false;
    if (isolatedAssembly() && !assemblyPhaseSlots.length) return false;
    return zoomMode === "compare" && !hubTriangleFeed && !view.gifCrop.enabled && !!comparison;
  }

  function multiplePhaseView() {
    return separateHalfPhases && zoomMode === "compare" && !(bookEnabled && frameSequenceActive()) &&
      (!fieldWave?.values || showWaveOriginal);
  }

  function useHalfPhaseGrid() {
    return !mobileDraft?.matches && (halfPhaseLayout === "grid" || halfPhaseLayout === "manual");
  }

  function halfPhaseMode() {
    return multiplePhaseView() && !frameSequenceActive();
  }

  function plainPhaseFactor(scale) {
    if (!separateHalfPhases || zoomMode !== "plain" || frameSequenceActive() || !(scale > 0 && scale < 1)) return 0;
    return clamp(Math.round(1 / scale), 2, maxFrame);
  }

  function syncPlainPhaseButton(factor) {
    if (!plainPhaseButton) return;
    plainPhaseButton.hidden = zoomMode !== "plain" || frameSequenceActive();
    if (plainPhaseButton.hidden) return;
    const index = plainPhaseIndices.get(factor) ?? 0;
    if (plainPhaseButton.dataset.factor === String(factor) && plainPhaseButton.dataset.index === String(index)) return;
    plainPhaseButton.dataset.factor = String(factor);
    plainPhaseButton.dataset.index = String(index);
    plainPhaseButton.disabled = factor < 2;
    plainPhaseButton.textContent = index < 999 ? String(index + 1) : "↻";
    plainPhaseButton.title = factor < 2 ? "Для переключения фаз уменьшите масштаб ниже 1/1"
      : `Фаза ${index + 1} из ${formatter.format(factor * factor)}. Показать следующую фазу выборки 1/${factor}`;
    plainPhaseButton.setAttribute("aria-label", plainPhaseButton.title);
  }

  function frameSequenceActive() {
    return (phaseCycleEnabled || bookEnabled) && !selectedAssembly && !fieldWave?.values && !privateRunDepth;
  }

  function lastSubframe() {
    return bookEnabled ? bookControls.lastSlot : 3;
  }

  function bookHoldsFrame() {
    return bookEnabled && bookControls.holdFrame && frameSequenceActive();
  }

  function bookTurn() {
    return (frame + (cycle?.lap ?? 0) * (cycle?.period ?? 0) + bookOffset) % 4;
  }

  function fitBook() {
    fit(null);
    view.x = view.y = 0;
  }

  function leaveBook() {
    if (!bookEnabled) return;
    bookEnabled = false;
    scrollToBook = false;
    subframe = 0;
    if (beforeBookView) Object.assign(view, beforeBookView);
    else fit(1);
    beforeBookView = null;
  }

  function syncPhaseOrder() {
    if (!separateHalfPhases || !phaseCycleButton) return;
    const sequenceActive = frameSequenceActive();
    if (bookControls) {
      const open = bookEnabled && sequenceActive;
      bookButton.disabled = !!selectedAssembly || !!fieldWave?.values;
      bookButton.setAttribute("aria-pressed", String(open));
      bookButton.setAttribute("aria-expanded", String(open));
      bookPanel.hidden = bookPosition.hidden = !open;
      if (open) bookPosition.textContent = bookControls.label(subframe);
    }
    const active = phaseCycleEnabled && sequenceActive;
    const besidePreviews = phaseDepthGroup && multiplePhaseView();
    phaseCycleButton.parentElement.hidden = !besidePreviews || !!fieldWave?.values;
    const orderHost = besidePreviews ? phaseDepthGroup : phaseCycleButton.parentElement;
    if (phaseOrderPanel.parentElement !== orderHost) orderHost.append(phaseOrderPanel);
    phaseCycleButton.disabled = !!selectedAssembly || !!fieldWave?.values;
    phaseCycleButton.setAttribute("aria-pressed", String(active));
    phaseCycleButton.setAttribute("aria-expanded", String(Boolean(active || besidePreviews)));
    phaseOrderPanel.hidden = (!active && !besidePreviews) || (!!fieldWave?.values && halfPhaseLayout !== "manual");
    if (phaseOrderPanel.hidden) return;
    const manual = halfPhaseLayout === "manual";
    const factor = fieldWave?.values ? Math.max(2, samplePhaseFactor) : field ? Math.min(nestedPhaseFactor, maxNestedPhaseFactor()) : 2;
    const order = manual ? manualPhaseOrder(factor) : phaseOrder;
    const label = order.length ? (manual ? "Выбранные плитки · " : "Порядок фаз 1/2 · ") +
      order.map(id => id + 1).join(" → ") : "Выберите фазы";
    if (phaseOrderPanel.textContent !== label) phaseOrderPanel.textContent = label;
  }

  // A phase-only move leaves the source bits, frame number and lap intact.
  function stepWithinFrame(direction) {
    const end = lastSubframe();
    const next = subframe + direction;
    if (next >= 0 && next <= end) subframe = next;
    else if (bookHoldsFrame() || !canAdvanceFrames()) {
      subframe = direction > 0 ? 0 : end;
      if (bookEnabled) bookOffset = (bookOffset + direction + 4) % 4;
    }
    else {
      subframe = direction > 0 ? 0 : end;
      syncPhaseOrder();
      return false;
    }
    dirty = true;
    if (frame === 0 || frame === maxFrame) syncTransport();
    else syncPhaseOrder();
    schedule();
    return true;
  }

  function hasSequenceField() {
    return selectedAssembly !== "four" || halfPhaseMode();
  }

  function phaseSearchScope(source, wave = false, placement = null) {
    if (!source || !multiplePhaseView()) return null;
    const free = halfPhaseLayout === "free";
    const factor = free ? 2 : wave ? Math.max(2, samplePhaseFactor) : Math.min(nestedPhaseFactor, maxNestedPhaseFactor());
    const origin = [fieldColumns(source.W).origin % factor, fieldRowOrigin(source.H) % factor];
    const ids = halfPhaseLayout === "manual" ? manualPhaseOrder(factor) : null;
    const flips = free ? placement?.map(point => point[2] ?? 0) : undefined;
    return {factor, origin, ids, flips};
  }

  function focusSampledHit(column, row, phase, factor, block) {
    const index = phase[1] * factor + phase[0];
    halfPhaseFocus = {column, row, index, block};
    phaseFactor = factor;
    phasePage.value = String(Math.floor(index / 64) + 1);
    scrollToHalfPhases = true;
    redraw();
  }

  function setFieldZoomMode(mode) {
    zoomMode = mode;
    if (mode !== "compare" && phaseCycleEnabled) {
      phaseCycleEnabled = false;
      subframe = 0;
      syncTransport();
    }
    sequenceSearch?.syncTarget();
  }

  function fittedPixelScale(rect, camera, bounds) {
    const dpr = devicePixelRatio || 1;
    if (camera === view && bookEnabled && frameSequenceActive()) {
      return window.MayatnikRhombBook.fitViewport(field, bookControls.projection,
        Math.max(1, Math.round(rect.width * dpr)), Math.max(1, Math.round(rect.height * dpr))).scale;
    }
    const turn = camera === view && fieldTurn?.active;
    const screen = turn ? fieldTurn.physicalRect() : rect;
    const across = Math.round((turn ? fieldStage.getBoundingClientRect().width : rect.width) * dpr) /
      (turn && fieldTurn.odd ? bounds.bottom - bounds.top : bounds.right - bounds.left);
    const page = camera === view && pageField();
    const available = page && !camera.gifCrop.enabled && !isolatedAssembly() && selectedAssembly !== "four" ? across
      : Math.min(across, Math.round((page ? innerHeight : screen.height) * dpr) /
        (turn && fieldTurn.odd ? bounds.right - bounds.left : bounds.bottom - bounds.top));
    if (available <= 0) return 1;
    const scale = available >= 1 ? Math.floor(available) : 1 / Math.ceil(1 / available);
    // Fit the adjacent columns together in auto zoom. A selected pixel lock still applies.
    if (!separateHalfPhases && camera === view && zoomMode === "fixed" && fieldWave?.values && waveUnfoldsSideways()) return scale;
    return limitPixelScale(scale, camera);
  }

  function fieldFitRect() {
    if (canCompareScale()) return fieldBoard.getBoundingClientRect();
    // The comparison takes space from the canvas after the scale is chosen.
    const assembly = fieldBoard.dataset.assembly;
    if (!assembly && (zen || sidePhaseLayout)) return fieldBoard.getBoundingClientRect();
    const rect = fieldStage.getBoundingClientRect();
    if (!sidePhaseLayout || !assembly || zoomMode !== "compare" || fieldBoard.hasAttribute("data-assembly-stack")) return rect;
    // Fit against the assembly layout before adding the phase column.
    const ratio = devicePixelRatio || 1;
    const panes = assembly === "sides" ? 3 : 2;
    const width = fieldBoard.getBoundingClientRect().width;
    return {width: Math.floor((width * ratio - 2 * (panes - 1)) / panes) / ratio, height: rect.height};
  }

  function scaleFor(rect, camera = view, bounds = projectedBounds()) {
    const selected = camera === view ? selectedFieldScale(bounds, rect) : camera.scale ?? fittedPixelScale(rect, camera, bounds);
    return (camera === view && canCompareScale() ? Math.max(1, selected) : selected) / (devicePixelRatio || 1);
  }

  function selectedFieldScale(bounds, rect) {
    const scale = view.scale !== null ? limitPixelScale(view.scale, view)
      : fittedPixelScale(phaseList ? fieldFitRect() : rect ?? canvas.getBoundingClientRect(), view, bounds);
    if (liveRhombPair() && !(scale < 1 && canCompareScale())) return Math.max(1, Math.floor(scale));
    return scale;
  }

  function scaleLabel(scale) {
    if (!Number.isFinite(scale) || scale <= 0) return "—";
    if (Math.abs(scale - Math.round(scale)) < 1e-9 && scale >= 1) return Math.round(scale) + "/1";
    const inverse = 1 / scale;
    if (scale < 1 && Math.abs(inverse - Math.round(inverse)) < 1e-9) return "1/" + Math.round(inverse);
    // Continued fractions also handle arbitrary zoom values restored from old links.
    let n0 = 0, n1 = 1, d0 = 1, d1 = 0, rest = scale;
    for (let i = 0; i < 32; i++) {
      const whole = Math.floor(rest), n = whole*n1+n0, d = whole*d1+d0;
      if (!Number.isSafeInteger(n) || d > 1000000000) break;
      [n0,n1,d0,d1] = [n1,n,d1,d];
      if (Math.abs(n/d-scale) < 1e-9 || rest === whole) break;
      rest = 1/(rest-whole);
    }
    return n1 > 0 && d1 > 0 ? n1 + "/" + d1 : "1/" + Math.round(inverse);
  }

  function updateZoomReadout(scale) {
    shownScaleLabel = scaleLabel(scale);
    const readout = byId("romb-zoom-readout");
    if (readout) {
      if (readout.textContent !== shownScaleLabel) readout.textContent = shownScaleLabel;
      const reduced = String(scale < 1);
      if (readout.dataset.reduced !== reduced) readout.dataset.reduced = reduced;
    }
    if (hubScene && !hubTriangleFeed && sentScaleLabel !== shownScaleLabel) {
      sentScaleLabel = shownScaleLabel;
      window.parent.postMessage({type:"zerk-hub-zoom-value", label:shownScaleLabel}, hubTargetOrigin);
    }
  }

  function updateViewBounds(center = false) {
    patternPainter = null;
    patternMarks = null;
    if (center || view.scale === null) {
      const {left, top, right, bottom} = fixedVideoFormat() ? gifCropArea(view,canvas) : projectedBounds();
      view.x = (left + right) / 2;
      view.y = (top + bottom) / 2;
    }
  }

  function fit(scale = null) {
    view.scale = limitPixelScale(scale, view);
    updateViewBounds(true);
  }

  function fitCoin(scale = null) {
    const {left, top, right, bottom} = coinBounds();
    coinView.scale = scale;
    coinView.x = (left + right) / 2;
    coinView.y = (top + bottom) / 2;
  }

  function toggleSquare(coin = false) {
    const camera = coin ? coinView : view;
    const key = coin ? "coinSquare" : "square";
    const {x, y} = camera;
    const s = Math.SQRT1_2;
    options[key] = !options[key];
    if (!camera.gifCrop.locked) camera.gifCrop.area = null;
    if (fieldWave?.values && !coin) {
      // Rotate each result in its own slot; the N-stack itself is not rotated.
      updateViewBounds();
    } else if (options[key]) {
      camera.x = (x + y) * s;
      camera.y = (y - x) * s;
    } else {
      camera.x = (x - y) * s;
      camera.y = (x + y) * s;
    }
    if (coin) {
      if (camera.scale === null) fitCoin();
    } else updateViewBounds();
    syncEdgeButtons();
    save();
    redraw();
  }

  function boundCenter(center, extent, visible) {
    const half = Math.min(extent, visible) / 2;
    return clamp(center, half, extent - half);
  }

  function canPanDraftField() {
    return draftTwo && mainTab && !builder?.editing && !fieldWave?.values && !fieldTurn?.active &&
      (!options.cornerPhases || liveRhombPair()) && !rhombCopiesActive() && !frameSequenceActive() && !view.gifCrop.enabled &&
      !fixedVideoFormat() && (!selectedAssembly || selectedAssembly === "sides") &&
      !fieldBoard.classList.contains("romb-phases-only");
  }

  function panCenter(center, extent, visible) {
    // Keep the centre of a small drawing reachable, even at the edge of the viewport.
    const radius = Math.max(0, (extent - visible) / 2) + .4 * visible;
    return clamp(center, extent / 2 - radius, extent / 2 + radius);
  }

  function matchingBlock(row, col, firstCenter, secondCenter) {
    const {W, H} = field;
    const top = row - (row & 1);
    const offset = col - firstCenter;
    const left = offset - (offset & 1);
    if (upperTriangleOnly() && (top < 0 || top + 1 >= H)) return false;
    const radius = upperTriangleOnly() ? top : Math.min(top, H - 2 - top);
    const a = firstCenter + left;
    const b = secondCenter + left;
    if (left < -radius || left + 1 > radius || a < 0 || b < 0 || a + 1 >= W || b + 1 >= W) return false;
    return equalBlock(top * W + a, top * W + b);
  }

  function matchingVerticalBlock(row, col, firstTop, secondTop) {
    const {W} = field;
    const localRow = row - firstTop;
    const top = localRow - (localRow & 1);
    if (upperTriangleOnly() && (top < 0 || top + 1 >= rhombRows())) return false;
    const radius = upperTriangleOnly() ? top : Math.min(top, rhombRows() - 2 - top);
    const center = depth - 1;
    const offset = col - center;
    const left = offset - (offset & 1);
    const x = center + left;
    if (left < -radius || left + 1 > radius || x < 0 || x + 1 >= W) return false;
    return equalBlock((firstTop + top) * W + x, (secondTop + top) * W + x);
  }

  function equalBlock(i, j) {
    const {W, val} = field;
    return val[i] >= 0 && val[i] === val[j] &&
      val[i + 1] >= 0 && val[i + 1] === val[j + 1] &&
      val[i + W] >= 0 && val[i + W] === val[j + W] &&
      val[i + W + 1] >= 0 && val[i + W + 1] === val[j + W + 1];
  }

  function repeatTone(row, col) {
    for (let i = 0; i < renderRhombs.length; i++) {
      const first = renderRhombs[i];
      for (let j = i + 1; j < renderRhombs.length; j++) {
        const second = renderRhombs[j];
        if (renderRhombs.length === 4 && first.half !== second.half) continue;
        if (first.center === second.center && first.top === second.top) continue;
        if (matchingPositionBlock(row, col, first, second) || matchingPositionBlock(row, col, second, first)) return 2;
      }
    }
    if (openFieldWidth) return 0;
    const half = Math.floor(field.W / 2);
    if (options.joinLeft && col >= field.W - half) return 4;
    if (options.joinRight && col < half) return 6;
    return 0;
  }

  function patternColor(layers, displayIndex, displayColumn, sourceIndex, displayWidth, sourceWidth) {
    if (!layers) return -1;
    if (layers.axis?.has(displayIndex)) return axisPattern;
    const {areaMarked, transitionColor} = window.MayatnikRhombPatternColors;
    // Area fills use the cell's bit. Both cells of a transition pair use the same palette slot.
    if (layers.area && areaMarked(layers.area, displayIndex, displayColumn, displayWidth, sourceWidth)) return 2;
    const transition = layers.transitions ? transitionColor(layers.transitions, sourceIndex) - 1 : -1;
    return transition >= 0 ? transition : layers.adjacent?.has(displayIndex) ? adjacentPattern : -1;
  }

  function rowAxisGeometry(source = field, mask = null) {
    const hasBounds = source === field && firstPaintedRow < endPaintedRow;
    const first = hasBounds ? Math.max(0, firstPaintedRow) : 0;
    const end = hasBounds ? Math.min(source.H, endPaintedRow) : source.H;
    return window.MayatnikRhombPatternColors.rowAxes(source.val, source.W, first, end, mask);
  }

  function createPatternPainter(source = field) {
    const {start, end, origin} = fieldColumns(source.W);
    return window.MayatnikRhombPatternColors.create(
      source.W, source.H, start + origin, end + origin,
      {centerSideColumns: options.patternSideColumns}
    );
  }

  // Geometry of the two current source passes. Half modes keep the original
  // upper/lower pieces; joint routes retain the two most recent whole rhombs.
  function sourceRhombs(all = true, previous = false) {
    if (hubTriangleFeed) return trianglePairPoints(Math.max(0, frame - 1));
    if (fractalActive()) return [{center: depth - 1, top: 0}];
    const vertical = isVertical();
    const mode = vertical ? verticalMotion.value : horizontalMode();
    const split = (isHorizontal() && splitAxis("x")) || (vertical && splitAxis("y"));
    const last = Math.max(0, frame - 1);
    const recenter = !isJoint() && mode === "recenter";
    if (previous && (frame < 2 || (!isJoint() && mode !== "pendulum" && !recenter))) return [];
    const phase = recenter ? recenterPhase(last) : last;
    const active = phase % 2;
    const singleBranch = previous ? 1 - active : active;
    const singleStep = previous ? last - 1 : last;
    const lastForBranch = i => Math.max(0, last - Number(i !== active && !(recenter && !phase)));
    const sides = points => usesVertexSides()
      ? points.flatMap(point => [offsetPass(point, -1), offsetPass(point, 1)]) : points;
    if (!isJoint() && split && (mode === "sync" || mode === "inward")) {
      const upper = axisPoint(branches[1], last);
      if (options.triangleOnly) return sides([upper]);
      return sides([{...upper, half: "upper"}, {...axisPoint(branches[0], last), half: "lower"}]);
    }
    let points;
    if (previous && recenter) {
      const phase = recenterPhase(singleStep);
      const offset = phase % 2 ? -Math.ceil(phase / 2) : Math.floor(phase / 2);
      points = [vertexStepPoint({center:horizontalCenter() + offset, top:0}, singleStep)];
    } else if (isJoint()) points = all ? jointPoints.map((point, i) => vertexStepPoint(point, lastForBranch(i)))
      : [vertexStepPoint(jointPoints[singleBranch], singleStep)];
    else if (mode === "double" || mode === "inward") points = branches.map(branch => axisPoint(branch, last));
    else if (mode === "pendulum" || recenter) points = all ? branches.map((branch, i) => axisPoint(branch, lastForBranch(i)))
      : [axisPoint(branches[singleBranch], singleStep)];
    else points = [axisPoint(branches[1], last)];
    return sides(split && !options.triangleOnly
      ? points.flatMap(point => [{...point, half: "upper"}, {...lowerPoint(point), half: "lower"}]) : points);
  }

  function rhombCopiesUnavailable() {
    if (!activeWaveBlock && !privateRunDepth && fieldWave?.values) {
      for (const block of fieldWave.blocks) {
        const reason = withWaveBlock(block, fieldWave.pass, rhombCopiesUnavailable);
        if (reason) return reason;
      }
      return "";
    }
    if (hubFour || hubTriangleFeed || selectedAssembly) return "Копии доступны в обычном поле, без сборок и монеты.";
    if (fractalActive() || options.triangleOnly || options.square || usesVertexRoute() || usesVertexSides()) {
      return "Для копий нужны два целых неповёрнутых ромба с обычными вершинами.";
    }
    if (isVertical() || splitAxis("x") || !["pendulum", "double", "inward"].includes(horizontalMode())) {
      return "Для копий выберите горизонтальный ход двух ромбов и половины вместе.";
    }
    if (options.cornerPhases || zoomMode === "compare") return "Для копий выключите компоновку фаз и режим сравнения выборок.";
    if (hubScene && (hubLayers.triangle.enabled || hubLayers.compare.enabled)) return "Для копий выключите дополнительные слои Хаба.";
    if (!field || !options.singleMiddleRow) return "Для копий нужно поле с одной средней строкой.";
    const sources = sourceRhombs();
    if (sources.length !== 2 || sources.some(point => point.half || !Number.isSafeInteger(point.center) || !Number.isSafeInteger(point.top)) ||
        sources[0].top !== sources[1].top) return "Копии доступны для двух равных ромбов на одной горизонтали.";
    return "";
  }

  function rhombCopiesActive() {
    return showRhombCopies && !rhombCopiesUnavailable();
  }

  function rhombCopyBounds() {
    return {left:0, top:0, right:4 * depth - 1, bottom:4 * depth - 1};
  }

  function rhombCopyPlacements() {
    const sources = sourceRhombs().slice().sort((a, b) => a.center - b.center);
    const origin = fieldColumns().origin, rowOrigin = fieldRowOrigin();
    return [[0, depth, 0], [2 * depth, depth, 1], [depth, 0, 0], [depth, 2 * depth, 1]]
      .map(([left, top, index]) => ({left, top,
        sourceLeft:sources[index].center - depth + 1 - origin,
        sourceTop:sources[index].top - rowOrigin}));
  }

  function paintRhombCopies(geometry, marks, output) {
    const screenSample = plainScreenSample(geometry.scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const {x, y, scale, width, height} = geometry;
    if (!rhombCopyScratch || rhombCopyScratch.width !== width || rhombCopyScratch.height !== height) {
      rhombCopyScratch = {width, height, words:new Uint32Array(width * height), samples:createFlatSamples(width, true)};
    }
    const scratch = rhombCopyScratch, side = 2 * depth - 1, radius = side / 2;
    output.fill(0);
    // Read the current colored field with the normal painter, translated into
    // each destination. The diamond mask excludes neighboring field pixels.
    // Whole-cell offsets preserve 1/1; neither bits nor source geometry change.
    for (const tile of rhombCopyPlacements()) {
      const bounds = {left:tile.sourceLeft, top:tile.sourceTop, right:tile.sourceLeft + side, bottom:tile.sourceTop + side};
      const raster = fieldRaster(x + (tile.left - tile.sourceLeft) * scale,
        y + (tile.top - tile.sourceTop) * scale, scale, bounds);
      paintFieldColors(raster, scale, width, height, marks, scratch.words, scratch.samples);
      if (activeWaveBlock) paintScopedStrobe(raster, x + (tile.left - tile.sourceLeft) * scale,
        y + (tile.top - tile.sourceTop) * scale, scale, width, height, marks, scratch.words);
      if ((showBitDigits || showBitCenters) && !onlyContourCells() && scale >= digitMinScale) {
        paintFieldBitMarks(raster, scale, {width, height, data:new Uint8ClampedArray(scratch.words.buffer)});
      }
      const left = Math.max(0, Math.ceil(x + tile.left * scale - sampleX));
      const right = Math.min(width, Math.ceil(x + (tile.left + side) * scale - sampleX));
      const top = Math.max(0, Math.ceil(y + tile.top * scale - sampleY));
      const bottom = Math.min(height, Math.ceil(y + (tile.top + side) * scale - sampleY));
      for (let py = top; py < bottom; py++) {
        const dy = Math.abs((py + sampleY - y) / scale - tile.top - radius);
        for (let px = left; px < right; px++) {
          if (Math.abs((px + sampleX - x) / scale - tile.left - radius) + dy > radius) continue;
          const index = py * width + px;
          output[index] = scratch.words[index];
        }
      }
    }
  }

  function paintRhombCopyGuides(target, x, y, scale) {
    if (!showVertexOutline) return;
    const side = 2 * depth - 1, radius = side / 2;
    target.save();
    target.translate(x, y);
    target.scale(scale, scale);
    for (const {left, top} of rhombCopyPlacements()) {
      strokeVertexOutline(target, [[left + radius, top], [left + side, top + radius],
        [left + radius, top + side], [left, top + radius]], 1);
    }
    target.restore();
  }

  function trianglePairPoints(at) {
    const {reach, inward} = trianglePairSettings;
    const phase = reach ? at % (4 * reach) : 0;
    const step = Math.min(phase, 4 * reach - phase);
    const shift = MAYATNIK.offset(inward ? "pendR" : "pend", step);
    return [{center: trianglePairGeometry.left + shift, top: 0}, {center: trianglePairGeometry.right - shift, top: 0}];
  }

  function matchingPositionBlock(row, col, first, second) {
    const {W, H} = field;
    const localRow = row - first.top;
    const top = localRow - (localRow & 1);
    if (top < 0 || top + 1 >= rhombRows()) return false;
    const radius = upperTriangleOnly() ? top : Math.min(top, rhombRows() - 2 - top);
    const offset = col - first.center;
    const left = offset - (offset & 1);
    const a = first.center + left, b = second.center + left;
    const ya = first.top + top, yb = second.top + top;
    if (left < -radius || left + 1 > radius || a < 0 || b < 0 || a + 1 >= W || b + 1 >= W ||
        ya < 0 || yb < 0 || ya + 1 >= H || yb + 1 >= H) return false;
    return equalBlock(ya * W + a, yb * W + b);
  }

  function onlyContourCells() {
    return !renderingPhaseSource && showContourFill && contourFillOnly;
  }

  function onlyPatternCells() {
    return !renderingPhaseSource && options.patternColors && options.patternOnly;
  }

  function bitColor(bit, row, col, pattern) {
    if (pattern === adjacentPattern) return 14;
    if (pattern === 2) return bit + 8;
    if (pattern === axisPattern) return 12 + (patternFourthMode ? bit : 0);
    if (pattern >= 0) return pattern + 10;
    return bit + (options.markRepeats ? repeatTone(row, col) : 0);
  }

  function sourceColumn(displayed, width) {
    return displayed < 0 ? displayed + width : displayed >= width ? displayed - width : displayed;
  }

  function paintFrame() {
    return field === wavePaintSource ? wavePaintPass : frame;
  }

  function areaPaletteInks() {
    const name = areaFillPalette?.value || "rainbow";
    if (name !== areaFillPaletteKey) {
      areaFillInks = window.MayatnikRhombAreaFill.inks(name);
      areaFillPaletteKey = name;
    }
    return areaFillInks;
  }

  function triangleLevelInk() {
    const painter = window.MayatnikRhombAreaFill;
    const at = paintFrame(), lap = cycle?.lap ?? 0;
    let cache = triangleLevelCache.get(field);
    if (!cache || cache.at !== at || cache.lap !== lap || cache.bits !== field.val) {
      const levels = painter.triangleLevels(field, cache?.levels);
      cache = {at,lap,bits:field.val,levels};
      triangleLevelCache.set(field,cache);
    }
    trianglePalette ??= painter.inks("rainbow");
    const {levels} = cache;
    return cell => trianglePalette[levels[cell]-1] || 0;
  }

  function largeAreaInk() {
    const painter = field.phaseRaster ? phasePaintTools.area : activeWaveBlock ? activeWaveBlock.areaPainter ??= waveAreaFillPainter : areaFillPainter;
    if (!options.largeAreaFill || !painter) return null;
    try {
      areaPaletteInks();
      const name = areaFillPaletteKey;
      const bounds = fieldColumns();
      bounds.axis = horizontalCenter() - bounds.origin;
      bounds.rowOrigin = fieldRowOrigin();
      const map = painter.update(field, paintFrame(), bounds, areaFillThreshold, areaFillInks.length, name);
      return (row, column) => areaFillInks[map.at(row, column) - 1] || 0;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      if (activeWaveBlock || assemblyFormat || liveRecorder?.active) throw error;
      options.largeAreaFill = false;
      areaFillButton?.setAttribute("aria-pressed", "false");
      const status = byId("romb-area-fill-status");
      if (status) { status.hidden = false; status.textContent = "Не хватает памяти для разметки этого поля. Уменьшите размер поля."; }
      return null;
    }
  }

  function validHoleCount(value) {
    return Number.isSafeInteger(value) && value >= 1 && value <= maxHoleCount;
  }

  function holePaletteSize() {
    return window.MayatnikRhombAreaFill?.holeCountPaletteSize?.(holeCountLimit, holeCountPalette?.value) ?? Math.max(3, holeCountLimit);
  }

  function regionHoleInk() {
    const painter = field.phaseRaster ? phasePaintTools.holes : holeCountPainter;
    if (!frame || !options.colorHoleCounts || !painter) return null;
    const bounds = fieldColumns();
    const hasRows = endPaintedRow > firstPaintedRow;
    bounds.top = hasRows ? Math.max(0, firstPaintedRow) : 0;
    bounds.bottom = hasRows ? Math.min(field.H, endPaintedRow) : field.H;
    try {
      const palette = holeCountPalette?.value || "classic";
      const key = `${palette}/${holeCountLimit}/${holeCountShift}`;
      if (key !== holeCountInkKey) {
        holeCountInks = window.MayatnikRhombAreaFill.holeCountInks(holeCountLimit, palette, holeCountShift);
        holeCountInkKey = key;
      }
      const count = painter.update(field, paintFrame(), bounds, holeCountLimit, cycle?.lap ?? 0);
      return (row, col, bit) => holeCountInks[bit]?.[count(row, col) - 1] || 0;
    } catch (error) {
      if (!(error instanceof RangeError) || assemblyFormat || liveRecorder?.active) throw error;
      options.colorHoleCounts = false;
      holeCountButton?.setAttribute("aria-pressed", "false");
      holeCountStatus.hidden = false;
      holeCountStatus.textContent = "Не хватает памяти для подсчёта дырок. Уменьшите поле.";
      return null;
    }
  }

  function emptyFillEnabled() {
    return options.fillHoles || options.fillBetween || options.fillBetweenFour;
  }

  function emptyFillLayers(selection) {
    if (!emptyFillEnabled()) return null;
    const layers = [], bounds = fieldColumns();
    if (selection) {
      // The same mapping supplies the screen and the gap scans. Keep a private
      // cursor so scanning cannot replace the coordinates used to paint a bit.
      const s = {...selection};
      bounds.start = s.start;
      bounds.end = s.end;
      bounds.selection = {
        height:s.height, rows:s.rows, before:s.before?.val, rowSource:s.rowSource?.val,
        key:[s.parity,s.board,s.rowZero,s.fill,boardPrevious,hiddenCheckerBits,
          s.unfold && paintScene.packed?.key,s.before?.W,s.before?.H,s.rowSource?.W,s.rowSource?.H].join(":"),
        read:(line,column) => selectedFieldBit(s,line,column)
      };
    }
    for (const {key, button, painter:sourcePainter} of emptyFills) {
      const painter = field.phaseRaster ? phasePaintTools[key] : sourcePainter;
      if (!options[key] || !painter) continue;
      try {
        layers.push(painter.update(field, paintFrame(), bounds, cycle?.lap ?? 0, key === "fillBetweenFour",
          key === "fillHoles" || options.fillBetweenVertical, key === "fillHoles" || options.fillBetweenHorizontal));
      } catch (error) {
        if (!(error instanceof RangeError) || assemblyFormat || liveRecorder?.active) throw error;
        options[key] = false;
        button?.setAttribute("aria-pressed", "false");
        painter.clear();
        const status = byId("romb-empty-fill-status");
        if (status) {
          status.hidden = false;
          status.textContent = "Не хватает памяти для заливки пустот. Уменьшите размер поля.";
        }
      }
    }
    return layers;
  }

  function paintEmptyFill(output, priority, index, row, displayed, layers, palette = colorWords, line = row, column = displayed) {
    if (layers?.levelInk && !renderingPhaseSource) {
      const col = sourceColumn(displayed + layers.origin, field.W);
      const ink = layers.levelInk(row*field.W+col);
      if (ink) {
        putPaintPixel(output, priority, index, screenInk(ink,true), 0);
        return;
      }
    }
    paintGap(output, priority, index, line, column, layers, palette);
  }

  function paintGap(output, priority, index, row, displayed, layers, palette = colorWords) {
    if (!layers) return false;
    for (const layer of layers) {
      const bit = layer.at(row, displayed);
      if (bit === -1) continue;
      const ink = palette[bit ^ Number(strobeRendering && strobeBits)];
      // A fill is visual only: leave the bit plane empty for XOR and XNOR.
      putPaintPixel(output, priority, index, ink, 8);
      return true;
    }
    return false;
  }

  // Smaller rank wins: the order of coloring controls from top to bottom.
  // Ownership is independent of RGB, so equal palette colors remain separate layers.
  const holePaintRank = 1, baseBitRank = 10;
  // Packed RGBA, indexed by the previous and current values (-1, 0, 1).
  const differenceInks = [
    0, 0xffffa3d4, 0xffffa3d4,
    0xffba7fed, 0xff322613, 0xffefd848,
    0xffba7fed, 0xff68adff, 0xff1d140a
  ];

  function paintDifferenceCell(output, index, row, col, bit, difference, beforeXor = 0) {
    const {bits, width, height, dx, dy} = difference;
    const x = col - dx, y = row - dy;
    const before = x >= 0 && x < width && y >= 0 && y < height ? bits[y * width + x] : -1;
    // Animatrix's difference is a display layer too. Swap only written bits,
    // retaining -1 (empty) in both operands; never modify either source array.
    const invertBits = activeWaveBlock && strobeRendering && strobeBits;
    const shownBefore = before >= 0 ? before ^ beforeXor ^ Number(!!invertBits) : before;
    const shownBit = invertBits && bit >= 0 ? bit ^ 1 : bit;
    let ink = differenceInks[3 * (shownBefore + 1) + shownBit + 1];
    if (activeWaveBlock && strobeRendering && strobePaint && (ink >>> 24)) ink = (ink ^ 0x00ffffff) >>> 0;
    output[index] = ink;
    if (paintBitTarget?.output === output) paintBitTarget.bits[index] = bit;
  }

  function putPaintPixel(output, priority, index, ink, rank) {
    // Zero means unowned, including when the search uses the highest rank 0.
    if (priority[index] && priority[index] < rank + 1) return;
    output[index] = ink;
    priority[index] = rank + 1;
  }

  function paintMatchedZero(output, priority, index, cell) {
    putPaintPixel(output, priority, index, sequenceInks[sequenceSearch.selected(cell, field) ? 2 : 0], 0);
  }

  function paintCell(output, priority, index, row, displayed, col, bit, color, {holeInk, fillInk, fillOnly, areaInk, levelInk, holeFocusMask}, live = true) {
    // Visibility and coloring do not change the operands sampled by XR2/XNR2.
    if (paintBitTarget?.output === output) paintBitTarget.bits[index] = bit;
    if (renderingPhaseSource) {
      putPaintPixel(output, priority, index, screenInk(colorWords[bit], false, bit), baseBitRank);
      return;
    }
    const cell = row * field.W + col;
    if (live && sequenceSearch?.has(field, paintFrame(), cell)) {
      putPaintPixel(output, priority, index, sequenceInks[bit + (sequenceSearch.selected(cell, field) ? 2 : 0)], 0);
      return;
    }
    const triangleInk = live && bit===0 && levelInk?.(cell);
    if (triangleInk) {
      putPaintPixel(output, priority, index, screenInk(triangleInk, true), 0);
      return;
    }
    const apex = live && options.apexPaint && apexWave?.find(wave => wave.cells.has(cell));
    if (apex) {
      // Sources are ordered top to bottom, then left to right; the first wins overlaps.
      putPaintPixel(output, priority, index, screenInk(apexPaintInks[apex.color], true), 0);
      return;
    }
    const hole = holeInk?.(row, displayed, bit);
    if (hole) {
      if (holeFocusMask && (hole & 0x00ffffff) === screenHoleFocus) holeFocusMask[index] = 1;
      putPaintPixel(output, priority, index, screenInk(hole, true), holePaintRank);
      return;
    }
    const repeat = live && options.markRepeats ? repeatTone(row, col) : 0;
    if (repeat) {
      putPaintPixel(output, priority, index, screenInk(colorWords[bit + repeat], true), 1);
      return;
    }
    if (color >= 2 && color !== adjacentPattern) {
      putPaintPixel(output, priority, index, screenInk(colorWords[bitColor(bit, row, col, color)], true), 2);
      return;
    }
    const ink = fillInk?.(row, displayed, bit);
    if (ink) {
      putPaintPixel(output, priority, index, screenInk(ink, true), 6);
      return;
    }
    if (color === adjacentPattern) {
      const area = !fillOnly && areaInk?.(row, displayed);
      putPaintPixel(output, priority, index, area ? screenInk(area, true) : screenInk(colorWords[14], true), area ? 8 : 9);
      return;
    }
    if (fillOnly) return;
    if (color >= 0) {
      putPaintPixel(output, priority, index, screenInk(colorWords[bitColor(bit, row, col, color)], true), 7);
      return;
    }
    const regionInk = areaInk?.(row, displayed);
    if (regionInk) putPaintPixel(output, priority, index, screenInk(regionInk, true), 8);
    else if (!onlyPatternCells()) putPaintPixel(output, priority, index, screenInk(colorWords[bit], false, bit), baseBitRank);
  }

  function prepareCellPaint(marks, regionShade, includeEmptyLayers = true, selection = null) {
    const levelInk = options.triangleLevels ? triangleLevelInk() : null;
    const fillOnly = onlyContourCells();
    const fillInk = contourFillEnabled() && regionShade ? contourFillInk(regionShade, true) : null;
    const holeInk = regionHoleInk();
    const areaInk = largeAreaInk();
    if (options.adjacentFill) {
      const {start, end, origin} = fieldColumns();
      const displayWidth = end - start;
      if (!patternPainter || patternPainterWidth !== field.W) {
        patternPainter = createPatternPainter(); patternPainterWidth = field.W;
      }
      const firstRow = options.patternExcludeTop ? Math.min(field.H, firstPaintedRow + patternSkipRows) : 0;
      const adjacent = patternPainter.unpaintedNeighbours(field.val, patternArea.value, firstRow, (c, row, bit) => {
        const displayed = start + c, column = sourceColumn(displayed + origin, field.W);
        if (holeInk?.(row, displayed, bit) || showDiagonalFill || (options.markRepeats && repeatTone(row, column))) return true;
        const color = patternColor(marks, row * displayWidth + c, c, row * field.W + column, displayWidth, field.W);
        return color >= 2 || !!fillInk?.(row, displayed, bit) ||
          (!fillOnly && (color >= 0 || !!areaInk?.(row, displayed)));
      });
      marks = {...marks, adjacent};
    }
    let emptyLayers = includeEmptyLayers ? emptyFillLayers(selection) : null;
    if (levelInk && includeEmptyLayers) {
      emptyLayers ??= [];
      emptyLayers.origin = fieldColumns().origin;
      emptyLayers.levelInk = levelInk;
    }
    return {marks, holeInk, fillInk, fillOnly, areaInk, levelInk, emptyLayers};
  }

  // Display row 1 starts at the field origin, regardless of padding or camera position.
  function renderedRowParity(origin = 0) {
    return rowVisibility === "all" ? -1 : (origin + Number(rowVisibility === "even")) & 1;
  }

  // Both projections read the current field without changing its history.
  function canPackRows() {
    return draftTwo && mainTab && !fieldWave?.values && !builder?.editing && !view.gifCrop.enabled &&
      !frameSequenceActive() && !rhombCopiesActive() && !isolatedAssembly() && selectedAssembly!=="four" &&
      !(options.fractalUpper && fractalMirrorMode!=="off");
  }

  function packedFieldRows() {
    if ((!packRows && !fieldUnfold.enabled) || !field || !frame || privateRunDepth || field.phaseRaster || !canPackRows()) return null;
    const {W,H,val}=field, parity=renderedRowParity(fieldUnfold.enabled ? 0 : fieldRowOrigin());
    const {start,end,origin}=fieldColumns();
    const key=[frame,cycle?.lap,parity,hiddenCheckerBits,start,end,origin,options.square,packRows,
      fieldUnfold.enabled,fieldUnfold.upward,fieldUnfold.mirrored,fieldUnfold.turned,fieldUnfold.xor].join("/");
    if (rowLayout?.source===field && rowLayout.key===key && rowLayout.bits===val) return rowLayout;
    const first = endPaintedRow>firstPaintedRow ? Math.max(0,firstPaintedRow) : 0;
    const endRow = endPaintedRow>firstPaintedRow ? Math.min(H,endPaintedRow) : H;
    if (fieldUnfold.enabled) {
      const block = {source:field, firstRow:first, endRow};
      const height = endRow - first;
      const unfold = unfoldLayout(block, firstColumnRows(block), height, fieldUnfold.upward, fieldUnfold);
      // Parity belongs to the unfolded picture. Pack only after the columns have moved.
      const rows = packRows ? [] : null;
      if (rows) {
        for (let line = 0; line < height; line++) {
          if (parity >= 0 && (line & 1) !== parity) continue;
          const offset = unfold.reverseRows ? height - 1 - line : line;
          for (let col = 0; col < W; col++) {
            const top = unfold.tops[col], row = top + offset;
            if (top < 0 || row >= endRow) continue;
            const bit = val[row * W + col];
            if (bit < 0 || (hiddenCheckerBits && hidesCheckerCell(row, col, bit))) continue;
            rows.push(line);
            break;
          }
        }
      }
      const bounds = {left:-origin, top:0, right:W-origin, bottom:Math.max(1, rows?.length ?? height)};
      return rowLayout={source:field,bits:val,key,rows,bounds,unfold};
    }
    const rows=[], slots=new Int32Array(H).fill(-1);
    for (let row=first; row<endRow; row++) {
      if (parity>=0 && (row&1)!==parity) continue;
      const offset=row*W;
      for (let col=0; col<W; col++) {
        const bit=val[offset+col];
        if (bit<0 || (hiddenCheckerBits && hidesCheckerCell(row,col,bit))) continue;
        slots[row] = rows.length;
        rows.push(row);
        break;
      }
    }
    const bounds=projectBox(start,end,Math.max(1,rows.length),options.square);
    return rowLayout={source:field,bits:val,key,rows,slots,bounds};
  }

  // Keep both frames intact. Resolve a screen cell back to a source only while painting.
  function previousRowSource(data, unfold) {
    if (!data) return null;
    const {width:W, height:H, bits:val, firstRow, endRow} = data;
    const source = {W,H,val,dx:(field.W-W)/2,dy:(field.H-H)/2};
    if (unfold && endRow > firstRow) {
      const block = {source, firstRow, endRow};
      data.tops ??= firstColumnRows(block);
      source.unfold = unfoldLayout(block, data.tops, endRow-firstRow, fieldUnfold.upward, fieldUnfold);
    }
    return source;
  }

  function fieldSelection() {
    if (!field || field.phaseRaster) return null;
    const thinRows = rowVisibility !== "all";
    const fill = emptyFillEnabled();
    const filtered = fill && (thinRows || hiddenCheckerBits);
    if (privateRunDepth || !canPackRows()) {
      // A wave block and an exported frame only use the filters active there.
      if (!filtered || !draftTwo || !mainTab) return null;
      return {...fieldColumns(), height:field.H, parity:renderedRowParity(fieldRowOrigin()),
        rowZero:fieldRowOrigin(), board:-1, fill:"off"};
    }
    const projection = paintScene.packed?.source === field ? paintScene.packed : null;
    const needsSelection = boardVisibility !== "all" || (thinRows && rowFill !== "off");
    const projectGaps = filtered || (fill && (projection || needsSelection));
    if (!projectGaps && !(frame && needsSelection)) return null;
    const unfold = projection?.unfold;
    const {start, end, origin} = fieldColumns();
    const before = needsPreviousRows() ? previousRowSource(recordedFrameDifference(),unfold) : null;
    const rowSource = rowFill === "previous" && pinnedRows ? previousRowSource(pinnedRows,unfold) : before;
    return {unfold, before, rowSource, rows:projection?.rows, origin, fill:rowFill,
      start:unfold ? -origin : start, end:unfold ? field.W - origin : end,
      height:projection?.rows?.length ?? unfold?.sourceHeight ?? field.H,
      parity:renderedRowParity(unfold ? 0 : fieldRowOrigin()), rowZero:projection ? 0 : fieldRowOrigin(),
      board:boardVisibility === "all" ? -1 : Number(boardVisibility === "odd")};
  }

  // -2 is hidden. Both negatives are gaps for the display fill, but only a
  // genuine empty cell (-1) has source coordinates for triangle colours.
  // The source coordinates also drive the paint and the enlarged bit digits.
  function selectedFieldBit(s, line, column) {
    if (line < 0 || line >= s.height || column < s.start || column >= s.end) return -2;
    let row = s.rows ? s.rows[line] : line;
    let source = field;
    if (s.parity >= 0 && (row & 1) !== s.parity) {
      if (s.fill === "previous") source = s.rowSource;
      else if (s.fill === "down" && row > 0) row--;
      else return -2;
    }
    const displayed = column + s.origin;
    if (s.board >= 0 && ((line - s.rowZero + displayed) & 1) !== s.board) {
      if (!boardPrevious) return -2;
      // A pinned row also owns its intersections with the live checkerboard.
      if (source === field) source = s.before;
      row = s.rows ? s.rows[line] : line;
    }
    if (!source) return -2;
    const old = source !== field;
    const dx = old ? source.dx : 0, dy = old ? source.dy : 0;
    let col = sourceColumn(displayed, field.W) - dx, invert = false;
    if (s.unfold) {
      const layout = old ? source.unfold : s.unfold;
      const x = displayed - dx;
      if (!layout || x < 0 || x >= source.W || row >= layout.sourceHeight) return -2;
      col = layout.reverseColumns ? source.W - 1 - x : x;
      if (layout.tops[col] < 0) return -2;
      invert = layout.xor && source.val[(layout.block.firstRow + row) * source.W + x] === 1;
      row = layout.tops[col] + (layout.reverseRows ? layout.sourceHeight - 1 - row : row);
      if (row >= layout.block.endRow) return -2;
    } else row -= dy;
    if (col < 0 || col >= source.W || row < 0 || row >= source.H) return -2;
    const bit = source.val[row * source.W + col];
    if (hiddenCheckerBits && hidesCheckerCell(row, col, bit, source)) return -2;
    s.row = row + dy;
    s.col = col + dx;
    s.old = old;
    if (bit < 0) return old ? -2 : -1;
    return bit ^ Number(invert);
  }

  function hidesCheckerCell(row, column, bit, {W, val} = field) {
    if (bit < 0 || !(hiddenCheckerBits & (1 << bit))) return false;
    const i = row * W + column;
    // These four neighbours share sides in both the flat and rotated projections.
    return (column === 0 || val[i - 1] !== bit) &&
      (column === W - 1 || val[i + 1] !== bit) &&
      val[i - W] !== bit && val[i + W] !== bit;
  }

  // The selected subpixel belongs to the physical raster, not to the camera.
  // This context exists only while paintScene renders its current screen frame.
  function plainScreenSample(scale) {
    const sample = paintScene.plainSample;
    return sample && Math.abs(sample.scale - scale) < 1e-12 ? sample : null;
  }

  function sampleVisibleRow(row, first, end, scale, parity) {
    if (parity < 0 || (row & 1) === parity) return row;
    if (scale >= 1 || plainScreenSample(scale)) return -1;
    // At reduced zoom a pixel can cover both parities. Retain the visible one.
    if (row + 1 < end) return row + 1;
    return row - 1 >= first ? row - 1 : -1;
  }

  function clearHiddenFieldRows(output, {x, y}, scale, width, height, parity) {
    const sample = plainScreenSample(scale), sampleX = sample?.x ?? .5, sampleY = sample?.y ?? .5;
    if (!options.square) {
      for (let py = 0; py < height; py++) {
        if ((Math.floor((py + sampleY - y) / scale) & 1) !== parity) {
          output.fill(0, py * width, (py + 1) * width);
        }
      }
      return;
    }
    const step = Math.SQRT1_2 / scale;
    for (let py = 0; py < height; py++) {
      const v = (py + sampleY - y) * step, start = py * width;
      for (let px = 0; px < width; px++) {
        const row = Math.floor((px + sampleX - x) * step + v);
        if ((row & 1) !== parity) output[start + px] = 0;
      }
    }
  }

  function paintSelectedField({x,y,bounds,selection:s}, scale, width, height, marks, output) {
    const square = !s.unfold && options.square;
    const sample = plainScreenSample(scale), sx = sample?.x ?? .5, sy = sample?.y ?? .5;
    const step = (square ? Math.SQRT1_2 : 1) / scale;
    const left = Math.max(0, Math.ceil(x + bounds.left * scale - sx));
    const right = Math.min(width, Math.ceil(x + bounds.right * scale - sx));
    const top = Math.max(0, Math.ceil(y + bounds.top * scale - sy));
    const bottom = Math.min(height, Math.ceil(y + bounds.bottom * scale - sy));
    const difference = !renderingPhaseSource && screenDifference?.field === field ? screenDifference : null;
    const paint = prepareAssemblyPaint(marks, !difference, s);
    const emptyMatches = !renderingPhaseSource && activeWaveBlock ? sequenceSearch?.emptyMarks(field, paintFrame()) : null;
    let priority = paintPriorities.get(output);
    if (!priority) { priority = new Uint8Array(output.length); paintPriorities.set(output, priority); }
    else priority.fill(0);
    for (let py = top; py < bottom; py++) {
      const v = (py + sy - y) * step;
      for (let px = left; px < right; px++) {
        const u = (px + sx - x) * step;
        const line = Math.floor(square ? u + v : v), column = Math.floor(square ? u - v : u);
        const index = py * width + px;
        let sampleLine = line, sampleColumn = column;
        let bit = selectedFieldBit(s, line, column);
        if (bit === -2 && paintGap(output, priority, index, line, column, paint.emptyLayers)) continue;
        // A reduced pixel can sample the hidden half of every 2×2 block.
        if (bit === -2 && scale < 1 && !sample) {
          const dx = u - Math.floor(u) < .5 ? 1 : -1, dy = v - Math.floor(v) < .5 ? 1 : -1;
          sampleColumn = column + dx;
          bit = selectedFieldBit(s, line, sampleColumn);
          if (bit === -2) {
            sampleLine = line + dy;
            sampleColumn = column;
            bit = selectedFieldBit(s, sampleLine, sampleColumn);
          }
          if (bit === -2) {
            sampleColumn = column + dx;
            bit = selectedFieldBit(s, sampleLine, sampleColumn);
          }
        }
        if (bit === -2) continue;
        if (difference && !s.old) paintDifferenceCell(output, index, s.row, s.col, bit, difference);
        else if (bit >= 0) paintAssemblyCell(output, priority, index, s.row, s.col, bit, paint);
        else if (emptyMatches?.has(s.row * field.W + s.col)) paintMatchedZero(output, priority, index, s.row * field.W + s.col);
        else paintEmptyFill(output, priority, index, s.row, s.col - s.origin, paint.emptyLayers, colorWords, sampleLine, sampleColumn);
      }
    }
  }

  function paintFieldColors(raster, scale, width, height, marks, output, samples, preparedPaint) {
    const previousBitTarget=paintBitTarget;
    let bits=null;
    if (rhombBlendActive()) {
      bits=paintBitPlanes.get(output);
      if (!bits) { bits=new Int8Array(output.length); paintBitPlanes.set(output,bits); }
      bits.fill(-1);
    }
    paintBitTarget=bits ? {output,bits} : null;
    try {
      output.fill(0);
      if (raster.selection) {
        paintSelectedField(raster, scale, width, height, marks, output);
        return;
      }
      if (raster.unfold) {
        const {bounds,rows} = paintScene.packed;
        paintWaveUnfold(raster.unfold.block, frame, {x:raster.x, y:raster.y, scale, width, height, bounds},
          marks, output, false, {unfold:raster.unfold, rowMap:rows});
        return;
      }
      if (!renderingPhaseSource && screenDifference?.field === field) {
        const paint = {difference:screenDifference};
        if (options.square) paintSquareBits(raster.x, raster.y, scale, width, height, raster.bounds, output, paint);
        else paintFlatBits(raster.x, raster.y, scale, width, height, output, samples, raster.bounds, paint);
        return;
      }
      let priority = paintPriorities.get(output);
      if (!priority) { priority = new Uint8Array(output.length); paintPriorities.set(output, priority); }
      else priority.fill(0);
      const viewport = {width, height};
      const cellEdges = !renderingPhaseSource && showCellContours && cellContourBits !== 0 && scale >= contourMinScale;
      const regionShade = !renderingPhaseSource && (cellEdges || contourFillEnabled())
        ? contourRegionShade(raster, scale, false, viewport) : null;
      const paint = renderingPhaseSource ? {} : preparedPaint ?? prepareCellPaint(marks, regionShade);
      if (loupeViewport && !activeWaveBlock && output === words && !regionShade && screenHoleFocus === null) {
        loupeViewport.paint = paint;
      }
      if (screenHoleFocus !== null && paint.holeInk) {
        const maskKey = activeWaveBlock ? output : output.buffer;
        let mask = holeFocusMasks.get(maskKey);
        if (!mask) {
          mask = new Uint8Array(output.length);
          holeFocusMasks.set(maskKey, mask);
        } else mask.fill(0);
        paint.holeFocusMask = mask;
      }
      if (options.square) paintSquareBits(raster.x, raster.y, scale, width, height, raster.bounds, output, paint);
      else paintFlatBits(raster.x, raster.y, scale, width, height, output, samples, raster.bounds, paint);
      if (!renderingPhaseSource) {
        if (cellEdges) paintBitContours(raster, scale, paint.marks, regionShade, output, viewport);
        if (showDiagonalFill) paintDiagonalFill(raster, scale, width, height,
          contourRegionShade(raster, scale, true, viewport), output);
        if (showBitContours && scale >= contourMinScale) paintBitContours(raster, scale, paint.marks, null, output, viewport);
        const tierHeight = fractalActive() && alternateFractalTiers ? fractalTileHeight(depth) : 0;
        if (alternateRowColors || tierHeight) invertRowColors(raster, scale, width, height, output, tierHeight);
      }
      if (options.fractalUpper && (fractalMirrorMode === "fixed" || (fractalMirrorMode === "live" && frame))) {
        paintFractalMirrors(raster, scale, width, height, output, priority, paint);
      }
      if (paint.holeFocusMask) {
        for (let i = 0; i < output.length; i++) {
          if (!paint.holeFocusMask[i]) output[i] = (output[i] & 0xff000000) | ((output[i] & 0x00fcfcfc) >>> 2);
        }
      }
    } finally {
      paintBitTarget=previousBitTarget;
      if (!raster.selection && !raster.unfold && !raster.bounds?.rowMap && rowVisibility !== "all" && (scale >= 1 || plainScreenSample(scale))) {
        clearHiddenFieldRows(output, raster, scale, width, height, renderedRowParity(fieldRowOrigin()));
      }
    }
  }

  function fractalMirrorDistances(layout, fixed) {
    const {W, val} = field;
    const cacheName = fixed ? "fixedMirrorDistances" : "mirrorDistances";
    const cache = layout[cacheName];
    if (cache?.width === W && (fixed || (cache.frame === frame && cache.field === val))) return cache.values;
    const values = cache?.values.length === W * depth / layout.height ? cache.values : new Int16Array(W * depth / layout.height);
    values.fill(W);
    for (let i = 0; i < layout.positions.length; i += 2) {
      const band = layout.positions[i + 1] / layout.height;
      values[band * W + (fixed ? layout.positions[i] : fractalTileCenter(layout, i))] = 0;
    }
    // Reflections from one band sample the same source row. The nearest vertex gives their union.
    for (let start = 0; start < values.length; start += W) {
      const end = start + W;
      for (let i = start + 1; i < end; i++) values[i] = Math.min(values[i], values[i - 1] + 1);
      for (let i = end - 2; i >= start; i--) values[i] = Math.min(values[i], values[i + 1] + 1);
    }
    layout[cacheName] = {width: W, frame, field: fixed ? null : val, values};
    return values;
  }

  function fixedFractalMirror(layout) {
    if (layout.fixedMirror?.seed.W !== field.W) {
      const seed = MAYATNIK.field(field.W, depth, "empty");
      MAYATNIK.cone(seed, depth - 1, depth);
      layout.fixedMirror = {seed};
    }
    const mirror = layout.fixedMirror;
    const key = JSON.stringify([options.patternColors, patternArea.value, options.patternSideColumns, patternAxisMask,
      options.patternExcludeTop, patternSkipRows, patternThirdMode, options.patternTransitions, transitionLevels]);
    if (mirror.key !== key) {
      mirror.marks = options.patternColors ? updatePatternMarks(createPatternPainter(mirror.seed), mirror.seed, 0) : null;
      mirror.key = key;
    }
    return mirror;
  }

  function paintFractalMirrors({x, y, bounds}, scale, width, height, output, priority, {marks, holeInk, fillInk, fillOnly}) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const layout = fractalLayout(), tileHeight = layout.height, {W, val} = field;
    const fixed = fractalMirrorMode === "fixed";
    const distances = fractalMirrorDistances(layout, fixed);
    const reference = fixed ? fixedFractalMirror(layout) : null;
    const source = reference?.seed.val ?? val;
    const sourceMarks = fixed ? reference.marks : marks;
    const sourcePaint = {fillOnly, holeInk: fixed ? null : holeInk,
      fillInk: fixed && fillInk ? contourFillInk((_row, _column, bit) => cellEdgeShadeByBit(bit), true) : fillInk};
    const left = Math.max(0, Math.floor(x + bounds.left * scale));
    const right = Math.min(width, Math.ceil(x + bounds.right * scale));
    const top = Math.max(0, Math.floor(y + (options.square ? bounds.top : Math.max(bounds.top, tileHeight)) * scale));
    const bottom = Math.min(height, Math.ceil(y + bounds.bottom * scale));
    const diagonal = Math.SQRT1_2;
    for (let py = top; py < bottom; py++) {
      const v = (py + sampleY - y) / scale;
      for (let px = left; px < right; px++) {
        const u = (px + sampleX - x) / scale;
        const targetRow = Math.floor(options.square ? (u + v) * diagonal : v);
        const band = Math.floor(targetRow / tileHeight) - 1;
        if (band < 0 || band >= depth / tileHeight) continue;
        const localRow = (band + 2) * tileHeight - 1 - targetRow;
        const row = band * tileHeight + localRow;
        let column = Math.floor(options.square ? (u - v) * diagonal : u);
        if (column < 0 || column >= W) continue;
        let cell = row * W + column;
        if (!screenSample && scale < 1 && source[cell] < 0 && column + 1 < W && distances[band * W + column + 1] <= localRow) {
          column++;
          cell++;
        }
        let bit = source[cell];
        if (bit < 0 || distances[band * W + column] > localRow) continue;
        if (hiddenCheckerBits && hidesCheckerCell(row, column, bit, reference?.seed ?? field)) continue;
        if (!fixed && fractalMirrorRule !== "copy") {
          bit = MAYATNIK.accumulateBit(val[targetRow * W + column] ?? -1, bit, fractalMirrorRule);
        }
        const index = py * width + px, previous = output[index], rank = priority[index];
        output[index] = priority[index] = 0;
        paintCell(output, priority, index, row, column, column, bit,
          patternColor(sourceMarks, cell, column, cell, W, W), sourcePaint, !fixed);
        if (output[index]) {
          if (!renderingPhaseSource && (alternateRowColors && (row & 1) !== 0) !== (alternateFractalTiers && (band & 1) !== 0)) output[index] ^= 0x00ffffff;
        } else {
          output[index] = previous;
          priority[index] = rank;
        }
      }
    }
  }

  function invertRowColors({x, y, bounds}, scale, width, height, output, tierHeight) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const left = Math.max(0, Math.floor(x + bounds.left * scale));
    const right = Math.min(width, Math.ceil(x + bounds.right * scale));
    const top = Math.max(0, Math.floor(y + bounds.top * scale));
    const bottom = Math.min(height, Math.ceil(y + bounds.bottom * scale));
    const diagonalStep = options.square ? Math.SQRT1_2 / scale : 0;
    const rowOrigin = fieldRowOrigin();
    function inverted(row) {
      if (bounds.rowMap) row = bounds.rowMap[row];
      const oddRow = alternateRowColors && ((row - rowOrigin) & 1) !== 0;
      const oddTier = tierHeight > 0 && row >= 0 && row < depth && (Math.floor(row / tierHeight) & 1) !== 0;
      return oddRow !== oddTier;
    }
    for (let py = top; py < bottom; py++) {
      const dy = py + sampleY - y;
      if (!diagonalStep && !inverted(Math.floor(dy / scale))) continue;
      const v = dy * diagonalStep;
      for (let px = left; px < right; px++) {
        const index = py * width + px;
        if (!(output[index] >>> 24)) continue;
        if (diagonalStep && !inverted(Math.floor((px + sampleX - x) * diagonalStep + v))) continue;
        output[index] ^= 0x00ffffff;
      }
    }
  }

  function paintSquareBits(x, y, scale, w, h, bounds, output, paint) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const {marks, emptyLayers, difference} = paint;
    const emptyMatches = !renderingPhaseSource && activeWaveBlock ? sequenceSearch?.emptyMarks(field, paintFrame()) : null;
    const {W, H, val} = field;
    const {start, end, origin} = fieldColumns();
    const displayWidth = end - start;
    const left = Math.max(0, Math.floor(x + bounds.left * scale));
    const right = Math.min(w, Math.ceil(x + bounds.right * scale));
    const top = Math.max(0, Math.floor(y + bounds.top * scale));
    const bottom = Math.min(h, Math.ceil(y + bounds.bottom * scale));
    const step = Math.SQRT1_2 / scale;
    const parity = !bounds.rowMap && scale < 1 ? renderedRowParity(fieldRowOrigin()) : -1;
    const priority = paintPriorities.get(output);
    for (let py = top; py < bottom; py++) {
      const v = (py + sampleY - y) * step;
      for (let px = left; px < right; px++) {
        const u = (px + sampleX - x) * step;
        let row = Math.floor(u + v);
        const displayed = Math.floor(u - v);
        if (bounds.rowMap) {
          if (row<0 || row>=bounds.rowMap.length) continue;
          row=bounds.rowMap[row];
        }
        if (row < 0 || row >= H || displayed < start || displayed >= end) continue;
        if (parity >= 0) {
          row = sampleVisibleRow(row, 0, H, scale, parity);
          if (row < 0) continue;
        }
        const col = sourceColumn(displayed + origin, W);
        const sourceIndex = row * W + col;
        const bit = val[sourceIndex];
        if (hiddenCheckerBits && hidesCheckerCell(row, col, bit)) continue;
        if (difference) {
          paintDifferenceCell(output, py * w + px, row, col, bit, difference);
          continue;
        }
        if (bit < 0) {
          if (emptyMatches?.has(sourceIndex)) paintMatchedZero(output, priority, py * w + px, sourceIndex);
          else paintEmptyFill(output, priority, py * w + px, row, displayed, emptyLayers);
          continue;
        }
        const displayColumn = displayed - start;
        const color = patternColor(marks, row * displayWidth + displayColumn, displayColumn, sourceIndex, displayWidth, W);
        paintCell(output, priority, py * w + px, row, displayed, col, bit, color, paint);
      }
    }
  }

  function paintPhaseViewer() {
    if (!phaseDialog?.open || !phaseViewerTile?.image) return;
    const tile = phaseViewerTile, box = tile.displayBox, factor = phaseFactor;
    const width = box.width, height = box.height, ratio = devicePixelRatio || 1;
    if (phaseViewerCanvas.width !== width || phaseViewerCanvas.height !== height) {
      phaseViewerCanvas.width = width; phaseViewerCanvas.height = height;
    }
    phaseViewerCanvas.style.width = width/ratio + "px";
    phaseViewerCanvas.style.height = height/ratio + "px";
    const context = phaseViewerCanvas.getContext("2d");
    context.clearRect(0,0,width,height); context.imageSmoothingEnabled = false;
    context.drawImage(tile.canvas,box.offsetX,box.offsetY,tile.canvas.width*factor,tile.canvas.height*factor);
    phaseDialog.querySelector(".romb-phase-view-scroll").positionImage();
  }

  function installPhasePanning(viewport) {
    let x = 0, y = 0, drag = null;
    const apply = () => {
      const ratio = devicePixelRatio || 1;
      // Keep the enlarged sample grid on physical pixels, including while dragging.
      const left = Math.round((viewport.clientWidth*ratio-phaseViewerCanvas.width)/2+x*ratio)/ratio;
      const top = Math.round((viewport.clientHeight*ratio-phaseViewerCanvas.height)/2+y*ratio)/ratio;
      viewport.style.setProperty("--phase-pan-x", left + "px");
      viewport.style.setProperty("--phase-pan-y", top + "px");
    };
    viewport.positionImage = apply;
    viewport.resetPan = () => { x = y = 0; apply(); };
    viewport.addEventListener("pointerdown", event => {
      if (event.button !== 0 || drag) return;
      drag = {id:event.pointerId, x:event.clientX, y:event.clientY, left:x, top:y};
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add("is-dragging");
      viewport.focus({preventScroll:true}); event.preventDefault();
    });
    viewport.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.id) return;
      x = drag.left + event.clientX - drag.x; y = drag.top + event.clientY - drag.y; apply();
    });
    const finish = event => {
      if (!drag || event.pointerId !== drag.id) return;
      drag = null; viewport.classList.remove("is-dragging");
      if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    };
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) viewport.addEventListener(name, finish);
    viewport.addEventListener("keydown", event => {
      const delta = {ArrowLeft:[32,0],ArrowRight:[-32,0],ArrowUp:[0,32],ArrowDown:[0,-32]}[event.key];
      if (!delta) return;
      x += delta[0]; y += delta[1]; apply(); event.preventDefault();
    });
    viewport.addEventListener("wheel", event => { event.preventDefault(); event.stopPropagation(); }, {passive:false});
  }

  function openPhaseViewer(tile, opener) {
    if (!tile.image || !tile.displayBox) return;
    if (!phaseDialog) {
      phaseDialog = document.createElement("dialog");
      phaseDialog.id = "romb-phase-viewer";
      phaseDialog.setAttribute("aria-labelledby","romb-phase-view-title");
      phaseDialog.innerHTML = '<header><span id="romb-phase-view-title"></span><button type="button" class="gz-hx" autofocus title="Вернуться к вариантам · Esc"><span class="gz-nm">Закрыть</span></button></header><div class="romb-phase-view-scroll" tabindex="0" aria-label="Изображение выбранной фазы: перетащите мышью или используйте стрелки"><canvas></canvas></div>';
      document.body.append(phaseDialog);
      phaseViewerCanvas = phaseDialog.querySelector("canvas");
      installPhasePanning(phaseDialog.querySelector(".romb-phase-view-scroll"));
      phaseViewerTitle = phaseDialog.querySelector("header span");
      phaseDialog.querySelector("button").addEventListener("click", () => phaseDialog.close());
      phaseDialog.addEventListener("keydown", event => event.stopPropagation());
      phaseDialog.addEventListener("cancel", event => { event.preventDefault(); event.stopPropagation(); phaseDialog.close(); });
      phaseDialog.addEventListener("close", () => {
        window.parent.postMessage({type:"zerk-hub-phase-view",open:false},hubTargetOrigin);
        phaseViewerTile = null;
        if (phaseReturnButton?.isConnected) phaseReturnButton.focus({preventScroll:true});
      });
    }
    phaseViewerTile = tile; phaseReturnButton = opener;
    phaseDialog.querySelector(".romb-phase-view-scroll").resetPan();
    phaseViewerTitle.textContent = "Фаза ("+tile.dx+", "+tile.dy+") · выборка 1/"+phaseFactor+" · пиксель "+phaseFactor+"×"+phaseFactor+" · двигайте мышью";
    phaseDialog.showModal();
    window.parent.postMessage({type:"zerk-hub-phase-view",open:true},hubTargetOrigin);
    paintPhaseViewer();
  }

  function tileBuffer(tile, width, height, ratio) {
    if (!tile.image || tile.image.width !== width || tile.image.height !== height) {
      tile.canvas.width = width;
      tile.canvas.height = height;
      tile.image = tile.ctx.createImageData(width, height);
      tile.words = new Uint32Array(tile.image.data.buffer);
    }
    if (!tile.display) {
      tile.canvas.style.width = width / ratio + "px";
      tile.canvas.style.height = height / ratio + "px";
    }
  }

  function manualPhaseOrder(factor) {
    return manualPhaseOrders.get(factor) ?? [];
  }

  function toggleManualPhase(factor, id) {
    const order = manualPhaseOrder(factor);
    const next = order.includes(id) ? order.filter(phase => phase !== id) : [...order, id];
    if (next.length) manualPhaseOrders.set(factor, next);
    else manualPhaseOrders.delete(factor);
    syncPhaseOrder();
    save();
    redraw();
  }

  function addManualPhaseButton(figure) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "romb-phase-choice";
    button.setAttribute("aria-describedby", "romb-manual-phase-hint");
    button.append(document.createElement("span"));
    button.addEventListener("click", () => toggleManualPhase(Number(button.dataset.factor), Number(button.dataset.phase)));
    figure.classList.add("romb-manual-phase");
    figure.append(button);
    return button;
  }

  function syncManualPhaseButton(button, factor, id, positions) {
    const number = positions.get(id) ?? 0;
    if (button.dataset.factor === String(factor) && button.dataset.phase === String(id) &&
        button.dataset.position === String(number)) return;
    button.dataset.factor = factor;
    button.dataset.phase = id;
    button.dataset.position = number;
    button.firstChild.textContent = number ? String(number) : "+";
    button.setAttribute("aria-pressed", String(number > 0));
    const coords = `(${id % factor}, ${Math.floor(id / factor)})`;
    button.title = number ? `Убрать фазу ${coords}, номер ${number} в очереди` : `Добавить фазу ${coords} в очередь`;
    button.setAttribute("aria-label", button.title);
  }

  function manualPhasePositions(factor) {
    return new Map(manualPhaseOrder(factor).map((id, index) => [id, index + 1]));
  }

  function sampleTiles(factor, width, height, ratio, aroundAssembly) {
    if (phaseFactor !== factor) {
      phaseFactor = factor;
      phasePage.value = "1";
    }
    const total = factor * factor;
    const pages = Math.ceil(total / 64);
    const page = clamp(Math.round(phasePage.valueAsNumber) || 1, 1, pages);
    const numbered = multiplePhaseView();
    const manual = numbered && halfPhaseLayout === "manual" && !fieldWave?.values;
    const key = [factor, page, aroundAssembly, numbered, manual].join("/");
    if (phaseKey !== key) {
      if (phaseDialog?.open) phaseDialog.close();
      phaseList.style.setProperty("--phase-columns", String(sidePhaseLayout ? Math.min(8, factor) : factor));
      phasePage.max = String(pages);
      phasePage.value = String(page);
      byId("romb-phase-pages").hidden = pages === 1;
      byId("romb-phase-count").textContent = "· " + formatter.format(total);
      const destinations = aroundAssembly ? assemblyPhaseSlots : [phaseList];
      const fragments = destinations.map(() => document.createDocumentFragment());
      phaseTiles = [];
      for (let i = (page - 1) * 64; i < Math.min(page * 64, total); i++) {
        const dx = i % factor, dy = Math.floor(i / factor);
        const figure = document.createElement("figure");
        const label = document.createElement("figcaption");
        label.textContent = (numbered ? "#" + (i + 1) + " · " : "") + "(" + dx + ", " + dy + ")";
        const tile = document.createElement("canvas");
        const entry = {dx,dy,figure,canvas:tile,ctx:tile.getContext("2d")};
        if (hubScene) {
          const open = document.createElement("button");
          open.type = "button"; open.className = "gz-hx";
          open.innerHTML = '<span class="gz-nm">Увеличить</span>';
          open.title = "Увеличить фазу ("+dx+", "+dy+"), пиксель "+factor+"×"+factor;
          open.setAttribute("aria-label",open.title);
          open.addEventListener("click", () => openPhaseViewer(entry,open));
          label.append(open);
        }
        figure.append(label);
        if (hubScene || sidePhaseLayout) {
          const image = document.createElement("div");
          image.className = "romb-phase-image";
          image.append(tile);
          entry.display = image;
          if (hubScene) {
            const viewport = document.createElement("div");
            viewport.className = "romb-phase-viewport";
            viewport.tabIndex = 0;
            viewport.setAttribute("aria-label", "Фаза (" + dx + ", " + dy + "), прокрутка изображения");
            viewport.append(image);
            figure.append(viewport);
          } else figure.append(image);
        } else figure.append(tile);
        const slot = aroundAssembly ? (dy % 2) * 2 + dx % 2 : 0;
        if (manual) entry.choice = addManualPhaseButton(figure);
        fragments[slot].append(figure);
        phaseTiles.push(entry);
      }
      destinations.forEach((element, index) => element.replaceChildren(fragments[index]));
      if (aroundAssembly) phaseList.replaceChildren();
      else for (const slot of assemblyPhaseSlots) slot.replaceChildren();
      phaseKey = key;
    }
    if (!hubScene && !halfPhaseMode() && !averageTile) {
      const tile = byId("romb-average");
      averageTile = {canvas: tile, ctx: tile.getContext("2d")};
    }
    if (!hubScene && !halfPhaseMode()) tileBuffer(averageTile, width, height, ratio);
    const positions = manual && manualPhasePositions(factor);
    for (const tile of phaseTiles) {
      tileBuffer(tile, width, height, ratio);
      if (tile.choice) syncManualPhaseButton(tile.choice, factor, tile.dy * factor + tile.dx, positions);
    }
  }

  function paintSamples(factor, x, y, bounds, ratio, sourcePixels = pixels, aroundAssembly = false) {
    // Align blocks to the 1/1 raster. Panning clips edge blocks without changing their phase.
    const originX = x + Math.floor(bounds.left), originY = y + Math.floor(bounds.top);
    const left = Math.max(0, originX), top = Math.max(0, originY);
    const right = Math.min(sourcePixels.width, x + Math.ceil(bounds.right));
    const bottom = Math.min(sourcePixels.height, y + Math.ceil(bounds.bottom));
    const startX = originX + Math.floor((left - originX) / factor) * factor;
    const startY = originY + Math.floor((top - originY) / factor) * factor;
    const width = Math.max(1, Math.ceil((right - startX) / factor));
    const height = Math.max(1, Math.ceil((bottom - startY) / factor));
    sampleTiles(factor, width, height, ratio, aroundAssembly);
    const source = sourcePixels.data, stride = sourcePixels.width;
    const sourceWords = new Uint32Array(source.buffer,source.byteOffset,source.byteLength/4);
    if (!hubScene && averagePanel?.open && !averagePanel.hidden) {
    const average = averageTile.image.data;
    for (let row = 0; row < height; row++) {
      const by = startY + row * factor, y0 = Math.max(top, by), y1 = Math.min(bottom, by + factor);
      for (let col = 0; col < width; col++) {
        const bx = startX + col * factor, x0 = Math.max(left, bx), x1 = Math.min(right, bx + factor);
        let red = 0, green = 0, blue = 0, alpha = 0;
        for (let sy = y0; sy < y1; sy++) {
          let at = (sy * stride + x0) * 4;
          for (let sx = x0; sx < x1; sx++, at += 4) {
            const a = source[at + 3];
            red += source[at] * a;
            green += source[at + 1] * a;
            blue += source[at + 2] * a;
            alpha += a;
          }
        }
        const at = 4 * (row * width + col);
        average[at] = alpha ? red / alpha : 0;
        average[at + 1] = alpha ? green / alpha : 0;
        average[at + 2] = alpha ? blue / alpha : 0;
        average[at + 3] = alpha / Math.max(1, (x1 - x0) * (y1 - y0));
      }
    }
    averageTile.ctx.putImageData(averageTile.image, 0, 0);
    }
    const displayBox = {width: Math.max(1, right - left), height: Math.max(1, bottom - top),
      offsetX: startX - left, offsetY: startY - top};
    // A phase sample is always at least one physical pixel; enlargement uses square integer blocks.
    const cellSize = (phaseFullSize ? factor : 1) / ratio;
    for (const tile of phaseTiles) {
      for (let row = 0; row < height; row++) {
        const sy = startY + row * factor + tile.dy;
        for (let col = 0; col < width; col++) {
          const sx = startX + col * factor + tile.dx;
          tile.words[row * width + col] = sy >= top && sy < bottom && sx >= left && sx < right ? sourceWords[sy * stride + sx] : 0;
        }
      }
      tile.ctx.putImageData(tile.image, 0, 0);
      tile.canvas.style.width = width * cellSize + "px";
      tile.canvas.style.height = height * cellSize + "px";
      if (tile.display) {
        // Show the complete integer sample buffer, including transparent partial edge samples.
        tile.displayBox = displayBox;
        tile.display.style.width = width * cellSize + "px";
        tile.display.style.height = height * cellSize + "px";
        tile.canvas.style.left = "0px";
        tile.canvas.style.top = "0px";
      }
    }
    if (hubScene) paintPhaseViewer();
  }

  function sampleFieldColors(marks, difference) {
    const paint = !difference && (marks || options.apexPaint || options.triangleLevels || options.markRepeats || options.adjacentFill || options.largeAreaFill ||
        options.colorHoleCounts || showDiagonalFill || contourFillEnabled() || alternateRowColors || alternateFractalTiers)
      ? prepareAssemblyPaint(marks, false) : null;
    const palette = [screenInk(colorWords[0], false, 0), screenInk(colorWords[1], false, 1)];
    const color = new Uint32Array(1), priority = new Uint8Array(1);
    function ink(row, column, bit, highlight) {
      if (difference) {
        color[0] = 0;
        paintDifferenceCell(color, 0, row, column, bit, difference);
        return color[0];
      }
      if (highlight) return sequenceInks[bit + (highlight === 2 ? 2 : 0)];
      if (!paint) return palette[bit];
      color[0] = priority[0] = 0;
      paintAssemblyCell(color, priority, 0, row, column, bit, paint);
      return color[0];
    }
    function highlight(index) {
      return sequenceSearch?.has(field, paintFrame(), index, true) ? (sequenceSearch.selected(index, field) ? 2 : 1) : 0;
    }
    return {ink, highlight, palette};
  }

  // A phase is a bit field of its own. Region flooding, symmetry and neighbour
  // tests need the complete lattice even when the camera shows only a tile.
  const phasePaintTools = {
    area:window.MayatnikRhombAreaFill?.create(),
    holes:window.MayatnikRhombAreaFill?.createHoleCounts?.(),
    fillHoles:window.MayatnikRhombAreaFill?.createHoles?.(),
    fillBetween:window.MayatnikRhombAreaFill?.createSideGaps?.(),
    fillBetweenFour:window.MayatnikRhombAreaFill?.createSideGaps?.(),
    contours:[{}, {}]
  };

  function paintEnabled() {
    return options.patternColors || options.apexPaint || options.triangleLevels || options.markRepeats ||
      options.adjacentFill || options.largeAreaFill || options.colorHoleCounts || options.fillHoles ||
      options.fillBetween || options.fillBetweenFour || alternateRowColors;
  }

  function phasePaintEnabled() {
    return paintEnabled() || options.searchAxes || showDiagonalFill || contourFillEnabled() || alternateFractalTiers;
  }

  let phaseAreaHistory = new WeakMap();
  const phaseApexStates = new WeakMap();
  let phaseBitBuffer = new Int8Array(0);

  function clearAreaFillHistory() {
    areaFillPainter?.clear();
    phasePaintTools.area?.clear();
    phaseAreaHistory = new WeakMap();
  }

  function copyPhaseSource(source) {
    const copy = {...source, val:source.val.slice()};
    const history = options.largeAreaFill && phaseAreaHistory.get(source);
    if (history) {
      const saved = new Map();
      for (const [key, entry] of history) {
        const identity = {...entry.field};
        phasePaintTools.area.inherit(entry.field, identity, true);
        saved.set(key, {field:identity, frame:entry.frame});
      }
      phaseAreaHistory.set(copy, saved);
    }
    return copy;
  }

  function rememberPhase(map, key, value) {
    // Bound retained histories even when paging through very deep nesting levels.
    map.delete(key);
    if (map.size >= 64) map.delete(map.keys().next().value);
    map.set(key, value);
  }

  function paintReducedField(source, factor, offsetX, offsetY, draw, selection) {
    const W = Math.ceil(source.W / factor), H = Math.ceil(source.H / factor);
    const count = W * H;
    if (phaseBitBuffer.length < count) phaseBitBuffer = new Int8Array(count);
    const local = {W, H, val:phaseBitBuffer.subarray(0, count), phaseRaster:true};
    const atFrame = paintFrame(), sourceWaves = apexWave;
    const key = [factor, offsetX, offsetY, W, H].join("/");
    if (options.largeAreaFill && phasePaintTools.area) {
      const history = phaseAreaHistory.get(source) ?? new Map();
      phaseAreaHistory.set(source, history);
      const previous = history.get(key);
      if (previous && previous.frame <= atFrame) phasePaintTools.area.inherit(previous.field, local);
      rememberPhase(history, key, {field:local, frame:atFrame});
    }
    let first = H, end = 0;
    for (let row = 0, y = offsetY; row < H; row++, y += factor) {
      for (let col = 0, x = offsetX; col < W; col++, x += factor) {
        const bit = x >= source.W || y >= source.H ? -1 : selection
          ? selectedFieldBit(selection, y, x - selection.origin) : source.val[y * source.W + x];
        local.val[row * W + col] = bit < 0 ? -1 : bit;
        if (bit >= 0) { first = Math.min(first, row); end = row + 1; }
      }
    }
    const rhombs = options.markRepeats ? renderRhombs.map(point => ({...point,
      center:Math.floor((point.center - offsetX) / factor), top:Math.ceil((point.top - offsetY) / factor)})) : [];
    const job = {run:{...runState(), field:local, firstPaintedRow:first, endPaintedRow:end,
      renderRhombs:rhombs, apexWave:null}};
    const oldDepth = depth, oldPainter = patternPainter, oldWidth = patternPainterWidth, oldWave = wavePaintSource;
    try {
      depth = Math.max(1, Math.ceil(depth / factor));
      if (wavePaintSource === source) wavePaintSource = local;
      withGifRun(job, () => {
        if (options.apexPaint && first < end) {
          const phases = sourceWaves && (phaseApexStates.get(sourceWaves) ?? new Map());
          apexWave = phases?.get(key)?.waves ?? reducedApexWaves(local, first, atFrame);
          if (phases) {
            rememberPhase(phases, key, {W, H, factor, offsetX, offsetY, waves:apexWave});
            phaseApexStates.set(sourceWaves, phases);
          }
        }
        const patterns = options.patternColors || options.searchAxes;
        const painterKey = [W, H, options.patternSideColumns].join("/");
        if ((patterns || options.adjacentFill) && phasePaintTools.patternKey !== painterKey) {
          phasePaintTools.pattern = createPatternPainter();
          phasePaintTools.patternKey = painterKey;
        }
        patternPainter = phasePaintTools.pattern;
        patternPainterWidth = W;
        const marks = patterns ? updatePatternMarks(patternPainter) : null;
        draw(prepareAssemblyPaint(marks), local);
      });
    } finally {
      depth = oldDepth; wavePaintSource = oldWave;
      patternPainter = oldPainter; patternPainterWidth = oldWidth;
    }
  }

  function reducedApexWaves(source, firstRow, atFrame) {
    const {W, val} = source, waves = [];
    // Each occupied run at the top of the sampled shape has its own apex.
    let start = -1;
    for (let x = 0; x <= W; x++) {
      if (x < W && val[firstRow * W + x] >= 0) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        const seed = firstRow * W + Math.floor((start + x - 1) / 2);
        let wave = {cells:new Set([seed]), front:new Set([seed]), bit:val[seed], color:waves.length % 2};
        for (let step = 1; step < atFrame && wave.front.size; step++) wave = advanceApexWave(wave, source, true);
        waves.push(wave);
        start = -1;
      }
    }
    return waves;
  }

  function paintSampledTiles(tiles, {factor, left, top, width, height}, free = false) {
    const source = field, {W, H, val} = source;
    const originX = fieldColumns().origin % factor, originY = fieldRowOrigin() % factor;
    const parity = renderedRowParity(fieldRowOrigin()), atFrame = paintFrame();
    const difference = !free && screenDifference?.field === source ? screenDifference : null;
    const localColors = !difference && phasePaintEnabled();
    const selection = localColors && emptyFillEnabled() ? fieldSelection() : null;
    const palette = [screenInk(colorWords[0], false, 0), screenInk(colorWords[1], false, 1)];
    const emptyMatches = activeWaveBlock && sequenceSearch?.emptyMarks(source, atFrame, true);
    const priority = new Uint8Array(1), pixel = new Uint32Array(1);
    for (const tile of tiles) {
      const offsetX = (tile.dx + originX) % factor, offsetY = (tile.dy + originY) % factor;
      tile.words.fill(0);
      if (free) {
        if (tile.freeCells?.length !== tile.words.length) tile.freeCells = new Uint8Array(tile.words.length);
        else tile.freeCells.fill(0);
      }
      function draw(paint, local) {
        for (let r = 0, y = top + offsetY; r < height && y < H; r++, y += factor) {
          if (!selection && parity >= 0 && (y & 1) !== parity) continue;
          for (let c = 0, x = left + offsetX; c < width && x < W; c++, x += factor) {
            const index = y * W + x, at = r * width + c;
            const row = r + top / factor, col = c + left / factor;
            const bit = selection ? local.val[row * local.W + col] : val[index];
            if (!selection && hiddenCheckerBits && hidesCheckerCell(y, x, bit, source)) continue;
            if (difference) {
              paintDifferenceCell(tile.words, at, y, x, bit, difference);
              continue;
            }
            const matchedZero = bit < 0 && emptyMatches?.has(index);
            const matched = (bit >= 0 || matchedZero) && sequenceSearch?.has(source, atFrame, index, true);
            const selected = matched && sequenceSearch.selected(index, source);
            if (free) tile.freeCells[at] = (matchedZero ? 1 : bit + 1) | (matched ? 4 : 0) | (selected ? 8 : 0);
            if (matched) {
              tile.words[at] = sequenceInks[(matchedZero ? 0 : bit) + (selected ? 2 : 0)];
            } else if (paint) {
              pixel[0] = priority[0] = 0;
              if (bit >= 0) paintAssemblyCell(pixel, priority, 0, row, col, bit, paint);
              else paintEmptyFill(pixel, priority, 0, row, col, paint.emptyLayers);
              tile.words[at] = pixel[0];
            } else if (bit >= 0) tile.words[at] = palette[bit];
          }
        }
      }
      if (localColors) paintReducedField(source, factor, offsetX, offsetY, draw, selection);
      else draw(null);
      if (!free && tile.ctx) tile.ctx.putImageData(tile.image, 0, 0);
    }
    return palette;
  }

  function paintBook(viewport, marks) {
    const difference = screenDifference?.field === field ? screenDifference : null;
    const colors = sampleFieldColors(marks, difference);
    window.MayatnikRhombBook.draw(context, {field, viewport, angles:bookControls.angles(subframe, bookTurn()),
      projection:bookControls.projection, xor:bookControls.xor, palette:colors.palette,
      rowParity:renderedRowParity(fieldRowOrigin()),
      hidesCell:hiddenCheckerBits ? hidesCheckerCell : null,
      colorAt(index) {
        return colors.ink(Math.floor(index / field.W), index % field.W, field.val[index],
          difference ? 0 : colors.highlight(index));
      }});
  }

  function paintCyclePhase(x, y, scale, bounds) {
    const screenX = Math.round(x + bounds.left * scale), screenY = Math.round(y + bounds.top * scale);
    const left = Math.max(0, Math.floor(-screenX / scale)), top = Math.max(0, Math.floor(-screenY / scale));
    const right = Math.min(bounds.right - bounds.left, Math.ceil((canvas.width - screenX) / scale));
    const bottom = Math.min(bounds.bottom - bounds.top, Math.ceil((canvas.height - screenY) / scale));
    const width = right - left, height = bottom - top;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (width <= 0 || height <= 0) return;
    if (!cycleTile) {
      const buffer = document.createElement("canvas");
      cycleTile = {canvas:buffer, ctx:buffer.getContext("2d")};
    }
    const id = phaseOrder[subframe];
    cycleTile.dx = id % 2;
    cycleTile.dy = id >> 1;
    tileBuffer(cycleTile, width, height, 1);
    paintSampledTiles([cycleTile], {factor:2, left:left * 2, top:top * 2, width, height});
    if (loupeViewport) loupeViewport.phase = {image:cycleTile.image, x:screenX + left * scale, y:screenY + top * scale};
    context.imageSmoothingEnabled = false;
    context.drawImage(cycleTile.canvas, screenX + left * scale, screenY + top * scale, width * scale, height * scale);
  }

  function maxNestedPhaseFactor() {
    return Math.max(2, 2 ** Math.floor(Math.log2(Math.min(field.W, field.H))));
  }

  // The low bits select the parent. Each new pair selects a child within that parent.
  function nestedPhaseOrder(factor) {
    const digits = phaseOrder.slice(), length = factor * factor;
    if (!Number.isInteger(Math.log2(factor))) {
      return {length, key:"grid/" + factor, at:slot => slot,
        indexOf:id => Number.isSafeInteger(id) && id >= 0 && id < length ? id : -1};
    }
    const positions = [];
    digits.forEach((id, position) => { positions[id] = position; });
    return {length, key:factor + "/" + digits.join(""), indexOf(id) {
      if (!Number.isSafeInteger(id) || id < 0 || id >= length) return -1;
      const x = id % factor, y = Math.floor(id / factor);
      let slot = 0;
      for (let stride = 1; stride < factor; stride *= 2) {
        const quadrant = (Math.floor(x / stride) % 2) + 2 * (Math.floor(y / stride) % 2);
        slot = slot * 4 + positions[quadrant];
      }
      return slot;
    }, at(slot) {
      let x = 0, y = 0;
      for (let stride = 1, divisor = length / 4; stride < factor; stride *= 2, divisor /= 4) {
        const id = digits[Math.floor(slot / divisor) % 4];
        x += (id % 2) * stride;
        y += (id >> 1) * stride;
      }
      return y * factor + x;
    }};
  }

  function phaseSampleWindow(factor) {
    const {W, H} = field;
    const fullWidth = Math.ceil(W / factor), fullHeight = Math.ceil(H / factor);
    // Bound the preview buffers when one or both open field axes grow very large.
    const width = Math.min(fullWidth, 2048);
    const cellBudget = Math.floor(4194304 / Math.min(64, factor * factor));
    const height = Math.min(fullHeight, 2048, Math.max(1, Math.floor(cellBudget / width)));
    const column = (halfPhaseFocus?.column ?? (options.square ? (view.x - view.y) * Math.SQRT1_2 : view.x)) + fieldColumns().origin;
    const row = (halfPhaseFocus?.row ?? (options.square ? (view.x + view.y) * Math.SQRT1_2 : view.y)) + fieldRowOrigin();
    const left = factor * clamp(Math.floor(column / factor - width / 2), 0, fullWidth - width);
    const top = factor * clamp(Math.floor(row / factor - height / 2), 0, fullHeight - height);
    return {factor, width, height, left, top, column, row};
  }

  // One scratch image per window also covers phases outside the current page of the grid.
  function previewTile(sample, id, scratch) {
    const {factor, width, height} = sample;
    if (scratch.image?.width !== width || scratch.image.height !== height) {
      scratch.image = new ImageData(width, height);
      scratch.words = new Uint32Array(scratch.image.data.buffer);
    }
    scratch.dx = id % factor;
    scratch.dy = Math.floor(id / factor);
    paintSampledTiles([scratch], sample);
    return scratch.image;
  }

  function updatePhasePreviews(sample) {
    if (!phasePreviews) return;
    const {factor, left, top, width, height} = sample;
    const shown = phaseTiles, first = shown[0].dy * factor + shown[0].dx, scratch = {};
    const inverted = strobeRendering, difference = screenDifference;
    phasePreviews.update({
      layout:["field", halfPhaseLayout, factor].join("/"),
      source:field, key:[factor, left, top, width, height,
        options.wrap, options.wrapY, options.reverseAtContact, options.bounceAtContact, options.bounceInsideAtContact].join("/"),
      paintKey:[statisticsPaintRevision, colorKey, inverted, holeColorFocus].join("/"),
      frame, frameKey:frame, orderScope:"field", manual:halfPhaseLayout === "manual", range:gifRange, maxFrame, openRange:openPhaseRange,
      order:halfPhaseLayout === "manual" ? manualPhaseOrder(factor) : nestedPhaseOrder(factor),
      delay, moving:playing, window:sample,
      getImage(id) {
        const tile = shown[id - first];
        if (tile) return tile.image;
        const before = strobeRendering, previous = screenDifference;
        try {
          strobeRendering = inverted;
          screenDifference = difference;
          return previewTile(sample, id, scratch);
        } finally {
          strobeRendering = before;
          screenDifference = previous;
        }
      }
    });
    focusGifOrder();
  }

  function focusGifOrder() {
    if (!revealGifOrder || phasePreviewRoot.hidden) return;
    revealGifOrder = false;
    requestAnimationFrame(() => {
      if (!gifOrderDetails.open || phasePreviewRoot.hidden) return;
      gifOrderDetails.querySelector("summary").focus({preventScroll:true});
      gifOrderDetails.scrollIntoView({block:"center", inline:"nearest"});
    });
  }

  async function openPhaseRange(scene, first) {
    if (first === frame && (!frameDifferenceEnabled() || recordedFrameDifference() || !first || first === differenceAnchor)) {
      return openPhasePreview(scene, true);
    }
    const job = {};
    const start = frameDifferenceEnabled() ? Math.max(0, first - 1) : first;
    prepareGifRun(job, start);
    await advanceGif(job, start, false);
    const series = withGifRun(job, () => openPhasePreview(scene, true));
    if (start < first && !series.next()) throw Error("Первый кадр диапазона недоступен.");
    return series;
  }

  function openPhasePreview(scene, exporting = false) {
    const liveRoutes = routeChanges;
    const copy = copyPhaseSource(field);
    const job = {run:{...runState(), ...captureMotionState(), field:copy,
      routeChanges:new Map(routeChanges), verticalRouteChanges:new Map(verticalRouteChanges),
      reversalChanges:new Map(reversalChanges), bounceChanges:new Map(bounceChanges),
      insideBounceChanges:new Map(insideBounceChanges)}};
    const scratch = {}, factor = scene.window.factor;
    let sample = scene.window;
    const initialDifference = recordedFrameDifference();
    let difference = initialDifference ? {...initialDifference, field:copy, bits:initialDifference.bits.slice()} : null;

    function current() {
      return {frame:job.run.frame, frameKey:job.run.frame, getImage(id) {
        if (!difference && frameDifferenceEnabled() && liveRoutes === routeChanges && job.run.frame > 0) {
          const at = job.run.frame, live = at === frame ? recordedFrameDifference() : null;
          const before = live ?? (at !== differenceAnchor ? checkpoints.get(at - 1) : null);
          if (before) {
            const target = job.run.field, {width, height} = before;
            difference = {field:target, at, bits:before.bits.slice(), width, height,
              dx:(target.W - width) / 2, dy:(target.H - height) / 2};
          }
        }
        return withGifRun(job, () => {
          const oldDifference = screenDifference, oldStrobe = strobeRendering;
          try {
            screenDifference = frameDifferenceEnabled() ? difference : null;
            strobeRendering = !screenDifference && strobeActive() && strobe.inverted;
            return previewTile(sample, id, scratch);
          } finally {
            screenDifference = oldDifference;
            strobeRendering = oldStrobe;
          }
        });
      }};
    }

    function next() {
      if (job.run.frame >= maxFrame || !canAdvanceFrames()) return null;
      withGifRun(job, () => {
        const previous = field;
        let bits = null;
        if (!selectedAssembly && (!exporting || frameDifferenceEnabled())) {
          bits = difference?.bits.length === previous.val.length ? difference.bits : new Int8Array(previous.val.length);
          bits.set(previous.val);
        }
        if (hasFieldAxisA && frame % 2 === 0) fieldAxisAOffset = measureFieldAxisAOffset();
        advancePass();
        sequenceSearch?.replayErasure(field, frame);
        difference = bits ? {field, at:frame, bits, width:previous.W, height:previous.H,
          dx:(field.W - previous.W) / 2, dy:(field.H - previous.H) / 2} : null;
        renderRhombs = sourceRhombs();
        sample = {...phaseSampleWindow(factor), width:scene.window.width, height:scene.window.height};
      });
      return current();
    }
    return {current, next};
  }

  function paintHalfPhases(ratio) {
    const free = halfPhaseLayout === "free";
    const factor = free ? 2 : activeWaveBlock ? Math.max(2, samplePhaseFactor) : Math.min(nestedPhaseFactor, maxNestedPhaseFactor());
    const sample = phaseSampleWindow(factor);
    const {width, height, left, top, column, row} = sample;
    phaseList.style.setProperty("--romb-grid-columns", Math.min(8, factor));
    sampleTiles(factor, width, height, ratio, false);
    const palette = paintSampledTiles(phaseTiles, sample, free);
    const cellSize = phaseFullSize ? factor : 1;
    if (!free) for (const tile of phaseTiles) {
      tile.canvas.style.width = width * cellSize / ratio + "px";
      tile.canvas.style.height = height * cellSize / ratio + "px";
      if (tile.display) {
        tile.display.style.width = tile.canvas.style.width;
        tile.display.style.height = tile.canvas.style.height;
      }
    }
    if (free) freeHalfPhases.paint({width, height, ratio,
      tiles:activeWaveBlock ? phaseTiles.map(tile => ({...tile, words:tile.words.slice(), freeCells:tile.freeCells.slice()})) : phaseTiles,
      palette, highlights:sequenceInks, mode:freePhaseBlend, cellSize});
    if (!activeWaveBlock && !fieldWave?.values && separateHalfPhases && phaseDepthGroup) {
      phaseDepthGroup.hidden = false;
      phaseDepthGroup.removeAttribute("data-wave");
      syncPhaseOrder();
      phaseDouble.disabled = factor >= maxNestedPhaseFactor();
      phaseShallower.disabled = factor === 2;
      const label = "1/" + factor + " · " + formatter.format(factor * factor) + (factor * factor % 10 === 4 ? " фазы" : " фаз");
      if (phaseDepthLabel.value !== label) phaseDepthLabel.value = label;
      if (seekTarget === null) updatePhasePreviews(sample);
    }
    if (scrollToHalfPhases) {
      scrollToHalfPhases = false;
      const tile = phaseTiles.find(item => item.dy * factor + item.dx === halfPhaseFocus?.index);
      requestAnimationFrame(() => {
        if (!multiplePhaseView()) return;
        if (!tile) {
          halfPhaseLayoutPicker.scrollIntoView({block: "start", inline: "nearest"});
          return;
        }
        const x = Math.floor((column - left) / factor) + 0.5;
        const y = Math.floor((row - top) / factor) + 0.5;
        if (halfPhaseLayout === "free") {
          freeHalfPhases.showCell(tile.dy * 2 + tile.dx, x, y);
          freePhasePanel.scrollIntoView({block: "start", inline: "nearest"});
          return;
        }
        tile.figure.scrollIntoView({block: "nearest", inline: "nearest"});
        const panel = phasePanel.getBoundingClientRect(), rect = tile.canvas.getBoundingClientRect();
        phasePanel.scrollLeft += rect.left + x * cellSize / ratio - (panel.left + panel.width / 2);
        window.scrollBy(0, rect.top + y * cellSize / ratio - innerHeight / 2);
      });
    }
  }

  phasePage?.addEventListener("change", () => {
    phasePage.value = String(clamp(Math.round(phasePage.valueAsNumber) || 1, 1, Number(phasePage.max)));
    redraw();
  });
  function changePhaseDepth(direction) {
    if (!halfPhaseMode() || !field || fieldWave?.values) return;
    const factor = halfPhaseLayout === "free" ? 2 : Math.min(nestedPhaseFactor, maxNestedPhaseFactor());
    nestedPhaseFactor = clamp(direction > 0 ? factor * 2 : factor / 2, 2, maxNestedPhaseFactor());
    if (halfPhaseLayout === "free") {
      halfPhaseLayout = halfPhaseLayoutSelect.value = "grid";
      halfPhaseLayoutSelect.dispatchEvent(new Event("change"));
    } else {
      save();
      redraw();
    }
  }
  phaseDouble?.addEventListener("click", () => changePhaseDepth(1));
  phaseShallower?.addEventListener("click", () => changePhaseDepth(-1));
  phaseSizeButton?.addEventListener("click", () => {
    phaseFullSize = !phaseFullSize;
    save();
    redraw();
  });

  function layoutFieldHeight(bounds, selectedScale) {
    const fullHeight = pageField() && !fixedVideoFormat() && !(bookEnabled && frameSequenceActive()) &&
      !fieldBoard.classList.contains("romb-phases-only");
    const wave = fieldWave?.values;
    const rhombStudy = fullHeight && !wave && liveRhombStudy();
    const cornersStudy = fullHeight && !wave && liveCornersDownStudy(selectedScale);
    fieldBoard.classList.toggle("romb-full-height", fullHeight);
    fieldBoard.classList.toggle("romb-rhomb-study", rhombStudy || cornersStudy);
    fieldCenterReferenceHeight = 0;
    let cssHeight = null;
    let minHeight = "";
    let topScrollSpace = 0;
    if (fullHeight) {
      const rect = fieldStage.getBoundingClientRect(), ratio = devicePixelRatio || 1;
      const scale = scaleFor(rect, view, bounds);
      cssHeight = (fieldTurn?.odd ? bounds.right - bounds.left : bounds.bottom - bounds.top) * scale;
      if (rhombStudy || cornersStudy) {
        const width = Math.max(1, Math.round(rect.width * ratio));
        const phases = window.MayatnikRhombCornerPhases;
        const layout = cornersStudy
          ? phases.cornersDownStudyLayout(field.W, depth)
          : phases.rhombStudyLayout(width, Math.ceil(field.W / 2), depth);
        cssHeight = layout.height * (rhombStudy ? 1 : Math.min(1, width / layout.width)) / ratio;
      } else if (liveRhombPair()) {
        const box = rhombPairSource(bounds);
        const span = fieldTurn?.odd ? box.right - box.left : box.bottom - box.top;
        cssHeight = 2 * Math.ceil(span / 2) * scale + (fieldTurn?.odd ? 2 / ratio : 0);
      } else if (!wave && liveCornerRhombs()) {
        // The assembled halves are native 1/2 phases, not a thumbnail to shrink.
        cssHeight = Math.max(cssHeight, (bounds.bottom - bounds.top) / ratio);
      } else if (!wave && liveTriangleCorners()) {
        const layout = triangleCornerLayout(Math.round(rect.width * ratio), selectedFieldScale(bounds, rect));
        cssHeight = Math.max(cssHeight, layout.height / ratio);
      }
      const normalDraftField = draftTwo && mainTab && !wave && !selectedAssembly && !options.cornerPhases &&
        !view.gifCrop.enabled && !rhombCopiesActive();
      const visibleHeight = innerHeight - (parseFloat(fieldBoard.style.getPropertyValue("--romb-bottom-space")) || 42);
      if (!mobileDraft?.matches && !fieldTurn?.active &&
          ((normalDraftField && cssHeight >= visibleHeight) ||
           (canPanDraftField() && (fieldBoard.hasAttribute("data-assembly-stack") || cssHeight >= visibleHeight)))) {
        topScrollSpace = Math.round(innerHeight / 2);
      }
      if (normalDraftField && !fieldTurn?.active && cssHeight < visibleHeight) {
        const centeredTop = (visibleHeight - cssHeight) / 2;
        const printed = frameSequenceActive() ? bounds : fullFieldBounds();
        const top = centeredTop + (printed.top - bounds.top) * scale;
        const bottom = Math.max(centeredTop + cssHeight, centeredTop + (printed.bottom - bounds.top) * scale);
        if (top >= 0 && bottom < innerHeight) {
          const inset = builder?.editing ? Math.min(builder.inset, visibleHeight - cssHeight) : 0;
          fieldCenterReferenceHeight = visibleHeight + inset;
          minHeight = Math.ceil(inset ? visibleHeight : (bottom + visibleHeight) / 2) + "px";
        }
      }
    }
    const scrollShift = topScrollSpace - fieldTopScrollSpace;
    const scrollTop = scrollShift ? window.scrollY : 0;
    if (fullHeight) {
      const height = Math.max(1, Math.ceil(cssHeight)) + "px";
      if (fieldBoard.style.getPropertyValue("--field-height") !== height) fieldBoard.style.setProperty("--field-height", height);
    }
    if (fieldBoard.style.getPropertyValue("--romb-field-min-height") !== minHeight) {
      fieldBoard.style.setProperty("--romb-field-min-height", minHeight);
    }
    if (scrollShift) {
      // Keep the same row on screen when changing the scroll range above it.
      fieldTopScrollSpace = topScrollSpace;
      fieldBoard.style.setProperty("--romb-field-top-scroll-space", topScrollSpace + "px");
      window.scrollTo({top: scrollTop + scrollShift, behavior: "instant"});
    }
    return cssHeight;
  }

  function syncPalette(styles) {
    const tones = ["zero", "one"].map(name => styles.getPropertyValue("--romb-" + name).trim());
    tones.push(...repeatPalette.map(input => input.value));
    tones.push(...patternColors.map(input => input.value), ...transitionPalette.map(input => input.value),
      patternAxisColor.value, patternFourthColor.value, adjacentFillColor.value);
    const diagonalStart = tones.length;
    tones.push(...diagonalPalette.map(input => input.value));
    const contourStart = tones.length;
    tones.push(...contourPalette.map(input => input.value));
    const apexIndex = tones.length;
    tones.push(apexPaintColor?.value ?? defaultApexColor, secondApexPaintColor?.value ?? defaultSecondApexColor);
    const key = tones.join("|");
    if (colorKey === key) return;
    swatch.clearRect(0, 0, tones.length, 1);
    tones.forEach((tone, i) => {
      swatch.fillStyle = tone;
      swatch.fillRect(i, 0, 1, 1);
    });
    colorWords = new Uint32Array(swatch.getImageData(0, 0, tones.length, 1).data.buffer);
    diagonalColors = colorWords.subarray(diagonalStart, contourStart);
    contourPaletteInks = colorWords.subarray(contourStart, apexIndex);
    apexPaintInks = colorWords.subarray(apexIndex);
    colorKey = key;
  }

  function livePatternMarks() {
    if (renderingPhaseSource) return;
    if (!options.patternColors && !options.searchAxes) return;
    if (!patternPainter || patternPainterWidth !== field.W) {
      patternPainter = createPatternPainter();
      patternPainterWidth = field.W;
      patternMarks = null;
    }
    if (paintFrame() || activeWaveBlock) {
      patternMarks ??= updatePatternMarks(patternPainter);
      return patternMarks;
    }
    if(options.searchAxes && !activeWaveBlock) axisSearchCount.textContent="Найдено: 0";
  }

  function updatePatternMarks(painter, source = field, paintedTop = firstPaintedRow) {
    const live = source === field;
    const firstRow = options.patternExcludeTop ? Math.min(source.H, paintedTop + patternSkipRows) : 0;
    const mode = patternArea?.value ?? "patterns";
    const geometry = rowAxisGeometry(source, patternAxisMask);
    const area = painter.update(source.val, mode, firstRow, {...axisSearch,enabled:live && options.searchAxes}, geometry);
    if(painter===patternPainter && options.searchAxes && !source.phaseRaster) {
      if (activeWaveBlock) Object.assign(activeWaveBlock, {axisCount:painter.foundAxes.length,
        axisPass:paintFrame(), axisRevision:statisticsPaintRevision, axisColorKey:colorKey});
      else axisSearchCount.textContent="Найдено: "+formatter.format(painter.foundAxes.length);
    }
    if(!options.patternColors) return {area:null,axis:null,transitions:null};
    const axis = patternThirdMode ? painter.axisContactsAfterGaps(source.val, firstRow, mode) : null;
    if (!options.patternTransitions) return {area, axis, transitions: null};
    let repeatMarked;
    if (live && options.markRepeats) {
      if (!source.phaseRaster) renderRhombs = sourceRhombs();
      repeatMarked = (row, column) => repeatTone(row, column) !== 0;
    }
    return {area, axis, transitions: painter.symmetricTransitions(source.val, mode, firstRow, repeatMarked, transitionLevels)};
  }

  function fitOverview(bounds, maxWidth, maxHeight) {
    const spanX = bounds.right - bounds.left, spanY = bounds.bottom - bounds.top;
    const scale = Math.min(maxWidth / spanX, maxHeight / spanY);
    const w = Math.max(1, Math.round(spanX * scale)), h = Math.max(1, Math.round(spanY * scale));
    return {bounds, scale, w, h, x: (w - spanX * scale) / 2 - bounds.left * scale,
      y: (h - spanY * scale) / 2 - bounds.top * scale};
  }

  function overviewGeometry() {
    if (!overviewContext) return;
    if (draftTwo && mainTab && showOverview && overview.hidden) overviewPlacement?.reset?.();
    overview.hidden = !showOverview;
    if (!showOverview) {
      overviewPlacement?.cancel();
      fieldStage.style.removeProperty("--romb-overview-height");
      fieldStage.style.removeProperty("--romb-overview-width");
      return;
    }
    const viewport = document.documentElement;
    const button = draftTwo && mainTab && overviewButton?.getBoundingClientRect();
    const diamond = button && button.width > 0 && button.height > 0;
    overviewMap.toggleAttribute("data-diamond", !!diamond);
    const space = diamond ? Math.max(1, Math.floor((button.left - 12)/2)) : viewport.clientWidth;
    const width = Math.min(overview.clientWidth, space);
    if (!width) return;
    const height = Math.max(1, Math.min(2048, Math.floor((viewport.clientHeight - 16) / (diamond ? 2 : 1))));
    const wave = fieldWave?.values && fieldWave.blocks.length ? fieldWave : null;
    const bounds = wave ? waveFieldLayout().bounds : fullFieldBounds();
    const geometry = fitOverview(bounds, width, height);
    if (diamond) {
      // Inscribe the entire rectangular canvas, including its four corners.
      // The left tip of the button SVG is at (1,22) in a 44 × 44 viewBox.
      const w = 2 * geometry.w + 6, h = 2 * geometry.h + 6;
      const left = clamp(button.left + button.width/44 - w, 0, viewport.clientWidth - w);
      const top = clamp(button.top + (button.height - h) / 2, 0, viewport.clientHeight - h);
      for (const [name, value] of [["frame-width",w],["frame-height",h],["button-left",left],["button-top",top]]) {
        const key = "--map-" + name;
        if (overviewMap.style.getPropertyValue(key) !== value + "px") overviewMap.style.setProperty(key, value + "px");
      }
    }
    if (wave) {
      const empty = wave.blocks.every(block => block.endRow === 0);
      const label = `Миникарта всех ${wave.blocks.length} блоков Аниматрицы · проход ${wave.pass}` +
        (empty ? " · нет записанных битов" : ". Щёлкните для выбора области; колесо меняет масштаб текущего обзора.");
      overviewCanvas.setAttribute("aria-label", label);
      overviewCanvas.title = label;
      geometry.waveEmpty = empty;
    } else {
      overviewCanvas.setAttribute("aria-label", "Миникарта поля. Нажмите на точку, чтобы перейти к ней.");
      overviewCanvas.removeAttribute("title");
    }
    const displayHeight = geometry.h + "px", displayWidth = geometry.w + "px";
    if (fieldStage.style.getPropertyValue("--romb-overview-height") !== displayHeight) {
      fieldStage.style.setProperty("--romb-overview-height", displayHeight);
    }
    if (fieldStage.style.getPropertyValue("--romb-overview-width") !== displayWidth) {
      fieldStage.style.setProperty("--romb-overview-width", displayWidth);
    }
    return geometry;
  }

  function paintOverviewPixels({bounds, scale, w, h, x, y}, marks, output, samples) {
    const raster = fieldRaster(x, y, scale, bounds);
    paintFieldColors(raster, scale, w, h, marks, output, samples);
    return raster;
  }

  function paintOverview(geometry, marks, styles) {
    const previousSample = paintScene.plainSample;
    paintScene.plainSample = null;
    try {
      const fillOnly = onlyContourCells();
      if (!geometry) return;
      const {scale, w, h} = geometry;
      if (!overviewImage || overviewImage.width !== w || overviewImage.height !== h) {
        overviewCanvas.width = w;
        overviewCanvas.height = h;
        overviewImage = overviewContext.createImageData(w, h);
        overviewWords = new Uint32Array(overviewImage.data.buffer);
        overviewSamples = createFlatSamples(w, true);
      }
      if (fieldWave?.values && fieldWave.blocks.length) {
        const {x, y} = geometry;
        overviewImage.data.set(waveExportPixels({blocks:fieldWave.displayBlocks, pass:fieldWave.pass},
          {width:w, height:h, x, y, scale}, false));
        overviewContext.putImageData(overviewImage, 0, 0);
        const noVisibleCells = overviewWords.every(ink => (ink >>> 24) === 0);
        let empty = overview.querySelector("[data-wave-overview-empty]");
        if ((geometry.waveEmpty || noVisibleCells) && !empty) {
          empty = document.createElement("span"); empty.dataset.waveOverviewEmpty = "";
          empty.className = "progress"; empty.setAttribute("role", "status");
          overview.append(empty);
        }
        if (empty) {
          empty.textContent = geometry.waveEmpty ? "Нет записанных битов" : "В миникарте нет видимых клеток";
          empty.hidden = !geometry.waveEmpty && !noVisibleCells;
        }
        return;
      }
      const empty = overview.querySelector("[data-wave-overview-empty]");
      if (empty) empty.hidden = true;
      const raster = paintOverviewPixels(geometry, marks, overviewWords, overviewSamples);
      overviewContext.putImageData(overviewImage, 0, 0);
      if (!fillOnly) paintFieldGuides(overviewContext, raster.x, raster.y, scale, 0.65, styles);
    } finally { paintScene.plainSample = previousSample; }
  }

  function fieldScreenRect(rect, x, y, w, h, scale, field = fullFieldBounds()) {
    const screenX = column => rect.left + (x + column * scale) * rect.width / w;
    const screenY = row => rect.top + (y + row * scale) * rect.height / h;
    const result = {left: screenX(field.left), right: screenX(field.right),
      top: screenY(field.top), bottom: screenY(field.bottom)};
    return fieldTurn?.active ? fieldTurn.screenRect(result) : result;
  }

  function syncOverviewWindow(map, rect, bounds, x, y, w, h, scale, fullHeight) {
    if (!map || !overviewWindow) {
      overviewNavigation = null;
      return;
    }
    if (overviewPlacement) {
      overviewPlacement.update(fieldScreenRect(rect, x, y, w, h, scale, map.bounds));
    }
    const clip = fieldTurn?.active ? fieldTurn.visibleLogicalRect() :
      {left:Math.max(0,rect.left),right:Math.min(rect.right,document.documentElement.clientWidth),
        top:Math.max(0,rect.top),bottom:Math.min(rect.bottom,innerHeight)};
    const visible = {
      left: Math.max(bounds.left, ((clip.left-rect.left) * w / rect.width - x) / scale),
      right: Math.min(bounds.right, ((clip.right-rect.left) * w / rect.width - x) / scale),
      top: Math.max(bounds.top, ((clip.top-rect.top) * h / rect.height - y) / scale),
      bottom: Math.min(bounds.bottom, ((clip.bottom-rect.top) * h / rect.height - y) / scale)
    };
    overviewWindow.hidden = visible.left >= visible.right || visible.top >= visible.bottom;
    if (overviewWindow.hidden) {
      if (!fieldWave?.values) { overviewNavigation = null; return; }
      // A floating map can remain onscreen after the whole field has scrolled
      // away. Keep its click/keyboard anchor usable so it can reveal the field.
      const columns = Math.min(bounds.right - bounds.left, w / scale);
      const rows = Math.min(bounds.bottom - bounds.top, Math.min(innerHeight, rect.height) * h / (scale * rect.height));
      const centerX = bounds.left + boundCenter(view.x - bounds.left, bounds.right - bounds.left, columns);
      const centerY = bounds.top + boundCenter(view.y - bounds.top, bounds.bottom - bounds.top, rows);
      Object.assign(visible, {left:centerX - columns / 2, right:centerX + columns / 2,
        top:centerY - rows / 2, bottom:centerY + rows / 2});
    }
    const left = clamp((map.x + visible.left * map.scale) / map.w, 0, 1);
    const right = clamp((map.x + visible.right * map.scale) / map.w, 0, 1);
    const top = clamp((map.y + visible.top * map.scale) / map.h, 0, 1);
    const bottom = clamp((map.y + visible.bottom * map.scale) / map.h, 0, 1);
    const inset = [top, 1 - right, 1 - bottom, left].map(value => (100 * value).toFixed(4) + "%").join(" ");
    if (overviewWindow.style.getPropertyValue("--romb-overview-inset") !== inset) {
      overviewWindow.style.setProperty("--romb-overview-inset", inset);
    }
    overviewNavigation = {map, visible, bounds, fullHeight, cssScale: scale * rect.height / h,
      visibleRows: Math.min(innerHeight, rect.height) * h / (scale * rect.height)};
  }

  function dockOverviewOutline(point, grid, rect) {
    if (!overviewMap.hasAttribute("data-diamond") || !rect.width || !rect.height) return point;
    const style = overviewMap.style;
    const left = parseFloat(style.getPropertyValue("--map-button-left"));
    const top = parseFloat(style.getPropertyValue("--map-button-top"));
    const gap = left - point.left;
    const near = gap >= -grid.cellHeight && gap <= grid.column &&
      Math.abs(point.top - top) <= grid.row;
    // Only expand the rim. The canvas and the saved grid cell keep their size.
    // Leave the map free when it is dragged away from the button.
    const room = Math.max(0,Math.min(top, document.documentElement.clientHeight-top-rect.height));
    const reach = near ? Math.max(0,Math.min(gap,2*room*rect.width/rect.height)) : 0;
    const rise = reach*rect.height/(2*rect.width);
    if (style.getPropertyValue("--map-reach") !== reach+"px") style.setProperty("--map-reach",reach+"px");
    if (style.getPropertyValue("--map-rise") !== rise+"px") style.setProperty("--map-rise",rise+"px");
    return near ? {left:left-reach,top} : point;
  }

  function mountOverviewNavigation() {
    if (!overviewWindow || !overviewMap) return;
    const grip = byId("romb-overview-grip");
    const moveHandle = draftTwo ? overviewMap : grip;
    const fromButton = draftTwo && mainTab;
    if (fromButton && overviewButton) {
      overviewButton.title = "Миникарта · показать или скрыть всё поле в миниатюре. При каждом открытии карта возвращается к этой кнопке.";
    }
    if (moveHandle && overviewContext) overviewPlacement = window.MayatnikRhombZenLayout?.mountFloating?.(
      fieldBoard, overviewMap, moveHandle, fromButton ? null : "romb-overview-position", fromButton ? dockOverviewOutline : null);
    if (draftTwo) {
      overviewMap.tabIndex = 0;
      overviewMap.setAttribute("role", "group");
      overviewMap.setAttribute("aria-label", "Миникарта. Перетащите для перемещения или щёлкните для выбора области поля. Alt и стрелки — перемещение по сетке. Alt и Home — возврат к кнопке. При новом открытии карта появится у кнопки.");
      overviewWindow.setAttribute("aria-label", "Видимая область поля. Стрелки клавиатуры перемещают обзор.");
    }
    const dragThreshold = 4;
    let drag;
    function anchor() {
      const navigation = overviewNavigation;
      if (!navigation) return null;
      const {bounds, visible, cssScale} = navigation;
      const minTop = scrollY + fieldBoard.getBoundingClientRect().top;
      const pageTop = minTop + fieldTopScrollSpace;
      const scrollTop = fieldTurn?.active ? scrollY : clamp(scrollY, minTop, pageTop) + (visible.top - bounds.top) * cssScale;
      return {...navigation, x: view.x, y: view.y, minTop, pageTop, scrollTop};
    }
    function pan(start, dx, dy, revealField = false) {
      if (fieldTurn?.active) {
        view.x = start.x+dx; view.y = start.y+dy;
        if (start.fullHeight) {
          fieldTurn.anchorScroll({x:view.x,y:view.y},start.bounds,start.cssScale,
            innerHeight/2,fieldTopScrollSpace);
        }
        redraw();
        return;
      }
      view.x = start.x + dx;
      if (start.fullHeight) {
        if (dy || start.scrolled || revealField) {
          const rows = start.bounds.bottom - start.bounds.top;
          const limit = start.pageTop + Math.max(0, rows - start.visibleRows) * start.cssScale;
          const top = clamp(start.scrollTop + dy * start.cssScale, start.minTop, limit);
          if (revealField || scrollY >= start.minTop || top > start.minTop) {
            if (Math.abs(top - scrollY) >= 0.5) window.scrollTo({top, behavior: "instant"});
            start.scrolled = true;
          }
        }
      } else view.y = start.y + dy;
      redraw();
    }

    function jumpToPoint(event) {
      const start = anchor();
      if (!start) return;
      const rect = overviewCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
      const {map} = start;
      const x = ((event.clientX - rect.left) * map.w / rect.width - map.x) / map.scale;
      const y = ((event.clientY - rect.top) * map.h / rect.height - map.y) / map.scale;
      const centerY = start.fullHeight && !fieldTurn?.active
        ? start.bounds.top + (start.scrollTop - start.pageTop) / start.cssScale + start.visibleRows / 2 : start.y;
      overviewWindow.focus({preventScroll: true});
      pan(start, x - start.x, y - centerY, true);
    }

    if (draftTwo) {
      let moved = false;
      overviewMap.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !event.isPrimary) return;
        moved = false;
        overviewMap.focus({preventScroll: true});
      });
      overviewMap.addEventListener("pointermove", () => {
        if (overviewMap.hasAttribute("data-moving")) moved = true;
      });
      overviewMap.addEventListener("click", event => {
        if (!moved) jumpToPoint(event);
      });
    } else overviewCanvas.addEventListener("click", jumpToPoint);
    overviewWindow.addEventListener("pointerdown", event => {
      if (draftTwo || event.button !== 0 || drag) return;
      const start = anchor();
      if (!start) return;
      const rect = overviewCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const {w, h, scale} = start.map;
      drag = {start, pointer: event.pointerId, x: event.clientX, y: event.clientY, mapTop: rect.top, mapLeft: rect.left, moved: false,
        unitsX: w / (rect.width * scale), unitsY: h / (rect.height * scale)};
      overviewWindow.setPointerCapture(event.pointerId);
      overviewWindow.focus({preventScroll: true});
      event.preventDefault();
    });
    overviewWindow.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.pointer) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < dragThreshold) return;
        drag.moved = true;
        overviewMap.style.setProperty("--romb-overview-drag-top", drag.mapTop + "px");
        overviewMap.style.setProperty("--romb-overview-drag-left", drag.mapLeft + "px");
        overviewWindow.dataset.dragging = "";
      }
      pan(drag.start, dx * drag.unitsX, dy * drag.unitsY);
    });
    overviewWindow.addEventListener("pointerup", event => {
      if (event.pointerId === drag?.pointer && !drag.moved &&
          Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < dragThreshold) jumpToPoint(event);
    });
    overviewWindow.addEventListener("lostpointercapture", event => {
      if (event.pointerId !== drag?.pointer) return;
      drag = null;
      delete overviewWindow.dataset.dragging;
    });
    (draftTwo ? overviewMap : overviewWindow).addEventListener("keydown", event => {
      if (event.altKey) return;
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if (!dx && !dy) return;
      const start = anchor();
      if (!start) return;
      const {left, right, top, bottom} = start.visible;
      pan(start, dx * (right - left) / 8, dy * (bottom - top) / 8);
      event.preventDefault();
    });
  }

  function triangleCornerLayout(width, scale) {
    const phaseWidth = Math.ceil(field.W / 2), phaseHeight = depth / 2;
    const fieldHeight = Math.ceil(depth * scale);
    const reach = options.cornerTipsDown ? 1 : Math.min(phaseHeight - 1, Math.round((depth - 1) * scale));
    const beside = width >= 2 * (phaseWidth + reach) + 1;
    const columns = width >= 2 * phaseWidth + 2 ? 2 : 1;
    const fit = Math.min(1, width / phaseWidth);
    const cardHeight = (scale < 1 ? 2 * phaseHeight + 2 : phaseHeight) * fit;
    const height = beside ? Math.max(fieldHeight, cardHeight) : fieldHeight + (2 / columns) * (cardHeight + 2);
    return {beside, columns, fit, cardHeight, fieldHeight, phaseWidth, height};
  }

  function paintCornerCopies(geometry, marks, rect) {
    const {width, height, scale, x, y, wholePair} = geometry;
    const copyWidth = wholePair ? Math.max(width, field.W) : width;
    const copyHeight = wholePair ? Math.max(height, depth) : height;
    if (cornerCopyImage?.width !== copyWidth || cornerCopyImage?.height !== copyHeight) {
      cornerCopyImage = new ImageData(copyWidth, copyHeight);
    }
    const copies = new Uint32Array(cornerCopyImage.data.buffer);
    copies.fill(0);
    const rectangles = composeCornerPhases(copies, {...geometry, width:copyWidth, height:copyHeight}, marks, words);
    const screenFrameRect = fieldScreenRect(rect, x, y, width, height, scale);
    // Placement is solved in source coordinates; finish() applies one screen turn.
    const frameRect = fieldTurn?.active ? fieldTurn.logicalBox(screenFrameRect) : screenFrameRect;
    const stage = fieldStage.getBoundingClientRect();
    const ratio = devicePixelRatio || 1;
    const pair = wholePair ? triangleCornerLayout(width, scale) : null;
    const tipsDown = wholePair && options.cornerTipsDown;
    const offset = tipsDown ? 4 : 0;
    for (let index = 0; index < cornerCopies.length; index++) {
      if (index < offset || index >= offset + rectangles.length) hideCornerCopy(cornerCopies[index]);
    }
    for (const [index, box] of rectangles.entries()) {
      const slot = offset + index;
      let item = cornerCopies[slot];
      if (!box.width || !box.height) {
        hideCornerCopy(item);
        continue;
      }
      if (!item) {
        const button = document.createElement("button"), preview = document.createElement("canvas");
        button.type = "button";
        button.className = "romb-corner-copy";
        button.setAttribute("aria-label", `Переместить угловую выборку ${index + 1} в масштабе 1/1`);
        button.title = "Перетащить копию к углу рамки или по сетке. Alt + стрелки — перемещение, Alt + Home — исходное место.";
        preview.setAttribute("aria-hidden", "true");
        if (tipsDown) preview.className = "romb-corner-inverted";
        button.append(preview);
        fieldStage.append(button);
        item = {button, preview, context: preview.getContext("2d"),
          placement: window.MayatnikRhombZenLayout.mountFloating(fieldBoard, button, button, `romb-corner-copy-position-${slot}`)};
        cornerCopies[slot] = item;
      }
      const {button, preview} = item;
      button.hidden = false;
      let left = Math.round(rect.left * ratio) + box.x;
      let top = Math.round(rect.top * ratio) + box.y;
      if (pair) {
        const edge = Math.round(rect.left * ratio);
        top = Math.round(rect.top * ratio) + y;
        if (pair.beside) {
          const center = Math.round(edge + x + (field.W - 1) * scale / 2);
          const span = tipsDown ? 1 : Math.round(Math.min(box.height - 1, (depth - 1) * scale));
          left = index === 1 ? center - span - box.width : center + span + 1;
          left = clamp(left, edge, edge + width - box.width);
        } else {
          const order = index === 1 ? 0 : 1;
          const slot = pair.phaseWidth * pair.fit;
          const groupWidth = pair.columns * slot + 2 * (pair.columns - 1);
          left = edge + (width - groupWidth) / 2 + order % pair.columns * (slot + 2);
          top += pair.fieldHeight + 2 + Math.floor(order / pair.columns) * (pair.cardHeight + 2);
        }
      }
      button.style.setProperty("--romb-copy-left", left / ratio - stage.left + "px");
      button.style.setProperty("--romb-copy-top", top / ratio - stage.top + "px");
      const fit = pair?.fit ?? 1;
      button.style.width = box.width * fit / ratio + "px";
      button.style.height = box.height * fit / ratio + "px";
      if (preview.width !== box.width) preview.width = box.width;
      if (preview.height !== box.height) preview.height = box.height;
      item.context.putImageData(cornerCopyImage, -box.x, -box.y, box.x, box.y, box.width, box.height);
      if (wholePair && scale < 1) paintCornerDescendants(item, box, copies, copyWidth);
      else if (item.descendants) item.descendants.canvas.hidden = true;
      item.placement.update(frameRect);
    }
  }

  function paintCornerDescendants(item, box, copies, stride) {
    if (!item.descendants) {
      const canvas = document.createElement("canvas");
      canvas.className = "romb-corner-descendants";
      canvas.setAttribute("aria-hidden", "true");
      item.button.append(canvas);
      item.descendants = {canvas, context:canvas.getContext("2d")};
    }
    const detail = item.descendants, {x, y, width, height} = box;
    if (detail.canvas.width !== width || detail.canvas.height !== height || !detail.image) {
      detail.canvas.width = width;
      detail.canvas.height = height;
      detail.image = new ImageData(width, height);
      detail.source = new Uint32Array(width * height);
    }
    for (let row = 0; row < height; row++) {
      const start = (y + row) * stride + x;
      detail.source.set(copies.subarray(start, start + width), row * width);
    }
    const output = new Uint32Array(detail.image.data.buffer);
    output.fill(0);
    const phases = window.MayatnikRhombCornerPhases.compose(output, width, height, detail.source, width, height);
    detail.canvas.hidden = !phases.some(phase => phase.width && phase.height);
    if (!detail.canvas.hidden) detail.context.putImageData(detail.image, 0, 0);
  }

  function hideCornerCopy(item) {
    if (!item || item.button.hidden) return;
    item.placement.cancel();
    item.button.hidden = true;
  }

  function hideCornerCopies() {
    for (const item of cornerCopies) hideCornerCopy(item);
  }

  // Strobe applies only to screen rasters; exporters use the original palette.
  function paint() {
    beginStrobeFrame(performance.now());
    // Each committed wave block installs its own previous-pass comparison.
    // The dormant native Pendulum difference must not suppress the N rasters.
    screenDifference = fieldWave?.values ? null : currentFrameDifference();
    strobeRendering = !screenDifference && strobeActive() && strobe.inverted;
    screenHoleFocus = options.colorHoleCounts ? holeColorFocus : null;
    try {
      loupeViewport = null;
      if (builder?.active) builder.clearCamera();
      fieldTurn?.begin();
      paintScene();
      fieldTurn?.finish();
      loupe?.refresh();
      if (separateHalfPhases) syncHalfPhaseRulerSpace();
    } finally {
      strobeRendering = false;
      screenHoleFocus = null;
      screenDifference = null;
    }
  }

  function loupeImageRegion(image, left, top, width, height) {
    if (!left && !top && width === image.width && height === image.height) return image;
    const result = new ImageData(width, height);
    const from = Math.max(0, left), end = Math.min(image.width, left + width);
    if (end > from) for (let y = Math.max(0, top); y < Math.min(image.height, top + height); y++) {
      const source = (y * image.width + from) * 4, dest = ((y - top) * width + from - left) * 4;
      result.data.set(image.data.subarray(source, source + 4 * (end - from)), dest);
    }
    return result;
  }

  function sampleLoupe({clientX, clientY, columns, rows}) {
    const camera = loupeViewport;
    if (!camera || !Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) || columns < 1 || rows < 1) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || clientX < rect.left || clientX >= rect.right ||
        clientY < rect.top || clientY >= rect.bottom) return null;
    const px = (clientX - rect.left) * canvas.width / rect.width;
    const py = (clientY - rect.top) * canvas.height / rect.height;
    const screen = fieldTurn?.screenPoint({x:clientX,y:clientY}) ?? {x:clientX,y:clientY};
    const copy = document.elementFromPoint(screen.x, screen.y)?.closest(".romb-corner-copy")?.querySelector("canvas");
    if (copy && fieldStage.contains(copy)) {
      const raw = copy.getBoundingClientRect();
      const box = fieldTurn?.active ? fieldTurn.logicalBox(raw) : raw;
      if (box.width && box.height && clientX >= box.left && clientX < box.right && clientY >= box.top && clientY < box.bottom) {
        const inverted = copy.classList.contains("romb-corner-inverted");
        const col = Math.floor((clientX - box.left) * copy.width / box.width), row = Math.floor((clientY - box.top) * copy.height / box.height);
        const image = copy.getContext("2d").getImageData((inverted ? copy.width - 1 - col : col) - Math.floor(columns / 2),
          (inverted ? copy.height - 1 - row : row) - Math.floor(rows / 2), columns, rows);
        if (inverted) new Uint32Array(image.data.buffer).reverse();
        return image;
      }
    }
    if (camera.plainSample) {
      return context.getImageData(Math.floor(px) - Math.floor(columns / 2), Math.floor(py) - Math.floor(rows / 2), columns, rows);
    }
    if (camera.phase) {
      const {image, x, y} = camera.phase;
      return loupeImageRegion(image, Math.floor((px - x) / camera.scale) - Math.floor(columns / 2),
        Math.floor((py - y) / camera.scale) - Math.floor(rows / 2), columns, rows);
    }
    if (camera.composite || camera.phaseBoxes?.some(box =>
      px >= box.x && px < box.x + box.width && py >= box.y && py < box.y + box.height)) {
      // A folded page or an isolated assembly can put several source cells on one screen pixel.
      return context.getImageData(Math.floor(px) - Math.floor(columns / 2), Math.floor(py) - Math.floor(rows / 2), columns, rows);
    }
    if (camera.field !== field || camera.frame !== frame || camera.wavePass !== (fieldWave?.values ? fieldWave.pass : null)) return null;
    const gx = (px - camera.x) / camera.scale, gy = (py - camera.y) / camera.scale;
    const diagonal = options.square && camera.wavePass === null;
    const firstX = diagonal ? gx - columns / 2 : Math.floor(gx) - Math.floor(columns / 2);
    const firstY = diagonal ? gy - rows / 2 : Math.floor(gy) - Math.floor(rows / 2);
    const cached = camera.patch;
    if (cached && Number.isInteger(firstX - cached.left) && Number.isInteger(firstY - cached.top) && firstX >= cached.left && firstY >= cached.top &&
        firstX + columns <= cached.left + cached.image.width && firstY + rows <= cached.top + cached.image.height) {
      return loupeImageRegion(cached.image, firstX - cached.left, firstY - cached.top, columns, rows);
    }
    // Keep a small native border so moving the pointer does not repaint every block for each mouse pixel.
    const border = 16, left = firstX - border, top = firstY - border;
    const width = columns + 2 * border, height = rows + 2 * border;
    const image = new ImageData(width, height), output = new Uint32Array(image.data.buffer);
    const samples = createFlatSamples(width);
    const priorStrobe = strobeRendering, priorDifference = screenDifference, priorFocus = screenHoleFocus;
    const previousSource = renderingPhaseSource;
    try {
      renderingPhaseSource = camera.baseBits;
      strobeRendering = camera.strobe;
      screenDifference = camera.difference;
      screenHoleFocus = camera.holeFocus;
      if (camera.wavePass !== null) {
        for (const item of camera.waveItems ?? []) {
          if (item.left >= left + width || item.left + item.width <= left) continue;
          const first = Math.max(0, Math.ceil(item.top - top)), end = Math.min(height, Math.ceil(item.top + item.height - top));
          if (first >= end) continue;
          const target = output.subarray(first * width, end * width);
          paintWaveBlockPixels(item.block, camera.wavePass, item.parts, {
            x:item.left - item.bounds.left - left, y:item.top - item.bounds.top - top - first,
            scale:1, width, height:end - first
          }, target, samples, 1, true);
        }
      } else {
        const raster = fieldRaster(-left, -top, 1, camera.bounds), marks = livePatternMarks();
        paintFieldColors(raster, 1, width, height, marks, output, samples, camera.paint);
        paintScopedStrobe(raster, -left, -top, 1, width, height, marks, output);
      }
    } finally {
      renderingPhaseSource = previousSource;
      strobeRendering = priorStrobe;
      screenDifference = priorDifference;
      screenHoleFocus = priorFocus;
    }
    camera.patch = {left, top, image};
    return loupeImageRegion(image, border, border, columns, rows);
  }

  function screenInk(ink, painted, bit = 0) {
    if (!strobeRendering) return ink;
    if (painted) return strobePaint ? (ink ^ 0x00ffffff) >>> 0 : ink;
    return strobeBits ? colorWords[1-bit] : ink;
  }

  function usesTriangleAssembly() {
    return selectedAssembly === "center";
  }

  function isolatedAssembly() {
    return showAssemblyOnly ? selectedAssembly : "";
  }

  function centerExtent(level) {
    return 2 ** Math.ceil(level / 2);
  }

  function centerShapeSize(level) {
    const width = 2 * depth * centerExtent(level);
    return {width, height:level ? width : 3 * depth};
  }

  function centerComposition(level) {
    const shape = centerShapeSize(level);
    // Leave space around the main shape, with the proportions of the video frame.
    const gridUnit = Math.ceil(2 * Math.max(shape.width, shape.height) / 15);
    return {shape, width:16 * gridUnit, height:9 * gridUnit};
  }

  function assemblyResultBounds(mode) {
    if (mode === "four") return fourPendulums.bounds(field, false);
    if (mode === "center") {
      const level = centerExtended ? centerLevel : 0;
      const {width, height} = centerCorners ? centerComposition(level) : centerShapeSize(level);
      return {left:0, top:0, right:width, bottom:height};
    }
    if (mode === "sides") {
      const sources = sideAssemblySources();
      if (sideAssemblyLayout !== "column") {
        const {width, height} = sideAssemblyPlacement(sources);
        return {left:0, top:0, right:width, bottom:height};
      }
      const pairs = Math.max(1, sources.length);
      return {left:0, top:0, right:4 * depth, bottom:pairs * (rhombRows() + 2) - 2};
    }
    return null;
  }

  function assemblyUnavailable(id) {
    if (id === "four") {
      if (options.fractalLower) return "Сборка недоступна при включённых нижних треугольниках фрактала";
      return fourPendulums ? "" : "Не удалось загрузить сборку «Маятник»";
    }
    if (id === "sides") return fractalActive() ? "Для сборки нужен целый ромб" : "";
    if (id !== "square") return "";
    if (upperTriangleOnly()) return "Для сборки нужен целый ромб";
    const side = 2 * depth - 1;
    if (!field || field.W < side || field.H < side) return "Начальный квадрат не помещается в поле";
    return "";
  }

  function squareAssemblySeed() {
    const radius = depth - 1, side = 2 * radius + 1;
    const {singleMiddleRow, lowerPairXor, reflectedLowerInverse, middleRowMode, zeroBottomTip, buildMode} = options;
    const lowerLeftTurn = options.lowerLeftTurn && canTurnLowerLeft();
    const key = [side, lowerPairXor, reflectedLowerInverse, middleRowMode, zeroBottomTip, buildMode, lowerLeftTurn].join("/");
    if (squareSeedCache?.key === key) return squareSeedCache;
    const source = MAYATNIK.field(side, rhombRows(), "empty");
    drawPass(source, depth, radius, radius, buildMode, 0, 0,
      {singleMiddleRow, lowerPairXor, reflectedLowerInverse, middleRowMode, zeroBottomTip, lowerLeftTurn});
    const bits = new Int8Array(side * side);
    for (let row = 0; row < side; row++) {
      const dy = row - radius;
      for (let col = 0; col < side; col++) {
        const dx = col - radius;
        let sx = col, sy = row;
        if (Math.abs(dx) + Math.abs(dy) > radius) {
          // The half-turn about a quadrant's center maps its outer triangle to the source quarter.
          sx = radius + Math.sign(dx) * (radius - Math.abs(dx));
          sy = radius + Math.sign(dy) * (radius - Math.abs(dy));
        }
        const sourceRow = sy + Number(!singleMiddleRow && sy > radius);
        bits[row * side + col] = source.val[sourceRow * side + sx];
      }
    }
    squareSeedCache = {key, side, bits};
    return squareSeedCache;
  }

  function seedSquareField() {
    const {side, bits} = squareAssemblySeed();
    const {W, val} = field;
    const {left, top} = squareSeedPosition(side);
    val.fill(-1);
    for (let row = 0; row < side; row++) {
      const start = row * side;
      val.set(bits.subarray(start, start + side), (top + row) * W + left);
    }
    firstPaintedRow = top;
    endPaintedRow = top + side;
  }

  function squareSeedPosition(side) {
    return {left: horizontalCenter() - (side - 1) / 2, top: Math.floor((field.H - side) / 2)};
  }

  function layoutAssembly(ratio) {
    if (!mainTab || !assemblyField) return "";
    const mode = !fieldWave?.values && !isolatedAssembly() && (selectedAssembly === "sides" || selectedAssembly === "four" || usesTriangleAssembly()) ? selectedAssembly : "";
    const sides = mode === "sides", compact = sides && sideAssemblyLayout !== "column";
    if (mode) {
      const pixel = `${1 / ratio}px`;
      if (fieldBoard.style.getPropertyValue("--romb-assembly-pixel") !== pixel) {
        fieldBoard.style.setProperty("--romb-assembly-pixel", pixel);
      }
      if (fieldBoard.dataset.assembly !== mode) {
        fieldBoard.dataset.assembly = mode;
      }
      const labels = {sides: compact ? "Достроенные ромбы впритык" : "Ромб из правой половины",
        center: "Сборка Центр", four: "Совмещённое поле сборки Маятник"};
      if (assemblyCanvas.getAttribute("aria-label") !== labels[mode]) assemblyCanvas.setAttribute("aria-label", labels[mode]);
      if (fieldStage.dataset.scrollSide !== "center") delete fieldStage.dataset.scrollSide;
    } else if (fieldBoard.dataset.assembly) {
      delete fieldBoard.dataset.assembly;
    }
    fieldBoard.toggleAttribute("data-assembly-stack", sides);
    fieldBoard.toggleAttribute("data-assembly-compact", compact);
    const tools = sides && !!sideEditor;
    const editing = tools && sideAssemblyLayout === "free";
    fieldBoard.toggleAttribute("data-side-tools",tools);
    if (sideWorkbench) sideWorkbench.hidden = !tools;
    if (sideEditor && sideEditorPanel.hidden === editing) {
      sideEditorPanel.hidden = !editing;
      if (!editing) sideEditor.clear();
    }
    assemblyField.hidden = !mode || editing;
    assemblyDivider.hidden = !mode || (tools && compact);
    assemblyLeft.hidden = !sides || compact;
    assemblyLeftDivider.hidden = !sides || compact || tools;
    if (assemblyExtra) assemblyExtra.hidden = !sides || compact || sideAssemblySources().length < 2;
    return mode;
  }

  function resizeAssemblyCanvas(element, ratio) {
    const rect = element.getBoundingClientRect();
    const width = Math.round(rect.width * ratio), height = Math.round(rect.height * ratio);
    if (!width || !height) return false;
    if (element.width !== width) element.width = width;
    if (element.height !== height) element.height = height;
    element.classList.toggle("romb-zoomed", canvas.classList.contains("romb-zoomed"));
    return true;
  }

  function prepareAssemblyPaint(marks, includeEmptyLayers = true, selection = null) {
    const {start, end, origin} = fieldColumns();
    if (renderingPhaseSource) return {start, origin, displayWidth:end - start};
    const fill = contourFillEnabled();
    let regionShade, diagonalShade;
    if (fill || showDiagonalFill) {
      const bounds = projectBox(start, end, field.H, options.square);
      const raster = {x:-bounds.left, y:-bounds.top, bounds};
      const viewport = {width:Math.ceil(bounds.right - bounds.left), height:Math.ceil(bounds.bottom - bounds.top)};
      if (fill) regionShade = contourRegionShade(raster, 1, false, viewport);
      if (showDiagonalFill) diagonalShade = contourRegionShade(raster, 1, true, viewport);
    }
    return {...prepareCellPaint(marks, regionShade, includeEmptyLayers, selection), start, origin, displayWidth:end - start,
      rowOrigin:fieldRowOrigin(), diagonalShade,
      tierHeight:fractalActive() && alternateFractalTiers ? fractalTileHeight(depth) : 0};
  }

  function paintAssemblyCell(pixels, priority, index, row, column, bit, paint, pattern) {
    const displayed = column - paint.origin, displayColumn = displayed - paint.start;
    const {W} = field;
    const color = pattern ?? patternColor(paint.marks, row * paint.displayWidth + displayColumn,
      displayColumn, row * W + column, paint.displayWidth, W);
    paintCell(pixels, priority, index, row, displayed, column, bit, color, paint);
    if (renderingPhaseSource) return false;
    if (paint.diagonalShade) {
      const shade = paint.diagonalShade(row, displayed, bit);
      if (shade) putPaintPixel(pixels, priority, index, screenInk(diagonalColors[2 - shade], true), 4);
    }
    const oddRow = alternateRowColors && ((row - paint.rowOrigin) & 1) !== 0;
    const oddTier = paint.tierHeight > 0 && row < depth && (Math.floor(row / paint.tierHeight) & 1) !== 0;
    const inverted = oddRow !== oddTier;
    if (pixels[index] && inverted) pixels[index] ^= 0x00ffffff;
    return inverted;
  }

  function assemblyRaster(element = assemblyCanvas) {
    const {width, height} = element;
    const context = element.getContext("2d");
    assemblyPixels ??= new WeakMap();
    let raster = assemblyPixels.get(element);
    if (raster?.image.width !== width || raster.image.height !== height) {
      const image = context.createImageData(width, height);
      raster = {image, pixels: new Uint32Array(image.data.buffer), context, width, height};
      assemblyPixels.set(element, raster);
    }
    raster.pixels.fill(0);
    return raster;
  }

  function paintCenterAssembly(ratio, scale, bounds, marks) {
    if (!resizeAssemblyCanvas(assemblyCanvas, ratio)) return;
    const level = centerExtended ? centerLevel : 0;
    const {width, height} = assemblyCanvas;
    if (centerCorners) {
      const {width:compositionWidth, height:compositionHeight} = centerComposition(level);
      const unit = Math.min(width / compositionWidth, height / compositionHeight);
      const result = drawCenterComposition(assemblyCanvas, unit,
        (width - compositionWidth * unit) / 2, (height - compositionHeight * unit) / 2, ratio, marks, level);
      centerAssemblyPath = result.path;
      return result.active;
    }
    const span = 2 * depth * centerExtent(level);
    const unit = level && view.scale === null ? Math.min(scale / 3, width / span, height / span) : scale / 3;
    const halfWidth = span * unit / 2;
    const travel = (bounds.right - bounds.left - canvas.width / scale) / 2;
    const pan = travel > 0 ? clamp((view.x - (bounds.left + bounds.right) / 2) / travel, 0, 1) : 0;
    const originX = halfWidth - Math.max(0, 2 * halfWidth - width) * pan;
    const originY = height / 2 - depth * unit * (level ? 1 : .5) - (view.y - (bounds.top + bounds.bottom) / 2) * unit;
    const result = drawCenterAssembly(assemblyCanvas, unit, originX, originY, ratio, marks, level);
    centerAssemblyPath = result.path;
    return result.active;
  }

  function clipCenterPolygon(points, a, b, offset = 0) {
    const clipped = [];
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i], [previousX, previousY] = points[(i + points.length - 1) % points.length];
      const to = a * x + b * y + offset, from = a * previousX + b * previousY + offset;
      if ((from < 0) !== (to < 0)) {
        const fraction = from / (from - to);
        clipped.push([previousX + (x - previousX) * fraction, previousY + (y - previousY) * fraction]);
      }
      if (to >= 0) clipped.push(points[i]);
    }
    return clipped;
  }

  function centerOutlines(level) {
    if (centerOutlineLevels[level]) return centerOutlineLevels[level];
    if (level < 2) {
      const pieces = [];
      for (const [part, , points] of centerPositions) {
        pieces.push({part, points:points.map(([x, y]) => [x, y - 1])});
        if (level && centerReflections[part]) {
          pieces.push({part, points:points.map(centerReflections[part]).map(([x, y]) => [x, y - 1])});
        }
      }
      return centerOutlineLevels[level] = pieces;
    }
    const previous = centerOutlines(level - 1);
    const pieces = [...previous], extent = centerExtent(level);
    const mirror = (a, b, c, d, reflect) => {
      for (const {part, points} of previous) {
        const clipped = clipCenterPolygon(clipCenterPolygon(points, a, b), c, d);
        if (clipped.length < 3) continue;
        const area = clipped.reduce((sum, [x, y], i) => {
          const [nextX, nextY] = clipped[(i + 1) % clipped.length];
          return sum + x * nextY - y * nextX;
        }, 0);
        if (area) pieces.push({part, points:clipped.map(reflect)});
      }
    };
    for (const side of [-1, 1]) {
      if (level % 2) {
        mirror(side, 1, side, -1, ([x, y]) => [side * extent - x, y]);
        mirror(1, side, -1, side, ([x, y]) => [x, side * extent - y]);
      } else {
        for (const vertical of [-1, 1]) {
          mirror(side, 0, 0, vertical, ([x, y]) => [side * (extent - vertical * y), vertical * (extent - side * x)]);
        }
      }
    }
    return centerOutlineLevels[level] = pieces;
  }

  function centerSeamGeometry(level) {
    const visible = Object.keys(centerPieces).filter(part => centerPieces[part] !== "none");
    const key = [level, depth, ...visible].join("/");
    if (centerSeamCache?.key === key) return centerSeamCache.lines;
    const axes = Array.from({length:4}, () => new Map());
    for (const {part, points} of centerOutlines(level)) {
      if (!visible.includes(part)) continue;
      for (let i = 0; i < points.length; i++) {
        const [x, y] = points[i];
        const [nextX, nextY] = points[(i + 1) % points.length];
        const dx = nextX - x, dy = nextY - y;
        if (!dx && !dy) continue;
        const direction = !dy ? 0 : !dx ? 1 : dx === dy ? 2 : 3;
        const offset = [y, x, y - x, y + x][direction] * depth;
        const start = (direction === 1 ? y : x) * depth;
        const end = (direction === 1 ? nextY : nextX) * depth;
        const events = axes[direction].get(offset) ?? [];
        events.push([Math.min(start, end), 1], [Math.max(start, end), -1]);
        axes[direction].set(offset, events);
      }
    }
    const lines = axes.map(axis => {
      const shared = [];
      for (const [offset, events] of axis) {
        const spans = [];
        events.sort((a, b) => a[0] - b[0]);
        let count = 0, previous = events[0][0];
        for (const [at, change] of events) {
          // Only a length common to at least two edges is an internal seam.
          if (count >= 2 && at > previous) {
            const last = spans.at(-1);
            if (last?.[1] === previous) last[1] = at;
            else spans.push([previous, at]);
          }
          previous = at;
          count += change;
        }
        if (spans.length) shared.push({offset, spans});
      }
      return shared.sort((a, b) => a.offset - b.offset);
    });
    centerSeamCache = {key, lines};
    return lines;
  }

  function centerSeamAxisContains(axis, across, along, tolerance) {
    let lo = 0, hi = axis.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (axis[mid].offset < across - tolerance) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < axis.length && axis[i].offset <= across + tolerance; i++) {
      if (axis[i].spans.some(([start, end]) => along >= start && along <= end)) return true;
    }
    return false;
  }

  function centerSeamContains(lines, x, y, radius) {
    const diagonal = radius * Math.SQRT2;
    return centerSeamAxisContains(lines[0], y, x, radius) || centerSeamAxisContains(lines[1], x, y, radius) ||
      centerSeamAxisContains(lines[2], y - x, x, diagonal) || centerSeamAxisContains(lines[3], y + x, x, diagonal);
  }

  function drawCenterAssembly(element, unit, originX, originY, ratio, marks, level) {
    return drawCenterPlacements(element, [{unit, originX, originY}], ratio, marks, level);
  }

  function drawCenterComposition(element, scale, x, y, ratio, marks, level) {
    const {shape, width, height} = centerComposition(level);
    const radius = shape.width / 2;
    const fromTop = level ? radius - depth : depth;
    const at = (left, top, fraction, phase) => ({
      unit:scale * fraction,
      originX:x + (left + radius * fraction) * scale,
      originY:y + (top + fromTop * fraction) * scale,
      phase
    });
    const placements = [at((width - shape.width) / 2, (height - shape.height) / 2, 1)];
    const margin = Math.max(1, Math.floor(Math.min(shape.width, shape.height) / 56));
    for (const dy of [0, 1]) {
      for (const dx of [0, 1]) {
        const left = dx ? width - shape.width / 2 - margin : margin;
        const top = dy ? height - shape.height / 2 - margin : margin;
        placements.push(at(left, top, .5, [dx, dy]));
      }
    }
    return drawCenterPlacements(element, placements, ratio, marks, level);
  }

  function drawCenterPlacements(element, placements, ratio, marks, level) {
    const raster = assemblyRaster(element);
    const priority = paintPriorities.get(raster.pixels) ?? new Uint8Array(raster.pixels.length);
    paintPriorities.set(raster.pixels, priority);
    priority.fill(0);
    const path = new Path2D();
    const active = sourceRhombs(false)[0];
    const paint = prepareAssemblyPaint(marks);
    const seams = centerSeamColors ? centerSeamGeometry(level) : null;
    for (const placement of placements) paintCenterPlacement(raster, priority, path, placement, paint, active, level, seams);
    const {context, image} = raster;
    context.putImageData(image, 0, 0);
    if (showCenterFrames) {
      context.save();
      context.strokeStyle = "#7895a5";
      context.lineWidth = ratio;
      context.stroke(path);
      context.restore();
    }
    return {active, path};
  }

  function paintCenterPlacement({pixels, width, height}, priority, path, {unit, originX, originY, phase}, paint, active, level, seams) {
    const screenSample = plainScreenSample(unit), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const d = depth * unit;
    const extent = centerExtent(level) * depth, halfWidth = extent * unit;
    const topOffset = level ? extent : 2 * depth;
    const seamRadius = Math.min(depth / 2, Math.max(.5, .6 / unit));
    const {W, H, val} = field;
    const foldColumns = foldsPassHorizontally(), foldRows = narrowVertical();
    const forcedInks = {zero: screenInk(colorWords[0], false, 0), one: screenInk(colorWords[1], false, 1)};
    const left = Math.max(0, Math.floor(originX - halfWidth));
    const right = Math.min(width, Math.ceil(originX + halfWidth));
    const top = Math.max(0, Math.floor(originY + (level ? d - halfWidth : -d)));
    const bottom = Math.min(height, Math.ceil(originY + (level ? d + halfWidth : 2 * d)));
    const parity = renderedRowParity();
    const endRow = level ? 2 * extent : 3 * depth;
    for (let py = top; py < bottom; py++) {
      let outputY = (py + sampleY - originY) / unit - depth;
      if (phase) outputY = 2 * Math.floor((outputY + topOffset) / 2) + phase[1] + .5 - topOffset;
      if (parity >= 0) {
        const nearest = Math.floor(outputY + topOffset);
        if (nearest < 0 || nearest >= endRow) continue;
        const row = sampleVisibleRow(nearest, 0, endRow, phase ? 1 : unit, parity);
        if (row < 0) continue;
        outputY += row - nearest;
      }
      for (let px = left; px < right; px++) {
        let x = (px + sampleX - originX) / unit, y = outputY;
        if (phase) x = 2 * Math.floor((x + extent) / 2) + phase[0] + .5 - extent;
        const placementX = x, placementY = y;
        if (level) {
          const distance = level % 2 ? Math.abs(x) + Math.abs(y) : Math.max(Math.abs(x), Math.abs(y));
          if (distance > extent) continue;
          // Fold the added part of each level back into the preceding shape.
          let boundary = extent;
          for (let step = level; step > 1; step--) {
            if (step % 2) {
              if (Math.abs(x) > boundary / 2) x = Math.sign(x) * (boundary - Math.abs(x));
              if (Math.abs(y) > boundary / 2) y = Math.sign(y) * (boundary - Math.abs(y));
              boundary /= 2;
            } else if (Math.abs(x) + Math.abs(y) > boundary) {
              const previousX = x;
              x = Math.sign(x) * (boundary - Math.abs(y));
              y = Math.sign(y) * (boundary - Math.abs(previousX));
            }
          }
          if (Math.abs(x) > depth) x = Math.sign(x) * (2 * depth - Math.abs(x));
          if (y > depth) y = 2 * depth - y;
        }
        y += depth;
        let part = "center", u = x, v = y;
        // Map each surrounding triangle back to the central triangle.
        if (y < 0) { part = "top"; v = -y; }
        else if (y > depth && Math.abs(x) <= y - depth) { part = "bottom"; v = 2 * depth - y; }
        else if (x < y - depth) { part = "left"; u = y - depth; v = x + depth; }
        else if (x > depth - y) { part = "right"; u = depth - y; v = depth - x; }
        if (v < 0 || v > depth || Math.abs(u) > depth - v) continue;
        const mode = centerPieces[part], output = py * width + px;
        if (mode === "empty" || mode === "none") continue;
        if (mode === "zero" || mode === "one") {
          pixels[output] = forcedInks[mode];
          continue;
        }
        if ((part === "center") === (mode === "mirror")) u = -u;
        const localRow = Math.min(depth - 1, Math.floor(depth - v));
        const worldRow = active.top + localRow;
        const row = foldRows ? MayatnikEdgeFlow.mapColumn(worldRow, H, !routeWrapY) : worldRow;
        if (row < 0 || row >= H) continue;
        const offset = clamp(Math.round(u), -localRow, localRow);
        let column = active.center + offset;
        if (foldColumns) column = MayatnikEdgeFlow.mapColumn(column, W, !routeWrap);
        if (column < 0 || column >= W) continue;
        const sampleColumn = column;
        let bit = val[row * W + column];
        if (!screenSample && !phase && bit < 0 && unit < 1 && offset && column - Math.sign(offset) >= 0 && column - Math.sign(offset) < W) {
          column -= Math.sign(offset);
          bit = val[row * W + column];
        }
        if (bit < 0) {
          paintEmptyFill(pixels, priority, output, row, sampleColumn - paint.origin, paint.emptyLayers);
          continue;
        }
        if (hiddenCheckerBits && hidesCheckerCell(row, column, bit)) continue;
        const pattern = seams && centerSeamContains(seams, placementX, placementY, seamRadius) ? 2 : undefined;
        paintAssemblyCell(pixels, priority, output, row, column, bit, paint, pattern);
      }
    }
    for (const {part, points} of centerOutlines(level)) {
      if (centerPieces[part] !== "none") {
        traceOutline(path, points.map(([x, y]) => [originX + x * d, originY + (y + 1) * d]));
      }
    }
  }

  function centerAssemblyContains(pointer) {
    if (!pointer || !centerAssemblyPath || selectedAssembly !== "center") return false;
    const rect = assemblyCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height || pointer.x < rect.left || pointer.x >= rect.right ||
        pointer.y < rect.top || pointer.y >= rect.bottom) return false;
    const x = (pointer.x - rect.left) * assemblyCanvas.width / rect.width;
    const y = (pointer.y - rect.top) * assemblyCanvas.height / rect.height;
    return assemblyCanvas.getContext("2d").isPointInPath(centerAssemblyPath, x, y);
  }

  function paintCenterSourceOutline({x, y}, scale, ratio, source) {
    context.save();
    context.setTransform(scale, 0, 0, scale, x, y);
    if (options.square) context.rotate(-Math.PI / 4);
    context.translate(-fieldColumns().origin, 0);
    const path = new Path2D();
    const points = fractalActive() ? fractalPassPolygon(source.center, source.top, depth) : outlinePolygon(source);
    traceOutline(path, points);
    context.lineJoin = "round";
    context.strokeStyle = "#07131e";
    context.lineWidth = 4 * ratio / scale;
    context.stroke(path);
    context.strokeStyle = "#86efff";
    context.lineWidth = 2 * ratio / scale;
    context.stroke(path);
    context.restore();
  }

  function pairSideSources(points) {
    const upper = points.filter(point => point.half === "upper");
    const lower = points.filter(point => point.half === "lower");
    if (!upper.length) return points.map(point => ({upper:point, lower:point}));
    return upper.map((point, index) => ({upper:point, lower:lower[index] ?? point}));
  }

  function sideAssemblySources() {
    if (!field || !branches || !Number.isFinite(frame)) return [];
    const [primary] = pairSideSources(sourceRhombs(false));
    const sources = pairSideSources(sourceRhombs());
    if (sources.length < 2) return sources;
    const distinct = sources.find(({upper, lower}) =>
      upper.center !== primary.upper.center || upper.top !== primary.upper.top ||
      lower.center !== primary.lower.center || lower.top !== primary.lower.top);
    return [primary, distinct ?? sources[1]];
  }

  function sideSourceSpan(first, last) {
    const {W} = field;
    if (!foldsPassHorizontally()) return [[Math.max(0, first), Math.min(W, last + 1)]];
    if (W === 1) return [[0, 1]];
    const stride = routeWrap ? W : W - 1, period = routeWrap ? W : 2 * stride;
    if (last - first + 1 >= period) return [[0, W]];
    const spans = [];
    // Split at wrapping/reflection turns before mapping the ends of each monotone span.
    for (let from = first; from <= last;) {
      const to = Math.min(last, (Math.floor(from / stride) + 1) * stride - 1);
      const a = MayatnikEdgeFlow.mapColumn(from, W, !routeWrap);
      const b = MayatnikEdgeFlow.mapColumn(to, W, !routeWrap);
      spans.push([Math.min(a, b), Math.max(a, b) + 1]);
      from = to + 1;
    }
    return spans;
  }

  function paintSideSourceFrames({x, y}, scale, {upper, lower}, colors) {
    if (!frame || paintScene.packed?.unfold) return;
    const rows = rhombRows(), {H} = field;
    const foldedRows = narrowVertical();
    context.save();
    context.setTransform(scale, 0, 0, scale, x, y);
    if (options.square) context.rotate(-Math.PI / 4);
    context.translate(-fieldColumns().origin, 0);
    context.lineJoin = "miter";
    for (const [index, color] of colors.entries()) {
      const side = index === 0 ? -1 : 1;
      const spansByRow = new Map();
      for (let local = 0; local < rows; local++) {
        const point = local < depth ? upper : lower;
        const worldRow = point.top + local;
        const row = foldedRows ? MayatnikEdgeFlow.mapColumn(worldRow, H, !routeWrapY) : worldRow;
        if (row < 0 || row >= H) continue;
        const radius = Math.min(local, rows - 1 - local);
        const first = point.center + Math.min(0, side * radius);
        const last = point.center + Math.max(0, side * radius);
        const screenRow = paintScene.packed?.slots[row] ?? row;
        if (screenRow<0) continue;
        const spans = spansByRow.get(screenRow) ?? [];
        spans.push(...sideSourceSpan(first, last).filter(([start, end]) => end > start));
        spansByRow.set(screenRow, spans);
      }
      // Union folded rows before tracing their exposed cell edges, without internal grid lines.
      for (const [row, spans] of spansByRow) {
        spans.sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const span of spans) {
          const previous = merged.at(-1);
          if (previous && span[0] <= previous[1]) previous[1] = Math.max(previous[1], span[1]);
          else merged.push([...span]);
        }
        spansByRow.set(row, merged);
      }
      const path = new Path2D();
      function horizontal(start, end, row, neighbours = []) {
        let cursor = start;
        for (const [left, right] of neighbours) {
          if (left > cursor) { path.moveTo(cursor, row); path.lineTo(Math.min(left, end), row); }
          cursor = Math.max(cursor, right);
          if (cursor >= end) return;
        }
        if (cursor < end) { path.moveTo(cursor, row); path.lineTo(end, row); }
      }
      for (const [row, spans] of spansByRow) {
        for (const [start, end] of spans) {
          path.moveTo(start, row); path.lineTo(start, row + 1);
          path.moveTo(end, row); path.lineTo(end, row + 1);
          horizontal(start, end, row, spansByRow.get(row - 1));
          horizontal(start, end, row + 1, spansByRow.get(row + 1));
        }
      }
      context.strokeStyle = "#07131e";
      context.lineWidth = 3 / scale;
      context.stroke(path);
      context.strokeStyle = color;
      context.lineWidth = 1 / scale;
      context.stroke(path);
    }
    context.restore();
  }

  function paintSideAssemblies(ratio, scale, x, y, marks) {
    const paint = prepareAssemblyPaint(marks);
    const rows = rhombRows(), radius = Math.min(depth - 1, Math.floor((rows - 1) / 2));
    const sources = sideAssemblySources();
    let displayRows = rows;
    if (paintScene.packed?.slots && sideAssemblyLayout==="column") {
      paint.sideRows = new Map();
      displayRows = 1;
      const fold = narrowVertical();
      for (const source of sources) {
        const lines=[];
        for (let local=0; local<rows; local++) {
          const world=(local<depth ? source.upper : source.lower).top+local;
          const row=fold ? MayatnikEdgeFlow.mapColumn(world,field.H,!routeWrapY) : world;
          if (row>=0 && row<field.H && paintScene.packed.slots[row]>=0) lines.push(local);
        }
        paint.sideRows.set(source,lines);
        displayRows=Math.max(displayRows,lines.length);
      }
    }
    const editing = sideAssemblyLayout === "free";
    const placement = sideAssemblyLayout !== "column" && !editing ? sideAssemblyPlacement(sources) : null;
    if (sideEditor) {
      const count = sources.length * 2;
      const odd = sideAssemblyStep() % 2 === 1;
      const legend = byId("romb-side-origin");
      for (let i = 0; i < 4; i++) legend.children[i].hidden = i >= count;
      const hint = odd ? "Нечётный шаг · половины отражены по вертикальной оси" : "Чётный шаг · достройки появятся на следующем шаге";
      if (legend.lastElementChild.textContent !== hint) legend.lastElementChild.textContent = hint;
      byId("romb-side-blend").hidden = !editing;
      for (const {button,layout,blend} of sideChoices) {
        const selected = layout ? layout === sideAssemblyLayout : blend === freeSideBlend;
        if (button.getAttribute("aria-pressed") !== String(selected)) button.setAttribute("aria-pressed", String(selected));
        if (button.disabled !== !!liveRecorder?.active) button.disabled = !!liveRecorder?.active;
      }
      if (sideEditorPanel.inert !== !!liveRecorder?.active) sideEditorPanel.inert = !!liveRecorder?.active;
      if (editing && count) {
        // Paint just the viewport. A large N or a distant tile must not allocate a canvas for the whole layout.
        sideEditor.paint({width:2*radius+1, height:rows, ratio, cellSize:scale, count,
          shape:outlinePolygon({center:radius,top:0}),
          draw(element, positions, left, top) {
            const raster = assemblyRaster(element);
            const placement = freeSidePlacement(sources, positions, false);
            paintSideAssemblyPlacement(raster, left, top, scale, paint, placement);
            raster.context.putImageData(raster.image, 0, 0);
          }});
      }
    }
    // Use the selected physical pixel scale, including 1:1; never fit copies to a pane.
    for (const [name, cells] of [["width", placement?.width ?? 2 * radius + 1], ["height", placement?.height ?? displayRows]]) {
      const property = "--romb-side-copy-" + name;
      const value = Math.max(1, Math.ceil(cells * scale)) / ratio + "px";
      if (fieldBoard.style.getPropertyValue(property) !== value) fieldBoard.style.setProperty(property, value);
    }
    if (placement && resizeAssemblyCanvas(assemblyCanvas, ratio)) {
      const raster = assemblyRaster(assemblyCanvas);
      paintSideAssemblyPlacement(raster, 0, 0, scale, paint, placement);
      raster.context.putImageData(raster.image, 0, 0);
    }
    const panels = [[assemblyLeftCanvas, assemblyCanvas], assemblyExtraCanvases];
    const sourceRaster = fieldRaster(x, y, scale, projectedBounds());
    for (const [index, source] of sources.entries()) {
      if (!placement && !editing) {
        for (const [half, element] of panels[index].entries()) {
          if (!element || !resizeAssemblyCanvas(element, ratio)) continue;
          const raster = assemblyRaster(element);
          const side = half === 0 ? -1 : 1;
          paintSideAssemblyPixels(raster, side, scale, radius * scale, 0, paint, source);
          raster.context.putImageData(raster.image, 0, 0);
        }
      }
      paintSideSourceFrames(sourceRaster, scale, source, sideColors.slice(2*index,2*index+2));
    }
  }

  function sidePairs(width, height) {
    return sideLabels.map((_,i) => [(i%2)*(width+24), Math.floor(i/2)*(height+24)]);
  }

  function freeSidePlacement(sources, positions, normalize) {
    const height = rhombRows(), radius = Math.floor((height-1)/2), width = 2*radius+1;
    const points = (positions ?? sidePairs(width,height)).slice(0,2*sources.length);
    if (!points.length) return {width,height,tiles:[]};
    const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
    // The editor has an independent camera. The assembled result starts at its first occupied bounding box.
    const left = normalize ? Math.min(...xs) : 0, top = normalize ? Math.min(...ys) : 0;
    const tiles = points.map(([x,y,flip=0],i) => [
      x-left+radius, y-top, i%2 ? 1 : -1, sources[Math.floor(i/2)],
      {mirrored:!!(flip & 2),turned:false}
    ]);
    return {width:width+Math.max(...xs)-Math.min(...xs), height:height+Math.max(...ys)-Math.min(...ys), tiles, blend:freeSideBlend};
  }

  function sideAssemblyPlacement(sources) {
    if (sideAssemblyLayout === "free") return freeSidePlacement(sources, sideEditor.capture(), true);
    const rows = rhombRows(), radius = Math.floor((rows - 1) / 2);
    // Two shared edges touch when their row and column offsets add up to the tile height.
    const downRight = radius + Number(rows % 2 === 0), right = rows - downRight;
    const downLeft = radius + 1, left = rows - downLeft;
    if (sideAssemblyLayout === "diamond") {
      const [first, second = first] = sources;
      const pieces = [[-1, first], [1, first], [-1, second], [1, second]];
      const slots = [[radius + left, 0], [radius, downLeft],
        [radius + left + right, downRight], [radius + right, downLeft + downRight]];
      const tiles = slots.map((slot, index) => [...slot, ...pieces[sideTileOrder[index]], sideTileTransforms[index]]);
      return {width:2 * radius + 1 + left + right, height:rows + downLeft + downRight, tiles};
    }
    const leansLeft = sideAssemblyLayout === "diagonal-left";
    const pairHeight = rows + downRight;
    const tiles = sources.flatMap((source, index) => {
      const top = index * (pairHeight + 2);
      return [[radius + (leansLeft ? right : 0), top, -1, source],
        [radius + (leansLeft ? 0 : right), top + downRight, 1, source]];
    });
    return {width:2 * radius + 1 + right, height:Math.max(1, sources.length) * (pairHeight + 2) - 2, tiles};
  }

  function paintSideAssemblyPlacement(raster, x, y, scale, paint, {tiles,blend}) {
    let mixed;
    if (blend) {
      raster.coverage ??= new Uint8Array(raster.pixels.length);
      raster.coverage.fill(0);
      mixed = {bits:raster.coverage, mode:blend};
    }
    for (const [center, top, side, source, transform] of tiles) {
      paintSideAssemblyPixels(raster, side, scale, x + center * scale, y + top * scale, paint, source, transform, mixed);
    }
  }

  function sideAssemblyStep() {
    return frame + (cycle?.period || 0) * (cycle?.lap || 0);
  }

  function paintSideAssemblyPixels({pixels, width, height, digits}, side, scale, x, y, paint, sourcePair, transform, mixed) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    if (!sourcePair || sideAssemblyStep() % 2 !== 1) return;
    const {upper, lower} = sourcePair;
    // Each tile is already symmetric left to right, so only the vertical flip changes its samples.
    const reverseRows = transform && transform.mirrored !== transform.turned;
    const rows = rhombRows(), {W, H, val} = field;
    const emptyMatches = !renderingPhaseSource && activeWaveBlock ? sequenceSearch?.emptyMarks(field, paintFrame()) : null;
    const {origin} = paint;
    const sideInks = (renderingPhaseSource ? null : sideBitPalettes[side < 0 ? 0 : 1])?.map(tone => {
      const [red, green, blue] = window.MayatnikFillPalette.rgb(tone);
      return (0xff000000 | (blue << 16) | (green << 8) | red) >>> 0;
    });
    const invert = Number(strobeRendering && strobeBits);
    const foldColumns = foldsPassHorizontally(), foldRows = narrowVertical();
    const glyphPixel = digits ? Math.floor(scale / 7) : 0;
    const priority = paintPriorities.get(pixels) ?? new Uint8Array(pixels.length);
    paintPriorities.set(pixels, priority);
    priority.fill(0);
    const left = Math.max(0, Math.floor(x - (depth - 1) * scale));
    const right = Math.min(width, Math.ceil(x + depth * scale));
    const top = Math.max(0, Math.floor(y));
    const bottom = Math.min(height, Math.ceil(y + rows * scale));
    const parity = renderedRowParity();
    const lines = paint.sideRows?.get(sourcePair);
    for (let py = top; py < bottom; py++) {
      const nearest = Math.floor((py + sampleY - y) / scale);
      if (nearest < 0 || nearest >= rows) continue;
      const localRow = lines ? lines[nearest] ?? -1 : sampleVisibleRow(nearest, 0, rows, scale, parity);
      if (localRow < 0) continue;
      const sourceRow = reverseRows ? rows - 1 - localRow : localRow;
      const point = sourceRow < depth ? upper : lower;
      const radius = Math.min(localRow, rows - 1 - localRow);
      const worldRow = point.top + sourceRow;
      const row = foldRows ? MayatnikEdgeFlow.mapColumn(worldRow, H, !routeWrapY) : worldRow;
      if (row < 0 || row >= H) continue;
      for (let px = left; px < right; px++) {
        const offset = Math.floor((px + sampleX - x) / scale), distance = Math.abs(offset);
        if (distance > radius) continue;
        const source = point.center + side * distance;
        let column = foldColumns ? MayatnikEdgeFlow.mapColumn(source, W, !routeWrap) : source;
        if (column < 0 || column >= W) continue;
        const sampleColumn = column;
        let cell = row * W + column;
        const index = py * width + px;
        if (val[cell] < 0 && emptyMatches?.has(cell)) {
          if (mixed?.bits[index]) continue;
          paintMatchedZero(pixels, priority, index, cell);
          continue;
        }
        if (!screenSample && val[cell] < 0 && scale < 1 && distance > 0) {
          const neighbour = foldColumns ? MayatnikEdgeFlow.mapColumn(source - side, W, !routeWrap) : source - side;
          if (neighbour >= 0 && neighbour < W) {
            column = neighbour;
            cell = row * W + column;
          }
        }
        let bit = val[cell];
        if (bit < 0) {
          if (mixed?.bits[index]) continue;
          if (emptyMatches?.has(cell)) paintMatchedZero(pixels, priority, index, cell);
          else paintEmptyFill(pixels, priority, index, row, sampleColumn - origin, paint.emptyLayers, sideInks);
          continue;
        }
        if (hiddenCheckerBits && hidesCheckerCell(row, column, bit)) continue;
        if (mixed) {
          // Empty cells contribute nothing. Keep the raw reduction so XNOR inverts once for 2–4 layers.
          const previous = mixed.bits[index];
          const reduced = !previous ? bit : mixed.mode === "and" ? (previous-1) & bit : (previous-1) ^ bit;
          mixed.bits[index] = reduced + 1;
          bit = reduced ^ Number(previous && mixed.mode === "xnor");
          pixels[index] = 0;
          if (paintBitTarget?.output === pixels) paintBitTarget.bits[index] = bit;
        }
        if (mixed && bit !== val[cell]) pixels[index] = screenInk(colorWords[bit], false, bit);
        else if (sideInks && !sequenceSearch?.has(field, frame, cell)) pixels[index] = sideInks[bit ^ invert];
        else paintAssemblyCell(pixels, priority, index, row, column, bit, paint);
        if (glyphPixel) paintWaveDigitPixel(pixels, index, px, py, x + (offset + .5) * scale,
          y + (localRow + .5) * scale, glyphPixel, bit);
      }
    }
  }

  function paintSideAssemblyGrid(raster, x, y, scale, paint) {
    const sources = sideAssemblySources();
    if (sideAssemblyLayout !== "column") {
      paintSideAssemblyPlacement(raster, x, y, scale, paint, sideAssemblyPlacement(sources));
      return;
    }
    for (const [index, source] of sources.entries()) {
      const top = y + index * (rhombRows() + 2) * scale;
      paintSideAssemblyPixels(raster, -1, scale, x + (depth - 1) * scale, top, paint, source);
      paintSideAssemblyPixels(raster, 1, scale, x + 3 * depth * scale, top, paint, source);
    }
  }

  function paintIsolatedAssembly(element, mode, {x, y, scale}, ratio, marks) {
    if (mode === "four") {
      paintFourPendulums(element, {x, y, scale}, ratio, false);
    } else if (mode === "center") {
      const level = centerExtended ? centerLevel : 0;
      if (centerCorners) drawCenterComposition(element, scale, x, y, ratio, marks, level);
      else {
        const radius = centerExtent(level) * depth;
        drawCenterAssembly(element, scale, x + radius * scale, y + (radius - (level ? depth : 0)) * scale,
          ratio, marks, level);
      }
    } else {
      const raster = assemblyRaster(element);
      const paint = prepareAssemblyPaint(marks);
      paintSideAssemblyGrid(raster, x, y, scale, paint);
      raster.context.putImageData(raster.image, 0, 0);
    }
  }

  function paintFourPendulums(element, geometry, ratio, separated) {
    const raster = assemblyRaster(element);
    const palette = [screenInk(colorWords[0], false, 0), screenInk(colorWords[1], false, 1)];
    const sample = plainScreenSample(geometry.scale), parity = renderedRowParity();
    const sampledGeometry = sample ? {...geometry, x:geometry.x + .5 - sample.x, y:geometry.y + .5 - sample.y} : geometry;
    fourPendulums.paint(raster.pixels, field, {...sampledGeometry, width:raster.width, height:raster.height},
      palette, separated, sample ? -1 : parity, hiddenCheckerBits ? hidesCheckerCell : null);
    if (sample && parity >= 0) for (let py = 0; py < raster.height; py++) {
      if ((Math.floor((py + sample.y - geometry.y) / geometry.scale) & 1) !== parity)
        raster.pixels.fill(0, py * raster.width, (py + 1) * raster.width);
    }
    raster.context.putImageData(raster.image, 0, 0);
    if (showFourFrames) fourPendulums.outline(raster.context, field, geometry, ratio, separated,
      (context, points, closed = true) => strokeVertexOutline(context, points, ratio, closed));
  }

  function paintFourPendulumsPreview(ratio, scale) {
    if (!resizeAssemblyCanvas(assemblyCanvas, ratio)) return;
    const {width, height} = assemblyCanvas;
    const {right: span} = fourPendulums.bounds(field, false);
    const displayScale = Math.min(scale, width / span, height / span);
    const x = Math.round((width - span * displayScale) / 2);
    const y = Math.round((height - span * displayScale) / 2);
    paintFourPendulums(assemblyCanvas, {x, y, scale: displayScale}, ratio, false);
  }

  function currentWaveUnfoldLayout() {
    return Object.keys(waveUnfoldPresets).find(layout =>
      waveUnfoldPresets[layout].every((place, index) => waveUnfoldPlaces[index] === place)) ?? "custom";
  }

  function waveUnfoldEffectSettings(effect) {
    return {mirrored:effect?.mirrored === true, turned:effect?.turned === true, xor:effect?.xor === true};
  }

  function waveUnfoldSettings() {
    if (waveUnfoldCopies) {
      const settings = {direction:waveUnfoldCopies, ...waveUnfoldEffects[waveUnfoldCopies === "up" ? 1 : 0]};
      return new Map([1, 2, 3, 4].map(id => [id, settings]));
    }
    const settings = new Map();
    if (showWaveUnfold) settings.set("down", {direction:"down", ...waveUnfoldEffects[0]});
    if (showWaveUnfoldUp) settings.set("up", {direction:"up", ...waveUnfoldEffects[1]});
    for (const piece of extraWaveUnfolds) settings.set(piece.id, piece);
    return settings;
  }

  function orderedWaveUnfolds(settings) {
    const order = new Set(waveUnfoldCopies ? [] : waveUnfoldOrder.filter(key => settings.has(key)));
    for (const key of settings.keys()) order.add(key);
    return [...order];
  }

  function syncWaveFieldEditor() {
    if (!waveEditor) return;
    const settings = waveUnfoldSettings();
    const selected = settings.get(selectedWaveUnfold?.key);
    const panel = waveEditor.querySelector("[data-wave-field-selection]");
    panel.hidden = !selected;
    if (!selected) return;
    const caption = typeof selectedWaveUnfold.key === "number"
      ? `Копия ${selectedWaveUnfold.key}` : selected.direction === "up" ? "Верхнее впрямление" : "Нижнее впрямление";
    const label = panel.querySelector("output");
    const text = waveSwapPending ? "Выберите второе впрямление" : caption;
    if (label.textContent !== text) label.textContent = text;
    panel.querySelector("[data-wave-field-directions]").hidden = typeof selectedWaveUnfold.key !== "number";
    for (const button of panel.querySelectorAll("[data-wave-field-direction]")) {
      button.setAttribute("aria-pressed", String(button.dataset.waveFieldDirection === selected.direction));
    }
    for (const button of panel.querySelectorAll("[data-wave-field-effect]")) {
      button.setAttribute("aria-pressed", String(selected[button.dataset.waveFieldEffect]));
    }
    const swap = panel.querySelector("[data-wave-field-swap]");
    swap.disabled = settings.size < 2;
    swap.setAttribute("aria-pressed", String(waveSwapPending));
  }

  function waveUnfoldsSideways() {
    return Boolean(waveUnfoldCopies) || extraWaveUnfolds.length > 1 ||
      (showWaveUnfold && ["left", "right"].includes(waveUnfoldPlaces[0])) ||
      (showWaveUnfoldUp && ["left", "right"].includes(waveUnfoldPlaces[1]));
  }

  function syncWaveUnfoldButtons() {
    const active = root.hasAttribute("data-romb-wave");
    waveOriginalButton?.setAttribute("aria-pressed", String(active && showWaveOriginal));
    syncWaveFoldColumnsButton();
    for (const button of waveUnfoldModeButtons) {
      const direction = button.dataset.waveUnfoldMode;
      const visible = waveUnfoldCopies ? waveUnfoldCopies === direction : direction === "up" ? showWaveUnfoldUp : showWaveUnfold;
      button.setAttribute("aria-pressed", String(active && visible));
    }
    waveUnfoldSections.forEach((section, index) => {
      waveUnfoldPlaceInputs[index].value = waveUnfoldPlaces[index];
      for (const button of section.querySelectorAll("[data-wave-unfold-effect]")) {
        button.setAttribute("aria-pressed", String(active && waveUnfoldEffects[index][button.dataset.waveUnfoldEffect]));
      }
    });
  }

  // Cut one pair of world columns around the common axis after all blocks
  // and copies have been placed. Code retains its complete source fields.
  function foldWaveLayout(layout) {
    const {bounds, items} = layout, width = bounds.right - bounds.left;
    const pairs = draftTwo ? Math.min(waveColumnFolds, Math.floor(width / 2)) : 0;
    if (!pairs) return layout;
    const half = Math.floor(width / 2), flank = half - pairs, axis = width % 2;
    const strips = [];
    if (flank) strips.push({source:0, left:0, width:flank});
    if (axis) strips.push({source:half, left:flank, width:1});
    if (flank) strips.push({source:width - flank, left:flank + axis, width:flank});
    const foldedBounds = {...bounds, left:bounds.left + pairs, right:bounds.right - pairs};
    // Fully removed even-width constructions still have a valid empty canvas.
    const canvasWidth = Math.max(1, width - pairs * 2);
    const foldedItems = items.map(item => {
      const parts = item.parts.map(part => {
        const partLeft = item.left - item.bounds.left + part.left, retained = [];
        for (const strip of strips) {
          const from = Math.max(partLeft, bounds.left + strip.source);
          const to = Math.min(partLeft + part.width, bounds.left + strip.source + strip.width);
          if (from >= to) continue;
          retained.push({source:from - partLeft,
            left:strip.left + from - bounds.left - strip.source, width:to - from});
        }
        const left = retained[0]?.left ?? 0;
        const partWidth = retained.length ? retained.at(-1).left + retained.at(-1).width - left : 0;
        return {...part, left, width:partWidth,
          bounds:{...part.bounds, right:part.bounds.left + partWidth},
          foldColumns:{bounds:part.bounds, width:part.width, pairs,
            strips:retained.map(strip => ({...strip, left:strip.left - left}))}};
      });
      return {...item, left:foldedBounds.left, width:canvasWidth, parts,
        bounds:{...item.bounds, left:0, right:canvasWidth}};
    });
    return {items:foldedItems, bounds:{...foldedBounds, right:foldedBounds.left + canvasWidth},
      foldColumns:{width, pairs}};
  }

  function wavePartStrips(part) {
    return part.foldColumns?.strips ?? [{source:0, left:0, width:part.width}];
  }

  function foldedWaveColumn(part, column) {
    if (!part?.foldColumns) return column;
    const {bounds, strips} = part.foldColumns;
    const offset = column - bounds.left;
    for (const strip of strips) {
      if (offset >= strip.source && offset < strip.source + strip.width)
        return part.bounds.left + strip.left + offset - strip.source;
    }
    // A hidden hit has no visible cell; center the fold seam without changing it.
    return part.bounds.left + part.width / 2;
  }

  function unfoldedWaveColumn(part, column) {
    if (!part?.foldColumns) return column;
    const {bounds, strips} = part.foldColumns;
    const offset = column - part.bounds.left;
    if (!strips.length) return bounds.left + part.foldColumns.width / 2;
    const strip = strips.find(item => offset < item.left + item.width) ?? strips.at(-1);
    return bounds.left + strip.source + offset - strip.left;
  }

  function waveColumnFoldLimit(layout) {
    if (!fieldWave?.values) return 0;
    layout ??= waveFieldLayout();
    return Math.floor((layout.foldColumns?.width ?? layout.bounds.right - layout.bounds.left) / 2);
  }

  function syncWaveFoldColumnsButton(layout) {
    if (!waveFoldColumnsButton) return;
    const limit = waveColumnFoldLimit(layout), restore = waveColumnFolds > 0 && waveColumnFolds >= limit;
    const label = restore ? "Вернуть столбцы" : "Свёртка";
    const caption = waveFoldColumnsButton.querySelector(".gz-nm");
    if (caption && caption.textContent !== label) caption.textContent = label;
    waveFoldColumnsButton.setAttribute("aria-label", label);
    waveFoldColumnsButton.disabled = !fieldWave?.values || (!limit && !waveColumnFolds);
    const action = restore ? "Вернуть все скрытые столбцы: симметричные пары исчерпаны."
      : "Убрать два симметричных центральных вертикальных столбца на общей оси всего построения Аниматрицы; все блоки и копии сдвигаются вместе. Осевой столбец нечётной ширины сохраняется.";
    waveFoldColumnsButton.title = `${action} Свёрток: ${formatter.format(waveColumnFolds)}. Shift + нажатие — вернуть все столбцы.`;
  }

  function waveBlockParts(block, full, pass) {
    return withWaveBlock(block, pass, () => {
      const {W, H} = block.source, {start, end, origin:columnOrigin} = fieldColumns(W), origin = fieldRowOrigin(H);
      const first = full ? -origin : Math.min(H - 1, block.firstRow) - origin;
      const last = full ? H - origin : Math.max(first + origin + 1, block.endRow) - origin;
      const sourceBounds = projectBox(start, end, last, options.square, first);
      const part = (kind, raw, extra = {}) => {
        const bounds = {left:Math.floor(raw.left), top:Math.floor(raw.top),
          right:Math.ceil(raw.right), bottom:Math.ceil(raw.bottom)};
        return {kind, bounds, width:bounds.right - bounds.left, height:bounds.bottom - bounds.top, ...extra};
      };
      const source = part('source', sourceBounds);
      let parts;
      if (!showWaveOriginal) parts = [];
      else if (rhombCopiesActive()) parts = [part('copies', rhombCopyBounds())];
      else if (selectedAssembly === 'four') {
        parts = [part('four', fourPendulums.bounds(field, !showAssemblyOnly), {separated:!showAssemblyOnly})];
        if (!showAssemblyOnly) parts.push(part('four', fourPendulums.bounds(field, false), {separated:false}));
      } else if (selectedAssembly === 'center') {
        parts = showAssemblyOnly ? [] : [source];
        parts.push(part('center', assemblyResultBounds('center')));
      } else if (selectedAssembly === 'sides') {
        const sideBounds = {left:0, top:0, right:2 * depth - 1, bottom:rhombRows()};
        parts = showAssemblyOnly ? [] : [source];
        if (showAssemblyOnly || sideAssemblyLayout !== "column") parts.push(part('sides', assemblyResultBounds('sides')));
        else parts.push(...sideAssemblySources().flatMap((_, sourceIndex) => [-1, 1].map(side =>
          part('side', sideBounds, {side, sourceIndex}))));
      } else {
        parts = [source];
        if (combineMode.value !== 'off') parts.push(part('coin', coinBounds()));
      }
      const assemblyGap = 8;
      const makeUnfold = (unfoldKey, settings, bottom) => part('unfold',
        {left:-columnOrigin, top:0, right:W - columnOrigin, bottom},
        {upward:settings.direction === "up", effects:settings, unfoldKey});
      const unfoldSettings = waveUnfoldSettings();
      if (waveUnfoldCopies) {
        const {unfoldHeight} = wavePartBitSizes(block, pass);
        const tile = makeUnfold(1, unfoldSettings.get(1), Math.max(1, unfoldHeight));
        const width = Math.max(tile.width * 2, ...parts.map(item => item.width));
        let top = 0;
        for (const item of parts) {
          item.left = Math.floor((width - item.width) / 2);
          item.top = top;
          top += item.height + assemblyGap;
        }
        const left = Math.floor((width - tile.width * 2) / 2);
        for (let copy = 0; copy < 4; copy++) {
          parts.push({...tile, unfoldKey:copy + 1, left:left + (copy % 2) * tile.width,
            top:top + Math.floor(copy / 2) * tile.height, clipSideways:true});
        }
        return {parts, bounds:{left:0, top:0, right:width, bottom:top + 2 * tile.height}};
      }

      const unfolds = {}, extras = [];
      const order = orderedWaveUnfolds(unfoldSettings);
      [...unfoldSettings.keys()].forEach((slot, index) => {
        const key = order[index], settings = unfoldSettings.get(key);
        if (typeof slot === "number") {
          const {unfoldHeight} = wavePartBitSizes(block, pass);
          extras.push(makeUnfold(key, settings, Math.max(1, unfoldHeight)));
        } else if (block.firstRow < block.endRow) {
          const height = settings.direction === "up" ? block.endRow - block.firstRow : last - first;
          unfolds[waveUnfoldPlaces[slot === "up" ? 1 : 0]] = makeUnfold(key, settings, height);
        }
      });
      const {top:above, bottom:below, left, right} = unfolds;
      if (!above && !below && !left && !right && !extras.length && parts.length <= 1) {
        if (!parts.length) return {parts, bounds:source.bounds};
        parts[0].left = parts[0].bounds.left; parts[0].top = parts[0].bounds.top;
        return {parts, bounds:parts[0].bounds};
      }

      const width = Math.max(above?.width ?? 0, below?.width ?? 0, ...parts.map(item => item.width));
      const inset = left ? left.width : 0;
      const center = item => inset + Math.floor((width - item.width) / 2);
      let coreHeight = parts.length ? -assemblyGap : 0;
      for (const item of parts) {
        item.left = center(item);
        item.top = coreHeight + assemblyGap;
        coreHeight = item.top + item.height;
        item.clipSideways = !!(left || right);
      }
      if (above) {
        above.left = center(above);
        above.top = -above.height;
        parts.unshift(above);
      }
      if (below) {
        below.left = center(below);
        below.top = coreHeight;
        parts.push(below);
      }
      if (left) {
        left.left = 0;
        left.top = Math.floor((coreHeight - left.height) / 2);
        parts.push(left);
      }
      if (right) {
        right.left = inset + width;
        right.top = Math.floor((coreHeight - right.height) / 2);
        parts.push(right);
      }
      const top = parts.length ? Math.min(...parts.map(item => item.top)) : 0;
      const bottom = parts.length ? Math.max(...parts.map(item => item.top + item.height)) - top : 0;
      const coreWidth = inset + width + (right?.width ?? 0);
      const columns = Math.min(2, extras.length);
      const extraWidth = columns * (extras[0]?.width ?? 0);
      const totalWidth = Math.max(coreWidth, extraWidth), centerCore = Math.floor((totalWidth - coreWidth) / 2);
      for (const item of parts) {
        item.left += centerCore;
        item.top -= top;
      }
      const extraHeight = extras[0]?.height ?? 0, centerExtras = Math.floor((totalWidth - extraWidth) / 2);
      extras.forEach((item, index) => {
        const column = index % columns, row = Math.floor(index / columns);
        item.left = centerExtras + column * item.width;
        item.top = bottom + row * extraHeight;
        item.clipSideways = true;
        parts.push(item);
      });
      return {parts, bounds:{left:0, top:0, right:totalWidth,
        bottom:bottom + (columns ? Math.ceil(extras.length / columns) * extraHeight : 0)}};
    });
  }

  function waveSourcePlacement(item) {
    const source = item.parts?.find(part => part.kind === 'source');
    return source ? {bounds:source.bounds, left:item.left - item.bounds.left + source.left,
      top:item.top - item.bounds.top + source.top, width:source.width, height:source.height,
      part:source, foldColumns:source.foldColumns} : null;
  }

  function firstColumnRows(block) {
    const {W, val} = block.source;
    const rows = new Int32Array(W).fill(-1);
    for (let row = block.firstRow, remaining = W; row < block.endRow && remaining; row++) {
      for (let col = 0, offset = row * W; col < W; col++) {
        if (rows[col] < 0 && val[offset + col] >= 0) {
          rows[col] = row;
          remaining--;
        }
      }
    }
    return rows;
  }

  function waveTopRows(block, pass) {
    const cached = waveColumnTops.get(block.source);
    if (cached?.pass === pass) return cached.rows;
    const rows = firstColumnRows(block);
    waveColumnTops.set(block.source, {pass, rows});
    return rows;
  }

  function wavePartBitSizes(block, pass) {
    const rows = waveTopRows(block, pass);
    const datum = waveColumnTops.get(block.source);
    if (datum.sizes) return datum.sizes;
    const left = rows.findIndex(row => row >= 0);
    if (left < 0) return datum.sizes = {width:0, sourceHeight:0, unfoldHeight:0};
    const right = rows.findLastIndex(row => row >= 0), {W, val} = block.source;
    let unfoldHeight = 0;
    for (let column = left; column <= right; column++) {
      const first = rows[column];
      if (first < 0) continue;
      // Once a longer column is known, earlier rows in this column cannot increase the height.
      for (let row = block.endRow - 1; row >= first + unfoldHeight; row--) {
        if (val[row * W + column] < 0) continue;
        unfoldHeight = row - first + 1;
        break;
      }
    }
    return datum.sizes = {width:right - left + 1, sourceHeight:block.endRow - block.firstRow, unfoldHeight};
  }

  function unfoldLayout(block, tops, sourceHeight, upward, {mirrored, turned, xor}) {
    return {block, tops, sourceHeight, reverseColumns:mirrored !== turned, reverseRows:upward !== turned, xor};
  }

  function paintWaveUnfold(block, pass, {x, y, scale, width, height, bounds}, marks, pixels, digits, part) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const {W, val} = block.source;
    const {tops, sourceHeight, reverseColumns, reverseRows, xor} = part.unfold ??
      unfoldLayout(block, waveTopRows(block, pass), bounds.bottom, part.upward, part.effects);
    const originX = x + bounds.left * scale;
    const left = Math.max(0, Math.ceil(originX - sampleX));
    const right = Math.min(width, Math.ceil(originX + W * scale - sampleX));
    if (left >= right) return;
    const difference = !renderingPhaseSource && screenDifference?.field === field ? screenDifference : null;
    const paint = difference ? null : prepareAssemblyPaint(marks, !!part.unfold);
    const priority = difference ? null : new Uint8Array(pixels.length);
    const glyphPixel = digits ? Math.floor(scale / 7) : 0;
    const columns = Int32Array.from({length:right - left}, (_, index) =>
      clamp(Math.floor((left + index + sampleX - originX) / scale), 0, W - 1));
    const top = Math.max(0, Math.ceil(y - sampleY));
    const parity = renderedRowParity();
    for (let py = top; py < height; py++) {
      const nearest = Math.floor((py + sampleY - y) / scale);
      if (nearest < 0 || nearest >= bounds.bottom) continue;
      const displayedRow = part.rowMap ? part.rowMap[nearest] : sampleVisibleRow(nearest, 0, bounds.bottom, scale, parity);
      if (displayedRow == null || displayedRow < 0) continue;
      const offset = reverseRows ? sourceHeight - 1 - displayedRow : displayedRow;
      const referenceOffset = (block.firstRow + displayedRow) * W;
      for (let px = left; px < right; px++) {
        const displayedColumn = columns[px - left];
        const column = reverseColumns ? W - 1 - displayedColumn : displayedColumn;
        const first = tops[column];
        const row = first + offset;
        if (first < 0 || row >= block.endRow) continue;
        const sample = val[row * W + column];
        if (sample < 0) {
          if (paint?.emptyLayers) paintEmptyFill(pixels, priority, py * width + px, row, column - paint.origin, paint.emptyLayers);
          continue;
        }
        if (hiddenCheckerBits && hidesCheckerCell(row, column, sample)) continue;
        const referenceCell = referenceOffset + displayedColumn;
        const bit = sample ^ Number(xor && val[referenceCell] === 1);
        const index = py * width + px;
        if (difference) {
          const beforeXor = Number(xor && difference.bits[referenceCell] === 1);
          paintDifferenceCell(pixels, index, row, column, bit, difference, beforeXor);
        } else paintAssemblyCell(pixels, priority, index, row, column, bit, paint);
        if (!part.unfold && !pixels[index]) pixels[index] = screenInk(colorWords[bit], false, bit);
        if (glyphPixel) paintWaveDigitPixel(pixels, index, px, py, originX + (displayedColumn + .5) * scale,
          y + (displayedRow + .5) * scale, glyphPixel, bit);
      }
    }
  }

  function paintWaveBlockPixels(block, pass, parts, geometry, output, samples, ratio = 1, nativeCells = false, screenTop) {
    const screenSample = plainScreenSample(geometry.scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const {width:stride, height, x, y, scale} = geometry;
    let scratch = screenTop === undefined ? null : wavePartScratch;
    const digits = !nativeCells && showBitDigits && scale >= digitMinScale && !onlyContourCells();
    withWaveBlock(block, pass, () => {
      renderRhombs = sourceRhombs();
      const marks = livePatternMarks();
      for (const part of parts) {
        if (!part.width || !part.height) continue;
        const nativeBounds = part.foldColumns?.bounds ?? part.bounds;
        const top = Math.max(0, Math.ceil(y + part.top * scale - sampleY));
        const bottom = Math.min(height, Math.ceil(y + (part.top + part.height) * scale - sampleY));
        if (bottom <= top) continue;
        const partX = x + part.left * scale;
        for (const strip of wavePartStrips(part)) {
          const clip = part.clipSideways || !!part.foldColumns;
          const left = clip ? Math.max(0, Math.ceil(partX + strip.left * scale - sampleX)) : 0;
          const right = clip ? Math.min(stride, Math.ceil(partX + (strip.left + strip.width) * scale - sampleX)) : stride;
          if (right <= left) continue;
          const width = right - left, h = bottom - top;
          const outputRows = output.subarray(top * stride, bottom * stride);
          const clipped = width !== stride;
          let pixels = outputRows;
          if (clipped) {
            // Painters that clear whole rows must stay within the center column.
            if (!scratch || scratch.length < width * h) {
              scratch = new Uint32Array(width * h);
              if (screenTop !== undefined) wavePartScratch = scratch;
            }
            pixels = scratch.subarray(0, width * h);
            pixels.fill(0);
          }
          const gx = partX + (strip.left - strip.source - nativeBounds.left) * scale - left;
          const gy = y + (part.top - nativeBounds.top) * scale - top;
          const local = {width, height:h, x:gx, y:gy, scale, bounds:nativeBounds};
          if (part.kind === 'unfold') paintWaveUnfold(block, pass, local, marks, pixels, digits, part);
          else if (part.kind === 'copies') paintRhombCopies(local, marks, pixels);
          else if (part.kind === 'coin') paintCoinBits(pixels, width, h, gx, gy, scale, nativeBounds);
          else if (part.kind === 'side' || part.kind === 'sides') {
            const paint = prepareAssemblyPaint(marks), raster = {pixels, width, height:h, digits};
            if (part.kind === 'side') {
              const source = sideAssemblySources()[part.sourceIndex];
              paintSideAssemblyPixels(raster, part.side, scale, gx + (depth - 1) * scale, gy, paint, source);
            } else paintSideAssemblyGrid(raster, gx, gy, scale, paint);
          } else if (part.kind === 'center' || part.kind === 'four') {
            if (!frame) continue;
            const target = waveCompositionCanvas ??= document.createElement('canvas');
            if (target.width !== width) target.width = width;
            if (target.height !== h) target.height = h;
            if (part.kind === 'four') paintFourPendulums(target, local, ratio, part.separated);
            else paintIsolatedAssembly(target, 'center', local, ratio, marks);
            const bytes = target.getContext('2d').getImageData(0, 0, width, h).data;
            pixels.set(new Uint32Array(bytes.buffer, bytes.byteOffset, pixels.length));
          } else {
            const raster = fieldRaster(gx, gy, scale, nativeBounds);
            paintFieldColors(raster, scale, width, h, marks, pixels, samples);
            paintScopedStrobe(raster, gx, gy, scale, width, h, marks, pixels);
            if (!nativeCells && !onlyContourCells() && (showBitDigits || showBitCenters) && scale >= digitMinScale) {
              paintFieldBitMarks(raster, scale, {width, height:h, focusMask:holeFocusMasks.get(pixels),
                data:new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength)});
            }
            if (!nativeCells && options.cornerPhases && !selectedAssembly) {
              const boxes = composeCornerPhases(pixels, local, marks);
              if (loupeViewport && screenTop !== undefined) {
                loupeViewport.phaseBoxes ??= [];
                for (const box of boxes) if (box.width && box.height) loupeViewport.phaseBoxes.push({...box, x:left + box.x, y:screenTop + top + box.y});
              }
            }
          }
          if (clipped) for (let row = 0; row < h; row++) {
            outputRows.set(pixels.subarray(row * width, (row + 1) * width), row * stride + left);
          }
        }
      }
    });
  }

  function waveFieldLayout(blocks = fieldWave.displayBlocks, full = false, pass = fieldWave.pass) {
    let bottom = 0, widest = 1;
    const single = blocks.length === 1;
    const items = blocks.map(block => {
      const {parts, bounds} = waveBlockParts(block, single || full, pass);
      const width = bounds.right - bounds.left, height = bounds.bottom - bounds.top;
      const item = {block, parts, bounds, top:bottom, width, height};
      bottom += height + 8;
      widest = Math.max(widest, width);
      return item;
    });
    if (single) {
      const item = items[0];
      item.left = item.bounds.left; item.top = item.bounds.top;
      return foldWaveLayout({items, bounds:item.bounds});
    }
    for (const item of items) item.left = Math.floor((widest - item.width) / 2);
    return foldWaveLayout({items, bounds:{left:0, top:0, right:widest, bottom:Math.max(1, bottom - 8)}});
  }

  function withWaveBlock(block, pass, action) {
    const previous = activeWaveBlock, difference = screenDifference, paintSource = wavePaintSource, paintPass = wavePaintPass;
    const job = {run:{...block.run, field:block.source, firstPaintedRow:block.firstRow,
      endPaintedRow:block.endRow, apexWave:block.apex}};
    try {
      activeWaveBlock = block;
      wavePaintSource = block.source; wavePaintPass = pass; patternMarks = null;
      screenDifference = showFrameDifference && pass > 0 && block.differenceBits
        ? {field:block.source, at:pass, bits:block.differenceBits, width:block.source.W, height:block.source.H, dx:0, dy:0} : null;
      return withGifRun(job, action);
    } finally { activeWaveBlock = previous; screenDifference = difference; wavePaintSource = paintSource; wavePaintPass = paintPass; patternMarks = null; }
  }

  function updateWavePhasePreviews(items, factor) {
    if (!phasePreviews || !items.length) return;
    const index = clamp(fieldWave.sourceControl ?? 0, 0, items.length - 1);
    const pass = fieldWave.pass;
    const sample = withWaveBlock(items[index].block, pass, () => phaseSampleWindow(factor));
    const scratch = {};
    function sourceFor(block, frameKey) {
      return {frame:block.run.frame, frameKey, getImage(id) {
        return withWaveBlock(block, pass, () => {
          const previous = strobeRendering;
          try {
            strobeRendering = strobeActive() && strobe.inverted;
            return previewTile(sample, id, scratch);
          } finally { strobeRendering = previous; }
        });
      }, freeze() {
        return sourceFor({...block, source:copyPhaseSource(block.source),
          differenceBits:block.differenceBits?.slice()}, frameKey);
      }};
    }
    function series(start, exporting) {
      let cursor = start;
      const revision = fieldWave.revision;
      function current() {
        if (exporting && (fieldWave.pass !== pass || fieldWave.revision !== revision)) {
          throw Error("Аниматрица изменилась. Остановите её и повторите сохранение.");
        }
        return sourceFor(items[cursor].block, cursor + 1);
      }
      return {current, next() { return ++cursor < items.length ? current() : null; }};
    }
    const source = sourceFor(items[index].block, index + 1), manual = halfPhaseLayout === "manual";
    phasePreviews.update({...source, orderScope:"wave", layout:["wave", halfPhaseLayout, factor, index, items.length].join("/"),
      key:[pass, fieldWave.revision].join("/"),
      paintKey:[statisticsPaintRevision, colorKey, strobeRendering, holeColorFocus].join("/"),
      manual, window:sample, moving:fieldWave.moving, order:manual ? manualPhaseOrder(factor) : nestedPhaseOrder(factor),
      minFrame:1, maxFrame:items.length, range:[1,items.length], rangeKind:"Блоки Аниматрицы для GIF",
      openSequence:() => series(index, false), openRange:(_, first) => series(first - 1, true)});
    focusGifOrder();
  }

  function paintWavePhases(items, ratio) {
    const holder = byId("romb-wave-phase-list");
    const multiple = items.length > 0;
    holder.hidden = !multiple;
    phaseList.hidden = multiple || halfPhaseLayout === "free";
    if (!multiple) return false;
    const free = halfPhaseLayout === "free", manual = halfPhaseLayout === "manual";
    if (free) freePhasePanel.hidden = true;
    const factor = free ? 2 : Math.max(2, samplePhaseFactor), total = factor * factor;
    if (phaseFactor !== factor) sampleTiles(factor, 1, 1, ratio, false);
    const page = clamp(Math.round(phasePage.valueAsNumber) || 1, 1, Math.ceil(total / 64));
    const first = (page - 1) * 64, count = Math.min(64, total - first);
    const positions = manual && manualPhasePositions(factor);
    if (scrollToHalfPhases) {
      scrollToHalfPhases = false;
      const focus = halfPhaseFocus;
      requestAnimationFrame(() => {
        if (!fieldWave?.values || !multiplePhaseView()) return;
        if (!focus) {
          halfPhaseLayoutPicker.scrollIntoView({block:"start", inline:"nearest"});
          return;
        }
        const card = wavePhaseCards[focus?.block];
        const target = free ? card?.freePanel : card?.canvases[focus?.index - first]?.figure;
        (target ?? card?.section ?? holder).scrollIntoView({block:"center", inline:"nearest"});
        if (free && card && focus) {
          const block = items[focus.block].block;
          const sample = withWaveBlock(block, fieldWave.pass, () => phaseSampleWindow(factor));
          const x = Math.floor((sample.column - sample.left) / factor) + 0.5;
          const y = Math.floor((sample.row - sample.top) / factor) + 0.5;
          requestAnimationFrame(() => card.free?.showCell(focus.index, x, y));
        }
      });
    }
    if (wavePhaseCards.length !== items.length) {
      wavePhaseObserver?.disconnect();
      for (const card of wavePhaseCards) card.free?.clear();
      holder.replaceChildren();
      wavePhaseCards = items.map((_, index) => {
        const section = document.createElement("section"), caption = document.createElement("p"), cells = document.createElement("div");
        cells.className = "romb-wave-phase-cells";
        section.append(caption, cells); holder.append(section);
        return {section, caption, cells, visible:false, index, canvases:[]};
      });
      wavePhaseObserver = new IntersectionObserver(entries => {
        let changed = false;
        for (const entry of entries) {
          const card = wavePhaseCards.find(item => item.section === entry.target);
          if (card && card.visible !== entry.isIntersecting) { card.visible = entry.isIntersecting; changed = true; }
        }
        if (changed && fieldWave?.values && halfPhaseMode()) redraw();
      }, {rootMargin:"1200px"});
      for (const card of wavePhaseCards) wavePhaseObserver.observe(card.section);
    }
    byId("romb-wave-phase-source").textContent = `Все ${items.length} блоков · выборка 1/${factor} · проход ${fieldWave.pass}`;
    items.forEach((item, index) => {
      const card = wavePhaseCards[index], {block} = item;
      const width = Math.min(Math.ceil(block.source.W / factor), 2048);
      const height = Math.min(Math.ceil(block.source.H / factor), 2048,
        Math.max(1, Math.floor(4194304 / Math.min(64, total) / width)));
      const size = phaseFullSize ? factor : 1;
      card.caption.textContent = `Блок ${index + 1} · кадр Маятника ${block.run.frame}`;
      card.cells.hidden = free;
      if (card.freePanel) card.freePanel.hidden = !free;
      if (free) {
        for (const tile of card.canvases) tile.canvas.width = tile.canvas.height = 1;
        if (!card.free) {
          card.freePanel = freePhasePanel.cloneNode(true);
          card.freePanel.removeAttribute("id");
          for (const node of card.freePanel.querySelectorAll("[id]")) node.removeAttribute("id");
          for (const handle of card.freePanel.querySelectorAll(".romb-free-phase-handle")) handle.remove();
          card.freePanel.hidden = false;
          card.section.append(card.freePanel);
          card.free = window.MayatnikRhombFreePhases.mount(card.freePanel, () => {
            const positions = card.free.capture();
            card.savedLayout = JSON.stringify(positions);
            fieldWave.setFreePositions(index, positions); save(); redraw();
          });
        }
        const positions = block.freePositions ?? null, key = JSON.stringify(positions);
        if (card.savedLayout !== key) { card.free.restore(positions); card.savedLayout = key; }
        if (!card.visible) { card.free.clear(); return; }
        const previous = freeHalfPhases, savedX = view.x, savedY = view.y;
        try {
          const placement = waveSourcePlacement(item) ?? item;
          view.x = unfoldedWaveColumn(placement.part, view.x + placement.bounds.left - placement.left); view.y += placement.bounds.top - placement.top;
          freeHalfPhases = card.free;
          withWaveBlock(block, fieldWave.pass, () => paintHalfPhases(ratio));
        } finally { freeHalfPhases = previous; view.x = savedX; view.y = savedY; }
        return;
      }
      card.free?.clear();
      card.cells.style.gridTemplateColumns = `repeat(${useHalfPhaseGrid() ? Math.min(8, factor) : 1}, max-content)`;
      if (card.canvases.length !== count || card.manual !== manual) {
        card.manual = manual;
        card.canvases = Array.from({length:count}, () => {
          const figure = document.createElement("figure"), label = document.createElement("figcaption"), canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1; figure.append(label, canvas);
          return {figure, label, canvas, context:canvas.getContext("2d"), choice:manual ? addManualPhaseButton(figure) : null};
        });
        card.cells.replaceChildren(...card.canvases.map(tile => tile.figure));
      }
      card.canvases.forEach((tile, offset) => {
        const number = first + offset;
        if (tile.choice) syncManualPhaseButton(tile.choice, factor, number, positions);
        tile.label.textContent = `#${number + 1} · (${number % factor}, ${Math.floor(number / factor)})`;
        tile.canvas.style.width = width * size / ratio + "px";
        tile.canvas.style.height = height * size / ratio + "px";
        if (!card.visible) tile.canvas.width = tile.canvas.height = 1;
      });
      if (!card.visible) return;
      const savedX = view.x, savedY = view.y;
      try {
        const placement = waveSourcePlacement(item) ?? item;
        view.x = unfoldedWaveColumn(placement.part, view.x + placement.bounds.left - placement.left); view.y += placement.bounds.top - placement.top;
        withWaveBlock(block, fieldWave.pass, () => paintHalfPhases(ratio));
      } finally { view.x = savedX; view.y = savedY; }
      phaseTiles.forEach((source, at) => {
        const tile = card.canvases[at];
        if (!tile) return;
        if (tile.canvas.width !== source.image.width) tile.canvas.width = source.image.width;
        if (tile.canvas.height !== source.image.height) tile.canvas.height = source.image.height;
        tile.context.putImageData(source.image, 0, 0);
      });
    });
    updateWavePhasePreviews(items, factor);
    phaseDepthGroup.hidden = !manual;
    phaseDepthGroup.toggleAttribute("data-wave", true);
    syncPhaseOrder();
    return true;
  }

  function updateWaveStatistics(items) {
    if (!showStatistics) return;
    const key = `${fieldWave.revision}/${fieldWave.rowPreview?.row ?? 0}/${statisticsPaintRevision}/${colorKey}/${strobeRendering}/${strobeAuto}/${holeColorFocus}`;
    if (statisticsState?.waveKey === key) return;
    const total = {zero:0, one:0, cells:0, painted:0, left:0, right:-1, top:0, bottom:-1,
      shortest:Infinity, longest:0, fieldLeft:0, fieldRight:-1, footprint:{size:0},
      colors:new Map(), holeColors:new Map(), swapBitCounts:false};
    let collected = false;
    for (const {block} of items) {
      const data = withWaveBlock(block, fieldWave.pass, () => updateStatistics(livePatternMarks(), true));
      if (!data) continue;
      collected = true;
      for (const name of ['zero', 'one', 'cells', 'painted']) total[name] += data[name];
      total.footprint.size += data.footprint.size;
      total.fieldRight = Math.max(total.fieldRight, data.fieldRight - data.fieldLeft);
      if (data.zero + data.one) {
        total.right = Math.max(total.right, data.right - data.left);
        total.bottom += data.bottom - data.top + 1;
        total.shortest = Math.min(total.shortest, data.shortest);
        total.longest = Math.max(total.longest, data.longest);
      }
      total.swapBitCounts = data.swapBitCounts;
      for (const name of ['colors', 'holeColors']) for (const [color, count] of data[name]) {
        total[name].set(color, (total[name].get(color) || 0) + count);
      }
    }
    if (collected) { renderStatistics(total); statisticsState = {waveKey:key}; }
  }

  function updateWaveAxes(items) {
    if (!options.searchAxes) return;
    let count = 0;
    for (const {block} of items) {
      if (block.axisPass !== fieldWave.pass || block.axisRevision !== statisticsPaintRevision || block.axisColorKey !== colorKey) {
        withWaveBlock(block, fieldWave.pass, () => {
          if (frame || fieldWave.pass) livePatternMarks();
          else block.axisCount = 0;
        });
      }
      count += block.axisCount ?? 0;
    }
    axisSearchCount.textContent = `Найдено: ${formatter.format(count)} · ${items.length} блоков`;
  }

  function paintWaveField(raster, scale, width, height, ratio) {
    const layout = waveFieldLayout();
    syncWaveFoldColumnsButton(layout);
    const {items} = layout;
    const showPhases = halfPhaseMode() && items.length > 0;
    renderingPhaseSource = showPhases;
    if (loupeViewport) loupeViewport.waveItems = items;
    words.fill(0);
    for (const item of items) {
      const {block, bounds} = item;
      const top = Math.max(0, Math.floor(raster.y + item.top * scale));
      const bottom = Math.min(height, Math.ceil(raster.y + (item.top + item.height) * scale));
      if (bottom <= top) continue;
      const output = words.subarray(top * width, bottom * width);
      paintWaveBlockPixels(block, fieldWave.pass, item.parts, {width, height:bottom - top, scale,
        x:raster.x + (item.left - bounds.left) * scale,
        y:raster.y + (item.top - bounds.top) * scale - top}, output, flatSamples, ratio, false, top);
    }
    // The existing phase panel follows the block selected by the source toggle
    // (or the first one). Its four native phases are never stitched across sources.
    renderingPhaseSource = false;
    if (showPhases && !paintWavePhases(items, ratio)) {
      const index = fieldWave.sourceControl ?? 0, item = items[index] ?? items[0], {block} = item;
      const label = byId("romb-wave-phase-source");
      label.hidden = false;
      label.textContent = `Фазы блока ${index + 1} · кадр Маятника ${block.run.frame}`;
      const savedX = view.x, savedY = view.y;
      try {
        const placement = waveSourcePlacement(item) ?? item;
        view.x = unfoldedWaveColumn(placement.part, view.x + placement.bounds.left - placement.left);
        view.y += placement.bounds.top - placement.top;
        withWaveBlock(block, fieldWave.pass, () => {
          paintHalfPhases(ratio);
        });
      } finally { view.x = savedX; view.y = savedY; }
    }
    updateWaveStatistics(items);
    updateWaveAxes(items);
    patternMarks = null;
    return items;
  }

  function fieldFramesVisible() {
    return !builder?.active && (selectedAssembly === "four" ? showFourFrames : showVertexOutline);
  }

  function waveUnfoldScreenBox(item, part, camera) {
    const {x, y, scale} = camera;
    return {x:x + (item.left - item.bounds.left + part.left) * scale,
      y:y + (item.top - item.bounds.top + part.top) * scale,
      width:part.width * scale, height:part.height * scale};
  }

  function paintWaveFieldEditor(items, camera, rect) {
    if (!waveEditor) return;
    const visible = !view.gifCrop.enabled && rect.bottom > 0 && rect.top < innerHeight;
    waveUnfoldViewport = visible ? {items, camera} : null;
    const item = items[selectedWaveUnfold?.block], part = item?.parts.find(piece => piece.unfoldKey === selectedWaveUnfold?.key);
    waveEditor.hidden = !visible || !part?.width;
    if (waveEditor.hidden) return;
    const box = waveUnfoldScreenBox(item, part, camera);
    if (revealWaveUnfold) {
      revealWaveUnfold = false;
      const top = rect.top + box.y * rect.height / camera.height;
      if (!zen && (top < 40 || top > innerHeight - 96)) {
        window.scrollBy({top:top - 48, behavior:"instant"});
      }
    }
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.lineWidth = 2 * (devicePixelRatio || 1);
    context.strokeStyle = waveSwapPending ? "#ffd166" : "#9bc9ff";
    context.strokeRect(box.x, box.y, box.width, box.height);
    context.restore();
  }

  function paintWaveLabels(items, {x, y, scale, width, height}, rect) {
    if (!waveLabels) return;
    const stage = fieldStage.getBoundingClientRect();
    const sx = rect.width / width, sy = rect.height / height;
    waveLabels.style.inset = `${rect.top - stage.top}px auto auto ${rect.left - stage.left}px`;
    waveLabels.style.width = rect.width + "px";
    waveLabels.style.height = rect.height + "px";
    const clip = fieldTurn?.active ? fieldTurn.visibleLogicalRect() :
      {left:Math.max(0,rect.left),right:Math.min(innerWidth,rect.right),top:Math.max(0,rect.top),bottom:Math.min(innerHeight,rect.bottom)};
    const minX = clip.left-rect.left, maxX = clip.right-rect.left;
    const minY = clip.top-rect.top, maxY = clip.bottom-rect.top;
    const showSizes = fieldFramesVisible();
    const showUnfoldLabels = waveUnfoldPicker?.open && !waveUnfoldPicker.closest("[hidden]");
    let count = 0;
    for (const item of items) {
      const {block, parts, bounds} = item;
      let sizes;
      for (const part of parts) {
        if (!part.width || (part.kind !== "source" && !(part.kind === "unfold" && showUnfoldLabels))) continue;
        const left = (x + (item.left - bounds.left + part.left) * scale) * sx;
        const top = (y + (item.top - bounds.top + part.top) * scale) * sy;
        const right = left + part.width * scale * sx, bottom = top + part.height * scale * sy;
        if (right <= minX || left >= maxX || bottom <= minY || top >= maxY) continue;

        const name = part.kind === "source" ? "Оригинал" : part.upward ? "Впрямление вверх" : "Впрямление вниз";
        let text = name;
        if (showSizes) {
          sizes ??= wavePartBitSizes(block, fieldWave.pass);
          const rows = part.kind === "source" ? sizes.sourceHeight : sizes.unfoldHeight;
          const columns = part.foldColumns ? part.width : sizes.width;
          text += ` · ${formatter.format(columns)} × ${formatter.format(rows)}`;
        }
        let label = waveLabels.children[count++];
        if (!label) label = waveLabels.appendChild(document.createElement("span"));
        if (label.textContent !== text) label.textContent = text;
        const badgeLeft = Math.max(minX, Math.min(left, maxX - 86)) + 4;
        label.style.left = badgeLeft + "px";
        label.style.top = Math.max(minY + 2, top + 2) + "px";
        label.style.maxWidth = Math.max(0, Math.min(maxX - 4 - badgeLeft, Math.max(82, right - badgeLeft - 4))) + "px";
      }
    }
    while (waveLabels.children.length > count) waveLabels.lastElementChild.remove();
    waveLabels.hidden = count === 0;
  }

  function paintScene() {
    const previousRows = paintScene.packed;
    const previousSource = renderingPhaseSource;
    renderingPhaseSource = false;
    const previousSample = paintScene.plainSample;
    paintScene.plainSample = null;
    try {
      if (!multiplePhaseView() || !field || fieldWave?.partial || libraryRestoring) {
        phasePreviews?.clear();
        if (phaseDepthGroup) phaseDepthGroup.hidden = true;
      }
      syncWaveSourceControls();
      if (libraryRestoring || fieldWave?.partial) return;
      rememberWaveReadyScene();
      const wave = fieldWave?.values;
      if (!wave && waveVertexStates.size) {
        waveVertexStates.clear();
        cancelAnimationFrame(waveVertexRaf); waveVertexRaf = 0;
      }
      if (wave) sequenceSearch?.updateMany(waveSearchContext(), fieldWave.moving);
      const phaseSourceLabel = byId("romb-wave-phase-source");
      if (phaseSourceLabel) phaseSourceLabel.hidden = !wave || !halfPhaseMode();
      const wavePhases = byId("romb-wave-phase-list"), wavePhaseFactor = byId("romb-wave-phase-factor");
      if (wavePhases && (!wave || !halfPhaseMode())) {
        wavePhases.hidden = true;
        for (const card of wavePhaseCards) {
          card.free?.clear();
          for (const tile of card.canvases) tile.canvas.width = tile.canvas.height = 1;
        }
      }
      if (wavePhaseFactor) {
        wavePhaseFactor.hidden = !wave || !halfPhaseMode() || halfPhaseLayout === "free";
        const choice = wavePhaseFactor.querySelector("select"), value = String(Math.max(2, samplePhaseFactor));
        if (![...choice.options].some(option => option.value === value)) choice.add(new Option("1/" + value, value));
        choice.value = value;
      }
      syncRhombCopyButton();
      const four = selectedAssembly === "four";
      if (!wave && hasSequenceField() && !pending) sequenceSearch?.update(field, frame, playing, cycle?.lap ?? 0);
      if (hubFour) {
        hubRenderer?.render(field, branches[1].column, branches[0].column, hubAxes && frame > 0, hubVertical);
        const target = seekTarget === null ? "" : " → " + formatter.format(seekTarget);
        frameLabel.textContent = "2047 × 1024 · 2N−1 · " + (hubVertical ? "вверх-вниз · " : "") + "кадр " + formatter.format(frame) + target;
        syncFrameSlider();
        syncTransport();
        return;
      }
      if (hubTriangleFeed) {
        publishTriangleLayer();
        return;
      }
      const ratio = devicePixelRatio || 1;
      const rowControlsDisabled = !canPackRows();
      if (packRowsButton) packRowsButton.disabled = rowControlsDisabled;
      for (const button of rowFillButtons) button.disabled = rowControlsDisabled || rowVisibility === "all";
      for (const button of boardVisibilityButtons) button.disabled = rowControlsDisabled;
      if (boardSwapButton) boardSwapButton.disabled = rowControlsDisabled;
      if (boardPreviousButton) boardPreviousButton.disabled = rowControlsDisabled || boardVisibility === "all";
      if (fieldUnfoldButton) fieldUnfoldButton.disabled = rowControlsDisabled;
      if (fieldUnfoldPicker) {
        fieldUnfoldPicker.inert = rowControlsDisabled;
        if (rowControlsDisabled && fieldUnfoldPicker.open) fieldUnfoldPicker.open = false;
      }
      paintScene.packed = packedFieldRows();
      const assembly = layoutAssembly(ratio);
      const isolated = isolatedAssembly();
      const bounds = projectedBounds();
      const shared = seekTarget === null && !pendingAnimatrix && !fieldWave?.computing ? pendingSharedView : null;
      if (shared) {
        restoreSharedView(shared);
        pendingSharedView = null;
      }
      let selectedScale = samplePhaseFactor && canCompareScale() ? 1 / samplePhaseFactor : selectedFieldScale(bounds);
      const compare = selectedScale < 1 && canCompareScale();
      const halfPhases = multiplePhaseView();
      const aroundAssembly = false;
      if (comparison) {
        comparison.hidden = !compare && !halfPhases;
        comparison.classList.toggle("romb-half-phases", halfPhases);
      }
      const free = halfPhases && halfPhaseLayout === "free";
      halfPhaseLayoutPicker.hidden = !halfPhases;
      freePhaseBlendPicker.hidden = freePhasePanel.hidden = !free;
      phaseList.hidden = free;
      const manual = halfPhases && halfPhaseLayout === "manual";
      if (manualPhaseHint) manualPhaseHint.hidden = !manual;
      phaseList.classList.toggle("romb-half-phase-grid", halfPhases && useHalfPhaseGrid());
      if (halfPhases) {
        for (const {button,select,value} of phaseOptions) {
          const pressed = String(select.value === value);
          if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed",pressed);
        }
        phaseOriginalButton?.setAttribute("aria-pressed", String(phaseFullSize));
      }
      fieldBoard.classList.toggle("romb-phases-only", compare);
      if (!compare && phaseDialog?.open) phaseDialog.close();
      // The source keeps a measurable viewport, but the phase grid alone occupies the board.
      for (const name of ["romb-four-phases", "romb-side-phases", "romb-around-phases"]) fieldBoard.classList.remove(name);
      if (assemblyPhaseSlots.length) leftPhaseColumn.hidden = rightPhaseColumn.hidden = true;
      if (averagePanel) averagePanel.hidden = true;
      if (phaseSizeButton) {
        phaseSizeButton.hidden = halfPhases || !compare;
        phaseSizeButton.setAttribute("aria-pressed", String(phaseFullSize));
        const factor = wave && halfPhases ? halfPhaseLayout === "free" ? 2 : Math.max(2, samplePhaseFactor) : Math.max(2, Math.round(1 / selectedScale));
        const block = phaseFullSize ? factor : 1;
        phaseSizeButton.querySelector(".gz-nm").textContent = block + "×" + block;
        phaseSizeButton.title = phaseFullSize ? "Вернуть натуральный размер фаз: один физический пиксель на отсчёт"
          : "Увеличить пиксель каждой фазы до квадрата " + factor + "×" + factor;
        phaseSizeButton.setAttribute("aria-label", phaseSizeButton.title);
      }
      if (compare || halfPhases) {
        if (phasePanel && !phasePanel.open) phasePanel.open = true;
      }
      const cycling = frameSequenceActive();
      if (!wave && (isolated || four || cycling) && overview) overview.hidden = true;
      const overviewFrame = wave || !(isolated || four || cycling) ? overviewGeometry() : null;
      const wholeSingle = !wave && liveRhombStudy(), cornersStudy = !wave && liveCornersDownStudy(selectedScale);
      const wholePair = !wave && !cornersStudy && liveTriangleCorners();
      const wholeStudy = wholeSingle || cornersStudy;
      const rhombLayout = !wave && liveCornerRhombs();
      const pageFieldHeight = layoutFieldHeight(bounds, selectedScale);
      if (assembly === "sides") {
        const value = Math.max(1, Math.ceil((bounds.bottom - bounds.top) * (compare ? 1 : selectedScale))) / ratio + "px";
        if (fieldBoard.style.getPropertyValue("--romb-side-source-height") !== value) {
          fieldBoard.style.setProperty("--romb-side-source-height", value);
        }
      }
      const fullHeight = pageFieldHeight !== null;
      if (shared && Number.isFinite(shared.scrollTop)) {
        window.scrollTo({top: shared.scrollTop + fieldTopScrollSpace + mobileFieldOffset(), behavior: "instant"});
      }
      fieldTurn?.begin();
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const bookCamera = bookEnabled && cycling;
      if (bookCamera && view.scale === null) selectedScale = fittedPixelScale(rect, view, bounds);
      if (bookCamera && scrollToBook) {
        scrollToBook = false;
        if (!zen && (rect.top < -1 || rect.bottom > innerHeight + 1)) {
          canvas.scrollIntoView({block:"center", inline:"nearest", behavior:"instant"});
        }
      }
      renderRhombs = four ? [] : sourceRhombs();
      const viewWidth = bounds.right - bounds.left;
      const viewHeight = bounds.bottom - bounds.top;
      const plainFactor = plainPhaseFactor(selectedScale);
      syncPlainPhaseButton(plainFactor);
      if (plainFactor) {
        const index = plainPhaseIndices.get(plainFactor) ?? 0;
        paintScene.plainSample = {scale:selectedScale,
          x:(index % plainFactor + .5) / plainFactor,
          y:(Math.floor(index / plainFactor) + .5) / plainFactor};
      }
      const scale = compare ? 1 : selectedScale;
      const cssScale = scale / ratio;
      const canPan = canPanDraftField();
      const centerLimit = canPan ? panCenter : boundCenter;
      let centerOffset = 0;
      if (!fixedVideoFormat() && fieldTurn?.active) {
        fieldTurn.positionCamera(view,bounds,cssScale,fullHeight,fieldTopScrollSpace,boundCenter);
      } else if (!fixedVideoFormat()) {
        view.x = bounds.left + centerLimit(view.x - bounds.left, viewWidth, rect.width / cssScale);
        if (bookCamera) {
          // This viewport has its own centred origin, independent of page scrolling.
          view.y = bounds.top + boundCenter(view.y - bounds.top, viewHeight, rect.height / cssScale);
        } else if (assembly === "sides") {
          // This canvas contains the whole bounds height, without viewport centering or scroll padding.
          view.y = (bounds.top + bounds.bottom) / 2;
        } else {
          const scrollsWithPage = fullHeight && (!draftTwo || wholeStudy || fieldTopScrollSpace > 0 || rect.height <= viewHeight * cssScale);
          view.y = scrollsWithPage
            ? bounds.top + (rect.top - fieldStage.getBoundingClientRect().top + rect.height / 2 - fieldTopScrollSpace) / cssScale
            : bounds.top + centerLimit(view.y - bounds.top, viewHeight, rect.height / cssScale);
          // A layout inset must not accumulate in a movable camera on each repaint.
          centerOffset = Math.max(0, fieldCenterReferenceHeight - rect.height) / 2;
          if (!canPan) { view.y -= centerOffset / cssScale; centerOffset = 0; }
        }
      }
      canvas.classList.toggle("romb-zoomed", !wholeStudy && (canPan || viewWidth * cssScale > rect.width + 0.5 ||
        viewHeight * cssScale > (fullHeight ? Math.min(innerHeight, rect.height) : rect.height) + 0.5));
      if ((wholeStudy || rhombLayout) && fieldStage.dataset.scrollSide !== "center") delete fieldStage.dataset.scrollSide;

      const w = Math.max(1, Math.round(rect.width * ratio));
      const h = Math.max(1, Math.round(rect.height * ratio));
      const center = horizontalCenter() - fieldColumns().origin;
      const x = Math.round(w / 2 - view.x * scale);
      const y = Math.round(h / 2 - view.y * scale + centerOffset * ratio);
      const grid = {x,y,scale,width:w,height:h,center,square:options.square};
      const gridKey = JSON.stringify(grid);
      // Keep the previous composite until all layers share both this step and camera.
      if (hubScene && (hubLayers.triangle.enabled || hubLayers.compare.enabled) &&
          (layerFrame !== frame || layerGridKey !== gridKey)) {
        if (!layerWaiting) {
          layerWaiting = true; requestedGridKey = gridKey;
          window.parent.postMessage({type:"zerk-hub-layer-request", request:++layerRequest, frame, grid,
            step:frame + (cycle?.period ? cycle.lap * cycle.period : 0)}, location.origin === "null" ? "*" : location.origin);
        }
        return;
      }
      resizeFieldRaster(w, h);
      const styles = getComputedStyle(root);
      syncPalette(styles);
      const raster = wave ? {x, y, bounds} : fieldRaster(x, y, scale, bounds);
      if (loupe) {
        loupeViewport = {x, y, scale, bounds, field, frame, wavePass:wave ? fieldWave.pass : null,
          strobe:strobeRendering, difference:screenDifference, holeFocus:screenHoleFocus,
          baseBits:halfPhases && !cycling, plainSample:!!plainScreenSample(scale),
          composite:!wave && (!!raster.selection || !!raster.unfold || cycling || isolated || four || rhombCopiesActive() || fullPhaseLayout() || wholeStudy || wholePair || cornersStudy)};
      }
      positionTransport(raster, scale, rect, w, h, wholeStudy || cycling);
      if (fieldActions) {
        const hasMainField = mainTab && !wave && !compare && !assembly && !isolated && !four && !wholeStudy && !rhombLayout && !cycling;
        const showActions = hasMainField && !builder?.editing && !zen && !view.gifCrop.enabled;
        const printedField = wave ? bounds : fullFieldBounds();
        const screen = hasMainField ? fieldScreenRect(rect, x, y, w, h, scale, printedField) : null;
        positionFieldAxes(rect, screen, x, y, w, h, scale, printedField);
        positionFieldActions(rect, showActions ? screen : null, printedField);
      }
      if (wave) {
        combinedView.hidden = true;
        hideCornerCopies();
        if (!waveVertexStates.size) clearVertexFlash();
        const items = paintWaveField(raster, scale, w, h, ratio);
        renderingPhaseSource = halfPhases && items.length > 0;
        context.putImageData(pixels, 0, 0);
        const showAxes = !renderingPhaseSource && options.searchAxes;
        if (showBitGrid || showAxes) for (const item of items) {
          const placement = waveSourcePlacement(item);
          if (!placement) continue;
          const top = y + placement.top * scale, bottom = top + placement.height * scale;
          if (bottom < 0 || top > h) continue;
          withWaveBlock(item.block, fieldWave.pass, () => {
            const nativeBounds = placement.foldColumns?.bounds ?? placement.bounds;
            for (const strip of wavePartStrips(placement.part)) {
              const local = fieldRaster(x + (placement.left + strip.left - strip.source - nativeBounds.left) * scale,
                y + (placement.top - nativeBounds.top) * scale, scale, nativeBounds);
              context.save();
              context.beginPath();
              context.rect(x + (placement.left + strip.left) * scale, top, strip.width * scale, placement.height * scale);
              context.clip();
              if (showBitGrid) paintBitCenterGrid(context, local, scale);
              if (showAxes) { livePatternMarks(); paintFieldGuides(context, local.x, local.y, scale, ratio, styles, patternPainter, false); }
              context.restore();
            }
          });
        }
        const camera = {x, y, scale, width:w, height:h};
        paintWaveVertexLayers(context, camera, ratio, items);
        paintWaveLabels(items, camera, rect);
        paintWaveFieldEditor(items, camera, rect);
        view.raster = {x, y, scale};
        updateZoomReadout(scale);
        framePrefix.textContent = "Аниматрица · проход " + formatter.format(fieldWave.pass) + " · ";
        frameScale.textContent = scaleLabel(scale);
        frameSuffix.textContent = fieldWave.blocks.length + " кадров";
        if (showStatistics && items.length) {
          const sourceFrame = fieldWave.sourceControl === null ? items[0].block.run.frame : fieldWave.transportFrame;
          if (builder?.active && fieldReadoutVisible) builder.describe(sourceFrame);
          const row = fieldWave.rowPreview;
          describePlayback(fieldWave.captureState(), items.map(({block}) => block.source));
          setStatisticsValues({
            frame: "Проход " + formatter.format(fieldWave.pass + Number(Boolean(row))),
            position: "Исходный кадр " + formatter.format(sourceFrame),
            scale: scaleLabel(scale),
            operation: "Аниматрица Code",
            field: [...new Set(items.map(({block}) => formatter.format(block.source.W) + " × " + formatter.format(block.source.H)))].join(" / "),
            status: row ? `Строка ${row.row} из ${row.count} · блоков ${items.length}` : "Блоков " + formatter.format(items.length)
          });
        }
        paintGifCrop(context, canvas, view, x, y, scale, ratio);
        paintOverview(overviewFrame, null, styles);
        syncOverviewWindow(overviewFrame, rect, bounds, x, y, w, h, scale, fullHeight);
        syncFrameSlider();
        return;
      }
      const marks = four || (halfPhases && !showStatistics) ? null : livePatternMarks();
      updateStatistics(marks);
      if (halfPhases) paintHalfPhases(ratio);
      renderingPhaseSource = halfPhases && !cycling;
      const centerSource = assembly === "center" ? paintCenterAssembly(ratio, scale, bounds, marks) : null;
      const fillOnly = onlyContourCells();
      if (cycling) {
        hideCornerCopies();
        clearVertexFlash();
        combinedView.hidden = true;
        if (bookEnabled) paintBook({x, y, scale}, marks);
        else paintCyclePhase(x, y, scale, bounds);
        paintGifCrop(context, canvas, view, x, y, scale, ratio);
        updateLabels(scale, null, fillOnly);
        return;
      }
      if (rhombCopiesActive()) {
        paintRhombCopies({x, y, scale, width:w, height:h}, marks, words);
        context.putImageData(pixels, 0, 0);
        hideCornerCopies();
        clearVertexFlash();
        paintRhombCopyGuides(context, x, y, scale);
        strobeRendering = false;
        if (overview) overview.hidden = true;
        combinedView.hidden = true;
        paintGifCrop(context, canvas, view, x, y, scale, ratio);
        updateLabels(scale, null, fillOnly);
        return;
      }
      if (isolated || four) {
        combinedView.hidden = true;
        if (four && !isolated) {
          paintFourPendulums(canvas, {x, y, scale}, ratio, true);
          paintFourPendulumsPreview(ratio, scale);
        } else if (isolated === "square") {
          paintFieldColors(raster, scale, w, h, marks, words, flatSamples);
          paintScopedStrobe(raster, x, y, scale, w, h, marks);
          if (!fillOnly && (showBitDigits || showBitCenters) && scale >= digitMinScale) paintFieldBitMarks(raster, scale);
          context.putImageData(pixels, 0, 0);
          if (!fillOnly) paintBitCenterGrid(context, raster, scale);
        } else {
          paintIsolatedAssembly(canvas, isolated, {x, y, scale}, ratio, marks);
        }
        if (compare) {
          const source = isolated === "square" ? pixels : context.getImageData(0, 0, w, h);
          paintSamples(Math.round(1 / selectedScale), x, y, bounds, ratio, source, aroundAssembly);
        }
        hideCornerCopies();
        clearVertexFlash();
        strobeRendering = false;
        paintGifCrop(context, canvas, view, x, y, scale, ratio);
        updateLabels(scale, compare ? selectedScale : null, fillOnly);
        return;
      }
      paintFieldColors(raster, scale, w, h, marks, words, flatSamples);
      paintScopedStrobe(raster, x, y, scale, w, h, marks);
      if (compare && !hubScene && (averagePanel?.open || phasePanel?.open)) {
        paintSamples(Math.round(1 / selectedScale), x, y, bounds, ratio);
      }
      if (!fillOnly && (showBitDigits || showBitCenters) && scale >= digitMinScale) paintFieldBitMarks(raster, scale);
      context.putImageData(pixels, 0, 0);
      if (!fillOnly) {
        const axisAVisible = showFieldAxisA && fieldAxis && !fieldAxis.hidden;
        paintFieldGuides(context, raster.x, raster.y, scale, ratio, styles, patternPainter, !axisAVisible);
        if (!wholePair && !wholeStudy && !rhombLayout) paintBitCenterGrid(context, raster, scale);
      }
      triangleViewport = {x, y, scale, width: w, height: h};
      paintTriangleLayer(context);
      const phases = !compare && options.cornerPhases && !view.gifCrop.enabled;
      const phaseGeometry = {width:w, height:h, scale, bounds, x, y, wholeSingle, wholePair, cornersStudy,
        rhombPair:liveRhombPair(),
        mirrorRhombCrop:rhombLayout && !wholeSingle};
      if (phases && !cornersStudy && !options.cornerGrid && !options.cornerRhombs && window.MayatnikRhombZenLayout?.mountFloating) {
        paintCornerCopies(phaseGeometry, marks, rect);
      } else {
        hideCornerCopies();
        if (phases) {
          const display = context.getImageData(0, 0, w, h);
          composeCornerPhases(new Uint32Array(display.data.buffer), phaseGeometry, marks, words);
          context.putImageData(display, 0, 0);
        }
      }
      if (compare && hubScene) paintSamples(Math.round(1/selectedScale),x,y,bounds,ratio,context.getImageData(0,0,w,h));
      strobeRendering = false;
      if (!raster.unfold && !cornersStudy && centerSource && frame && centerAssemblyContains(centerAssemblyPointer)) {
        paintCenterSourceOutline(raster, scale, ratio, centerSource);
      }
      paintGifCrop(context, canvas, view, x, y, scale, ratio);
      if (paintScene.packed || builder?.active || compare || wholeStudy || (options.cornerPhases && options.cornerRhombs)) clearVertexFlash();
      else paintVertexFlash({x, y, scale, width:w, height:h}, rect);
      if (assembly === "sides" && !compare) paintSideAssemblies(ratio, scale, x, y, marks);
      paintOverview(overviewFrame, marks, styles);
      syncOverviewWindow(overviewFrame, rect, bounds, x, y, w, h, scale, fullHeight);
      strobeRendering = strobeActive() && strobe.inverted;
      if (compare) combinedView.hidden = true;
      else if (!zen && !hubScene && !variantPane) paintCombined();

      updateLabels(scale, compare ? selectedScale : null, fillOnly);
      if (builder?.active && !raster.unfold && !wholeStudy && !rhombLayout && !view.gifCrop.enabled) {
        builder.paint(context,frame,{x:raster.x,y:raster.y,scale,ratio,square:options.square,originX:fieldColumns().origin});
      }
    } finally {
      renderingPhaseSource = previousSource;
      paintScene.plainSample = previousSample;
      paintScene.packed = previousRows;
    }
  }

  function positionTransport(raster, scale, rect, width, height, centered) {
    if ((!hubScene && !mainTab) || hubTriangleFeed) return;
    const anchor = byId("romb-hub-brand-anchor");
    if (!anchor) return;
    if (draftTwo && mainTab) {
      anchor.style.left = "50%";
      updateCenterScrollBand();
      return;
    }
    if (fieldTurn?.active) {
      const screen = fieldTurn.physicalRect();
      anchor.style.left = Math.max(24,Math.min(document.documentElement.clientWidth-24,screen.left+screen.width/2))+"px";
      updateCenterScrollBand();
      return;
    }
    const four = selectedAssembly === "four";
    const axis = four ? (raster.bounds.left + raster.bounds.right) / 2 : field.W / 2 - fieldColumns().origin;
    // Fixed 36px play diamond, 1px above the viewport bottom. Intersect the
    // rendered axis with its center, including the 45-degree square view.
    const targetY = (innerHeight - 19 - rect.top) * height / rect.height;
    const axisX = centered ? width / 2 : !four && options.square
      ? raster.x + targetY - raster.y + Math.SQRT2 * axis * scale
      : raster.x + axis * scale;
    let screenX = rect.left + axisX * rect.width / width;
    if (mainTab && innerWidth > 900) {
      const min = byId("romb-hub-brand-left").offsetWidth - 14;
      const max = document.documentElement.clientWidth - byId("romb-hub-brand-right").offsetWidth + 14;
      screenX = max >= min ? clamp(screenX, min, max) : innerWidth / 2;
    }
    const left = screenX + "px";
    if (anchor.style.left !== left) anchor.style.left = left;
    updateCenterScrollBand();
  }

  function paintTriangleLayer(target, job = null) {
    if (!hubScene || hubTriangleFeed || !triangleViewport) return;
    if (hubLayers.rhomb.enabled && hubLayers.rhomb.alpha === 1 && !hubLayers.triangle.enabled && !hubLayers.compare.enabled) return;
    let base = layerBases.get(target);
    if (!base) { base = document.createElement("canvas"); layerBases.set(target, base); }
    if (base.width !== target.canvas.width) base.width = target.canvas.width;
    if (base.height !== target.canvas.height) base.height = target.canvas.height;
    const baseContext = base.getContext("2d");
    baseContext.clearRect(0, 0, base.width, base.height); baseContext.drawImage(target.canvas, 0, 0);
    target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.imageSmoothingEnabled = false;
    target.clearRect(0, 0, target.canvas.width, target.canvas.height);
    const box = triangleViewport;
    const factor = job ? job.scale / box.scale : 1;
    const x = job ? job.x - box.x * factor : 0;
    const y = job ? job.y - box.y * factor : 0;
    const logical = hubLayerBlend !== "transparent" && Object.values(hubLayers).filter(layer => layer.enabled).length > 1;
    let mixer, pixels;
    if (logical) {
      let surface = layerMixers.get(target);
      if (!surface) { surface = document.createElement("canvas"); layerMixers.set(target, surface); }
      if (surface.width !== base.width) surface.width = base.width;
      if (surface.height !== base.height) surface.height = base.height;
      mixer = surface.getContext("2d", {willReadFrequently:true});
      mixer.imageSmoothingEnabled = false;
    }
    for (const id of hubLayerOrder) {
      const layer = hubLayers[id];
      if (!layer?.enabled) continue;
      const bitmap = id === "rhomb" ? base : id === "triangle" ? rhombTriangleBitmap : triangleBitmap;
      if (!bitmap) continue;
      const painter = logical ? mixer : target;
      painter.globalAlpha = logical ? 1 : layer.alpha;
      if (logical) painter.clearRect(0, 0, base.width, base.height);
      if (id === "rhomb") painter.drawImage(bitmap, 0, 0);
      else painter.drawImage(bitmap, x, y, bitmap.width * factor, bitmap.height * factor);
      if (logical) {
        const incoming = mixer.getImageData(0, 0, base.width, base.height);
        if (!pixels) { pixels = incoming; continue; }
        const a = pixels.data, b = incoming.data;
        for (let i = 0; i < a.length; i += 4) {
          if (!b[i + 3]) continue;
          if (!a[i + 3]) {
            a[i] = b[i]; a[i + 1] = b[i + 1]; a[i + 2] = b[i + 2]; a[i + 3] = b[i + 3];
            continue;
          }
          // Boolean operations on RGB bytes; empty pixels are not zero-bit layers.
          for (let c = i; c < i + 3; c++) {
            if (hubLayerBlend === "xor") a[c] ^= b[c];
            else if (hubLayerBlend === "xnor") a[c] = 255 ^ (a[c] ^ b[c]);
            else if (hubLayerBlend === "and") a[c] &= b[c];
            else a[c] |= b[c];
          }
          a[i + 3] = Math.max(a[i + 3], b[i + 3]);
        }
      }
    }
    if (pixels) target.putImageData(pixels, 0, 0);
    target.restore();
  }

  function resizeFieldRaster(width, height) {
    if (pixels && canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    pixels = context.createImageData(width, height);
    words = new Uint32Array(pixels.data.buffer);
    flatSamples = createFlatSamples(width, true);
  }

  function paintTrianglePair({x, y, width, height, scale, center, square}) {
    resizeFieldRaster(width, height);
    const styles = getComputedStyle(root);
    syncPalette(styles);
    renderRhombs = sourceRhombs();
    const shift = (center - horizontalCenter()) * scale * (square ? Math.SQRT1_2 : 1);
    const raster = fieldRaster(x + shift, y - (square ? shift : 0), scale, fullFieldBounds());
    const fillOnly = onlyContourCells();
    paintFieldColors(raster, scale, width, height, livePatternMarks(), words, flatSamples);
    if (!fillOnly && (showBitDigits || showBitCenters) && scale >= digitMinScale) paintFieldBitMarks(raster, scale);
    context.putImageData(pixels, 0, 0);
    if (!fillOnly) paintFieldGuides(context, raster.x, raster.y, scale, devicePixelRatio || 1, styles);
  }

  async function publishTriangleLayer() {
    feedDirty = true;
    if (feedBusy || !hubActive || !feedGrid || !feedRequest || pending || fieldResize || frame !== feedRequest.target) return;
    const request = feedRequest;
    feedDirty = false; feedBusy = true;
    try {
      paintTrianglePair(feedGrid);
      const bitmap = await createImageBitmap(canvas);
      if (hubActive && feedRequest === request) {
        feedRequest = null;
        window.parent.postMessage({type:"zerk-hub-layer-frame",request:request.request,frame:request.frame,bitmap}, location.origin === "null" ? "*" : location.origin, [bitmap]);
      }
      else bitmap.close();
    } catch (error) {
      if (feedRequest === request) {
        feedRequest = null;
        window.parent.postMessage({type:"zerk-hub-layer-error",request:request.request,message:error.message || String(error)}, location.origin === "null" ? "*" : location.origin);
      }
    } finally { feedBusy = false; if (feedDirty && hubActive) redraw(); }
  }

  function invalidateLayerFrame() {
    layerRequest++; layerFrame = -1; layerWaiting = false; layerCommit = false;
  }

  function prepareTriangleLayer(data) {
    const request = {request:data.request,frame:data.frame,target:0};
    feedRequest = request; hubActive = true; resumeHubScene = false; stop();
    try {
      const next = trianglePair.normalize(data.pair);
      const rebuild = data.length !== trianglePairLength || next.gap !== trianglePairSettings.gap ||
        next.reach !== trianglePairSettings.reach || next.inward !== trianglePairSettings.inward;
      if (rebuild) {
        trianglePairLength = data.length;
        trianglePairSettings = next;
        trianglePairGeometry = trianglePair.geometry(next, trianglePairLength);
        width.value = trianglePairLength;
        reset();
      }
      feedGrid = data.grid;
      options.square = feedGrid.square;
      if (feedRequest !== request) return;
      if (fieldError) throw new Error(fieldError);
      request.target = Math.min(maxFrame, Math.max(0, Math.floor(data.step)));
      seek(request.target, 0);
    } catch (error) {
      if (feedRequest !== request) return;
      feedRequest = null;
      window.parent.postMessage({type:"zerk-hub-layer-error",request:request.request,message:error.message || String(error)}, location.origin === "null" ? "*" : location.origin);
    }
  }

  function validStrobePart(value) {
    return Number.isSafeInteger(value) && value >= 1 && value <= 9999;
  }

  function updateStrobeFrequencyWidth() {
    if (!draftTwo) return;
    const digits = String(clamp(Math.max(strobeNumeratorInput.value.length, strobeDenominatorInput.value.length), 1, 4));
    if (strobeFrequency.style.getPropertyValue("--romb-strobe-digits") !== digits) {
      strobeFrequency.style.setProperty("--romb-strobe-digits", digits);
    }
  }

  function resetStrobe() {
    strobe.phase = strobe.progress = strobe.lastTime = 0;
    strobe.frame = null;
    strobe.inverted = strobe.manual = false;
    root.classList.remove("romb-strobe-paint-inverted");
    root.removeAttribute("data-romb-strobe-active");
    root.removeAttribute("data-romb-strobe-inverted");
  }

  function strobeActive() {
    return strobeFrameMode === "off" && (strobeBits || strobePaint) &&
      !assemblyFormat && !hubTriangleFeed && !hubFour && (!hubScene || hubActive);
  }

  function strobeFrameApplies(mode = strobeFrameMode) {
    const at = activeWaveBlock ? wavePaintPass : frame;
    return (strobeBits || strobePaint) && (mode === "odd" ? at % 2 === 1 : mode === "even" && at % 2 === 0);
  }

  function projectedStrobePolygons(scope, x, y, scale) {
    if (!frame) return [];
    const meeting = scope === "meeting", shapes = vertexFieldShapes(meeting);
    const outlines = meeting ? meetingPointWedges(shapes).map(wedge => wedge.points)
      : shapes.map(shape => vertexCellOutline(shape.points));
    const {W, H} = field;
    const {start, end, origin} = fieldColumns();
    const rowOrigin = fieldRowOrigin();
    const projected = [];
    for (const offset of [-W, 0, W]) {
      const left = Math.max(start, offset - origin), right = Math.min(end, offset - origin + W);
      if (right <= left) continue;
      for (const points of outlines) {
        let polygon = points.map(([col, row]) => [col + offset, row]);
        polygon = clipCenterPolygon(polygon, 1, 0, -left);
        polygon = clipCenterPolygon(polygon, -1, 0, right);
        polygon = clipCenterPolygon(polygon, 0, 1, rowOrigin);
        polygon = clipCenterPolygon(polygon, 0, -1, H - rowOrigin);
        if (polygon.length < 3) continue;
        projected.push(polygon.map(([col, row]) => options.square
          ? [x + (col + row) * Math.SQRT1_2 * scale, y + (row - col) * Math.SQRT1_2 * scale]
          : [x + col * scale, y + row * scale]));
      }
    }
    return projected;
  }

  function copyStrobePolygons(target, patch, stride, left, top, width, height, polygons, sample = null) {
    const sampleX = sample?.x ?? .5, sampleY = sample?.y ?? .5;
    for (const polygon of polygons) {
      const byRow = Array(height);
      for (let i = 0; i < polygon.length; i++) {
        const [ax, ay] = polygon[i], [bx, by] = polygon[(i + 1) % polygon.length];
        if (ay === by) continue;
        const start = Math.max(top, Math.ceil(Math.min(ay, by) - sampleY));
        const end = Math.min(top + height, Math.ceil(Math.max(ay, by) - sampleY));
        for (let row = start; row < end; row++) {
          const crossings = byRow[row - top] ??= [];
          crossings.push(ax + (bx - ax) * (row + sampleY - ay) / (by - ay));
        }
      }
      for (let local = 0; local < height; local++) {
        const crossings = byRow[local];
        if (!crossings) continue;
        crossings.sort((a, b) => a - b);
        const source = local * width - left;
        for (let i = 1; i < crossings.length; i += 2) {
          const from = Math.max(left, Math.ceil(crossings[i - 1] - sampleX));
          const to = Math.min(left + width, Math.ceil(crossings[i] - sampleX));
          if (from < to) target.set(patch.subarray(source + from, source + to), (top + local) * stride + from);
        }
      }
    }
  }

  function paintScopedStrobe(raster, x, y, scale, width, height, marks, target = words) {
    if ((!renderingPhaseSource && !activeWaveBlock && screenDifference?.field === field) || !strobeFrameApplies()) return;
    const polygons = projectedStrobePolygons(strobeScope, x, y, scale);
    if (!polygons.length) return;
    const sample = plainScreenSample(scale);
    const edge = (position, size, offset) => clamp(Math.ceil(position - offset), 0, size);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const polygon of polygons) for (const [col, row] of polygon) {
      minX = Math.min(minX, col); maxX = Math.max(maxX, col);
      minY = Math.min(minY, row); maxY = Math.max(maxY, row);
    }
    const left = edge(minX, width, sample?.x ?? .5), right = edge(maxX, width, sample?.x ?? .5);
    const top = edge(minY, height, sample?.y ?? .5), bottom = edge(maxY, height, sample?.y ?? .5);
    const w = right - left, h = bottom - top;
    if (!w || !h) return;
    if (strobeFrameRaster?.words.length !== w * h || strobeFrameRaster?.samples.columns.length !== w) {
      strobeFrameRaster = {words:new Uint32Array(w * h), samples:createFlatSamples(w, true)};
    }
    const patch = strobeFrameRaster;
    const originalPhase = strobeRendering;
    try {
      strobeRendering = true;
      paintFieldColors({...raster, x:raster.x - left, y:raster.y - top}, scale, w, h, marks, patch.words, patch.samples);
    } finally {strobeRendering = originalPhase;}
    copyStrobePolygons(target, patch.words, width, left, top, w, h, polygons, sample);
  }

  function strobeOnPause() {
    return strobeAuto && strobeActive() && !(fieldWave?.values ? fieldWave.moving : playing || pending) && strobeDenominator === 1 &&
      !colorPickers.some(({picker, bitEditor}) => bitEditor && picker.open);
  }

  function beginStrobeFrame(now) {
    if (!strobeAuto || !strobeActive()) return;
    const ready = fieldWave?.values ? fieldWave.captureReadyState() : null;
    if (fieldWave?.values && !ready) return;
    // A recolor/rebuild can change revision without displaying a new position.
    // Pending targets and the selected controller do not count as a new frame.
    const key = ready ? "wave/" + ready.mode + "/" + ready.pass + "/" +
      ready.sources.map(source => source.frame + ":" + source.lap).join(",") : frame + "/" + (cycle?.lap || 0);
    if (key === strobe.frame) return;
    // Count displayed frames only: seeking/reconstruction does not emit flashes.
    // Complete the previous frame's fractional quota even if it rendered early.
    if (strobe.frame !== null) strobe.phase = (strobe.phase + (1-strobe.progress) * strobeNumerator/strobeDenominator) % 2;
    strobe.frame = key;
    strobe.progress = 0;
    strobe.lastTime = (fieldWave?.values ? fieldWave.moving : playing) ? now : 0;
    updateStrobe(now);
  }

  function applyStrobePhase(inverted, active) {
    if (inverted !== strobe.inverted) dirty = true;
    strobe.inverted = inverted;
    root.classList.toggle("romb-strobe-paint-inverted", inverted && strobePaint);
    root.toggleAttribute("data-romb-strobe-active", active);
    root.toggleAttribute("data-romb-strobe-inverted", active && inverted);
  }

  function updateStrobe(now) {
    const active = strobeActive();
    if (!active || !strobeAuto) {
      applyStrobePhase(active && strobe.manual, active);
      strobe.lastTime = 0;
      return;
    }
    if (strobeOnPause()) {
      const elapsed = strobe.lastTime ? Math.max(0, now-strobe.lastTime) : 0;
      // A paused frame keeps its frame-rate duration; no field steps are emitted.
      strobe.phase = (strobe.phase + elapsed/Math.max(delay,1000/60)*strobeNumerator) % 2;
      strobe.lastTime = now;
    } else if ((fieldWave?.values ? fieldWave.moving : playing) && strobe.frame !== null) {
      const elapsed = strobe.lastTime ? Math.max(0, now-strobe.lastTime) : 0;
      // Slow Code steps count on commit, even if preparing a new source outlasts the delay.
      const advance = fieldWave?.values && strobeNumerator <= strobeDenominator ? 0
        : Math.min(1-strobe.progress, elapsed/Math.max(delay, 1000/60));
      strobe.phase = (strobe.phase + advance * strobeNumerator/strobeDenominator) % 2;
      strobe.progress += advance;
      strobe.lastTime = now;
    } else strobe.lastTime = 0;
    applyStrobePhase(Math.floor(strobe.phase + 1e-9) % 2 === 1, active);
  }

  // Port of Zerkalius-mayatnik.html flashDraw/flashDrawRhombus:
  // the same gold/cyan fill, 0.45 starting opacity and 1300 ms linear fade.
  // Geometry follows this engine's rhombs; fading never recalculates field bits.
  function clearVertexFlash() {
    cancelAnimationFrame(vertexFlashRaf);
    vertexFlashRaf = 0; vertexFlashFrame = -1; vertexFlashes = [];
    vertexOutlineFrame = -1; vertexOutlineShapes = null;
    vertexMeetingFrame = -1; vertexMeetingShapes = [];
    vertexFlashMasks = null;
    vertexFlashPause = null;
    if (vertexOverlay) vertexOverlay.hidden = true;
    clearVertexMeasurements();
  }

  function freezeVertexFlash(time) {
    vertexFlashPause = {time, inverted: strobeActive() && strobePaint && strobe.inverted};
  }

  function strokeVertexOutline(context, points, unit, closed = true) {
    // unit remains in the call contract; this outline is measured exclusively
    // in backing-canvas pixels, independently of CSS density or scene zoom.
    if (points.length < 2) return;
    const width = context.canvas.width, height = context.canvas.height;
    if (!width || !height) return;
    const matrix = context.getTransform();
    const pixels = points.map(([x,y]) => [matrix.a*x + matrix.c*y + matrix.e, matrix.b*x + matrix.d*y + matrix.f]);
    const rgb = ["#f00", "#0f0", "#00f"], mono = ["#000", "#fff"];
    const phase = Number(strobeActive() && strobePaint && strobe.inverted);
    const edges = closed ? pixels.length : pixels.length - 1;
    let offset = 0;
    context.save();
    // Canvas clips survive a transform reset. Integral fillRect operations
    // produce opaque pixel steps without stroke antialiasing or soft joins.
    context.setTransform(1,0,0,1,0,0);
    context.globalAlpha = 1;
    for (let edge = 0; edge < edges; edge++) {
      const a = pixels[edge], b = pixels[(edge + 1) % pixels.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
      if (!a.every(Number.isFinite) || !b.every(Number.isFinite) || !Number.isSafeInteger(steps) || steps < 1) continue;
      const edgeOffset = offset;
      offset = (offset + steps % 12) % 12;
      // Clip the PARAMETER interval before iterating. A contour billions of
      // pixels away must cost only its visible span; its skipped prefix still
      // determines the RGB/BW phase. The margin covers endpoint rounding.
      let from = 0, to = 1;
      for (const [start, delta, limit] of [[a[0],dx,width],[a[1],dy,height]]) {
        if (!delta) {
          if (start < -2 || start > limit + 1) { from = 1; to = 0; break; }
        } else {
          const first = (-2 - start) / delta, last = (limit + 1 - start) / delta;
          from = Math.max(from, Math.min(first,last));
          to = Math.min(to, Math.max(first,last));
        }
      }
      if (from > to) continue;
      const first = Math.max(0, Math.ceil(from * steps) - 1);
      const endpoint = !closed && edge === edges - 1 ? steps : steps - 1;
      const last = Math.min(endpoint, Math.floor(to * steps) + 1);
      for (let at = first; at <= last; at++) {
        const x = Math.round(a[0] + dx * (at / steps)), y = Math.round(a[1] + dy * (at / steps));
        const ordinal = (edgeOffset + at % 12) % 12, colored = ordinal % 2 === 0;
        const run = Math.floor(ordinal / 2);
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        context.fillStyle = colored ? rgb[(run + phase) % 3] : mono[(run + phase) % 2];
        context.fillRect(x,y,1,1);
      }
    }
    context.restore();
  }

  function meetingPointWedges(shapes) {
    const halves = [[], []];
    function collect(points, part) {
      if (points.length < 3) return;
      const direction = part ? 1 : -1;
      let index = 0;
      for (let i = 1; i < points.length; i++) {
        if ((points[i][1] - points[index][1]) * direction > 0) index = i;
      }
      const tip = points[index];
      const before = points[(index + points.length - 1) % points.length];
      const after = points[(index + 1) % points.length];
      const [left, right] = before[0] <= after[0] ? [before, after] : [after, before];
      halves[part].push({tip, left, right});
    }
    for (const {points, half} of shapes) {
      if (half) collect(points, Number(half === "lower"));
      else if (points.length === 4) {
        const [top, right, bottom, left] = points;
        collect([top, right, left], 0);
        collect([right, bottom, left], 1);
      }
    }

    const wedges = [];
    for (const [part, triangles] of halves.entries()) {
      triangles.sort((a, b) => a.tip[0] - b.tip[0]);
      for (let i = 1; i < triangles.length; i++) {
        const a = triangles[i - 1], b = triangles[i];
        const dx = a.right[0] - a.tip[0], dy = a.right[1] - a.tip[1];
        const ex = b.left[0] - b.tip[0], ey = b.left[1] - b.tip[1];
        const px = b.tip[0] - a.tip[0], py = b.tip[1] - a.tip[1];
        const cross = dx * ey - dy * ex;
        if (px <= 0 || dx <= 0 || ex >= 0 || !cross) continue;
        // The wedge ends where both inward edges meet within their actual lengths.
        const t = (px * ey - py * ex) / cross;
        const u = (px * dy - py * dx) / cross;
        if (t <= 0 || t > 1 || u <= 0 || u > 1) continue;
        const marker = [a.tip[0] + t * dx, a.tip[1] + t * dy];
        wedges.push({points:[a.tip, b.tip, marker], marker, part});
      }
    }
    return wedges;
  }

  function vertexCellOutline(points) {
    if (points.length < 3) return [];
    const rows = points.map(([, row]) => row);
    const top = Math.min(...rows), bottom = Math.max(...rows);
    const leftSide = [], rightSide = [];
    const epsilon = 1e-9;
    // Each convex frame has one span at the center of a grid row.
    for (let row = Math.ceil(top - .5); row + .5 <= bottom; row++) {
      const middle = row + .5;
      let left = Infinity, right = -Infinity;
      for (let edge = 0; edge < points.length; edge++) {
        const [ax, ay] = points[edge];
        const [bx, by] = points[(edge + 1) % points.length];
        if (ay === by || middle < Math.min(ay, by) || middle > Math.max(ay, by)) continue;
        const column = ax + (bx - ax) * (middle - ay) / (by - ay);
        left = Math.min(left, column);
        right = Math.max(right, column);
      }
      const first = Math.floor(left + epsilon), end = Math.ceil(right - epsilon);
      if (first >= end) continue;
      // A split rhomb still joins at the center of its shared row.
      const bandTop = Math.max(top, row), bandBottom = Math.min(bottom, row + 1);
      for (const [side, column] of [[leftSide, first], [rightSide, end]]) {
        const previous = side.at(-1);
        if (previous?.[0] === column) previous[1] = bandBottom;
        else side.push([column, bandTop], [column, bandBottom]);
      }
    }
    return leftSide.concat(rightSide.reverse());
  }

  function normalizeVertexShape(points) {
    const {origin} = fieldColumns(), rowOrigin = fieldRowOrigin();
    return points.map(([col, row]) => [col - origin, row - rowOrigin]);
  }

  function rhombVertexShape(point, index) {
    const center = horizontalCenter();
    return {
      points:normalizeVertexShape(outlinePolygon(point)),
      half:point.half || (upperTriangleOnly() ? "upper" : null),
      side:point.center === center ? (index + frame) % 2 : Number(point.center > center)
    };
  }

  function vertexFieldShapes(all = false) {
    if (!fractalActive()) return sourceRhombs(all).map(rhombVertexShape);
    const layout = fractalLayout(), {positions, height, gaps} = layout;
    const shapes = [];
    if (options.fractalUpper) {
      for (let i = 0; i < positions.length; i += 2) {
        if (!positions[i + 1]) continue;
        const points = normalizeVertexShape(fractalPassPolygon(fractalTileCenter(layout, i), positions[i + 1], height));
        shapes.push({points, half:"upper", side:Number(positions[i] > depth - 1)});
      }
    }
    for (const gap of gaps) {
      const points = normalizeVertexShape(fractalGapPolygon(gap, frame - 1));
      const moved = frame === 1 || fractalLowerSteps(frame - 1) !== fractalLowerSteps(frame - 2);
      shapes.push({points, half:"lower", side:Number(gap.center >= depth - 1), flash:moved});
    }
    return shapes;
  }

  function paintVertexFlash(camera, rect) {
    if (!vertexOverlay || (!showVertexFlash && !showVertexOutline && !showVertexMeetingPoints) || assemblyFormat || hubTriangleFeed) {
      clearVertexFlash();
      return;
    }
    vertexFlashView = {...camera, pixelRatio:camera.width / rect.width};
    vertexOverlay.style.top = (rect.top - fieldStage.getBoundingClientRect().top) + "px";
    vertexOverlay.style.width = fieldTurn?.active ? rect.width+"px" : "";
    vertexOverlay.style.height = rect.height + "px";
    if (vertexOverlay.width !== camera.width) vertexOverlay.width = camera.width;
    if (vertexOverlay.height !== camera.height) vertexOverlay.height = camera.height;
    const flash = showVertexFlash && vertexFlashFrame !== frame;
    const outline = showVertexOutline && vertexOutlineFrame !== frame;
    const meeting = showVertexMeetingPoints && vertexMeetingFrame !== frame;
    const showMeasures = vertexMeasures && fieldFramesVisible();
    if (!pending && frame && (flash || outline || meeting)) {
      const fractal = fractalActive();
      const shapes = vertexFieldShapes();
      if (showMeasures) {
        measuredVertexBounds = shapes.map(vertexShapeBounds).filter(Boolean);
        previousVertexBounds = fractal ? [] : sourceRhombs(false, true).map(rhombVertexShape).map(vertexShapeBounds).filter(Boolean);
      }
      if (meeting) {
        vertexMeetingFrame = frame;
        vertexMeetingShapes = meetingPointWedges(fractal ? shapes : vertexFieldShapes(true));
      }
      if (draftTwo && (outline || flash)) {
        for (const shape of shapes) shape.cellOutline = vertexCellOutline(shape.points);
      }
      if (outline) {
        vertexOutlineFrame = frame;
        vertexOutlineShapes = shapes;
        if (showMeasures) measuredFrameDiagonals = frameIntersectionDiagonals(shapes);
      }
      if (flash) {
        const now = performance.now();
        const paused = draftTwo && !playing;
        // A manual move replaces the snapshot with flashes for the new frame.
        if (paused || frame < vertexFlashFrame) vertexFlashes = [];
        if (paused) freezeVertexFlash(now);
        vertexFlashFrame = frame;
        const flashShapes = [];
        for (const shape of shapes) {
          const points = shape.cellOutline ?? shape.points;
          if (shape.flash === false || points.length < 3) continue;
          const path = new Path2D();
          traceOutline(path, points);
          flashShapes.push({path, side:shape.side});
        }
        if (flashShapes.length) vertexFlashes.push({time:now, shapes:flashShapes});
        vertexFlashes = vertexFlashes.slice(-64);
      }
    }
    cancelAnimationFrame(vertexFlashRaf);
    drawVertexFlash(performance.now());
    if (showMeasures) paintVertexMeasurements(camera, rect);
    else clearVertexMeasurements();
  }

  function drawVertexFlash(now) {
    vertexFlashRaf = 0;
    now = vertexFlashPause?.time ?? now;
    vertexFlashes = vertexFlashes.filter(item => now - item.time < 1300);
    paintVertexFlashState(now, vertexOverlay, {camera:vertexFlashView, flashes:vertexFlashes,
      outline:vertexOutlineShapes, meetings:vertexMeetingShapes, pause:vertexFlashPause});
    if (vertexFlashes.length && !vertexFlashPause) vertexFlashRaf = requestAnimationFrame(drawVertexFlash);
  }

  function paintVertexFlashState(now, target, {camera:vertexFlashView, flashes:vertexFlashes,
    outline:vertexOutlineShapes, meetings:vertexMeetingShapes, pause:vertexFlashPause, placed = false}) {
    target.hidden = !vertexFlashes.length && !vertexOutlineShapes && !vertexMeetingShapes.length;
    if (target.hidden || !vertexFlashView) return;
    const g = target.getContext("2d"), {x,y,scale,width,height,pixelRatio} = vertexFlashView;
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,width,height);
    const {start,end,origin} = fieldColumns(), rowOrigin = fieldRowOrigin();
    const inverted = vertexFlashPause?.inverted ?? (strobeActive() && strobePaint && strobe.inverted);
    const colors = [[255,211,91], [91,211,255]].map(color =>
      "rgb(" + color.map(value => inverted ? 255 - value : value).join(",") + ")");
    function withCopies(context, draw) {
      context.setTransform(scale,0,0,scale,x,y);
      if (placed) {
        context.save();
        draw(context);
        context.restore();
        context.setTransform(1,0,0,1,0,0);
        return;
      }
      if (options.square) context.rotate(-Math.PI / 4);
      for (const offset of [-field.W,0,field.W]) {
        const left = Math.max(start, offset-origin), right = Math.min(end, offset-origin+field.W);
        if (right <= left) continue;
        context.save();
        context.beginPath();
        context.rect(left,-rowOrigin,right-left,field.H);
        context.clip();
        context.translate(offset,0);
        draw(context);
        context.restore();
      }
      context.setTransform(1,0,0,1,0,0);
    }

    function paintFlashes(context, side) {
      withCopies(context, layer => {
        for (const {time, shapes} of vertexFlashes) {
          layer.globalAlpha = (side === undefined ? .45 : 1) * (1 - Math.max(0, now-time)/1300);
          for (const {path, side:shapeSide} of shapes) {
            if (side !== undefined && shapeSide !== side) continue;
            layer.fillStyle = side === undefined ? colors[shapeSide] : "#fff";
            layer.fill(path);
          }
        }
      });
    }

    if (vertexMeetingShapes.length) {
      withCopies(g, layer => {
        layer.globalAlpha = .3;
        for (const {points, part} of vertexMeetingShapes) {
          if (!points) continue;
          layer.fillStyle = colors[part];
          layer.beginPath();
          traceOutline(layer, points);
          layer.fill();
        }
      });
    }
    paintFlashes(g);
    if (draftTwo && [0, 1].every(side => vertexFlashes.some(({shapes}) => shapes.some(shape => shape.side === side)))) {
      vertexFlashMasks ??= [document.createElement("canvas"), document.createElement("canvas")];
      const masks = vertexFlashMasks.map((canvas, side) => {
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const layer = canvas.getContext("2d");
        layer.clearRect(0,0,width,height);
        paintFlashes(layer, side);
        return layer;
      });
      const [intersection, rightMask] = masks;
      intersection.globalCompositeOperation = "destination-in";
      intersection.drawImage(rightMask.canvas,0,0);
      intersection.globalCompositeOperation = "source-in";
      intersection.fillStyle = "#ff74b7";
      intersection.fillRect(0,0,width,height);
      intersection.globalCompositeOperation = "source-over";
      g.globalCompositeOperation = "destination-out";
      g.drawImage(intersection.canvas,0,0);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = .45;
      g.drawImage(intersection.canvas,0,0);
      g.globalAlpha = 1;
    }
    // Keep the pixel outlines in front of the translucent fills.
    if (vertexOutlineShapes) withCopies(g, context => {
      for (const shape of vertexOutlineShapes) strokeVertexOutline(context, shape.cellOutline ?? shape.points, pixelRatio / scale);
    });
    if (vertexMeetingShapes.length) withCopies(g, layer => {
      const radius = 5 * pixelRatio / scale;
      layer.lineWidth = pixelRatio / scale;
      layer.strokeStyle = "#15232b";
      for (const {marker:[x, y], part} of vertexMeetingShapes) {
        layer.fillStyle = colors[part];
        layer.beginPath();
        traceOutline(layer, [[x - radius, y], [x, y + (part ? radius : -radius)], [x + radius, y]]);
        layer.fill();
        layer.stroke();
      }
    });
  }

  function waveVertexShapes(part) {
    if (part.kind === "source") return vertexFieldShapes();
    if (part.kind === "copies") {
      const side = 2 * depth - 1, radius = side / 2;
      return rhombCopyPlacements().map(({left, top}, index) => ({
        points:[[left + radius, top], [left + side, top + radius],
          [left + radius, top + side], [left, top + radius]],
        side:index % 2
      }));
    }
    const sources = sideAssemblySources();
    if (!(sideAssemblyStep() % 2) || !sources.length) return [];
    if (part.kind === "side") return [{points:outlinePolygon({center:depth - 1, top:0}), side:Number(part.side > 0)}];
    const tiles = sideAssemblyLayout !== "column" ? sideAssemblyPlacement(sources).tiles
      : sources.flatMap((_, index) => [[depth - 1, index * (rhombRows() + 2), -1],
        [3 * depth, index * (rhombRows() + 2), 1]]);
    return tiles.map(([center, top, side]) => ({points:outlinePolygon({center, top}), side:Number(side > 0)}));
  }

  function waveAssemblyMeetings(shapes) {
    // Touching diamond tiles share a diagonal. Mark the midpoint of the shared span.
    const joins = [], seen = new Set();
    const edges = shapes.map(({points}) => points.map((point, index) => [point, points[(index + 1) % points.length]]));
    for (const [index, first] of edges.entries()) {
      for (const second of edges.slice(index + 1)) {
        for (const [[ax, ay], [bx, by]] of first) {
          if (ax === bx) continue;
          const slope = (by - ay) / (bx - ax);
          for (const [[cx, cy], [dx, dy]] of second) {
            if (Math.abs(ay + (cx - ax) * slope - cy) > 1e-8 ||
                Math.abs(ay + (dx - ax) * slope - dy) > 1e-8) continue;
            const from = Math.max(Math.min(ax, bx), Math.min(cx, dx));
            const to = Math.min(Math.max(ax, bx), Math.max(cx, dx));
            if (from >= to) continue;
            const x = (from + to) / 2, y = ay + (x - ax) * slope, key = x + "/" + y;
            if (seen.has(key)) continue;
            seen.add(key);
            joins.push({marker:[x, y], part:Number(slope < 0)});
          }
        }
      }
    }
    return joins;
  }

  function paintWaveVertexLayers(target, camera, ratio, items) {
    cancelAnimationFrame(waveVertexRaf); waveVertexRaf = 0;
    if (!showVertexFlash && !showVertexOutline && !showVertexMeetingPoints) {
      waveVertexStates.clear();
      return;
    }
    const now = performance.now(), moving = fieldWave.moving;
    const layer = waveVertexCanvas ??= document.createElement("canvas");
    if (layer.width !== camera.width) layer.width = camera.width;
    if (layer.height !== camera.height) layer.height = camera.height;
    let fading = false;
    const stateKeys = new Set();
    items.forEach((item, index) => {
      const {block, parts, bounds} = item;
      withWaveBlock(block, fieldWave.pass, () => {
        for (const [partIndex, part] of parts.entries()) {
          if (!part.width || !["source", "copies", "side", "sides"].includes(part.kind)) continue;
          const left = camera.x + (item.left - bounds.left + part.left) * camera.scale;
          const top = camera.y + (item.top - bounds.top + part.top) * camera.scale;
          const width = part.width * camera.scale, height = part.height * camera.scale;
          if (left >= camera.width || left + width <= 0 || top >= camera.height || top + height <= 0) continue;
          const key = index + "/" + partIndex, placed = part.kind !== "source";
          stateKeys.add(key);
          const shapes = frame ? waveVertexShapes(part) : [];
          let meetings = [];
          if (showVertexMeetingPoints) {
            meetings = placed ? waveAssemblyMeetings(shapes)
              : meetingPointWedges(fractalActive() || !frame ? shapes : vertexFieldShapes(true));
          }
          const signature = JSON.stringify([part.kind, frame, fieldWave.pass, showVertexFlash, showVertexOutline,
            showVertexMeetingPoints, shapes, meetings]);
          let state = waveVertexStates.get(key);
          if (!state) {
            state = {signature:null, flashes:[], pause:null};
            waveVertexStates.set(key, state);
          }
          if (state.pause && moving) {
            for (const flash of state.flashes) flash.time += now - state.pause.time;
            state.pause = null;
          }
          if (state.signature !== signature) {
            state.signature = signature;
            if (!moving || !showVertexFlash) state.flashes = [];
            for (const shape of shapes) {
              const outline = draftTwo ? vertexCellOutline(shape.points) : [];
              if (outline.length) shape.cellOutline = outline;
            }
            state.outline = showVertexOutline && shapes.length ? shapes : null;
            state.meetings = meetings;
            if (showVertexFlash) {
              const flashes = shapes.filter(shape => shape.flash !== false && shape.points.length >= 3).map(shape => {
                const path = new Path2D();
                traceOutline(path, shape.cellOutline ?? shape.points);
                return {path, side:shape.side};
              });
              if (flashes.length) state.flashes.push({time:now, shapes:flashes});
              state.flashes = state.flashes.slice(-64);
            }
            state.pause = moving ? null : {time:now};
          } else if (!moving && !state.pause) {
            state.pause = {time:now};
          }
          const time = state.pause?.time ?? now;
          state.flashes = state.flashes.filter(flash => time - flash.time < 1300);
          const nativeBounds = part.foldColumns?.bounds ?? part.bounds;
          state.placed = placed;
          for (const strip of wavePartStrips(part)) {
            state.camera = {...camera, pixelRatio:ratio,
              x:left + (strip.left - strip.source - nativeBounds.left) * camera.scale,
              y:top - nativeBounds.top * camera.scale};
            paintVertexFlashState(time, layer, state);
            if (!layer.hidden) {
              target.save();
              target.beginPath();
              target.rect(left + strip.left * camera.scale, top, strip.width * camera.scale, height);
              target.clip();
              target.drawImage(layer, 0, 0);
              target.restore();
            }
          }
          fading ||= !!state.flashes.length && !state.pause;
        }
      });
    });
    for (const key of waveVertexStates.keys()) if (!stateKeys.has(key)) waveVertexStates.delete(key);
    if (fading) waveVertexRaf = requestAnimationFrame(() => { waveVertexRaf = 0; if (fieldWave?.values) redraw(); });
  }

  function contourFillInk(regionShade, enabled) {
    return (row, col, bit) => {
      if (!enabled || !(contourFillBits & (1 << bit))) return 0;
      const shade = regionShade(row, col, bit);
      return contourFillColors & (1 << (shade - 1)) ? contourPaletteInks[shade - 1] : 0;
    };
  }

  function contourFillEnabled() {
    return showContourFill && contourFillBits !== 0 && contourFillColors !== 0;
  }

  function invalidateContourRegions() {
    for (const scratch of contourScratch) scratch.region = null;
  }

  function visibleFieldCells({x, y, bounds, unfold}, scale, {width, height} = pixels) {
    const {start, end, origin} = fieldColumns();
    const square = !unfold && options.square, diagonal = Math.SQRT1_2;
    const left = Math.max(bounds.left, -x / scale);
    const right = Math.min(bounds.right, (width - x) / scale);
    const top = Math.max(bounds.top, -y / scale);
    const bottom = Math.min(bounds.bottom, (height - y) / scale);
    if (left >= right || top >= bottom) return;
    const firstRow = Math.max(0, Math.floor(square ? (left + top) * diagonal : top));
    const lastRow = Math.min(bounds.rowMap?.length ?? unfold?.sourceHeight ?? field.H, Math.ceil(square ? (right + bottom) * diagonal : bottom));
    const firstColumn = Math.max(unfold ? -origin : start, Math.floor(square ? (left - bottom) * diagonal : left));
    const lastColumn = Math.min(unfold ? field.W - origin : end, Math.ceil(square ? (right - top) * diagonal : right));
    return {start, end, origin, firstRow, lastRow, firstColumn, lastColumn};
  }

  function cellEdgeShadeByBit(bit) {
    return bit === 1 ? 1 : 3;
  }

  function diagonalShadeByBit(bit) {
    return bit === 1 ? 1 : 2;
  }

  function touchesAtCorner(a, b, c, d) {
    return a >= 0 && a === d && a !== b && a !== c;
  }

  function contourRegionShade(raster, scale, diagonal = false, viewport) {
    const scratch = (field.phaseRaster ? phasePaintTools.contours : contourScratch)[Number(diagonal)];
    const baseShade = diagonal ? diagonalShadeByBit : cellEdgeShadeByBit;
    const fallbackShade = (_row, _col, bit) => baseShade(bit);
    const {start, end, origin} = fieldColumns();
    let left = start, right = end;
    let top = Math.max(0, firstPaintedRow), bottom = Math.min(field.H, endPaintedRow);
    if ((right - left) * (bottom - top) > contourCellBudget) {
      // Bound the memory used to label regions on very large fields.
      const visible = visibleFieldCells(raster, scale, viewport);
      if (!visible) return fallbackShade;
      left = Math.max(left, visible.firstColumn - 1);
      right = Math.min(right, visible.lastColumn + 1);
      top = Math.max(top, visible.firstRow - 1);
      bottom = Math.min(bottom, visible.lastRow + 1);
    }
    const count = (right - left) * (bottom - top);
    if (right <= left || bottom <= top || count > contourCellBudget) return fallbackShade;
    const key = [paintFrame(), start, end, left, right, top, bottom, origin, diagonal].join("/");
    if (scratch.region?.field === field && scratch.region.key === key) return scratch.region.shadeAt;

    const stride = right - left;
    if (!scratch.parents || scratch.parents.length < count) {
      const capacity = Math.min(contourCellBudget, Math.max(count, 2 * (scratch.parents?.length ?? 0)));
      try {
        const parents = new Int32Array(capacity);
        const shades = new Uint8Array(capacity);
        const links = new Int32Array(capacity);
        Object.assign(scratch, {parents, shades, links});
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return fallbackShade;
      }
    }
    const {parents, shades, links} = scratch;
    shades.fill(0, 0, count);
    const {W, val} = field;
    const bitAt = (row, col) => val[row * W + sourceColumn(col + origin, W)];

    function find(index) {
      const parent = parents[index];
      return parent === index ? index : (parents[index] = find(parent));
    }

    function join(a, b) {
      const first = find(a), second = find(b);
      if (first === second) return;
      if (shades[first] < shades[second]) {
        parents[first] = second;
      } else {
        parents[second] = first;
        if (shades[first] === shades[second]) shades[first]++;
      }
    }

    for (let row = top, index = 0; row < bottom; row++) {
      for (let col = left; col < right; col++, index++) {
        const bit = bitAt(row, col);
        parents[index] = bit < 0 ? -1 : index;
        if (bit < 0) continue;
        if (col > left && bitAt(row, col - 1) === bit) join(index, index - 1);
        if (row > top && bitAt(row - 1, col) === bit) join(index, index - stride);
      }
    }

    for (let index = 0; index < count; index++) {
      if (parents[index] >= 0) find(index);
    }
    shades.fill(0, 0, count);

    const center = clamp(Math.floor((start + end - 1) / 2), left, right - 1);
    const extra = Math.max(center - left, right - center - 1);
    function visitFromCenter(firstRow, visit) {
      for (let row = firstRow; row < bottom; row++) {
        visit(row, center);
        for (let offset = 1; offset <= extra; offset++) {
          if (center - offset >= left) visit(row, center - offset);
          if (center + offset < right) visit(row, center + offset);
        }
      }
    }

    function assignCellEdgeShades() {
      for (let index = 0; index < count; index++) {
        if (parents[index] === index) links[index] = index << 1;
      }

      // Bit zero in each link says whether the two regions use opposite colors of their pair.
      function findLink(index) {
        const link = links[index];
        const parent = link >> 1;
        if (index === parent) return link;
        return links[index] = findLink(parent) ^ (link & 1);
      }

      function separate(firstRegion, secondRegion) {
        const firstLink = findLink(firstRegion), secondLink = findLink(secondRegion);
        const first = firstLink >> 1, second = secondLink >> 1;
        // A contradictory contact would require a third color. Keep the earlier choices.
        if (first === second) return;
        const parity = (firstLink ^ secondLink ^ 1) & 1;
        if (shades[first] < shades[second]) {
          links[first] = (second << 1) | parity;
        } else {
          links[second] = (first << 1) | parity;
          if (shades[first] === shades[second]) shades[first]++;
        }
      }

      visitFromCenter(top + 1, (row, col) => {
        const bit = bitAt(row, col);
        if (bit < 0 || bitAt(row - 1, col) === bit) return;
        const index = (row - top) * stride + col - left;
        if (col > left && bitAt(row - 1, col - 1) === bit && bitAt(row, col - 1) !== bit) {
          separate(parents[index], parents[index - stride - 1]);
        }
        if (col + 1 < right && bitAt(row - 1, col + 1) === bit && bitAt(row, col + 1) !== bit) {
          separate(parents[index], parents[index - stride + 1]);
        }
      });

      shades.fill(0, 0, count);
      visitFromCenter(top, (row, col) => {
        const root = parents[(row - top) * stride + col - left];
        if (root < 0 || shades[root]) return;
        const link = findLink(root), group = link >> 1, parity = link & 1;
        if (!shades[group]) shades[group] = cellEdgeShadeByBit(bitAt(row, col)) + parity;
        shades[root] = 1 + ((shades[group] - 1) ^ parity);
      });
    }

    function assignDiagonalShades() {
      // List the cells of each side-connected region to check all of its neighbors at once.
      links.fill(-1, 0, count);
      for (let index = 0; index < count; index++) {
        const root = parents[index];
        if (root < 0 || root === index) continue;
        links[index] = links[root];
        links[root] = index;
      }
      const seenShade = [], seenCorner = [];
      visitFromCenter(top, (row, col) => {
        const root = parents[(row - top) * stride + col - left];
        if (root < 0 || shades[root]) return;
        const stamp = root + 1;
        for (let member = root; member >= 0; member = links[member]) {
          const x = member % stride, y = (member - x) / stride;
          const fromX = Math.max(0, x - 1), toX = Math.min(stride - 1, x + 1);
          const fromY = Math.max(0, y - 1), toY = Math.min(bottom - top - 1, y + 1);
          for (let neighborY = fromY; neighborY <= toY; neighborY++) {
            for (let neighborX = fromX; neighborX <= toX; neighborX++) {
              const other = parents[neighborY * stride + neighborX];
              const color = other < 0 ? 0 : shades[other];
              if (!color) continue;
              if (neighborX !== x && neighborY !== y) {
                const first = bitAt(top + y, left + x);
                const second = bitAt(top + neighborY, left + neighborX);
                const sideX = bitAt(top + y, left + neighborX);
                const sideY = bitAt(top + neighborY, left + x);
                const sharedCorner = touchesAtCorner(first, sideX, sideY, second);
                const separatedByDiagonal = first !== second && sideX < 0 && sideY < 0;
                if (!sharedCorner && !separatedByDiagonal) continue;
                seenCorner[color] = stamp;
              }
              seenShade[color] = stamp;
            }
          }
        }
        const shade = diagonalShadeByBit(bitAt(row, col)), other = 3 - shade;
        const penalty = color => 2 * Number(seenCorner[color] === stamp) + Number(seenShade[color] === stamp);
        shades[root] = penalty(other) < penalty(shade) ? other : shade;
      });
    }

    if (diagonal) assignDiagonalShades();
    else assignCellEdgeShades();
    const shadeAt = (row, col, bit) => row < top || row >= bottom || col < left || col >= right
      ? baseShade(bit) : shades[parents[(row - top) * stride + col - left]];
    scratch.region = {field, key, shadeAt};
    return shadeAt;
  }

  function paintDiagonalFill({x, y, bounds}, scale, width, height, shadeAt, output = words) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const priority = paintPriorities.get(output);
    const {W, H, val} = field;
    const {start, end, origin} = fieldColumns();
    const square = options.square;
    const cornerInset = Math.min(0.25, 0.75 / scale);
    const left = Math.max(0, Math.floor(x + bounds.left * scale));
    const right = Math.min(width, Math.ceil(x + bounds.right * scale));
    const top = Math.max(0, Math.floor(y + bounds.top * scale));
    const bottom = Math.min(height, Math.ceil(y + bounds.bottom * scale));

    function bitAt(row, col) {
      if (row < 0 || row >= H || col < start || col >= end) return -1;
      const column = sourceColumn(col + origin, W);
      const bit = val[row * W + column];
      return hiddenCheckerBits && hidesCheckerCell(row, column, bit) ? -1 : bit;
    }

    // Use the tile between four cell centers, the same geometry as the diagonal strokes.
    for (let py = top; py < bottom; py++) {
      const v = (py + sampleY - y) / scale;
      for (let px = left; px < right; px++) {
        const u = (px + sampleX - x) / scale;
        const col = square ? (u - v) * Math.SQRT1_2 : u;
        const row = square ? (u + v) * Math.SQRT1_2 : v;
        const c = Math.floor(col - 0.5), r = Math.floor(row - 0.5);
        const a = col - c - 0.5, b = row - r - 0.5;
        const nw = bitAt(r, c), ne = bitAt(r, c + 1);
        const sw = bitAt(r + 1, c), se = bitAt(r + 1, c + 1);
        let east = a >= 0.5, south = b >= 0.5;
        if (nw >= 0 && se === 1 - nw && ne < 0 && sw < 0) {
          east = south = a + b > 1;
        } else if (ne >= 0 && sw === 1 - ne && nw < 0 && se < 0) {
          south = b > a;
          east = !south;
        } else if (east === south ? touchesAtCorner(nw, ne, sw, se) : touchesAtCorner(ne, nw, se, sw)) {
          const edgeDistance = east === south ? Math.abs(a + b - 1) : Math.abs(a - b);
          if (edgeDistance < 0.5 + cornerInset) continue;
        }
        const bit = south ? (east ? se : sw) : (east ? ne : nw);
        if (bit >= 0) {
          const shade = shadeAt(r + Number(south), c + Number(east), bit);
          putPaintPixel(output, priority, py * width + px, screenInk(diagonalColors[2 - shade], true), 4);
        }
      }
    }
  }

  function paintBitContours(raster, scale, marks, regionShade, output = words, viewport = pixels) {
    const visible = visibleFieldCells(raster, scale, viewport);
    if (!visible) return;
    const {width, height} = viewport;
    const priority = paintPriorities.get(output), rank = regionShade ? 5 : 3;
    const {W, H, val} = field;
    const {x, y} = raster;
    const {start, end, origin, firstRow, lastRow, firstColumn, lastColumn} = visible;
    const only = !showContourFill && !showDiagonalFill && onlyPatternCells(), displayWidth = end - start;
    const square = options.square, axisScale = scale * (square ? Math.SQRT1_2 : 1);

    function bitAt(column, row) {
      if (raster.bounds.rowMap) {
        if (row<0 || row>=raster.bounds.rowMap.length) return -1;
        row=raster.bounds.rowMap[row];
      }
      if (column < start || column >= end || row < 0 || row >= H) return -1;
      const displayed = column - start;
      const col = sourceColumn(column + origin, W);
      const index = row * W + col;
      const bit = val[index];
      if (hiddenCheckerBits && hidesCheckerCell(row, col, bit)) return -1;
      if (bit < 0 || !only) return bit;
      return patternColor(marks, row * displayWidth + displayed, displayed, index, displayWidth, W) >= 0 ? bit : -1;
    }

    function drawBoundary(c0, r0, c1, r1, ink = contourInk) {
      ink = screenInk(ink, true);
      let x0 = Math.floor(x + axisScale * (square ? c0 + r0 : c0));
      let y0 = Math.floor(y + axisScale * (square ? r0 - c0 : r0));
      const x1 = Math.floor(x + axisScale * (square ? c1 + r1 : c1));
      const y1 = Math.floor(y + axisScale * (square ? r1 - c1 : r1));
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
      let error = dx - dy;
      for (;;) {
        if (x0 >= 0 && x0 < width && y0 >= 0 && y0 < height) putPaintPixel(output, priority, y0 * width + x0, ink, rank);
        if (x0 === x1 && y0 === y1) return;
        const twice = 2 * error;
        if (twice > -dy) {
          error -= dy;
          x0 += sx;
        }
        if (twice < dx) {
          error += dx;
          y0 += sy;
        }
      }
    }

    const columnFrom = Math.max(start, firstColumn - 1), columnTo = Math.min(end, lastColumn + 1);
    const rowFrom = Math.max(0, firstRow - 1), rowTo = Math.min(H, lastRow + 1);
    if (columnFrom >= columnTo || rowFrom >= rowTo) return;
    if (regionShade) {
      // Keep a separate stroke on each occupied side of the grid edge.
      const inset = Math.min(0.25, 0.6 / scale);
      for (let row = rowFrom; row < rowTo; row++) {
        let west = bitAt(columnFrom - 1, row), bit = bitAt(columnFrom, row);
        for (let column = columnFrom; column < columnTo; column++) {
          const east = bitAt(column + 1, row);
          if (bit >= 0 && (cellContourBits & (1 << bit))) {
            const ink = regionOutlineInks[regionShade(raster.bounds.rowMap?.[row] ?? row, column, bit) - 1];
            const left = column + inset, right = column + 1 - inset;
            const top = row + inset, bottom = row + 1 - inset;
            if (west !== bit) drawBoundary(left, top, left, bottom, ink);
            if (east !== bit) drawBoundary(right, top, right, bottom, ink);
            if (bitAt(column, row - 1) !== bit) drawBoundary(left, top, right, top, ink);
            if (bitAt(column, row + 1) !== bit) drawBoundary(left, bottom, right, bottom, ink);
          }
          west = bit;
          bit = east;
        }
      }
      return;
    }

    let upperCorners = new Uint8Array(columnTo - columnFrom + 1);
    let lowerCorners = new Uint8Array(upperCorners.length);
    const cornerReach = 0.5, cornerInset = Math.min(0.25, 0.75 / scale);

    function readCorners(corners, row) {
      let nw = bitAt(columnFrom - 1, row - 1), sw = bitAt(columnFrom - 1, row);
      for (let column = columnFrom; column <= columnTo; column++) {
        const ne = bitAt(column, row - 1), se = bitAt(column, row);
        const forward = touchesAtCorner(nw, ne, sw, se);
        const backward = touchesAtCorner(ne, nw, se, sw);
        corners[column - columnFrom] = Number(forward) | (Number(backward) << 1);
        nw = ne;
        sw = se;
      }
    }

    function drawCorner(column, row, dx, dy, ink) {
      drawBoundary(column + dx * cornerReach, row + dy * cornerInset,
        column + dx * cornerInset, row + dy * cornerReach, ink);
    }

    function drawContacts(corners, row) {
      for (let offset = 0; offset < corners.length; offset++) {
        const contact = corners[offset], column = columnFrom + offset;
        if (contact & 1) {
          drawCorner(column, row, -1, -1, contourInk);
          drawCorner(column, row, 1, 1, secondContourInk);
        }
        if (contact & 2) {
          drawCorner(column, row, 1, -1, contourInk);
          drawCorner(column, row, -1, 1, secondContourInk);
        }
      }
    }

    readCorners(upperCorners, rowFrom);
    for (let row = rowFrom; row < rowTo; row++) {
      readCorners(lowerCorners, row + 1);
      for (let column = columnFrom; column < columnTo; column++) {
        const leftCorner = column - columnFrom, rightCorner = leftCorner + 1;
        const contact = lowerCorners[rightCorner];
        const bit = bitAt(column, row);
        if (bit < 0) continue;
        const opposite = 1 - bit;
        const east = bitAt(column + 1, row), south = bitAt(column, row + 1);
        if (east === opposite) {
          const from = row + (upperCorners[rightCorner] ? cornerReach : 0);
          const to = row + 1 - (contact ? cornerReach : 0);
          drawBoundary(column + 1, from, column + 1, to);
        }
        if (south === opposite) {
          const from = column + (lowerCorners[leftCorner] ? cornerReach : 0);
          const to = column + 1 - (contact ? cornerReach : 0);
          drawBoundary(from, row + 1, to, row + 1);
        }
        if (south >= 0) continue;
        // The two empty corners of a staggered pair lie along its separating edge.
        if (east < 0 && bitAt(column + 1, row + 1) === opposite) {
          drawBoundary(column + 1.5, row + 0.5, column + 0.5, row + 1.5);
        }
        if (bitAt(column - 1, row) < 0 && bitAt(column - 1, row + 1) === opposite) {
          drawBoundary(column - 0.5, row + 0.5, column + 0.5, row + 1.5);
        }
      }
      drawContacts(upperCorners, row);
      [upperCorners, lowerCorners] = [lowerCorners, upperCorners];
    }
    drawContacts(upperCorners, rowTo);
  }

  function paintBitCenterGrid(context, raster, scale) {
    if (!showBitCenters || !showBitGrid || scale < bitGridMinScale) return;
    const visible = visibleFieldCells(raster, scale);
    if (!visible) return;
    const {firstColumn, lastColumn, firstRow, lastRow} = visible;
    const left = firstColumn * scale, right = lastColumn * scale;
    const top = firstRow * scale, bottom = lastRow * scale;
    if (left >= right || top >= bottom) return;
    const step = scale * bitCenterHoleSide;
    context.save();
    context.translate(raster.x, raster.y);
    if (!raster.unfold && options.square) context.rotate(-Math.PI / 4);
    context.lineWidth = 1;
    context.strokeStyle = "rgba(62,148,164,.65)";
    // A half-step offset puts grid lines on the edges of the central hole.
    context.beginPath();
    for (let x = left + step / 2; x < right; x += step) {
      context.moveTo(x, top);
      context.lineTo(x, bottom);
    }
    for (let y = top + step / 2; y < bottom; y += step) {
      context.moveTo(left, y);
      context.lineTo(right, y);
    }
    context.stroke();
    context.restore();
  }

  function paintWaveDigitPixel(pixels, index, x, y, centerX, centerY, glyphPixel, bit) {
    const column = Math.floor((x - Math.round(centerX - 1.5 * glyphPixel)) / glyphPixel);
    const row = Math.floor((y - Math.round(centerY - 2.5 * glyphPixel)) / glyphPixel);
    if (column < 0 || column > 2 || !(digitRows[bit][row] & (4 >> column))) return;
    const ink = pixels[index];
    if (!(ink >>> 24)) return;
    const brightness = 299 * (ink & 255) + 587 * ((ink >>> 8) & 255) + 114 * ((ink >>> 16) & 255);
    pixels[index] = brightness < 128000 ? lightDigit : darkDigit;
  }

  function paintFieldBitMarks(raster, scale, target = pixels) {
    if (!renderingPhaseSource && !activeWaveBlock && screenDifference?.field === field) return;
    const visible = visibleFieldCells(raster, scale, target);
    if (!visible) return;
    const {x, y} = raster;
    const {width, height, data} = target;
    const targetWords = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    const holeFocusMask = !renderingPhaseSource && screenHoleFocus !== null ? target.focusMask ?? holeFocusMasks.get(data.buffer) : null;
    const {W, val} = field;
    const {origin, firstRow, lastRow, firstColumn, lastColumn} = visible;
    const {unfold} = raster;
    const parity = renderedRowParity(unfold ? 0 : fieldRowOrigin());
    const square = !unfold && options.square, diagonal = Math.SQRT1_2;
    const glyphPixel = Math.floor(scale / 7);
    const reach = scale * (square ? Math.SQRT2 : 1) / 4;
    const innerReach = scale * bitCenterHoleSide * (square ? Math.SQRT2 : 1) / 2;

    for (let row = firstRow; row < lastRow; row++) {
      const line = raster.bounds.rowMap?.[row] ?? row;
      if (!raster.selection && parity >= 0 && (line & 1) !== parity) continue;
      const offset = unfold?.reverseRows ? unfold.sourceHeight - 1 - line : line;
      for (let column = firstColumn; column < lastColumn; column++) {
        let bit;
        if (raster.selection) {
          bit = selectedFieldBit(raster.selection, row, column);
          if (bit < 0) continue;
        } else {
          const displayed = column + origin;
          const col = unfold ? (unfold.reverseColumns ? W - 1 - displayed : displayed) : sourceColumn(displayed, W);
          const sourceRow = unfold ? unfold.tops[col] + offset : line;
          if (unfold && (unfold.tops[col] < 0 || sourceRow >= unfold.block.endRow)) continue;
          bit = val[sourceRow * W + col];
          if (bit < 0 || (hiddenCheckerBits && hidesCheckerCell(sourceRow, col, bit))) continue;
          if (unfold?.xor && val[(unfold.block.firstRow + line) * W + displayed] === 1) bit ^= 1;
        }
        const centerX = x + scale * (square ? (column + row + 1) * diagonal : column + 0.5);
        const centerY = y + scale * (square ? (row - column) * diagonal : row + 0.5);
        let px = Math.floor(centerX), py = Math.floor(centerY);
        if (showBitCenters) {
          px = clamp(px, 0, width - 1);
          py = clamp(py, 0, height - 1);
        } else if (px < 0 || px >= width || py < 0 || py >= height) continue;
        if (holeFocusMask && !holeFocusMask[py * width + px]) continue;
        const sample = 4 * (py * width + px);
        if (!data[sample + 3]) continue;
        if (showBitCenters) {
          const ink = targetWords[py * width + px] ^ 0x00ffffff;
          const first = Math.max(0, Math.ceil(centerY - reach - 0.5));
          const end = Math.min(height, Math.ceil(centerY + reach - 0.5));
          const innerTop = Math.ceil(centerY - innerReach - 0.5);
          const innerBottom = Math.ceil(centerY + innerReach - 0.5);
          for (let gy = first; gy < end; gy++) {
            const distance = square ? Math.abs(gy + 0.5 - centerY) : 0;
            const halfWidth = reach - distance;
            const left = Math.max(0, Math.ceil(centerX - halfWidth - 0.5));
            const right = Math.min(width, Math.ceil(centerX + halfWidth - 0.5));
            if (left >= right) continue;
            const rowStart = gy * width;
            if (bit === 1 || gy < innerTop || gy >= innerBottom) {
              targetWords.fill(ink, rowStart + left, rowStart + right);
              continue;
            }
            const innerHalfWidth = Math.max(0, innerReach - distance);
            const innerLeft = clamp(Math.ceil(centerX - innerHalfWidth - 0.5), left, right);
            const innerRight = clamp(Math.ceil(centerX + innerHalfWidth - 0.5), left, right);
            targetWords.fill(ink, rowStart + left, rowStart + innerLeft);
            targetWords.fill(ink, rowStart + innerRight, rowStart + right);
          }
          continue;
        }
        const brightness = 299 * data[sample] + 587 * data[sample + 1] + 114 * data[sample + 2];
        const ink = brightness < 128000 ? lightDigit : darkDigit;
        const glyph = digitRows[bit];
        const glyphLeft = Math.round(centerX - 1.5 * glyphPixel);
        const glyphTop = Math.round(centerY - 2.5 * glyphPixel);
        for (let line = 0; line < glyph.length; line++) {
          const y0 = Math.max(0, glyphTop + line * glyphPixel);
          const y1 = Math.min(height, glyphTop + (line + 1) * glyphPixel);
          for (let dot = 0; dot < 3; dot++) {
            if (!(glyph[line] & (4 >> dot))) continue;
            const x0 = Math.max(0, glyphLeft + dot * glyphPixel);
            const x1 = Math.min(width, glyphLeft + (dot + 1) * glyphPixel);
            if (x0 >= x1) continue;
            for (let gy = y0; gy < y1; gy++) targetWords.fill(ink, gy * width + x0, gy * width + x1);
          }
        }
      }
    }
  }

  function fixedTriangleCornerPhases() {
    // With a fixed base and even depth, both starting corners are on the odd
    // checkerboard. Only phases (1,0) and (0,1) can contain triangle bits.
    return !hubScene && !hubFour && !fractalActive() && !isHorizontal() && !isVertical() &&
      options.triangleOnly && triangleSide()==="both" && !options.square &&
      options.vertexRoute==="lower" && !options.vertexAntistep && !options.vertexBothSides &&
      !openFieldWidth && !openFieldHeight && !options.joinLeft && !options.joinRight &&
      depth%2===0 && field?.W===2*depth-1 && field.H===field.W && options.buildMode==="xnor";
  }

  function singleCornerRhomb() {
    return fixedTriangleCornerPhases() && options.cornerRhombBlend==="off";
  }

  function liveCornerRhombs() {
    return options.cornerPhases && options.cornerRhombs && !frameSequenceActive() && !view.gifCrop.enabled &&
      selectedAssembly!=="four" && !isolatedAssembly();
  }

  function liveRhombStudy() {
    return liveCornerRhombs() && singleCornerRhomb();
  }

  function liveRhombPair() {
    return draftTwo && mainTab && !fieldWave?.values && liveCornerRhombs() &&
      options.cornerRhombBlend === "off" && !singleCornerRhomb();
  }

  function rhombPairSource(bounds) {
    const full = fullFieldBounds();
    return {left:Math.floor(Math.max(bounds.left, full.left)), top:Math.floor(Math.max(bounds.top, full.top)),
      right:Math.ceil(Math.min(bounds.right, full.right)), bottom:Math.ceil(Math.min(bounds.bottom, full.bottom))};
  }

  function liveTriangleCorners() {
    return options.cornerPhases && !options.cornerGrid && !options.cornerRhombs && !frameSequenceActive() &&
      !view.gifCrop.enabled && selectedAssembly!=="four" && !isolatedAssembly() && fixedTriangleCornerPhases();
  }

  function liveCornersDownStudy(scale) {
    return options.cornerTipsDown && liveTriangleCorners() &&
      (scale ?? selectedFieldScale(projectedBounds())) < 1;
  }

  function liveFixedStudy() {
    return !fieldWave?.values && (liveRhombStudy() || liveCornersDownStudy());
  }

  function rhombBlendActive() {
    return options.cornerPhases && options.cornerRhombs && options.cornerRhombBlend!=="off" && !singleCornerRhomb();
  }

  function fullPhaseLayout() {
    return options.cornerPhases && (options.cornerGrid || options.cornerRhombs);
  }

  function composeCornerPhases(output, geometry, marks, source = output) {
    const {width,height,scale,bounds,x,y}=geometry;
    if (geometry.rhombPair) {
      // Each phase samples the same lattice. Reuse identical windows within
      // this frame without allocating a full N × N image on large fields.
      let last;
      return window.MayatnikRhombCornerPhases.composeRhombViewport(output, geometry, rhombPairSource(bounds),
        (left, top, sw, sh) => {
          if (last?.left === left && last.top === top && last.width === sw && last.height === sh) return last.words;
          if (!pairRaster || pairRaster.words.length < sw*sh) pairRaster = {words:new Uint32Array(sw*sh)};
          if (!pairRaster.samples || pairRaster.samples.columns.length < sw) pairRaster.samples = createFlatSamples(sw,true);
          const {words,samples} = pairRaster;
          const box = {left,top,right:left+sw,bottom:top+sh};
          paintFieldColors(fieldRaster(-left,-top,1,box),1,sw,sh,marks,words,samples);
          last = {left,top,width:sw,height:sh,words};
          return words;
        });
    }
    const native=scale===1 && Number.isInteger(x) && Number.isInteger(y);
    const single=options.cornerRhombs && singleCornerRhomb();
    const wholeSingle=single && geometry.wholeSingle;
    const mirrorGrid=options.cornerGrid && options.cornerGridMirrorBottom;
    const wholeField=mirrorGrid || wholeSingle || geometry.wholePair || geometry.cornersStudy;
    const mixed = rhombBlendActive();
    const inputBits = mixed ? paintBitPlanes.get(source) ?? paintBitPlanes.get(output) : null;
    const inputRanks = mixed ? paintPriorities.get(source) ?? paintPriorities.get(output) : null;
    if(native && options.cornerGrid && !options.cornerRhombs && !mirrorGrid) {
      return window.MayatnikRhombCornerPhases.compose(output,width,height,source,width,height,-x,-y,true);
    }
    // Join the triangles themselves, without copying viewport letterboxing into
    // each half; recording crops and the visible field intersection still apply.
    const fieldBounds=options.cornerRhombs || wholeField ? fullFieldBounds() : bounds;
    const left=wholeField ? fieldBounds.left : Math.max(Math.floor(bounds.left),Math.floor(fieldBounds.left),Math.floor(-x/scale));
    const top=wholeField ? fieldBounds.top : Math.max(Math.floor(bounds.top),Math.floor(fieldBounds.top),Math.floor(-y/scale));
    const right=wholeField ? fieldBounds.right : Math.min(Math.ceil(bounds.right),Math.ceil(fieldBounds.right),Math.ceil((width-x)/scale));
    const bottom=mirrorGrid ? fieldBounds.bottom : wholeField ? depth : Math.min(Math.ceil(bounds.bottom),single ? depth : Math.ceil(fieldBounds.bottom),Math.ceil((height-y)/scale));
    const sw=right-left,sh=bottom-top;
    if(sw<2 || sh<2) return [];
    if(!cornerSourceImage || cornerSourceImage.width!==sw || cornerSourceImage.height!==sh) {
      cornerSourceImage=new ImageData(sw,sh);cornerSourceWords=new Uint32Array(cornerSourceImage.data.buffer);
      cornerSourceSamples=createFlatSamples(sw,true);
    }
    const sourceFits=left+x>=0 && top+y>=0 && right+x<=width && bottom+y<=height;
    if(native && !geometry.wholePair && sourceFits && (!mixed || (inputBits && inputRanks))) {
      let sourceBits, sourceRanks;
      if(mixed) {
        sourceBits = paintBitPlanes.get(cornerSourceWords);
        sourceRanks = paintPriorities.get(cornerSourceWords);
        if (!sourceBits) {
          sourceBits = new Int8Array(sw * sh);
          paintBitPlanes.set(cornerSourceWords, sourceBits);
        }
        if (!sourceRanks) {
          sourceRanks = new Uint8Array(sw * sh);
          paintPriorities.set(cornerSourceWords, sourceRanks);
        }
      }
      for(let row=0;row<sh;row++) {
        const at=(top+y+row)*width+left+x;
        cornerSourceWords.set(source.subarray(at,at+sw),row*sw);
        if (mixed) {
          sourceBits.set(inputBits.subarray(at, at + sw), row * sw);
          sourceRanks.set(inputRanks.subarray(at, at + sw), row * sw);
        }
      }
    } else {
      const box={left,top,right,bottom},raster=fieldRaster(-left,-top,1,box);
      paintFieldColors(raster,1,sw,sh,marks,cornerSourceWords,cornerSourceSamples);
    }
    const blend = mixed ? {
      mode:options.cornerRhombBlend,
      bits:paintBitPlanes.get(cornerSourceWords), ranks:paintPriorities.get(cornerSourceWords),
      palette:[screenInk(colorWords[0], false, 0), screenInk(colorWords[1], false, 1)],
      baseRank:baseBitRank + 1,
      paintOnly:onlyPatternCells() || onlyContourCells(),
      invertRows:!renderingPhaseSource && (alternateRowColors || (fractalActive() && alternateFractalTiers))
    } : null;
    const gridLayout=options.cornerGridBottomFirst ? "grid-mirror-bottom-first" : "grid-mirror-bottom";
    const layout=mirrorGrid ? gridLayout : geometry.cornersStudy ? "corners-down-study" :
      wholeSingle ? "rhomb-study" : single ? "single-rhomb" : options.cornerRhombs ? "rhombs" : options.cornerGrid;
    let reflected = null;
    if (geometry.mirrorRhombCrop) {
      const fullLeft = Math.floor(fieldBounds.left);
      const fullTileWidth = Math.ceil((Math.ceil(fieldBounds.right) - fullLeft) / 2);
      const tileWidth = Math.ceil(sw / 2);
      // Each phase pair rotates on the complete two-cell lattice. Reflect the
      // sampling window on that lattice, keeping its column parity and width.
      const reflectedLeft = 2 * (fullLeft + fullTileWidth - tileWidth) - left;
      if (reflectedLeft !== left) {
        if (reflectedCornerRaster?.width !== sw || reflectedCornerRaster.height !== sh) {
          reflectedCornerRaster = {width:sw, height:sh, words:new Uint32Array(sw*sh), samples:createFlatSamples(sw,true)};
        }
        const reflectedBounds = {left:reflectedLeft, top, right:reflectedLeft+sw, bottom};
        const {words, samples} = reflectedCornerRaster;
        paintFieldColors(fieldRaster(-reflectedLeft,-top,1,reflectedBounds),1,sw,sh,marks,words,samples);
        reflected = {words, bits:paintBitPlanes.get(words), ranks:paintPriorities.get(words)};
      }
    }
    return window.MayatnikRhombCornerPhases.compose(output,width,height,cornerSourceWords,sw,sh,left,top,layout,blend,reflected);
  }

  function statisticsContourRows() {
    const {W, H} = field;
    // Multiple moving shapes may leave bits anywhere, outside the ordinary pendulum.
    if (activeWaveBlock || builder?.active) {
      return new Map(Array.from({length:H}, (_, row) => [row, [[0, W - 1]]]));
    }
    const four = selectedAssembly === "four";
    const triangle = !four && upperTriangleOnly();
    const height = four ? H : triangle ? depth : rhombRows();
    const upperHeight = four ? Math.ceil(H / 2) : depth;
    const sources = four ? [{center: horizontalCenter(), top: 0}] : sourceRhombs();
    const side = four ? "both" : triangleSide();
    const foldX = !four && foldsPassHorizontally();
    const foldY = !four && narrowVertical();
    const map = MayatnikEdgeFlow.mapColumn;
    const ranges = new Map();

    function addRange(row, left, right) {
      if (left > right) return;
      if (!ranges.has(row)) ranges.set(row, []);
      ranges.get(row).push([left, right]);
    }

    for (const {center, top, half} of sources) {
      const start = half === "lower" ? upperHeight : 0;
      const end = half === "upper" ? upperHeight : height;
      for (let offset = start; offset < end; offset++) {
        const row = foldY ? map(top + offset, H, !routeWrapY) : top + offset;
        if (row < 0 || row >= H) continue;
        const radius = offset < upperHeight ? offset : height - 1 - offset;
        const left = center - (side === "right" ? 0 : radius);
        const right = center + (side === "left" ? 0 : radius);
        if (!foldX || (left >= 0 && right < W)) {
          addRange(row, Math.max(0, left), Math.min(W - 1, right));
        } else if (W === 1 || (routeWrap && right - left + 1 >= W)) {
          addRange(row, 0, W - 1);
        } else if (routeWrap) {
          const wrappedLeft = map(left, W), wrappedRight = map(right, W);
          if (wrappedLeft <= wrappedRight) addRange(row, wrappedLeft, wrappedRight);
          else {
            addRange(row, 0, wrappedRight);
            addRange(row, wrappedLeft, W - 1);
          }
        } else {
          // Reflection maps a contiguous segment to a contiguous segment, with
          // possible extrema where it touches either edge of the field.
          const edge = W - 1, period = 2 * edge;
          const a = map(left, W, true), b = map(right, W, true);
          const touchesLeft = Math.ceil(left / period) * period <= right;
          const touchesRight = Math.ceil((left - edge) / period) * period + edge <= right;
          addRange(row, touchesLeft ? 0 : Math.min(a, b), touchesRight ? edge : Math.max(a, b));
        }
      }
    }
    return ranges;
  }

  function setStatisticsVisible(visible) {
    if (showStatistics === visible && options.showFrameInfo === visible) return;
    showStatistics = visible;
    options.showFrameInfo = visible;
    syncEdgeButtons();
    save();
    redraw();
  }

  function mountStatisticsScrolling() {
    for (const scroller of statisticsPanel.querySelectorAll(".romb-info-scroll")) {
      const arrows = [-1, 1].map(direction => {
        const arrow = document.createElement("button");
        const action = direction < 0 ? "вверх" : "вниз";
        arrow.type = "button";
        arrow.className = "romb-info-arrow";
        arrow.dataset.direction = String(direction);
        arrow.textContent = direction < 0 ? "▲" : "▼";
        arrow.hidden = true;
        arrow.setAttribute("aria-controls", scroller.id);
        arrow.setAttribute("aria-label", "Прокрутить " + action + " · " + scroller.getAttribute("aria-label"));
        arrow.addEventListener("click", () => {
          scroller.scrollBy(0, direction * Math.max(24, Math.round(scroller.clientHeight * .65)));
        });
        scroller.parentElement.append(arrow);
        return arrow;
      });
      function update() {
        const range = scroller.scrollHeight - scroller.clientHeight;
        const overflow = range > 1;
        for (const arrow of arrows) arrow.hidden = !overflow;
        arrows[0].disabled = scroller.scrollTop <= 1;
        arrows[1].disabled = scroller.scrollTop >= range - 1;
        scroller.tabIndex = overflow ? 0 : -1;
      }
      const size = new ResizeObserver(update);
      size.observe(scroller);
      size.observe(scroller.firstElementChild);
      scroller.addEventListener("scroll", update, {passive:true});
      update();
    }
  }

  function describePlayback(wave, sources) {
    if (!fieldReadout || !showStatistics) return;
    const n = Number(size.value);
    const dimensions = axis => {
      const x = axis === "x", open = x ? openFieldWidth : openFieldHeight;
      const lengths = new Set((sources || [field]).map(source => x ? source.W : source.H));
      return [...lengths].map(length => {
        if (open) return length + " · без ограничения";
        if (!builder?.active && !fractalActive() && selectedAssembly !== "four" &&
            (usesVertexRoute() || (x ? isHorizontal() : isVertical()))) {
          const choice = x ? width : heightFactor;
          if (choice.value === "fraction" && length === fractionLength(n, fractions[axis])) {
            return length + " = ⌊" + fractionLabel(axis) + "⌋";
          }
          const formula = x ? widthPresetLabel(choice.value) : choice.selectedOptions[0]?.textContent;
          if (Number(choice.value) && length === fieldLength(n, Number(choice.value),
              x ? presetWidthSubtractsOne(choice.value, widthSubtractOne) : undefined)) return length + " = " + formula;
        }
        return window.MayatnikRhombBuilder?.inRows(length, n) ?? String(length);
      }).join(" / ");
    };
    const free = builder?.active, fractal = fractalActive(), four = selectedAssembly === "four";
    const figure = free ? "Фигур " + builder.count : fractal ? "Фрактал" :
      four ? "Четыре ромба" : options.triangleOnly ?
        ({left:"Левый треугольник",right:"Правый треугольник"}[triangleSide()] || "Треугольник") : "Ромб";
    const vertex = {ordinary:"Обычный", cw:"По часовой ↻", ccw:"Против часовой ↺", lower:"Левая ↔ правая",
      baseUp:"Снизу вверх ↑", topSides:"Верх ↔ бока", cwRhomb:"Ромб ↻", opposing:"Встречный обход"};
    const axisText = (key, active, mode) => {
      if (!active || free || four) return "—";
      const name = {pendulum:"Маятник",recenter:"К центру ↺",sync:"Подряд",double:"2 подряд",inward:"Навстречу"}[mode];
      return name + (options.triangleOnly ? "" : splitAxis(key) ? " · врозь" : " · вместе");
    };
    const border = (open, wrap) => open ? "без края" : wrap ? "сквозной" : "отражение";
    const edges = [];
    if (isHorizontal()) edges.push("X " + border(openFieldWidth,currentWrap()));
    if (isVertical()) edges.push("Y " + border(openFieldHeight,currentWrapY()));
    const route = free ? "По фигурам" : four ? "Четыре ромба" : fractal ? "Уровень " + options.fractalLevel :
      vertex[options.vertexRoute];
    const routeExtras = !free && !four && usesVertexRoute()
      ? [options.vertexAntistep && "антиход", usesVertexSides() && "обе стороны"].filter(Boolean) : [];
    const direction = wave ? wave.direction === "up" ? "↑ снизу вверх" : "↓ сверху вниз" :
      free ? "По фигурам" : isJoint() ? routeNames[jointRoute?.value || "cw"] :
      four || fractal || (!isHorizontal() && !isVertical()) ? "—" :
      (isVertical() ? "↕ по вертикали" : "↔ по горизонтали");
    setStatisticsValues({
      figure, baseSize:String(n), fieldWidth:dimensions("x"), fieldHeight:dimensions("y"),
      routing:[route,...routeExtras].join(" · "), axisX:axisText("x",isHorizontal(),horizontalMode()), axisY:axisText("y",isVertical(),verticalMotion.value),
      direction, boundary:wave ? wave.wrapRows ? "Кольцо строк" : "Открытый" :
        free || four ? "—" : edges.join(" · ") || "—",
      contact:free || four || fractal ? "—" : bounceActive() ?
        (insideBounceActive() ? outerBounceActive() ? "Отскок с двух сторон" : "Отскок внутри" : "Отскок снаружи") :
        pairedMotion() && currentReverse() ? "Разворот" : "—",
      axes:options.searchAxes ? "Включён" : "—",
      paintArea:options.patternColors ? patternArea.selectedOptions[0].textContent : "—",
      phases:multiplePhaseView() ? ({grid:"По экрану",free:"Конструктор",manual:"Вручную",column:"Столбец"}[halfPhaseLayout] || "Фазы") : "—",
      step:String(stepCount()), assembly:assemblyNames[selectedAssembly] || "—",
      layer:wave ? "Аниматрица · " + wave.rule.toUpperCase() : free ? "Конструктор" : bookEnabled ? "Книга" : "Маятник"
    });
  }

  function shadeUnusedControls(on) {
    const controls = byId("romb-controls");
    for (const item of controls.querySelectorAll("[data-readout-dim]")) item.removeAttribute("data-readout-dim");
    if (!on) return;
    const groups = playbackGroupActivity();
    const selected = {
      "romb-size":true, "romb-width":isHorizontal() || usesVertexRoute(),
      "romb-height":isVertical() || usesVertexRoute(), "romb-route":isJoint(),
      "romb-horizontal-motion":isHorizontal(), "romb-vertical-motion":isVertical(),
      "romb-pattern-area":!patternArea.disabled, "romb-area-fill-palette":options.largeAreaFill,
      "romb-hole-count-palette":options.colorHoleCounts
    };
    const paintGaps = options.fillBetween || options.fillBetweenFour;
    for (const group of controls.querySelectorAll(":scope > [data-romb-group]:not([hidden])")) {
      const key = group.dataset.rombGroup;
      const enabled = groups[key] !== false;
      if (!enabled && !(usesVertexRoute() && ["horizontal", "vertical"].includes(key))) {
        group.querySelector(".romb-group-panel")?.setAttribute("data-readout-dim","");
        continue;
      }
      for (const item of group.querySelectorAll(".romb-group-content :is(button,summary,input,select:not([hidden]))")) {
        if (item.hidden) continue;
        const picker = item.closest("[data-romb-picker]")?.dataset.rombPicker;
        let active = item.matches('[aria-pressed="true"], :checked');
        if (item.matches("summary")) active = selected[picker] ?? !!item.nextElementSibling?.querySelector('[aria-pressed="true"]');
        if (item.matches("input,select")) active = true;
        if (item.matches("#romb-hole-count-max,#romb-hole-count-shift")) active = options.colorHoleCounts;
        if (item.id === "romb-area-fill-min") active = options.largeAreaFill;
        if (item.id === "romb-fractal-lower-rate") active = options.fractalLower;
        if (item.closest("#romb-cell-contour-zero,#romb-cell-contour-one")) active &&= showCellContours;
        if (item.closest("#romb-contour-fill-zero,#romb-contour-fill-one")) active &&= showContourFill;
        if (item.matches("#romb-fill-between-vertical,#romb-fill-between-horizontal")) active &&= paintGaps;
        if (item.matches("[data-romb-color-axis],#romb-pattern-only,#romb-pattern-transitions")) active &&= options.patternColors;
        if (item.id === "romb-builder") active = !!builder?.editing;
        if (item.id === "romb-width-minus-one") active &&= !!Number(width.value);
        if (item.id === "romb-vertex-ordinary" && builder?.active) active = false;
        const used = (enabled || selected[picker] && item.matches("summary")) && active &&
          !item.matches(':disabled,[aria-disabled="true"]');
        item.toggleAttribute("data-readout-dim", !used);
      }
    }
  }

  function mountReadoutWindow() {
    const dialog = document.createElement("dialog");
    dialog.id = "romb-readout-window";
    dialog.setAttribute("aria-labelledby", "romb-field-readout-title");
    fieldReadout.before(dialog);
    dialog.append(fieldReadout);
    const close = () => setStatisticsVisible(false);
    dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
    dialog.addEventListener("keydown", event => event.stopPropagation());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom) close();
    });
    fieldReadout.addEventListener("pointerenter", () => shadeUnusedControls(true));
    fieldReadout.addEventListener("pointerleave", event => {
      if (event.pointerType !== "touch") shadeUnusedControls(false);
    });
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "romb-readout-close";
    closeButton.setAttribute("aria-label", "Закрыть сведения");
    closeButton.textContent = "×";
    closeButton.addEventListener("click", close);
    fieldReadout.append(closeButton);
    const summary = document.createElement("div");
    summary.className = "romb-motion-summary";
    for (const entries of [
      {layer:"Режим",routing:"Ход",axisX:"Горизонталь",axisY:"Вертикаль",contact:"При встрече"},
      {baseSize:"Размер N",fieldWidth:"Ширина, бит",fieldHeight:"Высота, строк",figure:"Фигура",phases:"Фазы"},
      {direction:"Направление",boundary:"Край",step:"Шаг плеера",assembly:"Сборка",axes:"Поиск осей"}
    ]) {
      const list = document.createElement("dl");
      for (const [key,label] of Object.entries(entries)) {
        const row = document.createElement("div");
        row.appendChild(document.createElement("dt")).textContent = label;
        const value = row.appendChild(document.createElement("dd"));
        value.dataset.statistic = key;
        fieldReadoutValues.set(key,value);
        list.append(row);
      }
      summary.append(list);
    }
    byId("romb-field-readout-title").after(summary);
  }

  function mountFieldReadout() {
    if (!fieldReadout) return;
    mountReadoutWindow();
    for (const side of ["left", "center", "right"]) {
      const group = "romb-info-" + side;
      const source = statisticsPanel.querySelector("." + group);
      const column = document.createElement("div");
      column.className = group;
      const charts = source.querySelector(".romb-bit-charts");
      if (charts) column.append(charts.cloneNode(true));
      const list = source.querySelector("dl").cloneNode(true);
      if (side==="right") {
        list.insertAdjacentHTML("beforeend",'<div><dt>Раскраска осей</dt><dd data-statistic="paintArea"></dd></div>');
        list.insertAdjacentHTML("beforeend",'<div class="rb-total"><dt>Записано</dt><dd data-statistic="written"></dd></div>'+
          '<div class="rb-total"><dt>Заполнение</dt><dd data-statistic="coverage"></dd></div>');
      }
      column.append(list);
      for (const element of list.querySelectorAll("[data-statistic]")) fieldReadoutValues.set(element.dataset.statistic, element);
      if (source.contains(statisticsColors)) {
        fieldReadoutColors = statisticsColors.cloneNode(false);
        fieldReadoutColors.removeAttribute("id");
        column.append(fieldReadoutColors);
      }
      if (source.contains(statisticsHoleColors)) {
        fieldReadoutHoleColors = statisticsHoleColors.cloneNode(true);
        fieldReadoutHoleColors.removeAttribute("id");
        fieldReadoutHoleColors.addEventListener("click", selectStatisticsHole);
        column.append(fieldReadoutHoleColors);
      }
      fieldReadout.append(column);
    }
    fieldReadout.hidden = !showStatistics;
    new IntersectionObserver(([entry]) => {
      if (fieldReadoutVisible === entry.isIntersecting) return;
      fieldReadoutVisible = entry.isIntersecting;
      redraw();
    }).observe(fieldReadout);
  }

  function positionStatisticsPanel() {
    if (!statisticsPanel || statisticsPanel.hidden || !statisticsButton) return;
    const button = statisticsButton.getBoundingClientRect();
    const tipX = button.left + 1, tipY = button.top + button.height / 2;
    const width = Math.max(1, Math.min(draftTwo ? 480 : 620, tipX - 8));
    const height = Math.max(1, Math.min(draftTwo ? 390 : 540, innerHeight - 16));
    const top = clamp(tipY - height / 2, 8, Math.max(8, innerHeight - height - 8));
    const anchor = clamp(tipY - top, 0, height);
    statisticsPanel.style.left = tipX - width + "px";
    statisticsPanel.style.top = top + "px";
    statisticsPanel.style.width = width + "px";
    statisticsPanel.style.height = height + "px";
    statisticsPanel.querySelector("polygon").setAttribute("points", "500,0 1000," + 1000 * anchor / height + " 500,1000 0,500");
    const shareHeight = Math.min(draftTwo ? 34 : 44, height * .13);
    statisticsPanel.style.setProperty("--info-share-height", shareHeight + "px");
    statisticsPanel.style.setProperty("--info-share-width", width * shareHeight / Math.max(anchor, height / 2) + "px");
    // Fit the columns to the outline at their outer edges (16% and 84% in Draft 2).
    const sideSpan = draftTwo ? .32 : .24;
    const sidePad = draftTwo ? 5 : 8;
    const leftTop = height * (1 - sideSpan) / 2 + sidePad;
    const leftBottom = leftTop + height * sideSpan - 2 * sidePad;
    const rightTop = anchor * (1 - sideSpan) + sidePad;
    const rightBottom = rightTop + height * sideSpan - 2 * sidePad;
    const sharedTop = Math.max(leftTop, rightTop), sharedBottom = Math.min(leftBottom, rightBottom);
    const columns = {
      left: sharedBottom - sharedTop >= 60 ? [sharedTop, sharedBottom] : [leftTop, leftBottom],
      center: [Math.max(height * .13 + 8, anchor * .26 + 8, shareHeight + 18),
        Math.min(height * .87, height * .74 + anchor * .26) - 8],
      right: sharedBottom - sharedTop >= 60 ? [sharedTop, sharedBottom] : [rightTop, rightBottom]
    };
    for (const [name, [start, end]] of Object.entries(columns)) {
      statisticsPanel.style.setProperty("--info-" + name + "-top", start + "px");
      statisticsPanel.style.setProperty("--info-" + name + "-height", Math.max(1, end - start) + "px");
    }
  }

  function statisticsColorHex(ink) {
    return "#" + [0, 8, 16].map(shift => ((ink >>> shift) & 255).toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  function updateStatisticsColors(counts) {
    const entries = [...counts].sort(([a, first], [b, second]) => second - first || a - b);
    const rows = entries.map(([ink, count]) => {
      const hex = statisticsColorHex(ink);
      const line = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.className = "romb-info-swatch";
      swatch.style.backgroundColor = hex;
      swatch.setAttribute("aria-hidden", "true");
      line.append(swatch, hex + " · " + formatter.format(count));
      return line;
    });
    statisticsColors.hidden = !rows.length;
    statisticsColors.replaceChildren(...rows);
    if (fieldReadoutColors) {
      fieldReadoutColors.hidden = !rows.length;
      fieldReadoutColors.replaceChildren(...rows.map(row => row.cloneNode(true)));
    }
  }

  function selectStatisticsHole(event) {
    const item = event.target.closest("button[data-romb-hole-color]");
    if (!item || !options.colorHoleCounts) return;
    const color = Number(item.dataset.rombHoleColor);
    setHoleColorFocus(holeColorFocus === color ? null : color);
  }

  function setHoleColorFocus(color) {
    if (color === holeColorFocus) return;
    holeColorFocus = color;
    statisticsState = null;
    redraw();
  }

  function updateStatisticsHoleColors(colors) {
    if (options.colorHoleCounts && holeColorFocus !== null && !colors.has(holeColorFocus)) {
      colors.set(holeColorFocus, 0);
    }
    const sorted = [...colors.keys()].sort((a, b) => a - b);
    for (const section of [statisticsHoleColors, fieldReadoutHoleColors]) {
      if (!section) continue;
      section.hidden = !options.colorHoleCounts;
      section.querySelector(".romb-info-hole-empty").hidden = sorted.length > 0;
      const list = section.querySelector("ul");
      const current = new Map(Array.from(list.children, row => [Number(row.firstElementChild.dataset.rombHoleColor), row]));
      for (const [index, color] of sorted.entries()) {
        const hex = statisticsColorHex(color);
        let row = current.get(color);
        if (!row) {
          row = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "gz-hx romb-info-hole-color";
          button.dataset.rombHoleColor = String(color);
          const swatch = document.createElement("span"), label = document.createElement("span");
          swatch.className = "romb-info-swatch";
          swatch.style.backgroundColor = hex;
          swatch.setAttribute("aria-hidden", "true");
          label.className = "gz-nm";
          button.append(swatch, label);
          row.append(button);
        }
        current.delete(color);
        const button = row.firstElementChild, label = button.lastElementChild;
        const caption = hex + " · " + formatter.format(colors.get(color));
        if (label.textContent !== caption) label.textContent = caption;
        button.setAttribute("aria-pressed", String(holeColorFocus === color));
        if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
      }
      for (const row of current.values()) row.remove();
    }
  }

  function setStatisticsValues(values) {
    for (const [key, value] of Object.entries(values)) {
      const primary = statisticsValues.get(key), readout = fieldReadoutValues.get(key);
      if (primary && primary.textContent !== value) primary.textContent = value;
      if (readout && readout.textContent !== value) readout.textContent = value;
    }
  }

  function updateStatistics(marks, collect = false) {
    if (!statisticsPanel) return;
    const visible = showStatistics && !hubScene && !fieldReadout;
    statisticsPanel.hidden = !visible;
    if (!visible && !(showStatistics && fieldReadoutVisible)) {
      statisticsState = null;
      return;
    }
    positionStatisticsPanel();
    const lap = cycle?.lap ?? 0;
    const strobePhase = strobeRendering && (strobePaint || strobeBits);
    const swapBitCounts = draftTwo && !strobeAuto && strobeRendering && strobeBits;

    if (!collect && statisticsState?.field === field && statisticsState.frame === frame && statisticsState.lap === lap &&
        statisticsState.revision === statisticsPaintRevision && statisticsState.strobePhase === strobePhase &&
        statisticsState.swapBitCounts === swapBitCounts && statisticsState.palette === colorKey) return;
    if (!collect) statisticsState = {field, frame, lap, revision:statisticsPaintRevision, strobePhase, swapBitCounts, palette:colorKey};
    const {W, H, val} = field;
    const footprint = statisticsContourRows();
    const paint = selectedAssembly !== "four" && (options.apexPaint || options.triangleLevels || options.colorHoleCounts || options.markRepeats ||
      options.patternColors || options.adjacentFill || options.largeAreaFill || showDiagonalFill || contourFillEnabled() ||
      alternateRowColors || (fractalActive() && alternateFractalTiers) || sequenceSearch?.capture().enabled)
      ? prepareAssemblyPaint(marks, false) : null;
    const inks = paint ? new Uint32Array(1) : null;
    const priority = paint ? new Uint8Array(1) : null;
    const colors = new Map(), holeColors = new Map();
    let painted = 0;
    let zero = 0, one = 0, cells = 0, fieldLeft = W, fieldRight = -1;
    let left = W, right = -1, top = H, bottom = -1;
    let shortest = W, longest = 0;
    for (const [row, ranges] of footprint) {
      const base = row * W;
      let first = W, last = -1, countedThrough = -1;
      ranges.sort((a, b) => a[0] - b[0]);
      for (const [leftEdge, rightEdge] of ranges) {
        const start = Math.max(leftEdge, countedThrough + 1);
        if (rightEdge < start) continue;
        countedThrough = rightEdge;
        cells += rightEdge - start + 1;
        fieldLeft = Math.min(fieldLeft, start);
        fieldRight = Math.max(fieldRight, rightEdge);
        for (let col = start; col <= rightEdge; col++) {
          const bit = val[base + col];
          if (bit < 0) continue;
          if (bit === 0) zero++;
          else one++;
          if (paint) {
            inks[0] = priority[0] = 0;
            // Resolve one color at the center of each recorded cell using the assembly painter.
            const inverted = paintAssemblyCell(inks, priority, 0, row, col, bit, paint);
            if (inks[0] && (priority[0] <= baseBitRank || inverted)) {
              const color = inks[0] & 0x00ffffff;
              colors.set(color, (colors.get(color) || 0) + 1);
              painted++;
            }
            if (priority[0] === holePaintRank + 1) {
              const hole = paint.holeInk?.(row, col - paint.origin, bit);
              if (hole) {
                const color = hole & 0x00ffffff;
                holeColors.set(color, (holeColors.get(color) || 0) + 1);
              }
            }
          }
          if (first === W) first = col;
          last = col;
        }
      }
      if (last < 0) continue;
      left = Math.min(left, first);
      right = Math.max(right, last);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
      const span = last - first + 1;
      shortest = Math.min(shortest, span);
      longest = Math.max(longest, span);
    }
    const data = {zero, one, cells, painted, left, right, top, bottom, shortest, longest,
      fieldLeft, fieldRight, footprint, colors, holeColors, swapBitCounts};
    if (collect) return data;
    renderStatistics(data);
  }

  function renderStatistics({zero, one, cells, painted, left, right, top, bottom, shortest, longest,
    fieldLeft, fieldRight, footprint, colors, holeColors, swapBitCounts}) {
    const total = zero + one;
    const format = value => formatter.format(value);
    const share = count => format(count) + (total ? " · " + bitShareFormat.format(count / total) : "");
    const dimensions = (width, height) => format(width) + " × " + format(height);
    const shownZero = swapBitCounts ? one : zero, shownOne = swapBitCounts ? zero : one;
    const difference = shownOne - shownZero;
    const differenceText = (difference > 0 ? "+" : difference < 0 ? "−" : "") + format(Math.abs(difference));
    const equalBits = total > 0 && difference === 0;
    statisticsPanel.toggleAttribute("data-romb-equal-bits", equalBits);
    fieldReadout?.toggleAttribute("data-romb-equal-bits", equalBits);
    const bitCount = draftTwo ? count => format(count) + "/" + format(total) : share;
    if (draftTwo) {
      const portion = (count, size) => (size ? count / size * 100 : 0) + "%";
      const ones = portion(shownOne, total);
      const onesOfContour = portion(shownOne, cells);
      const written = cells ? portion(total, cells) : "100%";
      for (const panel of [statisticsPanel, fieldReadout]) {
        if (!panel) continue;
        panel.style.setProperty("--romb-one-portion", ones);
        panel.style.setProperty("--romb-one-with-empty", onesOfContour);
        panel.style.setProperty("--romb-written-portion", written);
      }
    }
    const values = {
      zero: bitCount(shownZero), one: bitCount(shownOne), difference: total ? differenceText : "—",
      written:format(total), coverage:cells ? bitShareFormat.format(total/cells) : "—",
      painted: share(painted), empty: format(cells - total),
      contour: dimensions(cells ? fieldRight - fieldLeft + 1 : 0, footprint.size),
      filled: total ? dimensions(right - left + 1, bottom - top + 1) : "—",
      span: !total ? "—" : shortest === longest ? format(longest) : format(shortest) + "–" + format(longest)
    };
    setStatisticsValues(values);
    updateStatisticsColors(colors);
    updateStatisticsHoleColors(holeColors);
  }

  function paintFieldGuides(context, x, y, scale, ratio, styles, painter = patternPainter, showRowGuides = true) {
    if (rhombCopiesActive()) {
      paintRhombCopyGuides(context, x, y, scale);
      return;
    }
    if (selectedAssembly === "four") return;
    const packed = paintScene.packed?.source===field ? paintScene.packed : null;
    if (packed?.unfold) {
      const {left, right, bottom} = packed.bounds;
      context.save();
      context.lineWidth = ratio;
      context.strokeStyle = styles.getPropertyValue("--romb-border").trim();
      context.strokeRect(x + left * scale, y, (right - left) * scale, bottom * scale);
      context.restore();
      return;
    }
    const W = field.W, H = packed ? packed.rows.length : field.H;
    const {start, end, origin} = fieldColumns();
    context.save();
    if (options.square) {
      context.translate(x, y);
      context.rotate(-Math.PI / 4);
      context.translate(-x, -y);
    }
    context.lineWidth = ratio;
    context.strokeStyle = styles.getPropertyValue("--romb-border").trim();
    const rows = options.fractalUpper && fractalMirrorMode !== "off" ? depth + fractalTileHeight(depth) : H;
    context.strokeRect(x + start * scale, y, (end - start) * scale, rows * scale);
    if(!packed && !renderingPhaseSource && options.searchAxes && painter?.foundAxes.length) {
      context.save();context.globalAlpha=.35;context.setLineDash([3*ratio,3*ratio]);context.beginPath();
      for(const found of painter.foundAxes) {
        context.moveTo(x+(start+found.x+.5)*scale,y+(found.y+.5)*scale);
        context.lineTo(x+(start+found.x+(found.length-1)*found.dx+.5)*scale,y+(found.y+(found.length-1)*found.dy+.5)*scale);
      }
      context.stroke();context.restore();
    }
    if (frame && showRowGuides) {
      const guideAxes = !renderingPhaseSource && options.patternColors ? painter?.guideAxes : null;
      const axisPositions = guideAxes?.length ? guideAxes : [rowAxisGeometry().primary?.position];
      for (const [index, position] of axisPositions.entries()) {
        const axis = position - origin;
        if (!(axis > start && axis < end)) continue;
        const axisX = x + axis * scale;
        context.save();
        // Preserve the bit under an axis that passes through a cell.
        context.globalAlpha = Number.isInteger(axis) ? 0.72 : 0.36;
        if (index) context.setLineDash([3 * ratio, 3 * ratio]);
        context.beginPath();
        context.moveTo(axisX, y);
        context.lineTo(axisX, y + H * scale);
        context.stroke();
        context.restore();
      }
    }
    context.beginPath();
    if (start < -origin) {
      context.moveTo(x - origin * scale, y);
      context.lineTo(x - origin * scale, y + H * scale);
    }
    if (end > W - origin) {
      const edgeX = x + (W - origin) * scale;
      context.moveTo(edgeX, y);
      context.lineTo(edgeX, y + H * scale);
    }
    context.stroke();
    if (frame && !packed) paintOutlines(context, x, y, scale, ratio, styles);
    context.restore();
  }

  function createFlatSamples(width, scanPatterns = false) {
    const samples = {columns: new Int32Array(width), pairs: new Uint8Array(width)};
    if (scanPatterns) {
      samples.sampleStart = new Int32Array(width);
      samples.sampleEnd = new Int32Array(width);
    }
    return samples;
  }

  function paintFlatBits(x, y, scale, w, h, output, samples, area, paint) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const {marks, emptyLayers, difference} = paint;
    const emptyMatches = !renderingPhaseSource && activeWaveBlock ? sequenceSearch?.emptyMarks(field, paintFrame()) : null;
    const {W, H, val} = field;
    const {start, end, origin} = fieldColumns();
    const left = Math.max(start, area?.left ?? start), right = Math.min(end, area?.right ?? end);
    const top = Math.max(0, area?.top ?? 0), bottom = Math.min(area?.rowMap?.length ?? H, area?.bottom ?? H);
    if (bottom<=top) return;
    const {columns, pairs, sampleStart, sampleEnd} = samples;
    const displayWidth = end - start;
    const firstX = Math.max(0, Math.ceil(x + left * scale - sampleX));
    const lastX = Math.min(w, Math.ceil(x + right * scale - sampleX));
    const firstY = Math.max(0, Math.ceil(y + top * scale - sampleY));
    const lastY = Math.min(h, Math.ceil(y + bottom * scale - sampleY));
    const searchPixel = !screenSample && marks && scale < 1;
    const parity = !area?.rowMap && scale < 1 ? renderedRowParity(fieldRowOrigin()) : -1;
    const preferAxis = searchPixel && marks.axis?.size;
    const priority = paintPriorities.get(output);
    for (let px = firstX; px < lastX; px++) {
      const displayed = clamp(Math.floor((px + sampleX - x) / scale), left, right - 1);
      const col = sourceColumn(displayed + origin, W);
      columns[px] = displayed;
      // Below 1/1, keep a staggered bit when its neighbor shares this pixel.
      pairs[px] = !screenSample && col + 1 < W && displayed + 1 < right && (displayed + 1.5) * scale + x < px + 1;
      if (searchPixel) {
        sampleStart[px] = Math.max(left, Math.ceil((px - x) / scale - 0.5));
        sampleEnd[px] = Math.min(right, Math.ceil((px + 1 - x) / scale - 0.5));
      }
    }
    for (let py = firstY; py < lastY; py++) {
      const nearest = clamp(Math.floor((py + sampleY - y) / scale), top, bottom - 1);
      const row = area?.rowMap ? area.rowMap[nearest] : parity < 0 ? nearest : sampleVisibleRow(nearest, top, bottom, scale, parity);
      if (row < 0) continue;
      const sourceRow = row * W;
      const patternRow = row * displayWidth - start;
      const out = py * w;
      for (let px = firstX; px < lastX; px++) {
        let displayed = columns[px];
        let col = sourceColumn(displayed + origin, W);
        let bit = val[sourceRow + col];
        if (difference) {
          if (!hiddenCheckerBits || !hidesCheckerCell(row, col, bit)) {
            paintDifferenceCell(output, out + px, row, col, bit, difference);
          }
          continue;
        }
        if (bit < 0 && emptyMatches?.has(sourceRow + col)) {
          paintMatchedZero(output, priority, out + px, sourceRow + col);
          continue;
        }
        if (bit < 0 && pairs[px]) {
          displayed++;
          bit = val[sourceRow + ++col];
        }
        // Keep a thin marked line visible when the field is fitted to the canvas.
        let color = patternColor(marks, patternRow + displayed, displayed - start, sourceRow + col, displayWidth, W);
        if (searchPixel && !(options.markRepeats && bit >= 0 && repeatTone(row, col)) &&
            (color < 0 || (preferAxis && color !== axisPattern))) {
          for (let candidate = sampleStart[px]; candidate < sampleEnd[px]; candidate++) {
            const source = sourceColumn(candidate + origin, W);
            const candidateColor = patternColor(marks, patternRow + candidate, candidate - start, sourceRow + source, displayWidth, W);
            if (candidateColor < 0 || (color >= 0 && candidateColor !== axisPattern)) continue;
            if (hiddenCheckerBits && hidesCheckerCell(row, source, val[sourceRow + source])) continue;
            color = candidateColor;
            displayed = candidate;
            col = source;
            bit = val[sourceRow + col];
            if (!preferAxis || color === axisPattern) break;
          }
        }
        if (hiddenCheckerBits && hidesCheckerCell(row, col, bit)) continue;
        if (bit >= 0) paintCell(output, priority, out + px, row, displayed, col, bit, color, paint);
        else if (emptyMatches?.has(sourceRow + col)) paintMatchedZero(output, priority, out + px, sourceRow + col);
        else paintEmptyFill(output, priority, out + px, row, columns[px], emptyLayers);
      }
    }
  }

  function mountLibraryMarkerJump(track) {
    const button = document.createElement("button");
    button.type = "button"; button.className = "romb-library-jump"; button.hidden = true;
    button.innerHTML = '<svg viewBox="0 0 28 28" aria-hidden="true"><path class="romb-library-jump-back" d="M14 1 27 14 14 27 1 14Z"/><path d="M14 1 27 14 14 27 1 14Z M14 5 23 14 14 23 5 14Z"/></svg>';
    track.append(button); libraryJump = button;
    track.addEventListener("pointermove", event => {
      if (button.contains(event.target) || document.activeElement === button) return;
      if (event.buttons || recording || liveRecorder?.active || fieldResize) { button.hidden = true; return; }
      const rect = frameSlider.getBoundingClientRect();
      const first = Number(frameSlider.min), last = Number(frameSlider.max);
      const width = frameSlider.clientWidth, localX = (event.clientX-rect.left)*width/Math.max(1,rect.width);
      let nearest, nearestX, distance = 9;
      for (const item of libraryMarkers) {
        if (!item.id || item.frame < first || item.frame > last) continue;
        const x = sliderThumbX(width,100*(item.frame-first)/Math.max(1,last-first));
        const delta = Math.abs(x-localX);
        if (delta < distance) { nearest = item; nearestX = x; distance = delta; }
      }
      button.hidden = !nearest;
      if (!nearest) return;
      button.dataset.libraryId = nearest.id;
      button.style.left = nearestX + "px";
      button.title = (fieldWave?.values && fieldWave.sourceControl === null ? "Открыть сохранённый проход Аниматрицы " : "Открыть сохранённый кадр ") + formatter.format(nearest.frame);
      button.setAttribute("aria-label",button.title);
    });
    track.addEventListener("pointerleave", () => { if (document.activeElement !== button) button.hidden = true; });
    button.addEventListener("blur", () => { if (!track.matches(":hover")) button.hidden = true; });
    button.addEventListener("pointerdown", event => event.stopPropagation());
    button.addEventListener("click", async event => {
      event.stopPropagation();
      const id = button.dataset.libraryId;
      if (!id || !frameLibrary || recording || liveRecorder?.active || fieldResize) return;
      button.disabled = true;
      try { await frameLibrary.open(id); }
      finally { button.disabled = false; button.hidden = true; frameSlider.focus({preventScroll:true}); }
    });
  }

  function syncLibraryMarkers() {
    const first = Number(frameSlider.min), last = Number(frameSlider.max);
    const tracks = frameControls.map(control => control.querySelector(".romb-frame-track")).filter(Boolean);
    const key = JSON.stringify([first,last,tracks.map(track => track.clientWidth),libraryMarkers.map(item => [item.id,item.frame])]);
    if (key === libraryMarkerKey) return;
    libraryMarkerKey = key;
    if (libraryJump) libraryJump.hidden = true;
    const marks = [...new Set(libraryMarkers.map(item => item.frame))].filter(n => n >= first && n <= last);
    for (const track of tracks) {
      const holder = track.querySelector(".romb-library-marks");
      if (!holder) continue;
      const width = track.querySelector('input[type="range"]').clientWidth;
      const half = hubScene ? hubSliderThumbHalf : 5;
      holder.replaceChildren(...marks.map(n => {
        const mark = document.createElement("i");
        mark.className = "romb-library-mark";
        const position = (n-first)/Math.max(1,last-first);
        mark.style.left = (half + Math.max(0,width-2*half)*position) + "px";
        return mark;
      }));
    }
  }

  function syncFrameSlider() {
    if (libraryRestoring) return;
    const wave = fieldWave?.values ? fieldWave : null;
    const selectedSource = wave?.sourceControl ?? null;
    libraryMarkers = libraryEntries.flatMap(item => {
      const state = item.scene?.animatrix;
      if (!!state !== !!wave || state && (state.controlSource ?? null) !== selectedSource) return [];
      const at = state ? selectedSource === null ? state.pass : state.sources?.[selectedSource]?.frame ?? state.sourceFrame : item.scene.frame;
      return Number.isSafeInteger(at) && at >= 0 && at <= maxFrame ? [{id:item.libraryId, frame:at}] : [];
    });
    const actualFrame = wave ? wave.transportFrame : frame;
    const targetFrame = wave ? wave.target : seekTarget;
    if (!wave && frame > normalSliderMax) {
      const span = 2 * (isVertical() ? field.H : field.W) + 1;
      const limit = Math.min(maxFrame, Math.ceil(frame / span) * span);
      if (limit !== normalSliderMax) {
        normalSliderMax = limit;
        gifControlsDirty = true;
      }
    }
    if (!wave && gifControlsDirty) syncGifControls();
    const expectedEnd = reportedCycle?.returned ?? 0;
    const savedEnd = libraryMarkers.reduce((end, item) => Math.max(end, item.frame), 0);
    const end = wave ? Math.min(maxFrame, Math.max(savedEnd, wave.sourceControl === null ? 128 : normalSliderMax, Math.ceil((Math.max(actualFrame, targetFrame ?? 0) + 1) / 128) * 128))
      : Math.max(savedEnd, cycle?.period ? cycle.start + cycle.period - 1
        : Math.max(normalSliderMax, expectedEnd <= maxFrame ? expectedEnd : 0));
    const limit = String(end);
    if (frameSlider.max !== limit) frameSlider.max = limit;
    syncLibraryMarkers();
    const sliderValue = String(targetFrame ?? actualFrame);
    if (frameSlider.value !== sliderValue) frameSlider.value = sliderValue;
    const inlineValue = byId("romb-frame-inline-value");
    if (inlineValue) {
      const stepLabel = bookEnabled ? subframe + "/" + lastSubframe() : String(phaseOrder[subframe] + 1);
      inlineValue.textContent = formatter.format(actualFrame) + (frameSequenceActive() ? " · " + stepLabel : "");
      const first = Number(frameSlider.min) || 0;
      const position = value => 100 * clamp((value - first) / Math.max(1, end - first), 0, 1);
      const actual = position(actualFrame), target = position(targetFrame ?? actualFrame);
      const track = frameSlider.parentElement;
      const width = frameSlider.clientWidth, labelWidth = Math.min(width, inlineValue.textContent.length * 8 + 8);
      const actualX = sliderThumbX(width, actual), targetX = syncSliderOutline(frameDecoration, width, target);
      const brandMarker = byId("romb-brand-frame-marker");
      if (brandMarker) {
        updateBrandFramePresentation?.(frameControl.offsetLeft + targetX, frameControl.offsetLeft + actualX);
      }
      const labelGap = hubSliderThumbHalf + hubSliderLabelGap;
      const candidates = [actualX + labelGap, actualX - labelGap - labelWidth, targetX + labelGap, targetX - labelGap - labelWidth];
      const fits = left => left >= 0 && left + labelWidth <= width &&
        (left >= targetX + labelGap || left + labelWidth <= targetX - labelGap) &&
        (left >= actualX + 4 || left + labelWidth <= actualX - 4);
      const left = candidates.find(fits);
      inlineValue.style.left = (left ?? clamp(actualX - labelWidth / 2, 0, Math.max(0, width - labelWidth))) + "px";
      inlineValue.classList.toggle("romb-slider-value-lower", left === undefined);
      const targetValue = byId("romb-frame-target-value");
      targetValue.hidden = targetFrame === null || targetFrame === actualFrame;
      if (!targetValue.hidden) {
        targetValue.textContent = formatter.format(targetFrame);
        const targetWidth = targetValue.textContent.length * 8 + 8;
        const targetLeft = targetX + labelGap + targetWidth <= width ? targetX + labelGap : Math.max(0, targetX - labelGap - targetWidth);
        targetValue.style.left = targetLeft + "px";
        const overlaps = left !== undefined && targetLeft < left + labelWidth + 4 && targetLeft + targetWidth > left - 4;
        targetValue.classList.toggle("romb-slider-value-lower", overlaps);
      }
      positionSpeedLabel();
      track.style.setProperty("--frame-actual", actual + "%");
      track.style.setProperty("--frame-pending-from", Math.min(actual, target) + "%");
      track.style.setProperty("--frame-pending-to", Math.max(actual, target) + "%");
      const unit = wave && wave.sourceControl === null ? "Проход " : "Кадр ";
      frameSlider.setAttribute("aria-valuetext", unit + actualFrame + (targetFrame === null ? "" : ", намечен " + targetFrame));
    }
    if (wave) return end;
    if (reportedCycle) {
      const progress = (frameSlider.valueAsNumber / end * 100) + "%";
      if (root.style.getPropertyValue("--frame-progress") !== progress) root.style.setProperty("--frame-progress", progress);
    }
    syncCycleMarks(end);
    return end;
  }

  function syncCycleMarks(limit) {
    const key = reportedCycle ? [reportedCycle.start, reportedCycle.returned, limit, !!cycle?.period].join("|") : "";
    if (cycleMarkKey === key) return;
    cycleMarkKey = key;
    for (const control of frameControls) {
      const risks = control.querySelector(".romb-cycle-risks");
      const values = control.querySelector(".romb-cycle-values");
      risks.hidden = values.hidden = !reportedCycle;
      if (!reportedCycle) continue;
      const {start, returned} = reportedCycle;
      const outside = returned > limit + Number(!!cycle?.period);
      const first = values.querySelector(".romb-cycle-start");
      const last = values.querySelector(".romb-cycle-return");
      risks.style.setProperty("--romb-cycle-start", Math.min(100, 100 * start / limit) + "%");
      risks.style.setProperty("--romb-cycle-return", Math.min(100, 100 * returned / limit) + "%");
      risks.classList.toggle("romb-cycle-outside", outside);
      first.textContent = "Начало " + formatter.format(start);
      last.textContent = "Повтор " + formatter.format(returned) + (outside ? " →" : "");
      const distance = outside ? returned > maxFrame ? "За пределом перемотки. " : "За видимой частью шкалы. " : "";
      last.title = distance + "Период " + formatter.format(returned - start) + " ходов.";
    }
  }

  function positionText() {
    if (builder?.active) return " · Фигур "+builder.count;
    if (selectedAssembly === "four") return " · четыре ромба";
    if (!frame) return "";
    if (fractalActive()) {
      const {level, positions, gaps} = fractalLayout();
      const upper = options.fractalUpper ? positions.length / 2 : 0;
      return " · уровень " + level + " · треугольников " + formatter.format(upper + gaps.length);
    }
    const columnOffset = openFieldWidth ? -fieldColumns().origin : 1;
    const rowOffset = 1 - fieldRowOrigin();
    const formatRow = row => formatter.format(rowOffset +
      (narrowVertical() ? MayatnikEdgeFlow.mapColumn(row, field.H, !routeWrapY) : row));
    if (isJoint()) {
      const point = vertexStepPoint(jointPoints[(frame - 1) % 2], frame - 1);
      return " · " + routeNames[jointRoute?.value || "cw"] + " · вершина: столбец " +
        formatter.format(point.center + columnOffset) + ", строка " + formatRow(point.top);
    }
    const vertical = isVertical();
    const points = sourceRhombs(false);
    const position = point => vertical ? formatRow(point.top + (point.half === "lower" ? depth : 0))
      : formatter.format(point.center + columnOffset);
    if (points.length === 1) return (vertical ? " · вершина, строка " : " · столбец ") + position(points[0]);
    if (!points[0].half) return (vertical ? " · вершины, строки " : " · вершины, столбцы ") + points.map(position).join(", ");
    return " · верх " + points.filter(p => p.half === "upper").map(position).join(", ") +
      " · низ " + points.filter(p => p.half === "lower").map(position).join(", ");
  }

  function contactText() {
    if (builder?.active) return "";
    if (selectedAssembly === "four") return "";
    if (bounceActive()) {
      const mode = insideBounceActive() ? outerBounceActive() ? "отскок: обе стороны" : "внутренний отскок" : "отскок";
      return " · " + mode + (separation() === bounceContactDistance() ? ": касание" : "");
    }
    if (!pairedMotion() || !currentReverse()) return "";
    const distance = separation();
    if (isVertical() && splitAxis("y") && ["sync", "inward"].includes(verticalMotion.value))
      return distance <= 1 ? " · касание" : "";
    const span = isVertical() ? rhombRows() : 2 * depth;
    if (distance === span - 1) return " · касание";
    return distance === span ? " · порог касания" : "";
  }

  function updateLabels(scale, comparisonScale, fillOnly) {
    updateZoomReadout(comparisonScale ?? scale);
    if (builder?.active && fieldReadoutVisible) builder.describe(frame);
    const {W, H} = field;
    const vertical = isVertical();
    const four = selectedAssembly === "four";
    const position = positionText() + (!four && frame && !vertical && !openFieldWidth && !splitAxis("x") &&
      !["double", "inward"].includes(horizontalMode()) ? " из " + formatter.format(W) : "");
    const dimensions = four ? "" : vertical || openFieldWidth ? " · поле " + formatter.format(W) + " × " + formatter.format(H) : " · " + formatter.format(H) + " строк";
    const target = seekTarget === null ? "" : " → " + formatter.format(seekTarget);
    const contact = contactText();
    let zoom = scaleLabel(scale);
    if (comparisonScale) {
      const factor = Math.round(1 / comparisonScale), block = phaseFullSize ? factor : 1;
      zoom = "фазы 1/" + factor + " · пиксель " + block + "×" + block;
    }
    const prefix = "Кадр " + formatter.format(frame) + target + position + dimensions + " · ";
    const marksNote = !fillOnly && (showBitDigits || showBitCenters) && scale < digitMinScale
      ? (showBitCenters ? "метки" : "цифры") + " от " + scaleLabel(digitMinScale) : "";
    const suffix = contact + (!four && options.square ? " · квадрат" : "") +
      (options.buildMode === "xor" && !four ? "" : " · " + options.buildMode.toUpperCase()) +
      (!fillOnly && (showBitContours || (showCellContours && cellContourBits)) && scale < contourMinScale ? " · граница от " + scaleLabel(contourMinScale) : "") +
      (marksNote ? " · " + marksNote : "");
    if (framePrefix.textContent !== prefix) framePrefix.textContent = prefix;
    if (frameScale.textContent !== zoom) frameScale.textContent = zoom;
    if (frameSuffix.textContent !== suffix) frameSuffix.textContent = suffix;
    frameScale.classList.toggle("romb-plain-scale", zoomMode === "plain");
    const period = cycle?.period;
    const end = syncFrameSlider();
    const cycleText = fieldError || (period
      ? "↻ Цикл " + formatter.format(cycle.lap + 1) + " · кадры " + formatter.format(cycle.start) + "–" +
        formatter.format(end) + " · " + formatter.format(end + 1) + " = " + formatter.format(cycle.start)
      : cycle ? "Проверка повтора от кадра " + formatter.format(cycle.start) : "");
    // Camera, seek target and status can change while bit counts stay cached on the same frame.
    if ((showStatistics || fieldReadoutVisible) && !hubScene) {
      const details = {
        frame: formatter.format(frame) + target,
        position: positionText().replace(/^ · /, "") || "—",
        scale: zoom,
        field: formatter.format(W) + " × " + formatter.format(H),
        operation: options.buildMode.toUpperCase() + (!four && options.square ? " · квадрат" : ""),
        status: [contact.replace(/^ · /, ""), cycleText, builder?.active ? "Общий период ходов "+builder.motionPeriod : "",
          !fillOnly && (showBitContours || (showCellContours && cellContourBits)) && scale < contourMinScale
            ? "граница от " + scaleLabel(contourMinScale) : "",
          marksNote].filter(Boolean).join(" · ") || "—"
      };
      describePlayback();
      setStatisticsValues(details);
      positionStatisticsPanel();
    }
    if (cycleNote.textContent !== cycleText) cycleNote.textContent = cycleText;
    cycleNote.hidden = hubScene || hubFour ? !cycleText : !(fieldError && !showStatistics);
    syncEdgeButtons();
    syncMirrors();
  }

  function paintCombined() {
    const mode = combineMode.value;
    combinedView.hidden = mode === "off" || !combinedContext;
    flipSecond.disabled = mode === "off";
    if (combinedView.hidden || !combinedView.open) return;
    const {left, top, right, bottom} = coinBounds();
    const rect = combinedCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = devicePixelRatio || 1;
    const scale = coinView.scale ?? fittedPixelScale(rect, coinView, {left, top, right, bottom});
    const cssScale = scale / ratio;
    coinView.x = left + boundCenter(coinView.x - left, right - left, rect.width / cssScale);
    coinView.y = top + boundCenter(coinView.y - top, bottom - top, rect.height / cssScale);
    combinedCanvas.classList.toggle("romb-zoomed",
      (right - left) * cssScale > rect.width + .5 || (bottom - top) * cssScale > rect.height + .5);
    const width = Math.max(1, Math.round(rect.width * ratio)), height = Math.max(1, Math.round(rect.height * ratio));
    if (!combinedPixels || combinedCanvas.width !== width || combinedCanvas.height !== height) {
      combinedCanvas.width = width;
      combinedCanvas.height = height;
      combinedPixels = combinedContext.createImageData(width, height);
      combinedWords = new Uint32Array(combinedPixels.data.buffer);
    }
    combinedWords.fill(0);
    const originX = Math.round(width / 2 - coinView.x * scale);
    const originY = Math.round(height / 2 - coinView.y * scale);
    paintCoinBits(combinedWords, width, height, originX, originY, scale, {left, top, right, bottom});
    combinedContext.putImageData(combinedPixels, 0, 0);
    strobeRendering = false;
    paintGifCrop(combinedContext, combinedCanvas, coinView, originX, originY, scale, ratio);
    if (coinFrameInfo) {
      const zoom = scaleLabel(scale);
      coinFrameInfo.textContent = "Кадр " + formatter.format(frame) + " · " + zoom + (options.coinSquare ? " · квадрат" : "");
    }
  }

  function paintCoinBits(output, width, height, originX, originY, scale, {left, top, right, bottom}) {
    const screenSample = plainScreenSample(scale), sampleX = screenSample?.x ?? .5, sampleY = screenSample?.y ?? .5;
    const {W, val} = field;
    const H = rhombRows(), columns = 2 * depth - 1;
    const mode = combineMode.value;
    const x0 = Math.max(0, Math.floor(originX + left * scale));
    const x1 = Math.min(width, Math.ceil(originX + right * scale));
    const y0 = Math.max(0, Math.floor(originY + top * scale));
    const y1 = Math.min(height, Math.ceil(originY + bottom * scale));
    const sources = sourceRhombs();
    const upperOnly = upperTriangleOnly();
    const splitSources = !upperOnly && sources.length === 4;
    const side = triangleSide();
    const foldRows = narrowVertical();
    const flip = flipSecond.checked ? -1 : 1;
    const s = Math.SQRT1_2, parity = renderedRowParity();
    for (let py = y0; py < y1; py++) {
      const v = (py + sampleY - originY) / scale;
      for (let px = x0; px < x1; px++) {
        const u = (px + sampleX - originX) / scale;
        const nearest = Math.floor(options.coinSquare ? (u + v) * s : v);
        const col = Math.floor(options.coinSquare ? (u - v) * s : u);
        if (nearest < 0 || nearest >= H || col < 0 || col >= columns) continue;
        const row = sampleVisibleRow(nearest, 0, H, scale, parity);
        if (row < 0) continue;
        const offset = col - (depth - 1);
        const radius = upperOnly ? row : Math.min(row, H - 1 - row);
        if (Math.abs(offset) > radius || (side === "left" && offset > 0) || (side === "right" && offset < 0)) continue;
        const piece = splitSources && row >= depth ? 1 : 0;
        const first = sources[piece], second = splitSources ? sources[piece + 2] : sources[1] || first;
        const a = first.center + offset;
        const b = second.center + flip * offset;
        const rowA = foldRows ? MayatnikEdgeFlow.mapColumn(row + first.top, field.H, !routeWrapY) : row + first.top;
        const rowB = foldRows ? MayatnikEdgeFlow.mapColumn(row + second.top, field.H, !routeWrapY) : row + second.top;
        const left = a >= 0 && a < W && rowA >= 0 && rowA < field.H ? val[rowA * W + a] : -1;
        const right = b >= 0 && b < W && rowB >= 0 && rowB < field.H ? val[rowB * W + b] : -1;
        if (left < 0 && right < 0) continue;
        const firstOn = left === 1;
        const secondOn = right === 1;
        const color = mode === "xor" ? Number(firstOn !== secondOn)
          : mode === "and" ? Number(firstOn && secondOn)
            : firstOn && !secondOn ? 5 : secondOn && !firstOn ? 7 : Number(firstOn && secondOn);
        output[py * width + px] = screenInk(colorWords[color], color > 1, color);
      }
    }
  }

  function syncMirrors() {
    for (const [source, copy] of mirrors) {
      if (source === gifCropLockButton) {
        syncGifCropLockButton(copy, coinView);
        continue;
      }
      copy.hidden = source.hidden;
      if (source.matches("button, input, select")) {
        copy.disabled = source.disabled;
        const pressed = source === gifCropButton ? String(coinView.gifCrop.enabled) : source.getAttribute("aria-pressed");
        if (pressed !== null && copy.getAttribute("aria-pressed") !== pressed) copy.setAttribute("aria-pressed", pressed);
        if (copy.title !== source.title) copy.title = source.title;
        const label = source.getAttribute("aria-label");
        if (label !== null && copy.getAttribute("aria-label") !== label) copy.setAttribute("aria-label", label);
        if (source.matches("input[type=range], input[type=number]") && copy.max !== source.max) copy.max = source.max;
        if (source === stepSize && copy.getAttribute("aria-valuenow") !== source.getAttribute("aria-valuenow")) {
          copy.setAttribute("aria-valuenow", source.getAttribute("aria-valuenow"));
        }
        if (source.matches("input, select") && copy.value !== source.value) copy.value = source.value;
      } else if (source === gifTrack) {
        if (copy.style.cssText !== source.style.cssText) copy.style.cssText = source.style.cssText;
      } else {
        if (!source.querySelector("button, input, select") && copy.textContent !== source.textContent) copy.textContent = source.textContent;
      }
    }
  }

  function syncSelectPickers(active) {
    widthMinusOneButton?.setAttribute("aria-pressed", String(widthSubtractOne !== false));
    const coloring=currentSettings();
    colorPreset.value=colorPresets.find(preset=>Object.entries(preset.settings).every(
      ([key,value])=>JSON.stringify(coloring[key])===JSON.stringify(value)))?.id ?? "";
    for (const entry of selectPickers) {
      const {picker, summary, choices, select, title} = entry;
      const option = select.selectedOptions[0];
      if (!option) continue;
      if (select === width && entry.widthSubtractOne !== widthSubtractOne) {
        entry.widthSubtractOne = widthSubtractOne;
        for (const choice of choices) {
          if (!Number(choice.value)) continue;
          const label = widthPresetLabel(choice.value);
          choice.querySelector(".gz-nm").textContent = label;
          choice.title = label;
        }
      }
      const disabled = select.disabled || (select === jointRoute && !active);
      if (disabled && picker.open) picker.open = false;
      if (summary.getAttribute("aria-disabled") !== String(disabled)) {
        summary.setAttribute("aria-disabled", String(disabled));
        summary.tabIndex = disabled ? -1 : 0;
      }
      const label = option.value === "fraction" ? fractionLabel(select === width ? "x" : "y")
        : select === width && Number(option.value) ? widthPresetLabel(option.value) : option.textContent;
      const name = title + " · " + label;
      if (entry.name === name) continue;
      entry.name = name;
      summary.querySelector(".gz-nm").textContent = picker.dataset.fixedLabel || ((hubScene && select === size ? "Поле · " : "") + label);
      summary.title = name;
      summary.setAttribute("aria-label", name);
      for (const choice of choices) choice.setAttribute("aria-pressed", String(choice.value === option.value));
    }
  }

  function mountFractionEditor(picker, summary, form, axis, position) {
    const numerator = form.elements.numerator;
    const denominator = form.elements.denominator;
    const adjustment = form.elements.adjustment;
    const status = form.querySelector("[role=status]");
    adjustment.setAttribute("aria-label", axis === "x" ? "Поправка к числу столбцов" : "Поправка к числу строк");
    let choice;
    function hide() {
      form.hidden = true;
      choice?.setAttribute("aria-expanded", "false");
      if (picker.open) position();
    }
    picker.addEventListener("toggle", () => {
      if (!picker.open) hide();
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const signed = adjustment.value.trim().replace(/^−/, "-");
      const fraction = {numerator: numerator.valueAsNumber, denominator: denominator.valueAsNumber,
        adjustment: /^[+-]?\d+$/.test(signed) ? Number(signed) : NaN};
      if (validFraction(fraction)) {
        const {widthError, heightError, error} = fieldSize(axis, "fraction", fraction);
        status.textContent = (axis === "x" ? widthError : heightError) || error;
      } else status.textContent = "Введите два положительных целых числа и целую поправку.";
      if (status.textContent) {
        position();
        return;
      }
      picker.open = false;
      summary.focus({preventScroll: true});
      chooseFieldDimension(axis, "fraction", fraction);
    });
    return button => {
      choice = button;
      if (!form.hidden) {
        hide();
        return;
      }
      numerator.value = fractions[axis].numerator;
      denominator.value = fractions[axis].denominator;
      adjustment.value = signedAdjustment(fractions[axis].adjustment);
      status.textContent = "";
      form.hidden = false;
      button.setAttribute("aria-expanded", "true");
      position();
      numerator.focus({preventScroll: true});
    };
  }

  function mountPickerPopup(picker, summary, list, {fieldTarget, prepare, anchorPanel} = {}) {
    const canPopover = typeof list.showPopover === "function";
    if (canPopover) list.popover = "manual";
    popupPickers.push(picker);
    function position() {
      const avoidRail = draftTwo && mainTab && summary.closest(".romb-draft-controls, .romb-zen-grid");
      const edge = avoidRail ? Math.min(48, Math.floor(innerWidth / 5)) : 4;
      list.style.maxWidth = avoidRail ? `${innerWidth - 2 * edge}px` : "";
      const anchor = summary.getBoundingClientRect();
      const column = (anchorPanel ?? summary.closest(".romb-group-panel"))?.getBoundingClientRect();
      if (column) {
        const width = list.getBoundingClientRect().width;
        const right = column.right + 2, left = column.left - width - 2;
        const fits = x => x >= edge && x + width <= innerWidth - edge;
        if (fits(right) || fits(left)) {
          const top = clamp(anchor.top, 4, Math.max(4, innerHeight - list.scrollHeight - 4));
          list.style.top = top + "px";
          list.style.left = (fits(right) ? right : left) + "px";
          list.style.maxHeight = Math.max(0, innerHeight - top - 4) + "px";
          return;
        }
      }
      const fieldTop = fieldTarget?.getBoundingClientRect().top ?? Infinity;
      const startsAtField = fieldTop >= anchor.bottom && fieldTop < Math.min(innerHeight * .7, anchor.bottom + 240);
      const top = (startsAtField ? fieldTop : anchor.bottom) + 4;
      list.style.maxHeight = "";
      const {width, height} = list.getBoundingClientRect();
      const above = anchor.top - 4;
      if (height > innerHeight - top - 4 && above > innerHeight - top - 4 && !startsAtField) {
        list.style.maxHeight = Math.max(0, above - 4) + "px";
        list.style.top = Math.max(4, above - height) + "px";
      } else {
        list.style.maxHeight = Math.max(0, innerHeight - top - 4) + "px";
        list.style.top = top + "px";
      }
      list.style.left = clamp(anchor.left, edge, Math.max(edge, innerWidth - width - edge)) + "px";
    }
    picker.addEventListener("toggle", () => {
      if (!picker.open) {
        if (canPopover) list.hidePopover();
        else delete list.dataset.popupVisible;
        if (prepare && dirty) schedule();
        return;
      }
      pauseForPicker();
      prepare?.();
      if (canPopover) list.showPopover();
      else list.dataset.popupVisible = "";
      position();
    });
    window.addEventListener("resize", () => { if (picker.open) position(); });
    window.addEventListener("scroll", event => {
      if (picker.open && !(event.target instanceof Node && list.contains(event.target))) position();
    }, {capture: true, passive: true});
    picker.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !picker.open) return;
      event.preventDefault();
      event.stopPropagation();
      picker.open = false;
      summary.focus({preventScroll: true});
    });
    return position;
  }

  function mountSelectPicker(container, selector, select, title, change) {
    const picker = container.querySelector(selector);
    if (!picker || !select) return;
    const summary = picker.querySelector("summary");
    const list = picker.querySelector(".romb-route-options");
    const axis = select === width ? "x" : select === heightFactor ? "y" : null;
    const form = axis && byId("romb-size-fraction")?.content.firstElementChild.cloneNode(true);
    const position = mountPickerPopup(picker, summary, list, {fieldTarget: container === root ? fieldStage : combinedCanvas});
    const editFraction = form ? mountFractionEditor(picker, summary, form, axis, position) : null;
    const availableOptions = Array.from(select.options).filter(option =>
      (select!==colorPreset || option.value!=="") &&
      (!(hubScene && select === size) || [1024,2048,4096].includes(Number(option.value))));
    const choices = availableOptions.map(option => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gz-hx";
      button.value = option.value;
      button.title = option.title || option.textContent;
      const label = document.createElement("span");
      label.className = "gz-nm";
      label.textContent = draftTwo && axis && option.value === "unlimited" ? "∞" : option.textContent;
      if (label.textContent !== option.textContent) button.setAttribute("aria-label", option.textContent);
      button.append(label);
      if (editFraction && option.value === "fraction") button.setAttribute("aria-expanded", "false");
      button.addEventListener("click", () => {
        if (editFraction && button.value === "fraction") {
          editFraction(button);
          return;
        }
        picker.open = false;
        summary.focus({preventScroll: true});
        if (change) {
          change(button.value);
        } else if (select.value !== button.value) {
          select.value = button.value;
          select.dispatchEvent(new Event("change", {bubbles: true}));
        }
      });
      return button;
    });
    if (draftTwo && !hubScene && (select === size || axis)) {
      const rows = [];
      for (let first = 0; first < choices.length;) {
        const buttons = choices.slice(first, first + (select === size && first === 0 ? 3 : 2));
        first += buttons.length;
        if (buttons.length === 1) {
          rows.push(buttons[0]);
          continue;
        }
        const row = document.createElement("div");
        row.className = "gz-hx gz-pair romb-size-row";
        row.style.setProperty("--romb-size-columns", buttons.length);
        for (const button of buttons) button.className = "gz-half";
        row.append(...buttons);
        rows.push(row);
      }
      list.replaceChildren(...rows);
    } else list.replaceChildren(...choices);
    if (form) list.append(form);
    selectPickers.push({picker, summary, choices, select, title});
    summary.addEventListener("pointerdown", event => {
      if (event.button === 0 && !select.disabled) pauseForPicker();
    }, true);
    summary.addEventListener("click", event => {
      if (select.disabled) event.preventDefault();
      else pauseForPicker();
    }, true);
    picker.addEventListener("keydown", event => {
      if (event.target.closest(".romb-size-fraction")) return;
      if (select.disabled) return;
      const direction = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      if (!picker.open) {
        pauseForPicker();
        picker.open = true;
        picker.addEventListener("toggle", () => {
          (choices.find(choice => choice.value === select.value) ?? choices[0])?.focus({preventScroll: true});
        }, {once: true});
        return;
      }
      const index = choices.indexOf(document.activeElement);
      const next = index < 0 ? (choices.find(choice => choice.value === select.value) ?? choices[0])
        : choices[(index + direction + choices.length) % choices.length];
      next?.focus();
    });
  }

  function mountSideWorkbench() {
    const editor = window.MayatnikRhombFreePhases;
    if (!draftTwo || !mainTab || !sideWorkbench || !editor) return;
    sideLayouts.push("free");
    sideEditor = editor.mount(sideEditorPanel, () => { save(); redraw(); },
      {labels:sideLabels,colors:sideColors,initialLayout:sidePairs});
    const layouts = byId("romb-side-layout"), blends = byId("romb-side-blend"), legend = byId("romb-side-origin");
    for (const [layout,icon,caption,title] of [
      ["column","☷","Столбец","Показать достройки одну под другой"],
      ["free","✥","Конструктор","Двигать достроенные ромбы по одному или вместе"],
      ["diamond","◇","Впритык","Сложить большой ромб по схеме «Впритык»"]
    ]) {
      const label = document.createElement("label");
      const button = editor.diamond(label,icon,title,() => {
        if (sideAssemblyLayout === layout) return;
        sideAssemblyLayout = layout;
        syncEdgeButtons();
        save();
        redraw();
      });
      button.setAttribute("aria-label",caption);
      label.append(caption);
      layouts.append(label);
      sideChoices.push({button,layout});
    }
    for (const blend of ["xor","and","xnor"]) {
      const name = blend.toUpperCase();
      const button = editor.diamond(blends,name,"Наложение достроек по " + name,() => {
        freeSideBlend = blend;
        save();
        redraw();
      });
      sideChoices.push({button,blend});
    }
    sideLabels.forEach((label,i) => {
      const item = document.createElement("span");
      item.style.color = sideColors[i];
      item.textContent = (i+1) + " из " + label;
      legend.append(item);
    });
    legend.append(document.createElement("small"));
  }

  function mountSideTileEditor(activate) {
    if (!sideLayoutPicker || sideTileButtons.length !== 4) return;
    const popup = sideLayoutPicker.querySelector(".romb-route-options");
    const board = popup.querySelector(".romb-side-tiles");
    const mirror = popup.querySelector("[data-side-tile-mirror]");
    const turn = popup.querySelector("[data-side-tile-turn]");
    const copy = popup.querySelector("[data-side-tile-copy]");
    const reset = popup.querySelector("[data-side-tile-reset]");
    let selected = null, drag = null, suppressClick = false, copying = false;
    function mark(from = selected, to = null) {
      for (const button of sideTileButtons) {
        button.setAttribute("aria-pressed", String(button === from));
        button.toggleAttribute("data-drop-target", button === to && to !== from);
      }
      const transform = sideTileTransforms[sideTileButtons.indexOf(from)];
      mirror.disabled = turn.disabled = copy.disabled = !transform;
      mirror.setAttribute("aria-pressed", String(!!transform?.mirrored));
      turn.setAttribute("aria-pressed", String(!!transform?.turned));
      copy.setAttribute("aria-pressed", String(copying));
      copy.title = copying ? "Выберите ячейку назначения. Повторное нажатие отменяет копирование."
        : "Копировать выбранный ромб. Затем укажите ячейку назначения.";
    }
    function update() {
      syncEdgeButtons();
      mark();
      save();
      redraw();
    }
    function place(first, second) {
      const a = sideTileButtons.indexOf(first), b = sideTileButtons.indexOf(second);
      if (a < 0 || b < 0 || a === b) { mark(); return; }
      if (copying) {
        sideTileOrder[b] = sideTileOrder[a];
        sideTileTransforms[b] = {...sideTileTransforms[a]};
      } else {
        [sideTileOrder[a], sideTileOrder[b]] = [sideTileOrder[b], sideTileOrder[a]];
        [sideTileTransforms[a], sideTileTransforms[b]] = [sideTileTransforms[b], sideTileTransforms[a]];
      }
      selected = null;
      copying = false;
      update();
    }
    for (const [button, name] of [[mirror, "mirrored"], [turn, "turned"]]) {
      button.addEventListener("click", () => {
        const transform = sideTileTransforms[sideTileButtons.indexOf(selected)];
        if (!transform || selected.disabled) return;
        transform[name] = !transform[name];
        update();
      });
    }
    copy.addEventListener("click", () => {
      if (!selected || selected.disabled) return;
      copying = !copying;
      mark();
    });
    reset.addEventListener("click", () => {
      if (sideTileButtons[0].disabled) return;
      sideTileOrder = [...defaultSideTileOrder];
      sideTileTransforms = sideTileOrder.map(() => ({mirrored:false, turned:false}));
      selected = null;
      copying = false;
      update();
    });
    function hit(event) {
      const button = document.elementFromPoint(event.clientX, event.clientY)?.closest(".romb-side-tile");
      return sideTileButtons.includes(button) ? button : null;
    }
    mountPickerPopup(sideLayoutPicker, sideLayoutSummary, popup, {fieldTarget:fieldStage, prepare:activate});
    sideLayoutSummary.addEventListener("click", event => {
      if (sideLayoutSummary.getAttribute("aria-disabled") === "true") event.preventDefault();
    });
    sideLayoutPicker.addEventListener("toggle", () => {
      if (sideLayoutPicker.open) return;
      selected = drag = null;
      suppressClick = copying = false;
      mark();
    });
    for (const button of sideTileButtons) {
      button.addEventListener("click", event => {
        if (suppressClick && event.detail) { suppressClick = false; return; }
        if (selected && selected !== button) place(selected, button);
        else {
          selected = selected === button ? null : button;
          copying = false;
          mark();
        }
      });
      button.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0 || button.disabled || copying) return;
        suppressClick = false;
        drag = {id:event.pointerId, button, x:event.clientX, y:event.clientY, moved:false};
        button.setPointerCapture(event.pointerId);
      });
    }
    board.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.id) return;
      drag.moved ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 5;
      if (drag.moved) mark(drag.button, hit(event));
    });
    board.addEventListener("pointerup", event => {
      if (event.pointerId !== drag?.id) return;
      const {button, moved} = drag;
      drag = null;
      if (!moved) return;
      suppressClick = true;
      place(button, hit(event));
    });
    board.addEventListener("lostpointercapture", event => {
      if (event.pointerId !== drag?.id) return;
      drag = null;
      mark();
    });
  }

  function mountThinningGroup() {
    const viewGroup = byId("romb-field-view-group");
    const group = document.createElement("div");
    group.className = "romb-control-group romb-view-group";
    group.dataset.rombGroup = "thinning";
    group.id = "romb-thinning-group";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Прореживание строк и шахматной сетки, заливка пустот");
    const title = document.createElement("div");
    title.className = "romb-group-title";
    title.dataset.icon = "▦";
    title.textContent = "Прорежи";
    // Move complete controls, including their popup, shortcuts and saved state.
    group.append(title, ...viewGroup.querySelectorAll(
      ":scope > :is(.romb-parity, #romb-pack-rows, .romb-gap-pair, #romb-field-unfold-controls, .romb-board-parity)"
    ), byId("romb-fill-holes"), byId("romb-fill-between").parentElement,
      byId("romb-fill-between-vertical").parentElement, byId("romb-empty-fill-status"));
    viewGroup.after(group);
  }

  function splitPaintGroups(container) {
    const paint = container.querySelector('[data-romb-group="paint"]');
    if (!paint || container.querySelector('[data-romb-group="boundaries"]')) return;
    const boundaries = document.createElement("div");
    boundaries.className = "romb-control-group romb-paint-group romb-boundary-group";
    boundaries.dataset.rombGroup = "boundaries";
    boundaries.id = "romb-boundary-group";
    boundaries.setAttribute("role", "group");
    boundaries.setAttribute("aria-label", "Границы и заливка по границам");
    const title = document.createElement("div");
    title.className = "romb-group-title"; title.dataset.icon = "▱"; title.textContent = "Границы";
    boundaries.append(title, bitContoursButton, byId("romb-diagonal-control"), cellContoursButton,
      cellContourFilter, byId("romb-contour-fill-pair"), contourFillFilters);
    // Palettes stay in Coloring, using the original controls and handlers.
    paint.append(transitionPaletteBox, contourPaletteButton, contourPalettePanel);
    paint.after(boundaries);
  }

  function mountSelectPickers(container) {
    for (const [select, title, change] of [
      [size, "Высота ромба, N"], [horizontalMotion, "Ход по горизонтали"], [verticalMotion, "Ход по вертикали"],
      [width, "Ширина поля", value => chooseFieldDimension("x", value)],
      [jointRoute, "Общий маршрут"], [heightFactor, "Высота поля", value => chooseFieldDimension("y", value)],
      [areaFillPalette, "Палитра областей"], [holeCountPalette, "Палитра дырок"], [patternArea, "Область раскраски"],
      [colorPreset, "Пресеты раскраски", applyColorPreset],
      [sidePaletteSelect, "Палитра ромба"],
      [byId("romb-sequence-mode"), "Направление поиска"],
      [byId("romb-sequence-empty-mode"), "Чтение пустых клеток Аниматрицы"],
    ]) {
      if (select) mountSelectPicker(container, '[data-romb-picker="' + select.id + '"]', select, title, change);
    }
  }

  function mountCenterPickers() {
    if (!centerOptions) return;
    for (const [id, label] of centerPositions) {
      const select = document.createElement("select"), picker = document.createElement("details");
      select.id = `romb-center-${id}`;
      select.hidden = true;
      for (const [value, name] of Object.entries(centerChoices)) {
        const option = new Option(name, value);
        if (value === "zero" || value === "one") option.title = `Залить цветом бита ${name}`;
        if (value === "empty") option.title = "Оставить только контур треугольника";
        if (value === "none") option.title = "Исключить треугольник из сборки";
        select.add(option);
      }
      picker.className = "romb-route-picker";
      picker.dataset.rombPicker = select.id;
      picker.innerHTML = '<summary class="gz-hx"><span class="gz-nm"></span><span class="gz-ic" aria-hidden="true">⌄</span></summary><div class="romb-route-options" role="group"></div>';
      centerOptions.append(select, picker);
      centerPickers.push({id, label, select, picker});
      mountSelectPicker(root, `[data-romb-picker="${select.id}"]`, select, label, choice => {
        centerPieces[id] = choice;
        syncEdgeButtons();
        save();
        redraw();
      });
    }
  }

  function syncColorPickers() {
    for (const {picker, input, swatch, isEnabled} of colorPickers) {
      const enabled = isEnabled(), summary = picker.querySelector("summary");
      summary.setAttribute("aria-disabled", String(!enabled));
      summary.tabIndex = enabled ? 0 : -1;
      if (!enabled && picker.open) picker.open = false;
      if (swatch.dataset.tone === input.value) continue;
      swatch.dataset.tone = input.value;
      swatch.style.backgroundColor = input.value;
    }
  }

  function mountPatternColorPickers(container) {
    const template = byId("romb-color-editor");
    if (!template) return;
    const {hexToHsv, hsvToHex} = window.MayatnikFillPalette;
    for (const picker of container.querySelectorAll(".romb-repeat-picker")) {
      const panel = picker.querySelector(":scope > .romb-repeat-palette");
      mountPickerPopup(picker, picker.querySelector("summary"), panel, {fieldTarget:fieldStage});
      picker.addEventListener("toggle", () => {
        if (picker.open) return;
        for (const color of panel.querySelectorAll("details[open]")) color.open = false;
      });
    }
    const bindings = [
      ["data-romb-repeat-color", repeatPalette, () => true],
      ["data-romb-bit-color", bitPalette, () => !bitPaletteGroup.hidden],
      ["data-romb-side-bit-color", sidePaletteInputs, () => !sidePaletteGroup.hidden],
      ["data-romb-adjacent-color", [adjacentFillColor], () => options.adjacentFill],
      ["data-romb-apex-color", apexPaintColors, () => options.apexPaint],
      ["data-romb-contour-color", contourPalette, () => showContourFill && contourPaletteOpen],
      ["data-romb-diagonal-color", diagonalPalette, () => showDiagonalFill],
      ["data-romb-axis-color", [patternAxisColor], () => options.patternColors && patternThirdMode],
      ["data-romb-fourth-color", [patternFourthColor], () => options.patternColors && patternFourthMode],
      ["data-romb-transition-color", transitionPalette, () => options.patternColors && options.patternTransitions]
    ];
    for (const picker of container.querySelectorAll("[data-romb-color]")) {
      const [, palette, isEnabled] = bindings.find(([attribute]) => picker.hasAttribute(attribute))
        ?? [null, patternColors, () => options.patternColors];
      const input = palette[Number(picker.dataset.rombColor)];
      const summary = picker.querySelector("summary");
      const panel = picker.querySelector(".romb-color-options");
      panel.append(template.content.cloneNode(true));
      const form = panel.querySelector("form");
      const plane = form.querySelector(".romb-color-plane");
      const marker = plane.querySelector("[data-marker]");
      const {hex, hue} = form.elements;
      let hsv, pointer = null;
      const preview = form.querySelector(".romb-color-swatch");
      const status = form.querySelector("[role=status]");
      const bitEditor = bitPalette.includes(input) || sidePaletteInputs.includes(input);
      colorPickers.push({picker, input, swatch: summary.querySelector(".romb-color-swatch"), isEnabled, bitEditor});

      function renderDraft(tone) {
        plane.style.setProperty("--romb-picker-hue", hsv.h + "deg");
        marker.style.left = hsv.s + "%";
        marker.style.top = (100 - hsv.v) + "%";
        plane.setAttribute("aria-valuenow", String(Math.round(hsv.s)));
        plane.setAttribute("aria-valuetext", "Насыщенность " + Math.round(hsv.s) +
          "%, яркость " + Math.round(hsv.v) + "%");
        hue.value = String(Math.round(hsv.h));
        preview.style.backgroundColor = tone;
      }

      function showDraft(tone) {
        hsv = hexToHsv(tone);
        renderDraft(tone);
      }

      function updateDraft() {
        const tone = hsvToHex(hsv.h, hsv.s, hsv.v);
        hex.value = tone;
        renderDraft(tone);
        clearError();
      }

      function pickAt(event) {
        const {left, top, width, height} = plane.getBoundingClientRect();
        if (!width || !height) return;
        hsv.s = clamp(100 * (event.clientX - left) / width, 0, 100);
        hsv.v = clamp(100 * (1 - (event.clientY - top) / height), 0, 100);
        updateDraft();
      }

      function readHex() {
        const value = hex.value.trim();
        if (!/^#?[0-9a-f]{6}$/i.test(value)) return null;
        return "#" + value.replace(/^#/, "").toLowerCase();
      }

      function clearError() {
        hex.removeAttribute("aria-invalid");
        status.textContent = "";
      }
      function prepare() {
        pointer = null;
        hex.value = input.value;
        showDraft(input.value);
        clearError();
      }

      mountPickerPopup(picker, summary, panel, {prepare, anchorPanel:picker.closest(".romb-repeat-palette")});
      if (bitEditor) picker.addEventListener("toggle", () => {
        strobe.lastTime = 0;
        if (!picker.open && strobeOnPause()) schedule();
      });
      summary.addEventListener("pointerdown", event => {
        if (event.button === 0 && isEnabled()) pauseForPicker();
      });
      summary.addEventListener("click", event => {
        if (!isEnabled()) event.preventDefault();
        else pauseForPicker();
      });
      picker.addEventListener("focusout", event => {
        if (picker.open && event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
      });
      plane.addEventListener("pointerdown", event => {
        if (event.button !== 0 || pointer !== null) return;
        event.preventDefault();
        plane.focus({preventScroll: true});
        pointer = event.pointerId;
        plane.setPointerCapture(pointer);
        pickAt(event);
      });
      plane.addEventListener("pointermove", event => {
        if (event.pointerId === pointer) pickAt(event);
      });
      plane.addEventListener("pointerup", event => {
        if (event.pointerId !== pointer) return;
        pickAt(event);
        pointer = null;
        applyDraft();
      });
      plane.addEventListener("pointercancel", event => {
        if (event.pointerId === pointer) prepare();
      });
      plane.addEventListener("lostpointercapture", event => {
        if (event.pointerId === pointer) prepare();
      });
      plane.addEventListener("keydown", event => {
        const step = event.shiftKey ? 10 : 1;
        switch (event.key) {
          case "ArrowLeft": hsv.s -= step; break;
          case "ArrowRight": hsv.s += step; break;
          case "ArrowDown": hsv.v -= step; break;
          case "ArrowUp": hsv.v += step; break;
          case "Home": hsv.s = 0; break;
          case "End": hsv.s = 100; break;
          default: return;
        }
        event.preventDefault();
        event.stopPropagation();
        hsv.s = clamp(hsv.s, 0, 100);
        hsv.v = clamp(hsv.v, 0, 100);
        updateDraft();
      });
      plane.addEventListener("keyup", event => {
        if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          applyDraft();
        }
      });
      hue.addEventListener("input", () => {
        hsv.h = hue.valueAsNumber;
        updateDraft();
      });
      let hueKeyDown = false;
      const toneKeys = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home", "End", "PageUp", "PageDown"];
      hue.addEventListener("keydown", event => {
        if (toneKeys.includes(event.key)) { hueKeyDown = true; event.stopPropagation(); }
      });
      hue.addEventListener("keyup", event => {
        if (!toneKeys.includes(event.key)) return;
        hueKeyDown = false;
        event.stopPropagation();
        applyDraft();
      });
      hue.addEventListener("change", () => { if (!hueKeyDown) applyDraft(); });
      hue.addEventListener("blur", () => {
        if (hueKeyDown) { hueKeyDown = false; applyDraft(); }
      });
      hex.addEventListener("input", () => {
        const tone = readHex();
        if (tone) showDraft(tone);
        clearError();
      });
      hex.addEventListener("change", applyDraft);
      form.addEventListener("submit", event => {
        event.preventDefault();
        applyDraft();
      });
      function applyDraft() {
        const tone = readHex();
        if (!tone) {
          hex.setAttribute("aria-invalid", "true");
          status.textContent = "Введите шестизначный HEX-код, например #FFE184.";
          hex.focus({preventScroll: true});
          return;
        }
        clearError();
        hex.value = tone;
        if (tone === input.value) return;
        input.value = tone;
        input.dispatchEvent(new Event("change", {bubbles: true}));
      }
    }
  }

  function mountCoinControls() {
    const holder = byId("romb-coin-controls");
    if (!holder) return;
    const controls = byId("romb-controls").cloneNode(true);
    controls.querySelector("#romb-area-fill-controls")?.remove();
    controls.querySelector("#romb-adjacent-fill-controls")?.remove();
    controls.querySelector("#romb-axis-search-controls")?.remove();
    controls.querySelector("#romb-sequence-controls")?.remove();
    controls.querySelector("#romb-color-presets")?.remove();
    controls.querySelector("#romb-compare-variants")?.remove();
    controls.querySelector(".romb-zoom-group")?.remove();
    controls.querySelector("#romb-field-view-group")?.remove();
    controls.querySelector("#romb-book-group")?.remove();
    controls.querySelector("#romb-cell-contours")?.remove();
    controls.querySelector("#romb-cell-contour-filter")?.remove();
    controls.querySelector("#romb-contour-fill-pair")?.remove();
    controls.querySelector("#romb-contour-fill-filters")?.remove();
    controls.querySelector("#romb-diagonal-control")?.remove();
    controls.querySelector("#romb-diagonal-fill")?.remove();
    controls.querySelector("#romb-live-controls")?.remove();
    controls.querySelector("#romb-diagonal-palette")?.remove();
    for (const button of controls.querySelectorAll("#romb-pattern-mode button")) {
      button.setAttribute("aria-controls", "romb-pattern-palette-coin");
    }
    controls.querySelector("#romb-pattern-transitions").setAttribute("aria-controls", "romb-transition-palette-coin");
    controls.querySelector('[data-romb-picker="romb-route"] summary')
      ?.setAttribute("aria-describedby", "romb-route-help-coin");
    controls.id = "romb-coin-toolbar";
    controls.setAttribute("aria-label", "Общие команды Маятника в Ромбе-монете");
    const timeline = frameControl.cloneNode(true);
    const coinScrubber = timeline.querySelector(".romb-frame-scrubber");
    coinScrubber.querySelector("#romb-frame").remove();
    timeline.id += "-coin";
    frameControls.push(timeline);
    const repeat = cycleNote.cloneNode(true);
    for (const copy of [...controls.querySelectorAll("[id]"), ...timeline.querySelectorAll("[id]"), repeat]) {
      const source = byId(copy.id);
      copy.id += "-coin";
      if (source === gifStatus) continue;
      if (source.matches("button") && source !== stepMinus && source !== stepPlus) copy.addEventListener("click", () => {
        if (source === recordButton) toggleRecording(true);
        else if (source === videoButton) toggleRecording(true, true);
        else if (source === pngButton) saveFramePng(true);
        else if (source === gifCropButton) toggleGifCrop(coinView, combinedCanvas);
        else if (source === gifCropLockButton) toggleGifCropLock(coinView, combinedCanvas);
        else source.click();
      });
      if (source === patternArea) bindNativePickerPause(copy);
      if (source.matches("input, select")) for (const type of ["input", "change"]) {
        copy.addEventListener(type, () => {
          source.value = copy.value;
          source.dispatchEvent(new Event(type, {bubbles: true}));
        });
      }
      mirrors.push([source, copy]);
    }
    holder.append(controls);
    mountSelectPickers(controls);
    mountPatternColorPickers(controls);
    window.MayatnikRhombGroups?.mount([...controls.querySelectorAll("[data-romb-group]")], "romb-groups-coin");
    placeGifCount(byId("romb-gif-count-coin"));
    coinFrameInfo = document.createElement("p");
    coinFrameInfo.className = "progress";
    coinScrubber.append(coinFrameInfo);
    byId("romb-coin-frames").append(timeline, repeat);
    mountStepEditor(byId("romb-step-size-coin"), byId("romb-step-minus-coin"), byId("romb-step-plus-coin"));
    const viewport = bindViewport(combinedCanvas, coinView, coinBounds, fitCoin);
    byId("romb-coin-exact").addEventListener("click", () => viewport.zoomTo(1));
    byId("romb-coin-fit").addEventListener("click", viewport.fitView);
    coinSquareButton.addEventListener("click", () => toggleSquare(true));
    combinedCanvas.addEventListener("dblclick", () => {
      if (!coinView.gifCrop.enabled) togglePlay();
    });
  }

  let syncScaleRing;
  function syncScaleModeCluster() {
    const cluster = byId("romb-scale-mode-cluster");
    if (!cluster || !exactZoomButton) return;
    if (separateHalfPhases) {
      syncScaleRing?.();
      return;
    }
    const expanded = !cluster.hidden;
    exactZoomButton.querySelector("span").textContent = expanded ? "1/1" : "М";
    exactZoomButton.setAttribute("aria-expanded", String(expanded));
    const description = {fixed:"минимум 1/1",compare:"фазы",plain:"уменьшение поля",locked:"фиксированный 1/1"}[zoomMode];
    exactZoomButton.title = expanded ? "Установить 1/1. Увеличение доступно, минимальный масштаб 1/1"
      : "Масштаб: " + description + ". Наведите или нажмите, чтобы выбрать режим.";
    exactZoomButton.setAttribute("aria-label", exactZoomButton.title);
  }

  function mountScaleModeCluster() {
    if (byId("romb-scale-mode-cluster") || !exactZoomButton) return;
    const cluster = document.createElement("div");
    cluster.id = "romb-scale-mode-cluster";
    cluster.className = "romb-scale-mode-cluster";
    cluster.setAttribute("role", "group");
    cluster.setAttribute("aria-label", separateHalfPhases ? "Режимы масштаба: 1/1, <1 и −" : "Четыре режима масштаба");
    cluster.hidden = true;
    const buttons = [exactZoomButton, reducedZoomButton, plainZoomButton];
    if (separateHalfPhases) {
      cluster.dataset.phaseMenu = "";
      fixedExactZoomButton.remove();
      reducedZoomButton.querySelector("span").textContent = "<1";
      plainZoomButton.querySelector("span").textContent = "−";
      exactZoomButton.title = "Установить 1/1. Увеличение доступно, минимальный масштаб 1/1";
      exactZoomButton.setAttribute("aria-label", exactZoomButton.title);
    } else buttons.push(fixedExactZoomButton);
    cluster.append(...buttons.slice(1));
    fieldBoard.append(cluster);
    let center = exactZoomButton;
    if (!separateHalfPhases) center.setAttribute("aria-controls", cluster.id);
    let closeTimer, touchOpening = false;
    const position = () => {
      if (cluster.hidden) return;
      let rect = center.getBoundingClientRect();
      const minimumTop = 32, maximumTop = innerHeight - 76;
      if (maximumTop < minimumTop || !rect.width || !rect.height) {
        cluster.hidden = true;
        syncScaleModeCluster();
        return;
      }
      if (rect.top < minimumTop || rect.top > maximumTop) {
        const scroller = center.closest(".romb-view-buttons");
        if (scroller) scroller.scrollTop += rect.top - clamp(rect.top, minimumTop, maximumTop);
        rect = center.getBoundingClientRect();
        if (rect.top < minimumTop || rect.top > maximumTop) {
          cluster.hidden = true;
          syncScaleModeCluster();
          return;
        }
      }
      cluster.style.left = rect.left - 48 + "px";
      cluster.style.top = rect.top - 24 + "px";
    };
    if (separateHalfPhases) {
      const modes = ["fixed", "compare", "plain"];
      const rotations = new Map();
      // Keep the actual selected button in the rail so keyboard commands,
      // saved scenes and pointer clicks all use the same mode and position.
      syncScaleRing = () => {
        const index = Math.max(0, modes.indexOf(zoomMode));
        const selected = buttons[index];
        const changed = selected !== center;
        const focused = changed && buttons.includes(document.activeElement);
        const animate = changed && !cluster.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches;
        const before = animate && buttons.map(button => button.getBoundingClientRect());
        if (changed) {
          const previous = center;
          center = selected;
          previous.replaceWith(center);
          cluster.append(previous);
        }
        for (const [i,button] of buttons.entries()) {
          const active = button === center;
          button.setAttribute("aria-pressed", String(active));
          if (active) {
            delete button.dataset.scaleSlot;
            button.setAttribute("aria-expanded", String(!cluster.hidden));
            button.setAttribute("aria-description", "Нажмите для следующего режима масштаба");
          } else {
            button.dataset.scaleSlot = i === (index+1)%3 ? "top" : "bottom";
            button.removeAttribute("aria-expanded");
            button.removeAttribute("aria-description");
          }
        }
        if (changed) position();
        if (focused && !cluster.hidden) center.focus({preventScroll:true});
        if (before && !cluster.hidden) {
          // Move only the artwork. The three hit targets stay at their new slots.
          buttons.forEach((button,i) => {
            const from = before[i], to = button.getBoundingClientRect();
            if (!from.width || !to.width) return;
            rotations.get(button)?.cancel();
            const ghost = button.cloneNode(true);
            ghost.removeAttribute("id");
            ghost.removeAttribute("data-scale-slot");
            ghost.setAttribute("aria-hidden","true");
            ghost.inert = true;
            ghost.classList.add("romb-scale-ghost");
            ghost.style.left = to.left + "px";
            ghost.style.top = to.top + "px";
            fieldBoard.append(ghost);
            const dx = from.left-to.left, dy = from.top-to.top;
            const timing = {duration:155,easing:"ease-out"};
            const motion = ghost.animate([
              {transform:"translate("+dx+"px,"+dy+"px)"},
              {transform:"translate("+(dx/2+(dx ? 4 : -7))+"px,"+(dy/2)+"px)"},
              {transform:"translate(0,0)"}
            ], timing);
            button.animate([{opacity:0},{opacity:0}],timing);
            rotations.set(button, motion);
            motion.onfinish = motion.oncancel = () => {
              ghost.remove();
              if (rotations.get(button) === motion) rotations.delete(button);
            };
          });
        }
      };
    }
    const open = () => {
      clearTimeout(closeTimer);
      cluster.hidden = false;
      position();
      syncScaleModeCluster();
    };
    const close = () => {
      clearTimeout(closeTimer);
      cluster.hidden = true;
      syncScaleModeCluster();
    };
    const deferClose = () => {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (!cluster.matches(":hover") && !center.matches(":hover") &&
            !cluster.contains(document.activeElement) && document.activeElement !== center) close();
      }, 180);
    };
    for (const element of separateHalfPhases ? [...buttons, cluster] : [center, cluster]) {
      element.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") open(); });
      element.addEventListener("pointerleave", deferClose);
      element.addEventListener("focusin", open);
      element.addEventListener("focusout", deferClose);
    }
    if (separateHalfPhases) {
      for (const button of buttons) button.addEventListener("click", event => {
        if (!event.isTrusted || button !== center) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        open();
        buttons[(buttons.indexOf(center)+1)%3].click();
      }, {capture:true});
    } else {
      center.addEventListener("pointerdown", event => {
        touchOpening = event.pointerType === "touch" && cluster.hidden;
        if (touchOpening) open();
      });
      center.addEventListener("click", event => {
        if (!event.isTrusted || (!touchOpening && !cluster.hidden)) return;
        touchOpening = false;
        event.preventDefault();
        event.stopImmediatePropagation();
        open();
      }, {capture:true});
    }
    for (const button of buttons) button.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        center.focus({preventScroll:true});
        close();
      } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        open();
        const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
        buttons[(buttons.indexOf(button) + direction + buttons.length) % buttons.length].focus({preventScroll:true});
      }
    });
    document.addEventListener("pointerdown", event => {
      if (!cluster.contains(event.target) && event.target !== center && !center.contains(event.target)) close();
    }, {capture:true});
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, {capture:true, passive:true});
    syncScaleModeCluster();
  }

  function moveZoomToView(target) {
    mountScaleModeCluster();
    if (hubScene && byId("romb-view-group").parentElement !== fieldBoard) fieldBoard.append(byId("romb-view-group"));
    const zoom = byId("romb-controls").querySelector(".romb-zoom-group");
    if (zoom) {
      for (const element of [...zoom.children]) if (!element.classList.contains("romb-group-title")) target.append(element);
      zoom.remove();
    }
    target.append(byId("romb-bit-palette"));
    target.append(byId("romb-settings-reset"));
  }

  // The exporter advances a private field in synchronous slices. The live run
  // is back in place before any browser event or animation tick can run.
  function runState() {
    return {field, frame, column, branches, jointPoints, spiral, routeWrap, routeWrapY, routeReverse, routeBounce, routeInsideBounce, bounceContactSide,
      routeChanges, verticalRouteChanges, reversalChanges, bounceChanges, insideBounceChanges, firstPaintedRow, endPaintedRow, renderRhombs, apexWave, fieldAxisAOffset};
  }

  function useRun(state) {
    ({field, frame, column, branches, jointPoints, spiral, routeWrap, routeWrapY, routeReverse, routeBounce, routeInsideBounce, bounceContactSide,
      routeChanges, verticalRouteChanges, reversalChanges, bounceChanges, insideBounceChanges, firstPaintedRow, endPaintedRow, renderRhombs, apexWave, fieldAxisAOffset} = state);
  }

  function withGifRun(job, action) {
    const live = runState();
    try {
      privateRunDepth++;
      useRun(job.run);
      return action();
    } finally {
      job.run = runState();
      useRun(live);
      privateRunDepth--;
    }
  }

  function gifFrameCount(range, stride, period) {
    if (range) return Math.ceil((range[1] - range[0]) / stride) + 1;
    return period == null ? null : Math.ceil(period / stride);
  }

  function videoFrameDuration(frameDelay, passes, stride, minimum = 1 / 24) {
    return Math.max(minimum, frameDelay * passes / stride / 1000);
  }

  function videoDuration(range, stride, period, frameDelay, minimum = 1 / 24) {
    const passes = range ? range[1] - range[0] : period;
    const fullFrames = Math.floor(passes / stride) + Number(!!range);
    const remainder = passes % stride;
    return fullFrames * videoFrameDuration(frameDelay, stride, stride, minimum) +
      (remainder ? videoFrameDuration(frameDelay, remainder, stride, minimum) : 0);
  }

  function formatVideoDuration(seconds) {
    const milliseconds = Math.round(seconds * 1000);
    const totalSeconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor(totalSeconds / 60) % 60;
    const wholeSeconds = totalSeconds % 60;
    const twoDigits = value => String(value).padStart(2, "0");
    const fraction = String(milliseconds % 1000).padStart(3, "0").replace(/0+$/, "");
    return (hours ? hours + ":" + twoDigits(minutes) : minutes) + ":" + twoDigits(wholeSeconds) +
      (fraction ? "," + fraction : "");
  }

  function knownGifCycle(wrap, reverse, bounce = currentBounce(), insideBounce = currentInsideBounce()) {
    if (builder?.active || selectedAssembly === "four" || bounce || insideBounce) return null;
    // Reversing at contact turns both branches before either reaches a side.
    if (!fractalActive() && !options.triangleOnly && !options.singleMiddleRow && !options.lowerPairXor &&
        !options.reflectedLowerInverse && options.middleRowMode === "single" && !options.zeroBottomTip &&
        !alternatesDirection() && !usesVertexRoute() &&
        ["xor", "and"].includes(options.buildMode) &&
        (legacyHorizontalEdges || reverse) && ["2", "4"].includes(width.value) && widthSubtractOne !== false &&
        !isVertical() && horizontalMode() === "pendulum" && !splitAxis("x")) {
      return horizontalCycle(wrap, reverse);
    }
    return null;
  }

  function placeGifCount(label) {
    if (label) label.hidden = true;
  }

  function syncGifCount() {
    const text = formatter.format(gifRange[1] - gifRange[0]);
    if (gifDifference.textContent !== text) gifDifference.textContent = text;
    gifCountLabel.hidden = true;
  }

  function syncGifControls() {
    gifControlsDirty = false;
    const cycleEnd = reportedCycle ? reportedCycle.returned - 1 : 0;
    const inputLimit = Math.max(maxFrame, cycleEnd);
    gifRange[0] = clamp(gifRange[0], 0, inputLimit);
    gifRange[1] = clamp(gifRange[1], gifRange[0], inputLimit);
    const limit = Math.max(normalSliderMax, cycleEnd, gifRange[1], 1);
    const pressed = String(gifFullCycle);
    if (gifCycleButton.getAttribute("aria-pressed") !== pressed) gifCycleButton.setAttribute("aria-pressed", pressed);
    gifRange.forEach((value, index) => {
      const slider = gifSliders[index], number = gifNumbers[index];
      if (Number(slider.max) !== limit) slider.max = String(limit);
      if (Number(number.max) !== inputLimit) number.max = String(inputLimit);
      for (const input of [slider, number]) {
        if (input.valueAsNumber !== value) input.value = String(value);
        if (input.disabled !== gifFullCycle) input.disabled = gifFullCycle;
      }
    });
    for (const [index, property] of ["--gif-first", "--gif-last"].entries()) {
      const percent = 100 * gifRange[index] / limit;
      const roomOnRight = percent <= 50;
      for (const [key, value] of [
        [property, percent + "%"],
        [property + "-number-shift", roomOnRight ? "9px" : "calc(-100% - 9px)"],
        [property + "-number-align", roomOnRight ? "left" : "right"]
      ]) {
        if (gifTrack.style.getPropertyValue(key) !== value) gifTrack.style.setProperty(key, value);
      }
    }
    const middle = 50 * (gifRange[0] + gifRange[1]) / limit + "%";
    if (gifTrack.style.getPropertyValue("--gif-middle") !== middle) gifTrack.style.setProperty("--gif-middle", middle);
    syncGifCount();
  }

  function updateGifEndpoint(index, input) {
    const value = input.valueAsNumber;
    if (Number.isFinite(value)) {
      gifRange[index] = index === 0 ? clamp(Math.round(value), 0, gifRange[1])
        : clamp(Math.round(value), gifRange[0], Math.max(maxFrame, reportedCycle ? reportedCycle.returned - 1 : 0));
    }
    syncGifControls();
    syncMirrors();
  }

  function checkGifJob(job) {
    if (job.cancelled) throw Error("Сборка отменена.");
  }

  function yieldAssembly() {
    // Let cancellation run between batches without relying on background-tab timers.
    return new Promise(resolve => {
      const {port1, port2} = new MessageChannel();
      port1.onmessage = () => {
        port1.close();
        port2.close();
        resolve();
      };
      port2.postMessage(null);
    });
  }

  function gifProgress(job, message, immediate = false) {
    const now = performance.now();
    if (!immediate && now < job.nextUpdate) return;
    job.status.textContent = job.video ? message : message + " · масштаб " + scaleLabel(job.scale);
    job.nextUpdate = now + 200;
  }

  async function advanceGif(job, target, reportPasses = true) {
    while (job.run.frame < target) {
      checkGifJob(job);
      withGifRun(job, () => {
        const until = performance.now() + 12;
        do { advancePass(); } while (frame < target && performance.now() < until);
      });
      if (job.run.frame < target) {
        if (reportPasses) gifProgress(job, "Расчёт прохода " + formatter.format(job.run.frame));
        await yieldAssembly();
      }
    }
  }

  function routePhase() {
    if (builder?.active) return [builder.phase(frame),frame%vertexSequence(options.vertexRoute,false).length,
      alternatesDirection() || options.vertexAntistep ? frame%2 : 0].join("|");
    if (selectedAssembly === "four") return fourPendulums.phase(field, frame);
    if (fractalActive()) {
      if (!frame) return -1;
      const layout = fractalLayout();
      const elapsed = frame - 1;
      const phases = [];
      if (options.fractalUpper) {
        layout.rowTops ??= [...new Set(Array.from(layout.positions).filter((_, index) => index % 2))].filter(Boolean);
        for (const top of layout.rowTops) phases.push(elapsed % (4 * top));
      }
      if (options.fractalLower) {
        layout.gapHeights ??= [...new Set(layout.gaps.map(gap => gap.height))];
        phases.push((elapsed * fractalLowerRate.numerator) % fractalLowerRate.denominator);
        for (const height of layout.gapHeights) phases.push(fractalLowerSteps(elapsed) % Math.max(1, height - 1));
      }
      // Each band or gap size has its own bounce period.
      return phases.join("/");
    }
    // The two upper passes of topSides have different successors.
    const vertexPhase = frame % vertexSequence(options.vertexRoute, options.triangleOnly).length;
    if (!isJoint()) {
      const mode = isVertical() ? verticalMotion.value : horizontalMode();
      const parity = mode === "pendulum" || bounceActive() || alternatesDirection() || (usesVertexRoute() && options.vertexAntistep) ? frame % 2 : 0;
      const motionPhase = mode === "recenter" ? recenterPhase(frame) + "/" + parity : parity;
      return usesVertexRoute() ? motionPhase + "/" + vertexPhase : motionPhase;
    }
    const radius = Math.floor((frame - 1) / 4) + 1;
    const columns = field.W - 2 * horizontalMargin();
    const rows = verticalPositions();
    const px = routeWrap ? columns : Math.max(1, 2 * (columns - 1));
    const py = routeWrapY ? rows : Math.max(1, 2 * (rows - 1));
    return [frame % 4, radius % px, radius % py, vertexPhase].join("/");
  }

  function sameApexWave(a, b) {
    if (a === b) return true;
    if (!a || !b || a.length !== b.length) return false;
    for (let index = 0; index < a.length; index++) {
      const first = a[index], second = b[index];
      if (first.bit !== second.bit || first.color !== second.color ||
          first.cells.size !== second.cells.size || first.front.size !== second.front.size) return false;
      for (const i of first.cells) if (!second.cells.has(i)) return false;
      for (const i of first.front) if (!second.front.has(i)) return false;
    }
    return true;
  }

  async function findGifCycle(job) {
    const knownCycle = options.apexPaint ? null : knownGifCycle(job.run.routeWrap, job.run.routeReverse, job.run.routeBounce, job.run.routeInsideBounce);
    if (knownCycle) {
      const {start, knownPeriod} = knownCycle;
      await advanceGif(job, start);
      return knownPeriod;
    }
    // Brent's algorithm keeps one reference field. On a match the current
    // state is already on the repeating orbit, ready to encode a whole lap.
    await advanceGif(job, 1);
    let distance = 0, windowSize = 1, reference;
    for (;;) {
      checkGifJob(job);
      const period = withGifRun(job, () => {
        const until = performance.now() + 12;
        do {
          if (!reference || distance === windowSize) {
            reference = {bits: field.val.slice(), phase: routePhase(), column, apexWave, bounceContactSide,
              branches: branches.map(b => ({...b})), points: jointPoints.map(p => ({...p}))};
            if (distance) windowSize *= 2;
            distance = 0;
          }
          advancePass();
          distance++;
          if (column === reference.column && routePhase() === reference.phase && bounceContactSide === reference.bounceContactSide &&
              branches.every((b, i) => b.column === reference.branches[i].column && b.direction === reference.branches[i].direction) &&
              jointPoints.every((p, i) => p.center === reference.points[i].center && p.top === reference.points[i].top) &&
              sameApexWave(apexWave, reference.apexWave) &&
              field.val.every((bit, i) => bit === reference.bits[i])) return distance;
        } while (performance.now() < until);
        return 0;
      });
      if (period) return period;
      gifProgress(job, "Поиск повтора · проход " + formatter.format(job.run.frame));
      await yieldAssembly();
    }
  }

  function gifOpenFieldBounds(endFrame) {
    if (builder?.active) return fullFieldBounds();
    if (rhombCopiesActive()) return rhombCopyBounds();
    const steps = Math.max(0, endFrame - 1);
    const mode = isVertical() ? verticalMotion.value : horizontalMode();
    let reach = steps;
    if (isJoint()) reach = jointRoute.value.startsWith("spiral") ? Math.ceil(Math.sqrt(steps)) : Math.ceil(steps / 4);
    else if (mode === "recenter") reach = Math.min(recenterReach(), Math.ceil(steps / 2));
    else if (mode === "pendulum") reach = Math.ceil(steps / 2);
    else if (mode === "inward") reach += isVertical() ? depth : 2 * depth - 1;
    const {W, H} = field;
    const columns = openFieldWidth ? Math.max(W, Math.min(unlimitedSizeLimit(H), 2 * (reach + depth - 1 + vertexSideReach()) + 1)) : W;
    const rows = openFieldHeight && mode !== "recenter" ? Math.max(H, Math.min(unlimitedSizeLimit(W), 2 * (reach + depth) + 1)) : H;
    return fullFieldBounds(columns, rows);
  }

  function frameExportGeometry(coin, {area = null, minimumScale = 1} = {}) {
    const camera = coin ? coinView : view;
    const rect = coin ? combinedCanvas.getBoundingClientRect() : fieldFitRect();
    const assemblyOnly = coin ? "" : isolatedAssembly();
    const bounds = area ?? (coin ? coinBounds() : assemblyResultBounds(assemblyOnly) ?? fullFieldBounds());
    const scale = Math.max(minimumScale, camera.scale ?? fittedPixelScale(rect, camera, coin ? coinBounds() : projectedBounds()));
    if (scale < 1) {
      const divisor = Math.round(1 / scale);
      const spanX = (bounds.right - bounds.left) / divisor, spanY = (bounds.bottom - bounds.top) / divisor;
      const width = Math.ceil(spanX), height = Math.ceil(spanY);
      // Keep the centers of the first and last pixels inside the selected area.
      const x = (width - spanX) / 2 - bounds.left * scale;
      const y = (height - spanY) / 2 - bounds.top * scale;
      return {coin, assemblyOnly, bounds, scale, x, y, width, height};
    }
    const x = -Math.floor(bounds.left * scale), y = -Math.floor(bounds.top * scale);
    const width = Math.ceil(bounds.right * scale) + x, height = Math.ceil(bounds.bottom * scale) + y;
    return {coin, assemblyOnly, bounds, scale, x, y, width, height};
  }

  function paintRecordingOverview(job, marks) {
    const overlay = job.overview;
    const {width, height, background, styles} = overlay;
    const maxWidth = Math.max(1, Math.min(512, Math.floor(width / 6)));
    const maxHeight = Math.max(1, Math.min(2048, Math.floor(height * 0.75)));
    const geometry = fitOverview(fullFieldBounds(), maxWidth, maxHeight);
    const {w, h, scale, x, y} = geometry;
    if (!overlay.canvas) {
      overlay.canvas = document.createElement("canvas");
      overlay.context = overlay.canvas.getContext("2d", {willReadFrequently: !overlay.video});
      if (!overlay.context) throw Error("Браузер не смог создать миникарту для записи.");
    }
    const context = overlay.context;
    if (overlay.image?.width !== w || overlay.image?.height !== h) {
      overlay.canvas.width = w;
      overlay.canvas.height = h;
      overlay.image = context.createImageData(w, h);
      overlay.words = new Uint32Array(overlay.image.data.buffer);
      overlay.samples = createFlatSamples(w, true);
    }
    const fillOnly = onlyContourCells();
    const raster = paintOverviewPixels(geometry, marks, overlay.words, overlay.samples);
    context.putImageData(overlay.image, 0, 0);
    context.save();
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = background;
    context.fillRect(0, 0, w, h);
    context.restore();
    if (!fillOnly) paintFieldGuides(context, raster.x, raster.y, scale, 0.65, styles, job.painter);

    const left = clamp(x + job.bounds.left * scale, 0.5, w - 0.5);
    const top = clamp(y + job.bounds.top * scale, 0.5, h - 0.5);
    const right = clamp(x + job.bounds.right * scale, 0.5, w - 0.5);
    const bottom = clamp(y + job.bounds.bottom * scale, 0.5, h - 0.5);
    if (left < right && top < bottom) {
      context.strokeStyle = "#07131e";
      context.lineWidth = 3;
      context.strokeRect(left, top, right - left, bottom - top);
      context.strokeStyle = "#fff0b5";
      context.lineWidth = 1;
      context.strokeRect(left, top, right - left, bottom - top);
    }
    const margin = Math.min(16, Math.floor(Math.min(width, height) / 32));
    overlay.left = width - w - margin;
    overlay.top = Math.floor((height - h) / 2);
  }

  function exportFramePixels(job) {
    if (!job.frameStrobe || !strobeFrameApplies(job.frameStrobe.mode)) return paintExportPixels(job);
    const polygons = projectedStrobePolygons(job.frameStrobe.scope, job.x, job.y, job.scale);
    const base = paintExportPixels(job);
    if (!polygons.length) return base;
    const previous = strobeRendering;
    try {
      strobeRendering = true;
      const inverted = paintExportPixels(job);
      copyStrobePolygons(new Uint32Array(base.buffer, base.byteOffset, base.byteLength / 4),
        new Uint32Array(inverted.buffer, inverted.byteOffset, inverted.byteLength / 4),
        job.width, 0, 0, job.width, job.height, polygons);
      return base;
    } finally {strobeRendering = previous;}
  }

  function paintExportPixels(job) {
    const previousSample = paintScene.plainSample;
    paintScene.plainSample = null;
    try {
      const {width, height, scale, bounds, x, y, assemblyOnly} = job;
      const four = !job.coin && selectedAssembly === "four";
      const drawAssembly = four || assemblyOnly === "center" || assemblyOnly === "sides";
      const output = drawAssembly ? null : new Uint32Array(width * height);
      let exportMarks, cornerSource;
      job.cornerRects=[];
      if (job.coin) {
        paintCoinBits(output, width, height, x, y, scale, bounds);
      } else {
        renderRhombs = four ? [] : sourceRhombs();
        if (!four && job.patterns && (job.patternWidth !== field.W || job.patternHeight !== field.H)) {
          job.painter = createPatternPainter();
          job.patternWidth = field.W;
          job.patternHeight = field.H;
        }
        const marks = four ? null : job.painter ? updatePatternMarks(job.painter) : job.marks;
        if (rhombCopiesActive()) {
          job.overview = null;
          paintRhombCopies(job, marks, output);
          return new Uint8ClampedArray(output.buffer);
        }
        if (drawAssembly) {
          if (!job.assemblyCanvas) {
            const target = document.createElement("canvas");
            target.width = width;
            target.height = height;
            target.getContext("2d", {willReadFrequently:true});
            job.assemblyCanvas = target;
          }
          if (four) paintFourPendulums(job.assemblyCanvas, job, 1, !assemblyOnly);
          else paintIsolatedAssembly(job.assemblyCanvas, assemblyOnly, job, 1, marks);
          return job.assemblyCanvas.getContext("2d").getImageData(0, 0, width, height).data;
        }
        exportMarks=marks;
        const raster = fieldRaster(x, y, scale, bounds);
        paintFieldColors(raster, scale, width, height, marks, output,
          job.flatSamples ?? createFlatSamples(width, marks && scale < 1));
        if(options.cornerPhases && !job.skipCornerPhases && !assemblyOnly) cornerSource=output.slice();
        const overlay = job.overview;
        if (overlay) {
          paintRecordingOverview(job, marks);
          if (!overlay.video) {
            const w = overlay.canvas.width, h = overlay.canvas.height;
            const mini = new Uint32Array(overlay.context.getImageData(0, 0, w, h).data.buffer);
            for (let row = 0; row < h; row++) {
              output.set(mini.subarray(row * w, (row + 1) * w), (overlay.top + row) * width + overlay.left);
            }
          }
        }
      }
      if(cornerSource) job.cornerRects=composeCornerPhases(output,job,exportMarks,cornerSource);
      return new Uint8ClampedArray(output.buffer);
    } finally { paintScene.plainSample = previousSample; }
  }

  function downloadFrameFile(file, name) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    return url;
  }

  function mobileFieldOffset() {
    return mobileDraft?.matches && !zen ? window.scrollY + fieldBoard.getBoundingClientRect().top : 0;
  }

  function captureShareScene(includeErasures = true) {
    const scrollTop = window.scrollY - fieldTopScrollSpace;
    const animatrix = pendingAnimatrix ?? fieldWave?.captureState();
    const scene = {
      version: legacyHorizontalEdges ? 1 : 2,
      settings: currentSettings(),
      frame: animatrix?.sourceFrame ?? frame,
      lap: animatrix?.sourceLap ?? cycle?.lap ?? 0,
      ...(animatrix ? {animatrix:{...animatrix}} : {}),
      routes: [routeChanges, verticalRouteChanges, reversalChanges, bounceChanges, insideBounceChanges].map(changes => [...changes]),
      cameras: [view, coinView].map(({x, y, scale}) => ({x, y, scale})),
      scrollTop: zen ? null : mobileDraft?.matches ? Math.max(0, scrollTop - mobileFieldOffset()) : scrollTop,
      phase: {factor: phaseFactor, page: Number(phasePage.value), ...(frameSequenceActive() ? {slot:subframe} : {})}
    };
    if (includeErasures && scene.animatrix && !scene.animatrix.erasures) {
      const erasures = sequenceSearch?.captureManyErasures(scene);
      if (erasures) scene.animatrix.erasures = erasures;
    }
    return scene;
  }

  function waveSearchContext() {
    if (fieldWave?.rowPreview) return null;
    const animatrix = fieldWave?.captureReadyState();
    if (!animatrix) return null;
    const scene = {...captureShareScene(false), frame:animatrix.sourceFrame, lap:animatrix.sourceLap, animatrix};
    const phases = multiplePhaseView();
    return {generation:fieldWave.revision, pass:fieldWave.pass, blocks:fieldWave.blocks, scene, ready:true, computing:fieldWave.computing,
      phaseOrigins:phases ? fieldWave.blocks.map(block =>
        phaseSearchScope(block.source, true, block.freePositions)) : undefined};
  }

  async function restoreWaveSearchScene(hit) {
    const report = message => {
      const status = byId("romb-sequence-status-error");
      if (status) { status.hidden = !message; status.textContent = message; }
    };
    if (!fieldWave || libraryRestoring || fieldResize || pending || seekTarget !== null ||
        fieldWave.busy || recording || liveRecorder?.active) {
      sequenceSearch?.cancelPendingWaveHit();
      report("Дождитесь завершения перехода или записи и повторите переход к находке."); return;
    }
    let snapshot = null, previous = null, changed = false;
    const inert = root.inert;
    const blockKeys = event => { event.preventDefault(); event.stopImmediatePropagation(); };
    try {
      const saved = JSON.parse(JSON.stringify(hit.scene));
      saved.animatrix = {...saved.animatrix, pass:hit.frame, controlSource:hit.block};
      const scene = validateSharedScene(saved);
      if (!scene.animatrix) throw new Error("В находке нет сцены Аниматрицы.");
      snapshot = fieldWave.captureReadySnapshot(field.val.length);
      if (!snapshot) throw new Error("Дождитесь готового результата Аниматрицы.");
      previous = {scene:validateSharedScene(JSON.parse(JSON.stringify(captureShareScene()))),
        field:{W:field.W,H:field.H,val:field.val.slice()},
        run:{...captureMotionState(),apexWave,sliderMax:normalSliderMax,cycle:cycle ? {...cycle} : null},
        checkpoints, erasureOrigin, search:sequenceSearch?.captureSession(),
        playing, playDirection, adjacentLoop, difference:frameDifference, differenceAnchor, replayApexAfterWave};
      libraryRestoring = true; root.inert = true;
      window.addEventListener("keydown", blockKeys, true);
      report("Восстановление настроек, маршрутов и всех блоков находки…");
      changed = true;
      replayApexAfterWave = false;
      restore(scene.settings);
      reset(scene);
      while (pendingAnimatrix || pending || seekTarget !== null || fieldWave.busy) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      const ready = fieldWave.captureReadyState();
      const positions = scene.animatrix.sources ?? [{frame:scene.animatrix.sourceFrame,lap:scene.animatrix.sourceLap}];
      if (!ready || ready.pass !== scene.animatrix.pass || ready.mode !== scene.animatrix.mode ||
          !sameWaveFlow(ready, scene.animatrix) ||
          ready.apexSeed !== (scene.animatrix.apexSeed ?? "source") || ready.controlSource !== hit.block ||
          ready.sources.length !== positions.length || ready.sources.some((source,index) =>
            source.frame !== positions[index].frame || source.lap !== positions[index].lap)) {
        throw new Error(fieldError || "Не удалось полностью восстановить сцену находки.");
      }
      // Apply the archived camera before pending search focus runs on the first
      // paint; deferred view restoration must not overwrite that focus.
      restoreSharedView(scene); pendingSharedView = null;
      // The target owns its native and wave erasure journals; keep the archive
      // of findings and pending focus without importing the previous journals.
      sequenceSearch?.preserveManyFindings(previous.search);
      save(); report("");
    } catch (error) {
      sequenceSearch?.cancelPendingWaveHit();
      if (changed && previous) {
        try {
          const scene = {...previous.scene}; delete scene.animatrix;
          replayApexAfterWave = false;
          restore(scene.settings);
          reset(scene, {preparedField:previous.field, savedRun:previous.run});
          checkpoints = previous.checkpoints; erasureOrigin = previous.erasureOrigin;
          frameDifference = previous.difference; differenceAnchor = previous.differenceAnchor;
          fieldWave.restoreReadySnapshot(snapshot);
          sequenceSearch?.restoreSession(previous.search, field, waveSearchContext());
          configureCycle();
          if (cycle && previous.run.cycle) Object.assign(cycle, previous.run.cycle);
          playing = previous.playing; playDirection = previous.playDirection; adjacentLoop = previous.adjacentLoop;
          replayApexAfterWave = previous.replayApexAfterWave;
          sequenceSearch?.cancelPendingWaveHit();
        } catch (rollbackError) {
          report("Находка не открыта · " + error.message + ". Восстановление прежней сцены: " + rollbackError.message);
          return;
        }
      }
      report("Находка не открыта · " + (error.message || String(error)));
    } finally {
      if (snapshot) fieldWave.releaseReadySnapshot(snapshot);
      root.inert = inert; libraryRestoring = false;
      window.removeEventListener("keydown", blockKeys, true);
      syncTransport(); syncFrameSlider(); redraw();
    }
  }

  function invalidateWavePaint(context, index) {
    const block = context?.blocks[index];
    if (!block) return;
    if (context.blocks === fieldWave?.blocks) fieldWave.discardPassHistory(context.pass);
    waveColumnTops.delete(block.source);
    block.areaPainter = null;
    patternMarks = patternPainter = statisticsState = null;
    holeCountPainter?.clear();
    for (const {painter} of emptyFills) painter?.clear();
    invalidateContourRegions();
    let first = block.values.length, last = -1;
    for (let i = 0; i < block.values.length; i++) if (block.values[i] >= 0) {
      first = Math.min(first, i); last = i;
    }
    block.firstCell = first;
    block.firstRow = Math.floor(first / block.source.W);
    block.endRow = Math.ceil((last + 1) / block.source.W);
    if (block.apex) block.apex = block.apex.map(lane => ({...lane,
      cells:new Set([...lane.cells].filter(cell => block.values[cell] === lane.bit)),
      front:new Set([...lane.front].filter(cell => block.values[cell] === lane.bit))}));
    redraw();
  }

  function captureMotionState() {
    return {firstPaintedRow, endPaintedRow, branches: branches.map(item => ({...item})),
      jointPoints: jointPoints.map(point => ({...point})), spiral: {...spiral}, column, routeWrap, routeWrapY, routeReverse, routeBounce, routeInsideBounce, bounceContactSide, fieldAxisAOffset};
  }

  // Keep the frozen bits in this tab only, separate from settings and shared URLs.
  // Seven 2-bit cells per UTF-16 code unit stay outside the surrogate range.
  function cachePinnedRows(pin) {
    try {
      const blocks = [];
      const {bits,width,height,firstRow,endRow,at} = pin;
      for (let i=0; i<bits.length;) {
        const chunk = [];
        while (i<bits.length && chunk.length<8192) {
          let word = 0;
          for (let j=0; j<14 && i<bits.length; j+=2) word |= (bits[i++]+1) << j;
          chunk.push(word);
        }
        blocks.push(String.fromCharCode(...chunk));
      }
      sessionStorage.setItem(reloadKey+"_row_pin",blocks.join(""));
      pin.reload = {width,height,firstRow,endRow,at};
    } catch { /* A full or unavailable session store does not prevent live pinning. */ }
  }

  function restorePinnedRows(meta) {
    if (!meta || rowFill !== "previous" || rowVisibility === "all") return;
    try {
      const packed = sessionStorage.getItem(reloadKey+"_row_pin");
      const count = meta.width * meta.height;
      if (!packed || !Number.isSafeInteger(count) || count<=0 || packed.length !== Math.ceil(count/7)) return;
      const bits = new Int8Array(count);
      for (let i=0, k=0; i<count; k++) {
        const word=packed.charCodeAt(k);
        for (let j=0; j<14 && i<count; j+=2) bits[i++] = ((word >> j) & 3) - 1;
      }
      pinnedRows = {...meta,bits,reload:meta};
      syncRowPin();
      redraw();
    } catch { /* Fall back to the live previous frame. */ }
  }

  function saveReloadScene() {
    try {
      const scene = captureShareScene();
      if (!scene.animatrix) scene.frame = seekTarget ?? scene.frame;
      if (pendingSharedView) {
        scene.cameras = pendingSharedView.cameras;
        scene.scrollTop = pendingSharedView.scrollTop;
        scene.phase = pendingSharedView.phase;
      }
      sessionStorage.setItem(reloadKey, JSON.stringify({url: location.href, scene, rowPin:pinnedRows?.reload}));
      if (!pinnedRows?.reload) sessionStorage.removeItem(reloadKey+"_row_pin");
    } catch { /* Local preferences and the original link remain available. */ }
  }

  function readReloadScene() {
    if (performance.getEntriesByType("navigation")[0]?.type !== "reload") return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(reloadKey));
      if (saved?.url === location.href) {
        const scene = validateSharedScene(saved.scene);
        if (scene) reloadRowPin = saved.rowPin;
        return scene;
      }
    } catch { /* Ignore an unavailable or incomplete snapshot. */ }
  }

  function mountVariantComparison() {
    const button = byId("romb-compare-variants");
    if (!variantDialog) return;
    const panes = [...variantDialog.querySelectorAll("iframe")];
    const labels = [...variantDialog.querySelectorAll(".romb-variant-grid h3")];
    const ringButton = draftTwo && mainTab ? byId("romb-compare-ring") : null;
    const ringTrigger = byId("romb-wave-wrap-rows");
    let returnFocus;
    function showVariants(scene, ring = false) {
      scene.cameras = [];
      scene.scrollTop = null;
      scene.settings.plainReducedZoom = true;
      scene.settings.allowReducedZoom = false;
      scene.settings.gifCrop = {...scene.settings.gifCrop, enabled: false};
      if (ring) scene.settings.fixedExactZoom = false;
      let urls;
      try {
        urls = (ring ? [true, false] : [null, null]).map(wrapRows => {
          const variant = ring ? {...scene, animatrix:{...scene.animatrix, wrapRows}} : scene;
          const url = new URL(sceneUrl(variant));
          url.searchParams.set("compare-pane", ring ? "ring" : "1");
          url.searchParams.set("v", "455");
          return url.href;
        });
      } catch (error) {
        cycleNote.textContent = "Сравнение недоступно · " + error.message;
        cycleNote.hidden = false;
        return;
      }
      const names = ring ? ["Кольцо включено", "Кольцо выключено"] : ["Вариант А", "Вариант Б"];
      variantDialog.querySelector("#romb-variant-title").textContent = ring
        ? "Кольцо строк · проход " + formatter.format(scene.animatrix.pass) : "Сравнение вариантов";
      returnFocus = ring ? ringTrigger : null;
      stop();
      if (ring && fieldWave?.values) fieldWave.pause();
      announcePosition();
      panes.forEach((pane, index) => {
        labels[index].textContent = names[index];
        pane.title = "Поле · " + names[index];
        pane.src = urls[index];
      });
      variantDialog.showModal();
    }
    button?.addEventListener("click", () => {
      if (!fieldResize && !variantDialog.open) showVariants(captureShareScene());
    });
    if (ringButton && ringTrigger) {
      fieldBoard.append(ringButton);
      function positionRingComparison() {
        if (ringButton.hidden) return;
        const rect = ringTrigger.getBoundingClientRect();
        if (!rect.width || rect.bottom <= 0 || rect.top >= innerHeight) {
          ringButton.hidden = true;
          return;
        }
        const size = ringButton.offsetWidth, right = rect.right + 2;
        const edge = document.documentElement.clientWidth - size - 4;
        const left = right <= edge ? right : rect.left - size - 2;
        ringButton.style.left = clamp(left, 4, edge) + "px";
        ringButton.style.top = clamp(rect.top + (rect.height - size) / 2, 0, innerHeight - size) + "px";
      }
      const open = bindHoverShortcut(ringTrigger, ringButton, positionRingComparison);
      window.addEventListener("scroll", positionRingComparison, {capture:true, passive:true});
      ringTrigger.addEventListener("keydown", event => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        open();
        if (!ringButton.hidden) ringButton.focus({preventScroll:true});
      });
      ringButton.addEventListener("click", () => {
        if (!fieldWave || fieldResize || pendingAnimatrix || pending || seekTarget !== null ||
            fieldWave.busy || fieldWave.rowPreview || recording || liveRecorder?.active || variantDialog.open) return;
        const scene = captureShareScene();
        if (!scene.animatrix) {
          scene.animatrix = fieldWave.captureStartState();
          const erasures = sequenceSearch?.captureManyErasures(scene);
          if (erasures) scene.animatrix.erasures = erasures;
        }
        scene.animatrix.pass = Math.max(2, scene.animatrix.pass);
        showVariants(scene, true);
      });
    }
    variantDialog.addEventListener("close", () => {
      if (variantDialog.open) return;
      for (const pane of panes) pane.removeAttribute("src");
      returnFocus?.focus({preventScroll:true});
      returnFocus = null;
    });
    window.addEventListener("message", event => {
      if (variantDialog.open && event.origin === location.origin && event.data === "romb-close-variant-comparison" &&
          panes.some(pane => pane.contentWindow === event.source)) variantDialog.close();
    });
  }

  function sceneUrl(scene) {
    const bytes = new TextEncoder().encode(JSON.stringify(scene));
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    const code = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    if (code.length > shareCodeLimit) throw Error("История движения слишком велика для ссылки.");
    const publicPage = scene.animatrix || scene.settings.rhombBuilder ? "romb-2.html" : "romb.html";
    const base = !inline && ["http:", "https:"].includes(location.protocol)
      ? location.origin + location.pathname : "https://1001100.online/mayatnik/" + publicPage;
    return base + "#romb=" + code;
  }

  function readShareScene(hash = location.hash) {
    const code = new URLSearchParams(hash.slice(1)).get("romb");
    if (code === null) return;
    if (code.length > shareCodeLimit || !/^[A-Za-z0-9_-]+$/.test(code)) throw Error("Ссылка повреждена.");
    const binary = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return validateSharedScene(JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(bytes)));
  }

  function sameWaveFlow(ready, saved) {
    return ready.rule === (saved.rule ?? "xor") && ready.direction === (saved.direction ?? "down") && ready.wrapRows === (saved.wrapRows ?? false);
  }

  function validateSharedScene(scene) {
    if (![1, 2].includes(scene?.version) || !scene.settings || typeof scene.settings !== "object" || Array.isArray(scene.settings) ||
        !Number.isSafeInteger(scene.frame) || scene.frame < 0 || scene.frame > maxFrame ||
        !Number.isSafeInteger(scene.lap) || scene.lap < 0 || !Array.isArray(scene.routes) || ![3, 4, 5].includes(scene.routes.length)) {
      throw Error("В ссылке нет корректных настроек Ромбового Маятника.");
    }
    if (scene.animatrix !== undefined) {
      const wave = scene.animatrix;
      const keys = ["algorithm", "mode", "rule", "apexSeed", "direction", "wrapRows", "sourceFrame", "sourceLap", "pass", "sources", "controlSource", "erasures"];
      if (!wave || typeof wave !== "object" || Array.isArray(wave) ||
          Object.keys(wave).some(key => !keys.includes(key)) ||
          wave.algorithm !== "codeWave" || !["mixed", "pure"].includes(wave.mode) ||
          (wave.rule !== undefined && !["xor", "xnor"].includes(wave.rule)) ||
          (wave.apexSeed !== undefined && !["source", "first"].includes(wave.apexSeed)) ||
          (wave.direction !== undefined && !["down", "up"].includes(wave.direction)) ||
          (wave.wrapRows !== undefined && typeof wave.wrapRows !== "boolean") ||
          !Number.isSafeInteger(wave.sourceFrame) || wave.sourceFrame < 0 || wave.sourceFrame > maxFrame || wave.sourceFrame !== scene.frame ||
          !Number.isSafeInteger(wave.sourceLap) || wave.sourceLap < 0 || wave.sourceLap !== scene.lap ||
          !Number.isSafeInteger(wave.pass) || wave.pass < 0 || wave.pass > maxFrame ||
          (wave.sources !== undefined && (!Array.isArray(wave.sources) || wave.sources.length < 1 || wave.sources.length > 32 ||
            wave.sources.some(source => !source || typeof source !== "object" || Array.isArray(source) ||
              Object.keys(source).some(key => !["frame", "lap", "freePositions"].includes(key)) ||
              !Number.isSafeInteger(source.frame) || source.frame < 0 || source.frame > maxFrame ||
              !Number.isSafeInteger(source.lap) || source.lap < 0 ||
              (source.freePositions != null && !window.MayatnikRhombFreePhases?.validPositions(source.freePositions))))) ||
          (wave.controlSource !== undefined && wave.controlSource !== null &&
            (!Number.isSafeInteger(wave.controlSource) || wave.controlSource < 0 || wave.controlSource >= (wave.sources?.length ?? 1)))) {
        throw Error("В ссылке повреждены параметры Аниматрицы.");
      }
      window.MayatnikRhombSequenceSearch?.validateWaveErasures(wave.erasures, wave);
    }
    scene.routes = scene.routes.map(entries => {
      if (!Array.isArray(entries) || entries.some(entry => !Array.isArray(entry) ||
          !Number.isSafeInteger(entry[0]) || entry[0] < 0 || entry[0] > maxFrame || typeof entry[1] !== "boolean")) {
        throw Error("В ссылке повреждена история движения.");
      }
      const changes = new Map(entries);
      if (!changes.has(0) || changes.size !== entries.length) throw Error("В ссылке повреждена история движения.");
      return changes;
    });
    while (scene.routes.length < 5) scene.routes.push(new Map([[0, false]]));
    return scene;
  }

  function hubFrameLibraryRequest(action, scene) {
    return new Promise((resolve, reject) => {
      const request = ++nextFrameLibraryRequest;
      const timer = setTimeout(() => {
        frameLibraryRequests.delete(request);
        reject(new Error("Хаб не ответил на запрос библиотеки кадров."));
      }, 5000);
      frameLibraryRequests.set(request, result => {
        clearTimeout(timer);
        if (result.error) reject(new Error(result.error));
        else resolve(result.scene);
      });
      window.parent.postMessage({type:"zerk-hub-frame-library-request", request, action, scene}, hubTargetOrigin);
    });
  }

  function validateFrameSettings(settings) {
    // Validate old buffers against their saved geometry before replaying them.
    if (settings) settings = {bounceAtContact: false, bounceInsideAtContact: false, singleMiddleRow: false, triangleLevels:false,
      lowerLeftTurn: false, reflectedLowerInverse: false, fractalRhombs: false, fractalLower: false, fractalDownMode: "off", fractalLowerRate: {numerator:1, denominator:1}, adjacentFill: false, apexPaint: false, apexPaintPrevious: false, searchAxes:false, cornerPhases:false, cornerGrid:false, cornerGridMirrorBottom:false, cornerGridBottomFirst:false, cornerRhombs:false, cornerRhombBlend:"xor", cornerTipsDown:false, fillHoles:false, fillBetween:false, fillBetweenFour:false, fillBetweenVertical:true, fillBetweenHorizontal:true, colorHoleCounts:false, ...settings};
    if (!settings || ![...size.options].some(option => Number(option.value) === settings.rows) ||
        !fieldSizeOptions.includes(settings.factor) || !fieldSizeOptions.includes(settings.heightFactor) ||
        !(settings.widthSubtractOne === undefined || typeof settings.widthSubtractOne === "boolean") ||
        !validFraction(settings.widthFraction) || !validFraction(settings.heightFraction) ||
        !horizontalModes.includes(settings.horizontalMotion) || !motionModes.includes(settings.verticalMotion) ||
        !["together", "apart"].includes(settings.halves?.x) || !["together", "apart"].includes(settings.halves?.y) ||
        !Object.hasOwn(routeNames, settings.jointRoute) || !Object.hasOwn(vertexOrders, settings.vertexRoute) ||
        !["both", "left", "right"].includes(settings.triangleSide) || !["xor", "xnor", "or", "and"].includes(settings.buildMode) ||
        !Number.isSafeInteger(settings.fractalLevel) || settings.fractalLevel < 1 || settings.fractalLevel > 10 ||
        !normalizeFractalLowerRate(settings.fractalLowerRate) ||
        !["off", "parallel", "cascade"].includes(settings.fractalDownMode) ||
        !["off", "xor", "xnor"].includes(settings.cornerRhombBlend) ||
        Object.keys(options).some(key => typeof options[key] === "boolean" && typeof settings[key] !== "boolean")) {
      throw new Error("Повреждены настройки поля опорного кадра.");
    }
    const fractal = settings.fractalUpper || settings.fractalLower || settings.fractalDownMode !== "off";
    const vertex = !fractal && settings.vertexRoute !== "ordinary";
    if (settings.selectedAssembly === "four" && fourPendulums) return fourPendulums.dimensions(settings.rows);
    const rhombHeight = fractal
      ? settings.rows / 2 + (settings.fractalRhombs ? fractalTileHeight(settings.rows / 2, settings.fractalLevel) : 0)
      : settings.triangleOnly && settings.vertexRoute !== "cwRhomb" ? settings.rows / 2 : settings.rows - Number(settings.singleMiddleRow);
    const dimensions = measureField({
      rows: settings.rows, widthChoice: settings.factor, heightChoice: settings.heightFactor,
      widthFraction: settings.widthFraction, heightFraction: settings.heightFraction,
      widthSubtractOne: settings.widthSubtractOne,
      horizontal: vertex || (!fractal && settings.horizontalMotion !== "off"),
      vertical: vertex || (!fractal && settings.verticalMotion !== "off"),
      rhombHeight
    });
    if (dimensions.error) throw new Error(dimensions.error);
    return dimensions;
  }

  function validateLibraryFrame(metadata) {
    const scene = validateSharedScene({...metadata.scene, settings: {...metadata.scene?.settings}});
    if (metadata.waveResults !== undefined) {
      const results = metadata.waveResults;
      if (!scene.animatrix || !Array.isArray(results) || results.length !== (scene.animatrix.sources?.length ?? 1) ||
          results.some(result => !result || !Number.isSafeInteger(result.width) || result.width < 1 ||
            !Number.isSafeInteger(result.height) || result.height < 1 || result.width * result.height > 192 * 1024 * 1024 ||
            typeof result.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(result.sha256))) {
        throw new Error("Повреждены сведения о результатах Аниматрицы.");
      }
    }
    // Older saved frames contain only the upper tiles; preserve their original dimensions.
    scene.settings.fractalRhombs ??= false;
    const {width, height, motion, sliderMax, referenceLength, source, hub} = metadata;
    const dimensions = validateFrameSettings(scene.settings);
    // Earlier builds packed four independent buffers into a square one cell wider.
    const legacyFour = scene.settings.selectedAssembly === "four" && fourPendulums &&
      width === dimensions.columns + 1 && height === dimensions.height + 1;
    const keepsDuplicate = draftTwo && !hubFour && scene.settings.lowerPairXor !== true && scene.settings.middleRowMode === "duplicate";
    const legacyMiddleRow = scene.settings.singleMiddleRow !== true && !keepsDuplicate && scene.settings.selectedAssembly !== "four" &&
      !(scene.settings.fractalUpper || scene.settings.fractalLower || (scene.settings.fractalDownMode ?? "off") !== "off") &&
      (!scene.settings.triangleOnly || scene.settings.vertexRoute === "cwRhomb");
    function fitsAxis(actual, initial, open) {
      return Number.isSafeInteger(actual) && (actual === initial || (open && actual > initial && (actual - initial) % 2 === 0));
    }
    const inRange = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
    const validBranch = branch => Number.isSafeInteger(branch?.column) && [1, -1].includes(branch.direction);
    const pair = (items, check) => Array.isArray(items) && items.length === 2 && items.every(check);
    if ((!legacyFour && (!fitsAxis(width, dimensions.columns, dimensions.openWidth) ||
        !fitsAxis(height, dimensions.height, dimensions.openHeight))) ||
        !inRange(sliderMax, 0, maxFrame) || !motion || !inRange(motion.firstPaintedRow, -maxFrame, height) ||
        !inRange(motion.endPaintedRow, 0, height + maxFrame) || !Number.isSafeInteger(motion.column) ||
        !pair(motion.branches, validBranch) ||
        !pair(motion.jointPoints, point => Number.isSafeInteger(point?.center) && Number.isSafeInteger(point.top)) ||
        !motion.spiral || !["x", "y", "leg", "walked", "length"].every(key => Number.isSafeInteger(motion.spiral[key])) ||
        !inRange(motion.spiral.leg, 0, maxFrame) || !inRange(motion.spiral.length, 1, maxFrame) ||
        !inRange(motion.spiral.walked, 0, motion.spiral.length - 1) ||
        !["routeWrap", "routeWrapY", "routeReverse"].every(key => typeof motion[key] === "boolean") ||
        (typeof motion.routeBounce !== "boolean" &&
          (motion.routeBounce !== undefined || [...scene.routes[3].values()].some(Boolean))) ||
        (typeof motion.routeInsideBounce !== "boolean" &&
          (motion.routeInsideBounce !== undefined || [...scene.routes[4].values()].some(Boolean))) ||
        (motion.bounceContactSide !== undefined && ![-1, 0, 1].includes(motion.bounceContactSide)) ||
        (motion.bounceContactSide === undefined && [...scene.routes[4].values()].some(Boolean))) {
      throw new Error("Размеры и состояние движения в файле кадра не совпадают с настройками.");
    }
    const savedCycle = metadata.cycle;
    const reference = savedCycle?.reference;
    if ((savedCycle && !inRange(savedCycle.period, 0, maxFrame)) || (!savedCycle && scene.lap !== 0) ||
        (reference && (!Number.isSafeInteger(reference.column) || !pair(reference.branches, validBranch))) ||
        referenceLength !== (reference ? Math.ceil(width * height / 8) : 0)) {
      throw new Error("Повреждены сведения о повторе в файле кадра.");
    }
    if (source === "hub" ? (!hub || hub.version !== 1 || typeof metadata.hubBackground !== "boolean") : hub !== null) {
      throw new Error("Источник кадра не совпадает с настройками сцены.");
    }
    if (hub?.triangleSettings) validateFrameSettings(hub.triangleSettings);
    return {scene, legacyFour, legacyMiddleRow};
  }

  async function captureLibraryFrame() {
    if (fieldResize || recording || liveRecorder?.active) throw new Error("Дождитесь завершения подготовки поля или записи.");
    if (fieldWave?.rowPreview) throw new Error("Завершите построчный проход перед сохранением кадра.");
    if (fieldWave?.busy || sequenceSearch?.blocksManyStep(waveSearchContext()))
      throw new Error("Дождитесь готового результата Аниматрицы и завершения поиска во всех блоках.");
    fieldWave?.pause();
    stop();
    resumeHubScene = false;
    redraw();
    const hub = hubScene ? await hubFrameLibraryRequest("capture") : null;
    if (fieldResize) throw new Error("Дождитесь подготовки поля.");
    const scene = captureShareScene();
    const wave = fieldWave?.captureReadyState();
    const waveRevision = fieldWave?.revision;
    const waveResults = [];
    async function digest(bytes) {
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
    }
    if (wave) for (const block of fieldWave.blocks) waveResults.push({width:block.source.W,height:block.source.H,
      sha256:await digest(block.values)});
    if (wave && (fieldWave.revision !== waveRevision || fieldWave.busy))
      throw new Error("Аниматрица изменилась во время сохранения. Сохраните готовый результат ещё раз.");
    const {rows, buildMode, wrap, wrapY, reverseAtContact, bounceAtContact, bounceInsideAtContact, joinLeft, joinRight} = scene.settings;
    const source = hubScene ? "hub" : "rhomb";
    const overlays = hub ? [["triangle", "2M"], ["compare", "Треугъ"]]
      .filter(([id]) => hub.layers[id].enabled).map(([, label]) => label) : [];
    const extentLabel = (value, axis) => value === "fraction" ? fractionLabel(axis)
      : value === "unlimited" ? "∞" : axis === "x" ? widthPresetLabel(value) : value === "1.5" ? "1,5N" : value + "N−1";
    const fieldLabel = wave ? "Аниматрица · " + waveResults.length + " блоков · проход " + wave.pass + " · " + wave.mode + " · N=" + rows : selectedAssembly === "four" ? "Маятник · четыре ромба · N=" + rows + " · " + buildMode.toUpperCase() : [hubScene ? "Хаб" : "Ромбовый Маятник", "N=" + rows,
      "гор. " + extentLabel(width.value, "x"), "верт. " + extentLabel(heightFactor.value, "y"),
      buildMode.toUpperCase(), ...overlays].join(" · ");
    const comparison = hub?.compareSettings;
    const fieldKey = wave ? "animatrix:" + await digest(new TextEncoder().encode(JSON.stringify({settings:scene.settings,routes:scene.routes,animatrix:scene.animatrix,results:waveResults}))) : JSON.stringify([selectedAssembly === "four" ? "four-rhombs-shared" : source, motionKey(), buildMode, wrap, wrapY, reverseAtContact, bounceAtContact, bounceInsideAtContact, joinLeft, joinRight,
      hub?.length, hub?.layers, hub?.order, comparison?.mode, comparison?.fields, comparison?.mirror, comparison?.cycleMode]);
    if (wave && (fieldWave.revision !== waveRevision || fieldWave.busy ||
        JSON.stringify(sequenceSearch?.captureManyErasures(scene)) !== JSON.stringify(scene.animatrix.erasures)))
      throw new Error("Аниматрица изменилась во время сохранения. Сохраните готовый результат ещё раз.");
    const reference = cycle?.reference?.bits;
    const savedCycle = cycle ? {period: cycle.period, reference: cycle.reference
      ? {column: cycle.reference.column, branches: cycle.reference.branches} : null} : null;
    return {
      metadata: {source, fieldKey, fieldLabel, scene, hub, ...(wave ? {waveResults} : {}), width: field.W, height: field.H, motion: captureMotionState(),
        hubBackground: !fieldBoard.classList.contains("romb-field-without-background"),
        sliderMax: normalSliderMax, cycle: savedCycle, referenceLength: reference?.byteLength ?? 0},
      bits: field.val, reference
    };
  }

  async function openLibraryFrame(metadata, bits, entry, reference) {
    const {scene, legacyFour, legacyMiddleRow} = validateLibraryFrame(metadata);
    if (metadata.source === "hub" && !hubScene) {
      if (!entry.persisted) throw new Error("Этот файл относится к Хабу. Импортируйте его в Хабе, чтобы открыть все слои.");
      const url = new URL("../index.html", location.href);
      url.searchParams.set("referenceFrame", entry.id);
      location.assign(url.href);
      return;
    }
    if (fieldResize || recording || liveRecorder?.active) throw new Error("Дождитесь завершения подготовки поля или записи.");
    if ((reference?.byteLength ?? 0) !== metadata.referenceLength) throw new Error("Файл кадра обрезан.");
    if (fieldWave?.busy) throw new Error("Дождитесь готового результата Аниматрицы.");
    const verify = Boolean(scene.animatrix && metadata.waveResults);
    const readySnapshot = verify ? fieldWave?.captureReadySnapshot(field.val.length) : null;
    const previousInert=root.inert;
    const blockLibraryKeys=event=>{event.preventDefault();event.stopImmediatePropagation();};
    let previous;
    try {
      previous = verify ? {scene:validateSharedScene(captureShareScene()), field:{W:field.W,H:field.H,val:field.val.slice()},
        search:sequenceSearch?.captureSession(), erasureOrigin, replayApexAfterWave, checkpoints:new Map(checkpoints),
        playing, playDirection, adjacentLoop,
        previousFrameBits, frameDifference, screenDifference, differenceAnchor,
        run:{...captureMotionState(),apexWave,sliderMax:normalSliderMax,cycle:cycle ? {...cycle} : null}} : null;
    } catch (error) { fieldWave?.releaseReadySnapshot(readySnapshot); throw error; }
    async function settled() {
      while (pendingAnimatrix || pending || seekTarget !== null || fieldWave?.busy)
        await new Promise(resolve => requestAnimationFrame(resolve));
    }
    libraryRestoring = verify;
    try {
    if(verify) {
      replayApexAfterWave=false;root.inert=true;
      window.addEventListener("keydown",blockLibraryKeys,true);
    }
    stop();
    resumeHubScene = false;
    if (hubScene) {
      const hub = metadata.hub ?? await hubFrameLibraryRequest("capture");
      if (!metadata.hub) {
        hub.layers.rhomb.enabled = true;
        hub.layers.rhomb.alpha = 1;
        hub.layers.triangle.enabled = hub.layers.compare.enabled = false;
      }
      await hubFrameLibraryRequest("restore", hub);
      if (metadata.hub) {
        setHubFieldBackground(metadata.hubBackground);
        try { localStorage.setItem("zerk_hub_rhomb_field_background", metadata.hubBackground ? "on" : "off"); } catch {}
      }
    }
    const savedCycle = metadata.cycle ? {...metadata.cycle, reference: metadata.cycle.reference
      ? {...metadata.cycle.reference, bits: reference} : null} : null;
    restore(scene.settings);
    if (legacyFour || legacyMiddleRow || options.apexPaint) reset(scene);
    else reset(scene, {
      preparedField: {W:metadata.width, H:metadata.height, val:bits},
      savedRun: {...metadata.motion, sliderMax:metadata.sliderMax, cycle:savedCycle}
    });
    if (verify) {
      await settled();
      const ready = fieldWave?.captureReadyState(), revision = fieldWave?.revision;
      if (!ready || ready.pass !== scene.animatrix.pass || ready.mode !== scene.animatrix.mode ||
          !sameWaveFlow(ready, scene.animatrix) ||
          fieldWave.blocks.length !== metadata.waveResults.length) throw Error("Аниматрица не восстановлена полностью.");
      for (let index = 0; index < metadata.waveResults.length; index++) {
        const expected = metadata.waveResults[index], block = fieldWave.blocks[index];
        const digest = await crypto.subtle.digest("SHA-256", block.values);
        const sha256 = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2,"0")).join("");
        if (block.source.W !== expected.width || block.source.H !== expected.height || sha256 !== expected.sha256 ||
            fieldWave.revision !== revision || fieldWave.busy)
          throw Error("Результат блока " + (index + 1) + " не совпал с сохранённым кадром.");
      }
    }
    save();
    } catch (error) {
      if (previous) {
        replayApexAfterWave=false;
        restore(previous.scene.settings);
        // Restore the native run first, then the exact retained wave buffers.
        // The failed import must not rebuild or replace the previous journals.
        reset({...previous.scene,animatrix:undefined},{preparedField:previous.field,savedRun:previous.run});
        fieldWave?.restoreReadySnapshot(readySnapshot);
        sequenceSearch?.restoreSession(previous.search,field,waveSearchContext());
        configureCycle();
        if(cycle && previous.run.cycle)Object.assign(cycle,previous.run.cycle);
        erasureOrigin=previous.erasureOrigin;checkpoints=previous.checkpoints;
        replayApexAfterWave=previous.replayApexAfterWave;
        previousFrameBits=previous.previousFrameBits;frameDifference=previous.frameDifference;
        screenDifference=previous.screenDifference;differenceAnchor=previous.differenceAnchor;
        playDirection=previous.playDirection;adjacentLoop=previous.adjacentLoop;setPlaying(previous.playing);
      }
      throw error;
    } finally {
      fieldWave?.releaseReadySnapshot(readySnapshot);libraryRestoring=false;root.inert=previousInert;
      window.removeEventListener("keydown",blockLibraryKeys,true);redraw();
    }
  }

  function loadShareScene() {
    try {
      const scene = readShareScene();
      if (scene && hubScene) {
        let preferences;
        try { preferences = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Optional preferences. */ }
        restore({
          ...scene.settings, ...hubVisualDefaults, ...preferences,
          lowerPairXor: scene.settings.lowerPairXor ?? preferences?.lowerPairXor,
          lowerLeftTurn: scene.settings.lowerLeftTurn === true
        });
      } else if (scene) restore(scene.settings);
      return scene;
    } catch (error) {
      showShareStatus("Ссылка не открыта · " + (error.message || String(error)));
    }
  }

  function restoreSharedView(scene) {
    const slot = scene.phase?.slot;
    subframe = Number.isSafeInteger(slot) && slot >= 0 && slot <= lastSubframe() ? slot : 0;
    if (frameSequenceActive()) syncTransport();
    for (const [index, camera] of [view, coinView].entries()) {
      const saved = scene.cameras?.[index];
      if (!saved || ![saved.x, saved.y].every(value => Number.isFinite(value) && Math.abs(value) <= maxFrame)) continue;
      camera.x = saved.x;
      camera.y = saved.y;
      if (saved.scale === null) camera.scale = null;
      if (Number.isFinite(saved.scale) && saved.scale >= 1 / maxFrame && saved.scale <= maxFrame) {
        camera.scale = limitPixelScale(saved.scale, camera);
      }
    }
    phaseFactor = Number.isSafeInteger(scene.phase?.factor) && scene.phase.factor > 0 && scene.phase.factor <= maxFrame
      ? scene.phase.factor : 0;
    phasePage.value = Number.isSafeInteger(scene.phase?.page) && scene.phase.page > 0 ? String(scene.phase.page) : "1";
  }

  function showShareStatus(message, url = "") {
    shareStatus.textContent = message;
    shareStatus.hidden = false;
    shareUrlInput.value = url;
    shareUrlInput.hidden = !url;
    syncMirrors();
  }

  async function copyShareUrl(url) {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        return true;
      }
    } catch { /* Try copying through the document. */ }
    const previousFocus = document.activeElement;
    const text = document.createElement("textarea");
    text.value = url;
    text.readOnly = true;
    text.style.position = "fixed";
    text.style.left = "-9999px";
    (document.fullscreenElement || document.body).append(text);
    try {
      text.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      text.remove();
      previousFocus?.focus({preventScroll: true});
    }
  }

  function canShareScene() {
    return !sharingScene && !fieldResize && !pendingAnimatrix &&
      (!fieldWave?.values || (!fieldWave.busy && !fieldWave.rowPreview));
  }

  function syncShareControls() {
    const disabled = !canShareScene();
    for (const button of [shareButton, statisticsShareButton, libraryShareButton]) {
      if (!button) continue;
      button.disabled = disabled;
      button.setAttribute("aria-disabled", String(disabled));
    }
  }

  async function createShareLink(event) {
    if (!canShareScene()) return;
    const fromStatistics = event?.currentTarget === statisticsShareButton;
    const fromLibraryShortcut = event?.currentTarget === libraryShareButton;
    const report = (message, url = "", badge = "✓") => {
      showShareStatus(message, url);
      if (fromLibraryShortcut) {
        announcement.textContent = message;
        const label = libraryShareButton.lastElementChild;
        label.textContent = badge;
        clearTimeout(libraryShareFeedbackTimer);
        libraryShareFeedbackTimer = setTimeout(() => { label.textContent = "Ссылка"; }, 2000);
      }
      if (!fromStatistics) return;
      const input = byId("romb-info-share-url");
      byId("romb-info-share-status").textContent = message;
      input.value = url;
      input.hidden = !url;
      byId("romb-info-frame").scrollTop = 0;
    };
    sharingScene = true;
    syncShareControls();
    syncMirrors();
    try {
      const scene = captureShareScene();
      const url = sceneUrl(scene);
      const copied = copyShareUrl(url);
      // Start the clipboard and TXT actions in the click event even if storage is unavailable.
      const saved = linkLibrary?.remember(url).catch(() => null);
      const file = new Blob([url + "\n"], {type: "text/plain;charset=utf-8"});
      const downloadUrl = downloadFrameFile(file, "romb-mayatnik-" + scene.frame + ".txt");
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
      const added = await saved;
      const failed = added === null || (mainTab && !linkLibrary);
      const note = failed ? " В библиотеку не записано. Проверьте доступ к хранилищу браузера."
        : !linkLibrary ? "" : added ? " Сохранено в «Библиотека → Ссылки»." : " Уже есть в «Библиотека → Ссылки».";
      if (await copied) report("Ссылка скопирована. Файл TXT передан для скачивания." + note, "", failed ? "!" : "✓");
      else report("Файл TXT передан для скачивания. Ссылку можно скопировать из поля." + note, url, failed ? "!" : "TXT");
    } catch (error) {
      report("Ссылка не создана · " + (error.message || String(error)), "", "!");
    } finally {
      sharingScene = false;
      syncShareControls();
      syncMirrors();
    }
  }

  function waveExportPixels(result, geometry, full = true, layout = null) {
    const {width, height, x:originX, y:originY, scale} = geometry;
    const output = new Uint32Array(width * height), samples = createFlatSamples(width, true);
    const items = layout ? layout.map((item, index) => ({...item, block:result.blocks[index]}))
      : waveFieldLayout(result.blocks, full, result.pass).items;
    for (const item of items) {
      const {block, bounds} = item;
      const top = Math.max(0, Math.floor(originY + item.top * scale));
      const bottom = Math.min(height, Math.ceil(originY + (item.top + item.height) * scale));
      if (bottom <= top) continue;
      const pixels = output.subarray(top * width, bottom * width);
      paintWaveBlockPixels(block, result.pass, item.parts ?? waveBlockParts(block, full, result.pass).parts,
        {width, height:bottom - top, scale, x:originX + (item.left - bounds.left) * scale,
          y:originY + (item.top - bounds.top) * scale - top}, pixels, samples);
    }
    return new Uint8ClampedArray(output.buffer);
  }

  function renderWaveExport(result, {scale = 1, full = true, bounds:crop = null, layout = null} = {}) {
    const previousSample = paintScene.plainSample;
    paintScene.plainSample = null;
    try {
      const bounds = crop ?? waveFieldLayout(result.blocks, full, result.pass).bounds;
      const left = Math.floor(bounds.left), top = Math.floor(bounds.top);
      const width = Math.ceil((Math.ceil(bounds.right) - left) * scale);
      const height = Math.ceil((Math.ceil(bounds.bottom) - top) * scale);
      if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
          width > 32768 || height > 32768 || width * height > 32 * 1024 * 1024) {
        throw new RangeError("Все блоки не помещаются в холст экспорта до 32768 пикселей по стороне и 32 МиПкс.");
      }
      const target = document.createElement("canvas"); target.width = width; target.height = height;
      const context = target.getContext("2d");
      if (!context) throw new Error("Не удалось создать холст Аниматрицы.");
      syncPalette(getComputedStyle(root));
      const savedStrobe = strobeRendering, savedFocus = screenHoleFocus;
      try {
        // File frames use deterministic pass parity, never the wall-clock strobe.
        strobeRendering = false; screenHoleFocus = null;
        const data = waveExportPixels(result, {width, height, x:-left * scale, y:-top * scale, scale}, full, layout);
        context.putImageData(new ImageData(data, width, height), 0, 0);
      } finally { strobeRendering = savedStrobe; screenHoleFocus = savedFocus; }
      return target;
    } finally { paintScene.plainSample = previousSample; }
  }

  async function saveWaveExport(kind, exact = null) {
    if (waveExporter?.busy) { waveExporter.cancel(); return; }
    const status = kind === "png" ? pngStatus : exact ? byId("romb-live-status") : gifStatus;
    status.hidden = false;
    if (!waveExporter) { status.textContent = "Модуль экспорта Аниматрицы недоступен."; return; }
    if (kind !== "png" && !exact && gifFullCycle) {
      status.textContent = "У Аниматрицы нет заданного полного цикла: выключите «Весь цикл» и выберите диапазон."; return;
    }
    const cancel = document.createElement("button"), progress = document.createElement("span");
    cancel.type = "button"; cancel.className = "gz-hx"; cancel.dataset.waveCancel = "";
    cancel.textContent = "■"; cancel.title = cancel.ariaLabel = "Отменить экспорт Аниматрицы";
    cancel.addEventListener("click", () => waveExporter.cancel());
    progress.textContent = "Подготовка всех блоков… "; status.replaceChildren(progress, cancel);
    try {
      const range = exact?.range ?? gifRange;
      const scale = kind === "video" ? 1 : Math.max(1, Math.round(selectedFieldScale(projectedBounds())));
      const result = await waveExporter[kind]({first:range[0], last:range[1], step:stepCount(),
        fps:1000 / Math.max(kind === "gif" ? 10 : kind === "video" && !exact ? 1000 / 24 : 1, delay),
        scale, lossless:exact?.lossless === true,
        onProgress(value) { progress.textContent = `Аниматрица · ${value.complete ?? 0}/${value.total ?? "…"} · ${value.phase ?? "расчёт"} `; }});
      const url = downloadFrameFile(result.blob, result.filename);
      const description = new Blob([JSON.stringify(result.metadata, null, 2)], {type:"text/plain;charset=utf-8"});
      const metadataUrl = downloadFrameFile(description, result.filename.replace(/\.[^.]+$/, "") + ".txt");
      setTimeout(() => { URL.revokeObjectURL(url); URL.revokeObjectURL(metadataUrl); result.dispose?.(); }, 60000);
      status.textContent = `Готово · ${result.width} × ${result.height} · ${result.frames} кадров · все ${fieldWave.blocks.length} блоков`;
    } catch (error) {
      status.textContent = error.name === "AbortError" ? "Экспорт отменён. Готовая сцена сохранена."
        : "Экспорт не завершён · " + (error.message || String(error));
    } finally { cancel.remove(); syncMirrors(); }
  }

  async function saveFramePng(coin = false) {
    if (!coin && fieldWave?.values) return saveWaveExport("png");
    if (pngButton.disabled) return;
    const status = coin ? byId("romb-coin-png-status") : pngStatus;
    status.hidden = false;
    status.textContent = "Подготовка PNG…";
    pngButton.disabled = true;
    syncMirrors();
    try {
      const number = frame;
      const geometry = frameExportGeometry(coin);
      const {x, y, width, height, scale} = geometry;
      if (width > 32768 || height > 32768 || width * height > 32 * 1024 * 1024) {
        throw Error("Полный кадр слишком велик (" + width + " × " + height + "). Уменьшите масштаб или размер поля.");
      }
      const target = document.createElement("canvas");
      target.width = width;
      target.height = height;
      const targetContext = target.getContext("2d");
      if (!targetContext) throw Error("Браузер не смог создать холст для PNG.");
      const styles = getComputedStyle(root);
      syncPalette(styles);
      const marks = coin ? undefined : livePatternMarks();
      const data = exportFramePixels({...geometry, marks});
      targetContext.putImageData(new ImageData(data, width, height), 0, 0);
      if (!coin && !geometry.assemblyOnly) paintFieldGuides(targetContext, x, y, scale, devicePixelRatio || 1, styles);
      const file = await new Promise(resolve => target.toBlob(resolve, "image/png"));
      if (!file?.size) throw Error("Браузер не смог создать PNG.");
      const url = downloadFrameFile(file, (coin ? "romb-moneta-" : "romb-mayatnik-") + number + ".png");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = "PNG кадра " + formatter.format(number) + " готов · " + width + " × " + height;
    } catch (error) {
      status.textContent = "PNG не сохранён · " + (error.message || String(error));
    } finally {
      pngButton.disabled = false;
      syncMirrors();
    }
  }

  function prepareGifRun(job, first) {
    const live = runState();
    const wholeCycle = first === null;
    job.run = {...live, field: MAYATNIK.field(field.W, field.H, "empty"),
      routeChanges: new Map(wholeCycle ? [[0, currentWrap()]] : routeChanges),
      verticalRouteChanges: new Map(wholeCycle ? [[0, currentWrapY()]] : verticalRouteChanges),
      reversalChanges: new Map(wholeCycle ? [[0, currentReverse()]] : reversalChanges),
      bounceChanges: new Map(wholeCycle ? [[0, currentBounce()]] : bounceChanges),
      insideBounceChanges: new Map(wholeCycle ? [[0, currentInsideBounce()]] : insideBounceChanges)};
    const useLive = !wholeCycle && live.frame <= first;
    const checkpoint = wholeCycle ? null : findCheckpoint(first, useLive ? live.frame : 0);
    withGifRun(job, () => {
      if (checkpoint) restoreCheckpoint(checkpoint.at, checkpoint.saved);
      else if (useLive) restoreCheckpoint(live.frame, {...live, bits: live.field.val, width: live.field.W, height: live.field.H});
      else initializeRun();
    });
  }

  // Collect real Pendulum frames in the same private run used by the exporter.
  // Each checkpoint owns its bits and motion before the next frame advances.
  function prepareWaveSources(positions, retainedBytes = 0, reusable = null) {
    const budget = 192 * 1024 * 1024;
    const captures = new Array(positions.length);
    const ordered = positions.map((position, index) => ({...position, index})).filter(position => {
      const run = reusable?.[position.index];
      if (run?.frame !== position.frame || run.sourceLap !== position.lap) return true;
      captures[position.index] = run;
      return false;
    }).sort((a, b) => a.frame - b.frame);
    if (!ordered.length) return {advance:() => captures};
    let bytes = retainedBytes, cursor = 0;
    const job = {};
    const estimateApex = waves => (waves ?? []).reduce((sum, wave) => sum + (wave.cells.size + wave.front.size) * 32, 0);
    const checkBudget = extra => {
      if (bytes + extra > budget) throw new RangeError("Для выбранных кадров нужно больше 192 МиБ. Уменьшите число кадров или размер поля.");
    };
    const buffers = showFrameDifference ? 4 : 3;
    const reusedBufferBytes = captures.reduce((sum, run) => sum + (buffers - 1) * run.field.val.length, 0);
    checkBudget(field.val.length * (buffers * ordered.length + 1) + reusedBufferBytes);
    bytes += reusedBufferBytes;
    collectingWaveSource = true;
    try {
      const first = ordered[0], previous = reusable?.[first.index];
      prepareGifRun(job, first.frame);
      if (previous && previous.sourceLap === first.lap && previous.frame > job.run.frame && previous.frame <= first.frame &&
          previous.field.W === job.run.field.W && previous.field.H === job.run.field.H) {
        const {W, H, val} = previous.field;
        withGifRun(job, () => restoreCheckpoint(previous.frame, {...previous, bits:val, width:W, height:H}));
      }
    }
    finally { collectingWaveSource = false; }
    return {
      advance(deadline) {
        collectingWaveSource = true;
        try { withGifRun(job, () => {
          while (cursor < ordered.length) {
            const position = ordered[cursor];
            if (frame < position.frame) {
              // Match the exporter's replay, including recorded route changes;
              // never advance the live transport or replace its checkpoints.
              if (hasFieldAxisA && frame % 2 === 0) fieldAxisAOffset = measureFieldAxisAOffset();
              advancePass();
              sequenceSearch?.replayErasure(field, frame);
              checkBudget(field.val.length);
            } else {
              sequenceSearch?.replayErasure(field, frame);
              const apexBytes = estimateApex(apexWave);
              checkBudget((buffers + 1) * field.val.length + 2 * apexBytes);
              const captured = {...runState(), ...captureMotionState(),
                field:{W:field.W, H:field.H, val:field.val.slice()}, apexWave, sourceLap:position.lap};
              captures[position.index] = captured;
              bytes += buffers * field.val.length + 2 * apexBytes;
              cursor++;
            }
            if (performance.now() >= deadline) break;
          }
        }); } finally { collectingWaveSource = false; }
        return cursor === ordered.length ? captures : null;
      }
    };
  }

  function videoGeometry(coin, area, assemblyOnly = "") {
    const left = Math.floor(area.left), top = Math.floor(area.top);
    const width = Math.ceil(area.right) - left, height = Math.ceil(area.bottom) - top;
    if (![left, top, width, height].every(Number.isSafeInteger) || width < 1 || height < 1) {
      throw Error("Недопустимые границы видеокадра.");
    }
    return {coin, assemblyOnly, width, height, scale:1, x:-left, y:-top,
      bounds:{left, top, right:left + width, bottom:top + height}, clipped:false};
  }

  function paintVideoWatermark(context, width, height) {
    window.ZerkaliusWatermark.paint(context, width, height, "РОМБ-МАЯТНКЪ");
  }

  function videoFrameCanvas(job) {
    const {width, height, x, y, scale, coin} = job;
    const source = document.createElement("canvas");
    source.width = width;
    source.height = height;
    const raster = source.getContext("2d");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", {alpha: false});
    if (!raster || !context) throw Error("Браузер не смог создать холст видео выбранного размера.");
    context.imageSmoothingEnabled = false;
    context.fillStyle = "#0b1620";
    const styles = getComputedStyle(root);
    let signature;
    if (job.videoSignature) {
      const holder = document.createElement("div");
      watermark.mountSignature(holder);
      const image = holder.firstElementChild;
      const scale = Math.min(1, width / image.width, height / image.height);
      const stampWidth = Math.max(1, Math.round(image.width * scale));
      const stampHeight = Math.max(1, Math.round(image.height * scale));
      const left = Math.floor((width - stampWidth) / 2);
      const top = Math.max(0, height - stampHeight - 1);
      signature = {image, left, top, width:stampWidth, height:stampHeight};
    }
    let insetJob, insetCanvas, insetContext;
    if (job.videoInset && !fullPhaseLayout()) {
      insetJob = {...job.videoInset, patterns:job.patterns, skipCornerPhases:true, frameStrobe:job.frameStrobe};
      insetCanvas = document.createElement("canvas");
      insetCanvas.width = insetJob.width;
      insetCanvas.height = insetJob.height;
      insetContext = insetCanvas.getContext("2d");
      if (!insetContext) throw Error("Браузер не смог создать холст второй рамки.");
    }
    return {
      canvas,
      draw() {
        withGifRun(job, () => {
          raster.putImageData(new ImageData(exportFramePixels(job), width, height), 0, 0);
          if (!coin && !job.assemblyOnly && !fullPhaseLayout()) {
            paintFieldGuides(raster, x, y, scale, 1, styles, job.painter);
          }
          if (insetJob) {
            insetContext.putImageData(new ImageData(exportFramePixels(insetJob), insetJob.width, insetJob.height), 0, 0);
            paintFieldGuides(insetContext, insetJob.x, insetJob.y, insetJob.scale, 1, styles, insetJob.painter);
          }
        });
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(source, 0, 0);
        if (job.overview) context.drawImage(job.overview.canvas, job.overview.left, job.overview.top);
        if (insetCanvas) {
          const insetLeft = canvas.width - insetCanvas.width;
          context.fillRect(insetLeft, 0, insetCanvas.width, insetCanvas.height);
          context.drawImage(insetCanvas, insetLeft, 0);
        }
        for(const box of job.cornerRects ?? []) context.drawImage(source,box.x,box.y,box.width,box.height,box.x,box.y,box.width,box.height);
        if (signature) {
          context.drawImage(signature.image, signature.left, signature.top, signature.width, signature.height);
        } else if (job.watermark) paintVideoWatermark(context, canvas.width, canvas.height);
      }
    };
  }

  async function recordVideoInWorker(canvas, codec, destination) {
    const worker = new Worker(new URL("mayatnik-rhomb-video-worker.js?v=117", location.href));
    let pending, closed = false;
    function close(error) {
      if (closed) return;
      closed = true;
      worker.terminate();
      pending?.reject(error ?? Error("Фоновая сборка остановлена."));
      pending = null;
    }
    worker.addEventListener("error", event => {
      event.preventDefault();
      close(Error(event.message || "Ошибка фоновой сборки."));
    });
    worker.addEventListener("messageerror", () => close(Error("Ошибка передачи данных видео.")));
    worker.addEventListener("message", ({data}) => {
      if (data.error) close(Error(data.error));
      else {
        const callback = pending;
        pending = null;
        callback?.resolve(data.file);
      }
    });
    function request(message, transfer = []) {
      if (closed) return Promise.reject(Error("Фоновая сборка остановлена."));
      return new Promise((resolve, reject) => {
        pending = {resolve, reject};
        try { worker.postMessage(message, transfer); }
        catch (error) {
          pending = null;
          reject(error);
        }
      });
    }
    try {
      await request({type: "start", width: canvas.width, height: canvas.height, codec, destination});
    } catch (error) {
      close();
      throw error;
    }
    return {
      async add(time, duration) {
        const picture = await createImageBitmap(canvas, codec.lossless ? {colorSpaceConversion:"none",premultiplyAlpha:"none"} : {});
        try { await request({type: "frame", picture, time, duration}, [picture]); }
        finally { picture.close(); }
      },
      async finish() {
        const file = await request({type: "finish"});
        close();
        return file;
      },
      async cancel() {
        if (closed) return;
        try { await request({type: "cancel"}); }
        finally { close(); }
      }
    };
  }

  async function recordVideo(canvas, codec, destination) {
    if (typeof Worker === "function" && typeof OffscreenCanvas === "function" && typeof createImageBitmap === "function") {
      try { return await recordVideoInWorker(canvas, codec, destination); }
      catch { /* Use the encoder in this isolated tab when worker setup is unavailable. */ }
    }
    let stream;
    try {
      if (destination) stream = await destination.createWritable();
      const movie = codec.lossless
        ? await window.MayatnikLosslessVideo.create(canvas,stream)
        : await window.MayatnikVideoRender.recordCanvas(canvas, codec, stream);
      return {
        add: movie.add,
        async finish() {
          const file = await movie.finish();
          await stream?.close();
          stream = null;
          return file;
        },
        async cancel() {
          await movie.cancel();
          await stream?.abort().catch(() => {});
        }
      };
    } catch (error) {
      await stream?.abort().catch(() => {});
      throw error;
    }
  }

  function videoDescription(scene, start, end, stride, count, duration, geometry, filename, cropped, lossless = false) {
    scene.frame = start;
    scene.lap = 0;
    let source;
    try { source = sceneUrl(scene); }
    catch { source = JSON.stringify(scene); }
    const assembly = assemblyNames[geometry.assemblyOnly];
    const title = "Ромбовый Маятник" + (assembly ? " · " + assembly : "") + " · " +
      formatter.format(start) + "–" + formatter.format(end) + " · " + geometry.width + " × " + geometry.height;
    return new Blob([
      title + "\n\n" +
      "N = " + formatter.format(scene.settings.rows) + ". Кадры " + start + "–" + end +
      ", шаг " + stride + ", всего " + formatter.format(count) + " состояний поля.\n" +
      (assembly ? "Только сборка «" + assembly + "».\n" : "") +
      (cropped ? "Выбранная рамка" : "Поле") + " · " + geometry.width + " × " + geometry.height +
      " пикселей при масштабе 1/1." + (geometry.clipped ? " В кадре центральная часть области." : "") + "\n" +
      "Видео " + geometry.width + " × " + geometry.height + ", без добавленных полей, длительность " + formatVideoDuration(duration) + ", без звука.\n" +
      (lossless ? "Без потерь: PNG-кадры RGB в MOV; без YUV 4:2:0. Нужен плеер с поддержкой PNG/MOV.\n" : "Видео с потерями: обычный браузерный кодек.\n") +
      "Файл " + filename + "\n\nСцена и настройки\n" + source + "\n\nЗеркалиус\nhttps://1001100.online/\n"
    ], {type: "text/plain;charset=utf-8"});
  }

  function toggleRecording(coin = false, video = false, exact = null) {
    if (!coin && fieldWave?.values) { saveWaveExport(video ? "video" : "gif", exact); return; }
    if (fieldResize) return;
    const status = exact ? byId("romb-live-status") : coin ? byId("romb-record-status-coin") : gifStatus;
    status.hidden = false;
    if (hubTriangles || hubLayers.triangle.enabled || !hubLayers.rhomb.enabled || hubLayers.rhomb.alpha !== 1) {
      status.textContent = "Треугольники доступны в живой записи. Для точной сборки отключите «Треугъ» в «Вид».";
      return;
    }
    const range = exact ? exact.range : gifFullCycle ? null : [...gifRange];
    const growing = openFieldWidth || openFieldHeight;
    if (!range && growing) {
      status.textContent = "Для растущего поля выберите диапазон кадров.";
      return;
    }
    if (!range && isJoint() && jointRoute.value.startsWith("spiral")) {
      status.textContent = "У расширяющейся спирали нет полного цикла: длина витка растёт.";
      return;
    }
    const camera = coin ? coinView : view;
    const assemblyOnly = coin ? "" : isolatedAssembly();
    const resultBounds = assemblyResultBounds(assemblyOnly);
    if (video && !camera.gifCrop.enabled) {
      const element = coin ? combinedCanvas : canvas;
      camera.gifCrop.enabled = true;
      camera.gifCrop.locked = false;
      if (!camera.gifCrop.format) camera.gifCrop.area = resultBounds ?? initialGifCrop(camera, element, gifCropLimits(camera), 1);
      const box = gifCropArea(camera, element);
      status.textContent = "Границы видео показаны на поле: " + (box.right - box.left) + " × " +
        (box.bottom - box.top) + " · 1/1. Края и углы меняют размер, внутри — перенос. Нажмите кнопку сборки ещё раз.";
      syncEdgeButtons(); save(); redraw();
      return;
    }
    const cropped = camera.gifCrop.enabled;
    const area = cropped ? gifCropArea(camera, coin ? combinedCanvas : canvas)
      : !coin ? resultBounds ?? (growing ? gifOpenFieldBounds(range[1]) : null) : null;
    try {
      const geometry = video ? videoGeometry(coin, area ?? (coin ? coinBounds() : fullFieldBounds()), assemblyOnly)
        : frameExportGeometry(coin, {area, minimumScale:0});
      const {width, height} = geometry;
      if (width > 65535 || height > 65535) {
        status.textContent = "Сторона записи должна быть до 65 535 пикселей. " +
          (video ? "Уменьшите рамку видео; масштаб остаётся 1/1." : "Уменьшите масштаб или выберите область GIF.");
        return;
      }
      if (growing && width * height > MayatnikEdgeFlow.MAX_CELLS) {
        status.textContent = "Кадр слишком велик для этого поля. " +
          (video ? "Уменьшите рамку видео; масштаб остаётся 1/1." : "Уменьшите масштаб или выберите область GIF.");
        return;
      }
      const overviewBackground = !rhombCopiesActive() && selectedAssembly !== "four" && !coin && !assemblyOnly && overviewContext && showOverview
        ? getComputedStyle(overviewMap).backgroundColor : null;
      const scene = captureShareScene();
      const url = new URL(sceneUrl(scene));
      url.searchParams.set("assemble", video ? "video" : "gif");
      url.searchParams.set("v", "247");
      const hash = new URLSearchParams(url.hash.slice(1));
      const lossless = video && exact?.lossless === true;
      hash.set("record", JSON.stringify({geometry, range, cropped, overviewBackground,
        exact:!!exact, lossless, videoInset:assemblyOnly ? null : exact?.inset ?? null,
        watermark:hubScene, gifWatermark:!watermarkHidden, videoSignature:lossless && mainTab && !watermarkHidden}));
      url.hash = hash.toString();
      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Открыть вкладку сборки";
      status.replaceChildren("Снимок настроек готов. ", link);
      link.click();
    } catch (error) {
      status.textContent = "Не удалось подготовить запись · " + (error.message || String(error));
    }
  }

  function readRecordingPlan() {
    const plan = JSON.parse(new URLSearchParams(location.hash.slice(1)).get("record"));
    const geometry = plan?.geometry, box = geometry?.bounds;
    const dimensions = [geometry?.width, geometry?.height];
    if (!box || ![box.left, box.top, box.right, box.bottom, geometry.x, geometry.y, geometry.scale].every(Number.isFinite) ||
        box.left >= box.right || box.top >= box.bottom || geometry.scale <= 0 ||
        !dimensions.every(value => Number.isSafeInteger(value) && value > 0 && value <= 65535) ||
        typeof geometry.coin !== "boolean" || typeof plan.cropped !== "boolean" ||
        (geometry.assemblyOnly && (geometry.coin || !assemblyButtons.some(([id]) => id === geometry.assemblyOnly))) ||
        (plan.range !== null && (!Array.isArray(plan.range) || plan.range.length !== 2 ||
          !plan.range.every(value => Number.isSafeInteger(value) && value >= 0) || plan.range[0] > plan.range[1]))) {
      throw Error("В ссылке повреждены параметры записи.");
    }
    if (plan.videoInset && (geometry.coin || ![plan.videoInset.left, plan.videoInset.top, plan.videoInset.right, plan.videoInset.bottom].every(Number.isFinite) ||
        plan.videoInset.left >= plan.videoInset.right || plan.videoInset.top >= plan.videoInset.bottom)) {
      throw Error("В ссылке повреждена вторая рамка.");
    }
    return plan;
  }

  function mountVideoFrameDiagram(width, height) {
    const figure = byId("romb-video-frames"), svg = byId("romb-video-frame-diagram");
    const legend = byId("romb-video-frame-legend"), detail = byId("romb-video-frame-detail");
    const formats = [...videoFormats, {id:"actual", label:"Видео", width, height, color:"#ffffff"}];
    const outerWidth = Math.max(width, 4096), outerHeight = Math.max(height, 2160);
    const margin = Math.max(outerWidth, outerHeight) * .025;
    svg.setAttribute("viewBox", [-margin,-margin,outerWidth+2*margin,outerHeight+2*margin].join(" "));
    svg.replaceChildren(); legend.replaceChildren();
    const rectangles = new Map(), controls = new Map();
    const visible = new Set(["actual"]);
    function updateFrames() {
      for (const [id, rect] of rectangles) rect.toggleAttribute("hidden", !visible.has(id));
      for (const [id, button] of controls) button.setAttribute("aria-pressed", String(visible.has(id)));
    }
    detail.textContent = "Видео: " + width + " × " + height + " · 1/1. Каждая кнопка включает или выключает свою рамку.";
    for (const format of formats) {
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.dataset.videoFrame = format.id;
      rect.style.setProperty("--frame-color", format.color);
      for (const [key, value] of Object.entries({x:(outerWidth-format.width)/2,y:(outerHeight-format.height)/2,width:format.width,height:format.height})) rect.setAttribute(key,String(value));
      const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
      title.textContent = format.label + " · " + format.width + " × " + format.height;
      rect.append(title); svg.append(rect); rectangles.set(format.id,rect);
      const button = document.createElement("button");
      button.type = "button"; button.className = "gz-hx";
      button.style.setProperty("--frame-color",format.color);
      button.title = title.textContent; button.setAttribute("aria-label",title.textContent);
      const label = document.createElement("span"); label.className = "gz-nm"; label.textContent = format.label;
      button.append(label); button.addEventListener("click",()=>{
        if (visible.has(format.id)) visible.delete(format.id); else visible.add(format.id);
        updateFrames();
      });
      const item = document.createElement("div"), size = document.createElement("span");
      item.className = "romb-video-frame-key";
      size.textContent = format.width + " × " + format.height;
      item.append(button,size); legend.append(item); controls.set(format.id,button);
    }
    updateFrames(); figure.hidden = false;
  }

  function mountAssembly() {
    const section = byId("romb-assembly");
    const title = byId("romb-assembly-title");
    const summary = byId("romb-assembly-summary");
    const durationDisplay = byId("romb-assembly-duration");
    const status = byId("romb-assembly-status");
    const button = byId("romb-assembly-start");
    const label = button.firstElementChild;
    const video = assemblyFormat === "video";
    let formatName = video ? "видео 1/1" : "GIF";
    document.documentElement.classList.add("romb-assembly-page");
    title.textContent = video ? "Сборка видео 1/1" : "Сборка GIF";
    document.title = title.textContent + " · Ромбовый Маятник";
    section.hidden = false;
    let plan, sourceScene;
    try {
      plan = readRecordingPlan();
      sourceScene = readShareScene();
      if (!sourceScene) throw Error("В ссылке отсутствует снимок сцены.");
      if (video) {
        // Older assembly links store camera zoom; use their original bounds at 1/1.
        const geometry = videoGeometry(plan.geometry.coin, plan.geometry.bounds, plan.geometry.assemblyOnly);
        plan.geometry = geometry;
        if (plan.videoInset) plan.insetGeometry = videoGeometry(false, plan.videoInset);
      }
      restore(sourceScene.settings);
      if (plan.geometry.assemblyOnly && plan.geometry.assemblyOnly !== isolatedAssembly()) {
        throw Error("В снимке отсутствуют настройки выбранной сборки.");
      }
      reset({...sourceScene, frame: 0, lap: 0});
    } catch (error) {
      status.textContent = "Сборка недоступна · " + (error.message || String(error));
      return;
    }
    if (video && plan.lossless === true) {
      formatName = "видео без потерь";
      title.textContent = "Сборка без потерь · MOV · 1/1";
      document.title = title.textContent + " · Ромбовый Маятник";
    }
    const rangeLabel = plan.range ? "Кадры " + plan.range.map(value => formatter.format(value)).join("–") : "Весь цикл";
    const {width, height, clipped} = plan.geometry;
    if (video) mountVideoFrameDiagram(width, height);
    const timing = {stride:stepCount(), frameDelay:delay, minimumVideoDuration:plan.exact ? .001 : 1 / 24};
    const clipLabel = video && clipped ? " · центральная часть области" : "";
    const insetLabel = plan.insetGeometry?.clipped ? " · центральная часть второй рамки" : plan.videoInset ? " · две рамки" : "";
    summary.textContent = rangeLabel + " · шаг " + formatter.format(timing.stride) +
      " · область " + width + " × " + height + (video ? " · масштаб 1/1" : "") + clipLabel + insetLabel +
      (plan.geometry.assemblyOnly ? " · только «" + assemblyNames[plan.geometry.assemblyOnly] + "»" : "") +
      (video && plan.lossless === true && plan.videoSignature === true ? " · с подписью Зеркалиуса" : "") +
      (plan.exact ? " · точно по кадрам" : "") + (video ? " · скорость " +
        (1 / videoFrameDuration(timing.frameDelay, timing.stride, timing.stride, timing.minimumVideoDuration))
          .toLocaleString("ru-RU", {maximumFractionDigits:2}) + " кадр/с" : "");
    if (video) {
      const period = plan.range ? null : knownGifCycle(currentWrap(), currentReverse())?.knownPeriod;
      durationDisplay.hidden = false;
      durationDisplay.textContent = plan.range || period
        ? "Длительность " + formatVideoDuration(videoDuration(plan.range, timing.stride, period, timing.frameDelay, timing.minimumVideoDuration))
        : "Длительность появится после расчёта цикла.";
    }
    label.textContent = video ? (plan.lossless === true ? "Без потерь · MOV" : "Собрать видео 1/1") : "Собрать GIF";
    let codec;
    function ready(selectedCodec) {
      codec = selectedCodec;
      status.textContent = selectedCodec?.lossless
        ? "PNG-кадры RGB без потерь в MOV. Файл может быть значительно больше MP4; нужен плеер с поддержкой PNG/MOV."
        : "Готово к сборке.";
      button.disabled = false;
    }
    if (video) {
      status.textContent = "Проверка кодека…";
      Promise.resolve().then(() => plan.lossless === true ? window.MayatnikLosslessVideo.codec(width,height) : window.MayatnikVideoRender.canvasCodec(width, height)).then(ready).catch(error => {
        status.textContent = "Видео " + width + " × " + height + " в масштабе 1/1 недоступно · " +
          (error.message || String(error)) + ". Измените границы рамки; разрешение автоматически не меняется.";
      });
    } else ready(null);
    button.addEventListener("click", () => {
      if (recording) {
        recording.cancelled = true;
        button.disabled = true;
        status.textContent = "Отмена сборки…";
      } else assembleRecording(plan, sourceScene, {video, codec, status, button, label, formatName, timing, durationDisplay});
    });
  }

  async function assembleRecording(plan, sourceScene, {video, codec, status, button, label, formatName, timing, durationDisplay}) {
    const {geometry, range, cropped, overviewBackground} = plan;
    const {width, height, scale, coin} = geometry;
    const overview = !coin && typeof overviewBackground === "string" ? {
      width, height, video,
      background: overviewBackground, styles: getComputedStyle(root)
    } : null;
    const frameStrobe = video && !coin && strobeFrameMode !== "off"
      ? {mode:strobeFrameMode, scope:strobeScope} : null;
    const job = {...geometry, overview, status, nextUpdate:0, video, videoInset:plan.insetGeometry, frameStrobe,
      watermark:plan.watermark, videoSignature:video && plan.lossless === true && plan.videoSignature === true};
    const {stride, frameDelay, minimumVideoDuration} = timing;
    const duration = Math.max(1, Math.round(frameDelay / 10));
    const gif = window.MayatnikGif;
    const prefix = coin ? "romb-moneta-" : "romb-mayatnik-";
    const nameBase = prefix + (range ? range.join("-") : "cycle") + (video && codec?.lossless ? "-lossless" : "");
    const defaultLabel = label.textContent;
    let writer, sink, stream, movie;
    try {
      recording = job;
      const estimate = gifFrameCount(range, stride, range ? null : knownGifCycle(currentWrap(), currentReverse())?.knownPeriod);
      const preparation = range ? "Кадры " + range.map(value => formatter.format(value)).join("–") : "Подготовка цикла";
      const total = estimate === null ? "" : " · 0 из " + formatter.format(estimate);
      label.textContent = "Отменить";
      const scene = video ? {...sourceScene, routes: sourceScene.routes.map(changes => [...changes])} : null;
      checkGifJob(job);
      const extension = codec?.extension ?? "gif";
      const suggestedName = nameBase + (video ? "-" + width + "x" + height : "") + "." + extension;
      let destination;
      // Videos use normal browser downloads, like their description files.
      // Large GIFs still open the picker during the click, before calculating the cycle.
      if (!video && typeof window.showSaveFilePicker === "function" && gif.mayExceedMemory(width, height, estimate)) {
        gifProgress(job, "Выберите файл для " + formatName, true);
        try {
          destination = await window.showSaveFilePicker({
            suggestedName, types: [{description: formatName, accept: {[codec?.mime ?? "image/gif"]: ["." + extension]}}]
          });
        } catch (error) {
          if (error.name === "AbortError") job.cancelled = true;
          if (error.name !== "SecurityError") throw error;
        }
        checkGifJob(job);
      }
      gifProgress(job, preparation + total, true);
      syncPalette(getComputedStyle(root));
      prepareGifRun(job, range?.[0] ?? null);
      job.patterns = !coin && (options.patternColors || options.searchAxes);
      if (!coin && !options.square) {
        job.flatSamples = createFlatSamples(width, job.patterns && scale < 1);
      }
      const period = range ? null : await findGifCycle(job);
      const start = range?.[0] ?? job.run.frame;
      const end = range?.[1] ?? start + period - 1;
      const count = gifFrameCount(range, stride, period);
      const totalFrames = formatter.format(count);
      const phase = "Сборка " + formatName;
      const totalVideoTime = video ? videoDuration(range, stride, period, frameDelay, minimumVideoDuration) : 0;
      if (video) durationDisplay.textContent = "Длительность " + formatVideoDuration(totalVideoTime);
      gifProgress(job, phase + " · 0 % · 0 из " + totalFrames, true);
      let append, film, stamp;
      if (video) {
        if (job.watermark) await window.ZerkaliusWatermark.ready();
        film = videoFrameCanvas(job);
        movie = await recordVideo(film.canvas, codec, destination);
      } else {
        if (destination) stream = await destination.createWritable();
        if (!stream) sink = await gif.squareSink([width]);
        append = stream ? ([blob]) => stream.write(blob) : sink.append;
        writer = await gif.batch([{width, height}], {stream: true});
        if (plan.gifWatermark !== false) stamp = watermark.gifStamp(width, height);
      }
      let elapsed = 0;
      for (let i = 0; i < count; i++) {
        checkGifJob(job);
        const target = Math.min(start + i * stride, end);
        await advanceGif(job, target, false);
        const passes = Math.min(stride, end - target + (range ? 0 : 1)) || stride;
        if (video) {
          checkGifJob(job);
          film.draw();
          const seconds = videoFrameDuration(frameDelay, passes, stride, minimumVideoDuration);
          await movie.add(elapsed, seconds);
          elapsed += seconds;
        } else {
          const pixels = withGifRun(job, () => exportFramePixels(job));
          stamp?.(pixels);
          const time = Math.max(1, Math.round(duration * passes / stride));
          const {blobs} = await writer.add([pixels], time);
          checkGifJob(job);
          await append(blobs);
        }
        const written = i + 1;
        const percent = Math.min(99, Math.floor(written * 100 / count));
        gifProgress(job, phase + " · " + percent + " % · " + formatter.format(written) + " из " + totalFrames);
      }
      button.disabled = true;
      gifProgress(job, "Подготовка файла · 99 % · " + totalFrames + " из " + totalFrames, true);
      let file;
      if (video) file = await movie.finish();
      else await append(await writer.finish());
      checkGifJob(job);
      const name = destination?.name ?? (range ? suggestedName
        : prefix + start + "-cycle-" + period + (video ? "-" + width + "x" + height : "") + "." + extension);
      if (stream) {
        await stream.close();
        stream = null;
      } else if (!destination) {
        if (sink) {
          [file] = await sink.finish();
          checkGifJob(job);
        }
        const url = downloadFrameFile(file, name);
        const downloaded = sink;
        sink = null;
        setTimeout(() => { URL.revokeObjectURL(url); downloaded?.dispose(); }, 60000);
      }
      if (video) {
        if (!range) scene.routes = [job.run.routeChanges, job.run.verticalRouteChanges, job.run.reversalChanges, job.run.bounceChanges, job.run.insideBounceChanges]
          .map(changes => [...changes]);
        const description = videoDescription(scene, start, end, stride, count, totalVideoTime, geometry, name, cropped, codec?.lossless === true);
        const url = downloadFrameFile(description, name.replace(/\.[^.]+$/, "") + "-opisanie.txt");
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      status.textContent = (video ? "Видео передано в загрузки" :
        (destination ? "GIF сохранён" : "GIF готов")) + " · 100 % · " +
        totalFrames + " кадров · " + (video ? width + " × " + height + " · 1/1" : scaleLabel(scale) + " · " + width + " × " + height);
    } catch (error) {
      const hint = error.code === "GIF_STORAGE_LIMIT"
        ? " Для большого GIF выберите конечный файл при запуске сборки в Chrome."
        : "";
      const failed = video ? "Видео не собрано" : "GIF не собран";
      status.textContent = job.cancelled ? "Сборка отменена." : failed + " · " + (error.message || String(error)) + hint;
    } finally {
      writer?.cancel();
      await movie?.cancel().catch(() => {});
      await stream?.abort().catch(() => {});
      await sink?.dispose().catch(() => {});
      recording = null;
      syncRhombCopyButton();
      label.textContent = defaultLabel;
      button.disabled = false;
    }
  }

  function outlinePolygon({center, top, half}) {
    const tip = center + 0.5;
    const trimmed = !upperTriangleOnly() && options.singleMiddleRow;
    // In Draft 2 both outlines meet at the center of the shared row.
    const lowerCut = !draftTwo && trimmed && half === "lower" ? 0.5 : 0;
    const middle = top + depth - (trimmed ? 0.5 : 0) + lowerCut;
    const radius = depth - 0.5 - lowerCut;
    const left = [tip - radius, middle], right = [tip + radius, middle];
    const upper = [tip, top], lower = [tip, top + rhombRows()];
    if (upperTriangleOnly()) {
      const side = triangleSide();
      const axis = [tip, middle];
      if (side === "left") return [upper, axis, left];
      if (side === "right") return [upper, right, axis];
      return [upper, right, left];
    }
    if (half === "upper") return [upper, right, left];
    if (half === "lower") return [right, lower, left];
    return [upper, right, lower, left];
  }

  function traceOutline(context, points) {
    context.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) context.lineTo(...points[i]);
    context.closePath();
  }

  function paintOutlines(context, x, y, scale, ratio, styles) {
    if (draftTwo) return;
    const {W, H} = field;
    const {start, end, origin} = fieldColumns();
    const vertical = isVertical() && !isHorizontal();
    let sources = vertical || options.markRepeats || currentReverse() || bounceActive() ? renderRhombs : sourceRhombs(false);
    if (vertical) {
      sources = sources.filter((rhomb, index) => sources.findIndex(other =>
        other.top === rhomb.top && other.center === rhomb.center && other.half === rhomb.half) === index);
    }
    const outlines = sources.map(outlinePolygon);
    for (const offset of [-W, 0, W]) {
      const position = offset - origin;
      const left = Math.max(start, position);
      const right = Math.min(end, position + W);
      if (right <= left) continue;
      context.save();
      context.beginPath();
      context.rect(x + left * scale, y, (right - left) * scale, H * scale);
      context.clip();
      context.translate(x + position * scale, y);
      context.scale(scale, scale);
      context.fillStyle = "#000";
      context.globalAlpha = 1;
      for (const points of outlines) {
        for (let edge = 0; edge < points.length; edge++) {
          const [ax, ay] = points[edge], [bx, by] = points[(edge + 1) % points.length];
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2));
          let lastColumn = -1, lastRow = -1;
          for (let step = 0; step <= steps; step++) {
            const column = Math.floor(ax + (bx - ax) * step / steps);
            const row = Math.floor(ay + (by - ay) * step / steps);
            if (column === lastColumn && row === lastRow) continue;
            lastColumn = column;
            lastRow = row;
            if (column < 0 || column >= W || row < 0 || row >= H) continue;
            // Extend the edge through empty cells; keep the existing bits and their colors.
            if (field.val[row * W + column] < 0) context.fillRect(column, row, 1, 1);
          }
        }
      }
      context.restore();
    }
  }

  function schedule() {
    if (!frameRequest) frameRequest = requestAnimationFrame(tick);
  }

  function redraw() {
    if (assemblyFormat) return;
    dirty = true;
    schedule();
  }

  function announcePosition() {
    if (!announcement) return;
    announcement.textContent = "Кадр " + formatter.format(frame) + positionText() + contactText();
  }

  function syncTransport() {
    syncStepArrows();
    syncPhaseOrder();
    const wave = fieldWave?.values ? fieldWave : null;
    const moving = wave ? wave.moving : playing || pending !== 0 || queuedSearchStep !== null;
    if (hubScene && sentHubPlaying !== moving) {
      sentHubPlaying = moving;
      window.parent.postMessage({type: "zerk-hub-rhomb-transport", playing: moving}, location.origin === "null" ? "*" : location.origin);
    }
    play.setAttribute("aria-pressed", String(moving));
    if (playIcon) playIcon.textContent = moving ? "⏸" : "▶";
    if (playLabel) playLabel.textContent = moving ? "Пауза" : "Пуск";
    if (hubScene || mainTab) {
      play.setAttribute("aria-label", moving ? "Пауза" : "Пуск");
      play.title = moving ? "Пауза" : "Пуск";
    }
    const noMotion = bookHoldsFrame() || !canAdvanceFrames();
    const resizing = !!fieldResize;
    if (widthMinusOneButton) widthMinusOneButton.disabled = resizing;
    const loopButton = byId("romb-adjacent-loop");
    if (loopButton) {
      loopButton.disabled = wave ? wave.busy : resizing || noMotion;
      loopButton.setAttribute("aria-pressed", String(wave ? wave.looping : !!adjacentLoop));
      loopButton.title = adjacentLoop ? "Остановить переключение соседних кадров" : "Туда-сюда: кадр +1, затем −1 по кругу";
      loopButton.setAttribute("aria-label", loopButton.title);
    }
    const manualButton = byId("romb-adjacent-manual");
    if (manualButton) manualButton.disabled = wave ? wave.busy : resizing || noMotion;
    const cycling = frameSequenceActive();
    const lastStep = (hubFour ? seekTarget ?? frame : frame) === maxFrame && !(cycling && (subframe < lastSubframe() || noMotion));
    const firstStep = (seekTarget ?? frame) === 0 && !(cycling && (subframe > 0 || noMotion || cycle?.lap > 0));
    stepButton.disabled = wave ? wave.busy || (wave.target ?? wave.transportFrame) >= maxFrame : resizing || (noMotion && !cycling) || lastStep;
    backButton.disabled = wave ? wave.busy || (wave.target ?? wave.transportFrame) === 0 : resizing || firstStep;
    if (playSteps) {
      const label = wave ? "Построчный шаг Аниматрицы" : "Шаг Маятника";
      if (playSteps.getAttribute("aria-label") !== label) playSteps.setAttribute("aria-label",label);
      for (const [direction, button, source] of playStepButtons) {
        const title = (wave ? "Строка" : "Шаг") + (direction < 0 ? " назад" : " вперёд");
        if (button.getAttribute("aria-label") !== title) button.setAttribute("aria-label",title);
        button.disabled = wave ? !wave.canStepRow(direction) || Boolean(recording || liveRecorder?.active || fieldResize)
          : source.disabled;
      }
    }
    const hubZen = document.documentElement.classList.contains("romb-hub-zen");
    for (const zone of root.querySelectorAll(".romb-frame-zone, .romb-brand-label")) {
      const blocked = zone.dataset.direction === "back" ? backButton.disabled : stepButton.disabled;
      zone.disabled = blocked || (hubZen && zone.classList.contains("romb-brand-label"));
    }
    play.disabled = wave ? wave.suspended || (!moving && wave.transportFrame >= maxFrame) : resizing || (noMotion && !cycling) || (!moving && (hubFour && playDirection < 0 ? firstStep : lastStep));
    for (const button of fieldActionButtons) {
      const source = fieldActionSources[button.dataset.rombFieldAction];
      button.setAttribute("aria-disabled", String(source.disabled));
      if (source === play) {
        button.setAttribute("aria-pressed", String(moving));
        button.setAttribute("aria-label", moving ? "Пауза" : "Пуск");
      }
    }
    frameSlider.disabled = resizing || !!wave?.busy;
    for (const [direction, button] of hubPlayButtons) {
      const active = playing && playDirection === direction;
      const glyph = active ? "Ⅱ" : direction < 0 ? "◀" : "▶";
      const label = active ? "Пауза" : direction < 0 ? "Воспроизводить кадры назад" : "Воспроизводить кадры вперёд";
      button.disabled = !active && frame === (direction < 0 ? 0 : maxFrame);
      if (button.firstElementChild.textContent !== glyph) button.firstElementChild.textContent = glyph;
      if (button.getAttribute("aria-label") !== label) {
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(active));
      }
    }
    syncShareControls();
    syncMirrors();
  }

  function playbackGroupActivity() {
    // A direction, palette or search filter can be remembered while its effect is off.
    return {
      animatrix:!!fieldWave?.values,
      "axis-search":options.searchAxes,
      paint:paintEnabled() || (showFrameDifference && !selectedAssembly),
      boundaries:showBitContours || showCellContours || showDiagonalFill || showContourFill,
      book:bookEnabled && frameSequenceActive(),
      assemblies:!!selectedAssembly,
      fractal:fractalActive(),
      horizontal:isHorizontal(),
      vertical:isVertical()
    };
  }

  function revealPlaybackGroups() {
    if (!draftTwo || !mainTab) return;
    const enabled = playbackGroupActivity();
    const boardTop = fieldBoard.getBoundingClientRect().top;
    let opened = false;
    const groups = byId("romb-controls").querySelectorAll(":scope > [data-romb-group]:not([hidden], [data-romb-exclusive=true])");
    for (const group of groups) {
      const head = group.querySelector(':scope > .zgh-head[aria-expanded="false"]');
      if (!head) continue;
      const active = enabled[group.dataset.rombGroup] ?? Array.from(
        group.querySelectorAll('.romb-group-content button[aria-pressed="true"]:enabled')
      ).some(button => !button.closest('.romb-group-content [hidden], .romb-route-options'));
      if (active) {
        head.click();
        opened = true;
      }
    }
    if (opened && mobileDraft?.matches && boardTop < innerHeight) {
      // The mobile grid packs its columns after ResizeObserver measures the panels.
      byId("romb-controls").addEventListener("romb-tab-layout", () => {
        const shift = fieldBoard.getBoundingClientRect().top - boardTop;
        if (shift > 0) window.scrollBy({top:shift, behavior:"instant"});
      }, {once:true});
    }
  }

  function setPlaying(active) {
    if (active === playing) return;
    playing = active;
    if (!draftTwo) return;
    if (active) revealPlaybackGroups();
    const now = performance.now();
    if (!active) {
      freezeVertexFlash(now);
    } else if (vertexFlashPause) {
      const pausedFor = now - vertexFlashPause.time;
      for (const flash of vertexFlashes) flash.time += pausedFor;
      vertexFlashPause = null;
      if (vertexFlashes.length && !vertexFlashRaf) vertexFlashRaf = requestAnimationFrame(drawVertexFlash);
    }
  }

  function stop() {
    updateStrobe(performance.now());
    strobe.lastTime = 0;
    if (layerWaiting || layerCommit) invalidateLayerFrame();
    setPlaying(false);
    adjacentLoop = null;
    manualAdjacentBase = null;
    pending = 0;
    queuedSearchStep = null;
    finishStepBeforePainting = false;
    seekTarget = null;
    syncTransport();
  }

  function pauseForPicker() {
    if (!playing && !pending && !queuedSearchStep) return;
    stop();
    announcePosition();
  }

  function bindNativePickerPause(input) {
    const pause = () => {
      if (!playing && !pending && !queuedSearchStep) return;
      stop();
      announcePosition();
      redraw();
    };
    input.addEventListener("pointerdown", event => {
      if (event.button === 0) pause();
    }, true);
    input.addEventListener("keydown", event => {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) pause();
    }, true);
    input.addEventListener("click", pause, true);
  }

  function restorePendingAnimatrix() {
    if (!pendingAnimatrix || pending || seekTarget !== null || fieldResize || !fieldWave) return false;
    const state = pendingAnimatrix;
    pendingAnimatrix = null;
    if (state.sourceFrame !== frame || state.sourceLap !== (cycle?.lap ?? 0)) {
      // A cancelled source seek cannot commit a wave for a different source frame.
      fieldWave.close();
      return false;
    }
    sequenceSearch?.restoreManyErasures({...captureShareScene(), animatrix:state});
    const result = fieldWave.restore(state);
    if (typeof result === "string") {
      fieldWave.close();
      showShareStatus("Аниматрица не восстановлена · " + result);
      return false;
    }
    return true;
  }

  function tick(now) {
    frameRequest = 0;
    restorePendingAnimatrix();
    if (fieldWave?.values && !fieldWave.suspended) {
      updateStrobe(now);
      if (fieldWave.advance(now, delay, stepCount())) {
        syncTransport();
        dirty = true;
      }
      if (dirty) {
        dirty = false;
        paint();
      }
      if (fieldWave.moving || strobeOnPause()) schedule();
      return;
    }
    updateStrobe(now);
    if (layerWaiting) return;
    const committingLayers = layerCommit;
    const continuingStep = pending !== 0;
    layerCommit = false;
    if (committingLayers) nextBatchAt = now + delay;
    const readyForStep = !committingLayers && !pending && !sequenceJustEnabled && (queuedSearchStep !== null || (playing && now >= nextBatchAt));
    sequenceJustEnabled = false;
    const waitingForSearch = readyForStep && searchBlocksStep();
    if (readyForStep && !waitingForSearch) {
      if (queuedSearchStep) {
        const step = queuedSearchStep;
        queuedSearchStep = null;
        step();
      } else if (frameSequenceActive() && stepWithinFrame(1)) {
        nextBatchAt = now + delay;
        if (subframe === lastSubframe() && frame === maxFrame && !bookHoldsFrame() && canAdvanceFrames() && !adjacentLoop) stop();
      } else if (adjacentLoop) {
        const target = adjacentLoop.next;
        adjacentLoop.next = target === adjacentLoop.lower ? adjacentLoop.lower + 1 : adjacentLoop.lower;
        const period = cycle?.period || 0;
        const lap = period ? Math.max(0, Math.floor((target - cycle.start) / period)) : 0;
        seek(target - period * lap, lap, true);
        nextBatchAt = now + delay;
      } else if (bookEnabled && frameSequenceActive()) pending = 1;
      else pending = playDirection < 0 ? -Math.min(frame, stepCount()) : stepCount();
    }
    let waitingForErasure = false;
    if (!committingLayers && pending) {
      const deadline = performance.now() + 10;
      const reversing = pending < 0;
      const boundary = reversing ? 0 : maxFrame;
      // Only the new detent batches complete playback steps. Search, recording,
      // reverse playback and synchronized Hub layers retain their paint barriers.
      const unlimitedBatch = speed.valueAsNumber === 117 && playing && !frameSequenceActive() && !continuingStep && !reversing && seekTarget === null &&
        !adjacentLoop && !queuedSearchStep && !sequenceSearch?.waitsForFrames() &&
        !recording && !liveRecorder?.active && !hubFour && !hubTriangleFeed &&
        !(hubScene && (hubLayers.triangle.enabled || hubLayers.compare.enabled));
      do {
        if (reversing) {
          retreatHubFrame();
          pending++;
        } else {
          waitingForErasure = hasSequenceField() && sequenceSearch?.blocksEraseStep(field, frame, cycle?.lap ?? 0);
          if (waitingForErasure) break;
          try {
            advanceFrame();
            pending--;
          } catch (error) {
            if (!(error instanceof RangeError) || !(openFieldWidth || openFieldHeight)) throw error;
            fieldError = error.message;
            if (hubTriangleFeed && feedRequest) {
              window.parent.postMessage({type:"zerk-hub-layer-error",request:feedRequest.request,message:fieldError}, location.origin === "null" ? "*" : location.origin);
              feedRequest = null;
            }
            stop();
          }
        }
        if (!pending && unlimitedBatch && playing && frame !== boundary && performance.now() < deadline) {
          pending = stepCount();
        }
      } while (pending && frame !== boundary && performance.now() < deadline);
      if (!pending) {
        finishStepBeforePainting = false;
        seekTarget = null;
        nextBatchAt = now + delay;
      }
      if (frame === boundary && !adjacentLoop && !queuedSearchStep) {
        if (frameSequenceActive() && !reversing && subframe < lastSubframe()) {
          pending = 0;
          seekTarget = null;
          finishStepBeforePainting = false;
          nextBatchAt = now + delay;
          syncTransport();
        } else stop();
        announcePosition();
      } else if (!playing && !pending) {
        syncTransport();
        announcePosition();
      }
      if (!pending || now >= nextPaintAt) {
        dirty = true;
        nextPaintAt = now + 80;
      }
    }
    if (restorePendingAnimatrix()) {
      schedule();
      return;
    }
    const preparingHubScene = resumeHubScene && seekTarget !== null;
    const waitingForStep = pending && (playing || finishStepBeforePainting || manualAdjacentBase !== null);
    // The picker commits on release; an open panel must not defer that repaint.
    const shouldPaint = !fieldResize && !pendingAnimatrix && dirty && !preparingHubScene && !waitingForStep;
    if (shouldPaint) {
      dirty = false;
      paint();
      if (hubActive && resumeHubScene && !pending && frame > 0) {
        resumeHubScene = false;
        if (!playing) togglePlay();
      }
    }
    // A completed search requests a repaint; the transport resumes after it.
    if (strobeOnPause() || (!waitingForErasure && (pending || ((playing || queuedSearchStep) && (!waitingForSearch || shouldPaint))))) schedule();
  }

  function gifCropPoint(event, element, camera) {
    const rect = element.getBoundingClientRect();
    const {x, y, scale} = camera.raster;
    const widthRatio = element.width / rect.width, heightRatio = element.height / rect.height;
    return {
      x: ((event.clientX - rect.left) * widthRatio - x) / scale,
      y: ((event.clientY - rect.top) * heightRatio - y) / scale,
      tolerance: 10 * widthRatio / scale
    };
  }

  function startGifCropDrag(event, element, camera, select = true) {
    const point = gifCropPoint(event, element, camera);
    const area = gifCropArea(camera, element);
    const inside = box => point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
    const side = point.x < (area.left + area.right)/2 ? "left" : "right";
    const edge = point.y < (area.top + area.bottom)/2 ? "top" : "bottom";
    const nearSide = Math.abs(point.x-area[side]) <= point.tolerance &&
      point.y >= area.top-point.tolerance && point.y <= area.bottom+point.tolerance;
    const nearEdge = Math.abs(point.y-area[edge]) <= point.tolerance &&
      point.x >= area.left-point.tolerance && point.x <= area.right+point.tolerance;
    if (!fixedVideoFormat(camera) && !(camera === view && liveRecorder?.active) && (nearSide || nearEdge)) {
      if (select && camera === view) liveCropSelected = 1;
      const cursor = nearSide && nearEdge ? (side === "left") === (edge === "top") ? "nwse-resize" : "nesw-resize"
        : nearSide ? "ew-resize" : "ns-resize";
      return {point, area, corner:[nearSide ? side : null, nearEdge ? edge : null], move:false, cursor, changed:false};
    }
    if (camera === view) {
      const inset = liveInsetBounds();
      if (inset && inside(inset)) {
        if (select) liveCropSelected = 2;
        return {point, area:inset, corner:null, move:true, inset:true, cursor:"move", changed:false};
      }
    }
    if (!inside(area)) return null;
    if (select && camera === view) liveCropSelected = 1;
    if (fixedVideoFormat(camera)) {
      const rect = element.getBoundingClientRect();
      return {point,area,corner:null,move:true,picture:true,cursor:"move",changed:false,
        clientX:event.clientX,clientY:event.clientY,cameraX:camera.x,cameraY:camera.y,
        unitX:element.width/rect.width/camera.raster.scale,unitY:element.height/rect.height/camera.raster.scale};
    }
    return {point, area, corner:null, move:true, cursor:"move", changed:false};
  }

  function adjustGifCrop(area, dx, dy, limits, corner) {
    const {left, top, right, bottom} = area;
    if (!corner) {
      return confineGifCrop({left: left + dx, top: top + dy, right: right + dx, bottom: bottom + dy}, limits);
    }
    const [side, edge] = corner;
    return {
      left: side === "left" ? clamp(left + dx, limits.left, right - 1) : left,
      right: side === "right" ? clamp(right + dx, left + 1, limits.right) : right,
      top: edge === "top" ? clamp(top + dy, limits.top, bottom - 1) : top,
      bottom: edge === "bottom" ? clamp(bottom + dy, top + 1, limits.bottom) : bottom
    };
  }

  function fieldMeasureCenter(bounds) {
    const column = horizontalCenter() + .5 - fieldColumns().origin;
    const row = (bounds.top + bounds.bottom) / 2;
    return [column, options.square ? (row + (bounds.left + bounds.right) / 2) * Math.SQRT1_2 : row];
  }

  function measureFieldAxisAOffset() {
    if (!frame) return 0;
    const middleBoundary = Math.floor(field.W / 2);
    const axis = rowAxisGeometry().primary;
    return axis ? Math.floor(axis.position) - middleBoundary : 0;
  }

  function positionFieldAxes(rect, screenField, x, y, width, height, scale, bounds) {
    fieldAxis.toggleAttribute("hidden", !screenField);
    if (!screenField) return;
    const dock = play.getBoundingClientRect();
    const clip = fieldTurn?.active ? fieldTurn.visibleLogicalRect(dock.width ? dock.top : innerHeight) :
      {left:0,right:document.documentElement.clientWidth,top:0,bottom:Math.min(innerHeight,dock.width ? dock.top : innerHeight)};
    if (fieldTurn?.active) screenField = fieldTurn.logicalBox(screenField);
    const top = Math.max(clip.top, rect.top), bottom = Math.min(rect.bottom, clip.bottom);
    if (bottom <= top) { fieldAxis.setAttribute("hidden", ""); return; }
    const [column, row] = fieldMeasureCenter(bounds);
    let verticalColumn = column;
    if (showFieldAxisA) {
      const offset = frame % 2 === 0 ? measureFieldAxisAOffset() : (fieldAxisAOffset ??= measureFieldAxisAOffset());
      verticalColumn = Math.floor(field.W / 2) + offset - fieldColumns().origin;
    }
    const at = row => rect.left + rect.width / width * (options.square
      ? x + (row - rect.top) * height / rect.height - y + Math.SQRT2 * verticalColumn * scale
      : x + verticalColumn * scale);
    const edgeTop = clamp(screenField.top, top, bottom), edgeBottom = clamp(screenField.bottom, top, bottom);
    const segment = (from, to) => from < to ? `M${at(from)} ${from}L${at(to)} ${to}` : "";
    const horizon = rect.top + (y + (options.square ? (row - column) * Math.SQRT1_2 : row) * scale) * rect.height / height;
    const left = Math.max(clip.left, rect.left), right = Math.min(rect.right, clip.right);
    const edgeLeft = clamp(screenField.left, left, right), edgeRight = clamp(screenField.right, left, right);
    const horizontal = (from, to) => horizon >= top && horizon <= bottom && from < to
      ? `M${from} ${horizon}H${to}` : "";
    const paths = [segment(top, edgeTop) + segment(edgeBottom, bottom), segment(edgeTop, edgeBottom),
      horizontal(left, edgeLeft) + horizontal(edgeRight, right), horizontal(edgeLeft, edgeRight)];
    paths.forEach((path, index) => {
      if (fieldTurn?.active) fieldAxisPaths[index].setAttribute("transform",fieldTurn.screenMatrix());
      else fieldAxisPaths[index].removeAttribute("transform");
      if (fieldAxisPaths[index].getAttribute("d") !== path) fieldAxisPaths[index].setAttribute("d", path);
    });
  }

  function vertexShapeBounds(shape) {
    if (!shape.points.length) return null;
    const columns = shape.points.map(point => point[0]), rows = shape.points.map(point => point[1]);
    const left = Math.min(...columns), right = Math.max(...columns), top = Math.min(...rows), bottom = Math.max(...rows);
    if (bottom <= top || right <= left) return null;
    const tipAt = row => {
      const edge = shape.points.filter(point => Math.abs(point[1] - row) < 1e-7);
      return edge.every(point => Math.abs(point[0] - edge[0][0]) < 1e-7) ? edge[0] : null;
    };
    const edgeAt = column => {
      const edge = shape.points.filter(point => point[0] === column).map(point => point[1]);
      return [column, (Math.min(...edge) + Math.max(...edge)) / 2];
    };
    return {side:shape.side, top, bottom, left:edgeAt(left), right:edgeAt(right),
      upper:shape.half !== "lower" ? tipAt(top) : null, lower:shape.half !== "upper" ? tipAt(bottom) : null};
  }

  function frameIntersectionDiagonals(shapes) {
    const epsilon = 1e-7;
    const {W, H} = field;
    const {start, end, origin} = fieldColumns();
    const top = -fieldRowOrigin();
    const edges = [];
    const at = (start, delta, t) => start.map((value, i) => value + delta[i] * t);
    for (const offset of [-W, 0, W]) {
      const left = Math.max(start, offset - origin), right = Math.min(end, offset - origin + W);
      if (right <= left) continue;
      const bounds = [[left, right], [top, top + H]];
      for (const shape of shapes) {
        const frame = {side:shape.side};
        const {points} = shape;
        for (let i = 0; i < points.length; i++) {
          const a = points[i], b = points[(i + 1) % points.length];
          const position = [a[0] + offset, a[1]];
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const delta = [dx, dy];
          let from = 0, to = 1;
          for (const [axis, [low, high]] of bounds.entries()) {
            const value = position[axis], step = delta[axis];
            if (!step) {
              if (value < low || value > high) to = -1;
              continue;
            }
            const first = (low - value) / step, last = (high - value) / step;
            from = Math.max(from, Math.min(first, last));
            to = Math.min(to, Math.max(first, last));
          }
          if ((to - from) * Math.max(Math.abs(dx), Math.abs(dy)) <= epsilon) continue;
          // The frame may extend half a bit to reach a cell edge.
          const diagonal = dx && dy && Math.abs(Math.abs(dx) - Math.abs(dy)) <= 0.5 + epsilon;
          const first = at(position, delta, from), last = at(position, delta, to);
          edges.push({frame, start:first, delta:delta.map(step => step * (to - from)), diagonal,
            min:first.map((value, axis) => Math.min(value, last[axis])),
            max:first.map((value, axis) => Math.max(value, last[axis])), cuts:new Set()});
        }
      }
    }

    // Nearby edges share bins, including point contacts at bin boundaries.
    if (!edges.some(edge => edge.diagonal)) return [];
    const binSize = Math.max(1, Math.max(end - start, H) / Math.sqrt(edges.length));
    const limits = [start, top];
    const bins = new Map();
    const cross = ([x, y], [u, v]) => x * v - y * u;
    function cut(a, b) {
      const shift = b.start.map((value, i) => value - a.start[i]);
      const determinant = cross(a.delta, b.delta);
      if (Math.abs(determinant) > epsilon) {
        const t = cross(shift, b.delta) / determinant, u = cross(shift, a.delta) / determinant;
        if (t < -epsilon || t > 1 + epsilon || u < -epsilon || u > 1 + epsilon) return;
        a.cuts.add(clamp(t, 0, 1));
        b.cuts.add(clamp(u, 0, 1));
        return;
      }
      if (Math.abs(cross(shift, a.delta)) > epsilon) return;
      // A shared edge contributes both ends of the actual overlap.
      const axis = Number(Math.abs(a.delta[1]) > Math.abs(a.delta[0]));
      for (const [edge, other] of [[a, b], [b, a]]) {
        const first = (other.start[axis] - edge.start[axis]) / edge.delta[axis];
        const last = first + other.delta[axis] / edge.delta[axis];
        const from = Math.max(0, Math.min(first, last)), to = Math.min(1, Math.max(first, last));
        if (from <= to) { edge.cuts.add(from); edge.cuts.add(to); }
      }
    }
    for (const edge of edges) {
      const low = edge.min.map((value, i) => Math.floor((value - limits[i] - epsilon) / binSize));
      const high = edge.max.map((value, i) => Math.floor((value - limits[i] + epsilon) / binSize));
      const nearby = new Set();
      for (let y = low[1]; y <= high[1]; y++) for (let x = low[0]; x <= high[0]; x++) {
        const key = x + "/" + y;
        const bin = bins.get(key) ?? [];
        for (const other of bin) nearby.add(other);
        if (!bin.length) bins.set(key, bin);
        bin.push(edge);
      }
      for (const other of nearby) {
        if (edge.frame === other.frame || !(edge.diagonal || other.diagonal)) continue;
        if (edge.min.some((value, i) => value > other.max[i] + epsilon || other.min[i] > edge.max[i] + epsilon)) continue;
        cut(edge, other);
      }
    }

    const intervals = new Map();
    for (const edge of edges) {
      if (!edge.diagonal || !edge.cuts.size) continue;
      const stops = [0, ...edge.cuts, 1].sort((a, b) => a - b);
      for (let i = 1; i < stops.length; i++) {
        const ends = [at(edge.start, edge.delta, stops[i - 1]), at(edge.start, edge.delta, stops[i])];
        if (edge.delta[0] < 0) ends.reverse();
        const length = ends[1][0] - ends[0][0];
        if (length <= epsilon) continue;
        const key = ends.flat().map(value => Math.round(value / epsilon)).join("/");
        intervals.set(key, {ends, length, axis:edge.delta[0] * edge.delta[1] > 0 ? 2 : 3, side:edge.frame.side});
      }
    }
    return [...intervals.values()];
  }

  function formatVertexMeasure(value) {
    const integer = Math.floor(value);
    const fraction = value - integer;
    let numerator = Math.round(fraction), denominator = 1;
    let error = Math.abs(fraction - numerator);
    for (let divisor = 2; divisor <= 64 && error > 1e-8; divisor++) {
      const rounded = Math.round(fraction * divisor);
      const difference = Math.abs(fraction - rounded / divisor);
      if (difference >= error) continue;
      numerator = rounded;
      denominator = divisor;
      error = difference;
    }
    const whole = integer + Math.floor(numerator / denominator);
    const remainder = numerator % denominator;
    const prefix = error > 1e-8 ? "≈" : "";
    if (!remainder) return prefix + formatter.format(whole);
    const mixed = whole ? formatter.format(whole) + " " : "";
    return prefix + mixed + remainder + "/" + denominator;
  }

  function syncHalfPhaseRulerSpace() {
    let limit = Infinity;
    if (comparison.classList.contains("romb-half-phases")) {
      const top = comparison.getBoundingClientRect().top;
      if (top >= 0 && top < innerHeight) {
        let end = top - 8;
        for (const [group, {labelBox, segments}] of dimensionLines) {
          if (group.closest("[hidden]")) continue;
          end = Math.max(end, labelBox[3] + 3);
          for (const [, y1, , y2] of segments) end = Math.max(end, Math.min(innerHeight, Math.max(y1, y2)));
        }
        const space = Math.max(0, Math.ceil(end + 8 - top));
        if (halfPhaseRulerSpace !== space) {
          halfPhaseRulerSpace = space;
          comparison.style.setProperty("--romb-phase-ruler-space", space + "px");
        }
      }
      limit = Math.max(0, top + halfPhaseRulerSpace);
    } else if (halfPhaseRulerSpace) {
      halfPhaseRulerSpace = 0;
      comparison.style.removeProperty("--romb-phase-ruler-space");
    }
    if (limit === halfPhaseRulerLimit) return;
    halfPhaseRulerLimit = limit;
    if (limit < innerHeight) fieldStage.style.setProperty("--romb-phase-ruler-clip", `inset(0 0 ${innerHeight - limit}px 0)`);
    else fieldStage.style.removeProperty("--romb-phase-ruler-clip");
    if (measurePointer) highlightMeasureLine();
  }

  function highlightMeasureLine() {
    let closest, distance = 5;
    if (measurePointer && measurePointer[1] < halfPhaseRulerLimit) {
      const [x, y, targetRuler] = measurePointer;
      const target = dimensionLines.get(targetRuler);
      if (target) {
        const [left, top, right, bottom] = target.labelBox;
        if (left <= x && x <= right && top <= y && y <= bottom) closest = targetRuler;
      }
      const check = (ruler, x1, y1, x2, y2) => {
        const dx = x2 - x1, dy = y2 - y1;
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared ? clamp(((x - x1) * dx + (y - y1) * dy) / lengthSquared, 0, 1) : 0;
        const offset = Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
        if (offset >= distance) return;
        distance = offset;
        closest = ruler;
      };
      if (!closest) {
        for (const [ruler, {segments}] of dimensionLines) {
          for (const segment of segments) check(ruler, ...segment);
        }
      }
    }
    if (closest !== highlightedMeasure) {
      highlightedMeasure?.removeAttribute("data-romb-measure-hover");
      highlightedMeasure = closest;
      highlightedMeasure?.setAttribute("data-romb-measure-hover", "");
    }
    const description = dimensionLines.get(closest)?.description;
    measureTip.hidden = !description;
    if (!description) return;
    if (measureTip.textContent !== description) measureTip.textContent = description;
    const [x, y] = measurePointer;
    const width = measureTip.offsetWidth, height = measureTip.offsetHeight;
    const right = innerWidth - width - 4, bottom = innerHeight - height - 4;
    measureTip.style.left = clamp(x + 12, 4, Math.max(4, right)) + "px";
    measureTip.style.top = clamp(y + 14 <= bottom ? y + 14 : y - height - 10, 4, Math.max(4, bottom)) + "px";
  }

  function hideVertexRulers() {
    for (const group of [...vertexRulers, ...diagonalRulers]) {
      dimensionLines.delete(group);
      group.setAttribute("hidden", "");
    }
  }

  function clearVertexMeasurements() {
    if (!vertexMeasures) return;
    vertexMeasures.toggleAttribute("hidden", true);
    vertexReadout.hidden = true;
    measuredVertexBounds = null;
    previousVertexBounds = [];
    measuredFrameDiagonals = [];
    constructionWidthCache = null;
    hideVertexRulers();
    highlightMeasureLine();
  }

  function paintDimensionRulers(rulers, corners, viewport, rotation = 0) {
    const angle = rotation * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    // ГОСТ 2.307-2011, 5.11: 10 mm from the contour, 7 mm between lines.
    const cssPixelsPerMillimeter = 96 / 25.4;
    const contourClearance = draftTwo ? Math.ceil(10 * cssPixelsPerMillimeter) : 20;
    const laneSpacing = draftTwo ? Math.ceil(7 * cssPixelsPerMillimeter) : 19;
    const axes = [
      {tangent:[cos, sin], normal:[-sin, cos], textAngle:rotation, textOffset:-10},
      {tangent:[-sin, cos], normal:[cos, sin], textAngle:rotation ? rotation + 90 : -90, textOffset:rotation ? 10 : -10},
      ...[rotation + 45, rotation - 45].map(textAngle => {
        const radians = textAngle * Math.PI / 180;
        const x = Math.cos(radians), y = Math.sin(radians);
        return {tangent:[x, y], normal:[-y, x], textAngle, textOffset:-10};
      })
    ];
    if (fieldTurn?.active) for (const axis of axes) axis.textAngle = ((axis.textAngle+270)%180)-90;
    const dot = ([x, y], [u, v]) => x * u + y * v;
    const extents = axes.map(({normal}) => {
      const outer = corners.map(point => dot(point, normal));
      return [Math.min(...outer), Math.max(...outer)];
    });
    const unique = new Map();
    // The overall dimension takes precedence when the same two levels are already measured.
    for (const ruler of rulers) {
      if (ruler.group) {
        ruler.group.setAttribute("hidden", "");
        dimensionLines.delete(ruler.group);
      }
      const {tangent, normal} = axes[ruler.axis];
      const ends = ruler.anchors.map(point => dot(point, tangent)).sort((a, b) => a - b);
      if (ends[1] - ends[0] < 1e-6) continue;
      const across = ruler.axis >= 2 ? dot(ruler.anchors[0], normal) : 0;
      const key = ruler.key ?? [ruler.axis, ruler.edge || 0, ...[...ends, across].map(value => Math.round(value * 1000))].join("/");
      unique.set(key, {...ruler, ends});
    }
    const ordered = [...unique.values()].sort((a, b) => Number(a.axis >= 2) - Number(b.axis >= 2) ||
      (a.ends[1] - a.ends[0]) - (b.ends[1] - b.ends[0]));
    const lanes = axes.map(() => [[], []]);
    const labels = [];
    let usedDiagonalRulers = 0;
    for (const ruler of ordered) {
      const {axis, ends:[from, to], anchors, label, edge} = ruler;
      const {tangent, normal, textAngle, textOffset} = axes[axis];
      const point = (along, across) => [along * tangent[0] + across * normal[0], along * tangent[1] + across * normal[1]];
      const edges = extents[axis];
      const middle = (from + to) / 2;
      const short = to - from < 14;
      const lineFrom = from - (short ? 8 : 0), lineTo = to + (short ? 8 : 0);
      const halfText = label.length * 4.5 + 3;
      const halfX = Math.abs(tangent[0]) * halfText + Math.abs(tangent[1]) * 8;
      const halfY = Math.abs(tangent[1]) * halfText + Math.abs(tangent[0]) * 8;
      const textBounds = ([x, y]) => [x - halfX, y - halfY, x + halfX, y + halfY];
      const mins = [viewport.left + halfX, viewport.top + halfY];
      const maxs = [viewport.right - halfX, viewport.bottom - halfY];
      if (mins.some((min, i) => min > maxs[i])) continue;
      const preferred = ruler.preferred || (dot(anchors[0], normal) <= (edges[0] + edges[1]) / 2 ? -1 : 1);
      let placement;
      if (edge) {
        const across = anchors.map(anchor => dot(anchor, normal));
        // Use the space beside the shorter half at the common horizon.
        const side = -edge * Math.sign(dot(anchors[1], tangent) - dot(anchors[0], tangent));
        const station = (across[0] + across[1]) / 2 + side * contourClearance;
        const along = edge < 0 ? lineFrom - halfText - 4 : lineTo + halfText + 4;
        const labelPoint = point(along, station + textOffset);
        if (Math.abs(across[0] - across[1]) <= 1 && labelPoint.every((value, i) => value >= mins[i] && value <= maxs[i])) {
          placement = {side, station, along, outsideLabel:true};
        }
      }
      for (const side of [preferred, -preferred]) {
        if (placement) break;
        const sideLanes = lanes[axis][Number(side > 0)];
        for (let lane = 0; lane <= sideLanes.length; lane++) {
          const station = edges[Number(side > 0)] + side * (contourClearance + lane * laneSpacing);
          const labelBase = point(0, station + textOffset);
          const overhang = axis >= 2 ? halfText : 0;
          let first = from - overhang, last = to + overhang;
          for (let i = 0; i < 2; i++) {
            const component = tangent[i];
            if (Math.abs(component) < 1e-7) {
              if (labelBase[i] < mins[i] || labelBase[i] > maxs[i]) last = -Infinity;
              continue;
            }
            const a = (mins[i] - labelBase[i]) / component, b = (maxs[i] - labelBase[i]) / component;
            first = Math.max(first, Math.min(a,b));
            last = Math.min(last, Math.max(a,b));
          }
          if (first > last) continue;
          const along = clamp(middle, first, last);
          if (axis >= 2) {
            const [left, top, right, bottom] = textBounds(point(along, station + textOffset));
            if (labels.some(([l, t, r, b]) => left < r && l < right && top < b && t < bottom)) continue;
          }
          const start = Math.min(lineFrom, along - halfText) - 3, end = Math.max(lineTo, along + halfText) + 3;
          const ranges = sideLanes[lane] ?? [];
          if (ranges.some(([a, b]) => start < b && end > a)) continue;
          sideLanes[lane] = ranges;
          ranges.push([start, end]);
          placement = {side, station, along};
          break;
        }
      }
      if (!placement) continue;
      let group = ruler.group;
      if (!group) {
        group = diagonalRulers[usedDiagonalRulers++];
        if (!group) {
          group = vertexMeasures.appendChild(diagonalRulerTemplate.cloneNode(true));
          diagonalRulers.push(group);
        }
        group.dataset.side = ruler.side;
      }
      const {side, station, along, outsideLabel} = placement;
      const leftLabel = (outsideLabel && edge < 0) || (axis >= 2 && along < from);
      const rightLabel = (outsideLabel && edge > 0) || (axis >= 2 && along > to);
      const start = point(leftLabel ? along - halfText : lineFrom, station);
      const end = point(rightLabel ? along + halfText : lineTo, station);
      const arrow = (tip, direction) => {
        const base = tip + direction * 6;
        return `M${point(tip, station)}L${point(base, station - 1.7)}L${point(base, station + 1.7)}Z`;
      };
      group.firstElementChild.setAttribute("d", `M${start}L${end}${arrow(from, short ? -1 : 1)}${arrow(to, short ? 1 : -1)}`);
      const extensions = anchors.map(anchor => [anchor, point(dot(anchor, tangent), station + side * 5)]);
      group.children[1].setAttribute("d", extensions.map(([from, to]) => `M${from}L${to}`).join(""));
      const [x, y] = point(along, station + textOffset);
      const labelBox = textBounds([x, y]);
      labels.push(labelBox);
      const text = group.lastElementChild;
      text.setAttribute("x", x);
      text.setAttribute("y", y);
      text.setAttribute("transform", `rotate(${textAngle} ${x} ${y})`);
      if (text.textContent !== label) text.textContent = label;
      group.removeAttribute("hidden");
      const hitSegments = draftTwo ? [[start, end], ...extensions] : [[start, end]];
      dimensionLines.set(group, {
        segments:hitSegments.map(([from, to]) => [...from, ...to]),
        description:ruler.description,
        labelBox
      });
    }
  }

  function dimensionCorners({left, top, right, bottom}) {
    return [[left, top], [right, top], [right, bottom], [left, bottom]];
  }

  function constructionWidthSpans() {
    const {W, H, val} = field;
    const {start, end, origin} = fieldColumns();
    const firstRow = Math.max(0, firstPaintedRow);
    const lastRow = Math.min(H, endPaintedRow);
    const key = [frame, cycle?.lap, firstRow, lastRow, start, end, origin].join("/");
    if (constructionWidthCache?.source === field && constructionWidthCache.key === key) return constructionWidthCache.spans;

    // Joined edges display copies of the same cells in neighbouring columns.
    const bands = [];
    for (const offset of [-W, 0, W]) {
      const shift = offset - origin;
      const from = Math.max(0, start - shift), to = Math.min(W, end - shift);
      if (from < to) bands.push({from, to, shift});
    }
    const rowOrigin = fieldRowOrigin();
    let upper, lower, leftmost, rightmost;
    for (let row = firstRow; row < lastRow; row++) {
      const index = row * W;
      let left = end, right = start;
      for (const {from, to, shift} of bands) {
        let first = from;
        while (first < to && val[index + first] < 0) first++;
        if (first === to) continue;
        let last = to - 1;
        while (last > first && val[index + last] < 0) last--;
        left = Math.min(left, shift + first);
        right = Math.max(right, shift + last + 1);
      }
      if (left >= right) continue;
      const top = row - rowOrigin, bottom = top + 1;
      upper ??= [[left, top], [right, top]];
      lower = [[left, bottom], [right, bottom]];
      if (!leftmost || left < leftmost[0]) leftmost = lower[0];
      if (!rightmost || right > rightmost[0]) rightmost = lower[1];
    }
    const spans = upper ? [[leftmost, rightmost], upper, lower] : [];
    constructionWidthCache = {source:field, key, spans};
    return spans;
  }

  function vertexExtremes(shapes) {
    let upper, lower;
    for (const bounds of shapes ?? []) {
      if (bounds.upper && (!upper || bounds.top < upper.top ||
          (bounds.top === upper.top && bounds.upper[0] < upper.upper[0]))) upper = bounds;
      if (bounds.lower && (!lower || bounds.bottom > lower.bottom ||
          (bounds.bottom === lower.bottom && bounds.lower[0] > lower.lower[0]))) lower = bounds;
    }
    return {upper, lower};
  }

  function paintVertexMeasurements(camera, rect) {
    const {upper, lower} = vertexExtremes(measuredVertexBounds);
    const {upper:previousUpper, lower:previousLower} = vertexExtremes(previousVertexBounds);
    const showPreviousUpper = previousUpper && previousUpper.upper[0] !== previousLower?.lower[0];
    const widths = frame
      ? (pending ? constructionWidthCache?.spans ?? [] : constructionWidthSpans()) : [];
    const hasMeasures = !!(upper || lower || widths.length || measuredFrameDiagonals.length);
    vertexMeasures.toggleAttribute("hidden", !hasMeasures);
    vertexReadout.hidden = !(upper || lower || widths.length);
    hideVertexRulers();
    if (!hasMeasures) {
      highlightMeasureLine();
      return;
    }

    // Coordinates and lengths stay in cells. Only the drawing is projected.
    const fieldBounds = fullFieldBounds();
    const center = fieldMeasureCenter(fieldBounds);
    const project = ([col, row]) => {
      const x = options.square ? (col + row) * Math.SQRT1_2 : col;
      const y = options.square ? (row - col) * Math.SQRT1_2 : row;
      const p = {x:rect.left+(camera.x+x*camera.scale)*rect.width/camera.width,
        y:rect.top+(camera.y+y*camera.scale)*rect.height/camera.height};
      const screen = fieldTurn?.screenPoint(p) ?? p;
      return [screen.x,screen.y];
    };
    const format = formatVertexMeasure;
    const describe = (a, b) => format(Math.abs(a[0] - b[0])) + " · " + format(Math.abs(a[1] - b[1]));
    const pair = upper && lower;
    const distinct = pair && upper !== lower;
    const gap = distinct ? Math.max(upper.top, lower.top) - Math.min(upper.bottom, lower.bottom) : 0;
    const height = shape => shape.bottom - shape.top;
    const edgeDistance = edge => Math.abs(upper[edge][0] - lower[edge][0]);
    const values = [
      upper && describe(center, upper.upper), lower && describe(center, lower.lower),
      pair && describe(upper.upper, lower.lower), upper && format(height(upper)),
      lower && lower !== upper && format(height(lower)),
      distinct && format(edgeDistance("left")), distinct && format(edgeDistance("right")),
      distinct && format(Math.abs(gap)),
      ...[0, 1, 2].map(index => {
        const span = widths[index];
        return span && format(span[1][0] - span[0][0]);
      }),
      showPreviousUpper && format(Math.abs(center[0] - previousUpper.upper[0])),
      previousLower && format(Math.abs(center[0] - previousLower.lower[0]))
    ];
    const gapLabel = gap < 0 ? "Перекрытие по высоте" : "Зазор по высоте";
    if (vertexGapTitle.textContent !== gapLabel) vertexGapTitle.textContent = gapLabel;
    values.forEach((value, index) => {
      const row = vertexReadout.children[index];
      row.hidden = !value;
      if (value && row.lastElementChild.textContent !== value) row.lastElementChild.textContent = value;
    });

    const ruler = (first, last, axis, preferred, description, side, edge) => ({
      anchors:[project(first), project(last)], axis, preferred, description, side, edge,
      label:format(Math.abs(first[axis] - last[axis]))
    });
    const widthTitles = ["Общая ширина построения", "Ширина верхнего ряда", "Ширина нижнего ряда"];
    const rulers = [
      upper && ruler(center, upper.upper, 1, -1, "От центра до верхней вершины по вертикали", upper.side),
      lower && ruler(center, lower.lower, 1, 1, "От центра до нижней вершины по вертикали", lower.side),
      pair && ruler(upper.upper, lower.lower, 1, 1, "Между вершинами по вертикали"),
      upper && ruler(upper.upper, upper.lower ?? upper.left, 1, -1, "Высота верхней фигуры", upper.side),
      lower && lower !== upper && ruler(lower.upper ?? lower.right, lower.lower, 1, 1, "Высота нижней фигуры", lower.side),
      upper && ruler(center, upper.upper, 0, -1, "От центра до верхней вершины по горизонтали", upper.side),
      lower && ruler(center, lower.lower, 0, 1, "От центра до нижней вершины по горизонтали", lower.side),
      pair && ruler(upper.upper, lower.lower, 0, 0, "Между вершинами по горизонтали"),
      distinct && ruler(upper.left, lower.left, 0, -1, "Между левыми краями по горизонтали", undefined, draftTwo ? -1 : 0),
      distinct && ruler(upper.right, lower.right, 0, 1, "Между правыми краями по горизонтали", undefined, draftTwo ? 1 : 0),
      ...widthTitles.map((title, index) => widths[index] && ({
        ...ruler(...widths[index], 0, index === 1 ? -1 : 1, title),
        key:"construction-width-" + index
      })),
      showPreviousUpper && {
        ...ruler(center, previousUpper.upper, 0, -1, "Предыдущий шаг · от центра до верхней вершины по горизонтали", previousUpper.side),
        key:"previous-upper"
      },
      previousLower && {
        ...ruler(center, previousLower.lower, 0, 1, "Предыдущий шаг · от центра до нижней вершины по горизонтали", previousLower.side),
        key:"previous-lower"
      }
    ];
    const dock = play.getBoundingClientRect();
    const viewport = {left:4, right:document.documentElement.clientWidth - 4,
      top:4, bottom:(dock.width ? Math.min(innerHeight, dock.top) : innerHeight) - 4};
    const planned = [];
    rulers.forEach((ruler, index) => {
      if (!ruler) return;
      const group = vertexRulers[index];
      if (ruler.side !== undefined) group.dataset.side = ruler.side;
      planned.push({...ruler, group});
    });
    for (const {ends, length, axis, side} of measuredFrameDiagonals) {
      const anchors = ends.map(project);
      const [a, b] = anchors;
      if (Math.max(a[0], b[0]) < viewport.left || Math.min(a[0], b[0]) > viewport.right ||
          Math.max(a[1], b[1]) < viewport.top || Math.min(a[1], b[1]) > viewport.bottom) continue;
      planned.push({anchors, axis, side, label:format(length), description:"Длина участка диагонали рамки"});
    }
    const fieldRect = fieldScreenRect(rect, camera.x, camera.y, camera.width, camera.height, camera.scale, fieldBounds);
    let corners = dimensionCorners(fieldRect);
    if (options.square) {
      const {start, end} = fieldColumns();
      const top = fieldBounds.left * Math.SQRT2 - start;
      const bottom = fieldBounds.right * Math.SQRT2 - end;
      corners = dimensionCorners({left:start, top, right:end, bottom}).map(project);
    } else if (fieldDimensions) {
      planned.push(...fieldDimensions);
    }
    paintDimensionRulers(planned, corners, viewport, (options.square ? -45 : 0)+(fieldTurn?.turns ?? 0)*90);
    highlightMeasureLine();
  }

  function hideFieldDimensions() {
    fieldDimensions = null;
    for (const group of [fieldWidthRuler, fieldHeightRuler]) {
      dimensionLines.delete(group);
      group.toggleAttribute("hidden", true);
    }
    if (vertexMeasures.hasAttribute("hidden")) highlightMeasureLine();
  }

  // Extend through empty page space only. A following field or document section
  // keeps its own pointer and scrolling targets.
  function lowerActionLimit(canvasBottom, dockTop) {
    if (canvasBottom >= dockTop) return dockTop;
    let limit = dockTop;
    function consider(node) {
      if (!node || node.hidden || !node.getClientRects().length) return;
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height || box.bottom <= canvasBottom || box.top >= limit) return;
      const style = getComputedStyle(node);
      if (style.position !== "fixed" && style.position !== "absolute" && style.visibility === "visible") {
        limit = Math.min(limit, Math.max(canvasBottom, box.top));
      }
    }
    consider(comparison);
    for (let node = fieldBoard.nextElementSibling; node && limit > canvasBottom; node = node.nextElementSibling) consider(node);
    return limit;
  }

  function positionFieldActions(rect, field, dimensions) {
    const dock = field && play.getBoundingClientRect();
    const physical = fieldTurn?.active ? fieldTurn.physicalRect() : rect;
    const left = Math.max(0, physical.left), right = Math.min(document.documentElement.clientWidth, physical.right);
    const dockTop = Math.min(innerHeight, dock?.height ? dock.top : innerHeight);
    const top = Math.max(0, physical.top), bottom = Math.min(physical.bottom, dockTop);
    const sideEnd = field ? lowerActionLimit(physical.bottom, innerHeight) : bottom;
    const lowerEnd = Math.min(sideEnd, dockTop);
    if (!field || right <= left || lowerEnd <= top) {
      draftZoomBounds = null;
      fieldActions.hidden = true;
      fieldStage.removeAttribute("data-romb-field-actions");
      hideFieldDimensions();
      return;
    }
    const from = clamp(field.left, left, right), to = clamp(field.right, left, right);
    const lowerTop = clamp(Math.min(field.bottom, physical.bottom), top, lowerEnd);
    const axis = dock?.width ? dock.left + dock.width / 2 : (left + right) / 2;
    const diameter = Math.max(0, Math.min(192, lowerEnd - lowerTop,
      2 * (axis - left), 2 * (right - axis)));
    const zones = {
      back:[left, top, axis, sideEnd],
      forward:[axis, top, right, sideEnd],
      play:[axis - diameter / 2, lowerEnd - diameter, axis + diameter / 2, lowerEnd]
    };
    draftZoomBounds = {left:from, right:to};
    fieldActions.hidden = false;
    fieldStage.setAttribute("data-romb-field-actions", "");
    for (const button of fieldActionButtons) {
      const zone = button.parentElement;
      const [x,y,edge,end] = zones[button.dataset.rombFieldAction];
      const width = edge - x, height = end - y;
      zone.hidden = width <= 0 || height <= 0;
      if (zone.hidden) continue;
      const side = zone.dataset.lowerZone;
      const band = lowerEnd - lowerTop;
      const size = Math.round(Math.min(128, width * (side ? .48 : .75), (side ? band : height) * .8));
      let style = `--romb-zone-left:${x}px;--romb-zone-top:${y}px;--romb-zone-width:${width}px;--romb-zone-height:${height}px;--romb-field-action-size:${size}px`;
      if (side) {
        // Cut the field and Play out of both the hit area and the hover background.
        // Even-odd contours also work when a panned field lies entirely on one side.
        const l = clamp(from - x, 0, width), r = clamp(to - x, 0, width);
        const t = clamp(field.top - y, 0, height), b = clamp(lowerTop - y, 0, height);
        const mid = axis - x, endY = lowerEnd - y;
        const tip = mid + (side === "back" ? -1 : 1) * diameter / 2;
        const cut = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,
          ${l}px ${t}px,${r}px ${t}px,${r}px ${b}px,${l}px ${b}px,${l}px ${t}px,0 0,
          ${mid}px ${endY-diameter}px,${tip}px ${endY-diameter/2}px,${mid}px ${endY}px,${mid}px ${endY-diameter}px)`;
        style += `;--romb-side-clip:${cut};--romb-side-icon-y:${endY - (band + size) / 2}px`;
      }
      if (zone.getAttribute("style") !== style) zone.setAttribute("style", style);
    }
    if (!fieldFramesVisible()) {
      hideFieldDimensions();
      return;
    }
    const corners = fieldTurn?.active ? dimensionCorners(fieldTurn.logicalBox(field)).map(([x,y])=>{
      const p = fieldTurn.screenPoint({x,y}); return [p.x,p.y];
    }) : dimensionCorners(field);
    fieldDimensions = [
      {group:fieldWidthRuler, axis:0, preferred:1, anchors:[corners[3], corners[2]],
        label:formatter.format(Math.round(dimensions.right - dimensions.left)), description:"Ширина поля"},
      {group:fieldHeightRuler, axis:1, preferred:-1, anchors:[corners[0], corners[3]],
        label:formatter.format(Math.round(dimensions.bottom - dimensions.top)), description:"Высота поля"}
    ];
    paintDimensionRulers(fieldDimensions, corners, {left:left + 4, right:right - 4, top:top + 4, bottom:bottom - 4},
      (fieldTurn?.turns ?? 0)*90);
    if (vertexMeasures.hasAttribute("hidden")) highlightMeasureLine();
  }

  function updateCenterScrollBand() {
    const overlay = byId("romb-scroll-center");
    if (!overlay) return null;
    if (!mainTab || view.gifCrop.enabled || fieldBoard.classList.contains("romb-phases-only")) {
      overlay.hidden = true;
      if (fieldStage.dataset.scrollSide === "center") delete fieldStage.dataset.scrollSide;
      return null;
    }
    const source = fieldTurn?.physicalRect() ?? canvas.getBoundingClientRect();
    const button = play.getBoundingClientRect();
    const center = button.width ? (button.left + button.right) / 2 : innerWidth / 2;
    const stop = button.width ? button.top : Math.min(source.bottom, innerHeight);
    const top = Math.max(0, source.top), bottom = Math.min(source.bottom, stop, innerHeight);
    const bandWidth = centerScrollBandMaxWidth;
    const left = Math.max(source.left, center - bandWidth / 2);
    const right = Math.min(source.right, center + bandWidth / 2);
    overlay.hidden = (!button.width && !zen) || right <= left || bottom <= top;
    if (overlay.hidden) {
      if (fieldStage.dataset.scrollSide === "center") delete fieldStage.dataset.scrollSide;
      return null;
    }
    overlay.style.left = left + "px";
    overlay.style.top = top + "px";
    overlay.style.width = right - left + "px";
    overlay.style.height = bottom - top + "px";
    return {left, right, top, bottom};
  }

  function scrollSideAt(x, y) {
    const center = !draftTwo && updateCenterScrollBand();
    if (center && x >= center.left && x < center.right && y >= center.top && y < center.bottom) return "center";
    if (hubScene || zen || fieldBoard.dataset.assembly || !wheelZoomZone || liveFixedStudy()) return "";
    if (draftTwo && !draftZoomBounds) return "";
    const {left, right} = draftZoomBounds ?? wheelZoomZone.getBoundingClientRect();
    return x < left ? "left" : x >= right ? "right" : "";
  }

  function paintScrollSide(event) {
    const point = fieldTurn?.physicalPoint(event) ?? {x:event.clientX,y:event.clientY};
    let side = event.pointerType === "touch" ? "" : scrollSideAt(point.x, point.y);
    if (side !== "center" && liveCornerRhombs()) side = "";
    if (fieldStage.dataset.scrollSide !== side) fieldStage.dataset.scrollSide = side;
  }

  function bindViewport(element, camera, bounds, fitCamera, {fieldCopy = false} = {}) {
    const mainView = element === canvas || fieldCopy;
    const canEditCrop = () => !fieldCopy && canEditGifCrop(camera);
    let drag;
    function releaseSamplePhase() {
      if (!mainView || !samplePhaseFactor || fieldWave?.values) return;
      camera.scale = 1 / samplePhaseFactor;
      samplePhaseFactor = 0;
      save();
    }
    function zoomTo(physicalScale, px = 0, py = 0, anchorPointer = false) {
      releaseSamplePhase();
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const box = bounds();
      const old = scaleFor(rect, camera, box);
      const anchorRect = element === canvas && fieldTurn?.active ? fieldTurn.physicalRect() : rect;
      const visibleTop = Math.max(0,anchorRect.top), visibleBottom = Math.min(innerHeight,anchorRect.bottom);
      const anchorWaveCenter = element === canvas && !!fieldWave?.values && !anchorPointer && visibleBottom > visibleTop;
      if (anchorWaveCenter && fieldTurn?.active) {
        const source = fieldTurn.logicalPoint({x:anchorRect.left+anchorRect.width/2,y:(visibleTop+visibleBottom)/2});
        px = source.x-rect.left-rect.width/2; py = source.y-rect.top-rect.height/2;
      } else if (anchorWaveCenter) py = (visibleTop+visibleBottom)/2-rect.top-rect.height/2;
      const sourcePoint = {x:camera.x+px/old,y:camera.y+py/old};
      const anchorScreen = fieldTurn?.active && element === canvas
        ? fieldTurn.screenPoint({x:rect.left+rect.width/2+px,y:rect.top+rect.height/2+py}) : null;
      const pointerRow = camera.y + py / old;
      camera.scale = limitPixelScale(physicalScale, camera);
      const shift = 1 / old - 1 / scaleFor(rect, camera, box);
      camera.x += px * shift;
      camera.y += py * shift;
      if ((anchorPointer || anchorWaveCenter) && mainView && !liveFixedStudy() && layoutFieldHeight(box) !== null) {
        if (anchorScreen) {
          fieldTurn.begin();
          fieldTurn.anchorScroll(sourcePoint,box,scaleFor(rect,camera,box),anchorScreen.y,fieldTopScrollSpace);
        } else {
          const projectedY = fieldBoard.getBoundingClientRect().top + fieldTopScrollSpace +
            (pointerRow - box.top) * scaleFor(rect, camera, box);
          window.scrollBy(0, projectedY - (rect.top + rect.height / 2 + py));
        }
      }
      redraw();
    }

    function zoomBy(factor, px = 0, py = 0, anchorPointer = false) {
      releaseSamplePhase();
      const box = bounds();
      const fitScale = fittedPixelScale(mainView && phaseList ? fieldFitRect() : element.getBoundingClientRect(), camera, box);
      const current = camera.scale ?? fitScale;
      if (factor === 1) return;
      // Adjacent steps: … 1/3, 1/2, 1/1, 2/1, 3/1 …
      const direction = factor > 1 ? 1 : -1;
      const level = current >= 1 ? current : 2 - Math.round(1 / current);
      const next = level + direction;
      const maxDivisor = Math.ceil(Math.max(box.right - box.left, box.bottom - box.top));
      const nextScale = next >= 1 ? Math.min(next, Math.max(32, fitScale)) : 1 / Math.min(2 - next, maxDivisor);
      const scale = limitPixelScale(nextScale, camera);
      if (scale !== current) zoomTo(scale, px, py, anchorPointer);
    }

    function fitView() {
      releaseSamplePhase();
      fitCamera();
      redraw();
    }

    let wheelDistance = 0;
    function wheelZoom(event) {
      if (element === canvas && mobileDraft?.matches) return;
      const rect = element.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const delta = event.deltaY * unit;
      const phaseArea = event.currentTarget === comparison;
      const action = event.currentTarget.dataset.rombFieldAction;
      const waveOverview = event.currentTarget === overviewMap && !!fieldWave?.values;
      const screen = fieldTurn?.physicalPoint(event) ?? {x:event.clientX,y:event.clientY};
      const side = element === canvas && !phaseArea && !action && !waveOverview
        ? scrollSideAt(screen.x, event.currentTarget === canvas ? screen.y : undefined) : "";
      if (side === "center") {
        wheelDistance = 0;
        fieldStage.dataset.scrollSide = "center";
        if (!zen && fieldBoard.classList.contains("romb-full-height")) {
          // Ordinary wheel scrolling stays native; Ctrl must scroll instead of zooming the browser.
          if (event.ctrlKey) { event.preventDefault(); window.scrollBy(0, delta); }
          return;
        }
        event.preventDefault();
        const scale = scaleFor(rect,camera,bounds());
        if (element === canvas && fieldTurn?.active) {
          const direction = fieldTurn.vector(0,delta,true);
          camera.x += direction.x/scale; camera.y += direction.y/scale;
        } else camera.y += delta/scale;
        redraw();
        return;
      }
      const outsideZoom = action || (draftZoomBounds && side);
      if (outsideZoom || (element === canvas && !phaseArea && (liveFixedStudy() || side))) {
        wheelDistance = 0;
        if (outsideZoom && event.ctrlKey) { event.preventDefault(); window.scrollBy(0, delta); }
        return;
      }
      event.preventDefault();
      if (Math.sign(wheelDistance) !== Math.sign(delta)) wheelDistance = 0;
      wheelDistance += delta;
      if (Math.abs(wheelDistance) < 24 && event.deltaMode === 0) return;
      const factor = wheelDistance < 0 ? 2 : wheelDistance > 0 ? 0.5 : 1;
      wheelDistance = 0;
      if (phaseArea || waveOverview) zoomBy(factor);
      else {
        const source = element === canvas && fieldTurn?.active ? fieldTurn.logicalPoint(screen) : {x:event.clientX,y:event.clientY};
        zoomBy(factor,source.x-rect.left-rect.width/2,source.y-rect.top-rect.height/2,true);
      }
    }
    element.addEventListener("wheel", wheelZoom, {passive: false});
    if (element === canvas) {
      for (const button of fieldActionButtons) button.addEventListener("wheel", wheelZoom, {passive:false});
    }
    if (element === canvas) overviewMap?.addEventListener("wheel", wheelZoom, {passive: false});
    if (element === canvas) comparison?.addEventListener("wheel", event => {
      if (event.ctrlKey && fieldBoard.classList.contains("romb-phases-only")) wheelZoom(event);
    }, {passive:false});
    element.addEventListener("keydown", event => {
      if (canEditCrop()) {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if (dx || dy) {
          event.preventDefault();
          const inset = camera === view && !liveRecorder?.active && liveCropSelected === 2 && liveInsetBounds();
          const area = inset || gifCropArea(camera, element);
          if (fixedVideoFormat(camera) && !inset) {
            camera.gifCrop.area = {left:area.left-dx,top:area.top-dy,right:area.right-dx,bottom:area.bottom-dy};
            camera.x -= dx; camera.y -= dy;
            save(); redraw(); return;
          }
          const moved = adjustGifCrop(area, dx, dy, gifCropLimits(camera),
            event.shiftKey && !inset && !(camera === view && liveRecorder?.active) ? ["right", "bottom"] : null);
          if (inset) liveInsetArea = moved;
          else camera.gifCrop.area = moved;
          save();
          redraw();
          return;
        }
      }
      if (!["+", "=", "-", "−", "0", "1"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "0") fitView();
      else if (event.key === "1") {
        if (mainView && exactZoomButton) exactZoomButton.click();
        else zoomTo(1);
      }
      else zoomBy(event.key === "+" || event.key === "=" ? 1.3 : 1 / 1.3);
    });
    function updateCropCursor(event) {
      if (!canEditCrop() || !camera.raster) {
        element.style.removeProperty("--romb-crop-cursor");
        return;
      }
      const crop = drag ? drag.crop : !event.shiftKey && startGifCropDrag(event, element, camera, false);
      const cursor = crop ? crop.cursor : element.classList.contains("romb-zoomed") ? drag ? "grabbing" : "grab" : "default";
      element.style.setProperty("--romb-crop-cursor",cursor);
    }
    element.addEventListener("pointerleave", () => { if (!drag) element.style.removeProperty("--romb-crop-cursor"); });
    element.addEventListener("pointerdown", event => {
      if (event.button !== 0 || drag) return;
      if (element === canvas && event.pointerType === "touch" && mobileDraft?.matches &&
          root.hasAttribute("data-romb-page-zoomed")) return;
      if (canEditCrop() && camera.raster && !event.shiftKey) {
        const crop = startGifCropDrag(event, element, camera);
        if (crop) {
          event.preventDefault();
          element.focus({preventScroll: true});
          element.setPointerCapture(event.pointerId);
          drag = {id: event.pointerId, crop};
          updateCropCursor(event);
          return;
        }
      }
      const scrollBuilder=element===canvas && builder?.editing && event.pointerType==="touch" &&
        fieldBoard.classList.contains("romb-full-height");
      if (!scrollBuilder && !element.classList.contains("romb-zoomed")) return;
      if (element === canvas && canPanDraftField()) {
        event.preventDefault();
        element.focus({preventScroll:true});
      }
      element.setPointerCapture(event.pointerId);
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    });
    element.addEventListener("pointermove", event => {
      updateCropCursor(event);
      if (drag?.id !== event.pointerId) return;
      if (drag.crop) {
        if (!canEditCrop()) return;
        if (drag.crop.picture) {
          const start = drag.crop, area = start.area;
          const dx = Math.round((event.clientX-start.clientX)*start.unitX);
          const dy = Math.round((event.clientY-start.clientY)*start.unitY);
          camera.gifCrop.area = {left:area.left-dx,top:area.top-dy,right:area.right-dx,bottom:area.bottom-dy};
          camera.x = start.cameraX-dx; camera.y = start.cameraY-dy;
          drag.crop.changed ||= !!dx || !!dy;
          redraw(); return;
        }
        const point = gifCropPoint(event, element, camera);
        const {point: start, area, corner, changed} = drag.crop;
        const dx = Math.round(point.x - start.x), dy = Math.round(point.y - start.y);
        if (!changed && !dx && !dy) return;
        const limits = gifCropLimits(camera);
        const moved = adjustGifCrop(area, dx, dy, limits, corner);
        if (drag.crop.inset) liveInsetArea = moved;
        else camera.gifCrop.area = moved;
        drag.crop.changed = true;
        redraw();
        return;
      }
      const box = bounds();
      const scale = scaleFor(element.getBoundingClientRect(), camera, box);
      if (element === canvas && fieldTurn?.active) {
        fieldTurn.pan(camera,event.clientX-drag.x,event.clientY-drag.y,scale,
          mainView && fieldBoard.classList.contains("romb-full-height"));
      } else {
        camera.x -= (event.clientX - drag.x) / scale;
        const panInside = element === canvas && canPanDraftField() && !fieldTopScrollSpace &&
          !fieldBoard.hasAttribute("data-assembly-stack") &&
          element.clientHeight > (box.bottom - box.top) * scale;
        if (mainView && !panInside && fieldBoard.classList.contains("romb-full-height")) {
          const delta = drag.y - event.clientY + (drag.remainder ?? 0);
          const step = Math.round(delta);
          drag.remainder = delta - step;
          window.scrollBy({top:step, behavior:"instant"});
        } else camera.y -= (event.clientY - drag.y) / scale;
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
      redraw();
    });
    element.addEventListener("lostpointercapture", event => {
      if (drag?.id !== event.pointerId) return;
      if (drag.crop?.changed) save();
      drag = null;
      updateCropCursor(event);
    });
    return {zoomTo, zoomBy, fitView};
  }

  function mountZen() {
    const board = byId("romb-board");
    const rail = byId("romb-view-group");
    let railTop = rail.getBoundingClientRect().top;
    const keepRailPosition = () => {
      railTop = clamp(railTop, 32, Math.max(32, innerHeight - rail.offsetHeight - 32));
      rail.style.top = railTop + "px";
      rail.style.transform = "none";
      positionStatisticsPanel();
    };
    keepRailPosition();
    window.addEventListener("resize", keepRailPosition);
    const signature = document.createElement("div");
    signature.className = "zerk-watermark-signature romb-zen-watermark";
    signature.toggleAttribute("data-branded-transport", mainTab);
    watermark.mountSignature(signature);
    board.append(signature);
    const openWatermarkDialog = watermark.mountCodeDialog(board, () => watermarkHidden, hideWatermark);
    window.addEventListener("keydown", event => {
      if (!watermark.isCodeShortcut(event) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      openWatermarkDialog();
    });
    const zenButton = byId("romb-zen");
    const zenActions = ["Открыть Дзен с кнопками", "Скрыть панели", "Вернуть обычный вид"];
    const grid = document.createElement("div");
    grid.className = "romb-zen-grid";
    grid.hidden = true;
    fieldStage.append(grid);
    const normalGrid = draftTwo ? root.querySelector(".romb-draft-controls") : null;
    const normalLayout = normalGrid && window.MayatnikRhombZenLayout?.mount(normalGrid, null, {groupsOnly:true});

    function panel(name) {
      const section = document.createElement("div");
      section.className = "romb-zen-" + name;
      grid.append(section);
      return section;
    }

    const top = panel("top");
    const motion = panel("motion");
    const display = panel("display");
    const playback = panel("play");
    const timeline = panel("timeline");
    const placements = [];
    function place(holder, ...elements) {
      for (const element of elements) {
        if (!element) continue;
        const marker = document.createComment("romb-zen-home");
        element.before(marker);
        placements.push({element, holder, marker});
      }
    }

    place(board, byId("romb-view-group"));
    place(top, size.closest(".romb-size-group"), byId("romb-field-view-group"), pngStatus, cycleNote);
    place(motion, horizontalMotion?.closest(".romb-motion-group"), verticalMotion?.closest(".romb-motion-group"),
      byId("romb-pendulum-route-group"), byId("romb-route-group"), byId("romb-edge-group"), fractalGroup,
      byId("romb-assembly-group"), mainTab ? null : byId("romb-live-controls"));
    const placed = new Set(placements.map(({element}) => element));
    for (const group of byId("romb-controls").querySelectorAll(":scope > [data-romb-group]")) {
      if (!placed.has(group)) place(display, group);
    }
    if (!mainTab) {
      place(playback, play.closest(".romb-run-steps"));
      place(timeline, frameControl);
    }
    let previousView, previousFocus, layout, nativeZen = false, mode = 0;

    function exitFullscreen() {
      if (document.fullscreenElement === board) document.exitFullscreen().catch(() => {});
    }

    // 0: normal page; 1: fullscreen field with controls; 2: field alone.
    function setZen(next) {
      if (next === mode) return;
      const focused = document.activeElement;
      const wasActive = mode !== 0;
      const active = next !== 0;
      layout?.cancel();
      normalLayout?.cancel();
      normalGrid?.toggleAttribute("hidden", active);
      mode = next;
      zen = active;
      delete fieldStage.dataset.scrollSide;
      root.classList.toggle("romb-zen", active);
      root.classList.toggle("romb-zen-controls", next === 1);
      document.documentElement.classList.toggle("romb-zen-open", active);
      if (next === 2) {
        for (const picker of root.querySelectorAll(".romb-side-panel .romb-route-picker[open]")) picker.open = false;
      }
      zenButton.setAttribute("aria-pressed", String(active));
      zenButton.setAttribute("aria-description", zenActions[next]);
      zenButton.title = zenActions[next];
      keepRailPosition();
      grid.hidden = next !== 1;
      if (active && !wasActive) {
        previousView = {x: view.x, y: view.y, scale: view.scale};
        previousFocus = focused;
        placements.forEach(({element, holder}) => holder.append(element));
        layout ??= window.MayatnikRhombZenLayout?.mount(grid, mainTab ? null : timeline);
        fit();
        (focused === zenButton ? zenButton : canvas).focus({preventScroll: true});
        if (!mobileDraft?.matches) board.requestFullscreen?.()?.catch(() => {});
      } else if (!active) {
        nativeZen = false;
        placements.forEach(({element, marker}) => marker.after(element));
        Object.assign(view, previousView);
        view.scale = limitPixelScale(view.scale, view);
        exitFullscreen();
        const target = previousFocus?.isConnected && previousFocus !== document.body ? previousFocus : zenButton;
        target.focus({preventScroll: true});
      } else {
        // Focus must not remain inside the controls when they become hidden.
        (focused === zenButton ? zenButton : canvas).focus({preventScroll: true});
      }
      redraw();
    }

    leaveZen = () => setZen(0);
    const cycleZen = () => setZen((mode + 1) % 3);
    zenButton.addEventListener("click", cycleZen);
    // Cancel native middle-button autoscroll on press; switch once on release.
    root.addEventListener("mousedown", event => {
      if (event.button === 1) event.preventDefault();
    });
    root.addEventListener("auxclick", event => {
      if (event.button !== 1) return;
      event.preventDefault();
      cycleZen();
    });
    document.addEventListener("fullscreenchange", () => {
      if (document.fullscreenElement === board) {
        if (zen) nativeZen = true;
        else exitFullscreen();
      } else if (nativeZen) {
        nativeZen = false;
        setZen(0);
      }
    });
    document.addEventListener("keydown", event => {
      if ((draftTwo && event.defaultPrevented) || variantDialog?.open || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (zen && event.key === "Escape") {
        event.preventDefault();
        if (!layout?.cancel()) setZen(0);
      } else if ((event.code === "KeyQ" || event.key.toLowerCase() === "q") &&
          !event.target.closest?.("input, select, textarea, [contenteditable=true]")) {
        event.preventDefault();
        setZen(zen ? 0 : 2);
      }
    });
  }

  if (draftTwo && !hubScene && !hubFour && !inline && window.MayatnikRhombBuilder && byId("romb-builder")) {
    builder = window.MayatnikRhombBuilder.mount({
      root, board:fieldBoard, canvas, toggle:byId("romb-builder"), field:()=>field,
      rows:()=>Number(size.value),openPresets:trigger=>presetGallery?.open(trigger,true),
      refresh:redraw, change:rebuildBuilder, save, stop, switchScene:switchBuilderScene,
      phases:multiplePhaseView,togglePhases:toggleBuilderPhases,
      buildMode:()=>options.buildMode, chooseMode:mode=>byId("romb-build-"+mode).click(),
      locked:()=>Boolean(recording || liveRecorder?.active || fieldResize || libraryRestoring)
    });
    let builderWidth = innerWidth, builderWasCompact = compactBuilder.matches;
    window.addEventListener("resize",()=>{
      const rotated = builderWidth !== innerWidth;
      builderWidth = innerWidth;
      const refit = builderWasCompact || compactBuilder.matches;
      builderWasCompact = compactBuilder.matches;
      if (rotated && builder.active && !multiplePhaseView() && !fieldWave?.values &&
          refit) {
        fitBuilderField();
        redraw();
      }
    });
  }
  const {zoomTo, zoomBy} = bindViewport(canvas, view, projectedBounds, fit);
  comparison?.addEventListener("keydown", event => {
    if (event.target.closest("input, select, textarea") || !["+", "=", "-", "−", "0", "1"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "1") exactZoomButton?.click();
    else if (event.key === "0") { fit(); redraw(); }
    else zoomBy(event.key === "+" || event.key === "=" ? 2 : 0.5);
  });
  mountOverviewNavigation();
  if (statisticsPanel && statisticsButton) {
    mountStatisticsScrolling();
    mountFieldReadout();
    statisticsHoleColors?.addEventListener("click", selectStatisticsHole);
    statisticsButton.addEventListener("click", () => setStatisticsVisible(!showStatistics));
    statisticsShareButton?.addEventListener("click", createShareLink);
    byId("romb-statistics-close").addEventListener("click", () => {
      setStatisticsVisible(false);
      statisticsButton.focus({preventScroll: true});
    });
    window.addEventListener("resize", positionStatisticsPanel);
    window.addEventListener("scroll", positionStatisticsPanel, {passive:true, capture:true});
    statisticsEdge?.addEventListener("romb-edge-position", positionStatisticsPanel);
  }
  canvas.addEventListener("pointerenter", paintScrollSide);
  canvas.addEventListener("pointermove", paintScrollSide);
  if (vertexMeasures) {
    // Track the lines without taking canvas and playback clicks away from the field.
    fieldStage.addEventListener("pointermove", event => {
      const textRuler = event.target.closest(".romb-dimension-layer text")?.parentElement;
      const screen = fieldTurn?.physicalPoint(event) ?? {x:event.clientX,y:event.clientY};
      measurePointer = event.pointerType !== "touch" && (textRuler || event.target.closest("#romb-field, .romb-field-action"))
        ? [screen.x, screen.y, textRuler] : null;
      highlightMeasureLine();
    }, {passive:true});
    for (const type of ["pointerleave", "pointercancel"]) {
      fieldStage.addEventListener(type, () => {
        measurePointer = null;
        highlightMeasureLine();
      }, {passive:true});
    }
  }
  for (const type of ["pointerleave", "pointercancel"]) {
    canvas.addEventListener(type, () => { delete fieldStage.dataset.scrollSide; });
  }
  window.addEventListener("scroll", () => {
    if (fieldBoard.classList.contains("romb-full-height") || halfPhaseMode()) redraw();
  }, {passive: true});

  root.querySelectorAll("[data-romb-zoom]").forEach(button => {
    button.addEventListener("click", () => zoomBy(Number(button.dataset.rombZoom)));
  });

  function beginPlayback(direction) {
    adjacentLoop = null;
    manualAdjacentBase = null;
    playDirection = direction;
    setPlaying(true);
    nextBatchAt = 0;
    syncTransport();
    schedule();
  }

  function toggleHubPlayback(direction) {
    if (playing && playDirection === direction) {
      stop();
      announcePosition();
      redraw();
    } else if (frame !== (direction < 0 ? 0 : maxFrame)) {
      stop();
      beginPlayback(direction);
    }
  }

  function togglePlay() {
    if (fieldWave?.values) {
      fieldWave.togglePlayback();
      if (fieldWave.playbackState().running) revealPlaybackGroups();
      return;
    }
    if (fieldResize) return;
    if (hubFour) return toggleHubPlayback(playDirection);
    if (!canAdvanceFrames() && !frameSequenceActive()) return;
    if (frame === maxFrame && !playing && !pending && !queuedSearchStep &&
        !(frameSequenceActive() && (subframe < lastSubframe() || bookHoldsFrame() || !canAdvanceFrames()))) return;
    if (playing && pending && !adjacentLoop) {
      // Finish the current group of passes before presenting the paused frame.
      setPlaying(false);
      finishStepBeforePainting = true;
      return;
    }
    if (playing || pending || queuedSearchStep) {
      stop();
      announcePosition();
      redraw();
    } else {
      beginPlayback(1);
      if (frameSequenceActive()) nextBatchAt = performance.now() + delay;
    }
  }

  play.addEventListener("click", togglePlay);
  if (draftTwo) document.addEventListener("dblclick", event => {
    const target = event.target.closest("canvas, .romb-free-phase-handle, .romb-free-phase-scroll, .romb-phase-choice, .romb-phase-viewport");
    if (!target || !target.closest("#romb-board, #romb-phase-viewer") && target !== combinedCanvas) return;
    if (target.closest("#romb-overview, .romb-zen-watermark, #romb-hub-watermark")) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.closest("#romb-phase-previews")) phasePreviews?.togglePlayback();
    else play.click();
  }, true);

  canvas.addEventListener("dblclick", event => {
    event.preventDefault();
    if (!view.gifCrop.enabled) togglePlay();
  });
  for (const button of fieldActionButtons) {
    let press, stepTimer;
    const source = fieldActionSources[button.dataset.rombFieldAction];
    button.addEventListener("pointerdown", event => { press = [event.clientX, event.clientY]; });
    button.addEventListener("click", event => {
      if (event.detail && press && Math.hypot(event.clientX - press[0], event.clientY - press[1]) > 6) return;
      if (source === play || !event.detail) {
        if (event.detail < 2) source.click();
      } else if (event.detail === 1) {
        stepTimer = setTimeout(() => source.click(), 320);
      }
    });
    button.addEventListener("dblclick", event => {
      event.preventDefault();
      clearTimeout(stepTimer);
      if (source !== play) play.click();
    });
  }
  backButton.addEventListener("click", () => stepBack());
  stepButton.addEventListener("click", () => stepForward());
  document.addEventListener("keydown", event => {
    const target = event.target;
    if (assemblyFormat || variantDialog?.open || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        event.shiftKey || target.isContentEditable ||
        target.closest?.("input, select, textarea, .romb-route-picker[open]")) return;
    if (fieldWave?.values && event.key === "Escape") {
      event.preventDefault();
      fieldWave.close(true);
      return;
    }
    if (event.key === "Escape" && holeColorFocus !== null) {
      event.preventDefault();
      setHoleColorFocus(null);
      return;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      (event.key === "ArrowLeft" ? backButton : stepButton).click();
    } else if (event.key === " ") {
      if (target.closest?.('button, summary, a[href], [role="button"]')) return;
      event.preventDefault();
      if (!event.repeat) togglePlay();
    } else if (zen && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const rect = canvas.getBoundingClientRect();
      const bounds = projectedBounds();
      const scale = scaleFor(rect, view, bounds);
      const span = fieldTurn?.odd ? bounds.right-bounds.left : bounds.bottom-bounds.top;
      const visibleHeight = fieldTurn?.active ? fieldTurn.physicalRect().height : rect.height;
      if (!visibleHeight || span*scale <= visibleHeight) return;
      event.preventDefault();
      const delta = event.key === "ArrowUp" ? -40 : 40;
      if (fieldTurn?.active) {
        const direction = fieldTurn.vector(0,delta,true);
        view.x += direction.x/scale; view.y += direction.y/scale;
      } else view.y += delta/scale;
      redraw();
    }
  });
  byId("romb-reset").addEventListener("click", () => fieldWave?.values ? fieldWave.seek(0) : reset(undefined, {keepScale:true}));
  byId("romb-copy-rhombs")?.addEventListener("click", () => {
    if (rhombCopiesUnavailable() || recording || liveRecorder?.active) return;
    showRhombCopies = !showRhombCopies;
    if (!view.gifCrop.format) view.gifCrop.area = null;
    view.gifCrop.locked = false;
    if (!fieldWave?.values) fit();
    syncEdgeButtons();
    save();
    redraw();
  });
  exactZoomButton?.addEventListener("click", () => {
    samplePhaseFactor = 0;
    if (separateHalfPhases) leaveBook();
    setFieldZoomMode("fixed");
    zoomTo(1);
    view.scale = 1;
    syncEdgeButtons();
    save();
    redraw();
  });
  reducedZoomButton?.addEventListener("click", () => {
    if (separateHalfPhases) {
      leaveBook();
      phaseCycleEnabled = false;
      if (zen) leaveZen?.();
      if (fieldWave?.values) {
        showWaveOriginal = true;
        samplePhaseFactor = Math.max(2, samplePhaseFactor);
        syncWaveUnfoldButtons();
      } else samplePhaseFactor = 0;
      if (halfPhaseLayout === "column") {
        halfPhaseLayout = halfPhaseLayoutSelect.value = "grid";
        halfPhaseLayoutSelect.dispatchEvent(new Event("change"));
      }
      setFieldZoomMode("compare");
      zoomTo(1);
      view.scale = 1;
      halfPhaseFocus = null;
      phasePage.value = "1";
      scrollToHalfPhases = true;
      syncTransport();
    } else {
      samplePhaseFactor = 0;
      setFieldZoomMode("compare");
    }
    syncEdgeButtons();
    save();
    redraw();
  });
  const exportPhaseOrder = byId("romb-export-phase-order");
  if (phasePreviews && gifOrderDetails && exportPhaseOrder) {
    exportPhaseOrder.hidden = false;
    exportPhaseOrder.addEventListener("click", () => {
      const menu = exportPhaseOrder.closest("details.romb-side-menu");
      if (menu && !menu.hasAttribute("data-romb-menu-pinned")) menu.open = false;
      if (!halfPhaseMode() || zen) reducedZoomButton.click();
      phasePanel.open = gifOrderDetails.open = true;
      scrollToHalfPhases = false;
      revealGifOrder = true;
      redraw();
    });
  }
  plainZoomButton?.addEventListener("click", () => {
    samplePhaseFactor = 0;
    if (separateHalfPhases) leaveBook();
    const selected = selectedFieldScale(projectedBounds());
    view.scale = canCompareScale() ? Math.max(1, selected) : selected;
    setFieldZoomMode("plain");
    zoomBy(0.5);
    syncEdgeButtons();
    save();
    redraw();
  });
  if (separateHalfPhases && bookPanel && window.MayatnikRhombBook && window.MayatnikRhombBookControls) {
    bookControls = window.MayatnikRhombBookControls.create(bookPanel, change => {
      if (change === "transport" && bookHoldsFrame() && (pending || queuedSearchStep || adjacentLoop)) {
        const moving = playing;
        stop();
        if (moving) beginPlayback(1);
      }
      if (change === "geometry" && frameSequenceActive() && bookEnabled) fitBook();
      if (change === "motion") {
        subframe = Math.min(subframe, lastSubframe());
        sequenceJustEnabled = true;
      }
      syncTransport();
      save();
      redraw();
    });
    bookGroup.hidden = false;
    bookButton.addEventListener("click", () => {
      if (bookEnabled) leaveBook();
      else {
        beforeBookView = {x:view.x, y:view.y, scale:view.scale};
        phaseCycleEnabled = false;
        subframe = 0;
        bookOffset = (4 - ((frame + (cycle?.lap ?? 0) * (cycle?.period ?? 0)) % 4)) % 4;
        bookEnabled = true;
        sequenceJustEnabled = true;
        scrollToHalfPhases = false;
        scrollToBook = true;
        fitBook();
        nextBatchAt = performance.now() + delay;
      }
      sequenceSearch?.syncTarget();
      syncEdgeButtons();
      syncTransport();
      save();
      redraw();
    });
  } else bookGroup?.remove();
  mountSideWorkbench();
  if (separateHalfPhases) {
    // Draft 2 has its own phase panel. Keep legacy scene flags and the embedded Hub controls intact.
    byId("romb-phase-layout")?.remove();
    if (phaseCycleButton) {
      phaseCycleButton.addEventListener("click", () => {
        leaveBook();
        phaseCycleEnabled = !phaseCycleEnabled;
        subframe = 0;
        scrollToHalfPhases = false;
        if (phaseCycleEnabled) {
          sequenceJustEnabled = true;
          fit(1);
          nextBatchAt = performance.now() + delay;
          const rect = canvas.getBoundingClientRect();
          if (!zen && (rect.bottom <= 0 || rect.top >= innerHeight)) canvas.scrollIntoView({block:"center", inline:"nearest"});
        }
        sequenceSearch?.syncTarget();
        syncEdgeButtons();
        syncTransport();
        save();
        redraw();
      });

    }
    reducedZoomButton.title = "Показать минимум четыре фазы. Основное поле всегда в масштабе 1/1";
    reducedZoomButton.setAttribute("aria-label", reducedZoomButton.title);
    plainZoomButton.title = "Уменьшить основное поле. Ромб над пуском переключает фазы выборки";
    plainZoomButton.setAttribute("aria-label", plainZoomButton.title);
    comparison.setAttribute("aria-label", "Четыре фазы 1/2 под основным полем");
    byId("romb-legacy-phase-help").hidden = true;
    byId("romb-half-phase-help").hidden = false;
    freeHalfPhases = window.MayatnikRhombFreePhases?.mount(freePhasePanel, () => { save(); redraw(); });
    if (!freeHalfPhases) halfPhaseLayoutSelect.querySelector('[value="free"]').remove();
    const diamond = window.MayatnikRhombFreePhases?.diamond;
    function phaseChoice(parent, select, value, symbol, name, title) {
      const label = document.createElement("label");
      parent.append(label);
      const button = diamond(label, symbol, title || name, () => {
        select.value = value;
        select.dispatchEvent(new Event("change"));
      });
      button.dataset.phaseOption = value;
      if (name) label.append(name);
      phaseOptions.push({button, select, value});
    }
    if (diamond) {
      for (const [value, symbol, name, title] of [
        ["column","☷","Столбец","Фазы одна под другой"],
        ["grid","⊞","По экрану","Сетка на компьютере, столбец на телефоне"],
        ["free","✥","Конструктор","Свободно двигать и накладывать четыре фазы 1/2"],
        ["manual","№","Вручную","Выбрать порядок фаз для анимации и GIF"]
      ]) phaseChoice(halfPhaseLayoutPicker, halfPhaseLayoutSelect, value, symbol, name, title);
      const label = document.createElement("label");
      halfPhaseLayoutPicker.append(label);
      phaseOriginalButton = diamond(label,"1:1","Фазы в размер оригинала. Повтор вернёт один пиксель на отсчёт",() => phaseSizeButton.click());
      phaseOriginalButton.id = "romb-phase-original";
      label.append("Оригинал");
      for (const option of freePhaseBlendSelect.options) {
        phaseChoice(freePhaseBlendPicker, freePhaseBlendSelect, option.value, option.text, "", "Наложение " + option.text);
      }
    } else {
      halfPhaseLayoutSelect.hidden = false;
      halfPhaseLayoutPicker.append(halfPhaseLayoutSelect);
    }
    halfPhaseLayoutSelect.addEventListener("change", () => {
      halfPhaseLayout = halfPhaseLayoutSelect.value;
      phasePanel.scrollLeft = 0;
      syncEdgeButtons();
      save();
      redraw();
    });
    freePhaseBlendSelect.addEventListener("change", () => {
      freePhaseBlend = freePhaseBlendSelect.value;
      syncEdgeButtons();
      save();
      redraw();
    });
  }
  fixedExactZoomButton?.addEventListener("click", () => {
    samplePhaseFactor = 0;
    setFieldZoomMode(zoomMode === "locked" ? "fixed" : "locked");
    zoomTo(1);
    // Also keep 1/1 if the canvas is temporarily hidden and zoomTo cannot run.
    view.scale = 1;
    syncEdgeButtons();
    save();
    redraw();
  });
  for (const button of fieldBackgroundButtons) {
    button.addEventListener("click", () => {
      const tone = button.dataset.rombBackground;
      fieldBackground = tone;
      syncEdgeButtons();
      save();
    });
  }
  turnFieldButton?.addEventListener("click", () => {
    fieldQuarterTurns = (fieldQuarterTurns + 1) % 4;
    syncEdgeButtons();
    save();
    redraw();
  });
  overviewButton?.addEventListener("click", () => {
    showOverview = !showOverview;
    if (!showOverview && draftTwo && mainTab && overview) overview.hidden = true;
    save();
    redraw();
  });
  bitDigitsButton?.addEventListener("click", () => {
    showBitDigits = !showBitDigits;
    if (showBitDigits) showBitCenters = false;
    if (showBitDigits && fieldWave?.values && zoomMode !== "locked" && selectedFieldScale(projectedBounds()) < digitMinScale) {
      zoomTo(digitMinScale);
    }
    syncEdgeButtons();
    save();
    redraw();
  });
  bitCentersButton?.addEventListener("click", () => {
    showBitCenters = !showBitCenters;
    if (showBitCenters) showBitDigits = false;
    syncEdgeButtons();
    save();
    redraw();
  });
  bitGridButton?.addEventListener("click", () => {
    showBitGrid = !showBitGrid;
    syncEdgeButtons();
    save();
    redraw();
  });
  if (hasFieldAxisA) {
    fieldAxisAButton.hidden = false;
    fieldAxisAButton.addEventListener("click", () => {
      showFieldAxisA = !showFieldAxisA;
      syncEdgeButtons();
      save();
      redraw();
    });
  }
  function updateContourView() {
    if (!showCellContours && !showContourFill && !showDiagonalFill) contourScratch = [{}, {}];
    syncEdgeButtons();
    save();
    redraw();
  }

  bitContoursButton?.addEventListener("click", () => {
    showBitContours = !showBitContours;
    updateContourView();
  });
  cellContoursButton?.addEventListener("click", () => {
    showCellContours = !showCellContours;
    updateContourView();
  });
  cellContourButtons.forEach((button, bit) => {
    button.addEventListener("click", () => {
      cellContourBits ^= 1 << bit;
      updateContourView();
    });
  });
  contourFillButton?.addEventListener("click", () => {
    showContourFill = !showContourFill;
    updateContourView();
  });
  contourFillOnlyButton.addEventListener("click", () => {
    contourFillOnly = !contourFillOnly;
    updateContourView();
  });
  contourFillBitButtons.forEach((button, bit) => {
    button.addEventListener("click", () => {
      contourFillBits ^= 1 << bit;
      updateContourView();
    });
  });
  for (const button of contourFillColorButtons) {
    const index = Number(button.dataset.rombFillColor) - 1;
    button.addEventListener("click", () => {
      contourFillColors ^= 1 << index;
      updateContourView();
    });
  }
  diagonalFillButton?.addEventListener("click", () => {
    showDiagonalFill = !showDiagonalFill;
    updateContourView();
  });
  contourPaletteButton.addEventListener("click", () => {
    contourPaletteOpen = !contourPaletteOpen;
    updateContourView();
  });
  for (const input of [...diagonalPalette, ...contourPalette]) input.addEventListener("change", updateContourView);
  function updateBitColors() {
    syncBitColors();
    syncColorPickers();
    save();
    redraw();
  }
  for (const input of bitPalette) input.addEventListener("change", updateBitColors);
  sidePaletteSelect?.addEventListener("change", () => {
    syncSidePaletteControls();
    syncColorPickers();
    redraw();
  });
  for (const input of sidePaletteInputs.filter(Boolean)) {
    input.addEventListener("change", () => {
      const side = Number(sidePaletteSelect.value) - 1;
      if (side < 0 || selectedAssembly !== "sides") return;
      sideBitPalettes[side] = sidePaletteInputs.map(control => control.value);
      syncSidePaletteControls();
      syncColorPickers();
      save();
      redraw();
    });
  }
  sidePaletteReset?.addEventListener("click", () => {
    const side = Number(sidePaletteSelect.value) - 1;
    if (side < 0 || selectedAssembly !== "sides") return;
    sideBitPalettes[side] = null;
    syncSidePaletteControls();
    syncColorPickers();
    save();
    redraw();
  });
  byId("romb-bit-palette-swap")?.addEventListener("click", () => {
    const [zero, one] = bitPalette;
    [zero.value, one.value] = [one.value, zero.value];
    updateBitColors();
  });
  for (const [button, key] of [[fractalUpperButton, "fractalUpper"], [fractalLowerButton, "fractalLower"]]) {
    button?.addEventListener("click", () => {
      options[key] = !options[key];
      if (options[key]) {
        if (selectedAssembly === "sides" || (options.fractalLower && ["four", "square"].includes(selectedAssembly))) selectedAssembly = "";
        options.fractalRhombs = false;
      } else if (!fractalActive() && usesTriangleAssembly()) selectTriangleForAssembly();
      save();
      rebuildForParameters();
    });
  }
  for (const button of fractalDownButtons) button.addEventListener("click", () => {
    const mode = button.dataset.rombFractalDown;
    options.fractalDownMode = options.fractalDownMode === mode ? "off" : mode;
    if (options.fractalDownMode !== "off") {
      if (["sides", "square", "four"].includes(selectedAssembly)) selectedAssembly = "";
      options.fractalRhombs = false;
    } else if (!fractalActive() && usesTriangleAssembly()) selectTriangleForAssembly();
    save();
    rebuildForParameters();
  });
  if (fractalLowerRateInput) {
    bindNativePickerPause(fractalLowerRateInput);
    fractalLowerRateInput.addEventListener("input", () => fractalLowerRateInput.setCustomValidity(""));
    fractalLowerRateInput.addEventListener("change", () => {
      const rate = parseFractalLowerRate(fractalLowerRateInput.value);
      if (!rate) {
        fractalLowerRateInput.setCustomValidity("Введите положительное число или дробь, например 1, 1/2, 1/3. Максимум 64 шага за кадр.");
        fractalLowerRateInput.reportValidity();
        return;
      }
      fractalLowerRateInput.setCustomValidity("");
      const changed = rate.numerator !== fractalLowerRate.numerator || rate.denominator !== fractalLowerRate.denominator;
      fractalLowerRate = rate;
      fractalLowerRateInput.value = fractalLowerRateLabel();
      if (changed) { save(); if (options.fractalLower) rebuildForParameters(); else syncEdgeButtons(); }
    });
    fractalLowerRateInput.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); fractalLowerRateInput.blur(); }
      if (event.key === "Escape") {
        event.preventDefault();
        fractalLowerRateInput.value = fractalLowerRateLabel();
        fractalLowerRateInput.setCustomValidity("");
        fractalLowerRateInput.blur();
      }
    });
  }
  if (fractalLevelInput) {
    bindNativePickerPause(fractalLevelInput);
    fractalLevelInput.addEventListener("change", () => {
      const level = fractalLevelInput.valueAsNumber;
      options.fractalLevel = Number.isFinite(level) ? clamp(Math.round(level), 1, fractalLevelLimit()) : fractalLevel();
      save();
      rebuildForParameters();
    });
  }
  function changeStrobeChannels(wasOff) {
    if (!mainTab || (draftTwo && wasOff)) strobeAuto = true;
    if (strobeAuto || (!strobeBits && !strobePaint)) resetStrobe();
    syncEdgeButtons();
    save();
    redraw();
  }

  strobeBitsButton.addEventListener("click", () => {
    const wasOff = !strobeBits && !strobePaint;
    strobeBits = !strobeBits;
    changeStrobeChannels(wasOff);
  });
  strobePaintButton.addEventListener("click", () => {
    const wasOff = !strobeBits && !strobePaint;
    strobePaint = !strobePaint;
    changeStrobeChannels(wasOff);
  });
  for (const input of [strobeNumeratorInput, strobeDenominatorInput]) {
    if (draftTwo) input.addEventListener("input", updateStrobeFrequencyWidth);
    input.addEventListener("input", updateStrobeFrequencyWidth);
    input.addEventListener("change", () => {
      const value = input.valueAsNumber;
      if (validStrobePart(value)) {
        if (input === strobeNumeratorInput) strobeNumerator = value;
        else strobeDenominator = value;
        if (strobeAuto) resetStrobe();
        save(); redraw();
      }
      input.value = input === strobeNumeratorInput ? strobeNumerator : strobeDenominator;
      updateStrobeFrequencyWidth();
    });
  }
  vertexFlashButton?.addEventListener("click", () => {
    showVertexFlash = !showVertexFlash;
    vertexFlashFrame = -1;
    vertexFlashes = [];
    syncEdgeButtons(); save(); redraw();
  });
  vertexMeetingButton?.addEventListener("click", () => {
    showVertexMeetingPoints = !showVertexMeetingPoints;
    vertexMeetingFrame = -1;
    vertexMeetingShapes = [];
    syncEdgeButtons(); save(); redraw();
  });
  vertexOutlineButton?.addEventListener("click", () => {
    if (selectedAssembly === "four") showFourFrames = !showFourFrames;
    else showVertexOutline = !showVertexOutline;
    vertexOutlineFrame = -1;
    vertexOutlineShapes = null;
    syncEdgeButtons(); save(); redraw();
  });
  function updateRowDisplay() {
    rowLayout = null;
    if (rowFill !== "previous" || rowVisibility === "all") pinnedRows = pendingRowPin = null;
    if (needsPreviousRows() && !recordedFrameDifference() && frame > 0 && frame !== differenceAnchor &&
        (seekTarget == null || seekTarget === frame)) {
      // Replay through this frame so the first click also has the preceding bits.
      seek(frame, undefined, true);
      finishStepBeforePainting = pending !== 0;
    }
    syncEdgeButtons();
    save();
    redraw();
  }
  packRowsButton?.addEventListener("click", () => {
    packRows = !packRows;
    if (packRows) rowFill = "off";
    updateRowDisplay();
  });
  byId("romb-row-swap")?.addEventListener("click", () => {
    rowVisibility = rowVisibility === "even" ? "odd" : "even";
    updateRowDisplay();
  });
  for (const button of rowFillButtons) button.addEventListener("click", () => {
    rowFill = rowFill === button.dataset.rowFill ? "off" : button.dataset.rowFill;
    packRows = false;
    updateRowDisplay();
  });
  if (draftTwo && mainTab && previousRowsButton && rowPinButton) {
    const anchor = previousRowsButton, pin = rowPinButton;
    let hideTimer, follow;
    // The popover can extend outside both the clipped hexagon and a scrolling group.
    const nativePopup = typeof pin.showPopover === "function";
    if (!nativePopup) root.append(pin);
    function closePin() {
      clearTimeout(hideTimer);
      cancelAnimationFrame(follow);
      if (nativePopup && pin.matches(":popover-open")) pin.hidePopover();
      pin.hidden = true;
      anchor.removeAttribute("data-pin-open");
      anchor.setAttribute("aria-expanded","false");
    }
    function positionPin() {
      const box = anchor.getBoundingClientRect();
      const panel = anchor.closest(".romb-group-panel")?.getBoundingClientRect();
      const cy = box.top + box.height/2;
      if (anchor.disabled || !box.width || !box.height || cy<0 || cy>innerHeight ||
          (panel && (cy<panel.top || cy>panel.bottom)) || getComputedStyle(anchor).visibility==="hidden") {
        closePin();
        return;
      }
      const side = box.height, left = box.right + side > document.documentElement.clientWidth;
      const edge = left ? anchor.parentElement.getBoundingClientRect().left : box.right;
      // One pixel of overlap joins the left tip of the diamond to the outline.
      const x = left ? edge-side+1 : edge-1;
      if (pin.hasAttribute("data-left")!==left) pin.toggleAttribute("data-left",left);
      if (pin.style.getPropertyValue("--pin-side")!==side+"px") pin.style.setProperty("--pin-side",side+"px");
      if (pin.style.left!==x+"px") pin.style.left = x+"px";
      if (pin.style.top!==box.top+"px") pin.style.top = box.top+"px";
      const unavailable = !pinnedRows && (!frame || frame===differenceAnchor || seekTarget!=null || pendingRowPin!=null);
      if (pin.getAttribute("aria-disabled")!==String(unavailable)) {
        pin.setAttribute("aria-disabled",String(unavailable));
        if (unavailable) pin.title = "Дождитесь кадра с доступным предыдущим шагом";
        else syncRowPin();
      }
      follow = requestAnimationFrame(positionPin);
    }
    function openPin() {
      clearTimeout(hideTimer);
      if (anchor.disabled || !pin.hidden) return;
      pin.hidden = false;
      if (nativePopup) pin.showPopover();
      anchor.setAttribute("data-pin-open","");
      anchor.setAttribute("aria-expanded","true");
      positionPin();
    }
    function leavePin(event) {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(()=>{
        if (!pin.matches(":hover,:focus-visible") && !anchor.matches(":hover,:focus-visible")) closePin();
      },event.pointerType==="touch" ? 3200 : 230);
    }
    document.addEventListener("pointerdown",event=>{
      if (!pin.hidden && !anchor.contains(event.target) && !pin.contains(event.target)) closePin();
    },true);
    for (const button of [anchor,pin]) {
      button.addEventListener("pointerenter",openPin);
      button.addEventListener("pointerleave",leavePin);
      button.addEventListener("focus",openPin);
      button.addEventListener("blur",leavePin);
      button.addEventListener("keydown",event=>{
        if (event.key==="Escape" && !pin.hidden) {
          event.preventDefault();
          event.stopPropagation();
          if (button===pin) anchor.focus({preventScroll:true});
          closePin();
        } else if (button===anchor && event.key==="ArrowRight") {
          event.preventDefault();
          openPin();
          pin.focus({preventScroll:true});
        }
      });
    }
    pin.addEventListener("click",()=>{
      if (anchor.disabled || pin.getAttribute("aria-disabled")==="true") return;
      if (pinnedRows) {
        pinnedRows = null;
      } else {
        if (!frame || frame===differenceAnchor || seekTarget!=null) return;
        rowFill = "previous";
        packRows = false;
        const previous = recordedFrameDifference();
        if (previous) pinPreviousRows(previous);
        else pendingRowPin = frame;
      }
      updateRowDisplay();
    });
  }
  boardSwapButton?.addEventListener("click", () => {
    boardVisibility = boardVisibility === "even" ? "odd" : "even";
    updateRowDisplay();
  });
  for (const button of boardVisibilityButtons) button.addEventListener("click", () => {
    const parity = button.dataset.boardVisibility;
    if (boardVisibility === parity) return;
    boardVisibility = boardVisibility === "all" ? (parity === "even" ? "odd" : "even") : "all";
    if (boardVisibility === "all") boardPrevious = false;
    updateRowDisplay();
  });
  boardPreviousButton?.addEventListener("click", () => {
    boardPrevious = !boardPrevious;
    updateRowDisplay();
  });
  fieldUnfoldButton?.addEventListener("click", () => {
    fieldUnfold.enabled = !fieldUnfold.enabled;
    updateRowDisplay();
  });
  if (fieldUnfoldPicker) {
    mountPickerPopup(fieldUnfoldPicker, fieldUnfoldPicker.querySelector("summary"),
      fieldUnfoldPicker.querySelector(".romb-route-options"), {fieldTarget:fieldStage});
    for (const button of fieldUnfoldChoices) button.addEventListener("click", () => {
      const key = button.dataset.fieldUnfold;
      fieldUnfold.enabled = key !== "original";
      if (key === "up" || key === "down") fieldUnfold.upward = key === "up";
      else if (key !== "original") fieldUnfold[key] = !fieldUnfold[key];
      updateRowDisplay();
    });
  }
  for (const button of rowVisibilityButtons) button.addEventListener("click", () => {
    const parity = button.dataset.rombRowVisibility;
    if (rowVisibility === parity) return;
    rowVisibility = rowVisibility === "all" ? (parity === "even" ? "odd" : "even") : "all";
    if (rowVisibility === "all") rowFill = "off";
    updateRowDisplay();
  });
  for (const button of checkerButtons) button.addEventListener("click", () => {
    hiddenCheckerBits ^= 1 << button.dataset.rombHideChecker;
    syncEdgeButtons(); save(); redraw();
  });
  rowColorsButton?.addEventListener("click", () => {
    alternateRowColors = !alternateRowColors;
    syncEdgeButtons();
    save();
    redraw();
  });
  frameDifferenceButton?.addEventListener("click", () => {
    if (!mainTab || frameDifferenceButton.disabled) return;
    showFrameDifference = !showFrameDifference;
    if (fieldWave?.values) {
      fieldWave.rebuild(); syncEdgeButtons(); save(); redraw(); return;
    }
    if (showFrameDifference) {
      const target = seekTarget ?? frame;
      if (target > 0 && target !== differenceAnchor && !currentFrameDifference()) {
        if (multiplePhaseView()) {
          stop();
          seek(target, undefined, true);
        } else seek(target);
        finishStepBeforePainting = pending !== 0;
      }
    } else if (!multiplePhaseView() && !needsPreviousRows()) previousFrameBits = frameDifference = null;
    syncEdgeButtons();
    save();
    redraw();
  });
  fractalTierColorsButton?.addEventListener("click", () => {
    alternateFractalTiers = !alternateFractalTiers;
    syncEdgeButtons();
    save();
    redraw();
  });
  for (const [button, mode] of [[fractalMirrorFixedButton, "fixed"], [fractalMirrorLiveButton, "live"]]) {
    button?.addEventListener("click", () => {
      fractalMirrorMode = fractalMirrorMode === mode ? "off" : mode;
      if (!view.gifCrop.locked) view.gifCrop.area = null;
      updateViewBounds();
      syncEdgeButtons();
      save();
      redraw();
    });
  }
  fractalMirrorRuleButton?.addEventListener("click", () => {
    const rules = Object.keys(fractalMirrorRules);
    fractalMirrorRule = rules[(rules.indexOf(fractalMirrorRule) + 1) % rules.length];
    syncEdgeButtons();
    save();
    redraw();
  });
  reflectedLowerInverseButton.hidden = !draftTwo;
  if (lowerLeftTurnButton) {
    lowerLeftTurnButton.hidden = !draftTwo || hubFour || hubTriangleFeed;
    lowerLeftTurnButton.addEventListener("click", () => {
      options.lowerLeftTurn = !options.lowerLeftTurn;
      save();
      const scene = captureShareScene();
      if (scene.animatrix) {
        rebuildForParameters(undefined, {keepRoutes:true, savedErasures:scene.animatrix.erasures});
      } else {
        scene.frame = seekTarget ?? frame;
        if (pendingSharedView) {
          scene.cameras = pendingSharedView.cameras;
          scene.phase = pendingSharedView.phase;
          scene.scrollTop = pendingSharedView.scrollTop;
        }
        scene.routes = scene.routes.map(changes => new Map(changes));
        reset(scene, {keepScale:true, legacyEdges:legacyHorizontalEdges});
      }
    });
  }
  for (const [button, inverse] of [[reflectedLowerButton, false], [reflectedLowerInverseButton, true]]) {
    button.addEventListener("click", () => {
      const enabled = options.lowerPairXor || options.reflectedLowerInverse !== inverse;
      options.lowerPairXor = !enabled;
      options.reflectedLowerInverse = enabled && inverse;
      options.zeroBottomTip = false;
      if (!enabled && options.middleRowMode === "duplicate") setMiddleRowMode("single");
      save();
      rebuildForParameters();
    });
  }
  for (const [button, mode] of middleRowButtons) {
    button.hidden = !draftTwo;
    button.addEventListener("click", () => {
      setMiddleRowMode(options.middleRowMode === mode ? "single" : mode);
      save();
      rebuildForParameters();
    });
  }
  triangleButton.addEventListener("click", () => {
    if (builder?.active) return builder.cut("top");
    if (options.vertexRoute === "cwRhomb") {
      setVertexRoute("cw");
      options.triangleOnly = true;
      options.triangleSide = "both";
    } else if (triangleSide() !== "both") options.triangleSide = "both";
    else options.triangleOnly = !options.triangleOnly;
    if (!options.triangleOnly && options.vertexRoute === "baseUp") setVertexRoute("ordinary");
    if ((usesTriangleAssembly() && !upperTriangleOnly()) || (selectedAssembly === "sides" && upperTriangleOnly())) selectedAssembly = "";
    save();
    rebuildForParameters();
  });
  for (const button of triangleSideButtons) {
    button.addEventListener("click", () => {
      const side = button.dataset.rombTriangleSide;
      if (builder?.active) return builder.cut(side);
      if (options.vertexRoute === "cwRhomb") {
        setVertexRoute("cw");
        options.triangleSide = "both";
      }
      options.triangleSide = triangleSide() === side ? "both" : side;
      options.triangleOnly = true;
      if (selectedAssembly === "sides") selectedAssembly = "";
      save();
      rebuildForParameters();
    });
  }
  alternateDirectionButton.addEventListener("click", () => {
    options.alternateXor = !options.alternateXor;
    save();
    rebuildForParameters();
  });
  function setVertexRoute(route) {
    if (options.vertexRoute === "cwRhomb" && triangleBeforeClockwiseRhomb) {
      options.triangleOnly = true;
      options.triangleSide = triangleBeforeClockwiseRhomb;
    }
    triangleBeforeClockwiseRhomb = null;
    if (route === "cwRhomb") {
      triangleBeforeClockwiseRhomb = options.triangleOnly ? options.triangleSide : null;
      options.triangleOnly = false;
      options.triangleSide = "both";
    }
    if (route === "baseUp") options.triangleOnly = true;
    if (combinedVertexRoutes.includes(route)) combinedVertexRoute = route;
    options.vertexRoute = route;
  }

  function selectTriangleForAssembly() {
    if (options.vertexRoute === "cwRhomb") setVertexRoute("cw");
    options.triangleOnly = true;
  }

  function chooseVertexRoute(route) {
    if (route === options.vertexRoute) return;
    setVertexRoute(route);
    if ((usesTriangleAssembly() && !upperTriangleOnly()) || (selectedAssembly === "sides" && upperTriangleOnly())) selectedAssembly = "";
    save();
    rebuildForParameters();
  }

  for (const button of vertexRouteButtons) {
    button.addEventListener("click", () => {
      const route = button.dataset.rombVertexRoute;
      if (route !== "cw" && route !== "ccw") {
        chooseVertexRoute(route);
        return;
      }
      const opposite = route === "cw" ? "ccw" : "cw";
      const active = options.vertexRoute;
      if (combinedVertexRoutes.includes(active)) chooseVertexRoute(opposite);
      else if (active === opposite) chooseVertexRoute(combinedVertexRoute);
      else chooseVertexRoute(active === route ? "ordinary" : route);
    });
  }
  for (const button of vertexCombinedButtons) {
    button.addEventListener("click", () => chooseVertexRoute(button.dataset.rombVertexCombined));
  }
  for (const [button, key] of [[vertexAntistepButton, "vertexAntistep"], [vertexBothSidesButton, "vertexBothSides"]]) {
    button.addEventListener("click", () => {
      options[key] = !options[key];
      save();
      rebuildForParameters();
    });
  }
  for (const button of buildModeButtons) {
    button.addEventListener("click", () => chooseBuildMode(button.dataset.rombBuildMode));
  }
  pngButton.addEventListener("click", () => saveFramePng());
  shareButton.addEventListener("click", createShareLink);
  gifCropButton.addEventListener("click", () => toggleGifCrop(view, canvas));
  gifCropLockButton.addEventListener("click", () => toggleGifCropLock(view, canvas));
  recordButton?.addEventListener("click", () => toggleRecording());
  videoButton?.addEventListener("click", () => toggleRecording(false, true));
  const libraryVideoMode = byId("romb-library-video-mode");
  if (!hubFour && !assemblyFormat) liveRecorder = window.MayatnikLiveRecorder?.create({
    button: byId("romb-record-live"), status: byId("romb-live-status"), watermark: hubScene, nativePixels: true,
    prepare() {
      if (!view.gifCrop.enabled && !view.gifCrop.format) {
        view.gifCrop.area = assemblyResultBounds(isolatedAssembly()) ?? initialGifCrop(view, canvas, gifCropLimits(view), 1);
      }
      view.gifCrop.enabled = true;
      view.gifCrop.locked = false;
      gifCropArea(view, canvas);
      syncEdgeButtons();
      save();
      redraw();
    },
    area: () => gifCropArea(view, canvas),
    insetArea: () => fullPhaseLayout() ? null : liveInsetBounds(),
    render(job) {
      syncPalette(getComputedStyle(root));
      if (fieldWave?.values) return waveExportPixels({blocks:fieldWave.blocks, pass:fieldWave.pass}, job, false);
      job.assemblyOnly ??= isolatedAssembly();
      job.marks = selectedAssembly === "four" ? null : livePatternMarks();
      job.flatSamples ??= createFlatSamples(job.width, true);
      if (!job.assemblyOnly) syncRecordingOverview(job);
      return exportFramePixels(job);
    },
    decorate(context, job) {
      if (fieldWave?.values) return;
      if (rhombCopiesActive()) {
        paintRhombCopyGuides(context, job.x, job.y, job.scale);
        return;
      }
      if (selectedAssembly === "four" || job.assemblyOnly || fullPhaseLayout()) return;
      if (frame) {
        const raster = fieldRaster(job.x, job.y, job.scale, job.bounds);
        context.save();
        if (options.square) {
          context.translate(raster.x, raster.y);
          context.rotate(-Math.PI / 4);
          context.translate(-raster.x, -raster.y);
        }
        paintOutlines(context, raster.x, raster.y, job.scale, 1, getComputedStyle(root));
        context.restore();
      }
      paintTriangleLayer(context, job);
      if (job.overview) context.drawImage(job.overview.canvas,job.overview.left,job.overview.top);
    },
    changed() {
      if (libraryVideoMode) libraryVideoMode.disabled = !!liveRecorder?.active;
      byId("romb-live-full").disabled = !!liveRecorder?.active;
      byId("romb-live-wide").disabled = !!liveRecorder?.active;
      byId("romb-live-hide").disabled = !!liveRecorder?.active;
      byId("romb-record-exact").disabled = !!liveRecorder?.active;
      byId("romb-record-lossless").disabled = !!liveRecorder?.active;
      syncEdgeButtons(); redraw();
    }
  });
  const videoFormatPicker = byId("romb-video-format-picker");
  if (videoFormatPicker) {
    mountPickerPopup(videoFormatPicker, videoFormatPicker.querySelector("summary"), videoFormatPicker.querySelector(".romb-route-options"));
    for (const button of videoFormatPicker.querySelectorAll("[data-video-format]")) button.addEventListener("click", () => {
      if (liveRecorder?.active) return;
      const format = videoFormats.find(item => item.id === button.dataset.videoFormat);
      const previous = view.gifCrop.enabled ? gifCropArea(view,canvas) : initialGifCrop(view,canvas,gifCropLimits(view),1);
      view.gifCrop.enabled = true; view.gifCrop.locked = false; view.gifCrop.format = format?.id ?? "";
      if (format) {
        const cx = (previous.left+previous.right)/2, cy = (previous.top+previous.bottom)/2;
        const left = Math.round(cx-format.width/2), top = Math.round(cy-format.height/2);
        view.gifCrop.area = {left,top,right:left+format.width,bottom:top+format.height};
        view.x = left+format.width/2; view.y = top+format.height/2;
        const rect = canvas.getBoundingClientRect();
        view.scale = fittedPixelScale({width:Math.max(1,rect.width-40),height:Math.max(1,Math.min(rect.height,innerHeight)-80)},view,view.gifCrop.area);
      } else view.gifCrop.area = confineGifCrop(previous,gifCropLimits(view));
      videoFormatPicker.open = false;
      const status = byId("romb-live-status"); status.hidden = false;
      status.textContent = format ? format.label + " · " + format.width + " × " + format.height + " · 1/1. Двигайте картинку внутри рамки; пустые участки тоже сохранятся."
        : "Свободная рамка: края меняют размер, перенос — изнутри.";
      liveInsetBounds(); syncEdgeButtons(); syncVideoFormatControls(); save(); redraw();
    });
  }
  for (const button of document.querySelectorAll("[data-video-guide]")) button.addEventListener("click", () => {
    const id = button.dataset.videoGuide;
    if (videoGuides.has(id)) videoGuides.delete(id); else videoGuides.add(id);
    view.gifCrop.enabled = true; gifCropArea(view,canvas);
    syncVideoFormatControls(); syncEdgeButtons(); save(); redraw();
  });
  byId("romb-live-full")?.addEventListener("click", () => {
    if (liveRecorder?.active) return;
    view.gifCrop.enabled = true;
    view.gifCrop.locked = false;
    view.gifCrop.format = "";
    view.gifCrop.area = initialGifCrop(view, canvas, gifCropLimits(view), 1);
    liveInsetBounds();
    syncEdgeButtons(); save(); redraw();
  });
  byId("romb-live-wide")?.addEventListener("click", () => {
    if (liveRecorder?.active) return;
    const area = view.gifCrop.enabled ? gifCropArea(view, canvas) : initialGifCrop(view, canvas, gifCropLimits(view), 1);
    // 32 by 18 keeps 16/9 exact and both output dimensions even.
    const unit = Math.floor(Math.min((area.right-area.left)/32,(area.bottom-area.top)/18));
    const status = byId("romb-live-status"); status.hidden = false;
    if (unit < 1) { status.textContent = "Для рамки 16/9 нужна область не меньше 32 × 18 пикселей."; return; }
    const width = 32*unit, height = 18*unit;
    const left = area.left + Math.floor((area.right-area.left-width)/2);
    const top = area.top + Math.floor((area.bottom-area.top-height)/2);
    view.gifCrop.enabled = true; view.gifCrop.locked = false;
    view.gifCrop.format = "";
    view.gifCrop.area = {left,top,right:left+width,bottom:top+height};
    liveInsetBounds(); syncEdgeButtons(); save(); redraw();
    status.textContent = "Рамка 16/9: " + width + " × " + height + " · 1/1. Перетащите её внутри, чтобы выбрать участок.";
  });
  function canHideLiveFrames() {
    return view.gifCrop.enabled && !liveRecorder?.active;
  }
  function hideLiveFrames() {
    if (!canHideLiveFrames()) return false;
    view.gifCrop.enabled = false; liveInsetEnabled = false; liveCropSelected = 1;
    byId("romb-live-inset").setAttribute("aria-pressed", "false");
    liveRecorder?.dismiss(); syncEdgeButtons(); save(); redraw();
    return true;
  }
  byId("romb-live-hide")?.addEventListener("click", hideLiveFrames);
  function startExactRecording(lossless = false) {
    if (liveRecorder?.active) return;
    const first = byId("romb-exact-first"), last = byId("romb-exact-last");
    const range = [first.valueAsNumber, last.valueAsNumber];
    if (!range.every(value => Number.isSafeInteger(value) && value >= 0) || range[0] > range[1]) {
      const status = byId("romb-live-status"); status.hidden = false;
      status.textContent = "Укажите целые кадры от 0; конец должен быть не раньше начала.";
      return;
    }
    const inset = liveInsetBounds();
    toggleRecording(false, true, {range, inset:inset ? {...inset} : null, lossless});
  }
  byId("romb-record-exact")?.addEventListener("click", () => startExactRecording());
  byId("romb-record-lossless")?.addEventListener("click", () => startExactRecording(true));
  window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (hideLiveFrames()) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  byId("romb-live-inset")?.addEventListener("click", event => {
    liveInsetEnabled = !liveInsetEnabled;
    event.currentTarget.setAttribute("aria-pressed", String(liveInsetEnabled));
    if (liveInsetEnabled) {
      view.gifCrop.enabled = true;
      view.gifCrop.locked = false;
      liveInsetBounds();
    } else liveCropSelected = 1;
    syncEdgeButtons();
    redraw();
  });
  window.addEventListener("keydown", event => {
    if (presetGallery?.active || !liveRecorder?.active || event.target === canvas || event.ctrlKey || event.altKey || event.metaKey ||
        event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=true]")) return;
    const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    if (!dx && !dy) return;
    event.preventDefault();
    event.stopPropagation();
    const area = gifCropArea(view,canvas);
    if (fixedVideoFormat()) {
      view.gifCrop.area = {left:area.left-dx,top:area.top-dy,right:area.right-dx,bottom:area.bottom-dy};
      view.x -= dx; view.y -= dy;
    } else view.gifCrop.area = adjustGifCrop(area, dx, dy, gifCropLimits(view), null);
    liveCropSelected = 1;
    save();
    redraw();
  }, true);
  gifCycleButton.addEventListener("click", () => {
    gifFullCycle = !gifFullCycle;
    syncGifControls();
    syncMirrors();
    save();
  });
  gifSliders.forEach((slider, index) => {
    const number = gifNumbers[index];
    slider.addEventListener("input", () => updateGifEndpoint(index, slider));
    slider.addEventListener("change", save);
    number.addEventListener("change", () => {
      updateGifEndpoint(index, number);
      save();
    });
  });
  frameSlider.addEventListener("input", () => {
    const target = frameSlider.valueAsNumber;
    if (fieldWave?.values) return fieldWave.seek(target);
    if (draftTwo && target === 0 && sequenceSearch) {
      if (erasureOrigin) discardCheckpointsFrom(erasureOrigin.at);
      sequenceSearch.resetErasures(0);
      configureCycle();
    }
    seek(target);
    if (hubScene) syncFrameSlider();
  });
  for (const [key, button] of Object.entries(edgeButtons)) {
    if (!button) continue;
    button.addEventListener("click", event => {
      options[key] = !optionEnabled(key);
      if (key === "counterStep") {
        save();
        rebuildForParameters();
        return;
      }
      if (key === "wrap") {
        if (seekTarget !== null) stop();
        changeRoute(options.wrap);
      }
      if (key === "reverseAtContact") {
        if (seekTarget !== null) stop();
        changeMotion(reversalChanges, options.reverseAtContact);
      }
      if (key === "bounceAtContact") {
        if (seekTarget !== null) stop();
        changeMotion(bounceChanges, options.bounceAtContact);
      }
      if (key === "bounceInsideAtContact") {
        if (seekTarget !== null) stop();
        changeMotion(insideBounceChanges, options.bounceInsideAtContact);
      }
      if (key === "joinLeft" || key === "joinRight") updateViewBounds();
      if (key === "markRepeats" || key === "patternTransitions") patternMarks = null;
      syncEdgeButtons();
      if (["bounceAtContact", "bounceInsideAtContact"].includes(key)) {
        if (event.detail > 0 && button.getAttribute("aria-pressed") === "false") button.dataset.pointerOff = "";
        else delete button.dataset.pointerOff;
      }
      save();
      redraw();
    });
    if (["bounceAtContact", "bounceInsideAtContact"].includes(key)) {
      for (const type of ["pointerleave", "pointercancel", "keydown"]) button.addEventListener(type, () => { delete button.dataset.pointerOff; });
    }
  }
  if (patternArea) bindNativePickerPause(patternArea);
  bindNativePickerPause(combineMode);
  function applyColorPreset(id) {
    const preset=colorPresets.find(item=>item.id===id);
    if(!preset) return;
    const settings=preset.settings;
    for(const [key,value] of Object.entries(settings)) {
      if(key !== "singleMiddleRow" && Object.hasOwn(options,key) && typeof value==="boolean") options[key]=value;
    }
    beforeSymmetry = null;
    const previousArea = patternArea.value;
    patternArea.value=settings.patternArea;
    patternThirdMode=settings.patternThirdMode;patternFourthMode=settings.patternFourthMode;
    for(const [inputs,tones] of [[patternColors,settings.patternPalette],[bitPalette,settings.bitPalette],
      [transitionPalette,settings.transitionPalette],[diagonalPalette,settings.diagonalPalette],[contourPalette,settings.contourPalette]]) {
      inputs.forEach((input,index)=>{input.value=tones[index];});
    }
    patternAxisColor.value=settings.patternAxisColor;patternFourthColor.value=settings.patternFourthColor;
    adjacentFillColor.value=settings.adjacentFillColor;
    showBitContours=settings.showBitContours;showCellContours=settings.showCellContours;
    showContourFill=settings.showContourFill;showDiagonalFill=settings.showDiagonalFill;
    cellContourBits=settings.cellContourBits;contourFillBits=settings.contourFillBits;
    contourFillColors=settings.contourFillColors;contourFillOnly=settings.contourFillOnly;
    patternSkipRows=settings.patternSkipRows;patternSkipRowsInput.value=patternSkipRows;
    transitionLevels=settings.transitionLevels;transitionLevelsInput.value=transitionLevels;
    areaFillThreshold=settings.areaFillThreshold;areaFillMin.value=areaFillThreshold;
    areaFillPalette.value=settings.areaFillPalette;
    patternPainter=patternMarks=null;clearAreaFillHistory();colorKey=null;
    if (options.apexPaint && previousArea !== patternArea.value) refreshApexPaint();
    else if (fieldWave?.values && options.largeAreaFill) fieldWave.rebuild();
    syncBitColors();applyPatternSettings();
  }
  colorPreset.addEventListener("change",()=>applyColorPreset(colorPreset.value));

  function applyPatternSettings() {
    patternMarks = null;
    syncEdgeButtons();
    save();
    redraw();
  }
  function togglePatternMode(count) {
    const current = patternFourthMode ? 4 : patternThirdMode ? 3 : 2;
    options.patternColors = !options.patternColors || current !== count;
    patternThirdMode = options.patternColors && count >= 3;
    patternFourthMode = options.patternColors && count === 4;
    applyPatternSettings();
  }
  axisSearchButton.addEventListener("click",()=>{
    options.searchAxes=!options.searchAxes;
    if(options.searchAxes) options.patternColors=true;
    applyPatternSettings();
  });
  axisSearchMinimum.addEventListener("change",()=>{
    const value=axisSearchMinimum.valueAsNumber;
    if(Number.isSafeInteger(value)) axisSearch.minimum=clamp(value,2,16384);
    applyPatternSettings();
  });
  for(const button of axisSearchFilters) button.addEventListener("click",()=>{
    axisSearch[button.dataset.axisSearchFilter]^=Number(button.dataset.axisSearchBit);
    applyPatternSettings();
  });
  function selectPhaseLayout(kind) {
    const selected=options.cornerRhombs ? "rhombs" : options.cornerGrid ? "grid" :
      options.cornerTipsDown && fixedTriangleCornerPhases() ? "corners-down" : "corners";
    options.cornerPhases=!options.cornerPhases || selected!==kind;
    options.cornerGrid=kind==="grid";
    options.cornerGridMirrorBottom=false;
    options.cornerGridBottomFirst=false;
    options.cornerRhombs=kind==="rhombs";
    options.cornerTipsDown=kind==="corners-down";
    syncEdgeButtons();save();redraw();
  }
  cornerPhasesButton.addEventListener("click",()=>selectPhaseLayout("corners"));
  cornerTipsDownButton?.addEventListener("click",()=>selectPhaseLayout("corners-down"));
  phaseGridButton.addEventListener("click",()=>selectPhaseLayout("grid"));
  function selectRhombBlend(mode) {
    if(options.cornerPhases && options.cornerRhombs && options.cornerRhombBlend===mode) {
      options.cornerPhases=false;
      options.cornerRhombs=false;
    }
    else { options.cornerPhases=true; options.cornerGrid=false; options.cornerGridMirrorBottom=false; options.cornerGridBottomFirst=false; options.cornerRhombs=true; options.cornerTipsDown=false; options.cornerRhombBlend=mode; }
    syncEdgeButtons();save();redraw();
  }
  phaseRhombsButton?.addEventListener("click",()=>selectRhombBlend("off"));
  for(const button of phaseRhombBlendButtons) button.addEventListener("click",()=>selectRhombBlend(button.dataset.rombPhaseBlend));
  adjacentFillButton.addEventListener("click", () => {
    options.adjacentFill = !options.adjacentFill;
    applyPatternSettings();
  });
  patternBasicButton.addEventListener("click", () => togglePatternMode(2));
  patternThirdButton.addEventListener("click", () => togglePatternMode(3));
  patternFourthButton.addEventListener("click", () => togglePatternMode(4));
  function replayApexPaint() {
    const target = seekTarget ?? frame;
    field.val.fill(-1);
    checkpoints.clear();
    initializeRun();
    updateCheckpointBudget();
    configureCycle();
    seek(target, 0);
  }

  function seedWaveApex(source, firstCell, inherit = false) {
    if (!options.apexPaint || firstCell >= source.val.length) return null;
    if (inherit && apexWave?.length) {
      const lanes = [];
      for (const wave of apexWave) {
        const cells = new Set(), front = new Set();
        for (const index of wave.cells) {
          if (source.val[index] !== wave.bit) continue;
          cells.add(index);
          if (wave.front.has(index)) front.add(index);
        }
        if (cells.size) lanes.push({...wave, cells, front});
      }
      if (lanes.length) return lanes;
    }
    const seed = new Set([firstCell]);
    return [{bit:source.val[firstCell], color:0, cells:seed, front:seed}];
  }

  function refreshApexPaint() {
    if (fieldWave?.source) {
      replayApexAfterWave = true;
      fieldWave.rebuild({apexSeed:"first"});
    } else if (options.apexPaint) {
      replayApexPaint();
    } else {
      apexWave = null;
      checkpoints.clear();
      configureCycle();
      updateCheckpointBudget();
    }
  }

  function toggleApexPaint(previous) {
    const active = options.apexPaint && options.apexPaintPrevious === previous;
    options.triangleLevels = false;
    options.apexPaint = !active;
    options.apexPaintPrevious = !active && previous;
    refreshApexPaint();
    applyPatternSettings();
  }
  apexPaintButton?.addEventListener("click", () => toggleApexPaint(false));
  previousApexPaintButton?.addEventListener("click", () => toggleApexPaint(true));
  triangleLevelsButton?.addEventListener("click", () => {
    options.triangleLevels = !options.triangleLevels;
    if (options.apexPaint) {
      options.apexPaint = options.apexPaintPrevious = false;
      refreshApexPaint();
    }
    applyPatternSettings();
  });
  symmetryButton?.addEventListener("click", () => {
    if (options.patternColors && patternArea.value === "patterns") {
      patternArea.value = beforeSymmetry?.area ?? "sides";
      options.patternColors = beforeSymmetry?.enabled ?? false;
      if (beforeSymmetry?.mask === 0 && patternAxisMask === null) patternAxisMask = 0;
      beforeSymmetry = null;
    } else {
      beforeSymmetry = {area:patternArea.value, enabled:options.patternColors, mask:patternAxisMask};
      patternArea.value = "patterns";
      options.patternColors = true;
      if (patternAxisMask === 0 && !options.searchAxes) patternAxisMask = null;
    }
    if (options.apexPaint) refreshApexPaint();
    applyPatternSettings();
  });
  patternArea?.addEventListener("change", () => {
    beforeSymmetry = null;
    if (options.apexPaint) refreshApexPaint();
    applyPatternSettings();
  });
  for (const {key, button} of sideGapDirections) {
    button?.addEventListener("click", () => {
      options[key] = !options[key];
      sideGapPainter?.clear();
      byId("romb-empty-fill-status").hidden = true;
      syncEdgeButtons(); save(); redraw();
    });
  }
  for (const {key, button, painter, opposite} of emptyFills) {
    button?.addEventListener("click", () => {
      options[key] = !options[key];
      if (opposite) options[opposite] = false;
      painter?.clear();
      byId("romb-empty-fill-status").hidden = true;
      syncEdgeButtons(); save(); redraw();
    });
  }
  holeCountButton?.addEventListener("click", () => {
    options.colorHoleCounts = !options.colorHoleCounts;
    if (!options.colorHoleCounts) setHoleColorFocus(null);
    holeCountPainter?.clear();
    holeCountStatus.hidden = true;
    syncEdgeButtons(); save(); redraw();
  });
  holeCountInput?.addEventListener("change", () => {
    if (validHoleCount(holeCountInput.valueAsNumber)) holeCountLimit = holeCountInput.valueAsNumber;
    holeCountInput.value = holeCountLimit;
    setHoleColorFocus(null);
    syncEdgeButtons(); save(); redraw();
  });
  holeCountPalette?.addEventListener("change", () => {
    setHoleColorFocus(null);
    syncEdgeButtons(); save(); redraw();
  });
  holeCountShiftButton?.addEventListener("click", () => {
    holeCountShift = (holeCountShift + 1) % holePaletteSize();
    setHoleColorFocus(null);
    syncEdgeButtons(); save(); redraw();
  });
  areaFillButton?.addEventListener("click", () => {
    options.largeAreaFill = !options.largeAreaFill;
    clearAreaFillHistory();
    if (fieldWave?.values) fieldWave.rebuild();
    byId("romb-area-fill-status").hidden = true;
    syncEdgeButtons(); save(); redraw();
  });
  areaFillMin?.addEventListener("change", () => {
    if (Number.isSafeInteger(areaFillMin.valueAsNumber) && areaFillMin.valueAsNumber >= 0) areaFillThreshold = areaFillMin.valueAsNumber;
    areaFillMin.value = areaFillThreshold;
    if (fieldWave?.values && options.largeAreaFill) fieldWave.rebuild();
    syncEdgeButtons(); save(); redraw();
  });
  areaFillPalette?.addEventListener("change", () => {
    if (fieldWave?.values && options.largeAreaFill) fieldWave.rebuild();
    syncEdgeButtons(); save(); redraw();
  });
  transitionLevelsInput?.addEventListener("change", () => {
    const value = transitionLevelsInput.valueAsNumber;
    if (Number.isFinite(value)) transitionLevels = clamp(Math.round(value), 0, maxFrame);
    transitionLevelsInput.value = transitionLevels;
    applyPatternSettings();
  });
  patternExcludeTopButton?.addEventListener("click", () => {
    options.patternExcludeTop = !options.patternExcludeTop;
    applyPatternSettings();
  });
  for (const button of patternAxisButtons) button.addEventListener("click", () => {
    const flag = Number(button.dataset.rombColorAxis);
    if (!options.patternColors) {
      patternAxisMask = flag;
      options.patternColors = true;
    } else {
      const enabled = patternAxisMask ?? rowAxisGeometry(fieldWave?.source ?? field).primary?.kind ?? 2;
      patternAxisMask = enabled ^ flag;
    }
    applyPatternSettings();
  });
  patternSideColumnsButton?.addEventListener("click", () => {
    options.patternSideColumns = !options.patternSideColumns;
    patternPainter = null;
    applyPatternSettings();
  });
  patternSkipRowsInput?.addEventListener("change", () => {
    const value = patternSkipRowsInput.valueAsNumber;
    if (Number.isFinite(value)) patternSkipRows = clamp(Math.round(value), 1, maxFrame);
    patternSkipRowsInput.value = patternSkipRows;
    applyPatternSettings();
  });
  for (const input of [...repeatPalette, ...patternColors, ...transitionPalette, patternAxisColor, patternFourthColor, adjacentFillColor, ...apexPaintColors].filter(Boolean)) {
    input.addEventListener("change", () => {
      syncEdgeButtons();
      save();
      redraw();
    });
  }
  if (widthMinusOneButton) {
    widthMinusOneButton.hidden = false;
    widthMinusOneButton.addEventListener("click", () => chooseFieldDimension("x", width.value, fractions.x, !widthSubtractOne));
  }
  for (const [axis, select] of Object.entries(fieldSizeSelects)) {
    select?.addEventListener("change", () => {
      const value = select.value;
      select.value = appliedSizes[axis];
      chooseFieldDimension(axis, value);
    });
  }
  for (const select of [size, horizontalMotion, verticalMotion, jointRoute, halves.x, halves.y].filter(Boolean)) {
    select.addEventListener("change", () => {
      if (builder?.active && (select===horizontalMotion || select===verticalMotion || select===jointRoute)) {
        builder.pickRoute(select.value,select===horizontalMotion ? "x" : select===verticalMotion ? "y" : null);
      }
      if (horizontalMotion?.value !== "off") rememberedModes.x = horizontalMode();
      if (verticalMotion.value !== "off") rememberedModes.y = verticalMotion.value;
      save();
      rebuildForParameters();
    });
  }
  for (const key of ["x", "y"]) for (const button of halfButtons[key]) {
    button.addEventListener("click", () => {
      const select = halves[key];
      if (select.disabled || select.value === button.value) return;
      pauseForPicker();
      select.value = button.value;
      select.dispatchEvent(new Event("change", {bubbles: true}));
    });
  }
  for (const [key, select, id] of [["x", horizontalMotion, "romb-horizontal-enabled"], ["y", verticalMotion, "romb-vertical-enabled"]]) {
    byId(id)?.addEventListener("click", () => {
      if (select.value === "off") select.value = rememberedModes[key];
      else {
        rememberedModes[key] = select.value;
        select.value = "off";
      }
      save();
      rebuildForParameters();
    });
  }
  verticalWrapButton?.addEventListener("click", () => {
    options.wrapY = !currentWrapY();
    if (seekTarget !== null) stop();
    changeMotion(verticalRouteChanges, options.wrapY);
    syncEdgeButtons();
    save();
    redraw();
  });
  mountStepEditor(stepSize, stepMinus, stepPlus);
  stepSize.addEventListener("input", () => {
    syncStepArrows();
    syncGifCount();
    syncMirrors();
  });
  stepSize.addEventListener("change", () => {
    const value = String(stepCount());
    if (stepSize.value !== value) stepSize.value = value;
    syncStepArrows();
    syncGifCount();
    syncMirrors();
    save();
  });
  speed.addEventListener("input", () => {
    updateSpeed();
    syncGifCount();
    syncMirrors();
    if (playing && !pending) nextBatchAt = performance.now() + delay;
  });
  speed.addEventListener("change", save);
  // The old maximum has its own landing; the final zone snaps to unlimited.
  // Numeric values and native keyboard increments remain 0…117.
  let speedPointer = null, speedGrip = null, speedLimit = 117;
  // A new drag starting at the display refresh rate unlocks the last stop.
  // The limit is fixed for the whole gesture, including pointerup.
  const moveSpeedPointer = event => {
    const rect = speed.getBoundingClientRect();
    if (!rect.width) return;
    const x = (event.clientX - rect.left) * speed.clientWidth / rect.width;
    const travel = speed.clientWidth - hubSliderThumbWidth;
    // Keep the initial value under any part of the pointer. Very narrow mobile
    // tracks still allow a full sweep with a relative horizontal gesture.
    const position = clamp(speedGrip
      ? speedGrip.start + (x - speedGrip.x) / Math.max(90, travel)
      : (x - hubSliderThumbHalf) / Math.max(1, travel), 0, 1);
    const value = position >= 0.96 ? speedLimit : Math.round(Math.min(1, position / 0.92) * 116);
    if (speed.valueAsNumber === value) return;
    speed.value = String(value);
    speed.dispatchEvent(new Event("input", {bubbles:true}));
  };
  function startSpeedDrag(event) {
    if (Number(speed.max) !== 117 || event.button !== 0 || speed.disabled || speedPointer!==null) return;
    event.preventDefault();
    speedLimit = draftTwo && mainTab && speed.valueAsNumber < 116 ? 116 : 117;
    const atScreen = draftTwo && mainTab && speed.valueAsNumber === 116;
    if (event.currentTarget === speedValue || (atScreen &&
        event.clientX >= speed.getBoundingClientRect().right - hubSliderThumbWidth)) {
      const rect=speed.getBoundingClientRect();
      if (!rect.width) return;
      speedGrip={x:(event.clientX-rect.left)*speed.clientWidth/rect.width,
        start:speed.valueAsNumber===117 ? 1 : .92*speed.valueAsNumber/116};
    }
    speedPointer = event.pointerId;
    speed.focus({preventScroll:true});
    speed.setPointerCapture(event.pointerId);
    moveSpeedPointer(event);
  }
  speed.addEventListener("pointerdown",startSpeedDrag);
  if (draftTwo && mainTab) speedValue.addEventListener("pointerdown",startSpeedDrag);
  speed.addEventListener("pointermove", event => {
    if (event.pointerId === speedPointer) moveSpeedPointer(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) speed.addEventListener(type, event => {
    if (event.pointerId !== speedPointer) return;
    if (type === "pointerup") moveSpeedPointer(event);
    speedPointer = speedGrip = null;
    if (speed.hasPointerCapture(event.pointerId)) speed.releasePointerCapture(event.pointerId);
    speed.dispatchEvent(new Event("change", {bubbles:true}));
  });
  if (Number(speed.max) === 117) speed.style.touchAction = "var(--romb-touch-drag, none)";
  for (const control of [combineMode, flipSecond]) control.addEventListener("change", () => {
    save();
    redraw();
  });

  let sharedScene, reloadRowPin;
  if (assemblyFormat) {
    byId("romb-video-presets")?.remove();
    mountAssembly();
    return;
  }

  if (!hubFour && !hubTriangleFeed && !assemblyFormat) sequenceSearch = window.MayatnikRhombSequenceSearch?.mount(root, {
    showJournal: draftTwo && mainTab,
    waveContext: waveSearchContext,
    pauseWave() { fieldWave?.pause(); },
    showWaveJournal() { if (zen) leaveZen?.(); },
    goWave: restoreWaveSearchScene,
    focusWave(index, cells, phase, factor = 2) {
      fieldWave?.pause();
      const item = waveFieldLayout().items[index];
      if (!item || !cells.length) return;
      const {source} = item.block, middle = cells[Math.floor(cells.length / 2)];
      const placement = waveSourcePlacement(item) ?? item;
      const c = middle % source.W + .5 - fieldColumns(source.W).origin;
      const r = Math.floor(middle / source.W) + .5 - fieldRowOrigin(source.H);
      if (phase && multiplePhaseView()) {
        focusSampledHit(c, r, phase, factor, index);
        return;
      }
      const projectedColumn = options.square ? (c + r) * Math.SQRT1_2 : c;
      view.x = placement.left - placement.bounds.left + foldedWaveColumn(placement.part, projectedColumn);
      view.y = placement.top - placement.bounds.top + (options.square ? (r - c) * Math.SQRT1_2 : r);
      view.scale = limitPixelScale(Math.max(view.scale || 0, 4), view);
      const bounds = projectedBounds();
      if (layoutFieldHeight(bounds) !== null) {
        const top = scrollY + fieldBoard.getBoundingClientRect().top;
        window.scrollTo({top:Math.max(0, top + view.y * view.scale / (devicePixelRatio || 1) - innerHeight / 2), behavior:"instant"});
      }
      redraw();
    },
    erasureWaveChanged: invalidateWavePaint,
    undoWaveErasures() { fieldWave?.rebuild(); },
    currentFrame: () => frame,
    phaseOrigin: () => fieldWave?.values ? null : phaseSearchScope(field, false, halfPhaseLayout === "free" ? freeHalfPhases?.capture() : null),
    pause: stop,
    erasureModeChanged: configureCycle,
    clearErasureOrigin() { erasureOrigin = null; },
    erasureChanged(at, first) {
      discardCheckpointsFrom(at);
      if (first) erasureOrigin = {at, ...captureMotionState(), apexWave, bits:field.val.slice(), width:field.W, height:field.H};
      patternMarks = null;
      patternPainter = null;
      constructionWidthCache = null;
      clearAreaFillHistory();
      holeCountPainter?.clear();
      for (const {painter} of emptyFills) painter?.clear();
      invalidateContourRegions();
    },
    undoErasures() {
      const origin = erasureOrigin;
      erasureOrigin = null;
      if (!origin) return;
      discardCheckpointsFrom(origin.at);
      if (frame < origin.at) return;
      const target = frame;
      clearAreaFillHistory();
      patternPainter = null;
      constructionWidthCache = null;
      restoreCheckpoint(origin.at, origin);
      seek(target, 0);
      finishStepBeforePainting = pending !== 0;
    },
    change(persist = true) {
      if (persist) save();
      else statisticsPaintRevision++;
      redraw();
    },
    go(at, lap) { seek(at, lap); },
    focus(cells, phase, factor = 2) {
      stop();
      const middle = cells[Math.floor(cells.length / 2)];
      const c = middle % field.W + 0.5 - fieldColumns().origin;
      const r = Math.floor(middle / field.W) + 0.5 - fieldRowOrigin();
      if (phase && multiplePhaseView()) {
        focusSampledHit(c, r, phase, factor);
        return;
      }
      view.x = options.square ? (c + r) * Math.SQRT1_2 : c;
      view.y = options.square ? (r - c) * Math.SQRT1_2 : r;
      view.scale = limitPixelScale(Math.max(view.scale || 0, 4), view);
      const bounds = projectedBounds();
      if (!liveFixedStudy() && layoutFieldHeight(bounds) !== null) {
        const top = scrollY + fieldBoard.getBoundingClientRect().top + fieldTopScrollSpace;
        window.scrollTo({top:Math.max(0, top + (view.y - bounds.top) * view.scale / (devicePixelRatio || 1) - innerHeight / 2), behavior:"instant"});
      }
      save(); redraw();
    }
  });

  videoPresetDefaults = JSON.parse(JSON.stringify(currentSettings()));
  mountVideoPresets();

  if (hubFour) {
    document.documentElement.classList.add("romb-hub-four");
    if (window.parent !== window) document.documentElement.classList.add("romb-hub-four-embedded");
    const transport = byId("romb-hub-transport");
    byId("romb-controls").append(speed.closest(".romb-setting"));
    const resetButton = byId("romb-reset");
    resetButton.className = "gz-hx";
    byId("romb-hub-play-forward").before(resetButton);
    transport.prepend(frameControl);
    transport.append(frameLabel);
    transport.hidden = false;
    stepSize.setAttribute("aria-label", "Кадров за шаг");
    for (const [direction, button] of hubPlayButtons) {
      button.addEventListener("click", () => toggleHubPlayback(direction));
    }
    frameSlider.setAttribute("aria-describedby", "romb-frame");
    size.value = "1024";
    width.value = "2";
    try { stepSize.value = localStorage.getItem(hubStepKey) ?? "1"; } catch { /* Optional preferences. */ }
    stepSize.value = stepCount();
    options.wrap = true;
    combinedView.open = true;
    combinedView.hidden = false;
    hubRenderer = window.MayatnikRhombFour.create(combinedCanvas, byId("romb-vertical"), 2047, 1024);
    combinedCanvas.addEventListener("dblclick", togglePlay);
    window.addEventListener("message", event => {
      if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== "zerk-hub-four") return;
      const active = event.data.active === true;
      hubAxes = event.data.axes === true;
      hubVertical = event.data.vertical === true;
      if (active !== hubActive) {
        hubActive = active;
        if (!active) stop();
        else if (!playing) togglePlay();
      }
      redraw();
    });
    window.addEventListener("keydown", event => {
      if (event.key === "Escape") window.parent.postMessage({type: "zerk-hub-four-close"}, location.origin === "null" ? "*" : location.origin);
    });
  } else if (inline) {
    restore(window.openai?.widgetState?.modelContent);
    window.addEventListener("openai:set_globals", event => {
      const before = motionKey();
      const previous = {...options};
      restore(event.detail?.globals?.widgetState?.modelContent);
      if (before !== motionKey() ||
          previous.counterStep !== options.counterStep || previous.buildMode !== options.buildMode) reset();
      else {
        if (previous.wrap !== options.wrap) {
          if (seekTarget !== null) stop();
          changeRoute(options.wrap);
        }
        if (previous.wrapY !== options.wrapY) {
          if (seekTarget !== null) stop();
          changeMotion(verticalRouteChanges, options.wrapY);
        }
        if (previous.reverseAtContact !== options.reverseAtContact) {
          if (seekTarget !== null) stop();
          changeMotion(reversalChanges, options.reverseAtContact);
        }
        if (previous.bounceAtContact !== options.bounceAtContact) {
          if (seekTarget !== null) stop();
          changeMotion(bounceChanges, options.bounceAtContact);
        }
        if (previous.bounceInsideAtContact !== options.bounceInsideAtContact) {
          if (seekTarget !== null) stop();
          changeMotion(insideBounceChanges, options.bounceInsideAtContact);
        }
        if (previous.joinLeft !== options.joinLeft || previous.joinRight !== options.joinRight) updateViewBounds();
        syncEdgeButtons();
        redraw();
      }
    });
  } else {
    const reloadScene = mainTab ? readReloadScene() : null;
    if (reloadScene) {
      sharedScene = reloadScene;
      restore(sharedScene.settings);
    } else sharedScene = loadShareScene();
    if (!sharedScene && !variantPane) {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey)) ??
          {rows: Number(localStorage.getItem("zerk_mayatnik_rhomb_depth")) * 2};
        restore({...saved, lowerPairXor: saved.lowerPairXor ?? (pairwiseLowerByDefault || saved.zeroBottomTip === true)});
      } catch { /* Use default preferences. */ }
    }
    window.addEventListener("hashchange", () => {
      const scene = loadShareScene();
      if (scene) reset(scene);
    });
  }

  function setHubFieldBackground(enabled) {
    fieldBoard.classList.toggle("romb-field-without-background", !enabled);
    byId("romb-hub-field-background").setAttribute("aria-pressed", String(enabled));
  }

  function configureTriangleFeed() {
    size.value = String(2 * trianglePair.height);
    width.value = trianglePairLength;
    options.triangleOnly = true; options.triangleSide = "both"; options.fractalUpper = options.fractalLower = false; options.fractalDownMode = "off";
    options.square = false; options.vertexRoute = "ordinary";
    options.joinLeft = options.joinRight = false;
    horizontalMotion.value = "pendulum"; verticalMotion.value = "off";
  }

  function mountRhombTransport() {
    frameControl.classList.add("romb-shared-transport");
    const speedTrack = speed.parentElement;
    speedTrack.classList.remove("gz-hx");
    if (draftTwo && mainTab) speedValue.replaceChildren();
    speedTrack.append(speedValue);
    speedValue.classList.add("romb-slider-value");
    const speedProgress = document.createElement("span");
    speedProgress.className = "romb-speed-progress";
    speedProgress.setAttribute("aria-hidden", "true");
    speed.before(speedProgress);
    speedDecoration = mountSliderOutline(speed);
    function updateSpeedHover(event) {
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
    frameDecoration = mountSliderOutline(frameSlider);
    mountLibraryMarkerJump(frameTrack);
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
    for (const button of [play, byId("romb-reset")]) {
      button.classList.remove("gz-half", "gz-h0", "gz-h1");
      button.classList.add("romb-transport-diamond");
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
        button.addEventListener("click", () => {
          if (fieldWave?.values) fieldWave.stepRow(direction);
          else source.click();
        });
        playStepButtons.push([direction, button, source]);
        playSteps.append(button);
      }
      playCell.append(playSteps);
      if (mainTab) {
        plainPhaseButton = document.createElement("button");
        plainPhaseButton.type = "button";
        plainPhaseButton.className = "romb-transport-diamond romb-plain-phase";
        plainPhaseButton.hidden = true;
        plainPhaseButton.setAttribute("aria-controls", canvas.id);
        plainPhaseButton.addEventListener("click", () => {
          const factor = plainPhaseFactor(selectedFieldScale(projectedBounds()));
          if (!factor) return;
          const index = plainPhaseIndices.get(factor) ?? 0;
          plainPhaseIndices.set(factor, (index + 1) % (factor * factor));
          syncPlainPhaseButton(factor);
          save();
          redraw();
        });
        playCell.append(plainPhaseButton);
      }
    }
    const scrubber = frameSlider.closest(".romb-frame-scrubber");
    scrubber.prepend(backButton); scrubber.append(stepButton);
    for (const button of [backButton, stepButton]) button.classList.add("romb-transport-diamond");
    stepMinus.textContent = ""; stepPlus.textContent = "";
    for (const button of [play, byId("romb-reset"), backButton, stepButton]) {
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
    byId("romb-reset").setAttribute("aria-label", "Сброс");
    byId("romb-reset").title = "Сброс";
    const loopButton = document.createElement("button");
    loopButton.type = "button";
    loopButton.id = "romb-adjacent-loop";
    loopButton.className = "romb-transport-diamond";
    loopButton.innerHTML = '<span aria-hidden="true"></span>';
    loopButton.addEventListener("click", () => {
      if (fieldWave?.values) {
        fieldWave.adjacent(true, 1);
        if (fieldWave.playbackState().running) revealPlaybackGroups();
        return;
      }
      if (fieldResize) return;
      if (adjacentLoop) { stop(); announcePosition(); redraw(); return; }
      if (!canAdvanceFrames()) return;
      resumeHubScene = false;
      stop();
      rememberAdjacentFrame();
      const current = frame + (cycle?.period ? cycle.lap * cycle.period : 0);
      const lower = frame === maxFrame ? Math.max(0, current - 1) : current;
      adjacentLoop = {lower, next:current === lower ? lower + 1 : lower};
      playDirection = 1; setPlaying(true); nextBatchAt = 0;
      syncTransport(); schedule();
    });
    const manualButton = document.createElement("button");
    manualButton.type = "button";
    manualButton.id = "romb-adjacent-manual";
    manualButton.className = "romb-transport-diamond";
    manualButton.title = "Переключать два кадра вручную с выбранным шагом";
    manualButton.setAttribute("aria-label", manualButton.title);
    manualButton.innerHTML = '<span aria-hidden="true"></span>';
    function stepAdjacent() {
      if (fieldWave?.values) return fieldWave.adjacent(false, stepCount());
      if (fieldResize || !canAdvanceFrames() || deferStepForSearch(stepAdjacent)) return;
      resumeHubScene = false;
      rememberAdjacentFrame();
      const period = cycle?.period || 0;
      const position = (seekTarget ?? frame) + (period ? cycle.lap * period : 0);
      const count = stepCount();
      const nextFrame = base => period ? base + count : Math.min(base + count, maxFrame);
      const previousBase = manualAdjacentBase ?? (count === 1 ? adjacentLoop?.lower : undefined);
      const samePair = previousBase !== undefined && (position === previousBase || position === nextFrame(previousBase));
      const atEnd = !period && position === maxFrame;
      const start = atEnd ? Math.max(0, position - count) : position;
      const base = samePair ? previousBase : start;
      const target = position === base ? nextFrame(base) : base;
      const lap = period ? Math.max(0, Math.floor((target - cycle.start) / period)) : 0;
      seek(target - period * lap, lap);
      manualAdjacentBase = base;
    }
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
    return {transport, playCell, loopMenu, footerSpeed};
  }

  function bindHoverShortcut(trigger, cluster, position, keepOpen) {
    let closeTimer;
    function open() {
      clearTimeout(closeTimer);
      cluster.hidden = false;
      position();
    }
    function close() {
      clearTimeout(closeTimer);
      if (!keepOpen?.()) cluster.hidden = true;
    }
    function deferClose() {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (!cluster.matches(":hover") && !trigger.matches(":hover, :focus-visible") &&
            !cluster.contains(document.activeElement)) close();
      }, 180);
    }
    for (const control of [trigger, cluster]) {
      control.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") open(); });
      control.addEventListener("pointerleave", deferClose);
      control.addEventListener("focusin", open);
      control.addEventListener("focusout", deferClose);
    }
    trigger.addEventListener("pointerdown", event => { if (event.pointerType === "touch") open(); });
    cluster.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      trigger.focus({preventScroll: true});
      close();
    });
    document.addEventListener("pointerdown", event => {
      if (!cluster.contains(event.target) && !trigger.contains(event.target)) close();
    }, {capture:true});
    window.addEventListener("resize", position);
    return open;
  }

  function mountLibraryShortcuts(menu) {
    const trigger = menu.querySelector(":scope > summary");
    const cluster = byId("romb-library-shortcuts");
    fieldBoard.append(cluster);
    cluster.hidden = false;
    cluster.setAttribute("aria-label", "Ссылка на построение");
    function position() {
      const rect = trigger.getBoundingClientRect();
      const top = rect.height ? rect.top - 48 : parseFloat(cluster.style.top) || 4;
      cluster.style.top = clamp(top, 4, Math.max(4, innerHeight - 48)) + "px";
    }
    new MutationObserver(position).observe(menu, {attributes:true, attributeFilter:["style"]});
    window.addEventListener("resize", position);
    position();
    libraryShareButton.addEventListener("click", createShareLink);
  }

  function mountBitCenterShortcut() {
    const rail = bitDigitsButton.closest(".romb-view-buttons");
    const cluster = byId("romb-bit-mark-shortcuts");
    fieldBoard.append(cluster);
    const position = () => {
      if (cluster.hidden && !showBitCenters) return;
      const rect = bitDigitsButton.getBoundingClientRect(), visible = rail.getBoundingClientRect();
      if (rect.bottom <= visible.top || rect.top >= visible.bottom || !rect.width) {
        cluster.hidden = true;
        return;
      }
      cluster.hidden = false;
      cluster.style.right = document.documentElement.clientWidth - rect.left + 2 + "px";
      cluster.style.top = clamp(rect.top, 0, Math.max(0, innerHeight - rect.height)) + "px";
    };
    openBitMarkShortcuts = bindHoverShortcut(bitDigitsButton, cluster, position, () => showBitCenters);
    if (showBitCenters) openBitMarkShortcuts();
    rail.addEventListener("scroll", position, {passive:true});
    bitDigitsButton.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft") return;
      event.preventDefault();
      event.stopPropagation();
      openBitMarkShortcuts();
      bitCentersButton.focus({preventScroll:true});
    });
    bitCentersButton.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft" && !bitGridButton.hidden) {
        event.preventDefault();
        event.stopPropagation();
        bitGridButton.focus({preventScroll:true});
        return;
      }
      if (event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      bitDigitsButton.focus({preventScroll:true});
    });
    bitGridButton.addEventListener("keydown", event => {
      if (event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      bitCentersButton.focus({preventScroll:true});
    });
  }

  function mountSideMenus() {
    const sideControls = byId("romb-side-controls");
    const library = byId("romb-library-side-panel");
    const linksButton = byId("romb-links-open");
    if (linksButton && window.MayatnikRhombLinkLibrary) {
      linkLibrary = window.MayatnikRhombLinkLibrary.mount({
        trigger:linksButton, readScene:readShareScene, copy:copyShareUrl, limit:shareCodeLimit
      });
      for (const button of [shareButton, statisticsShareButton, libraryShareButton]) {
        if (button) button.title = "Скопировать ссылку, скачать TXT и сохранить ссылку в «Библиотека → Ссылки»";
      }
    }
    const search = byId("romb-search-side-panel");
    const sequence = byId("romb-sequence-controls");
    const recordingGroup = byId("romb-live-controls");
    const exportGroup = byId("romb-gif-controls");
    const videoButtons = [...libraryVideoMode.options].map(option => byId(option.value));
    const exactRange = byId("romb-exact-first").closest(".romb-exact-range");
    const videoModeLabel = libraryVideoMode.closest("label");
    recordingGroup.querySelector(".romb-group-title").after(videoModeLabel, ...videoButtons);
    recordingGroup.setAttribute("aria-label", "Запись видео");
    sequence.querySelector(".romb-group-title").textContent = "Последовательности";
    library.append(recordingGroup, exportGroup, frameLibraryControls);
    search.append(sequence);
    if (!draftTwo) search.append(byId("romb-axis-search-controls"));
    if (libraryShareButton) mountLibraryShortcuts(library.parentElement);

    const presets = draftTwo ? byId("romb-side-presets") : null;
    if (presets && presetGallery) {
      byId("romb-video-presets")?.remove();
      presets.hidden = false;
      presets.addEventListener("click", () => presetGallery.open(presets));
    }
    const menuKey = draftTwo ? "romb-draft-two-side-menu" : "romb-side-menu";
    const modeKey = draftTwo ? "romb-draft-two-library-video-mode" : "romb-library-video-mode";
    const menus = [...sideControls.querySelectorAll("details.romb-side-menu")];
    if (draftTwo) {
      const pinKey = "romb-draft-two-pinned-side-menus";
      let savedPins = [];
      try {
        const saved = JSON.parse(localStorage.getItem(pinKey));
        if (Array.isArray(saved)) savedPins = saved;
      } catch { /* Optional preferences. */ }
      for (const menu of menus) {
        const summary = menu.querySelector(":scope > summary");
        const name = summary.getAttribute("aria-label");
        const menuGroup = menu.getAttribute("name");
        function setPinned(pinned, persist = true) {
          menu.toggleAttribute("data-romb-menu-pinned", pinned);
          // Only unpinned menus belong to the native exclusive details group.
          if (pinned) {
            menu.removeAttribute("name");
            menu.open = true;
          } else {
            menu.open = false;
            menu.setAttribute("name", menuGroup);
          }
          const hint = pinned ? "Закреплено. Нажмите, чтобы закрыть." : "Двойной щелчок закрепляет меню.";
          summary.title = name + " · " + hint;
          summary.setAttribute("aria-description", hint);
          if (!persist) return;
          try {
            const pins = menus.filter(item => item.hasAttribute("data-romb-menu-pinned")).map(item => item.id);
            localStorage.setItem(pinKey, JSON.stringify(pins));
          } catch { /* Optional preferences. */ }
        }
        setPinned(savedPins.includes(menu.id), false);
        summary.setAttribute("aria-keyshortcuts", "Shift+Enter");
        summary.addEventListener("click", event => {
          if (event.detail > 1) {
            event.preventDefault();
          } else if (menu.hasAttribute("data-romb-menu-pinned")) {
            event.preventDefault();
            setPinned(false);
          }
        });
        summary.addEventListener("dblclick", event => {
          event.preventDefault();
          setPinned(true);
        });
        summary.addEventListener("keydown", event => {
          if (!event.shiftKey || event.key !== "Enter") return;
          event.preventDefault();
          if (!event.repeat) setPinned(!menu.hasAttribute("data-romb-menu-pinned"));
        });
      }
    }
    try {
      const menu = menus.find(item => item.id === localStorage.getItem(menuKey));
      if (menu) menu.open = true;
      const mode = localStorage.getItem(modeKey);
      if (videoButtons.some(button => button.id === mode)) libraryVideoMode.value = mode;
    } catch { /* Optional preferences. */ }

    function syncVideoMode() {
      const selected = libraryVideoMode.value;
      for (const button of videoButtons) button.hidden = button.id !== selected;
      exactRange.hidden = selected !== "romb-record-exact" && selected !== "romb-record-lossless";
    }
    libraryVideoMode.addEventListener("change", () => {
      syncVideoMode();
      try { localStorage.setItem(modeKey, libraryVideoMode.value); } catch { /* Optional preferences. */ }
    });
    for (const menu of menus) {
      menu.addEventListener("toggle", () => {
        if (!menu.open) {
          for (const picker of menu.querySelectorAll(".romb-route-picker[open]")) picker.open = false;
        }
        try {
          const openMenu = menus.find(item => item.open && !item.hasAttribute("data-romb-menu-pinned"));
          if (openMenu) localStorage.setItem(menuKey, openMenu.id);
          else localStorage.removeItem(menuKey);
        } catch { /* Optional preferences. */ }
      });
      menu.addEventListener("keydown", event => {
        if (event.key !== "Escape" || event.defaultPrevented || !menu.open || menu.hasAttribute("data-romb-menu-pinned") ||
            event.target.closest("dialog, .romb-route-picker[open]")) return;
        event.preventDefault();
        event.stopPropagation();
        menu.open = false;
        menu.querySelector("summary").focus({preventScroll: true});
      });
    }
    syncVideoMode();
    sideControls.hidden = false;
  }

  function mountDraftTips() {
    const box = document.createElement("div");
    box.id = "romb-draft-tip";
    box.hidden = true;
    box.setAttribute("aria-hidden", "true");
    fieldBoard.append(box);
    let current, timer, placementFrame;

    const players = [byId("romb-hub-watermark"), byId("romb-phase-preview-controls")].filter(Boolean);
    function clearPlayerTitle(element) {
      if (!element.hasAttribute("title")) return;
      if (element.matches("button,input,select") && !element.hasAttribute("aria-label") && element.title)
        element.setAttribute("aria-label", element.title);
      element.removeAttribute("title");
    }
    const playerTitles = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "attributes") clearPlayerTitle(record.target);
        else for (const node of record.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          clearPlayerTitle(node);
          node.querySelectorAll("[title]").forEach(clearPlayerTitle);
        }
      }
    });
    for (const player of players) {
      player.dataset.noTooltips = "";
      player.querySelectorAll("[title]").forEach(clearPlayerTitle);
      playerTitles.observe(player, {subtree:true, childList:true, attributes:true, attributeFilter:["title"]});
    }

    function takeTitle() {
      if (!current?.hasAttribute("title")) return;
      current.dataset.hubTip = current.title;
      current.removeAttribute("title");
      box.textContent = separateHalfPhases && current.hasAttribute("aria-expanded") &&
        [exactZoomButton,reducedZoomButton,plainZoomButton].includes(current)
        ? "Сейчас " + current.querySelector("span").textContent + " · Нажмите для перехода по кругу 1/1 → <1 → − → 1/1"
        : current.dataset.hubTip;
    }

    function dismiss() {
      clearTimeout(timer);
      box.hidden = true;
    }

    function leave() {
      dismiss();
      if (!current) return;
      const title = current.dataset.hubTip;
      if (title != null && !current.hasAttribute("title")) current.title = title;
      delete current.dataset.hubTip;
      current = null;
    }

    function place() {
      if (!current?.isConnected || !current.dataset.hubTip || !current.getClientRects().length ||
          getComputedStyle(current).visibility === "hidden") {
        dismiss();
        return;
      }
      const button = current.getBoundingClientRect();
      const region = current.closest("#romb-scale-mode-cluster, #romb-view-group, .romb-control-group, .romb-side-menu, .hubRombGrid, #romb-hub-brand-anchor");
      const scaleCluster = current.hasAttribute("aria-expanded") && [exactZoomButton, reducedZoomButton, plainZoomButton].includes(current) ? byId("romb-scale-mode-cluster") : null;
      const panel = region?.querySelector(":scope > .romb-side-panel, :scope > .romb-group-panel");
      const rail = current.closest("#romb-view-group, #romb-scale-mode-cluster");
      const rects = [button, ...[region, scaleCluster, panel].filter(element => element?.getClientRects().length)
        .map(element => element.getBoundingClientRect())];
      const left = Math.min(...rects.map(rect => rect.left)), right = Math.max(...rects.map(rect => rect.right));
      const top = Math.min(...rects.map(rect => rect.top)), bottom = Math.max(...rects.map(rect => rect.bottom));
      const sideWidth = Math.floor(Math.max(left, innerWidth - right) - 12);
      box.style.maxWidth = rail && sideWidth >= 80 ? Math.min(240, sideWidth) + "px" : "";
      box.hidden = false;
      const width = box.offsetWidth, height = box.offsetHeight;
      const centeredX = clamp((button.left + button.right - width) / 2, 4, innerWidth - width - 4);
      const centeredY = clamp((button.top + button.bottom - height) / 2, 4, innerHeight - height - 4);
      const sides = [[left - width - 8, centeredY], [right + 8, centeredY]];
      if (button.left < innerWidth / 2) sides.reverse();
      const obstacles = [...root.querySelectorAll(".zgh-head, .romb-view-mode, .romb-side-menu > :is(summary, button), .hubRgCell.full, #romb-play")]
        .filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== "hidden")
        .map(element => element.getBoundingClientRect());
      const fitting = [...sides, [centeredX, bottom + 8], [centeredX, top - height - 8]].filter(([x, y]) =>
        x >= 4 && y >= 4 && x + width <= innerWidth - 4 && y + height <= innerHeight - 4);
      const position = fitting.find(([x, y]) =>
        obstacles.every(rect => x + width <= rect.left || x >= rect.right || y + height <= rect.top || y >= rect.bottom));
      const [x, y] = position ?? fitting[0] ?? [clamp(sides[0][0], 4, Math.max(4, innerWidth - width - 4)), centeredY];
      box.style.left = Math.round(x) + "px";
      box.style.top = Math.round(y) + "px";
    }

    function enter(event, delay) {
      if (players.some(player => player.contains(event.target))) { leave(); return; }
      const control = event.target.closest?.("[title], [data-hub-tip]");
      if (!control) return;
      if (control === current) {
        if (event.type !== "focusin" || !box.hidden) return;
        clearTimeout(timer);
      } else {
        leave();
        current = control;
        takeTitle();
      }
      timer = setTimeout(place, delay);
    }

    function refreshPosition() {
      if (box.hidden || placementFrame) return;
      placementFrame = requestAnimationFrame(() => {
        placementFrame = 0;
        if (!box.hidden) place();
      });
    }

    root.addEventListener("pointerover", event => { if (event.pointerType !== "touch") enter(event, 450); }, true);
    root.addEventListener("focusin", event => {
      // Keep tap targets uncovered on touchscreens, retain keyboard hints.
      if (event.target.closest?.(".phase-editor, .phase-diamonds, #romb-builder-tools, #romb-exact, #romb-plain-zoom, #romb-reduced-zoom, [data-romb-wave-rule]") &&
          !event.target.matches(":focus-visible")) return;
      enter(event, 350);
    });
    for (const type of ["pointerout", "focusout"]) root.addEventListener(type, event => {
      if (current?.contains(event.target) && !current.contains(event.relatedTarget)) leave();
    }, true);
    root.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("scroll", refreshPosition, {capture:true, passive:true});
    window.addEventListener("resize", refreshPosition);
    new MutationObserver(records => {
      if (!current?.hasAttribute("title") || !records.some(record => record.target === current)) return;
      takeTitle();
      if (!box.hidden) place();
    }).observe(root, {subtree:true, attributes:true, attributeFilter:["title"]});
  }

  function mountTogglePointerState() {
    const group = ".romb-paint-group,.romb-palette-group,.romb-strobe-standard,.romb-wave-controls";
    function toggleAt(target) {
      const button = target.closest?.("button[aria-pressed]");
      // A pair can contain numeric fields and colour pickers: only the button owns its state.
      return button?.matches(".gz-hx,.gz-half") && button.closest(group) ? button : null;
    }
    function syncPointer(button) {
      if (button.getAttribute("aria-pressed") === "true") delete button.dataset.pointerOff;
      else if (button.getAttribute("aria-pressed") === "false" && button.matches(":hover")) button.dataset.pointerOff = "";
    }
    root.addEventListener("click", event => {
      const button = toggleAt(event.target);
      if (!button) return;
      // Read after the mode handler and its redraw, including handlers that stop propagation.
      queueMicrotask(() => {
        if (event.detail > 0) syncPointer(button);
        else delete button.dataset.pointerOff;
      });
    }, true);
    root.addEventListener("pointerout", event => {
      const button = toggleAt(event.target);
      if (button && !button.contains(event.relatedTarget)) delete button.dataset.pointerOff;
    }, true);
    for (const type of ["pointercancel", "keydown"]) root.addEventListener(type, event => {
      const button = toggleAt(event.target);
      if (button) delete button.dataset.pointerOff;
    }, true);
    const states = new MutationObserver(records => {
      // A different choice or a preset may switch off the hovered button too.
      for (const record of records) {
        const button = toggleAt(record.target);
        if (button && record.oldValue !== button.getAttribute("aria-pressed")) syncPointer(button);
      }
    });
    for (const controls of root.querySelectorAll(group)) {
      states.observe(controls, {subtree:true, attributes:true, attributeFilter:["aria-pressed"], attributeOldValue:true});
    }
  }

  function mountStrobeShortcuts() {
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
      control.setAttribute("aria-controls", "romb-field");
      control.setAttribute("aria-pressed", "false");
      control.addEventListener("click", action);
      return control;
    }

    function setMode(auto, manual = false) {
      if (auto && !strobeBits && !strobePaint) strobeBits = true;
      strobeAuto = auto;
      strobeFrameMode = "off";
      resetStrobe();
      strobe.manual = manual;
      syncEdgeButtons();
      save();
      redraw();
    }

    strobeManualButton = button("ϟ", "Вручную сменить фазу выбранных каналов стробоскопа", () => {
      if ((draftTwo || fieldWave?.values) && !strobeBits && !strobePaint) strobeBits = true;
      if (strobeBits || strobePaint) setMode(false, !(strobeAuto ? strobe.inverted : strobe.manual));
    });
    strobeAutoButton = button("Авто", "Включить или выключить автоматический стробоскоп", () => {
      setMode(!(strobeAuto && (strobeBits || strobePaint)));
    });
    const channels = byId("romb-strobe-invert");
    const frequency = strobeFrequency;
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
      strobeManualButton.setAttribute("aria-controls", `romb-field ${channels.id}`);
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
    return controls;
  }

  function mountBrandedTransport(host) {
    const {transport, playCell, loopMenu, footerSpeed} = mountRhombTransport();
    const footer = document.createElement("div");
    footer.id = "romb-hub-watermark";
    footer.className = "romb-shared-transport";
    footer.classList.toggle("romb-standalone-transport", mainTab);
    footer.setAttribute("role", "group");
    footer.setAttribute("aria-label", "Кадры и воспроизведение");
    byId("romb-speed-caption").textContent = "Скорость";
    speed.setAttribute("aria-label", "Скорость воспроизведения");
    function brandArrow(name, direction, action, step) {
      const button = document.createElement("button"), label = document.createElement("span");
      button.type = "button";
      button.className = "romb-brand-label";
      button.dataset.direction = direction;
      button.title = action;
      button.setAttribute("aria-label", name + " — " + action.toLowerCase());
      window.ZerkaliusWatermark.mountPixelBrand(label, name);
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
    brandRight.append(brandDomain, stepCounter, footerSpeed, loopMenu, byId("romb-reset"), frameLabel);
    if (mainTab) brandLeft.append(mountStrobeShortcuts());
    brandLeft.append(frameControl, brandName);
    brandAnchor.append(brandLeft, playCell, brandRight);
    if (mobileDraft) {
      const groupsJump = document.createElement("button");
      groupsJump.type = "button";
      groupsJump.className = "romb-mobile-groups-jump";
      groupsJump.textContent = "≡";
      groupsJump.title = "Группы настроек";
      groupsJump.setAttribute("aria-label", groupsJump.title);
      groupsJump.addEventListener("click", () => {
        if (zen) leaveZen?.();
        root.querySelector(".romb-draft-controls")?.scrollIntoView({block:"start", behavior:"instant"});
      });
      brandAnchor.append(groupsJump);
    }
    frameControl.querySelector(".romb-run-steps").remove();
    transport.remove();
    footer.append(brandAnchor);
    host.append(footer);
    if (mainTab) {
      if (!draftTwo) {
        const scrollBand = document.createElement("div");
        scrollBand.id = "romb-scroll-center";
        scrollBand.setAttribute("aria-hidden", "true");
        scrollBand.hidden = true;
        fieldStage.append(scrollBand);
        window.addEventListener("resize", updateCenterScrollBand);
        window.addEventListener("scroll", updateCenterScrollBand, {capture:true, passive:true});
      }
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
      const targetText = targetFrame.appendChild(document.createElement("span"));
      const actualText = actualFrame.appendChild(document.createElement("span"));
      if (draftTwo) {
        let drag;
        targetFrame.addEventListener("pointerdown", event => {
          if (event.button || drag || frameSlider.disabled) return;
          const travel = frameSlider.getBoundingClientRect().width - hubSliderThumbWidth;
          if (travel <= 0) return;
          event.preventDefault();
          drag = {id:event.pointerId, x:event.clientX, value:frameSlider.valueAsNumber,
            scale:(Number(frameSlider.max)-Number(frameSlider.min))/travel};
          targetFrame.setPointerCapture(event.pointerId);
          frameSlider.focus({preventScroll:true});
        });
        const moveFrame = event => {
          if (event.pointerId !== drag?.id) return;
          const next = Math.round(drag.value + (event.clientX-drag.x)*drag.scale);
          if (next === frameSlider.valueAsNumber) return;
          frameSlider.valueAsNumber = next;
          frameSlider.dispatchEvent(new Event("input",{bubbles:true}));
        };
        targetFrame.addEventListener("pointermove", moveFrame);
        targetFrame.addEventListener("pointerup", moveFrame);
        targetFrame.addEventListener("lostpointercapture", event => {
          if (event.pointerId !== drag?.id) return;
          drag = null;
          frameSlider.dispatchEvent(new Event("change",{bubbles:true}));
        });
      }
      brandAnchor.append(targetFrame, actualFrame);
      const ns = "http://www.w3.org/2000/svg";
      const textMasks = [brandName, brandDomain].map((button, index) => {
        const svg = button.querySelector("svg"), glyphs = svg?.querySelector("path");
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
      function frameMarkerHeight(x) {
        if (draftTwo) {
          // Lift the pointer continuously over the central Play diamond.
          const distance = Math.abs(x-(playBounds.left+playBounds.right)/2);
          return Math.max(playBounds.height / 2, playBounds.height - distance);
        }
        const overPlay = x + 1 > playBounds.left && x - 1 < playBounds.right;
        return playBounds.height * (overPlay ? 2 : 1);
      }
      updateBrandFramePresentation = (x, actualX = x) => {
        const wave = fieldWave?.values ? fieldWave : null;
        const actual = wave ? wave.transportFrame : frame, target = wave ? wave.target : seekTarget;
        const targetValue = formatter.format(target ?? actual), actualValue = formatter.format(actual);
        if (targetText.textContent !== targetValue) targetText.textContent = targetValue;
        if (actualText.textContent !== actualValue) actualText.textContent = actualValue;
        actualMarker.hidden = target === null || target === actual;
        actualFrame.hidden = actualMarker.hidden;
        if (!playBounds) return;
        if (draftTwo) {
          // Both positions already include the half-thumb inset and share the anchor origin.
          frameControl.style.setProperty("--frame-gap-width", (actualMarker.hidden ? 0 : Math.abs(x-actualX)) + "px");
          if (!actualMarker.hidden) {
            frameControl.style.setProperty("--frame-gap-left", Math.min(x,actualX) - playBounds.trackLeft + "px");
            frameControl.style.setProperty("--frame-gap-direction", actualX < x ? "90deg" : "270deg");
          }
        }
        const height = frameMarkerHeight(x);
        const markerTop = playBounds.bottom - height, y = markerTop + height / 2;
        marker.style.left = x - 1 + "px";
        marker.style.top = markerTop + "px";
        marker.style.height = height + "px";
        const actualHeight = frameMarkerHeight(actualX);
        const actualTop = playBounds.bottom - actualHeight;
        const labelSpacing = draftTwo ? playBounds.labelHeight + 2 : 18;
        let labelLift = 0;
        if (!actualFrame.hidden && Math.abs(actualTop - markerTop) < labelSpacing) {
          const minDistance = draftTwo ? (actualFrame.offsetWidth + targetFrame.offsetWidth) / 2
            : (actualValue.length + targetValue.length) * 4 + 12;
          if (Math.abs(actualX - x) < minDistance) labelLift = labelSpacing;
        }
        const tipOffset = draftTwo ? 0 : -3;
        actualMarker.style.left = actualX - 1 + "px";
        actualMarker.style.top = actualTop - labelLift + "px";
        actualMarker.style.height = actualHeight + labelLift + "px";
        targetFrame.style.left = x + "px";
        targetFrame.style.top = markerTop + tipOffset + "px";
        actualFrame.style.left = actualX + "px";
        actualFrame.style.top = actualTop + tipOffset - labelLift + "px";
        // Keep the native drag handle reachable from the label above the Play button.
        const topGrip = draftTwo ? Math.max(4, playBounds.labelHeight - tipOffset) : 4;
        frameControl.style.setProperty("--brand-thumb-height", height + topGrip + 4 + "px");
        frameControl.style.setProperty("--brand-thumb-margin", markerTop - playBounds.trackTop - topGrip + "px");
        frameControl.style.setProperty("--brand-thumb-shift", y - playBounds.trackCenter + (4 - topGrip) / 2 + "px");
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
        if (draftTwo && mainTab) {
          const clearance = Math.max(42, Math.ceil(innerHeight - anchor.top) + 6);
          const value = clearance + "px";
          if (fieldBoard.style.getPropertyValue("--romb-bottom-space") !== value)
            fieldBoard.style.setProperty("--romb-bottom-space", value);
        }
        frameControl.style.left = start - anchor.left + "px";
        frameControl.style.top = top - anchor.top + "px";
        frameControl.style.width = Math.max(name.right, domain.right) - start + "px";
        frameControl.style.height = Math.max(name.bottom, domain.bottom, playRect.bottom) - top + "px";
        playBounds = {trackLeft:frameControl.offsetLeft, left:playRect.left-anchor.left, right:playRect.right-anchor.left,
          bottom:playRect.bottom-anchor.top, height:playRect.height, labelHeight:targetFrame.offsetHeight, trackTop:top-anchor.top,
          trackCenter:(top+Math.max(name.bottom, domain.bottom, playRect.bottom))/2-anchor.top};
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
      window.addEventListener("resize", positionBrandScrubber);
      document.addEventListener("fullscreenchange", positionBrandScrubber);
      requestAnimationFrame(positionBrandScrubber);
    }
    return footer;
  }

  function publishTriangleSettings() {
    const settings = JSON.parse(JSON.stringify(currentSettings()));
    window.parent.postMessage({type:"zerk-hub-frame-library-triangle-settings", settings}, hubTargetOrigin);
  }

  if (hubScene) {
    if (hubTriangleFeed) {
      configureTriangleFeed();
      sharedScene = null;
    }
    // A visible Hub iframe can play before its window load event.
    hubActive = window.frameElement?.hidden === false;
    const startFrame = Number(new URLSearchParams(location.search).get("startFrame"));
    if (sharedScene && Number.isSafeInteger(startFrame) && startFrame > 0 && startFrame <= maxFrame) {
      sharedScene.frame = startFrame;
    }
    document.documentElement.classList.add("romb-hub-scene");
    const controls = byId("romb-hub-scene-controls");
    const groups = byId("romb-hub-groups");
    const hubSizePicker = root.querySelector('[data-romb-picker="romb-size"]');
    groups.querySelector('[data-romb-group="view"] .romb-group-title').after(hubSizePicker);
    mountSelectPicker(groups, '[data-romb-picker="romb-size"]', size, "Размер поля, N", value => {
      if (recording || liveRecorder?.active || fieldResize || size.value === value) return;
      resumeHubScene = false;
      size.value = value;
      size.dispatchEvent(new Event("change", {bubbles:true}));
    });
    moveZoomToView(groups.querySelector('[data-romb-group="view"]'));
    groups.querySelector('[data-romb-group="view"]').append(byId("romb-vertex-flash-controls"),byId("romb-phase-layout"));
    const triangleToggle = document.createElement("button");
    triangleToggle.type = "button";
    triangleToggle.className = "gz-hx";
    triangleToggle.id = "romb-triangle-overlay";
    triangleToggle.setAttribute("aria-pressed", "false");
    triangleToggle.title = "Добавить треугольники. Поля М, Ч и Б — под «Треугъ» в Хабе. Дополнительные параметры — в меню Хаба, «Слои». Пуск и пауза общие.";
    const triangleLabel = document.createElement("span");
    triangleLabel.className = "gz-nm"; triangleLabel.textContent = "Треугъ";
    triangleToggle.append(triangleLabel);
    groups.querySelector('[data-romb-group="view"]').append(triangleToggle);
    triangleToggle.addEventListener("click", () => {
      window.parent.postMessage({type: "zerk-hub-triangle-toggle"}, location.origin === "null" ? "*" : location.origin);
    });
    const hubPaint = groups.querySelector('[data-romb-group="paint"]');
    hubPaint.append(...byId("romb-paint-group").querySelectorAll(":scope > :not(.romb-group-title)"), byId("romb-area-fill-controls"), byId("romb-adjacent-fill-controls"));
    splitPaintGroups(groups);
    mountSelectPicker(groups, '[data-romb-picker="romb-pattern-area"]', patternArea, "Область раскраски");
    mountSelectPicker(groups, '[data-romb-picker="romb-color-preset"]', colorPreset, "Пресеты раскраски", applyColorPreset);
    mountSelectPicker(groups, '[data-romb-picker="romb-area-fill-palette"]', areaFillPalette, "Палитра областей");
    mountSelectPicker(groups, '[data-romb-picker="romb-hole-count-palette"]', holeCountPalette, "Палитра дырок");
    groups.querySelector('[data-romb-group="delay"]')?.remove();
    controls.classList.add("romb-shared-transport");
    mountBrandedTransport(controls);
    const recordingGroup = byId("romb-live-controls");
    recordingGroup.dataset.rombExclusive = "true";
    recordingGroup.addEventListener("romb-group-open", () => {
      if (liveRecorder?.active || recording) return;
      if (!view.gifCrop.area && !view.gifCrop.format) view.gifCrop.area = gifCropLimits(view);
      view.gifCrop.enabled = true; view.gifCrop.locked = false;
      const area = gifCropArea(view,canvas);
      view.x = (area.left+area.right)/2; view.y = (area.top+area.bottom)/2;
      const rect = canvas.getBoundingClientRect();
      view.scale = fittedPixelScale({width:Math.max(1,rect.width-40),height:Math.max(1,Math.min(rect.height,innerHeight)-80)},view,area);
      liveInsetBounds(); syncEdgeButtons(); syncVideoFormatControls(); save(); redraw();
    });
    groups.append(byId("romb-axis-search-controls"),byId("romb-sequence-controls"),byId("romb-strobe-group"), fractalGroup, recordingGroup);
    const presetsGroup = byId("romb-video-presets");
    if (presetsGroup) groups.append(presetsGroup);
    mountSelectPicker(groups, '[data-romb-picker="romb-sequence-mode"]', byId("romb-sequence-mode"), "Направление поиска");
    if (hasFrameLibrary) groups.append(frameLibraryControls);
    const shareGroup = hasFrameLibrary ? frameLibraryControls : groups.querySelector('[data-romb-group="view"]');
    shareGroup.append(shareButton, shareStatus, shareUrlInput);
    shareButton.title = "Скопировать и скачать ссылку на кадр и настройки ромба. Открывается отдельный Маятник.";
    mountPatternColorPickers(groups);
    window.MayatnikRhombGroups?.mount([...groups.children], "romb-groups-hub", {startCollapsed:true});
    syncTransport();
    controls.hidden = false;
    const fieldBackgroundButton = byId("romb-hub-field-background");
    const fieldBackgroundKey = "zerk_hub_rhomb_field_background";
    try { setHubFieldBackground(localStorage.getItem(fieldBackgroundKey) === "on"); } catch { setHubFieldBackground(false); }
    fieldBackgroundButton.addEventListener("click", () => {
      const enabled = fieldBackgroundButton.getAttribute("aria-pressed") !== "true";
      setHubFieldBackground(enabled);
      try { localStorage.setItem(fieldBackgroundKey, enabled ? "on" : "off"); } catch { /* Optional preferences. */ }
    });
    window.addEventListener("message", event => {
      if (event.source !== window.parent || event.origin !== hubMessageOrigin) return;
      if (event.data?.type === "zerk-hub-dismiss-vertex-outline") {
        // Legacy Hub clicks do not clear persistent frame outlines.
        return;
      }
      if (event.data?.type === "zerk-hub-hide-crop") {
        if (!hubTriangleFeed && !document.querySelector("dialog[open]")) hideLiveFrames();
        return;
      }
      if (event.data?.type === "zerk-hub-frame-library-result") {
        const reply = frameLibraryRequests.get(event.data.request);
        frameLibraryRequests.delete(event.data.request);
        reply?.(event.data);
        return;
      }
      if (hubTriangleFeed && event.data?.type === "zerk-hub-frame-library-triangle-capture") {
        publishTriangleSettings();
        return;
      }
      if (hubTriangleFeed && event.data?.type === "zerk-hub-frame-library-triangle-settings") {
        const settings = event.data.settings;
        feedWanted = feedRequest = null;
        feedGrid = null;
        restore(settings);
        configureTriangleFeed();
        reset();
        publishTriangleSettings();
        return;
      }
      if (event.data?.type === "zerk-hub-watermark") {
        hideWatermark(event.data.hidden === true);
        return;
      }
      if (event.data?.type === "zerk-hub-zoom-request") {
        window.parent.postMessage({type:"zerk-hub-zoom-value", label:shownScaleLabel}, hubTargetOrigin);
        return;
      }
      if (event.data?.type === "zerk-hub-view") {
        if (typeof event.data.zen === "boolean") {
          document.documentElement.classList.toggle("romb-hub-zen", event.data.zen);
          syncTransport();
        }
        if ([1.3, 1 / 1.3].includes(event.data.factor)) {
          zoomBy(event.data.factor); save();
        }
        redraw(); return;
      }
      if (hubTriangleFeed && event.data?.type === "zerk-hub-triangle-layer") {
        hubActive = event.data.active === true; resumeHubScene = false;
        if (!hubActive) { feedWanted = null; feedRequest = null; stop(); }
        return;
      }
      if (hubTriangleFeed && event.data?.type === "zerk-hub-layer-seek") {
        const data = event.data;
        feedWanted = data; feedRequest = null;
        feedPreparation = feedPreparation.then(() => { if (feedWanted === data) return prepareTriangleLayer(data); });
        return;
      }
      if (!hubTriangleFeed && event.data?.type === "zerk-hub-layers-invalidate") {
        invalidateLayerFrame(); redraw(); return;
      }
      if (!hubTriangleFeed && event.data?.type === "zerk-hub-layer-bundle") {
        const data = event.data;
        if (data.request !== layerRequest || data.frame !== frame) {
          data.triangle?.close(); data.compare?.close(); return;
        }
        rhombTriangleBitmap?.close(); triangleBitmap?.close();
        rhombTriangleBitmap = data.triangle || null; triangleBitmap = data.compare || null;
        layerFrame = frame; layerGridKey = requestedGridKey; layerWaiting = false; layerCommit = true; redraw(); return;
      }
      if (!hubTriangleFeed && event.data?.type === "zerk-hub-layer-error") {
        if (event.data.request !== layerRequest) return;
        stop();
        const status = byId("romb-live-status");
        status.hidden = false; status.textContent = "Синхронный шаг остановлен: " + event.data.message;
        return;
      }
      if (event.data?.type === "zerk-hub-triangle-error") {
        const status = byId("romb-live-status");
        status.hidden = false; status.textContent = "Наложение треугольников: " + event.data.message;
        return;
      }
      if (event.data?.type !== "zerk-hub-rhomb-scene") return;
      invalidateLayerFrame();
      const pairWasActive = hubLayers.triangle.enabled;
      if (event.data.layers) hubLayers = event.data.layers;
      if (event.data.order) hubLayerOrder = event.data.order;
      trianglePairGeometry = trianglePair.geometry(trianglePair.normalize(event.data.pair), event.data.length);
      if (!pairWasActive && hubLayers.triangle.enabled && !view.gifCrop.enabled) fit(1);
      hubLayerBlend = ["transparent","xor","xnor","and","or"].includes(event.data.blend) ? event.data.blend : "transparent";
      if (!hubLayers.triangle.enabled) { rhombTriangleBitmap?.close(); rhombTriangleBitmap = null; }
      hubTriangles = event.data.triangles === true;
      triangleToggle.setAttribute("aria-pressed", String(hubTriangles));
      if (!hubTriangles) { triangleBitmap?.close(); triangleBitmap = null; }
      sentHubPlaying = null; syncTransport(); redraw();
      const active = event.data.active === true;
      if (active === hubActive) return;
      hubActive = active;
      if (!active) liveRecorder?.stop();
      if (!active && playing) {
        resumeHubScene = true;
        stop();
      }
      redraw();
    });
    window.addEventListener("keydown", event => {
      if (event.key === "Escape" && !event.defaultPrevented && !event.repeat && !document.querySelector("dialog[open]")) {
        window.parent.postMessage({type: "zerk-hub-rhomb-scene-close"}, location.origin === "null" ? "*" : location.origin);
      }
      if (hubTriangleFeed || !watermark.isCodeShortcut(event)) return;
      event.preventDefault();
      window.parent.postMessage({type: "zerk-hub-watermark-prompt"}, hubTargetOrigin);
    });
    root.addEventListener("mousedown", event => { if (event.button === 1) event.preventDefault(); });
    root.addEventListener("auxclick", event => {
      if (event.button !== 1) return;
      event.preventDefault();
      window.parent.postMessage({type:"zerk-hub-zen-toggle"}, location.origin === "null" ? "*" : location.origin);
    });
  } else if (!hubFour) {
    if (mainTab && assemblyGroup) {
      assemblyGroup.hidden = false;
      mountCenterPickers();
      mountSideTileEditor(() => {
        if (sideAssemblyLayout === "diamond") return;
        sideAssemblyLayout = "diamond";
        if (isolatedAssembly() === "sides") resetAssemblyView();
        syncEdgeButtons();
        save();
        redraw();
      });
      function resetAssemblyView() {
        view.raster = null;
        view.gifCrop.area = view.gifCrop.enabled && !view.gifCrop.format ? assemblyResultBounds(isolatedAssembly()) : null;
        view.gifCrop.locked = false;
        if (!fieldWave?.values) fit(null);
      }
      function updateCenterView(geometryChanged = true) {
        if (geometryChanged && isolatedAssembly()) resetAssemblyView();
        syncEdgeButtons();
        save();
        redraw();
      }
      assemblyOnlyButton?.addEventListener("click", () => {
        showAssemblyOnly = !showAssemblyOnly;
        resetAssemblyView();
        syncEdgeButtons();
        save();
        redraw();
      });
      centerExtendButton?.addEventListener("click", () => {
        centerExtended = !centerExtended;
        updateCenterView();
      });
      centerLevelInput?.addEventListener("change", () => {
        if (Number.isFinite(centerLevelInput.valueAsNumber)) {
          centerLevel = clamp(Math.round(centerLevelInput.valueAsNumber), 1, maxCenterLevel);
        }
        updateCenterView(centerExtended);
      });
      centerCornersButton?.addEventListener("click", () => {
        centerCorners = !centerCorners;
        updateCenterView();
      });
      centerSeamsButton?.addEventListener("click", () => {
        centerSeamColors = !centerSeamColors;
        updateCenterView(false);
      });
      centerFramesButton?.addEventListener("click", () => {
        showCenterFrames = !showCenterFrames;
        updateCenterView(false);
      });
      assemblyCanvas.addEventListener("pointermove", event => {
        if (selectedAssembly !== "center" || event.pointerType === "touch") return;
        const previous = centerAssemblyContains(centerAssemblyPointer);
        centerAssemblyPointer = {x:event.clientX, y:event.clientY};
        if (previous !== centerAssemblyContains(centerAssemblyPointer)) redraw();
      });
      for (const type of ["pointerleave", "pointercancel"]) {
        assemblyCanvas.addEventListener(type, () => {
          if (!centerAssemblyPointer) return;
          centerAssemblyPointer = null;
          if (selectedAssembly === "center") redraw();
        });
      }
      for (const copy of [assemblyLeftCanvas, assemblyCanvas, ...assemblyExtraCanvases].filter(Boolean)) {
        bindViewport(copy, view, projectedBounds, fit, {fieldCopy:true});
        copy.addEventListener("dblclick", event => {
          event.preventDefault();
          if (!view.gifCrop.enabled) togglePlay();
        });
      }
      for (const [id, button] of assemblyButtons) {
        if (!button) continue;
        button.addEventListener("click", () => {
          const wave = !!fieldWave?.values;
          const previous = selectedAssembly;
          selectedAssembly = previous === id ? "" : id;
          const needsTriangle = usesTriangleAssembly() && !upperTriangleOnly();
          const needsRhomb = selectedAssembly === "sides" && upperTriangleOnly();
          if (needsTriangle) selectTriangleForAssembly();
          if (needsRhomb) {
            if (options.vertexRoute === "baseUp") setVertexRoute("ordinary");
            options.triangleOnly = false;
            options.triangleSide = "both";
          }
          if (previous === "four" || selectedAssembly === "four") {
            view.raster = null;
            view.gifCrop.area = null;
            view.gifCrop.locked = false;
            if (!wave) view.scale = null;
            if (wave) rebuildForParameters(); else reset();
            save();
            return;
          }
          if (showAssemblyOnly) resetAssemblyView();
          else if (selectedAssembly && !wave) fit(null);
          save();
          if (needsTriangle || needsRhomb || previous === "square" || selectedAssembly === "square") {
            if (wave) rebuildForParameters(); else reset();
          }
          else {
            syncEdgeButtons();
            redraw();
          }
        });
      }
    }
    moveZoomToView(byId("romb-field-view-group"));
    mountSelectPickers(root);
    byId("romb-paint-group").append(byId("romb-area-fill-controls"), byId("romb-adjacent-fill-controls"));
    if (!variantPane) mountCoinControls();
    if (mainTab) mountBrandedTransport(fieldStage);
    else {
      const {loopMenu} = mountRhombTransport();
      frameControl.querySelector(".romb-frame-row").append(loopMenu);
    }
    splitPaintGroups(byId("romb-controls"));
    if (draftTwo && mainTab) mountThinningGroup();
    mountPatternColorPickers(byId("romb-controls"));
    if (mainTab) mountSideMenus();
    if (draftTwo && !ringComparisonPane) {
      const overlay = document.createElement("div");
      overlay.className = "romb-draft-controls";
      const title = byId("romb-draft-name-template").content.firstElementChild.cloneNode(true);
      document.title = document.title.replace(/v[\d.]+$/, "v" + title.querySelector("small").textContent);
      title.querySelector("button").addEventListener("click", () => location.reload());
      const hubLink = title.querySelector(".romb-draft-hub");
      hubLink.addEventListener("click", event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const hubWindow = window.open("about:blank", "_blank", "popup");
        if (!hubWindow) return;
        hubWindow.opener = null;
        hubWindow.location.replace(hubLink.href);
        event.preventDefault();
      });
      overlay.append(title, byId("romb-controls"));
      if (mobileDraft) {
        const fieldJump = document.createElement("button");
        fieldJump.type = "button";
        fieldJump.className = "romb-mobile-field-jump";
        fieldJump.textContent = "Поле";
        fieldJump.addEventListener("click", () => fieldBoard.scrollIntoView({block:"start", behavior:"instant"}));
        title.after(fieldJump);
        function placeDraftControls() {
          const inFlow = mobileDraft.matches;
          overlay.toggleAttribute("data-romb-draft-flow", inFlow);
          root.classList.toggle("romb-draft-mobile", inFlow);
          if (inFlow) fieldBoard.before(overlay);
          else fieldBoard.prepend(overlay);
          redraw();
        }
        placeDraftControls();
        mobileDraft.addEventListener("change", placeDraftControls);
      } else fieldBoard.prepend(overlay);
      if (bitCentersButton) mountBitCenterShortcut();
      mountDraftTips();
    }
    const groups = byId("romb-controls").querySelectorAll(":scope > [data-romb-group]:not(#romb-assembly-group[hidden])");
    const groupsKey = draftTwo ? "romb-groups-draft-two" : variantPane ? "romb-groups-variant" : "romb-groups-main";
    if (!ringComparisonPane) window.MayatnikRhombGroups?.mount([...groups], groupsKey, {tabGrid:mainTab, reorderTabs:!draftTwo});
    bookGroup?.querySelector(".zgh-title")?.setAttribute("data-user-label", "");
    placeGifCount(gifCountLabel);
    if (variantPane) {
      document.documentElement.classList.add("romb-variant-pane");
      if (ringComparisonPane) {
        document.documentElement.classList.add("romb-ring-comparison-pane");
        fieldStage.append(byId("romb-wave-status"), shareStatus);
      } else {
        const parameters = byId("romb-controls").querySelector('[data-romb-group="size"] .zgh-head[aria-expanded="false"]');
        parameters?.click();
      }
      window.addEventListener("keydown", event => {
        if (event.key === "Escape" && !event.defaultPrevented && location.origin !== "null") {
          window.parent.postMessage("romb-close-variant-comparison", location.origin);
        }
      });
    } else {
      mountZen();
      if (!draftTwo) {
        mountSectionStrips();
        mountScaleExample();
      }
      mountVariantComparison();
    }
  }
  if (draftTwo) {
    let returnCamera = null;
    const canvasLabel = canvas.getAttribute("aria-label");
    const frameSliderLabel = frameSlider.getAttribute("aria-label");
    const plainZoomTitle = plainZoomButton.title;
    function leaveWaveUnfoldCopies() {
      if (!waveUnfoldCopies) return;
      showWaveUnfold = waveUnfoldCopies === "down";
      showWaveUnfoldUp = waveUnfoldCopies === "up";
      waveUnfoldCopies = null;
    }
    function updateWaveUnfold(layoutChanged = true) {
      if (!waveUnfoldsSideways()) wavePartScratch = null;
      if (layoutChanged && view.scale === null && fieldWave?.values) updateViewBounds();
      syncWaveUnfoldButtons();
      syncWaveFieldEditor();
      save();
      redraw();
    }
    if (waveUnfoldPicker) {
      mountPickerPopup(waveUnfoldPicker, waveUnfoldPicker.querySelector("summary"),
        waveUnfoldPicker.querySelector(".romb-route-options"), {fieldTarget:fieldStage});
      waveUnfoldPicker.addEventListener("toggle", redraw);
    }
    waveFoldColumnsButton?.addEventListener("click", event => {
      const limit = waveColumnFoldLimit();
      if (event.shiftKey || (waveColumnFolds > 0 && waveColumnFolds >= limit)) waveColumnFolds = 0;
      else if (waveColumnFolds < limit) waveColumnFolds++;
      else return;
      updateWaveUnfold();
    });
    waveOriginalButton?.addEventListener("click", () => {
      showWaveOriginal = !showWaveOriginal;
      updateWaveUnfold();
    });
    for (const button of waveUnfoldModeButtons) {
      button.addEventListener("click", () => {
        leaveWaveUnfoldCopies();
        if (button.dataset.waveUnfoldMode === "up") showWaveUnfoldUp = !showWaveUnfoldUp;
        else showWaveUnfold = !showWaveUnfold;
        updateWaveUnfold();
      });
    }
    waveUnfoldSections.forEach((section, index) => {
      const input = waveUnfoldPlaceInputs[index];
      input.addEventListener("change", () => {
        const place = input.value;
        if (!waveUnfoldPlacesAllowed.includes(place) || waveUnfoldPlaces[index] === place) return;
        if (waveUnfoldCopies === section.dataset.waveUnfoldSettings) leaveWaveUnfoldCopies();
        const taken = waveUnfoldPlaces.indexOf(place);
        if (taken >= 0) waveUnfoldPlaces[taken] = waveUnfoldPlaces[index];
        waveUnfoldPlaces[index] = place;
        updateWaveUnfold();
      });
      for (const button of section.querySelectorAll("[data-wave-unfold-effect]")) {
        button.addEventListener("click", () => {
          const effect = button.dataset.waveUnfoldEffect;
          waveUnfoldEffects[index] = {...waveUnfoldEffects[index], [effect]:!waveUnfoldEffects[index][effect]};
          updateWaveUnfold(false);
        });
      }
    });
    if (waveEditor) {
      const add = byId("romb-wave-unfold-add");
      const swap = waveEditor.querySelector("[data-wave-field-swap]");
      const remove = waveEditor.querySelector("[data-wave-field-remove]");
      let press;

      function editLegacyCopies() {
        if (!waveUnfoldCopies) return;
        extraWaveUnfolds = [...waveUnfoldSettings()].map(([id, settings]) => ({id, ...settings}));
        showWaveUnfold = showWaveUnfoldUp = false;
        waveUnfoldCopies = null;
        waveUnfoldOrder = [];
      }

      add.addEventListener("click", () => {
        const settings = waveUnfoldSettings();
        const template = settings.get(selectedWaveUnfold?.key) ?? settings.values().next().value ??
          {direction:"down", ...waveUnfoldEffects[0]};
        editLegacyCopies();
        const ids = new Set(extraWaveUnfolds.map(item => item.id));
        let id = 1;
        while (ids.has(id)) id++;
        extraWaveUnfolds.push({...template, id});
        selectedWaveUnfold = {key:id, block:selectedWaveUnfold?.block ?? fieldWave?.sourceControl ?? 0};
        waveSwapPending = false;
        revealWaveUnfold = true;
        updateWaveUnfold();
      });

      swap.addEventListener("click", () => {
        waveSwapPending = !waveSwapPending;
        syncWaveFieldEditor();
        redraw();
      });

      function deleteSelectedUnfold() {
        const key = selectedWaveUnfold?.key;
        if (!waveUnfoldSettings().has(key)) return;
        editLegacyCopies();
        if (key === "up") showWaveUnfoldUp = false;
        else if (key === "down") showWaveUnfold = false;
        else extraWaveUnfolds = extraWaveUnfolds.filter(item => item.id !== key);
        waveUnfoldOrder = waveUnfoldOrder.filter(item => item !== key);
        selectedWaveUnfold = null;
        waveSwapPending = revealWaveUnfold = false;
        if (waveEditor.contains(document.activeElement)) {
          const target = waveUnfoldPicker.open ? add : waveUnfoldPicker.querySelector("summary");
          target.focus({preventScroll:true});
        }
        updateWaveUnfold();
      }

      remove.addEventListener("click", deleteSelectedUnfold);
      for (const button of waveEditor.querySelectorAll("[data-wave-field-direction], [data-wave-field-effect]")) {
        button.addEventListener("click", () => {
          const key = selectedWaveUnfold?.key, current = waveUnfoldSettings().get(key);
          if (!current) return;
          const {waveFieldDirection:direction, waveFieldEffect:effect} = button.dataset;
          if (direction && direction === current.direction) return;
          editLegacyCopies();
          const change = direction ? {direction} : {[effect]:!current[effect]};
          if (typeof key === "number") {
            extraWaveUnfolds = extraWaveUnfolds.map(item => item.id === key ? {...item, ...change} : item);
          } else {
            const index = key === "up" ? 1 : 0;
            waveUnfoldEffects[index] = {...waveUnfoldEffects[index], ...change};
          }
          updateWaveUnfold(Boolean(direction));
        });
      }

      canvas.addEventListener("pointerdown", event => {
        press = event.button === 0 && event.isPrimary ? [event.clientX, event.clientY] : null;
      });
      canvas.addEventListener("click", event => {
        if (!waveUnfoldViewport || event.button !== 0 || !press ||
            Math.hypot(event.clientX - press[0], event.clientY - press[1]) > 6) return;
        const {items, camera} = waveUnfoldViewport, rect = canvas.getBoundingClientRect();
        const x = (event.clientX - rect.left) * camera.width / rect.width;
        const y = (event.clientY - rect.top) * camera.height / rect.height;
        for (const [block, item] of items.entries()) {
          const part = item.parts.find(piece => {
            if (piece.kind !== "unfold") return false;
            const box = waveUnfoldScreenBox(item, piece, camera);
            return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
          });
          if (!part) continue;
          const key = part.unfoldKey;
          if (waveSwapPending && selectedWaveUnfold && selectedWaveUnfold.key !== key) {
            editLegacyCopies();
            const order = orderedWaveUnfolds(waveUnfoldSettings());
            const first = order.indexOf(selectedWaveUnfold.key), second = order.indexOf(key);
            if (first >= 0 && second >= 0) {
              [order[first], order[second]] = [order[second], order[first]];
              waveUnfoldOrder = order;
            }
            selectedWaveUnfold = {...selectedWaveUnfold, block};
            waveSwapPending = false;
            updateWaveUnfold();
          } else {
            selectedWaveUnfold = {key, block};
            syncWaveFieldEditor();
            redraw();
          }
          return;
        }
        selectedWaveUnfold = null;
        waveSwapPending = false;
        syncWaveFieldEditor();
        redraw();
      });
      root.addEventListener("keydown", event => {
        if (event.key !== "Delete" || !selectedWaveUnfold || waveEditor.hidden ||
            event.ctrlKey || event.metaKey || event.altKey ||
            event.target.closest?.("input, select, textarea, [contenteditable], dialog")) return;
        event.preventDefault();
        deleteSelectedUnfold();
      });
    }
    byId("romb-wave-phase-factor").querySelector("select").addEventListener("change", event => {
      samplePhaseFactor = Number(event.target.value);
      phasePage.value = "1";
      halfPhaseFocus = null;
      save(); redraw();
    });
    fieldWave = window.MayatnikRhombAnimatrix?.mount(root, {
      limit: maxFrame,
      persistPreferences:!ringComparisonPane,
      position: () => ({frame, lap:cycle?.lap ?? 0}),
      sourceLap: destination => cycle && destination >= cycle.start ? cycle.lap : 0,
      prepareSources: prepareWaveSources,
      canAdvance() { return !sequenceSearch?.blocksManyStep(waveSearchContext()); },
      needsPrevious: () => showFrameDifference,
      captureReadyHost: () => returnCamera ? {...returnCamera} : null,
      restoreReadyHost(value) { returnCamera = value ? {...value} : null; },
      prepareStep(block, previous) {
        if (block.areaPainter && options.largeAreaFill) block.areaPainter.inherit(previous.source, block.source, true);
      },
      transportLabel(label) { frameSlider.setAttribute("aria-label", label); },
      capture() {
        if (!field || fieldResize || pending || seekTarget !== null || recording || (liveRecorder?.active && !fieldWave?.values)) {
          return "Дождитесь завершения перехода, изменения поля или записи.";
        }
        stop();
        clearVertexFlash();
        hideCornerCopies();
        return field;
      },
      setActive(active) {
        if (active && !returnCamera) returnCamera = {x:view.x, y:view.y, scale:view.scale, scroll:window.scrollY};
        root.toggleAttribute("data-romb-wave", active);
        syncWaveUnfoldButtons();
        if (builder?.active) builder.sync();
        if (waveUnfoldPicker) {
          waveUnfoldPicker.hidden = !active;
          if (!active) waveUnfoldPicker.open = false;
        }
        if (!active) {
          wavePartScratch = null;
          selectedWaveUnfold = waveUnfoldViewport = null;
          waveSwapPending = revealWaveUnfold = false;
          if (waveEditor) waveEditor.hidden = true;
          syncWaveFieldEditor();
          if (waveLabels) {
            waveLabels.replaceChildren();
            waveLabels.hidden = true;
          }
        }
        if (frameDifferenceButton) frameDifferenceButton.disabled = !!selectedAssembly;
        canvas.setAttribute("aria-label", active ? "Битовое поле Аниматрицы" : canvasLabel);
        frameSlider.setAttribute("aria-label", active ? "Проход Аниматрицы" : frameSliderLabel);
        plainZoomButton.title = active ? "Уменьшить все блоки Аниматрицы. Ромб над пуском переключает общую фазу выборки" : plainZoomTitle;
        plainZoomButton.setAttribute("aria-label", plainZoomButton.title);
        if (active) {
          syncWaveSourceControls();
        } else {
          sequenceSearch?.leaveMany();
          wavePhaseObserver?.disconnect();
          for (const card of wavePhaseCards) card.free?.clear();
          wavePhaseCards = [];
          byId("romb-wave-phase-list").replaceChildren();
          if (pendingAnimatrix) {
            pendingAnimatrix = null;
            stop();
          }
          wavePaintSource = patternMarks = null;
          if (returnCamera) {
            const camera = returnCamera;
            returnCamera = null;
            Object.assign(view, {x:camera.x, y:camera.y, scale:camera.scale});
            requestAnimationFrame(() => {
              if (!fieldWave?.values) window.scrollTo({top:camera.scroll, behavior:"instant"});
            });
          }
          if (replayApexAfterWave) {
            replayApexAfterWave = false;
            refreshApexPaint();
          }
        }
      },
      paintStep(block, rewound, pass, apexSeed) {
        if (rewound) {
          const live = apexWave;
          try {
            apexWave = block.run.apexWave;
            block.apex = seedWaveApex(block.source, block.firstCell, apexSeed === "source");
          } finally { apexWave = live; }
        } else if (block.apex) block.apex = advanceApexWaves(block.apex, block.source);
        if (rewound) block.areaPainter = null;
      },
      afterComputedPass({blocks, pass, scene:animatrix}) {
        const scene = {...captureShareScene(false), frame:animatrix.sourceFrame, lap:animatrix.sourceLap, animatrix};
        const context = {blocks, pass, scene};
        for (let index = 0; index < blocks.length; index++) sequenceSearch?.replayManyErasure(context, index);
        // History-sensitive colors observe every computed pass, even offscreen.
        if (options.largeAreaFill) for (const block of blocks) withWaveBlock(block, pass, largeAreaInk);
      },
      refresh() { rememberWaveReadyScene(); syncWaveSourceControls(); syncTransport(); syncFrameSlider(); redraw(); }
    });
    const exportLocks = new Map();
    waveExporter = window.MayatnikRhombWaveExport?.create({
      capture() {
        if (fieldWave?.rowPreview) throw new Error("Завершите построчный проход перед экспортом.");
        if (!fieldWave?.values || fieldWave.busy || fieldWave.partial || liveRecorder?.active) {
          throw new Error("Дождитесь готового результата и завершения живой записи.");
        }
        if (sequenceSearch?.blocksManyStep(waveSearchContext())) {
          throw new Error("Дождитесь проверки и очистки всех блоков поиском, затем повторите экспорт.");
        }
        const animatrix = fieldWave.captureReadyState(), captured = captureShareScene();
        if (captured.animatrix?.erasures) animatrix.erasures = captured.animatrix.erasures;
        const scene = {...captured, frame:animatrix.sourceFrame, lap:animatrix.sourceLap, animatrix};
        const bounds = view.gifCrop.enabled ? {...gifCropArea(view, canvas)} : null;
        const layout = bounds ? waveFieldLayout().items.map(({block, ...item}) => item) : null;
        return {scene, bounds, layout, mode:animatrix.controlSource === null ? "pass" : "source", sourceIndex:animatrix.controlSource,
          position:fieldWave.transportFrame, pass:fieldWave.pass, delay, step:stepCount(), playback:fieldWave.playbackState()};
      },
      pause() { fieldWave.pause(); },
      lock(active) {
        if (active) {
          for (const node of root.querySelectorAll('[data-romb-group], #romb-wave-phase-list, #romb-free-phases, #romb-field, #romb-wave-field-editor')) {
            if (node.querySelector('[data-wave-cancel]')) {
              for (const control of node.querySelectorAll('button:not([data-wave-cancel]), input, select, summary')) {
                exportLocks.set(control, control.inert); control.inert = true;
              }
            } else { exportLocks.set(node, node.inert); node.inert = true; }
          }
        } else {
          for (const [node, inert] of exportLocks) node.inert = inert;
          exportLocks.clear();
        }
        fieldWave.lockExport(active);
      },
      restore(snapshot) { fieldWave.restorePlayback(snapshot.playback); },
      current(snapshot) { return {blocks:fieldWave.blocks, pass:fieldWave.pass, positions:snapshot.scene.animatrix.sources}; },
      createRun(snapshot) { return fieldWave.createExportRun(snapshot); },
      render:renderWaveExport
    });
    window.addEventListener("keydown", event => {
      if (!waveExporter?.busy || event.target.closest?.('[data-wave-cancel]')) return;
      if (event.key === "Escape") waveExporter.cancel();
      event.preventDefault(); event.stopImmediatePropagation();
    }, true);
  } else if (mainTab) {
    const draftLink = byId("romb-draft-two-link");
    draftLink?.addEventListener("click", () => {
      try {
        const scene = captureShareScene();
        scene.scrollTop = null;
        draftLink.href = "romb-2.html" + new URL(sceneUrl(scene)).hash;
      } catch { draftLink.href = "romb-2.html"; }
    });
  }
  if (!hubFour) {
    document.addEventListener("pointerdown", event => {
      if (presetGallery?.active) return;
      for (const picker of popupPickers) {
        const togglingWidth = event.target.closest?.("#romb-width-minus-one") && picker.dataset.rombPicker === "romb-width";
        if (picker.open && !picker.contains(event.target) && !togglingWidth) picker.open = false;
      }
    });
    const sideMenus = mainTab ? root.querySelectorAll("details.romb-side-menu") : [];
    document.addEventListener("click", event => {
      if (presetGallery?.active) return;
      const path = event.composedPath();
      for (const menu of sideMenus) {
        if (menu.open && !menu.hasAttribute("data-romb-menu-pinned") && !path.includes(menu)) menu.open = false;
      }
      if (showStatistics && statisticsPanel && !statisticsPanel.hidden &&
          !path.includes(statisticsPanel) && !path.includes(statisticsButton)) {
        setStatisticsVisible(false);
      }
    }, {capture: true});
  }
  mountTogglePointerState();
  updateSpeed();
  reset(referenceFrame ? undefined : sharedScene);
  if (reloadRowPin && !referenceFrame) restorePinnedRows(reloadRowPin);
  if (mainTab && builder && !builder.active && !sharedScene && !referenceFrame && query.get("builder")==="1") {
    byId("romb-builder").click();
  }
  if (hasFrameLibrary) {
    frameLibrary = window.MayatnikRhombFrameLibrary.mount({
      saveButton: byId("romb-frame-library-save"), loadButton: byId("romb-frame-library-load"),
      capture: captureLibraryFrame, validate: validateLibraryFrame, restore: openLibraryFrame,
      onChange: metadata => {
        libraryEntries = metadata.filter(item => item.source === (hubScene ? "hub" : "rhomb"));
        libraryMarkerKey = "";
        syncFrameSlider();
      }
    });
    if (referenceFrame) frameLibrary.open(referenceFrame);
    byId("romb-frame-library-save").disabled = false;
    byId("romb-frame-library-load").disabled = false;
  }
  if (mainTab) window.addEventListener("pagehide", saveReloadScene);
  if (hubScene) syncFrameSlider();
  if (hubFour && window.parent === window) togglePlay();
  const observer = new ResizeObserver(redraw);
  observer.observe(canvas);
  if (fieldTurn) observer.observe(fieldStage);
  if (!hubFour && !hubScene && !variantPane && coinSquareButton) observer.observe(combinedCanvas);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
})();
