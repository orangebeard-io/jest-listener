/** @type {import('jest').Config} */
module.exports = {
  testMatch: ['<rootDir>/test/*.test.js'],
  // Report to Orangebeard only where a token is configured (the pipelines), with the listener that was just built.
  reporters: process.env.ORANGEBEARD_TOKEN ? ['default', '<rootDir>/dist/index.js'] : ['default'],
};
