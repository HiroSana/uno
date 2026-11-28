import type { CSSProperties } from 'react';

const paths: Record<string, React.ReactNode> = {
  gem: <><path d="m12 2 8 6-3 12H7L4 8z"/><path d="M4 8h16M8 4l4 16 4-16M4 8l8 12 8-12"/></>,
  play: <path d="m9 5 11 7-11 7z"/>,
  settings: <><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m10 2-.5 3-2 .9-2.7-1.2-2 3.5 2.3 1.9v2.3L2.8 14l2 3.5L7.5 16l2 1 .5 3h4l.5-3 2-1 2.7 1.5 2-3.5-2.3-1.6v-2.3l2.3-1.9-2-3.5L16.5 6l-2-1-.5-3Z"/></>,
  volume: <><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
  mute: <><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 5 6m0-6-5 6"/></>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  cards: <><rect x="7" y="3" width="12" height="17" rx="3"/><path d="M4 7 2 17a3 3 0 0 0 2 3l6 2M13 8l3 4-3 4-3-4z"/></>,
  people: <><circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a3 3 0 0 1 0 6m1 5c3 0 4 3 4 6"/></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7z"/>,
  book: <><path d="M12 5C9 2 4 3 2 4v15c2-1 7-2 10 1 3-3 8-2 10-1V4c-2-1-7-2-10 1Zm0 0v15"/></>,
  cup: <><path d="M7 3h10v6c0 7-10 7-10 0zM7 5H3v3c0 3 2 4 5 4m9-7h4v3c0 3-2 4-5 4M12 14v6m-5 1h10"/></>,
  refresh: <><path d="M20 8a8 8 0 1 0 1 7M20 3v5h-5"/></>,
  home: <><path d="m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/></>,
  chevron: <path d="m8 10 4 4 4-4"/>,
  spark: <><path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3zM20 2v4m-2-2h4"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
  shield: <><path d="m12 2 9 4v7c-1 4-4 7-9 9-5-2-8-5-9-9V6Z"/><path d="m8 12 3 3 5-6"/></>,
  list: <path d="M8 5h13M8 12h13M8 19h13M3 5v.1M3 12v.1M3 19v.1"/>,
  hand: <><path d="M8 12V5a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v10c0 4-3 6-7 6-3 0-5-1-7-4l-3-4a2 2 0 0 1 3-3l2 2Z"/></>,
  exit: <><path d="M10 3H4v18h6m4-14 5 5-5 5m-5-5h10"/></>,
  moon: <path d="M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10Z"/>,
  search: <><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></>,
  eye: <><path d="M2 12S5 5 12 5s10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  link: <><path d="m9 7 3-3a5 5 0 0 1 7 7l-3 3M15 17l-3 3a5 5 0 0 1-7-7l3-3m0 6 8-8"/></>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
};
export function Icon({name,size=20,className='',style}: {name:string;size?:number;className?:string;style?:CSSProperties}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">{paths[name] || paths.spark}</svg>;
}
