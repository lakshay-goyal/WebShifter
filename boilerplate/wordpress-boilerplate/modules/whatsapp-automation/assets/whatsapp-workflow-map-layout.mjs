/** Deterministic layered layout. Every declared route is retained, including retries and fallbacks. */
export function layoutWhatsAppWorkflowMap(graph) {
  const nodes = graph.nodes,
    byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = nodes.flatMap((node) => [
    ...(node.next
      ? [
          {
            from: node.id,
            to: node.next,
            label: node.type === "input" ? "Valid reply" : "Continue",
          },
        ]
      : []),
    ...(node.options || []).map((option) => ({
      from: node.id,
      to: option.to,
      label: option.id,
      choice: option.id,
    })),
    ...Object.entries(node.outcomes || {}).map(([label, to]) => ({
      from: node.id,
      to,
      label: label.replaceAll("_", " "),
    })),
  ]);
  const outgoing = new Map(
    nodes.map((node) => [
      node.id,
      edges.filter((edge) => edge.from === node.id),
    ]),
  );
  const levels = new Map();
  const visit = (root) => {
    if (!byId.has(root) || levels.has(root)) return;
    levels.set(root, 0);
    const queue = [root];
    for (let index = 0; index < queue.length; index++) {
      const id = queue[index];
      for (const edge of outgoing.get(id) || []) {
        if (byId.has(edge.to) && !levels.has(edge.to)) {
          levels.set(edge.to, levels.get(id) + 1);
          queue.push(edge.to);
        }
      }
    }
  };
  visit(graph.entry);
  for (const id of Object.values(graph.handlers || {})) visit(id);
  for (const node of nodes) visit(node.id);
  const columns = new Map();
  for (const node of nodes) {
    const level = levels.get(node.id);
    if (!columns.has(level)) columns.set(level, []);
    columns.get(level).push(node);
  }
  const positions = new Map();
  const nodeWidth = 224,
    nodeHeight = 94,
    gapX = 156,
    gapY = 66;
  let maxRows = 1;
  for (const [level, column] of columns) {
    maxRows = Math.max(maxRows, column.length);
    column.sort((a, b) => a.id === graph.entry ? -1 : b.id === graph.entry ? 1 : 0);
    column.forEach((node, row) =>
      positions.set(node.id, {
        x: 40 + level * (nodeWidth + gapX),
        y: 50 + row * (nodeHeight + gapY),
      }),
    );
  }
  return {
    positions,
    edges,
    nodeWidth,
    nodeHeight,
    width: Math.max(620, 160 + columns.size * (nodeWidth + gapX) - gapX),
    height: Math.max(360, 100 + maxRows * (nodeHeight + gapY)),
  };
}
