/**
 * Group points that lie closer than `size` to the first point of a group, so that no two groups overlap.
 *
 * @template {{ x: number, y: number }} T
 * @param {T[]} points in pixels
 * @param {number} size
 * @returns {T[][]} each group starts with the point that gives it its place
 */
export function stackPoints(points, size) {
  /** @type {Map<string, T[][]>} */
  const cells = new Map();
  /** @type {T[][]} */
  const groups = [];

  for (const point of points) {
    const column = Math.floor(point.x / size);
    const row = Math.floor(point.y / size);
    const near = [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].map((dy) => cells.get(`${column + dx},${row + dy}`) ?? []))
      .flat()
      .map((group) => ({ group, distance: distance(/** @type {T} */ (group[0]), point) }))
      .filter((candidate) => candidate.distance < size)
      .sort((a, b) => a.distance - b.distance)[0];
    if (near) {
      near.group.push(point);
      continue;
    }

    const group = [point];
    groups.push(group);
    const key = `${column},${row}`;
    cells.set(key, [...cells.get(key) ?? [], group]);
  }
  return groups;
}

/**
 * The larger of the two distances, because the markers of the groups are square.
 *
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 */
function distance(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
