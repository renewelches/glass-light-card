# Glass Light Card

[![Validate](https://github.com/renewelches/glass-light-card/actions/workflows/validate.yml/badge.svg)](https://github.com/renewelches/glass-light-card/actions/workflows/validate.yml) [![Release](https://github.com/renewelches/glass-light-card/actions/workflows/release.yml/badge.svg)](https://github.com/renewelches/glass-light-card/actions/workflows/release.yml)

A compact liquid-glass light card for Home Assistant, in the same style as the
[Glass Clock Weather Card](https://github.com/ironblaster/glass-clock-weather-card)
and the [Glass Calendar Card](https://github.com/renewelches/glass-calendar-card).

A compact header — icon, name, state — takes one third of the card; a big toggle
button takes the other two thirds. Clicking the header (or the chevron) expands
the full controls below: white temperature, colors and the lights of a group.

- Compact by default; the card sizes itself (`rows: "auto"`)
- Big toggle button with power icon and state label
- White temperature slider and color swatches when the light supports them
- Per-light switches for light groups
- Collapsed/expanded animation, chevron rotation

## Install

Add `https://github.com/renewelches/glass-light-card` as a custom repository
(Marketplace / HACS, category **Dashboard**), then install **Glass Light Card**
and reload the browser (`Ctrl + F5`).

Or manually: copy `dist/glass-light-card.js` into `config/www/`, then add it as
a JavaScript module resource:

```yaml
url: /local/glass-light-card.js
type: module
```

## Usage

Add the card from the dashboard's **Add card** picker (search for **Glass Light
Card**) and configure it in the visual editor. `exclude` and `colors` are only
available in YAML; the editor keeps them as they are.

Or write the YAML yourself:

```yaml
type: custom:glass-light-card
entity: light.living_room
# optional:
name: Living room
icon: mdi:lightbulb
show_temperature: true
show_colors: true
show_members: true
exclude: []          # member entity ids or a regex string
colors: null         # optional swatch list, e.g. ["#ff9a52", [95, 243, 255]]
default_expanded: false
glass: true
border_radius: 28
text_color: null
min_height: 0
font: space_grotesk    # space_grotesk | theme | custom
font_family: ''
```

The big button toggles the light (or group). Clicking the header expands the
controls; clicking again collapses. The button, not the slider, is the main
control — there is no brightness slider.

## License

MIT
