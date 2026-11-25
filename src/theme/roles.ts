/**
 * Syntax roles: what a piece of code IS, independent of color. A direction maps each role to a
 * palette token and a font style; this file maps roles to TextMate scopes and semantic-token
 * selectors (shared by every direction).
 *
 * VS Code picks, for each token, the TextMate rule whose scope selector matches most
 * specifically; semantic tokens (from language servers) override TextMate where the language
 * provides them. See LEARNING.md §10.
 */
export type Role =
  | 'comment'
  | 'keyword'
  | 'storage'
  | 'operator'
  | 'punctuation'
  | 'string'
  | 'regexp'
  | 'escape'
  | 'number'
  | 'constant'
  | 'function'
  | 'declaration'
  | 'type'
  | 'parameter'
  | 'property'
  | 'key'
  | 'variable'
  | 'namespace'
  | 'tag'
  | 'attribute'
  | 'decorator'
  | 'heading'
  | 'link'
  | 'code'
  | 'quote'
  | 'emphasis'
  | 'strong'
  | 'inserted'
  | 'deleted'
  | 'changed'
  | 'invalid';

/**
 * TextMate scope selectors per role, ordered from general to specific. More specific
 * selectors (more segments, or a parent scope) win in VS Code, so e.g. `keyword.operator.new`
 * (a word) beats `keyword.operator` (a symbol).
 */
export const SCOPES: Record<Role, readonly string[]> = {
  comment: ['comment', 'punctuation.definition.comment', 'string.quoted.docstring'],
  keyword: [
    'keyword',
    'keyword.control',
    'keyword.other',
    'keyword.operator.new',
    'keyword.operator.expression',
    'keyword.operator.logical.python',
    'keyword.operator.wordlike',
    'keyword.operator.word',
    'variable.language.this',
    'variable.language.self',
    'variable.language.special.self',
  ],
  storage: ['storage', 'storage.type', 'storage.modifier', 'keyword.declaration'],
  operator: ['keyword.operator', 'punctuation.accessor', 'punctuation.separator.key-value'],
  punctuation: [
    'punctuation',
    'meta.brace',
    'punctuation.separator',
    'punctuation.terminator',
    'punctuation.section',
  ],
  string: [
    'string',
    'punctuation.definition.string',
    'string.quoted',
    'string.template',
    'string.unquoted.plain.out.yaml',
  ],
  // constant.regexp is VS Code's semantic fallback for `regexp` (test/theme/semantic.test.ts).
  regexp: ['string.regexp', 'constant.regexp'],
  escape: ['constant.character.escape', 'constant.character'],
  number: ['constant.numeric'],
  constant: [
    'constant',
    'constant.language',
    'constant.other',
    // Not variable.other.constant: TypeScript puts it on every `const` name, which a language
    // server then reports as a plain readonly variable (ink) — the color would jump.
    'variable.other.enummember',
    'support.constant',
    'constant.language.boolean',
  ],
  function: [
    'entity.name.function',
    'support.function',
    'meta.function-call entity.name.function',
    'variable.function',
  ],
  // Declarations only. Descendant selectors match ANY ancestor, so a generic
  // `meta.function entity.name.function` would also catch every call inside a TypeScript
  // function body (all of it is under meta.function.ts). Hence language-specific parents,
  // and suffixes (.alias, .struct, .enum) that grammars reserve for declared names.
  // test/theme/scopes.test.ts checks declarations AND calls/uses with the real grammars.
  declaration: [
    'meta.definition.function entity.name.function',
    'meta.definition.method entity.name.function',
    'meta.function.definition entity.name.function',
    'meta.function.python entity.name.function',
    'meta.function.lua entity.name.function',
    'meta.function.luau entity.name.function',
    'entity.name.function.definition',
    'entity.name.type.class',
    'entity.name.class',
    'entity.name.type.interface',
    'entity.name.type.alias',
    'entity.name.type.struct',
    'entity.name.type.enum',
  ],
  type: [
    'entity.name.type',
    'entity.name.class',
    'support.type',
    'support.class',
    'entity.other.inherited-class',
    'storage.type.primitive',
    'entity.name.type.primitive',
    'storage.type.numeric.go',
    'storage.type.string.go',
    'storage.type.boolean.go',
  ],
  parameter: ['variable.parameter'],
  property: ['variable.other.property', 'variable.other.object.property', 'meta.property-name'],
  key: [
    'support.type.property-name',
    'meta.object-literal.key',
    'entity.name.tag.yaml',
    'support.type.property-name.json',
    'support.type.property-name.css',
    'entity.name.tag.toml',
  ],
  variable: ['variable', 'variable.other', 'variable.other.readwrite', 'meta.definition.variable'],
  namespace: ['entity.name.namespace', 'entity.name.module', 'entity.name.package'],
  tag: ['entity.name.tag', 'punctuation.definition.tag', 'support.class.component'],
  attribute: ['entity.other.attribute-name'],
  decorator: [
    'meta.decorator',
    'punctuation.decorator',
    'entity.name.function.decorator',
    'meta.attribute.rust',
    'entity.name.function.macro',
    'support.function.macro',
    // VS Code's semantic fallbacks for `decorator` and `macro`.
    'entity.name.decorator',
    'entity.name.function.preprocessor',
  ],
  heading: ['markup.heading', 'entity.name.section', 'punctuation.definition.heading'],
  link: ['markup.underline.link', 'string.other.link', 'markup.link'],
  code: ['markup.inline.raw', 'markup.raw', 'markup.fenced_code.block.markdown punctuation'],
  quote: ['markup.quote'],
  emphasis: ['markup.italic'],
  strong: ['markup.bold'],
  inserted: ['markup.inserted', 'meta.diff.header.to-file'],
  deleted: ['markup.deleted', 'meta.diff.header.from-file'],
  changed: ['markup.changed'],
  invalid: ['invalid', 'invalid.illegal'],
};

/**
 * Semantic-token selectors per role (standard types and modifiers). `*.declaration` beats the
 * plain type, so declarations stay landmarks when a language server is active.
 */
export const SEMANTIC: Partial<Record<Role, readonly string[]>> = {
  comment: ['comment'],
  keyword: ['keyword', 'selfKeyword'],
  operator: ['operator'],
  string: ['string'],
  regexp: ['regexp'],
  number: ['number'],
  constant: [
    'enumMember',
    'variable.defaultLibrary.readonly',
    'property.defaultLibrary.readonly',
    'boolean',
  ],
  function: ['function', 'method'],
  declaration: [
    'function.declaration',
    'method.declaration',
    'class.declaration',
    'interface.declaration',
    'enum.declaration',
    'struct.declaration',
    'type.declaration',
  ],
  type: ['class', 'interface', 'enum', 'struct', 'type', 'typeParameter', 'builtinType'],
  parameter: ['parameter'],
  property: ['property'],
  variable: ['variable'],
  namespace: ['namespace'],
  decorator: ['decorator', 'macro', 'attribute'],
};

export const ROLES = Object.keys(SCOPES) as Role[];
