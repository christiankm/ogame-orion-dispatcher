# ogame-orion-dispatcher

A Tampermonkey userscript for OGame's Orion missions. It adds three copy buttons
to every mission on the Orion → Missioner page, so you can paste the mission
into Raid-sim without selecting text or opening each wave's API tooltip.

- **Raid-sim** copies the whole mission as one line starting with `RSIMO1:`.
  Paste it into the API code field on Raid-sim's Orion tab, and it fills in the
  waves, prize, lithium cost and arrival time, then starts the sim.
- **Tekst** copies the mission's text: name, level, prizes, cost and wave
  arrival times. It goes in Raid-sim's "Indsæt tekst i stedet" field.
- **API-koder** copies the API code of every wave, one per line.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser.
2. Open
   [orion-dispatcher.user.js](https://raw.githubusercontent.com/christiankm/ogame-orion-dispatcher/main/orion-dispatcher.user.js)
   and click Install.
3. Reload the Orion page in OGame.

Tampermonkey checks the same link for updates.
