import postcss from 'postcss';
import postcssRTLCSS from '../src';
import { PluginOptions, Source } from '../src/@types';
import {
    readCSSFile,
    runTests,
    createSnapshotFileName
} from './utils';
import 'jest-specific-snapshot';

const BASE_NAME = 'prefix-innermost-rules';

runTests({ prefixInnermostRules: true }, (pluginOptions: PluginOptions): void => {

    describe(`[[Mode: ${pluginOptions.mode}]] prefixInnermostRules Option Tests: `, (): void => {

        let input = '';
        let inputFlat = '';

        beforeEach(async (): Promise<void> => {
            input = input || await readCSSFile('input-prefix-innermost-rules.scss');
            inputFlat = inputFlat || await readCSSFile('input.css');
        });

        it('{prefixInnermostRules: true}', (): void => {
            const options: PluginOptions = { ...pluginOptions };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'prefix-innermost-rules-true', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{prefixInnermostRules: true} and {source: rtl}', (): void => {
            const options: PluginOptions = { ...pluginOptions, source: Source.rtl };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'prefix-innermost-rules-true-rtl', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{prefixInnermostRules: true} and {safeBothPrefix: true}', (): void => {
            const options: PluginOptions = { ...pluginOptions, safeBothPrefix: true };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'prefix-innermost-rules-true-safe-both-prefix-true', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{prefixInnermostRules: true} and {ignorePrefixedRules: false}', (): void => {
            const options: PluginOptions = { ...pluginOptions, ignorePrefixedRules: false };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'prefix-innermost-rules-true-ignore-prefixed-rules-false', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{prefixInnermostRules: true} and custom prefixes', (): void => {
            const options: PluginOptions = {
                ...pluginOptions,
                ltrPrefix: '.ltr',
                rtlPrefix: ['.rtl', '.right-to-left'],
                bothPrefix: ['.ltr', '.rtl']
            };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'prefix-innermost-rules-true-custom-prefixes', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{prefixInnermostRules: true} and prefixSelectorTransformer', (): void => {
            const directions: Record<string, string> = {
                '[dir="ltr"]': ':dir(ltr)',
                '[dir="rtl"]': ':dir(rtl)'
            };
            const transformer = (prefix: string, selector: string) => {
                if (directions[prefix]) {
                    return selector.replace(/(::[\w-]+)?$/, `:where(${directions[prefix]})$1`);
                }
            };
            const options: PluginOptions = { ...pluginOptions, prefixSelectorTransformer: transformer };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'prefix-innermost-rules-true-prefix-selector-transformer', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{prefixInnermostRules: true} does not change rules without nested rules', (): void => {
            const output = postcss([postcssRTLCSS(pluginOptions)]).process(inputFlat);
            const outputWithoutOption = postcss([
                postcssRTLCSS({
                    ...pluginOptions,
                    prefixInnermostRules: false
                })
            ]).process(inputFlat);
            expect(output.css).toBe(outputWithoutOption.css);
            expect(output.warnings()).toHaveLength(0);
        });

    });

});
