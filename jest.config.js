import { pathsToModuleNameMapper } from 'ts-jest';
import tsconfig from './tsconfig.json' with { type: "json" };

const [nodeMajor, nodeMinor] = process.versions.node.split('.');
const isLegacyNode = nodeMajor < 24 || (nodeMajor == 24 && nodeMinor < 9);
const trasformFiles = isLegacyNode
    ? '^.+\\.(ts|mjs)$'
    : '^.+\\.ts$';
const transformIgnorePatterns = isLegacyNode
    ? ['node_modules/(?!.*\\.mjs$)']
    : ['/node_modules/'];

export default {
    roots: ['<rootDir>/tests'],
    moduleNameMapper: pathsToModuleNameMapper(
        tsconfig.compilerOptions.paths,
        {
            prefix: '<rootDir>/'
        }
    ),
    transform: {
        [trasformFiles]: 'ts-jest'
    },
    moduleFileExtensions: ['ts', 'js', 'mjs'],
    collectCoverageFrom: [
        'src/**/*.ts'
    ],
    testPathIgnorePatterns: [
        '/node_modules/'
    ],
    transformIgnorePatterns,
    testEnvironment: 'node'
};