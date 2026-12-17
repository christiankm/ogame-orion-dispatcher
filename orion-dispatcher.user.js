// ==UserScript==
// @name         OGame Orion Dispatcher
// @namespace    https://github.com/christiankm/ogame-orion-dispatcher
// @version      0.1.0
// @description  Kopiér Orion-missioner til Raid-sim: alt på én gang, missionsteksten eller bølgernes API-koder.
// @author       Christian Mitteldorf
// @match        https://*.ogame.gameforge.com/game/index.php*
// @grant        GM_setClipboard
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/christiankm/ogame-orion-dispatcher/main/orion-dispatcher.user.js
// @downloadURL  https://raw.githubusercontent.com/christiankm/ogame-orion-dispatcher/main/orion-dispatcher.user.js
// ==/UserScript==

(function () {
  'use strict';

  if (!/[?&]component=orion\b/.test(location.search)) return;

  const BAR = 'ood-bar';
  const parser = new DOMParser();

  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const digits = (s) => +String(s || '').replace(/\D/g, '') || 0;

  // Each wave's API button carries the wave's API JSON in its tooltip, inside an <input>.
  function waveCodes(mission) {
    return [...mission.querySelectorAll('.waveApiButton')]
      .map((button) => {
        const tip = parser.parseFromString(button.getAttribute('data-tooltip-title') || '', 'text/html');
        const input = tip.querySelector('input');
        if (!input) return null;
        try {
          return { button, raw: input.value, json: JSON.parse(input.value) };
        } catch (e) {
          return null;
        }
      })
      .filter(Boolean);
  }

  // Builds the same RSIMO1 payload as Raid-sim's bookmarklet, which its Orion tab reads in one paste.
  function simPayload(mission) {
    const q = (s) => mission.querySelector(s);
    const cost = q('.rewardCostsValue');
    const o = {
      n: text(q('.missionNameText')),
      l: digits(text(q('.missionLevel'))),
      s: mission.querySelectorAll('.missionDifficultyStars img').length,
      lev: q('.scannerResultTypeIcon.delivery') ? 1 : 0,
      li: digits(cost && cost.getAttribute('data-tooltip-title')),
      p: [0, 0, 0],
      sh: 0,
      w: [],
    };

    mission.querySelectorAll('.possibleRewardsList .rewardLine').forEach((line) => {
      const icon = line.querySelector('resource-icon, technology-icon');
      if (!icon) return;
      const kind = String(icon.className);
      const amount = text(line.querySelector('.rewardAmount'));
      if (/metal/.test(kind)) o.p[0] = digits(amount);
      else if (/crystal/.test(kind)) o.p[1] = digits(amount);
      else if (/deuterium/.test(kind)) o.p[2] = digits(amount);
      else if (/randomShips/.test(kind)) {
        // A range like "10 – 25": the sim uses the top of it.
        const parts = amount.split(/[–-]/);
        o.sh = digits(parts[parts.length - 1]);
      }
    });

    waveCodes(mission).forEach(({ button, json }) => {
      const row = button.closest('.missionDetailsRow');
      const r = json.researches || {};
      const wave = {
        c: json.coords,
        t: row && row.children[1] ? text(row.children[1]) : '',
        r: [+r[109] || 0, +r[110] || 0, +r[111] || 0],
        x: {},
      };
      ['ships', 'defenses'].forEach((group) => {
        const units = json[group] || {};
        Object.keys(units).forEach((id) => {
          const v = units[id];
          const amount = typeof v === 'object' ? +v.amount : +v;
          if (!(amount > 0)) return;
          const entry = [amount];
          if (typeof v === 'object' && (v.weapon || v.shield || v.armor)) {
            entry.push(+v.weapon || 0, +v.shield || 0, +v.armor || 0);
          }
          wave.x[id] = entry;
        });
      });
      o.w.push(wave);
    });

    return o.w.length ? 'RSIMO1:' + JSON.stringify(o) : null;
  }

  const BLOCK = /^(DIV|P|LI|UL|OL|TR|TABLE|TBODY|THEAD|SECTION|ARTICLE|HEADER|FOOTER|H[1-6])$/;

  // Reads the mission as lines of text, including details that are collapsed and hidden.
  function missionText(mission) {
    let out = '';
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        out += node.nodeValue.replace(/\s+/g, ' ');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.classList.contains(BAR) || /^(SCRIPT|STYLE|INPUT|BUTTON)$/.test(node.tagName)) return;
      if (node.tagName === 'BR') {
        out += '\n';
        return;
      }
      const block = BLOCK.test(node.tagName);
      if (block) out += '\n';
      node.childNodes.forEach(walk);
      out += block ? '\n' : ' ';
    };
    walk(mission);
    return out
      .split('\n')
      .map((line) => line.replace(/ {2,}/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  }

  function copy(value) {
    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(value, 'text');
      return Promise.resolve();
    }
    return navigator.clipboard.writeText(value);
  }

  function button(label, title, getValue) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const value = getValue();
      if (!value) {
        flash(b, 'Ingen bølger fundet', 'ood-warn');
        return;
      }
      copy(value).then(
        () => flash(b, 'Kopieret ✓', 'ood-ok'),
        () => flash(b, 'Kunne ikke kopiere', 'ood-warn')
      );
    });
    return b;
  }

  function flash(b, message, cls) {
    const label = b.dataset.label || b.textContent;
    b.dataset.label = label;
    b.textContent = message;
    b.classList.add(cls);
    clearTimeout(b._oodTimer);
    b._oodTimer = setTimeout(() => {
      b.textContent = label;
      b.classList.remove(cls);
    }, 1600);
  }

  function addBar(mission) {
    if (mission.querySelector(':scope > .' + BAR)) return;
    const bar = document.createElement('div');
    bar.className = BAR;
    bar.addEventListener('click', (e) => e.stopPropagation());
    bar.append(
      button('Raid-sim', 'Kopiér hele missionen. Indsæt i Raid-sims Orion-fane, så udfyldes alt og simmet starter.', () =>
        simPayload(mission)
      ),
      button('Tekst', 'Kopiér missionsteksten: navn, præmier, pris og ankomsttider.', () => missionText(mission)),
      button('API-koder', 'Kopiér API-koderne for alle bølger, én pr. linje.', () => {
        const codes = waveCodes(mission).map((w) => w.raw);
        return codes.length ? codes.join('\n') : null;
      })
    );
    mission.prepend(bar);
  }

  function scan() {
    document.querySelectorAll('.anomalyMission').forEach(addBar);
  }

  const style = document.createElement('style');
  style.textContent = `
    .${BAR} { display: flex; flex-basis: 100%; width: 100%; gap: 6px; padding: 4px 6px; box-sizing: border-box; }
    .${BAR} button { font: bold 11px Verdana, Arial, sans-serif; color: #fff; background: #3e5a76; border: 1px solid #6f9fc8;
      border-radius: 3px; padding: 3px 8px; cursor: pointer; }
    .${BAR} button:hover { background: #4f7397; }
    .${BAR} button.ood-ok { background: #3f7a3f; border-color: #79c279; }
    .${BAR} button.ood-warn { background: #8a3b2b; border-color: #d9826f; }
  `;
  document.head.appendChild(style);

  // OGame loads the missions by ajax and replaces single rows when they refresh.
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      scan();
    }, 50);
  }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
