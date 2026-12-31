# Site widgets

A site is a call in the evaluated code, such as `slider(0.5)` or the `_plot()` in `sine._plot()`, and its mounts are the live state that call created. Widgets link the two while the text moves on.

- The **edit log** holds every edit since the pattern was loaded.
- A **placement** is where a site is in the text now. Placements are replayed from the evaluated code through the log, so late evaluations, undo and redo need no special handling.
- A **revision** is a call's text between two edits of it. Undo returns to the same object, so widgets can remember things about it.
- A **widget** lives as long as its evaluation. It gets each revision in order and decides what to apply to the mounts.
- A **gesture** is one drag or run of keypresses on a widget. Its edits are one undo step.
