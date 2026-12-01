/* Eight coloring recipes shared by Hub and Rhomb Pendulum. v0.001 */
(() => {
  "use strict";
  const base={
  "patternColors": true,
  "markRepeats": false,
  "patternOnly": false,
  "patternTransitions": false,
  "largeAreaFill": false,
  "patternExcludeTop": false,
  "patternSideColumns": false,
  "adjacentFill": false,
  "patternArea": "sides",
  "patternThirdMode": false,
  "patternFourthMode": false,
  "patternPalette": [
    "#334155",
    "#cbd5e1"
  ],
  "patternAxisColor": "#f8fafc",
  "patternFourthColor": "#64748b",
  "bitPalette": [
    "#080c12",
    "#e2e8f0"
  ],
  "transitionPalette": [
    "#475569",
    "#f8fafc"
  ],
  "diagonalPalette": [
    "#1e293b",
    "#94a3b8"
  ],
  "contourPalette": [
    "#fbbf24",
    "#34d399",
    "#60a5fa",
    "#e5e7eb"
  ],
  "adjacentFillColor": "#000000",
  "patternSkipRows": 1,
  "transitionLevels": 0,
  "areaFillThreshold": 128,
  "areaFillPalette": "rainbow",
  "showBitContours": false,
  "showCellContours": false,
  "showContourFill": false,
  "showDiagonalFill": false,
  "cellContourBits": 3,
  "contourFillBits": 3,
  "contourFillColors": 15,
  "contourFillOnly": false
};
  const recipes=[
  {
    "id": "graphite",
    "name": "Графит",
    "description": "Два серых оттенка; связанные области по сторонам.",
    "settings": {}
  },
  {
    "id": "fire",
    "name": "Огонь",
    "description": "Красный и янтарный; два уровня тёплых переходов.",
    "settings": {
      "patternPalette": [
        "#7f1d1d",
        "#ffb000"
      ],
      "patternTransitions": true,
      "transitionLevels": 2,
      "transitionPalette": [
        "#f97316",
        "#fef08a"
      ]
    }
  },
  {
    "id": "ice",
    "name": "Лёд",
    "description": "Три цвета: тёмно-синий, ледяной и бирюзовый акцент после разрывов.",
    "settings": {
      "patternPalette": [
        "#123445",
        "#b9f6ff"
      ],
      "patternThirdMode": true,
      "patternAxisColor": "#22d3ee"
    }
  },
  {
    "id": "neon",
    "name": "Неон",
    "description": "Четыре цвета, распространение по сторонам и углам.",
    "settings": {
      "patternArea": "corners",
      "patternPalette": [
        "#5b21b6",
        "#34d399"
      ],
      "patternThirdMode": true,
      "patternFourthMode": true,
      "patternAxisColor": "#ec4899",
      "patternFourthColor": "#facc15"
    }
  },
  {
    "id": "copper",
    "name": "Медь",
    "description": "Медная палитра по диагональным контактам, три уровня переходов.",
    "settings": {
      "patternArea": "diagonal",
      "patternPalette": [
        "#572f24",
        "#e7b48a"
      ],
      "patternTransitions": true,
      "transitionLevels": 3,
      "transitionPalette": [
        "#aa6c39",
        "#ffe6b3"
      ]
    }
  },
  {
    "id": "glass",
    "name": "Витраж",
    "description": "Четыре основных цвета и цветная заливка оставшихся областей.",
    "settings": {
      "patternPalette": [
        "#1d4ed8",
        "#f59e0b"
      ],
      "patternThirdMode": true,
      "patternFourthMode": true,
      "patternAxisColor": "#a855f7",
      "patternFourthColor": "#2dd4bf",
      "showContourFill": true,
      "contourPalette": [
        "#ef4444",
        "#22c55e",
        "#3b82f6",
        "#facc15"
      ]
    }
  },
  {
    "id": "outlines",
    "name": "Контуры",
    "description": "Цветные границы нулей и единиц на тёмных битах.",
    "settings": {
      "patternColors": false,
      "bitPalette": [
        "#080c12",
        "#182332"
      ],
      "showCellContours": true
    }
  },
  {
    "id": "islands",
    "name": "Острова",
    "description": "Радужные области от 128 бит; незаполненное поле остаётся тёмным.",
    "settings": {
      "patternColors": false,
      "bitPalette": [
        "#080c12",
        "#182332"
      ],
      "largeAreaFill": true
    }
  }
];
  window.MayatnikRhombColorPresets=recipes.map(recipe=>({...recipe,settings:{...base,...recipe.settings}}));
})();
