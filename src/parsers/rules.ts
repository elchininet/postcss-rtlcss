import postcss, {
    Container,
    Rule,
    Comment,
    Node
} from 'postcss';
import {
    ControlDirective,
    Source,
    Mode,
    Parsers
} from '@types';
import { TYPE, CONTROL_DIRECTIVE } from '@constants';
import { store } from '@data/store';
import {
    isIgnoreDirectiveInsideAnIgnoreBlock,
    checkDirective,
    getSourceDirectiveValue
} from '@utilities/directives';
import { walkContainer } from '@utilities/containers';
import { cleanRuleRawsBefore, addToIgnoreRulesInDiffMode } from '@utilities/rules';
import {
    addContainerPrefixes,
    addDirPseudoClasses,
    addSelectorPrefixes,
    getDirectionPrefixes,
    hasSelectorsPrefixed
} from '@utilities/selectors';

export const parseRules = (
    parsers: Parsers,
    container: Container,
    parentSourceDirective: string | undefined = undefined,
    parentFreezeDirectiveActive: boolean = false,
    hasParentRule = false
): void => {

    const controlDirectives: Record<string, ControlDirective> = {};
    const {
        mode,
        source,
        dirPseudoClass
    } = store.options;
    const {
        ltrPrefix,
        rtlPrefix
    } = getDirectionPrefixes();

    walkContainer(
        container,
        [ TYPE.RULE ],
        (comment: Comment, controlDirective: ControlDirective): void => {
            
            if (
                controlDirective.directive === CONTROL_DIRECTIVE.RAW &&
                controlDirective.option
            ) {
                const sourceDirectiveValue = getSourceDirectiveValue(controlDirectives);
                /* the source could be undefined in certain cases but not during the tests */
                /* istanbul ignore next */
                const root = postcss.parse(
                    controlDirective.option,
                    {
                        from: container.source?.input?.from
                    }
                );
                if (mode !== Mode.diff) {
                    const prefix = (
                        (
                            !sourceDirectiveValue &&
                            source === Source.ltr
                        ) ||
                        (
                            sourceDirectiveValue &&
                            sourceDirectiveValue === Source.ltr
                        )
                    )
                        ? rtlPrefix
                        : ltrPrefix;
                    if (dirPseudoClass) {
                        addDirPseudoClasses(root, prefix);
                    } else {
                        root.walkRules((rule: Rule): void => {
                            addSelectorPrefixes(rule, prefix);
                        });
                    }
                }
                comment.replaceWith(root.nodes);
                return;
            }

            cleanRuleRawsBefore(comment.next());
            comment.remove();

            if (isIgnoreDirectiveInsideAnIgnoreBlock(controlDirective, controlDirectives)) {
                return;
            }

            controlDirectives[controlDirective.directive] = controlDirective;

        },
        (node: Node): void => {

            const rule = node as unknown as Rule;

            if ( checkDirective(controlDirectives, CONTROL_DIRECTIVE.IGNORE) ) {
                addToIgnoreRulesInDiffMode(rule);
                return;
            }

            const sourceDirectiveValue = getSourceDirectiveValue(
                controlDirectives,
                parentSourceDirective
            );

            const freezeDirectiveActive = (
                checkDirective(controlDirectives, CONTROL_DIRECTIVE.FREEZE) ||
                parentFreezeDirectiveActive
            );

            if (freezeDirectiveActive) {
                if (mode === Mode.combined) {
                    addContainerPrefixes(
                        rule,
                        (
                            (
                                !sourceDirectiveValue &&
                                source === Source.ltr
                            ) ||
                            (
                                sourceDirectiveValue &&
                                sourceDirectiveValue === Source.ltr
                            )
                        )
                            ? ltrPrefix
                            : rtlPrefix
                    );
                }
                addToIgnoreRulesInDiffMode(rule);
                return;
            }

            if (hasSelectorsPrefixed(rule)) {
                addToIgnoreRulesInDiffMode(rule);
            } else {
                parsers.parseDeclarations(
                    rule,
                    hasParentRule,
                    sourceDirectiveValue,
                    freezeDirectiveActive,
                    checkDirective(controlDirectives, CONTROL_DIRECTIVE.RULES),
                    checkDirective(controlDirectives, CONTROL_DIRECTIVE.URLS)
                );
            }

            parsers.parseAtRules(
                parsers,
                rule,
                sourceDirectiveValue,
                freezeDirectiveActive,
                true
            );
            
            parsers.parseRules(
                parsers,
                rule,
                sourceDirectiveValue,
                freezeDirectiveActive,
                true
            );
        
        }
    );

};