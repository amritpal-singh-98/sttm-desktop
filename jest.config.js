/**
 * Unit tests for the pure logic behind Akhand Paatth infinite scroll.
 *
 * Deliberately scoped to the framework-free modules (`scroll-sync`,
 * `scroll-config`, `akhandpatt-window`). They carry the invariants the feature
 * depends on and are the parts a future change is most likely to break silently,
 * so they are worth pinning down; the DOM/React glue around them is covered by
 * manual and instrumented testing instead.
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  clearMocks: true,
};
