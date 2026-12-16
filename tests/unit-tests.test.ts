/// <reference types="jest" />
import postcss, { Rule } from 'postcss';
import { cleanRuleRawsBefore } from '../src/utilities/rules';
import { getPseudoElementIndex, hasDirPseudoClass } from '../src/utilities/selectors';

describe('Unit tests', (): void => {
    it('Test cleanRuleRawsBefore', (): void => {
        const css = `.test { color: red; }`;
        const root = postcss.parse(css);
        const rule = root.nodes[0] as Rule;
        const clone = rule.clone();
        clone.cleanRaws();
        cleanRuleRawsBefore(clone);
        root.append(clone);
        expect(root.toString()).toBe(`${css}\n\n${css}`);
    });

    it.each([
        ['.test', 5],
        ['.test::after', 5],
        ['.test::-webkit-scrollbar-thumb:hover', 5],
        ['.test:hover::placeholder', 11],
        ['.test:before', 5],
        ['.test:hover:after', 11],
        ['.test:FIRST-LETTER', 5],
        ['.test:first-line', 5],
        ['.test:first-child', 17],
        ['.test:after-custom', 18],
        ['.test1 .test2::before', 13],
        ['.test:not(.test2)::after', 17],
        ['.test:has(> a::after)', 21],
        ['.test[data-label="a::b"]', 24],
        ['.test[data-label=\'a::b\']::after', 24],
        ['.after\\:test::after', 12],
        ['.after\\:test', 12],
        ['::view-transition-old(root)', 0],
        ['html', 4],
        [':root', 5],
        ['.test1::before .test2', 21],
        ['.test1 > .test2::after', 15],
        ['.test:nth-child(2n+1)::after', 21],
        ['.test1 ::ng-deep .test2', 23],
        ['.test1 ::v-deep .test2::after', 22],
        ['.test1 ::V-DEEP .test2', 22],
        ['.test1 ::v-deep(.test2)', 23],
        ['.test1 ::v-deep(.test2)::after', 23],
        ['::v-slotted(.test)', 18],
        ['::v-global(.test)', 17],
        ['.test1/*::marker*/.test2', 24],
        ['.test1/*::marker*/.test2::after', 24],
        ['.test1/*::after', 15],
        ['.test1:is(.test2)) .test3::after', 25]
    ])('Test getPseudoElementIndex(%s)', (selector: string, index: number): void => {
        expect(getPseudoElementIndex(selector)).toBe(index);
    });

    it.each([
        ['.test:dir(rtl)', true],
        ['.test:DIR(rtl)', true],
        ['.test:not(:dir(ltr))', true],
        ['.test', false],
        ['[data-label=":dir(rtl)"] .test', false],
        ['[data-label=a\\:dir\\(rtl\\)] .test', false],
        ['.test/*:dir(rtl)*/', false],
        ['.test\\:dir\\(rtl\\)', false]
    ])('Test hasDirPseudoClass(%s)', (selector: string, result: boolean): void => {
        expect(hasDirPseudoClass(selector)).toBe(result);
    });
});