import postcss from 'postcss';
import postcssRTLCSS from '../src';
import { PluginOptions, Source } from '../src/@types';
import {
    readCSSFile,
    runTests,
    createSnapshotFileName
} from './utils';
import 'jest-specific-snapshot';

const BASE_NAME = 'dir-pseudo-class';

runTests({ dirPseudoClass: true }, (pluginOptions: PluginOptions): void => {

    describe(`[[Mode: ${pluginOptions.mode}]] dirPseudoClass Option Tests: `, (): void => {

        let input = '';
        let inputNested = '';

        beforeEach(async (): Promise<void> => {
            input = input || await readCSSFile('input-dir-pseudo-class.css');
            inputNested = inputNested || await readCSSFile('input-dir-pseudo-class-nested.scss');
        });

        it('{dirPseudoClass: true}', (): void => {
            const options: PluginOptions = { ...pluginOptions };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'dir-pseudo-class-true', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{dirPseudoClass: true} and {source: rtl}', (): void => {
            const options: PluginOptions = { ...pluginOptions, source: Source.rtl };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'dir-pseudo-class-true-rtl', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{dirPseudoClass: true} and {ignorePrefixedRules: false}', (): void => {
            const options: PluginOptions = { ...pluginOptions, ignorePrefixedRules: false };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'dir-pseudo-class-true-ignore-prefixed-rules-false', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{dirPseudoClass: true} does not use ltrPrefix, rtlPrefix, and bothPrefix to prefix the rules', (): void => {
            const options: PluginOptions = {
                ...pluginOptions,
                ltrPrefix: '.ltr',
                rtlPrefix: ['.rtl', '.right-to-left'],
                bothPrefix: ['.ltr', '.rtl'],
                safeBothPrefix: true,
                ignorePrefixedRules: false
            };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            const outputWithoutPrefixes = postcss([
                postcssRTLCSS({
                    ...pluginOptions,
                    safeBothPrefix: true,
                    ignorePrefixedRules: false
                })
            ]).process(input);
            expect(output.css).toBe(outputWithoutPrefixes.css);
            expect(output.warnings()).toHaveLength(0);
        });

        it('{dirPseudoClass: true} and {safeBothPrefix: true}', (): void => {
            const options: PluginOptions = { ...pluginOptions, safeBothPrefix: true };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'dir-pseudo-class-true-safe-both-prefix-true', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{dirPseudoClass: true} and prefixSelectorTransformer', (): void => {
            const transformer = (prefix: string, selector: string) => {
                if (!selector.includes(':')) {
                    return `${selector}:where(${prefix})`;
                }
            };
            const options: PluginOptions = { ...pluginOptions, prefixSelectorTransformer: transformer };
            const output = postcss([postcssRTLCSS(options)]).process(input);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'dir-pseudo-class-true-prefix-selector-transformer', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

        it('{dirPseudoClass: true} with nested rules and directives', (): void => {
            const options: PluginOptions = { ...pluginOptions };
            const output = postcss([postcssRTLCSS(options)]).process(inputNested);
            expect(output.css).toMatchSpecificSnapshot(
                createSnapshotFileName(BASE_NAME,'dir-pseudo-class-true-nested', pluginOptions.mode)
            );
            expect(output.warnings()).toHaveLength(0);
        });

    });

});
