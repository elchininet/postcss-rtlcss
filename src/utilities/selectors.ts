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
    LEGACY_PSEUDO_ELEMENT_REG_EXP,
    NOT_PSEUDO_ELEMENT_REG_EXP,
    COMBINATOR_CHARACTER_REG_EXP,
    HOST_PSEUDO_CLASS_REG_EXP,
    ARGUMENT_SELECTOR_REG_EXP,
    WHITESPACE_CHARACTER_REG_EXP,
    DIR_PSEUDO_CLASS_START_REG_EXP,
    DIR_PSEUDO_CLASS_LTR,
    DIR_PSEUDO_CLASS_RTL
} from '@constants';
import { store } from '@data/store';
import {
    isAtRule,
    isComment,
    isDeclaration,
    isRule,
    isString
} from '@utilities/predicates';

interface DirectionPrefixes {
    ltrPrefix: strings;
    rtlPrefix: strings;
    bothPrefix: strings;
}

type SelectorWalkCallback = (
    index: number,
    char: string,
    parentheses: number,
    brackets: number
) => false | void;

/**
 * Calls the callback with every character of a selector that is not escaped,
 * quoted, or inside a comment, and the depth of parentheses and brackets in that position.
 * Returning false from the callback stops the walk.
 */
const walkSelector = (selector: string, callback: SelectorWalkCallback): void => {
    let parentheses = 0;
    let brackets = 0;
    let quote = '';
    for (let index = 0; index < selector.length; index++) {
        const char = selector[index];
        if (char === '\\') {
            index++;
        } else if (quote) {
            if (char === quote) {
                quote = '';
            }
        } else if (char === '"' || char === '\'') {
            quote = char;
        } else if (char === '/' && selector[index + 1] === '*') {
            const commentEnd = selector.indexOf('*/', index + 2);
            index = commentEnd === -1
                ? selector.length
                : commentEnd + 1;
        } else {
            // unbalanced closing parentheses or brackets are ignored
            if (char === '(') {
                parentheses++;
            } else if (char === ')') {
                parentheses = Math.max(0, parentheses - 1);
            } else if (char === '[') {
                brackets++;
            } else if (char === ']') {
                brackets = Math.max(0, brackets - 1);
            }
            if (callback(index, char, parentheses, brackets) === false) {
                return;
            }
        }
    }
};

/**
 * Returns the index of the first pseudo-element of the last compound selector
 * (e.g. "::after", "::-webkit-scrollbar" or the legacy ":before")
 * or the length of the selector if its last compound selector doesn't contain any pseudo-element.
 * Colons that are escaped, quoted, inside comments, or inside parentheses or brackets are ignored.
 * The deep combinators "::ng-deep" and "::v-deep" are treated as combinators,
 * and the Vue aliases "::v-deep()", "::v-slotted()", and "::v-global()" as pseudo-classes.
 */
export const getPseudoElementIndex = (selector: string): number => {
    let pseudoElementIndex = -1;
    walkSelector(selector, (index: number, char: string, parentheses: number, brackets: number): void => {
        if (parentheses || brackets) {
            return;
        }
        if (COMBINATOR_CHARACTER_REG_EXP.test(char)) {
            pseudoElementIndex = -1;
        } else if (
            char === ':' &&
            pseudoElementIndex === -1
        ) {
            const rest = selector.slice(index);
            if (
                (
                    selector[index + 1] === ':' &&
                    !NOT_PSEUDO_ELEMENT_REG_EXP.test(rest)
                ) ||
                LEGACY_PSEUDO_ELEMENT_REG_EXP.test(rest)
            ) {
                pseudoElementIndex = index;
            }
        }
    });
    return pseudoElementIndex === -1
        ? selector.length
        : pseudoElementIndex;
};

/**
 * Returns the index of the pseudo-class matched by the regular expression in the last compound selector
 * or -1 if its last compound selector doesn't contain it.
 */
const getLastCompoundPseudoClassIndex = (selector: string, pseudoClassRegExp: RegExp): number => {
    let pseudoClassIndex = -1;
    walkSelector(selector, (index: number, char: string, parentheses: number, brackets: number): void => {
        if (parentheses || brackets) {
            return;
        }
        if (COMBINATOR_CHARACTER_REG_EXP.test(char)) {
            pseudoClassIndex = -1;
        } else if (
            char === ':' &&
            pseudoClassRegExp.test(selector.slice(index))
        ) {
            pseudoClassIndex = index;
        }
    });
    return pseudoClassIndex;
};

