/**
 * Unit tests for the pure logic behind Akhand Paatth infinite scroll.
 *
 * Deliberately scoped to the framework-free modules -- the window model, the
 * shabad feed, scroll geometry, and the settings that drive layout. They carry
 * the invariants the feature depends on and are the parts a future change is
 * most likely to break silently, so they are worth pinning down; the DOM/React
 * glue is outside these pure unit suites.
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  clearMocks: true,
};
