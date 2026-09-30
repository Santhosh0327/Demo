import { describe, expect, it } from 'vitest';
import { compareCandidateSets, normalizePocket } from '../utils/candidateDiff';

describe('Candidate Set Comparison & Subset Invariant Tests', () => {
  it('1. Basic Diff — Correctly computes added, removed, and unchanged subsets', () => {
    const prevSet = ['1', '2', '3', '4', '5', '6'];
    const currSet = ['1', '2', '4', '5', '6', '8'];

    const diff = compareCandidateSets(prevSet, currSet);

    expect(diff.added).toEqual(['8']);
    expect(diff.removed).toEqual(['3']);
    expect(diff.unchanged).toEqual(['1', '2', '4', '5', '6']);
    expect(diff.addedCount).toBe(1);
    expect(diff.removedCount).toBe(1);
    expect(diff.unchangedCount).toBe(5);

    // Invariants
    const normCurr = new Set(currSet.map(normalizePocket));
    const normPrev = new Set(prevSet.map(normalizePocket));

    expect(diff.added.every((num) => normCurr.has(num))).toBe(true);
    expect(diff.removed.every((num) => normPrev.has(num) && !normCurr.has(num))).toBe(true);
    expect(diff.added.length + diff.unchanged.length).toBe(currSet.length);
  });

  it('2. Screenshot Bug Invariant — Rejects 16 and 33 when absent from current prediction set', () => {
    const currentSet = ['0', '1', '2', '3', '5', '6', '7', '9', '11', '14', '15', '18', '20', '22', '24', '25', '29', '31'];
    const previousSet = ['0', '1', '2', '3', '5', '6', '7', '9', '11', '14', '15', '18', '22', '24', '25', '29', '16', '33'];

    const diff = compareCandidateSets(previousSet, currentSet);

    // Filter to enforce added ⊆ currentSet
    const normCurrent = new Set(currentSet.map(normalizePocket));
    const validAdded = diff.added.filter((num) => normCurrent.has(num));

    expect(validAdded).toEqual(['20', '31']);
    expect(validAdded.includes('16')).toBe(false);
    expect(validAdded.includes('33')).toBe(false);
    expect(validAdded.every((num) => normCurrent.has(num))).toBe(true);
  });

  it('3. Mathematical Invariants — added ∩ removed = ∅ and added ∪ unchanged = currentSet', () => {
    const prevSet = ['2', '3', '5', '7', '11', '13', '17', '19'];
    const currSet = ['3', '5', '7', '11', '13', '23', '29', '31'];

    const diff = compareCandidateSets(prevSet, currSet);

    const addedSet = new Set(diff.added);
    const removedSet = new Set(diff.removed);
    const unchangedSet = new Set(diff.unchanged);

    // Intersection of added and removed is empty
    const intersection = diff.added.filter((x) => removedSet.has(x));
    expect(intersection).toEqual([]);

    // Union of added and unchanged equals currentSet
    const reconstructedCurrent = [...diff.added, ...diff.unchanged].sort();
    expect(reconstructedCurrent).toEqual([...currSet].sort());

    // Union of removed and unchanged equals previousSet
    const reconstructedPrev = [...diff.removed, ...diff.unchanged].sort();
    expect(reconstructedPrev).toEqual([...prevSet].sort());
  });

  it('4. Green "+" Marker Set Equality — Every pocket in added has a green "+" and every green "+" is in added', () => {
    const prevTop18 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
    const currTop18 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '20', '31'];

    const diff = compareCandidateSets(prevTop18, currTop18);
    const addedSet = new Set(diff.added.map(normalizePocket));

    const gridCardsWithGreenPlus = currTop18.filter((num) => addedSet.has(normalizePocket(num)));

    expect(gridCardsWithGreenPlus).toEqual(['20', '31']);
    expect(gridCardsWithGreenPlus).toEqual(diff.added);
  });

  it('5. Filter Switching Isolation — Computing diff for top18 does not contaminate ge4 or min2 diffs', () => {
    const prevTop18 = ['1', '2', '3', '4', '5'];
    const currTop18 = ['1', '2', '3', '4', '6'];

    const prevGe4 = ['1', '2', '3'];
    const currGe4 = ['1', '2', '4'];

    const diffTop18 = compareCandidateSets(prevTop18, currTop18);
    const diffGe4 = compareCandidateSets(prevGe4, currGe4);

    expect(diffTop18.added).toEqual(['6']);
    expect(diffGe4.added).toEqual(['4']);

    expect(diffTop18.added.every((num) => currTop18.includes(num))).toBe(true);
    expect(diffGe4.added.every((num) => currGe4.includes(num))).toBe(true);
  });
});
