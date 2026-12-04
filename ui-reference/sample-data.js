window.sampleTrip = {
  "provenance": "Synthetic timetable, station geometry, inventory and fares. Coordinates are approximate city centres, not entrance or stopping coordinates.",
  "date": "2027-01-29",
  "zone": "Asia/Kolkata",
  "clock": "07:35",
  "stations": [
    [
      "B",
      "Boisar",
      19.8,
      72.76
    ],
    [
      "S",
      "Surat",
      21.17,
      72.83
    ],
    [
      "A",
      "Ahmedabad",
      23.02,
      72.57
    ]
  ],
  "minimumInterchangeMinutes": 12,
  "services": [
    {
      "id": "H1",
      "railType": "bullet",
      "stops": [
        {
          "station": "B",
          "arr": null,
          "dep": "08:30"
        },
        {
          "station": "S",
          "arr": "09:40",
          "dep": "09:43"
        },
        {
          "station": "A",
          "arr": "11:00",
          "dep": null
        }
      ],
      "segmentFares": [
        500,
        700
      ]
    },
    {
      "id": "H2",
      "railType": "bullet",
      "stops": [
        {
          "station": "B",
          "arr": null,
          "dep": "09:00"
        },
        {
          "station": "S",
          "arr": "10:10",
          "dep": null
        }
      ],
      "segmentFares": [
        400
      ]
    },
    {
      "id": "H3",
      "railType": "bullet",
      "stops": [
        {
          "station": "S",
          "arr": null,
          "dep": "10:30"
        },
        {
          "station": "A",
          "arr": "12:15",
          "dep": null
        }
      ],
      "segmentFares": [
        580
      ]
    },
    {
      "id": "R1",
      "railType": "regular",
      "stops": [
        {
          "station": "B",
          "arr": null,
          "dep": "07:45"
        },
        {
          "station": "S",
          "arr": "09:15",
          "dep": null
        }
      ],
      "segmentFares": [
        160
      ]
    },
    {
      "id": "R2",
      "railType": "regular",
      "stops": [
        {
          "station": "B",
          "arr": null,
          "dep": "08:10"
        },
        {
          "station": "S",
          "arr": "10:20",
          "dep": "10:30"
        },
        {
          "station": "A",
          "arr": "13:40",
          "dep": null
        }
      ],
      "segmentFares": [
        210,
        240
      ]
    }
  ],
  "defaultService": "H1",
  "formation": [
    "C1",
    "C2",
    "C3",
    "C4"
  ],
  "initialPlatform": 1,
  "platformZoneOrder": {
    "1": [
      "C",
      "D",
      "E",
      "F"
    ],
    "2": [
      "A",
      "B",
      "C",
      "D"
    ]
  },
  "seatLayout": {
    "rows": [
      11,
      12,
      13,
      14
    ],
    "letters": [
      "A",
      "B",
      "C",
      "D"
    ],
    "aisleBetween": [
      "B",
      "C"
    ],
    "windows": [
      "A",
      "D"
    ]
  },
  "defaultSeat": "C2/12A",
  "boardingOpens": "08:05",
  "boardingCloses": "08:25",
  "access": {
    "walkToStopMinutes": 6,
    "boardingAllowanceAtStopMinutes": 2,
    "busArrivalsAtEastEntrance": [
      "07:58",
      "08:12",
      "08:22"
    ],
    "busDepartures": [
      "07:43",
      "07:57",
      "08:07"
    ]
  },
  "stationMap": {
    "nodes": {
      "east": [
        45,
        170
      ],
      "parking": [
        40,
        235
      ],
      "taxi": [
        40,
        105
      ],
      "security": [
        150,
        170
      ],
      "stairs": [
        250,
        125
      ],
      "lift": [
        250,
        215
      ],
      "concourse": [
        350,
        170
      ],
      "help": [
        150,
        228
      ],
      "wc": [
        350,
        235
      ],
      "g1": [
        450,
        105
      ],
      "g2": [
        450,
        215
      ],
      "p1C": [
        505,
        65
      ],
      "p1D": [
        555,
        65
      ],
      "p1E": [
        605,
        65
      ],
      "p1F": [
        655,
        65
      ],
      "p2A": [
        505,
        265
      ],
      "p2B": [
        555,
        265
      ],
      "p2C": [
        605,
        265
      ],
      "p2D": [
        655,
        265
      ],
      "water": [
        350,
        100
      ]
    },
    "edges": [
      [
        "east",
        "security",
        2,
        true
      ],
      [
        "parking",
        "east",
        2,
        true
      ],
      [
        "taxi",
        "east",
        2,
        true
      ],
      [
        "security",
        "help",
        1,
        true
      ],
      [
        "security",
        "stairs",
        1,
        false
      ],
      [
        "stairs",
        "concourse",
        1,
        false
      ],
      [
        "security",
        "lift",
        2,
        true
      ],
      [
        "lift",
        "concourse",
        2,
        true
      ],
      [
        "concourse",
        "wc",
        1,
        true
      ],
      [
        "concourse",
        "g1",
        2,
        true
      ],
      [
        "concourse",
        "g2",
        3,
        true
      ],
      [
        "g1",
        "p1C",
        2,
        true
      ],
      [
        "g1",
        "p1D",
        1,
        true
      ],
      [
        "g1",
        "p1E",
        2,
        true
      ],
      [
        "g1",
        "p1F",
        2,
        true
      ],
      [
        "g2",
        "p2A",
        2,
        true
      ],
      [
        "g2",
        "p2B",
        1,
        true
      ],
      [
        "g2",
        "p2C",
        2,
        true
      ],
      [
        "g2",
        "p2D",
        2,
        true
      ],
      [
        "concourse",
        "water",
        1,
        true
      ]
    ],
    "edgeColumns": [
      "from",
      "to",
      "minutes",
      "stepFree"
    ],
    "bidirectional": true
  },
  "events": [
    [
      "08:00",
      "departure_in_30"
    ],
    [
      "08:05",
      "boarding_open"
    ],
    [
      "08:10",
      "platform_change",
      2
    ],
    [
      "09:30",
      "delay_minutes",
      5
    ],
    [
      "10:55",
      "destination_approaching"
    ],
    [
      "11:05",
      "arrival"
    ]
  ],
  "splitSeatVariant": {
    "service": "H1",
    "fixtureOverride": "Block all seats on both segments except C2/12A on B-S and C2/14A on S-A.",
    "expected": "One same-train seat change at Surat; offer only when accepted."
  },
  "arrival": {
    "exit": "Exit 2",
    "pickup": "Bay B",
    "minutes": 4
  }
};
