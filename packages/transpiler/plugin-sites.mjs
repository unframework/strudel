import { SITE_BINDING, isSiteFunction } from '@strudel/core';
import { walk } from 'estree-walker';
import { registerTranspilerPlugin } from './transpiler.mjs';

function calledName({ callee }) {
  if (callee.type === 'Identifier') return callee;
  return callee.type === 'MemberExpression' && !callee.computed ? callee.property : null;
}

// a method's site starts at its name, leaving out the chain before it
function siteRange(node) {
  if (node.type !== 'CallExpression') return null;
  const called = calledName(node);
  const isSite = called !== null && isSiteFunction(called.name);
  return isSite && Number.isInteger(called.start) && Number.isInteger(node.end) ? [called.start, node.end] : null;
}

const literal = (value) => ({ type: 'Literal', value, raw: String(value) });

function wrapSiteCalls(program) {
  walk(program, {
    leave(node) {
      const range = siteRange(node);
      if (range === null) return;
      this.replace({
        type: 'CallExpression',
        callee: { type: 'Identifier', name: SITE_BINDING },
        arguments: [...range.map(literal), node],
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
