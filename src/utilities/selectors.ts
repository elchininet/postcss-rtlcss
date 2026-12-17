import {
    AtRule,
    ChildNode,
    Comment,
    Container,
    Node,
    Rule
} from 'postcss';
import { strings, Mode, Source } from '@types';
import {
    HTML_SELECTOR_REGEXP,
    ROOT_SELECTOR_REGEXP,
    VIEW_TRANSITION_REGEXP,
    SCOPE_NAME,
    ESCAPES_STRINGS_AND_COMMENTS_REGEXP,
    LEADING_COMBINATOR_REGEXP,
    PARENTHESES_REGEXP,
    SCOPE_SELECTOR_REGEXP
} from '@constants';
import { store } from '@data/store';
import {
    isAtRule,
    isComment,
    isDeclaration,
    isRule,
    isString
} from '@utilities/predicates';

const addPrefix = (prefix: string, selector: string): string => {
    if (store.options.prefixSelectorTransformer) {
        const transformedSelector = store.options.prefixSelectorTransformer(prefix, selector);
        if (transformedSelector && isString(transformedSelector)) {
            return transformedSelector;
        }
    }
    if (HTML_SELECTOR_REGEXP.test(selector)) {
        return selector.replace(HTML_SELECTOR_REGEXP, `$1${prefix}`);
    }
    if (ROOT_SELECTOR_REGEXP.test(selector)) {
        return selector.replace(ROOT_SELECTOR_REGEXP, `${prefix}$1`);
    }
    if (VIEW_TRANSITION_REGEXP.test(selector)) {
        return selector.replace(VIEW_TRANSITION_REGEXP, `${prefix}$1`);
    }
    return `${prefix} ${selector}`;
};

const getClosestRule = (node: Node): Rule | undefined => {
    let parent = node.parent;
    while (parent && !isRule(parent)) {
        parent = parent.parent;
    }
    return parent as Rule | undefined;
};

// If there is a @scope at-rule before the closest rule, :scope and & refer to the scoping root
const isInsideScope = (node: Node): boolean => {
    let parent = node.parent;
    while (parent && !isRule(parent)) {
        if (
            isAtRule(parent) &&
            parent.name.toLowerCase() === SCOPE_NAME
        ) {
            return true;
        }
        parent = parent.parent;
    }
    return false;
};

/**
 * A nested selector without the nesting selector, or starting with a combinator, is relative to its parent rule,
 * so the nesting selector is added to keep the prefix outside of the parent rule
 * (e.g. "[dir="rtl"] & .child" instead of "[dir="rtl"] .child").
 */
const getSelectorToPrefix = (rule: Rule, selector: string): string => {
    if (
        !store.options.prefixInnermostRules ||
        !getClosestRule(rule)
    ) {
        return selector;
    }
    const cleanSelector = selector.replace(ESCAPES_STRINGS_AND_COMMENTS_REGEXP, '');
    const hasNestingSelector = (
        cleanSelector.includes('&') ||
        (
            isInsideScope(rule) &&
            SCOPE_SELECTOR_REGEXP.test(cleanSelector)
        )
    );
    return hasNestingSelector && !LEADING_COMBINATOR_REGEXP.test(cleanSelector)
        ? selector
        : `& ${selector}`;
};

export const addSelectorPrefixes = (rule: Rule, prefixes: strings): void => {
    rule.selectors = isString(prefixes)
        ? rule.selectors.map((selector: string): string => {
            if (store.rulesPrefixRegExp.test(selector)) {
                return selector;
            }
            return addPrefix(prefixes, getSelectorToPrefix(rule, selector));
        })
        : rule.selectors.reduce((selectors: string[], selector: string): string[] => {
            if (store.rulesPrefixRegExp.test(selector)) {
                selectors = [...selectors, selector];
            } else {
                const selectorToPrefix = getSelectorToPrefix(rule, selector);
                selectors = selectors.concat(
                    prefixes.map((prefix: string): string => addPrefix(prefix, selectorToPrefix))
                );
            }
            return selectors;
        }, []);
};

