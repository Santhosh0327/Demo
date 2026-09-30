/**
 * candidateDiff.ts
 *
 * Compares two candidate number sets (Previous Set vs New Set) by pocket membership.
 *
 * Set Mathematics:
 *  - Added numbers = New Set minus Previous Set
 *  - Removed numbers = Previous Set minus New Set
 *  - Unchanged numbers = Intersection (New Set ∩ Previous Set)
 */

export interface CandidateSetDiff {
  previousSet: string[];
  newSet: string[];
  added: string[];
  removed: string[];
  unchanged: string[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  hasChanges: boolean;
  isInitial: boolean;
}

/**
 * Normalizes pocket IDs to canonical string representations (e.g., 14 -> "14", "14" -> "14", "0" -> "0", "00" -> "00").
 */
export function normalizePocket(pocket: string | number | null | undefined): string {
  if (pocket == null) return '';
  const s = String(pocket).trim();
  if (s === '00') return '00';
  const num = parseInt(s, 10);
  if (!isNaN(num)) {
    return String(num);
  }
  return s;
}

/**
 * Compares a previous candidate pocket set with a new candidate pocket set.
 * Comparison is strictly by pocket number membership, NOT display position or order.
 * Uses canonical pocket representation (normalizePocket) so 14 and "14" compare equal.
 */
export function compareCandidateSets(
  previousSet: (string | number)[] | null | undefined,
  newSet: (string | number)[]
): CandidateSetDiff {
  const normNewSet = newSet.map(normalizePocket).filter((n) => n.length > 0);

  if (!previousSet || previousSet.length === 0) {
    return {
      previousSet: [],
      newSet: normNewSet,
      added: [],
      removed: [],
      unchanged: normNewSet,
      addedCount: 0,
      removedCount: 0,
      unchangedCount: normNewSet.length,
      hasChanges: false,
      isInitial: true,
    };
  }

  const normPrevSet = previousSet.map(normalizePocket).filter((n) => n.length > 0);

  const prevSetObj = new Set(normPrevSet);
  const newSetObj = new Set(normNewSet);

  const added = normNewSet.filter((num) => !prevSetObj.has(num));
  const removed = normPrevSet.filter((num) => !newSetObj.has(num));
  const unchanged = normNewSet.filter((num) => prevSetObj.has(num));

  const hasChanges = added.length > 0 || removed.length > 0;

  return {
    previousSet: normPrevSet,
    newSet: normNewSet,
    added,
    removed,
    unchanged,
    addedCount: added.length,
    removedCount: removed.length,
    unchangedCount: unchanged.length,
    hasChanges,
    isInitial: false,
  };
}

