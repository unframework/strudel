# Sites: linking running code to its text

## Philosophy

The text is the source of truth. An evaluation is a running instance of one snapshot of it. A site is the link between the two: a place in the code, plus handles to whatever live state that code created.

The text can move ahead of what's running, and that's normal. We track the difference per site, so an edit in one place doesn't disturb widgets elsewhere.

Data flows one way, from text to running code. All the session gives back is which handles belong to which range.

## Terms

In the session:

- **Evaluation:** one successful run of some code. It has a version, its sites, and the meta it was given.
- **Site:** a call in the evaluated code, with the mounts it created. A call in a loop is one site with several mounts. An evaluation's sites never change.
- **Mount:** a live handle that a call created while running, such as a slider's cell.
- **Meta:** whatever the caller sent along with the code. The session hands it back without looking inside. The stage puts the pattern's id there, along with the editor's marker.

In the editor:

- **Edit log:** every edit since the pattern was loaded. Each entry holds the text change, whether a widget made it, and which position it returns to if it's an undo or redo.
- **Position:** a point in the log. An `EditLogMarker` names a log and a position in it, and travels as the editor's meta.
- **Revision:** one call's text from one edit of that call to the next, as an object whose identity matters. Edits elsewhere don't change it, a new Go doesn't change it, and undo returns to the same object.
- **Placement:** where a site is in the text now, or hidden, and its current revision.

In widgets:

- **Widget:** an object made for one site of one evaluation. It decides what the site's text means for its mounts.
- **Settled:** a widget's own note that a revision is a complete value meant for the running code, not something half-typed. The editor doesn't know about it.

## Placements are a replay

Placements = the evaluation's sites + the log from its position to now. Nothing else feeds into them, so they can be rebuilt at any time, and caching them is only an optimisation.

- **Go** asks the editor for its code and a marker. The editor keeps no record of having been asked.
- **An evaluation arrives,** and its marker says where to replay from. It doesn't matter how long it took, how many others were started, or whether it's a rerun of older code.
- **An evaluation fails.** The current evaluation stays, so nothing changes.
- **The marker names another log,** because the pattern was loaded again since. Sites are shown only if it was loaded with exactly the evaluated code.

For a frame or two after a new evaluation starts, widgets may still point at the old one. That is harmless.

## How an edit changes placements

1. **Any edit** moves sites. If it changes a site's own text, the site gets a new revision. It makes no difference whether a person or a widget made it.
2. **Deleting or replacing a whole call** hides its site. Pasting the call back doesn't bring the widget back, even in the same position. Only undo or redo does, or another Go.
3. **Undo and redo** are edits like any other, except that they name the position they return to, which the log already knows:
   - Sites whose text changes get back the revision they had there, even if it dates from an earlier evaluation.
   - A hidden site reappears only if that position is no older than the current evaluation. Before that the site didn't exist.

Undo history holds only positions, never sites or widgets, so widgets from an earlier evaluation can't come back.

Undo steps are grouped as CodeMirror does by default, except that widget edits and typing never share a step. Pausing in the middle of a drag can split it in two, and digits typed quickly are undone together.

## Widgets

A widget is an instance of a class, and revisions are what it exchanges with the editor:

```ts
interface SiteRevision {
  readonly text: string;
}

interface SiteContext<M> {
  mounts: M[];
  /** the call as evaluated */
  initialRevision: SiteRevision;
  /** replaces the call's text, or returns null if it can't be edited now */
  onEdit(text: string): SiteRevision | null;
  /** aborts when the editor lets go of the evaluation */
  signal: AbortSignal;
}

interface SiteWidget {
  /** rendered while the site is on screen */
  readonly node: ReactNode;
  /** receives each new revision in order, whoever made it */
  update(revision: SiteRevision): void;
}

type SiteWidgetClass<M> = new (site: SiteContext<M>) => SiteWidget;
```

- **Lifetime:** widgets are created when an evaluation reaches the editor and last until it is replaced or its pattern leaves the stage. Hiding a site or scrolling it out of view only unmounts its `node`, so neither can change the sound.
- **Updates:** `update` also follows the widget's own `onEdit`, once the code that called it is done. The widget can note something about the returned revision first, then do all its live work in `update`.
- **Late evaluations:** the editor replays the edits made since Go to the new widget, one by one and in order, so that a drag followed by typing still applies the drag.
- **Syntax:** the widget parses and writes the call. The editor only replaces text, touching just the part that differs so the cursor and nested sites stay put.
- **Memory across evaluations:** a widget class can keep a module-level `WeakSet` or `WeakMap` keyed by revision. New instances then recognise revisions that earlier ones knew.

## Sliders

A slider can be dragged when every argument is a plain number. Otherwise, as in `slider(n / 10)`, it is shown locked, because there is no text we can safely write.

Settling is how it tells finished values from half-typed ones:

```ts
const settled = new WeakSet<SiteRevision>();

class SliderSite {
  constructor(site) {
    settled.add(site.initialRevision);
  }
  update(revision) {
    this.revision = revision;
    if (settled.has(revision)) this.apply(revision);
  }
  drag(value) {
    const revision = this.site.onEdit(withValue(this.revision.text, value));
    if (revision !== null) settled.add(revision);
  }
}
```

It is grey while the number in the text differs from the one in its cell, with the thumb at the number in the text. It can apply a new value, but not a new min, max or step, which lock it until Go.

A revision can be settled at any time, not just when it is made. A widget could settle only on mouse release, after a pause, or from a button that settles typed text.

1. Go creates a cell holding 0.5, which the pattern reads whenever it's queried.
2. Dragging to 0.7 updates the text, then the cell. New notes use it, and sounding notes follow where aftertouch supports that control.
3. Undo restores 0.5 in both.
4. Typing 0.9 turns the slider grey, and you still hear 0.5.
5. Grabbing the slider picks up 0.9 and continues from there. Pressing Go instead creates a fresh cell at 0.9.

Undoing across a Go, after dragging to 0.7, typing two more digits and pressing Go:

| Action | Text | Settled | You hear |
| --- | --- | --- | --- |
| Go | 0.712 | yes, evaluated | 0.712 |
| Undo | 0.71 | no, half-typed | 0.712 |
| Undo | 0.7 | yes, dragged | 0.7 |
| Undo | 0.5 | yes, evaluated earlier | 0.5 |

## Limits

- **An evaluation arriving in the middle of a drag** replaces the widget and ends the drag. The value dragged so far is kept.
- **Calls that mounted nothing** get no widget. That covers branches not taken, loops that ran zero times, and callbacks that only run when the pattern is queried.
- **Edits around a site aren't interpreted.** Changing a loop's count doesn't change how many mounts its site has until Go.
- **Switching patterns** starts a new log, so after a drag, coming back shows no widgets until the next Go.

## Where it lives

In `studio/src/editor`: `editLog.ts` has the log, positions and revisions, and the replay that tracks regions of evaluated code through it, `playing.ts` what is playing, `sitePlacements.ts` the sites' placements, `siteWidget.ts` the widget interface, and `siteWidgetHost.ts` creates widgets and passes revisions to and from them. `sliderSite.tsx` and `controlSite.tsx` are the widgets. Hap highlights are tracked by the same replay.
