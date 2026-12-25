export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  // @metamask/eth-sig-util 11 and its dependencies ship as ES modules only, which
  // Jest cannot require() on Node 22, so compile just those packages.
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
    '/node_modules/(@metamask|@ethereumjs|@noble|@scure)/.+\\.js$': [
      'ts-jest',
      { tsconfig: { allowJs: true, module: 'commonjs', target: 'es2022' }, diagnostics: false, isolatedModules: true },
    ],
  },
  transformIgnorePatterns: ['/node_modules/(?!(@metamask|@ethereumjs|@noble|@scure)/)'],
  moduleNameMapper: {
    '\\.module\\.css$': '<rootDir>/__mocks__/style-mock.js',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/index.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 50,
      statements: 50,
    },
  },
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
};