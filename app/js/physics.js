/* Generated from hvacdesign/physics.json by tools/generate_physics.py. Do not edit by hand.
   Edit the JSON file, run the generator, and commit both. See docs/physics.md. */
const LV_PHYSICS = {
  "defaults": {
    "cap": 3.5,
    "kwh": 16.4,
    "loss": 1.6,
    "chg": 0,
    "dis": 0,
    "hys": 7,
    "sensor": 30,
    "sb": 10,
    "sbp": 1,
    "kind": "basin",
    "pw": 0.05
  },
  "water_cp_kj_per_litre_k": 4.186,
  "nominal_dt_k": 47,
  "loss_dt_k": 37,
  "layers": 12,
  "ambient_c": 18,
  "climates": {
    "cold": {
      "name": "Cold winter −4 °C",
      "mean_c": -4,
      "amp_c": 4,
      "mains_c": 6
    },
    "winter": {
      "name": "Winter 3 °C",
      "mean_c": 3,
      "amp_c": 4.5,
      "mains_c": 8
    },
    "mild": {
      "name": "Mild 10 °C",
      "mean_c": 10,
      "amp_c": 5,
      "mains_c": 11
    },
    "summer": {
      "name": "Summer 23 °C",
      "mean_c": 23,
      "amp_c": 6,
      "mains_c": 16
    }
  },
  "outlets": [
    {
      "kind": "basin",
      "name": "Kitchen / basin",
      "flow_lpm": 5,
      "target_c": 45,
      "color": "#12a5a0"
    },
    {
      "kind": "shower",
      "name": "Shower",
      "flow_lpm": 9,
      "target_c": 40,
      "color": "#6a4fd8"
    }
  ],
  "draws": [
    [
      400,
      6,
      1
    ],
    [
      415,
      6,
      1
    ],
    [
      435,
      2,
      0
    ],
    [
      450,
      3,
      0
    ],
    [
      730,
      5,
      0
    ],
    [
      780,
      1,
      0
    ],
    [
      1075,
      6,
      0
    ],
    [
      1110,
      7,
      1
    ],
    [
      1140,
      8,
      0
    ],
    [
      1215,
      6,
      1
    ],
    [
      1260,
      3,
      0
    ],
    [
      1330,
      2,
      0
    ]
  ],
  "roles_by_glyph": {
    "ashp": "src",
    "tank": "store",
    "pump": "mover",
    "dhw": "sink"
  },
  "roles_by_type": {
    "air-to-water-heat-pump": "src",
    "ashp": "src",
    "hot-water-cylinder": "store",
    "tank": "store",
    "circulator-pump": "mover",
    "pump": "mover",
    "hot-water-tap": "sink",
    "dhw": "sink"
  },
  "physics": {
    "outdoor": {
      "peak_hour": 15,
      "ripple_amp_c": 0.8,
      "ripple_rate": 1.3,
      "ripple_phase": 1
    },
    "heat_pump": {
      "condenser_approach_k": 5,
      "evaporator_approach_k": 6,
      "capacity_air": {
        "reference_c": 7,
        "slope_per_c": 0.028,
        "min_factor": 0.5,
        "max_factor": 1.25
      },
      "capacity_water": {
        "reference_c": 40,
        "slope_per_c": 0.008,
        "min_factor": 0.7,
        "max_factor": 1.1
      },
      "cop": {
        "factor": 0.42,
        "min": 1.3,
        "max": 5,
        "lift_floor_k": 8
      }
    },
    "tank": {
      "initial_c": 48,
      "max_c": 62,
      "heat_layers": 4,
      "substeps_per_minute": 4,
      "mix_passes": 6,
      "supply_offset_c": 8
    },
    "control": {
      "min_on_min": 8,
      "min_off_min": 3,
      "stop_stage_k": 3,
      "bottom_stop_offset_c": 3,
      "bottom_stop_c": 59,
      "start_stage_k": 4
    },
    "defrost": {
      "below_c": 5,
      "after_run_min": 45,
      "duration_min": 4,
      "power_fraction_of_rated": 0.22
    },
    "taps": {
      "stagger_min": 11,
      "lukewarm_k": 3
    }
  }
};
