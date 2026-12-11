import {
  markNodeHealthy,
  markNodeUnhealthy,
  nodeLatencyMs,
  preferHealthy,
  resetNodeHealth,
  SLOW_NODE_MS,
} from "@/lib/hypersnap-nodes";

const nodes = [
  "https://personal.test",
  "https://haatz.test",
  "https://extra.test",
];
const order = () => preferHealthy(nodes, (url) => url);

describe("Hypersnap node ranking", () => {
  beforeEach(() => resetNodeHealth());

  it("keeps the configured order while every node is answering well", () => {
    markNodeHealthy(nodes[0], 300);
    markNodeHealthy(nodes[1], 100);
    expect(order()).toEqual(nodes);
  });

  it("moves a consistently slow node behind faster healthy ones, ahead of failed ones", () => {
    for (let i = 0; i < 5; i++) markNodeHealthy(nodes[0], SLOW_NODE_MS * 3);
    markNodeUnhealthy(nodes[2]);
    expect(order()).toEqual([
      "https://haatz.test",
      "https://personal.test",
      "https://extra.test",
    ]);
  });

  it("lets a node recover as fast answers bring its average down", () => {
    markNodeHealthy(nodes[0], SLOW_NODE_MS * 2);
    expect(order()[0]).toBe("https://haatz.test");
    for (let i = 0; i < 10; i++) markNodeHealthy(nodes[0], 200);
    expect(nodeLatencyMs(nodes[0])!).toBeLessThan(SLOW_NODE_MS);
    expect(order()[0]).toBe("https://personal.test");
  });
});
