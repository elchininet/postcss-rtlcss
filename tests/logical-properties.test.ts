import postcss, { type Plugin } from 'postcss';
import postcssRTLCSS from '../src';
import { PluginOptions } from '../src/@types';
import {
    readCSSFile,
    runTests,
    createSnapshotFileName
} from './utils';
import 'jest-specific-snapshot';

// postcss-preset-env ships ESM only, and Jest can only require an ES module
// from Node 24.9 on, so load it through a dynamic import at runtime.
const loadPostcssPresetEnv = async (): Promise<() => Plugin> =>
    (await (new Function('return import("postcss-preset-env")')() as Promise<{ default: () => Plugin }>)).default;

const BASE_NAME = 'logical-properties';

runTests({}, (pluginOptions: PluginOptions): void => {

    describe(`[[Mode: ${pluginOptions.mode}]] runOnExit Tests: `, (): void => {

        let input = '';
        let postcssPresetEnv: () => Plugin;

        beforeEach(async (): Promise<void> => {
            input = input || await readCSSFile('logical-properties.css');
            postcssPresetEnv = postcssPresetEnv ?? await loadPostcssPresetEnv();
        });

        it('runOnExit false', (): void => {
            const options: PluginOptions = pluginOptions;
            const output = postcss([
                postcssPresetEnv(),
                postcssRTLCSS(options)
            ]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME, 'false', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('runOnExit true', (): void => {
            const options: PluginOptions = {
                ...pluginOptions,
                runOnExit: true
            };
            const output = postcss([
                postcssPresetEnv(),
                postcssRTLCSS(options)
            ]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME, 'true', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

    });

});
