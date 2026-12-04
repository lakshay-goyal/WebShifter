// Run with: node --test modules/whatsapp-automation/tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { layoutWhatsAppWorkflowMap } from "../assets/whatsapp-workflow-map-layout.mjs";

const fixture = JSON.parse(
  readFileSync(new URL("./fixture.json", import.meta.url), "utf8"),
);

test("map retains all routes and places every node once without overlapping cards", () => {
  const layout = layoutWhatsAppWorkflowMap(fixture.graph);
  assert.equal(layout.positions.size, fixture.graph.nodes.length);
  const expected = fixture.graph.nodes.reduce(
    (sum, node) =>
      sum +
      (node.next ? 1 : 0) +
      (node.options?.length || 0) +
      Object.keys(node.outcomes || {}).length,
    0,
  );
  assert.equal(layout.edges.length, expected);
  const positions = [...layout.positions.values()];
  for (let i = 0; i < positions.length; i++)
    for (let j = i + 1; j < positions.length; j++)
      assert.ok(
        Math.abs(positions[i].x - positions[j].x) >= layout.nodeWidth ||
          Math.abs(positions[i].y - positions[j].y) >= layout.nodeHeight,
        `cards ${i} and ${j} overlap`,
      );
  for (const edge of layout.edges) {
    assert.ok(layout.positions.has(edge.from), `missing ${edge.from}`);
    assert.ok(layout.positions.has(edge.to), `missing ${edge.to}`);
  }
  for (const position of positions) {
    assert.ok(position.x + layout.nodeWidth <= layout.width);
    assert.ok(position.y + layout.nodeHeight <= layout.height);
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
  assert.equal(result.positions.size, 4);
  assert.ok(
    result.edges.some(
      (edge) =>
        edge.from === "input" &&
        edge.to === "input" &&
        edge.label === "invalid" &&
        Object.keys(edge).length === 3,
    ),
  );
  assert.ok(result.positions.get("input").x > result.positions.get("start").x);
  assert.deepEqual(layoutWhatsAppWorkflowMap(graph), result);
});

test("the entry step is drawn first in its column and edges to unknown steps are kept", () => {
  const graph = {
    entry: "b",
    handlers: {},
    nodes: [
      { id: "a", type: "message", next: "missing" },
      { id: "b", type: "end" },
    ],
  };
  const result = layoutWhatsAppWorkflowMap(graph);
  assert.equal(result.positions.get("b").y, 50);
  assert.ok(result.positions.get("a").y > result.positions.get("b").y);
  assert.deepEqual(result.edges, [
    { from: "a", to: "missing", label: "Continue" },
  ]);
});
