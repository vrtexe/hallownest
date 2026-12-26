/**
 * @template {unknown | undefined | null} T
 * @param {boolean | T} condition
 * @param {string} [message]
 * @returns {asserts condition}
 */
export function assert(condition, message) {
  if (!condition) {
    throw new Error(message ?? "Assertion failed");
  }
}

/**
 * Fetch a JSON file. Rejects when the response is not OK.
 *
 * @template T
 * @param {string} link
 * @returns {Promise<T>}
 */
export async function fetchData(link) {
  const response = await fetch(link);
  if (!response.ok) throw new Error(`${link} did not load (status ${response.status})`);
  return await response.json();
}
