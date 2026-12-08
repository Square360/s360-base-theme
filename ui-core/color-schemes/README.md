# Color schemes

Each file in this folder defines one color scheme as a Sass map (for example
`$white` in `white.scss`). `index.scss` forwards every scheme.

`ui/src/base/_root.scss` only defines `white`, the default scheme, on `:root`
using `map-helpers.to-css-vars()`.

The usage of every scheme defined here, white included, is set in
`ui/src/base/data-color-schemes/`, in a file named after the scheme (for
example `white.scss`). That file outputs the scheme's map as CSS custom
properties with `map-helpers.to-css-vars()`, scoped to
`[data-color-scheme="<name>"]`. Its `<name>.js` entry imports the stylesheet.

## How a map becomes custom properties

Each key becomes a custom property name. A nested map adds another `--` to
the name, so keys are joined with `--` at every level.

```scss
$white: (
  'text-color': colors.$black,   // --text-color
  'heading': (
    'color': colors.$brand-blue, // --heading--color
  ),
);
```

## Conventions

- Use the component name (BEM block) as the first level, then the element,
  then the property, so the variable matches the markup.
- Keys are plain strings in kebab-case. Values are Sass colors or anything
  that can be interpolated into a custom property.
- Every scheme must define the same keys so components work under any
  `[data-color-scheme]`.

## The `DEFAULT` key

A key can't hold both a value and child keys. To have `--a--color` and
`--a--color--active` together, nest them and name the plain one `DEFAULT`.
It outputs the parent's name with no suffix:

```scss
'a': (
  'color': (
    'DEFAULT': #color, // --a--color
    'active': #active-color, // --a--color--active
  ),
),
```

`DEFAULT` is only valid inside a nested map. Using it at the top level of a
scheme is a compile error.

## Adding a scheme

1. Create `<name>.scss` with a map named `$<name>` that has the same keys.
2. Add `@forward './<name>.scss';` to `index.scss`.
3. Create `ui/src/base/data-color-schemes/<name>.scss` that includes the map
   under `[data-color-scheme="<name>"]`:

   ```scss
   @use "@s360-base-theme/ui-core/color-schemes";
   @use "@s360-base-theme/ui-core/map-helpers";

   [data-color-scheme="<name>"] {
     @include map-helpers.to-css-vars(color-schemes.$<name>);
   }
   ```

4. Add `ui/src/base/data-color-schemes/<name>.js` containing
   `import './<name>.scss';`.
