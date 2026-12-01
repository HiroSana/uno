import { useState } from 'react';
import type { ReactNode } from 'react';
import { findLibraryGames } from '../data/games.ts';
import type { LibraryGame } from '../data/games.ts';
import { Icon } from './Icon.tsx';

function GameTile({game}:{game:LibraryGame}) {
  return <li>
    <a className="hub-game-card" href={`?game=${encodeURIComponent(game.id)}`}>
      <div className="hub-game-art" aria-hidden="true">
        <img src={game.cover} width={720} height={480} loading="lazy" alt=""/>
      </div>
      <div className="hub-game-info">
        <span className="hub-game-type">{game.type}</span>
        <h3>{game.title}</h3>
        <p>{game.description}</p>
        <div className="hub-game-footer">
          <span><Icon name="people" size={17}/>{game.audience}</span>
          <span className="hub-card-arrow"><span>Vào bàn</span> <span aria-hidden="true">↗</span></span>
        </div>
      </div>
    </a>
  </li>;
}

export function GameHub({brand,onSettings}:{brand:ReactNode;onSettings:()=>void}) {
  const [query,setQuery]=useState('');
  const [code,setCode]=useState('');
  const games=findLibraryGames(query);
  const homeHref=window.location.pathname;
  const libraryHref=`${homeHref}?view=library`;
  const libraryView=new URLSearchParams(window.location.search).get('view')==='library';

  return <div className={`game-hub${libraryView?' game-hub-library':''}`} id="top">
    <header className="hub-header">
      <div className="hub-shell hub-header-inner">
        {brand}
        <nav aria-label="Điều hướng chính">
          <a href={homeHref} aria-current={libraryView?undefined:'page'}>Trang chủ</a>
          <a href={libraryHref} aria-current={libraryView?'page':undefined}>Thư viện</a>
        </nav>
        <button className="hub-settings" onClick={onSettings} aria-label="Cài đặt"><Icon name="settings" size={19}/><span>Cài đặt</span></button>
      </div>
    </header>
    <main className="hub-shell">
      {!libraryView&&<section className="hub-hero" aria-labelledby="hub-title">
        <div className="hub-hero-art" aria-hidden="true"><img src="/lobby/hero.jpg" srcSet="/lobby/hero-small.jpg 864w, /lobby/hero.jpg 1440w" sizes="(max-width: 604px) calc(100vw - 28px), (max-width: 820px) calc(100vw - 40px), min(1216px, calc(100vw - 64px))" alt="" width={1440} height={960} fetchPriority="high"/></div>
        <div className="hub-hero-copy">
          <h1 id="hub-title">Chọn bàn.<br/><span>Vào cuộc.</span></h1>
          <p>Chơi một ván với bot hoặc rủ bạn bè vào phòng riêng.</p>
          <div className="hub-hero-actions">
            <a className="button primary" href={libraryHref}>Khám phá trò chơi <span aria-hidden="true">↗</span></a>
            <a className="button outline" href="#ma-phong"><Icon name="link" size={17}/> Có mã phòng</a>
          </div>
        </div>
      </section>}

      <section className="hub-library" id="thu-vien" aria-labelledby="hub-library-title">
        <div className="hub-library-heading">
          {libraryView?<h1 id="hub-library-title">Thư viện trò chơi</h1>:<h2 id="hub-library-title">Chọn bàn chơi</h2>}
          <label className="hub-search"><Icon name="search" size={19}/><input type="search" aria-label="Tìm trò chơi" placeholder="Tìm trò chơi" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        </div>
        {games.length>0?<ul className="hub-games">{games.map(game=><GameTile game={game} key={game.id}/>)}</ul>:
          <div className="hub-empty" role="status"><p>Không tìm thấy trò chơi phù hợp.</p><button className="text-button" onClick={()=>setQuery('')}>Xóa tìm kiếm</button></div>}
      </section>
      <section className="hub-room" id="ma-phong" aria-labelledby="hub-room-title">
        <div className="hub-room-art" aria-hidden="true"><img src="/lobby/room.jpg" width={720} height={480} alt="" loading="lazy"/></div>
        <div className="hub-room-copy">
          <h2 id="hub-room-title">Vào phòng của bạn bè</h2>
          <p>Nhập mã 6 ký tự để vào bàn.</p>
          <form action={homeHref} method="get">
            <label className="hub-visually-hidden" htmlFor="hub-room-code">Mã phòng</label>
            <input id="hub-room-code" name="room" value={code} onChange={event=>setCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,6))}
              placeholder="ABC234" autoCapitalize="characters" autoComplete="off" spellCheck={false} required minLength={6} maxLength={6}/>
            <button className="button primary" type="submit" disabled={code.length!==6}>Vào phòng <span aria-hidden="true">↗</span></button>
          </form>
        </div>
      </section>
    </main>
  </div>;
}
