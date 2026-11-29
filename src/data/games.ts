export interface LibraryGame {
  id: string;
  title: string;
  type: string;
  description: string;
  audience: string;
  searchTerms: string[];
}

export const LIBRARY_GAMES: readonly LibraryGame[] = [
  {
    id: 'uno',
    title: 'UNO',
    type: 'Game thẻ bài',
    description: 'Ghép màu, đổi chiều và hô UNO khi chỉ còn một lá.',
    audience: '2–4 người online hoặc chơi với bot',
    searchTerms: ['Classic', 'Flip', 'No Mercy', 'All Wild', 'Flex', 'Express', '7–0'],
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
