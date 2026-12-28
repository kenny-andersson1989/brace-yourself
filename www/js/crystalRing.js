// Each reflection moves along one bevel and changes length independently.
function reflection(angle, radius, lap, flare, now) {
  const delay = seconds => -(now % (seconds * 1000)) + 'ms';
  return `<g transform="rotate(${angle} 110 110)">
    <g class="crystal-glint" style="--lap:${lap}s;--start:${delay(lap)}">
      <g transform="translate(110 ${110-radius})">
        <g class="crystal-flare" style="--flare:${flare}s;--phase:${delay(flare)}">
          <ellipse rx="21" ry="6.8" fill="url(#crystal-light)" opacity=".74"/>
          <path d="M-25 3.6 Q0 -5.3 25 3.6 Q0 -.5 -25 3.6" fill="url(#crystal-streak)"/>
          <ellipse rx="9" ry="1.25" fill="url(#crystal-light)"/>
          <path d="M-32 5.7 Q0 -6 32 5.7" stroke="url(#crystal-streak)" stroke-width=".45"/>
        </g>
      </g>
    </g>
  </g>`;
}

export function crystalRing(attributes, clock, pauses) {
  const now = Date.now();
  return `<svg class="glass-ring crystal" ${attributes} viewBox="-13 -13 246 246" fill="none" aria-hidden="true">
    <defs>
      <mask id="glass-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="220" height="220">
        <circle class="dial-progress" cx="110" cy="110" r="91.5" stroke="white" stroke-width="22"
          pathLength="100" stroke-dasharray="${Math.max(0,clock.fraction-clock.from)*100} 100"
          stroke-dashoffset="${-clock.from*100}" transform="rotate(-90 110 110)"/>
      </mask>
      <mask id="pause-history-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="220" height="220">${pauses}</mask>
      <linearGradient id="glass-color" x2="1" y2=".85">
        <stop stop-color="currentColor"/><stop offset=".48" class="ring-shade"/>
        <stop offset="1" class="ring-tail" stop-color="currentColor"/>
      </linearGradient>
      <radialGradient id="crystal-bevel" gradientUnits="userSpaceOnUse" cx="110" cy="110" r="102.5">
        <stop offset=".785" stop-color="white" stop-opacity=".85"/>
        <stop offset=".797" stop-opacity=".48"/>
        <stop offset=".809" stop-color="white" stop-opacity=".38"/>
        <stop offset=".82" stop-opacity=".16"/>
        <stop offset=".845" stop-color="white" stop-opacity=".08"/>
        <stop offset=".916" stop-opacity=".42"/>
        <stop offset=".95" stop-opacity=".25"/>
        <stop offset=".966" stop-color="white" stop-opacity=".36"/>
        <stop offset=".979" stop-opacity=".35"/>
        <stop offset=".99" stop-color="white" stop-opacity=".65"/>
        <stop offset="1" stop-opacity=".24"/>
      </radialGradient>
      <radialGradient id="crystal-light">
        <stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="crystal-streak">
        <stop stop-color="white" stop-opacity="0"/><stop offset=".48" stop-color="white"/>
        <stop offset="1" stop-color="white" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="crystal-halo">
        <stop offset=".63" stop-color="currentColor" stop-opacity="0"/>
        <stop offset=".83" stop-color="currentColor" stop-opacity=".48"/>
        <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle class="crystal-pulse" cx="110" cy="110" r="110" fill="url(#crystal-halo)"/>
    <circle cx="110" cy="110" r="91.5" stroke="var(--track)" stroke-width="22"/>
    <g class="ring-fill" mask="url(#glass-mask)">
      <circle cx="110" cy="110" r="91.5" stroke="url(#glass-color)" stroke-width="23" opacity=".92"/>
    </g>
    <circle cx="110" cy="110" r="91.5" stroke="var(--ring-break,#ffae67)" stroke-width="23" mask="url(#pause-history-mask)"/>
    <circle cx="110" cy="110" r="91.5" stroke="url(#crystal-bevel)" stroke-width="22"/>
    <g class="ring-tip" transform="rotate(${360*clock.fraction} 110 110)">
      <path d="M110 8V29" stroke="white" stroke-opacity=".72" stroke-width=".65"/>
    </g>
    ${reflection(0, 99, 19, 4.7, now)}
    ${reflection(175, 98, 19, 6.1, now)}
    ${reflection(55, 84, 22, 5.3, now)}
    ${reflection(230, 83, 22, 7.3, now)}
    <g class="ring-hours" fill="var(--soft)" text-anchor="middle" font-size="10.6" font-family="inherit">
      <path d="M110 2V7.5 M212.5 110H217 M110 212.5V218 M3 110H7.5" stroke="var(--soft)" stroke-width=".65"/>
      <text x="110" y="-.8">00</text><text x="225.5" y="113.8">06</text>
      <text x="110" y="228.5">12</text><text x="-5.5" y="113.8">18</text>
    </g>
  </svg>`;
}
