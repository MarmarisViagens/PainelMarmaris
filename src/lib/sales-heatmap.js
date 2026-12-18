// Fold every event in the selected interval into its day-of-month and shift.
export function addHeatmapEvent(grid, eventDate, timeDate, start, end) {
  if (!(eventDate >= start && eventDate <= end)) return;
  const hour = timeDate.getHours();
  const shift = hour >= 6 && hour < 12 ? 0 : hour >= 12 && hour < 18 ? 1 : 2;
  const row = grid[shift];
  const day = eventDate.getDate() - 1;
  if (row && day < row.length) row[day]++;
}