/**
 * The lock's mitre gates: two leaves hinged just downstream of the lock's middle, which swing on
 * downstream to open. Across is measured from the lock's centre line, along from its middle.
 */
export const GATES = {
  /** Where each hinge stands, across and along. */
  hinge: 1.65,
  along: 2.2,
  /** A leaf's length, and half its thickness at its thickest, the top rail. */
  leaf: 1.85,
  half: 0.15,
  /** How far a leaf swings from shut to open, in radians. */
  swing: 1.35,
};
