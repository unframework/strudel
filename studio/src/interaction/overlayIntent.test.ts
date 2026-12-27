// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { createElement as h, Fragment } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type Location,
  type NavigateFunction,
} from 'react-router';
import {
  OverlayScope,
  useOverlayIntent,
  useOverlayValue,
  type OverlayIntent,
  type OverlayValue,
} from './overlayIntent.ts';

afterEach(cleanup);

interface Harness {
  intents: OverlayIntent[];
  location: Location;
  navigate: NavigateFunction;
}

function Overlay({ slot, harness }: { slot: number; harness: Harness }) {
  harness.intents[slot] = useOverlayIntent();
  return null;
}

function Router({ harness, children }: { harness: Harness; children?: React.ReactNode }) {
  harness.location = useLocation();
  harness.navigate = useNavigate();
  return h(Fragment, null, children);
}

function setup(count = 1) {
  const harness = { intents: [] } as unknown as Harness;
  const tree = (mounted: boolean) =>
    h(
      MemoryRouter,
      null,
      h(
        Router,
        { harness },
        mounted && Array.from({ length: count }, (_, slot) => h(Overlay, { key: slot, slot, harness })),
      ),
    );
  const view = render(tree(true));
  return { harness, unmountOverlays: () => view.rerender(tree(false)) };
}

test('show opens and claims a history entry; close pops it', async () => {
  const { harness } = setup();
  const initialKey = harness.location.key;
  assert.equal(harness.intents[0].isOpen, false);

  await act(async () => harness.intents[0].show());
  assert.equal(harness.intents[0].isOpen, true);
  assert.notEqual(harness.location.key, initialKey);

  await act(async () => {
    harness.intents[0].close();
  });
  assert.equal(harness.intents[0].isOpen, false);
  assert.equal(harness.location.key, initialKey);
});

test('close() resolves once the overlay entry has left history', async () => {
  const { harness } = setup();

  await act(async () => harness.intents[0].show());
  assert.equal(harness.intents[0].isOpen, true);

  let resolvedWhileOpen: boolean | null = null;
  await act(async () => {
    harness.intents[0].close().then(() => {
      resolvedWhileOpen = harness.intents[0].isOpen;
    });
  });

  assert.equal(harness.intents[0].isOpen, false);
  assert.equal(resolvedWhileOpen, false);
});

test('hardware back abandons the intent', async () => {
  const { harness } = setup();
  const initialKey = harness.location.key;

  await act(async () => harness.intents[0].show());
  await act(async () => harness.navigate(-1));

  assert.equal(harness.intents[0].isOpen, false);
  assert.equal(harness.location.key, initialKey);
});

test('app navigation while open closes the intent and stays put', async () => {
  const { harness } = setup();

  await act(async () => harness.intents[0].show());
  await act(async () => harness.navigate('/elsewhere'));

  assert.equal(harness.intents[0].isOpen, false);
  assert.equal(harness.location.pathname, '/elsewhere');
});

test('nested intents abandon innermost-first on back', async () => {
  const { harness } = setup(2);
  const initialKey = harness.location.key;

  await act(async () => harness.intents[0].show());
  await act(async () => harness.intents[1].show());
  assert.equal(harness.intents[0].isOpen, true);
  assert.equal(harness.intents[1].isOpen, true);

  await act(async () => harness.navigate(-1));
  assert.equal(harness.intents[1].isOpen, false);
  assert.equal(harness.intents[0].isOpen, true);

  await act(async () => harness.navigate(-1));
  assert.equal(harness.intents[0].isOpen, false);
  assert.equal(harness.location.key, initialKey);
});

test('closing a non-topmost intent leaves the outer one open', async () => {
  const { harness } = setup(2);

  await act(async () => harness.intents[0].show());
  await act(async () => harness.intents[1].show());

  await act(async () => {
    harness.intents[0].close();
  });
  assert.equal(harness.intents[0].isOpen, false);
  assert.equal(harness.intents[1].isOpen, true);
});

test('unmount while open leaves the claimed entry in place', async () => {
  const { harness, unmountOverlays } = setup();
  const initialKey = harness.location.key;

  await act(async () => harness.intents[0].show());
  const openKey = harness.location.key;
  assert.notEqual(openKey, initialKey);

  await act(async () => unmountOverlays());
  assert.equal(harness.location.key, openKey);
});

