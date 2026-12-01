import { FUSE_CATS, FUSE_TITLE } from './fuse-cats.ts';
import { GUILD_ID, GUILD_TITLE } from './gem-guild.ts';

export interface LibraryGame {
  id: string;
  title: string;
  type: string;
  description: string;
  audience: string;
  searchTerms: string[];
  cover: string;
}

export const LIBRARY_GAMES: readonly LibraryGame[] = [
  {
    id: 'uno',
    title: 'UNO',
    type: 'Game thẻ bài',
    description: 'Ghép màu, đổi chiều và hô UNO khi chỉ còn một lá.',
    audience: '2–4 người online hoặc chơi với bot',
    searchTerms: ['Classic', 'Flip', 'No Mercy', 'All Wild', 'Flex', 'Express', '7–0'],
    cover: '/lobby/uno.jpg',
  },
  {
    id: FUSE_CATS,
    title: FUSE_TITLE,
    type: 'Game thẻ bài sinh tồn',
    description: 'Lật bài úp, né lá cháy và giữ mạng trong căn bếp của hội mèo.',
    audience: '2–4 người online hoặc chơi với bot',
    searchTerms: ['mèo', 'lá cháy', 'bốc bài', 'sinh tồn'],
    cover: '/lobby/cats.jpg',
  },
  {
    id: GUILD_ID,
    title: GUILD_TITLE,
    type: 'Game chiến thuật',
    description: 'Tích giảm giá, giữ thẻ và tranh mua kiệt tác trong chợ ba tầng.',
    audience: '2–4 người online hoặc cùng thiết bị',
    searchTerms: ['đá quý', 'thu thập', 'xây dựng bộ bài'],
    cover: '/lobby/guild.jpg',
  },
];

function normalizeSearch(text: string): string {
  return text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/g,'d').trim();
}

export function findLibraryGames(query: string): readonly LibraryGame[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return LIBRARY_GAMES.filter(game => {
    const searchable = normalizeSearch([game.title,game.type,game.description,...game.searchTerms].join(' '));
    return terms.every(term => searchable.includes(term));
  });
}
