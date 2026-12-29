import { SITE_BINDING, isSiteFunction } from '@strudel/core';
import { walk } from 'estree-walker';
import { registerTranspilerPlugin } from './transpiler.mjs';

const isSiteCall = (node) =>
  node.type === 'CallExpression' &&
  node.callee.type === 'Identifier' &&
  isSiteFunction(node.callee.name) &&
  Number.isInteger(node.start) &&
  Number.isInteger(node.end);

const literal = (value) => ({ type: 'Literal', value, raw: String(value) });

function wrapSiteCalls(program) {
  walk(program, {
    leave(node) {
      if (!isSiteCall(node)) return;
      this.replace({
        type: 'CallExpression',
        callee: { type: 'Identifier', name: SITE_BINDING },
        arguments: [literal(node.start), literal(node.end), node],
      });
    },
  });
}

// on leaving the program, once other plugins have rewritten or serialized its calls
const sitesTranspilerPlugin = {
  walk: ({ options }) => ({
    leave(node) {
      if (options.injectSites && node.type === 'Program') wrapSiteCalls(node);
    },
  }),
};

registerTranspilerPlugin(sitesTranspilerPlugin);
