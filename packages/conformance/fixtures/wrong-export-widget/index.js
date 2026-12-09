// A widget module that loads cleanly and is not shaped like a widget module.
//
// The subject of the `abortForExportShape` branch in bin/cli.js. The export contract
// is two names — the element class and the suggested tag name — and it is the first
// thing an implementer gets wrong, so the command line refuses before spending a
// three-engine run on a module no host could register.
//
// ONE OF THE PAIR IS PRESENT AND ONE IS MISSING, RATHER THAN BOTH MISSING. A module
// exporting nothing at all is indistinguishable from several other mistakes; this one
// is unambiguously an implementer who got half the contract right, which is the case
// the refusal message is written for — it names what is missing, and a fixture that
// omitted both would not exercise that naming.

export const suggestedTagName = 'acme-wrong-export';
