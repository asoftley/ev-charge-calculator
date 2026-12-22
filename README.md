# EV charge calculator

Works out how long an electric car will take to charge at home, and whether it will finish before off-peak electricity ends. It runs in a phone's browser, can be added to the home screen, and works offline.

- Pick a car, or enter the battery size and AC limit for one that isn't listed.
- Set the off-peak hours and charger output.
- See the finish time and the highest target that fits off-peak.

Settings are stored only on the device.

## Changing it

- Cars are in `cars.js`, one per line.
- After changing any file, raise the version number at the top of `sw.js`, or phones will keep using their saved copy.

Battery figures are from [EV Database](https://ev-database.org/uk/), read in December 2026. Times are estimates.