// Declarations, or at-rules without a body (e.g. "@include mixin;"), that are applied to the rule itself
const isRuleOwnNode = (node: Node, rule: Rule): boolean => (
    (
        isDeclaration(node) ||
        (
            isAtRule(node) &&
            !node.nodes
        )
    ) &&
    getClosestRule(node) === rule
);

const containsNode = (container: Container, predicate: (node: ChildNode) => boolean): boolean => {
    let found = false;
    container.walk((node: ChildNode): false | void => {
        if (predicate(node)) {
            found = true;
            return false;
        }
    });
    return found;
};

const hasNestedRules = (container: Container): boolean => containsNode(container, isRule);

/**
 * A comment goes with the node next to it (or the previous one if it is the last one).
 * It belongs to the rule itself if that node is a declaration of the rule,
 * an at-rule without nested rules, or if there is no other node (a comment inside an at-rule).
 */
const isRuleOwnComment = (comment: Comment, rule: Rule): boolean => {
    let sibling = comment.next();
    while (sibling && isComment(sibling)) {
        sibling = sibling.next();
    }
    if (!sibling) {
        sibling = comment.prev();
        while (sibling && isComment(sibling)) {
            sibling = sibling.prev();
        }
    }
    return (
        !sibling ||
        isRuleOwnNode(sibling, rule) ||
        (
            isAtRule(sibling) &&
            !hasNestedRules(sibling)
        )
    );
};

// Nodes moved to the new prefixed rule: declarations, at-rules without a body, and their comments
const isRuleOwnPart = (node: ChildNode, rule: Rule): boolean => (
    isRuleOwnNode(node, rule) ||
    (
        isComment(node) &&
        getClosestRule(node) === rule &&
        isRuleOwnComment(node, rule)
    )
);

// Nodes kept in the original rule: nested rules and their comments
const isRuleNestedPart = (node: ChildNode, rule: Rule): boolean => (
    getClosestRule(node) === rule &&
    (
        isRule(node) ||
        (
            isComment(node) &&
            !isRuleOwnComment(node, rule)
        )
    )
);

const collectNodes = (container: Container, predicate: (node: ChildNode) => boolean): ChildNode[] => {
    const nodes: ChildNode[] = [];
    container.walk((node: ChildNode): void => {
        if (predicate(node)) {
            nodes.push(node);
        }
    });
    return nodes;
};

/**
 * Removes the nodes and the at-rules that become empty after removing them,
 * keeping any at-rule that was already empty (e.g. "@layer base {}" sets the order of the layers).
 */
const removeNodes = (nodes: ChildNode[], container: Container): void => {
    nodes.forEach((node: ChildNode): void => {
        let parent = node.parent as Container;
        node.remove();
        while (
            parent !== container &&
            !parent.first
        ) {
            const emptyAtRule = parent;
            parent = emptyAtRule.parent as Container;
            emptyAtRule.remove();
        }
    });
};

// Removes the escapes, strings, comments, and parentheses with their content (e.g. the argument of :not(:root))
const getSelectorWithoutArguments = (selector: string): string => {
    let cleanSelector = selector.replace(ESCAPES_STRINGS_AND_COMMENTS_REGEXP, '');
    let previousSelector: string;
    do {
        previousSelector = cleanSelector;
        cleanSelector = cleanSelector.replace(PARENTHESES_REGEXP, '');
    } while (cleanSelector !== previousSelector);
    return cleanSelector;
};

// The default prefixing logic adds the prefix to the html and :root selectors themselves (e.g. html[dir="rtl"])
const targetsRootElement = (rule: Rule): boolean => rule.selectors.some(
    (selector: string): boolean => {
        const cleanSelector = getSelectorWithoutArguments(selector);
        return (
            HTML_SELECTOR_REGEXP.test(cleanSelector) ||
            ROOT_SELECTOR_REGEXP.test(cleanSelector)
        );
    }
);