test('navigating away while open unmounts without snapping back', async () => {
  let intent: OverlayIntent = null!;
  let navigate: NavigateFunction = null!;
  let pathname = '';

  function Home() {
    intent = useOverlayIntent();
    navigate = useNavigate();
    pathname = useLocation().pathname;
    return null;
  }
  function Other() {
    pathname = useLocation().pathname;
    return null;
  }

  render(
    h(
      MemoryRouter,
      { initialEntries: ['/'] },
      h(Routes, null, h(Route, { path: '/', element: h(Home) }), h(Route, { path: '/other', element: h(Other) })),
    ),
  );

  await act(async () => intent.show());
  assert.equal(intent.isOpen, true);

  await act(async () => navigate('/other'));
  assert.equal(pathname, '/other');
});

interface NestedHarness {
  sheet: OverlayIntent;
  drill: OverlayValue<string>;
  location: Location;
  navigate: NavigateFunction;
}

function Drill({ harness }: { harness: NestedHarness }) {
  harness.drill = useOverlayValue<string>();
  return null;
}

function Sheet({ harness }: { harness: NestedHarness }) {
  harness.sheet = useOverlayIntent();
  harness.location = useLocation();
  harness.navigate = useNavigate();
  return h(OverlayScope, {
    intent: harness.sheet,
    children: h(Drill, { harness }),
  });
}

function setupNested() {
  const harness = {} as NestedHarness;
  render(h(MemoryRouter, null, h(Sheet, { harness })));
  return harness;
}

test('a value overlay carries its value on the history entry', async () => {
  const harness = setupNested();
  assert.equal(harness.drill.value, null);

  await act(async () => harness.drill.show('abc'));
  assert.equal(harness.drill.value, 'abc');

  await act(async () => harness.navigate(-1));
  assert.equal(harness.drill.value, null);
});

test('back from a nested overlay returns to its parent', async () => {
  const harness = setupNested();

  await act(async () => harness.sheet.show());
  await act(async () => harness.drill.show('abc'));
  await act(async () => harness.navigate(-1));

  assert.equal(harness.drill.value, null);
  assert.equal(harness.sheet.isOpen, true);
});

test('closing a parent pops its nested overlays with it', async () => {
  const harness = setupNested();
  const initialKey = harness.location.key;

  await act(async () => harness.sheet.show());
  await act(async () => harness.drill.show('abc'));
  await act(async () => {
    harness.sheet.close();
  });

  assert.equal(harness.sheet.isOpen, false);
  assert.equal(harness.drill.value, null);
  assert.equal(harness.location.key, initialKey);
});

function setupOnClose() {
  const closes: Array<string | undefined> = [];
  const harness = {} as { overlay: OverlayValue<string, string>; navigate: NavigateFunction };
  function Panel() {
    harness.overlay = useOverlayValue<string, string>({ onClose: (reason) => closes.push(reason) });
    harness.navigate = useNavigate();
    return null;
  }
  render(h(MemoryRouter, null, h(Panel)));
  return { harness, closes };
}

test('onClose receives the close() reason before close() resolves', async () => {
  const { harness, closes } = setupOnClose();

  await act(async () => harness.overlay.show('a'));
  let closesAtResolve: Array<string | undefined> = [];
  await act(async () => {
    void harness.overlay.close('done').then(() => (closesAtResolve = [...closes]));
  });
  assert.deepEqual(closesAtResolve, ['done']);
});

test('onClose runs without a reason on hardware back', async () => {
  const { harness, closes } = setupOnClose();

  await act(async () => harness.overlay.show('a'));
  await act(async () => harness.navigate(-1));
  assert.deepEqual(closes, [undefined]);
});

test('a reason from an earlier close() does not leak into a later back', async () => {
  const { harness, closes } = setupOnClose();

  await act(async () => harness.overlay.show('a'));
  await act(async () => {
    void harness.overlay.close('done');
  });
  await act(async () => harness.overlay.show('b'));
  await act(async () => harness.navigate(-1));
  assert.deepEqual(closes, ['done', undefined]);
});

test('onClose does not run when the value is replaced while open', async () => {
  const { harness, closes } = setupOnClose();

  await act(async () => harness.overlay.show('a'));
  await act(async () => harness.overlay.show('b'));
  assert.equal(harness.overlay.value, 'b');
  assert.deepEqual(closes, []);
});