// Checks if the character in the index is escaped by an odd number of backslashes
const isEscaped = (selector: string, index: number): boolean => {
    let backslashes = 0;
    while (selector[index - backslashes - 1] === '\\') {
        backslashes++;
    }
    return backslashes % 2 === 1;
};

/**
 * Returns the index of the parenthesis closing the one opened in openingIndex
 * or the length of the selector if it is not closed.
 */
const getClosingParenthesisIndex = (selector: string, openingIndex: number): number => {
    let closingIndex = selector.length;
    walkSelector(selector.slice(openingIndex), (index: number, char: string, parentheses: number): false | void => {
        if (char === ')' && parentheses === 0) {
            closingIndex = openingIndex + index;
            return false;
        }
    });
    return closingIndex;
};

// Returns the index where the selector ends without its trailing whitespace (unless it is escaped)
const getTrimmedEndIndex = (selector: string): number => {
    let endIndex = selector.length;
    while (
        WHITESPACE_CHARACTER_REG_EXP.test(selector[endIndex - 1]) &&
        !isEscaped(selector, endIndex - 1)
    ) {
        endIndex--;
    }
    return endIndex;
};

const insertAt = (selector: string, index: number, text: string): string => (
    `${selector.slice(0, index)}${text}${selector.slice(index)}`
);

// Adds the pseudo-class to every selector of a list (e.g. the argument of :global())
const addDirPseudoClassToSelectorList = (prefix: string, list: string): string => {
    const selectors: string[] = [];
    let start = 0;
    walkSelector(list, (index: number, char: string, parentheses: number, brackets: number): void => {
        if (char === ',' && !parentheses && !brackets) {
            selectors.push(list.slice(start, index));
            start = index + 1;
        }
    });
    selectors.push(list.slice(start));
    return selectors
        .map((selector: string): string => {
            const endIndex = getTrimmedEndIndex(selector);
            return `${addDirPseudoClassToSelector(prefix, selector.slice(0, endIndex))}${selector.slice(endIndex)}`;
        })
        .join(',');
};

// Adds the pseudo-class to the selectors inside the parentheses opened in openingIndex
const addDirPseudoClassInsideParentheses = (prefix: string, selector: string, openingIndex: number): string => {
    const closingIndex = getClosingParenthesisIndex(selector, openingIndex);
    return [
        selector.slice(0, openingIndex + 1),
        addDirPseudoClassToSelectorList(prefix, selector.slice(openingIndex + 1, closingIndex)),
        selector.slice(closingIndex)
    ].join('');
};

const addDirPseudoClassToSelector = (prefix: string, selector: string): string => {
    // the shadow host only matches :host or :host(), so the pseudo-class goes inside it
    const hostIndex = getLastCompoundPseudoClassIndex(selector, HOST_PSEUDO_CLASS_REG_EXP);
    if (hostIndex !== -1) {
        const hostEndIndex = hostIndex + ':host'.length;
        return selector[hostEndIndex] === '('
            ? addDirPseudoClassInsideParentheses(prefix, selector, hostEndIndex)
            : insertAt(selector, hostEndIndex, `(${prefix})`);
    }
    // ::slotted() styles the element of its argument, and Vue replaces :global(), :deep(), and :slotted()
    // (and their ::v- aliases) with their argument, so the pseudo-class goes inside it
    const argumentSelectorIndex = getLastCompoundPseudoClassIndex(selector, ARGUMENT_SELECTOR_REG_EXP);
    if (argumentSelectorIndex !== -1) {
        return addDirPseudoClassInsideParentheses(prefix, selector, selector.indexOf('(', argumentSelectorIndex));
    }
    return insertAt(selector, getPseudoElementIndex(selector), prefix);
};

/**
 * Checks if a selector contains a :dir() pseudo-class
 * (case-insensitive and ignoring escaped, quoted, commented, or attribute selector contents).
 */
