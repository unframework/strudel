import { syntaxTree } from '@codemirror/language';
import { Prec } from '@codemirror/state';
import { Decoration, EditorView, keymap, ViewPlugin, WidgetType } from '@codemirror/view';
import { controlCallEndingAt, findControlCalls, LEARN_TYPES } from './calls.mjs';
import { controller, deck } from './rig.mjs';

const BLINK_MS = 250;

const formats = {
  cc: (value) => value.toFixed(2),
  note: (value) => (value ? 'on' : 'off'),
};

const valueBoxes = {
  cc: { width: '4ch', top: '1px' },
  note: { width: '3ch', top: '-1px' },
};

function writeLearned(view, dom, num) {
  const call = controlCallEndingAt(view.state, view.posAtDOM(dom));
  call && view.dispatch({ changes: call.edit(num) });
}

function progressToBoundary(now, align) {
  return align > 0 ? (now % align) / align : 0;
}

/**
 * Inline value and learn button for one control. With an alignment it shows what a reader with that
 * alignment hears and a ring filling up to the boundary where a pending change lands, without one the latest value.
 */
export class ControlWidget extends WidgetType {
  /**
   * Widget for one control call
   * @param {'cc' | 'note'} kind
   * @param {number | null} num null for a call without a number yet
   * @param {object} [options]
   * @param {number | null} [options.align] alignment of the reader shown, null for the latest value
   * @param {boolean} [options.isStale] whether the call was edited since it was evaluated
   */
  constructor(kind, num, { align = null, isStale = false } = {}) {
    super();
    this.kind = kind;
    this.num = num;
    this.align = align;
    this.isStale = isStale;
  }

  /**
   * Same control shown the same way, so the DOM is kept
   * @param {ControlWidget} other
   * @returns {boolean}
   */
  eq(other) {
    return (
      other.kind === this.kind && other.num === this.num && other.align === this.align && other.isStale === this.isStale
    );
  }

  /**
   * Builds the widget, which then follows the deck every frame until removed
   * @param {EditorView} view
   * @returns {HTMLElement}
   */
  toDOM(view) {
    const wrap = document.createElement('span');
    wrap.className = 'cm-linectrl';
    wrap.classList.toggle('cm-linectrl-stale', this.isStale);
    const value = wrap.appendChild(document.createElement('span'));
    value.className = 'cm-linectrl-value';
    Object.assign(value.style, valueBoxes[this.kind]);
    const ring = wrap.appendChild(document.createElement('span'));
    ring.className = 'cm-linectrl-ring';
    const button = wrap.appendChild(document.createElement('button'));
    button.className = 'cm-linectrl-learn';
    button.textContent = '●';
    button.title = this.kind === 'cc' ? 'Learn the next CC' : 'Learn the next note';

    let learner = { isArmed: false, cancel: () => {} };
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => {
      view.focus();
      if (learner.isArmed) {
        learner.cancel();
      } else {
        learner = controller.learn(LEARN_TYPES[this.kind], (num) => writeLearned(view, wrap, num));
      }
    });

    const isSwitch = this.kind === 'note';
    const read = this.num === null || this.align === null ? null : deck.reader(this.kind, this.num, this.align);
    const render = () => {
      const latest = this.num === null ? null : deck.value(this.kind, this.num);
      const now = deck.now();
      const heard = read === null || now === null ? latest : read(now);
      const text = heard === null ? '–' : formats[this.kind](heard);
      if (value.textContent !== text) {
        value.textContent = text;
      }
      value.classList.toggle('cm-linectrl-on', isSwitch && heard > 0);
      value.classList.toggle('cm-linectrl-off', isSwitch && !heard);
      const isPending = heard !== latest;
      ring.style.display = isPending ? '' : 'none';
      if (isPending) {
        ring.style.setProperty('--progress', `${progressToBoundary(now, this.align)}turn`);
      }
      button.classList.toggle('cm-linectrl-armed', learner.isArmed);
      button.style.opacity = learner.isArmed && (Date.now() / BLINK_MS) % 2 < 1 ? 0.3 : '';
    };
    const tick = () => {
      if (!wrap.isConnected) {
        learner.cancel();
        return;
      }
      render();
      requestAnimationFrame(tick);
    };
    render();
    requestAnimationFrame(tick);
    return wrap;
  }

  /**
   * The editor ignores clicks on the learn button
   * @returns {boolean}
   */
  ignoreEvent() {
    return true;
  }
}

function buildDecorations(view) {
  const widgets = new Map();
  for (const { from, to } of view.visibleRanges) {
    for (const call of findControlCalls(view.state, from, to)) {
      widgets.set(call.to, Decoration.widget({ widget: new ControlWidget(call.kind, call.num), side: 1 }));
    }
  }
  return Decoration.set(
    [...widgets].map(([pos, widget]) => widget.range(pos)),
    true,
  );
}

const theme = EditorView.baseTheme({
  '.cm-linectrl': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    marginLeft: '2px',
    padding: '0 3px',
    fontSize: '0.65em',
    verticalAlign: 'middle',
    lineHeight: '1.4',
    border: '1px solid color-mix(in srgb, currentColor 30%, transparent)',
    borderRadius: '3px',
  },
  '.cm-linectrl-stale': {
    opacity: '0.4',
  },
  '.cm-linectrl-ring': {
    width: '0.8em',
    height: '0.8em',
    borderRadius: '50%',
    background: 'conic-gradient(currentColor var(--progress), color-mix(in srgb, currentColor 25%, transparent) 0)',
  },
  '.cm-linectrl-value': {
    position: 'relative',
    display: 'inline-block',
    textAlign: 'center',
  },
  '.cm-linectrl-on': {
    color: '#fff',
  },
  '.cm-linectrl-off': {
    opacity: '0.45',
  },
  '.cm-linectrl-learn': {
    padding: '0',
    fontSize: '1.5em',
    lineHeight: '1',
    color: 'inherit',
    opacity: '0.5',
    cursor: 'pointer',
  },
  '.cm-linectrl-learn.cm-linectrl-armed': {
    color: '#f43f5e',
    opacity: '1',
  },
});

/** Theme and Escape-to-disarm for `ControlWidget`, however the widgets are placed */
export const controlWidgetSupport = [
  Prec.highest(
    keymap.of([
      {
        key: 'Escape',
        run: () => controller.isLearning() && (controller.stopLearning(), true),
      },
    ]),
  ),
  theme,
];

/**
 * Inline widgets after `IN(…)` and `BIN(…)` calls: the control's current value
 * and a learn button that writes the next CC or note number from the controller into the call. Escape disarms it.
 */
export const controlWidgets = [
  ViewPlugin.fromClass(
    class {
      constructor(view) {
        this.decorations = buildDecorations(view);
      }

      update(update) {
        if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
  controlWidgetSupport,
];
