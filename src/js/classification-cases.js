// Bundled classification cases, generated from the sample console's own
// definitions (sample-ai-api-unified, classification_cases.py), so the two
// ask the same questions of the same inputs. Pictures are the sample's own
// originals, copied to src/assets/.
//
// kind: "choice" picks one option, "predicate" answers yes or no, "score"
// places the input on levels listed lowest first.

export const CASES = [
  {
    "key": "decade",
    "title": "Which decade said it?",
    "kind": "choice",
    "question": "Which decade's slang is this line written in?",
    "items": [
      {
        "label": "speakeasy",
        "text": "That flapper's the bee's knees. Meet me at the speakeasy, and don't be a wet blanket."
      },
      {
        "label": "love-in",
        "text": "Far out, man. Let's split this pad and catch the love-in at the park."
      },
      {
        "label": "the mall",
        "text": "Gag me with a spoon, the mall was totally grody. Like, whatever."
      },
      {
        "label": "ringtone",
        "text": "Burn me a CD with that ringtone on it, then text me on your Razr. I'm so over the MySpace drama."
      },
      {
        "label": "mixed up",
        "text": "Groovy, daddy-o, that's so fetch. Talk to the hand, it's giving retro."
      },
      {
        "label": "main character",
        "text": "No cap, that fit is giving main character energy. It's lowkey bussin."
      }
    ],
    "options": [
      {
        "value": "1920s",
        "description": "Jazz Age and Prohibition slang."
      },
      {
        "value": "1960s",
        "description": "Counterculture and hippie slang."
      },
      {
        "value": "1980s",
        "description": "Valley-girl and mall slang."
      },
      {
        "value": "2000s",
        "description": "Flip phones, burned CDs, early social networks."
      },
      {
        "value": "2020s",
        "description": "Gen Z internet slang."
      }
    ],
    "blurb": "Slang as a fingerprint: five eras, and one line that mixes them."
  },
  {
    "key": "statement",
    "title": "Where did the money go?",
    "kind": "choice",
    "question": "Which budget category does this bank statement line belong to?",
    "items": [
      {
        "label": "Trader Joe's",
        "text": "2026-11-02, TRADER JOE'S #552 OAKLAND CA, -84.17"
      },
      {
        "label": "Blue Bottle",
        "text": "2026-11-03, SQ *BLUE BOTTLE COFFEE, -6.50"
      },
      {
        "label": "Clipper",
        "text": "2026-11-04, BART CLIPPER RELOAD, -40.00"
      },
      {
        "label": "payroll",
        "text": "2026-11-05, ACME CORP PAYROLL DIRECT DEP, +3812.44"
      },
      {
        "label": "Spotify",
        "text": "2026-11-07, SPOTIFY P1A2B3 STOCKHOLM SE, -11.99"
      },
      {
        "label": "United",
        "text": "2026-11-09, UNITED 0162345 HOUSTON TX, -412.30"
      },
      {
        "label": "Zelle",
        "text": "2026-11-10, ZELLE TO J RIVERA, -60.00"
      }
    ],
    "options": [
      {
        "value": "groceries",
        "description": "Supermarkets and food shopping."
      },
      {
        "value": "dining",
        "description": "Restaurants, cafes, takeout."
      },
      {
        "value": "transport",
        "description": "Transit, rideshare, fuel, parking."
      },
      {
        "value": "subscriptions",
        "description": "Recurring digital services."
      },
      {
        "value": "travel",
        "description": "Flights, hotels, car rental."
      },
      {
        "value": "income",
        "description": "Money coming in."
      },
      {
        "value": "transfer",
        "description": "Money sent to a person or between accounts."
      }
    ],
    "blurb": "Raw statement rows, merchant codes and all, sorted into a budget."
  },
  {
    "key": "sarcasm",
    "title": "Is it sarcastic?",
    "kind": "predicate",
    "question": "Is the reviewer being sarcastic?",
    "items": [
      {
        "label": "Monday update",
        "text": "Oh great, another update that moved every button. Exactly what my Monday needed."
      },
      {
        "label": "battery",
        "text": "Battery lasts two full days. I keep forgetting where the charger is."
      },
      {
        "label": "waterproof",
        "text": "Love how the 'waterproof' case filled up like an aquarium on its first swim."
      },
      {
        "label": "five stars",
        "text": "Five stars. Arrived early, fits perfectly, and my dog has stopped stealing it."
      },
      {
        "label": "support",
        "text": "Wow, it only took support three weeks to tell me to restart it. Genius."
      }
    ],
    "blurb": "Praise and sarcasm use the same words. The probability shows how sure the model is."
  },
  {
    "key": "pager",
    "title": "Page someone at 3 a.m.?",
    "kind": "predicate",
    "question": "Should this log line wake the on-call engineer at 3 a.m.?",
    "items": [
      {
        "label": "payments",
        "text": "ERROR payments-api: 37% of card charges failing (5xx from processor) for 6 min"
      },
      {
        "label": "disk",
        "text": "WARN build-cache-02: disk 71% full, growing 0.4%/day"
      },
      {
        "label": "deploy",
        "text": "INFO deploy: checkout-web v2026.12.08 rolled out to 100%"
      },
      {
        "label": "certificate",
        "text": "ERROR auth: TLS certificate for login.example.com expires in 46 hours"
      },
      {
        "label": "database",
        "text": "CRIT db-primary: primary unreachable for 90s, automatic failover not started"
      }
    ],
    "blurb": "Severity labels lie. Which lines are worth waking someone up for?"
  },
  {
    "key": "cat",
    "title": "Would a cat knock it off the table?",
    "kind": "predicate",
    "question": "Would a typical house cat knock this object off the table?",
    "items": [
      {
        "label": "glass of water",
        "text": "A full glass of water at the very edge of the table, next to your laptop."
      },
      {
        "label": "anvil",
        "text": "A 20 kg cast-iron anvil in the middle of the table."
      },
      {
        "label": "rolling pen",
        "text": "A single pen, rolling slowly, while you look the cat in the eye and say 'don't'."
      },
      {
        "label": "cucumber",
        "text": "A bowl of cucumber slices."
      },
      {
        "label": "car keys",
        "text": "Your car keys, five minutes before you need to leave."
      }
    ],
    "blurb": "No right answers, just probabilities."
  },
  {
    "key": "spice",
    "title": "How spicy does it sound?",
    "kind": "score",
    "question": "How spicy will this dish be?",
    "items": [
      {
        "label": "egg noodles",
        "text": "Buttered egg noodles with parmesan and a whisper of black pepper."
      },
      {
        "label": "tikka masala",
        "text": "Chicken tikka masala, house style, with a gentle Kashmiri chili warmth."
      },
      {
        "label": "dan dan",
        "text": "Sichuan dan dan noodles: chili oil, mala peppercorns, numbing heat."
      },
      {
        "label": "phaal",
        "text": "Phaal curry with ghost pepper and scotch bonnet. Waiver required."
      }
    ],
    "options": [
      {
        "value": "mild",
        "description": "No noticeable heat."
      },
      {
        "value": "medium",
        "description": "Warm, comfortable heat."
      },
      {
        "value": "hot",
        "description": "Strong heat most people notice."
      },
      {
        "value": "volcanic",
        "description": "Extreme heat; a challenge dish."
      }
    ],
    "blurb": "Menu copy placed on a four-step heat scale."
  },
  {
    "key": "pump",
    "title": "How healthy is pump P-7?",
    "kind": "score",
    "question": "Pump P-7 normally runs at 1450-1500 rpm, with vibration under 2.8 mm/s and bearing temperature under 70 C. How healthy is it, given this reading?",
    "items": [
      {
        "label": "08:00",
        "text": "{\"rpm\": 1478, \"vibration_mm_s\": 1.9, \"bearing_temp_c\": 58}"
      },
      {
        "label": "12:00",
        "text": "{\"rpm\": 1466, \"vibration_mm_s\": 3.4, \"bearing_temp_c\": 66}"
      },
      {
        "label": "16:00",
        "text": "{\"rpm\": 1391, \"vibration_mm_s\": 6.2, \"bearing_temp_c\": 81}"
      },
      {
        "label": "20:00",
        "text": "{\"rpm\": 1102, \"vibration_mm_s\": 11.8, \"bearing_temp_c\": 104, \"note\": \"grinding noise\"}"
      }
    ],
    "options": [
      {
        "value": "healthy",
        "description": "Every reading in range."
      },
      {
        "value": "watch",
        "description": "One reading drifting out of range."
      },
      {
        "value": "service soon",
        "description": "Several readings out of range."
      },
      {
        "value": "stop now",
        "description": "Readings suggest imminent failure."
      }
    ],
    "blurb": "Sensor JSON against a stated normal range, read as a maintenance call."
  },
  {
    "key": "chart",
    "title": "Read the chart",
    "kind": "choice",
    "question": "Which pattern do these quarterly bar heights show?",
    "items": [
      {
        "label": "chart A",
        "image": "assets/classify/chart_rising.png"
      },
      {
        "label": "chart B",
        "image": "assets/classify/chart_falling.png"
      },
      {
        "label": "chart C",
        "image": "assets/classify/chart_flat.png"
      },
      {
        "label": "chart D",
        "image": "assets/classify/chart_volatile.png"
      }
    ],
    "options": [
      {
        "value": "rising",
        "description": "Bars mostly grow from left to right."
      },
      {
        "value": "falling",
        "description": "Bars mostly shrink from left to right."
      },
      {
        "value": "flat",
        "description": "Bars stay about the same height."
      },
      {
        "value": "volatile",
        "description": "Bars swing up and down with no steady direction."
      }
    ],
    "describe": "List each bar's height from left to right as a rough percentage of the chart's height, with its label. Report the numbers only; do not describe a trend or pattern.",
    "blurb": "The describer reads off bar heights; the classifier names the pattern."
  },
  {
    "key": "traffic",
    "title": "What does the signal say?",
    "kind": "choice",
    "question": "What should a driver approaching this traffic signal do?",
    "items": [
      {
        "label": "signal 1",
        "image": "assets/classify/light_red.png"
      },
      {
        "label": "signal 2",
        "image": "assets/classify/light_amber.png"
      },
      {
        "label": "signal 3",
        "image": "assets/classify/light_green.png"
      },
      {
        "label": "signal 4",
        "image": "assets/classify/light_dark.png"
      }
    ],
    "options": [
      {
        "value": "stop",
        "description": "The red lamp is lit."
      },
      {
        "value": "prepare to stop",
        "description": "The amber lamp is lit."
      },
      {
        "value": "go",
        "description": "The green lamp is lit."
      },
      {
        "value": "treat as all-way stop",
        "description": "No lamp is lit; the signal is out."
      }
    ],
    "describe": "Describe this traffic signal: for each lamp from top to bottom, say whether it is lit and what color it is. Do not say what a driver should do.",
    "blurb": "Includes a signal that is out, which has its own rule."
  },
  {
    "key": "fuel",
    "title": "How much fuel is left?",
    "kind": "score",
    "question": "How full is the fuel tank?",
    "items": [
      {
        "label": "gauge 1",
        "image": "assets/classify/gauge_low.png"
      },
      {
        "label": "gauge 2",
        "image": "assets/classify/gauge_half.png"
      },
      {
        "label": "gauge 3",
        "image": "assets/classify/gauge_full.png"
      }
    ],
    "options": [
      {
        "value": "empty",
        "description": "Needle at or near E."
      },
      {
        "value": "quarter",
        "description": "About a quarter tank."
      },
      {
        "value": "half",
        "description": "About half a tank."
      },
      {
        "value": "three quarters",
        "description": "About three quarters of a tank."
      },
      {
        "value": "full",
        "description": "Needle at or near F."
      }
    ],
    "describe": "Describe where the needle of this gauge points, relative to the E and F marks and the tick marks between them. Report the position only.",
    "blurb": "A needle position on a five-step scale."
  },
  {
    "key": "postcard",
    "title": "Postcard-worthy?",
    "kind": "predicate",
    "question": "Would this picture work as a scenic travel postcard?",
    "items": [
      {
        "label": "sunset",
        "image": "assets/sunset_mountains.png"
      },
      {
        "label": "shapes",
        "image": "assets/red_circle_blue_square.png"
      },
      {
        "label": "night shapes",
        "image": "assets/green_triangle_yellow_star.png"
      }
    ],
    "describe": "Describe what this picture shows: the scene, the colors, and the mood.",
    "blurb": "A judgment call on the app's three original sample pictures."
  }
];