export const hasDirPseudoClass = (selector: string): boolean => {
    let found = false;
    walkSelector(selector, (index: number, char: string, _parentheses: number, brackets: number): false | void => {
        if (
            !brackets &&
            char === ':' &&
            DIR_PSEUDO_CLASS_START_REG_EXP.test(selector.slice(index))
        ) {
            found = true;
            return false;
        }
    });
    return found;
};

const isSelectorPrefixed = (selector: string): boolean => (
    store.rulesPrefixRegExp.test(selector) ||
    (
        store.options.dirPseudoClass &&
        store.options.ignorePrefixedRules &&
        hasDirPseudoClass(selector)
    )
);

export const getDirectionPrefixes = (): DirectionPrefixes => {
    const {
        dirPseudoClass,
        ltrPrefix,
        rtlPrefix,
        bothPrefix
    } = store.options;
    if (dirPseudoClass) {
        return {
            ltrPrefix: DIR_PSEUDO_CLASS_LTR,
            rtlPrefix: DIR_PSEUDO_CLASS_RTL,
            bothPrefix: [DIR_PSEUDO_CLASS_LTR, DIR_PSEUDO_CLASS_RTL]
        };
    }
    return {
        ltrPrefix,
        rtlPrefix,
        bothPrefix
    };
};

const addPrefix = (prefix: string, selector: string): string => {
    if (store.options.prefixSelectorTransformer) {
        const transformedSelector = store.options.prefixSelectorTransformer(prefix, selector);
        if (transformedSelector && isString(transformedSelector)) {
            return transformedSelector;
        }
    }
    if (store.options.dirPseudoClass) {
        return addDirPseudoClassToSelector(prefix, selector);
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

export const addSelectorPrefixes = (rule: Rule, prefixes: strings): void => {
    rule.selectors = isString(prefixes)
        ? rule.selectors.map((selector: string): string => {
            if (isSelectorPrefixed(selector)) {
                return selector;
            }
            return addPrefix(prefixes, selector);
        })
        : rule.selectors.reduce((selectors: string[], selector: string): string[] => {
            if (isSelectorPrefixed(selector)) {
                selectors = [...selectors, selector];
            } else {
                selectors = selectors.concat(
                    prefixes.map((prefix: string): string => addPrefix(prefix, selector))
                );
            }
            return selectors;
        }, []);
};

const getClosestRule = (node: Node): Container | undefined => {
    let parent = node.parent;
    while (parent && !isRule(parent)) {
        parent = parent.parent;
    }
    return parent;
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

/**
 * The :dir() pseudo-class checks the direction of the element that it is attached to,
 * so it needs to be added to the rules containing the declarations.
 * If a rule contains declarations and also nested rules, its own declarations are moved
 * to a new prefixed rule and only the nested rules are prefixed,
 * otherwise the nested rules would also depend on the direction of their ancestor.
 */
const addDirPseudoClassToRule = (rule: Rule, prefixes: strings): void => {
    if (!hasNestedRules(rule)) {
        addSelectorPrefixes(rule, prefixes);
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
    addSelectorPrefixes(ownRule, prefixes);
    rule.before(ownRule);
};

export const addDirPseudoClasses = (container: Container, prefixes: strings): void => {
    if (isRule(container)) {
        addDirPseudoClassToRule(container, prefixes);
    }
    container.walkRules((rule: Rule): void => {
        addDirPseudoClassToRule(rule, prefixes);
    });
};

export const addContainerPrefixes = (rule: Rule, prefixes: strings): void => {
    if (store.options.dirPseudoClass) {
        addDirPseudoClasses(rule, prefixes);
    } else {
        addSelectorPrefixes(rule, prefixes);
    }
};

export const hasSelectorsPrefixed = (rule: Rule): boolean => {
    const prefixed = rule.selectors.find((selector: string) => isSelectorPrefixed(selector));
    return !!prefixed;
};

export const addProperSelectorPrefixes = (
    ruleFlipped: Rule,
    ruleFlippedSecond: Rule,
    ruleBoth: Rule,
    ruleSafe: Rule
): void => {
    const { mode, source } = store.options;
    const {
        ltrPrefix,
        rtlPrefix,
        bothPrefix
    } = getDirectionPrefixes();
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
