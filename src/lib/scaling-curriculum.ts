import type { CuratedLesson } from './safety-curriculum';

export const SCALING_CURRICULUM: CuratedLesson[] = [
  {
    "module": {
      "id": "rollup-publication-clock",
      "title": "When does a rollup transaction reach Ethereum?",
      "description": "Trace one payment from rollup inclusion to Ethereum finality.",
      "whyItMatters": "A wallet can show a transaction long before its rollup data reaches Ethereum.",
      "objectives": [
        "Trace one payment from rollup inclusion to Ethereum finality."
      ],
      "estimatedMinutes": 5,
      "difficulty": "beginner",
      "tags": [
        "ethereum-scaling",
        "ethereum",
        "rollups"
      ]
    },
    "relatedLessons": [
      "rollup-capacity-gauges",
      "gossip-block-delivery"
    ],
    "intro": "A wallet can show a transaction long before its rollup data reaches Ethereum.",
    "concepts": [
      {
        "title": "Inclusion",
        "explanation": "The rollup records your transaction in a local block. You can already see a receipt."
      },
      {
        "title": "Publication",
        "explanation": "A batch containing that block’s data appears on Ethereum. During the December 23 X Layer mainnet incident the peak-window median wait for publication reached 50 minutes and 7.5 seconds, versus 56.5 seconds in the baseline."
      },
      {
        "title": "Finality",
        "explanation": "Ethereum consensus later finalizes the block carrying the batch. The incident study reconstructed publication from chain records. It could not see exactly when an individual wallet updated."
      }
    ],
    "practicalExample": "Suppose your receipt appears at noon, its batch appears at 12:08, and the Ethereum block finalizes at 12:21.",
    "quickActions": [
      "Sketch the three events on a timeline. Circle the two timestamps you would subtract to measure publication delay."
    ],
    "summary": "A batch containing that block’s data appears on Ethereum. During the December 23 X Layer mainnet incident the peak-window median wait for publication reached 50 minutes and 7.5 seconds, versus 56.5 seconds in the baseline.",
    "quiz": [
      {
        "question": "What publication delay does the example show?",
        "options": [
          "8 minutes",
          "13 minutes",
          "21 minutes"
        ],
        "correctIndex": 0,
        "explanation": "12:08 minus noon is eight minutes. Finality arrives later."
      }
    ],
    "sources": [
      {
        "label": "X Layer mainnet incident analysis · December 25, 2026",
        "url": "https://ethresear.ch/t/a-dos-with-no-attacker-two-inscription-mints-left-x-layer-128-mb-behind/26545"
      }
    ]
  },
  {
    "module": {
      "id": "rollup-capacity-gauges",
      "title": "Read both rollup capacity gauges",
      "description": "Diagnose a publication backlog using data capacity and execution gas.",
      "whyItMatters": "A dashboard showing spare execution capacity can miss the resource delaying ordinary payments.",
      "objectives": [
        "Diagnose a publication backlog using data capacity and execution gas."
      ],
      "estimatedMinutes": 8,
      "difficulty": "intermediate",
      "tags": [
        "ethereum-scaling",
        "ethereum",
        "rollups"
      ]
    },
    "relatedLessons": [
      "rollup-publication-clock",
      "gossip-block-delivery"
    ],
    "intro": "A dashboard showing spare execution capacity can miss the resource delaying ordinary payments.",
    "concepts": [
      {
        "title": "Two budgets",
        "explanation": "Execution gas measures work done by transactions. Publication also consumes data capacity. A block can approach one limit while leaving room in the other."
      },
      {
        "title": "Mainnet evidence",
        "explanation": "Across 11,126 X Layer blocks and 920 Ethereum blocks, the author found 33 rollup blocks at or above 99% of estimated data capacity with execution gas at only 13.46–19.38%."
      },
      {
        "title": "Who waited?",
        "explanation": "42,187 ordinary transactions in blocks containing neither mint waited at least 30 minutes. The reconstruction covers two bursts on one chain. Publication gives a lower bound on when a node could recognize a block as safe."
      }
    ],
    "practicalExample": "Draw two gauges for a sample block using 19% execution gas and 99% estimated data capacity.",
    "quickActions": [
      "Label the tighter budget. To check whether a queue is growing, compare inclusion-to-publication delays for successive batches."
    ],
    "summary": "Across 11,126 X Layer blocks and 920 Ethereum blocks, the author found 33 rollup blocks at or above 99% of estimated data capacity with execution gas at only 13.46–19.38%.",
    "quiz": [
      {
        "question": "Which observation best supports a growing publication backlog?",
        "options": [
          "Low execution gas alone",
          "Increasing inclusion-to-publication delays",
          "A higher wallet balance"
        ],
        "correctIndex": 1,
        "explanation": "A widening time gap directly tracks how far publication trails inclusion."
      }
    ],
    "sources": [
      {
        "label": "X Layer mainnet incident analysis · December 25, 2026",
        "url": "https://ethresear.ch/t/a-dos-with-no-attacker-two-inscription-mints-left-x-layer-128-mb-behind/26545"
      }
    ]
  },
  {
    "module": {
      "id": "gossip-block-delivery",
      "title": "Do fewer block copies mean faster delivery?",
      "description": "Design a controlled comparison of block propagation on a development network.",
      "whyItMatters": "Redundant deliveries consume bandwidth. A bandwidth saving and a latency improvement require separate measurements.",
      "objectives": [
        "Design a controlled comparison of block propagation on a development network."
      ],
      "estimatedMinutes": 12,
      "difficulty": "advanced",
      "tags": [
        "ethereum-scaling",
        "ethereum",
        "networking"
      ]
    },
    "relatedLessons": [
      "rollup-publication-clock",
      "rollup-capacity-gauges"
    ],
    "intro": "Redundant deliveries consume bandwidth. A bandwidth saving and a latency improvement require separate measurements.",
    "concepts": [
      {
        "title": "Measured on a devnet",
        "explanation": "On orb-devnet-1, a home node limited to 25 Mbps down and 10 Mbps up received 36–58% fewer block copies with Gossipsub-Plus across reported comparisons."
      },
      {
        "title": "Queue conditions matter",
        "explanation": "The roughly 1.4-second earlier arrival was observed with fair queueing. Peers varied between measurement periods. The PushPull experiment used four compatible peers, and network-wide projections relied on simulation."
      },
      {
        "title": "Deployment evidence",
        "explanation": "The report documents implementations exercised on a public development network. Mainnet activation of these variants is unverified."
      }
    ],
    "practicalExample": "Two trials reduce duplicate bytes equally. In one, slow arrivals improve. In the other, they take longer.",
    "quickActions": [
      "Alternate baseline and experimental runs with fixed peers, bandwidth and queue settings. Record duplicate bytes per block and the 95th percentile of arrival delay for each run."
    ],
    "summary": "The roughly 1.4-second earlier arrival was observed with fair queueing. Peers varied between measurement periods. The PushPull experiment used four compatible peers, and network-wide projections relied on simulation.",
    "quiz": [
      {
        "question": "Which result supports only the bandwidth claim?",
        "options": [
          "Fewer duplicate bytes with unchanged tail latency",
          "Earlier arrival with equal bytes",
          "A larger peer count alone"
        ],
        "correctIndex": 0,
        "explanation": "Lower duplicate traffic shows a bandwidth saving. An unchanged 95th percentile provides no evidence that slow arrivals improved."
      }
    ],
    "sources": [
      {
        "label": "Gossipsub-Plus and PushPull devnet measurements · December 31, 2026",
        "url": "https://ethresear.ch/t/pq-orbit-networking-making-room-for-larger-messages-with-gossipsub-plus-and-gossipsub-pushpull/26582"
      }
    ]
  }
];
