export const KEYFRAMES_NAME = 'keyframes';
export const ANIMATION_PROP = 'animation';
export const ANIMATION_NAME_PROP = 'animation-name';
export const RTL_COMMENT_REGEXP = /rtl:/;
export const RTL_COMMENT_IGNORE_REGEXP = /rtl:ignore/;
export const RTL_CONTROL_DIRECTIVE_REG_EXP = /^\/\*!? *rtl:?(begin|end)?:(\w+):?([\s\S]*?) *\*\/$/;
export const FLIP_PROPERTY_REGEXP = /(right|left)/i;
export const HTML_SELECTOR_REGEXP = /^(html)(?=\W|$)/;
export const ROOT_SELECTOR_REGEXP = /(:root)(?=\W|$)/;
export const VIEW_TRANSITION_REGEXP = /^(::view-transition(?:-(?:new|old|group|image-pair))?\()/;
export const LEGACY_PSEUDO_ELEMENT_REG_EXP = /^:(?:before|after|first-line|first-letter)(?![\w-])/i;
export const NOT_PSEUDO_ELEMENT_REG_EXP = /^::(?:ng-deep|v-deep|v-slotted|v-global)(?![\w-])/i;
export const COMBINATOR_CHARACTER_REG_EXP = /[ \t\n\r\f>+~]/;
export const DIR_PSEUDO_CLASS_LTR = ':dir(ltr)';
export const DIR_PSEUDO_CLASS_RTL = ':dir(rtl)';
export const DIR_PSEUDO_CLASS_START_REG_EXP = /^:dir\(/i;
export const HOST_PSEUDO_CLASS_REG_EXP = /^:host(?![\w-])/i;
export const ARGUMENT_SELECTOR_REG_EXP = /^(?::global|::v-global|:deep|::v-deep|::slotted|:slotted|::v-slotted)\(/i;
export const WHITESPACE_CHARACTER_REG_EXP = /[ \t\n\r\f]/;
export const REG_EXP_CHARACTERS_REG_EXP = /[.?*+^$[\]\\(){}|-]/g;
export const LAST_WORD_CHARACTER_REG_EXP = /\w$/;

export enum TYPE {
    AT_RULE = 'atrule',
    COMMENT = 'comment',
    DECLARATION = 'decl',
    RULE = 'rule'
}

export enum TYPEOF {
    BOOLEAN = 'boolean',
    FUNCTION = 'function',
    NUMBER = 'number',
    STRING = 'string'
}

export enum CONTROL_DIRECTIVE {
    IGNORE = 'ignore',
    FREEZE = 'freeze',
    URLS = 'urls',
    RULES = 'rules',
    SOURCE = 'source',
    RAW = 'raw'
}

export enum CONTROL_DIRECTIVE_BLOCK {
    BEGIN = 'begin',
    END = 'end'
}