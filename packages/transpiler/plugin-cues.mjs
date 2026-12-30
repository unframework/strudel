import { CUE_FUNCTION_NAMES, CUE_ID_SOURCE, cueRun, isCueId } from '@strudel/core';
import { parse } from 'acorn';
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

// bare references become calls, and both they and calls without an id get one inserted
function cueReferences(program) {
  const shadowed = declaredNames(program);
  const names = new Set(CUE_FUNCTION_NAMES.filter((name) => !shadowed.has(name)));

  return (node, parent, prop) => {
    if (node.type === 'Identifier' && names.has(node.name) && isBareReference(node, parent, prop)) {
      return { kind: 'bare', at: node.end, insert: (id) => `(${id})` };
    }
    const isCall = node.type === 'CallExpression' && node.callee.type === 'Identifier' && names.has(node.callee.name);
    if (!isCall || isIdLiteral(node.arguments.at(-1))) {
      return null;
    }
    const lastArg = node.arguments.at(-1);
    return lastArg
      ? { kind: 'call', at: lastArg.end, insert: (id) => `,${id}` }
      : { kind: 'call', at: node.end - 1, insert: (id) => id };
  };
}

/**
 * Writes a freshly minted id into every cue reference that has none, so that the code evaluated is the code kept
 * @param {string} code
 * @returns {{ code: string, inserts: { from: number, insert: string }[] }} the code with ids, and where they went
 */
export function mintCueIds(code) {
  const program = parse(code, { ecmaVersion: 2022, allowAwaitOutsideFunction: true });
  const references = cueReferences(program);
  const taken = takenIds(code);
  const inserts = [];
  walk(program, {
    // inner references first, for ones ending where an outer call's arguments do
    leave(node, parent, prop) {
      const reference = parent && references(node, parent, prop);
      if (reference) {
        inserts.push({ from: reference.at, insert: reference.insert(`'${cueRun.mint(taken)}'`) });
      }
    },
  });
  inserts.sort((a, b) => a.from - b.from);

  let minted = '';
  let pos = 0;
  for (const { from, insert } of inserts) {
    minted += code.slice(pos, from) + insert;
    pos = from;
  }
  return { code: minted + code.slice(pos), inserts };
}

const cueTranspilerPlugin = {
  walk: (context) => {
    const { options, input } = context;
    const isMinting = options.emitWidgets && cueRun.isMinting;
    const taken = isMinting ? takenIds(input) : new Set();
    let references = () => null;

    const mint = ({ at, insert }) => {
      const id = cueRun.mint(taken);
      context.cueMints ??= [];
      context.cueMints.push({ id, at, insert: insert(`'${id}'`) });
      return literal(id);
    };

    return {
      enter(node, parent, prop) {
        if (node.type === 'Program') {
          references = cueReferences(node);
          return;
        }

        const reference = references(node, parent, prop);
        if (reference?.kind === 'bare') {
          const args = isMinting ? [mint(reference)] : [];
          this.replace({ type: 'CallExpression', callee: { type: 'Identifier', name: node.name }, arguments: args });
        } else if (reference?.kind === 'call' && isMinting) {
          node.arguments.push(mint(reference));
        }
      },
    };
  },
};

registerTranspilerPlugin(cueTranspilerPlugin);
