module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // Make sure it handles our paths aliases if any were set, though we mostly use relative imports.
  roots: ['<rootDir>/tests'],
  setupFiles: ['<rootDir>/tests/setup.ts']
};
