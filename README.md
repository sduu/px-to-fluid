# px-to-fluid

Convert `px` to `vw`, `min()` or `clamp()` in CSS and SCSS, and convert it back with the same shortcut.

![Pressing the shortcuts turns 20px into vw, min() and clamp(), and back into px](https://raw.githubusercontent.com/sduu/px-to-fluid/main/images/demo.gif)

## Usage

Put the cursor on a value, or select one or more lines, and press a shortcut.

| Shortcut | Converts | Example (750px viewport) |
|---|---|---|
| `Alt+Q` | px ↔ vw | `4px` ↔ `0.533vw` |
| `Alt+X` | px ↔ min() | `4px` ↔ `min(0.533vw, 4px)` |
| `Alt+Shift+X` | px ↔ clamp() | `20px` ↔ `clamp(10px, 2.667vw, 20px)` |

- On macOS, `Alt` is the `Option` key.
- All three shortcuts turn `min()`, `max()` and `clamp()` back into the original px value.
- Negative values stay valid CSS: `-4px` becomes `max(-0.533vw, -4px)`.
- After converting a single value to `clamp()`, the minimum is selected so you can type a new one.

## Settings

| Setting | Default | Description |
|---|---|---|
| `pxToFluid.viewportWidth` | `750` | Width of your design in px. `100vw` equals this width. |
| `pxToFluid.unitPrecision` | `3` | Maximum number of decimal places. |
| `pxToFluid.clampMinRatio` | `0.5` | Minimum of `clamp()` as a ratio of the original value. |
| `pxToFluid.minFontSize` | `11` | Smallest `clamp()` minimum for font sizes, in px. |

`minFontSize` applies to `font-size`, to the size in the `font` shorthand, and to variables with `font-size` in their name. With the defaults, `font-size: 16px` becomes `clamp(11px, 2.133vw, 16px)` instead of starting at 8px. Font sizes at or below `minFontSize` are not converted to `clamp()`.

## What is left unchanged

- Comments, strings, `url()` and `@media` conditions
- `0px`, and values that would round to 0
- `min()`, `max()` and `clamp()` with other contents, such as `min(100%, 300px)`

## Notes

- Converting `clamp()` back to px keeps the largest px value. A minimum you typed yourself is lost.
- If a shortcut runs a different command, check your own keyboard shortcuts. They take priority over the defaults of an extension.
- Old Sass compilers such as `node-sass` may reject `min()` and `max()` with mixed units.

## Credits

Inspired by [px-to-vw](https://github.com/usecodelee/px-to-vw). The code is written from scratch.

## License

MIT
