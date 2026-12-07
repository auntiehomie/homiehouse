import {
  normalizeStoryboard,
  repairStoryboard,
  STORYBOARD_INSTRUCTIONS,
} from "@/lib/lesson-storyboard";

const card =
  "When a node requests a CID, the network fetches the chunks that match the hash, guaranteeing integrity.";

const state = (id: string, x: number, visible = true, tone = "neutral") => ({
  id,
  x,
  y: 50,
  amount: 1,
  visible,
  tone,
});

// The shape the model is now asked for: steps in order, actors revealed as they
// matter, and arrows for what travels between them.
const plan = {
  source: card,
  layout: "storyboard",
  actors: [
    { id: "Node", label: "Your node", shape: "server" },
    { id: "network", label: "Network", shape: "network" },
    { id: "chunks", label: "Chunks", shape: "block" },
  ],
  frames: [
    {
      narration: "A node asks for content by its CID.",
      states: [
        state("Node", 15),
        state("network", 50, false),
        state("chunks", 85, false),
      ],
    },
    {
      narration: "The request goes out to the network.",
      states: [
        state("Node", 15),
        state("network", 50),
        state("chunks", 85, false),
      ],
      flows: [
        { from: "Node", to: "network" },
        { from: "Node", to: "chunks" },
      ],
    },
    {
      narration: "Only chunks whose hash matches the CID come back.",
      states: [
        state("Node", 15),
        state("network", 50),
        state("chunks", 85, true, "good"),
      ],
      flows: [
        { from: "chunks", to: "Node" },
        { from: "chunks", to: "chunks" },
        { from: "ghost", to: "Node" },
      ],
    },
    {
      narration: "The node checks the hash, so the data is intact.",
      states: [
        state("Node", 15, true, "good"),
        state("network", 50),
        state("chunks", 85, true, "good"),
      ],
      flows: [{ from: "chunks", to: "Node" }],
    },
  ],
};

describe("storyboard flows", () => {
  it("keeps valid flows, maps ids, and drops ones to hidden, missing or the same actor", () => {
    const repaired = repairStoryboard(plan, card)!;
    expect(repaired).toBeDefined();
    expect(repaired.actors[0].id).toBe("node");
    expect(repaired.frames[0].flows).toBeUndefined();
    // chunks is still hidden in frame 2, so only node → network survives.
    expect(repaired.frames[1].flows).toEqual([{ from: "node", to: "network" }]);
    expect(repaired.frames[2].flows).toEqual([{ from: "chunks", to: "node" }]);
    // Survives the strict validator unchanged.
    expect(
      normalizeStoryboard(repaired as unknown as Record<string, unknown>, card),
    ).toEqual(repaired);
  });

  it("counts a new flow as a change, so a step that only sends something is kept", () => {
    const repaired = repairStoryboard(plan, card)!;
    // Frame 4 changes only tone plus a flow; it must not be folded away.
    expect(repaired.frames).toHaveLength(4);
    expect(repaired.frames[3].narration).toContain("checks the hash");
  });

  it("asks for ordered layout, progressive reveal and flows", () => {
    expect(STORYBOARD_INSTRUCTIONS).toMatch(/flows is 0-3 objects \{from,to\}/);
    expect(STORYBOARD_INSTRUCTIONS).toMatch(/Reveal actors progressively/);
    expect(STORYBOARD_INSTRUCTIONS).toMatch(/server for one node/);
    expect(STORYBOARD_INSTRUCTIONS).toMatch(/never an outcome/);
  });
});
