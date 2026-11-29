import { CUE_FUNCTION_NAMES, CUE_ID_SOURCE, cueRun, isCueId } from '@strudel/core';
import { walk } from 'estree-walker';
import { registerTranspilerPlugin } from './transpiler.mjs';

const isIdLiteral = (node) => node?.type === 'Literal' && isCueId(node.value);

const literal = (value) => ({ type: 'Literal', value, raw: `'${value}'` });

function takenIds(input) {
  return new Set(Array.from(input.matchAll(new RegExp(`'(${CUE_ID_SOURCE})'`, 'g')), (match) => match[1]));
}

function declaredNames(program) {
  const names = new Set();
  const declare = (node) => node?.type === 'Identifier' && names.add(node.name);
  walk(program, {
    enter(node) {
      if (node.type === 'VariableDeclarator') {
        declare(node.id);
      } else if (node.type.startsWith('Function') || node.type === 'ArrowFunctionExpression') {
        declare(node.id);
        node.params.forEach(declare);
      }
    },
  });
  return names;
}

function isBareReference(node, parent, prop) {
  if (parent.type === 'MemberExpression') {
    return prop === 'object' || parent.computed;
  }
  if (parent.type === 'Property') {
    return prop === 'value';
  }
  return !(parent.type === 'CallExpression' && prop === 'callee') && parent.type !== 'LabeledStatement';
}

const cueTranspilerPlugin = {
  walk: (context) => {
    const { options, input } = context;
    const isMinting = options.emitWidgets && cueRun.isMinting;
    const taken = isMinting ? takenIds(input) : new Set();
    let cueNames = new Set();

    const mint = (at, insert) => {
      const id = cueRun.mint(taken);
      context.cueMints ??= [];
      context.cueMints.push({ id, at, insert: insert(`'${id}'`) });
      return literal(id);
    };

    return {
      enter(node, parent, prop) {
        if (node.type === 'Program') {
          const shadowed = declaredNames(node);
          cueNames = new Set(CUE_FUNCTION_NAMES.filter((name) => !shadowed.has(name)));
          return;
        }

        if (node.type === 'Identifier' && cueNames.has(node.name) && isBareReference(node, parent, prop)) {
          const args = isMinting ? [mint(node.end, (id) => `(${id})`)] : [];
          this.replace({ type: 'CallExpression', callee: { type: 'Identifier', name: node.name }, arguments: args });
          return;
        }

        const isCueCall =
          node.type === 'CallExpression' && node.callee.type === 'Identifier' && cueNames.has(node.callee.name);
        if (isMinting && isCueCall && !isIdLiteral(node.arguments.at(-1))) {
          const lastArg = node.arguments.at(-1);
          node.arguments.push(
            lastArg ? mint(lastArg.end + context.nodeOffset, (id) => `,${id}`) : mint(node.end - 1, (id) => id),
          );
        }
      },
    };
  },
};

registerTranspilerPlugin(cueTranspilerPlugin);
