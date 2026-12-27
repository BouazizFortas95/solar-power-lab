**English** | [العربية](README.ar.md)

# Solar Power Lab

A 3D browser game about power from the sun: set up panels, a battery and a charge controller for a small cabin, connect them cable by cable, and then let the days pass. Will the refrigerator still be running after three grey days? English and Arabic.

**[Play it in your browser](https://bouazizfortas95.github.io/solar-power-lab/)**

Everything in this game runs on the low voltage of a battery and a few small panels. There is no mains power, and batteries and controllers stay closed. Low voltage can still start a fire: a real battery can melt metal, which is why the game asks for a fuse at every battery.

## Screenshots

![The main menu: a cabin with two panels in the morning sun](docs/screenshots/home.jpg)

| | |
| --- | --- |
| ![Two panels in a row, and the shadow of a tree on one of them](docs/screenshots/shade.jpg) The shadow of a tree on one panel, and why the other one suffers too | ![A repair in the snow with two needs that are not met](docs/screenshots/repair.jpg) A repair: it has been snowing for days, and the lamp stays dark |
| ![The cabin in the evening with a glowing heater and a table of watt-hours](docs/screenshots/evening.jpg) An evening in the free lab, with every watt-hour accounted for | ![The curve of a panel with its best point](docs/screenshots/academy.jpg) The academy: look for the voltage at which a panel gives most |

<img src="docs/screenshots/mobile.jpg" width="280" alt="Phone layout"> <img src="docs/screenshots/ar/mobile.jpg" width="280" alt="Phone layout in Arabic">

## What you can do

| Mode | Content |
| --- | --- |
| Missions | 10 guided lessons: a pump that runs on sunlight, tilt and direction, light after sunset, fuses, counting watt-hours, shade, long cables, getting the last watt out of a panel, three grey days, and a cabin of your own |
| Repairs | 10 plants with something wrong: swapped cables, dust, snow, a fuse that is too small, a cable that is too thin, or a battery that dies too early |
| Exam | 3 customers, each with a wish list, a target price and a target time, and a grade at the end |
| Free lab | A cabin of your own in any season and any weather, or one of three finished examples to take apart. It is saved in your browser |
| Academy | 12 short topics and two experiments: the curve of a panel, and how much it collects at every tilt |

There are 14 kinds of part: two panels, two controllers, two batteries, a fuse, and seven devices from a lamp to a water pump. Cables come in three thicknesses, and fuses in six sizes.

The chart below the picture shows the whole day: what the panels give, what the devices use, and how full the battery is. Time can run, run faster, or jump to any hour that you click.

Everything you can do in the 3D view also works from the panel with the keyboard: placing, moving, connecting and setting parts.

## Run

    npm install
    npm run dev        # development server
    npm run build      # production files in dist/
    npm run preview    # serve the production build
    npm test           # sun, panel, battery, cable, mission, repair, exam and translation tests

The production build must be opened through a web server, not as a local file.

## What is simulated

Every five minutes of game time the game works out where the sun stands, how much light reaches each part of each panel, and which voltages and currents result in all cables. The shadow you see on a panel is the shadow that takes its light: picture and calculation use the same tree, the same cabin and the same panels.

Test results are not looked up in a list. For a repair or an exam the game takes a fresh copy of your plant and lets it live through the days that the task asks for. The pale lines in the chart are such a copy too: they show how the day will go on if you change nothing.

Modelled:

- the path of the sun at 35° north in summer, spring and winter, and light through clear air, clouds and snowfall
- tilt, direction, shade, dust, snow, and the temperature of the cells
- the curve of each panel, with groups of cells that share a diode
- the difference between a simple controller and one that looks for the best voltage (MPPT)
- batteries whose voltage sinks under load, and a controller that switches the devices off before the battery is empty
- voltage and energy lost in a cable, by its length and thickness
- fuses that blow, and cables that burn if no fuse protects them

Simplified:

- The controller knows exactly how full the battery is. Real ones can only estimate it.
- A fuse blows, or a cable burns, as soon as the current is too high. Real ones take from a moment to hours, depending on the current.
- Batteries do not age, and cold does not make them weaker. Since lithium batteries must not be charged below 0 °C, all batteries stand inside.
- An MPPT controller always loses 4 % when it converts.
- Swapped or too high voltage does no lasting damage here. Real devices can break.
- Clouds follow a fixed pattern, so the same day can be repeated and compared.
- Prices are invented and only meant for comparing.

This game does not replace training. Work on a roof, and plants with more than a few small panels, belong to trained people.

The sounds are made by the program and were not checked by ear. The phone layout was checked in a browser at phone size, not on a real phone.

## Structure

| Folder | Purpose |
| --- | --- |
| `src/engine` | Pure logic. `parts.ts` (data sheets), `board.ts` (parts, cables, actions), `sun.ts` (sun, clouds, temperature), `site.ts` (where things stand, and their shadows), `panel.ts` (curve of a panel), `net.ts` (voltages in a network), `sim.ts` (runs a plant), `saver.ts` (what the energy saver switches off first), `goals.ts` (mission steps and tests), `content.ts` (missions, faults, exams), `score.ts` |
| `src/scene` | 3D landscape, cabin, parts, cables, camera |
| `src/ui` | Menus, parts panel, chart of the day, energy table, academy |
| `src/i18n` | All text, `en.ts` and `ar.ts` |
| `src/store` | Game state, saved in the browser |
| `src/audio` | Synthesised sounds |

`apply(board, action)` never changes its input. The game, the "Show me" button and the tests all use it.

## Adding a fault

Add an entry to `FAULTS` in `src/engine/content.ts`: `make` builds the broken plant, `checks` lists what it must do and `cure` is the repair. Then add its text to `en.ts` and `ar.ts`. The tests check that the plant fails before the cure and passes after it.

In `ar.ts`, put at most one vowel mark on a letter. A test looks for a second one.

## License

[MIT](LICENSE)
