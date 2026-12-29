// Pure level configuration data for G0617: Herbarium quadrupole.
// _configureLevel() clones these arrays/objects so gameplay never mutates this data.

export const LEVELS = [
  {
    level: 1,
    name: "Tutorial Conservatory",
    tideDuration: 30,
    route: [
      { x: 112, y: 310, label: "SOURCE" },
      { x: 310, y: 310, label: "Q1" },
      { x: 560, y: 310, label: "Q2" },
      { x: 788, y: 310, label: "TARGET" }
    ],
    stationCount: 2,
    spores: []
  },
  {
    level: 2,
    name: "Gentle Bend",
    tideDuration: 22,
    route: [
      { x: 112, y: 310, label: "SOURCE" },
      { x: 245, y: 195, label: "Q1" },
      { x: 450, y: 310, label: "Q2" },
      { x: 645, y: 415, label: "Q3" },
      { x: 788, y: 310, label: "TARGET" }
    ],
    stationCount: 3,
    spores: [
      { x: 545, y: 260, minY: 225, maxY: 425, vy: 32, radius: 14, pulse: 0 }
    ]
  },
  {
    level: 3,
    name: "Inverted Wave",
    tideDuration: 16,
    route: [
      { x: 112, y: 310, label: "SOURCE" },
      { x: 245, y: 420, label: "Q1" },
      { x: 450, y: 200, label: "Q2" },
      { x: 645, y: 395, label: "Q3" },
      { x: 788, y: 310, label: "TARGET" }
    ],
    stationCount: 3,
    spores: [
      { x: 348, y: 245, minY: 225, maxY: 405, vy: 30, radius: 13, pulse: 0 },
      { x: 548, y: 385, minY: 215, maxY: 405, vy: -34, radius: 13, pulse: 1.5 }
    ]
  },
  {
    level: 4,
    name: "Long Glass Gallery",
    tideDuration: 12,
    route: [
      { x: 112, y: 310, label: "SOURCE" },
      { x: 225, y: 190, label: "Q1" },
      { x: 370, y: 415, label: "Q2" },
      { x: 520, y: 190, label: "Q3" },
      { x: 660, y: 415, label: "Q4" },
      { x: 788, y: 310, label: "TARGET" }
    ],
    stationCount: 4,
    spores: [
      { x: 298, y: 255, minY: 220, maxY: 400, vy: 30, radius: 13, pulse: 0 },
      { x: 590, y: 365, minY: 220, maxY: 400, vy: -32, radius: 13, pulse: 1.8 }
    ]
  },
  {
    level: 5,
    name: "Grand Herbarium Finale",
    tideDuration: 12,
    route: [
      { x: 112, y: 310, label: "SOURCE" },
      { x: 225, y: 420, label: "Q1" },
      { x: 375, y: 195, label: "Q2" },
      { x: 525, y: 415, label: "Q3" },
      { x: 665, y: 200, label: "Q4" },
      { x: 788, y: 310, label: "TARGET" }
    ],
    stationCount: 4,
    spores: [
      { x: 300, y: 360, minY: 220, maxY: 405, vy: -32, radius: 13, pulse: 0 },
      { x: 595, y: 255, minY: 220, maxY: 405, vy: 34, radius: 13, pulse: 1.4 }
    ]
  }
];
