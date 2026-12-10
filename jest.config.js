import { pathsToModuleNameMapper } from 'ts-jest';
import tsconfig from './tsconfig.json' with { type: "json" };

// postcss-preset-env is ESM only, and Jest can only load an ES module from
// Node 24.9 on, so the logical-properties suite needs a newer Node than the
// rest of the suite.
const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
const canLoadEsm = nodeMajor > 24 || (nodeMajor === 24 && nodeMinor >= 9);
if (!canLoadEsm) {
    console.warn(
        `Skipping tests/logical-properties.test.ts: it needs Node 24.9+ to ` +
        `load the ESM-only postcss-preset-env (running Node ${process.versions.node}).`
    );
}

export default {
    roots: ['<rootDir>/tests'],
    moduleNameMapper: pathsToModuleNameMapper(
        tsconfig.compilerOptions.paths,
        {
            prefix: '<rootDir>/'
        }
    ),
    transform: {
        '^.+\\.ts$': 'ts-jest'
    },
    moduleFileExtensions: ['ts', 'js'],
    collectCoverageFrom: [
        'src/**/*.ts'
    ],
    testPathIgnorePatterns: [
        '/node_modules/',
        ...(canLoadEsm ? [] : ['/tests/logical-properties\\.test\\.ts$'])
    ],
    testEnvironment: 'node'
};
