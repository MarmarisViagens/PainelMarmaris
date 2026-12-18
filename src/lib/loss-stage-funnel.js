// Counts arrive aggregated over the complete selected period, before the list limit.
export function buildLossStageFunnel(stages, counts) {
  const byName = new Map(counts);
  const ordered = stages.filter((stage) => ![142, 143].includes(Number(stage.id)));
  const known = new Set(ordered.map((stage) => stage.name));
  const entries = ordered.map((stage) => ({ id: stage.id, name: stage.name, count: byName.get(stage.name) ?? 0 }));
  for (const [name, count] of counts) {
    if (!known.has(name)) entries.push({ id: `unknown-${name}`, name, count });
  }
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  const max = Math.max(0, ...entries.map((stage) => stage.count));
  return { total, stages: entries.map((stage) => ({ ...stage, percent: total ? stage.count / total * 100 : 0, highest: max > 0 && stage.count === max })) };
}