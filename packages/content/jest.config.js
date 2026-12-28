/** @type {import('jest').Config} */
export default {
  preset: "ts-jest",
  testEnvironment: "node",
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  moduleDirectories: ["node_modules", "src"],
  transform: {
    "^.+\\.(t|j)sx?$": "@swc/jest",
  },
  testMatch: [
    "**/test/**/*.test.(ts|tsx|js)",
    "**/test/**/*.spec.(ts|tsx|js)",
    "**/*.(test|spec).(ts|tsx|js)",
  ],
  testPathIgnorePatterns: ["/node_modules/", "/dist/", "/test/setup.ts"],
  transformIgnorePatterns: [
    "node_modules/(?!(.pnpm/)?(@realm|unified|remark|mdast|micromark|unist|vfile|bail|trough|is-plain-obj|devlop|ccount|zwitch|decode-named-character-reference|character-entities|character-reference-invalid|estree|acorn|markdown-table|longest-streak|escape-string-regexp|periscopic|is-reference|astring|zimmerframe|parse-entities|stringify-entities|property-information|comma-separated-tokens|space-separated-tokens|trim-lines|repeat-string|html-void-elements|web-namespaces|hast|extend|inline-style-parser|style-to-object|is-hexadecimal|is-decimal|is-alphanumerical|is-alphabetical|is-buffer|trim-trailing-lines|collapse-white-space|fault|format|locate-character|source-map))",
  ],
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.stories.{ts,tsx}",
    "!src/**/index.ts",
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
  setupFilesAfterEnv: ["<rootDir>/test/setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^(\\.{1,2}/.*)\\.js$": "$1",
    "^@realm/common$": "<rootDir>/../common/src/index.ts",
    "^@realm/common/(.*)$": "<rootDir>/../common/src/$1",
  },

  clearMocks: true,
  restoreMocks: true,
};
