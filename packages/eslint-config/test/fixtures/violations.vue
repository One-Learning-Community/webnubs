<!--
  Fixture for ../ban-rules.test.js. EVERY LINE BELOW IS A DELIBERATE VIOLATION.

  Excluded from the repository's own lint run by an `ignores` entry in the root
  eslint.config.js — otherwise `pnpm lint` could never be green. The test lints it
  directly through the ESLint Node API, which does not consult that ignore list.

  This file exists because a single-file component fails in two independent halves and
  a fixture that only exercised one would prove only half the wiring:

    - The TEMPLATE half is `v-html`, which no selector in BANNED_FORMS can see. Those
      selectors describe member expressions; `v-html` is an attribute. It takes the
      `vue/no-v-html` rule, and that rule needs the plugin registered.

    - The SCRIPT half is the already-enumerated ban — `innerHTML`, `eval`,
      `new Function`. Those selectors were always configured to apply here, because the
      block carrying them has no `files` key and so matches every linted file. What they
      lacked was an AST: before the parser wiring, ESLint could not read this file at
      all, so the selectors ran against nothing and reported nothing, which is
      byte-identical to a clean report.

  If the parser block is ever removed, the script half goes quiet while the file still
  lints "successfully". That is precisely the failure this fixture makes loud.
-->
<template>
  <!-- v-html: the one door the member-expression selectors cannot see. -->
  <div v-html="markup"></div>
</template>

<script setup>
const markup = '<em>arrived as author content</em>'; //     referenced by the template

const el = document.createElement('div');
el.innerHTML = markup; //                                   innerHTML
const evaluated = eval(markup); //                          eval
const constructed = new Function('return 1'); //            newFunction

el.dataset.proof = String([evaluated, constructed].length);
</script>