const hasPrefixedAncestor = (rule: Rule, prefixedRules: WeakSet<Rule>): boolean => {
    let ancestor = getClosestRule(rule);
    while (ancestor) {
        if (prefixedRules.has(ancestor)) {
            return true;
        }
        ancestor = getClosestRule(ancestor);
    }
    return false;
};

/**
 * The prefixes are added to the rules containing the declarations instead of the top rule.
 * If a rule contains declarations and also nested rules, its own declarations are moved
 * to a new prefixed rule placed before it and only the nested rules are prefixed,
 * so a prefix is never applied twice.
 * Top rules that are already prefixed, and rules that target html or :root,
 * are prefixed as without this option, and their nested rules are not prefixed.
 */
const addInnermostRulePrefixes = (
    rule: Rule,
    prefixes: strings,
    prefixedRules: WeakSet<Rule>,
    isTopRule = !getClosestRule(rule)
): void => {
    if (hasPrefixedAncestor(rule, prefixedRules)) {
        return;
    }
    if (
        !hasNestedRules(rule) ||
        targetsRootElement(rule) ||
        (
            isTopRule &&
            hasSelectorsPrefixed(rule)
        )
    ) {
        addSelectorPrefixes(rule, prefixes);
        prefixedRules.add(rule);
        return;
    }
    if (!containsNode(rule, (node: ChildNode): boolean => isRuleOwnNode(node, rule))) {
        return;
    }
    const ownRule = rule.clone();
    // the parts are collected before removing anything, so every comment ends in only one of the rules
    const ownRuleNestedPart = collectNodes(ownRule, (node: ChildNode): boolean => isRuleNestedPart(node, ownRule));
    const ruleOwnPart = collectNodes(rule, (node: ChildNode): boolean => isRuleOwnPart(node, rule));
    removeNodes(ownRuleNestedPart, ownRule);
    removeNodes(ruleOwnPart, rule);
    // the last nodes could have been rules, so the semicolon of the last declarations is lost
    ownRule.raws.semicolon = true;
    ownRule.walkAtRules((atRule: AtRule): void => {
        atRule.raws.semicolon = true;
    });
    rule.before(ownRule);
    addSelectorPrefixes(ownRule, prefixes);
};

export const addInnermostPrefixes = (container: Container, prefixes: strings): void => {
    const prefixedRules = new WeakSet<Rule>();
    if (isRule(container)) {
        addInnermostRulePrefixes(container, prefixes, prefixedRules, true);
    }
    container.walkRules((rule: Rule): void => {
        addInnermostRulePrefixes(rule, prefixes, prefixedRules);
    });
};

export const addContainerPrefixes = (rule: Rule, prefixes: strings): void => {
    if (store.options.prefixInnermostRules) {
        addInnermostPrefixes(rule, prefixes);
    } else {
        addSelectorPrefixes(rule, prefixes);
    }
};

export const hasSelectorsPrefixed = (rule: Rule): boolean => {
    const prefixed = rule.selectors.find((selector: string) => store.rulesPrefixRegExp.test(selector));
    return !!prefixed;
};

export const addProperSelectorPrefixes = (
    ruleFlipped: Rule,
    ruleFlippedSecond: Rule,
    ruleBoth: Rule,
    ruleSafe: Rule
): void => {
    const {
        mode,
        ltrPrefix,
        rtlPrefix,
        bothPrefix,
        source
    } = store.options;
    if (mode === Mode.combined) {
        addContainerPrefixes(
            ruleFlipped,
            source === Source.ltr
                ? ltrPrefix
                : rtlPrefix
        );
        addContainerPrefixes(
            ruleFlippedSecond,
            source === Source.ltr
                ? rtlPrefix
                : ltrPrefix
        );
    } else {
        addContainerPrefixes(
            ruleFlipped,
            source === Source.ltr
                ? rtlPrefix
                : ltrPrefix
        );
        addContainerPrefixes(
            ruleFlippedSecond,
            source === Source.ltr
                ? ltrPrefix
                : rtlPrefix
        );
    }
    addContainerPrefixes(ruleBoth, bothPrefix);
    addContainerPrefixes(ruleSafe, bothPrefix);
};