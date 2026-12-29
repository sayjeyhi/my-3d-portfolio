const STROKE = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"'

/** The icons on the buttons of the phone, as the inside of an SVG with a box of 24 by 24. They are fixed text, not user input. */
export const TOUCH_ICONS = {
  // A handlebar with a grip and a brake lever
  brake: `<rect x="2" y="13.5" width="18" height="4.6" rx="1.2" fill="currentColor"/>
    <rect x="20" y="12.6" width="2" height="6.4" rx="0.8" fill="currentColor"/>
    <rect x="6.5" y="10.5" width="6" height="10.5" rx="1.4" fill="currentColor"/>
    <path d="M9.5 10.5l2.2-2.8c1.4-.9 3 .6 5.2-.2l3-1.6" ${STROKE} stroke-width="1.5"/>
    <circle cx="20.8" cy="5.6" r="1.6" fill="currentColor"/>`,
  // A bell from the side, with its lever
  bell: `<path fill="currentColor" fill-rule="evenodd" d="M2.5 14C2.5 9 6.2 6 11 6s8.5 3 8.5 8zM8 9.2l-2.6 1 .3.9 2.6-1zM14 8.4l3.2.9-.3.9-3.2-.9z"/>
    <path fill="currentColor" d="M3 15.8c2.2 1.5 4.8 2.2 8 2.2s5.8-.7 8-2.2c-.2 3-3.6 5-8 5s-7.8-2-8-5z"/>
    <path fill="currentColor" fill-rule="evenodd" d="M11 2.6c1.3 0 2.2.7 2.2 1.5S12.3 5.6 11 5.6 8.8 4.9 8.8 4.1 9.7 2.6 11 2.6zm0 1c-.7 0-1.2.3-1.2.5s.5.5 1.2.5 1.2-.3 1.2-.5-.5-.5-1.2-.5z"/>
    <path fill="currentColor" d="M20.3 9.5c1.5-.9 3 .2 2.8 1.8-.2 1.3-1.4 2.3-2.8 2.3z"/>`,
  restart: `<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4" ${STROKE} stroke-width="1.8"/>`,
  // A rider on the back wheel, the front wheel is up
  wheelie: `<circle cx="7" cy="17.5" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="17.8" cy="11.5" r="3" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="9.5" cy="3.8" r="2.3" fill="currentColor"/>
    <path d="M6.5 12.8l2-4.3c.4-.8 1.1-1 2-.8l3.2.9" ${STROKE} stroke-width="3"/>
    <path d="M12 9.6l5.5-.1" ${STROKE} stroke-width="1.8"/>
    <path d="M8.5 13l4 3.6" ${STROKE} stroke-width="2"/>`,
  noHands: `<path d="M8.5 13.5V6.4a1.2 1.2 0 0 1 2.4 0V11M10.9 11V4.6a1.2 1.2 0 0 1 2.4 0V11M13.3 11V5.8a1.2 1.2 0 0 1 2.4 0V12M15.7 12V8.6a1.2 1.2 0 0 1 2.4 0V14a6 6 0 0 1-6 6h-.5a5 5 0 0 1-4-2l-3-4.4a1.3 1.3 0 0 1 2-1.6l2 2" ${STROKE} stroke-width="1.8"/>`
}
