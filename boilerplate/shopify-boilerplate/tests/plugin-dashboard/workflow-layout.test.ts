import { test, expect } from "bun:test";
import { layoutWhatsAppWorkflowMap } from "../../apps/admin/app/features/whatsapp-support/whatsapp-workflow-map-layout.mjs";
import fixture from "../whatsapp-automation/fixture.json";
test("map retains all routes and places every node once without overlapping cards", () => {
  const layout = layoutWhatsAppWorkflowMap(fixture.graph);
  expect(layout.positions.size).toBe(fixture.graph.nodes.length);
  const expected = fixture.graph.nodes.reduce(
    (sum, node: any) =>
      sum +
      (node.next ? 1 : 0) +
      (node.options?.length || 0) +
      Object.keys(node.outcomes || {}).length,
    0,
  );
  expect(layout.edges.length).toBe(expected);
  const positions = [...layout.positions.values()];
  for (let i = 0; i < positions.length; i++)
    for (let j = i + 1; j < positions.length; j++) {
      expect(
        Math.abs(positions[i].x - positions[j].x) >= layout.nodeWidth ||
          Math.abs(positions[i].y - positions[j].y) >= layout.nodeHeight,
      ).toBe(true);
    }
  for (const edge of layout.edges) {
    expect(layout.positions.has(edge.from)).toBe(true);
    expect(layout.positions.has(edge.to)).toBe(true);
  }
});
test("cycles, retries, shared targets and disconnected draft steps remain visible", () => {
  const graph = {
    entry: "start",
    handlers: { human: "human" },
    nodes: [
      {
        id: "start",
        type: "menu",
        options: [
          { id: "one", to: "input" },
          { id: "two", to: "human" },
        ],
      },
      {
        id: "input",
        type: "input",
        next: "human",
        outcomes: { invalid: "input", exhausted: "human" },
      },
      { id: "human", type: "handoff" },
      { id: "new_draft", type: "message", next: "start" },
    ],
  };
  const result = layoutWhatsAppWorkflowMap(graph);
  expect(result.positions.size).toBe(4);
  expect(result.edges).toContainEqual({
    from: "input",
    to: "input",
    label: "invalid",
  });
  expect(result.positions.get("input")!.x).toBeGreaterThan(
    result.positions.get("start")!.x,
  );
  expect(layoutWhatsAppWorkflowMap(graph)).toEqual(result);
});
