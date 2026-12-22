import React from 'react';

/**
 * The line icons of the account page (K1, the account round, comp v2): round
 * caps on the 24 grid, one stroke, drawn for the 40 px square of a row.
 */
function icon(name, body) {
  function I({ size = 20, stroke = 2 }) {
    return (
      <svg className={`ap-i is-${name}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {body}
      </svg>
    );
  }
  I.displayName = `ApIcon(${name})`;
  return I;
}

export const ApIcon = {
  pen: icon('pen', <path d="M5 19l1-4L16 5l3 3L9 18z" />),
  arrow: icon('arrow', <path d="M5 12h14M13 6l6 6-6 6" />),
  chev: icon('chev', <path d="M9 6l6 6-6 6" />),
  back: icon('back', <path d="M15 5l-7 7 7 7" />),
  close: icon('close', <path d="M6 6l12 12M18 6L6 18" />),
  again: icon('again', <><path d="M19 12.5a7 7 0 1 1-2.2-5.6" /><path d="M19.5 4v4.5H15" /></>),
  chat: icon('chat', <path d="M4.5 5.5h15v10.5H11l-4.5 3.5V16h-2z" />),
  mail: icon('mail', <><rect x="3.5" y="5.5" width="17" height="13" rx="3" /><path d="M4.5 8l7.5 5.5L19.5 8" /></>),
  people: icon('people', <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14c1.6.6 2.6 2.2 3 5" /></>),
  person: icon('person', <><circle cx="12" cy="7.5" r="3.2" /><path d="M6 20c.8-4 3-6 6-6s5.2 2 6 6" /></>),
  gear: icon('gear', <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.2" /><circle cx="9" cy="17" r="2.2" /></>),
  shield: icon('shield', <><path d="M12 3.5l7 2.5v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z" /><path d="M9 12l2.2 2.2L15.3 10" /></>),
  help: icon('help', <><path d="M5 5h14v10H9l-4 4z" /><path d="M9 9h6M9 12h4" /></>),
  out: icon('out', <path d="M10 5H6v14h4M14 8l4 4-4 4M18 12H9" />),
  lock: icon('lock', <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>),
  link: icon('link', <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>),
  load: icon('load', <path d="M12 4v10M8 10.5l4 4 4-4M5 19h14" />),
  info: icon('info', <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>),
  doc: icon('doc', <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M12 17v-6M9.5 13.5L12 11l2.5 2.5" /></>),
  euro: icon('euro', <><circle cx="12" cy="12" r="8" /><path d="M15 9.5a3.2 3.2 0 1 0 0 5M8 11h5M8 13h4.5" /></>),
  star: icon('star', <path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7L8.2 13.3l-4-3.7 5.4-.6z" />),
  home: icon('home', <><path d="M4 11l8-6 8 6v9H4z" /><path d="M10 20v-5h4v5" /></>),
  ticket: icon('ticket', <><path d="M4 7.5h16v3a1.8 1.8 0 0 0 0 3.5v3H4v-3a1.8 1.8 0 0 0 0-3.5z" /><path d="M14 8v8" strokeDasharray="1.5 2" /></>),
};
