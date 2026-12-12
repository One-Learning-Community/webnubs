// Theming tokens: the grammar a value must match and the host/author resolver. Defined in
// `@webnubs/protocol-types/tokens`, beside the protocol's other fixed rules, so the viewer can
// apply it without depending on this package; re-exported here for the studio and the kit.
export {
  SYNTAX_OF,
  TOKEN_TYPES,
  isSystemColor,
  isTokenValue,
  resolveTokens,
  typeOfSyntax,
} from '@webnubs/protocol-types/tokens';
