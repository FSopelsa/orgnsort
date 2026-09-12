// Pure library shaping functions. No React, network, storage, or Spotify globals
// belong here, which makes this the safest place to add grouping/search behavior.
import type { Album, Artist, Preferences, SourceData, SourceId, Track } from './model';

// NFKD plus mark removal makes searches such as "bjork" match "Björk".
export const searchKey = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
const compare = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

// De-duplicate by track ID, then preserve disc/track order for multi-disc albums.
export function orderTracks(tracks: Track[]): Track[] {
  return [...new Map(tracks.map(t => [t.id, t])).values()].sort((a, b) => a.disc - b.disc || a.number - b.number || compare(a.name, b.name));
}
export interface LibraryAlbum { album: Album; liked: Track[]; sources: SourceId[]; editions: Album[] }
export interface LibraryArtist { artist: Artist; albums: LibraryAlbum[] }

// Matching editions is optional and only affects display. IDs remain intact.
export function editionKey(album: Album): string {
  const name = searchKey(album.name).replace(/\s*[(\[][^(\[]*(?:remaster(?:ed)?|deluxe|expanded|anniversary)[^)\]]*[)\]]/gi, '').replace(/\s*-\s*(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?$/i, '').trim();
  return `${album.artists.map(a => a.id).sort().join('|')}::${name}`;
}

// Merge the enabled sources into one display tree without mutating source data.
export function buildLibrary(data: Partial<Record<SourceId, SourceData>>, prefs: Preferences, query = ''): LibraryArtist[] {
  const albums = new Map<string, LibraryAlbum>();
  // First collect unique albums and remember which source/liked tracks found them.
  for (const source of prefs.sources) {
    const content = data[source];
    if (!content) continue;
    const add = (album: Album) => {
      let row = albums.get(album.id);
      if (!row) { row = { album, liked: [], sources: [], editions: [album] }; albums.set(album.id, row); }
      if (!row.sources.includes(source)) row.sources.push(source);
      return row;
    };
    content.albums.forEach(add);
    for (const track of content.tracks) {
      const row = add(track.album);
      if (!row.liked.some(t => t.id === track.id)) row.liked.push(track);
    }
  }
  // Then attach each album to its primary artist or imported credited artists.
  const artists = new Map<string, LibraryArtist>();
  for (const row of albums.values()) {
    const credits = prefs.grouping === 'credited' ? [...row.album.artists, ...row.liked.flatMap(t => t.artists)] : row.album.artists;
    for (const artist of new Map(credits.map(a => [a.id, a])).values()) {
      if (!artists.has(artist.id)) artists.set(artist.id, { artist, albums: [] });
      artists.get(artist.id)!.albums.push(row);
    }
  }
  const words = searchKey(query).split(' ').filter(Boolean);
  const result: LibraryArtist[] = [];
  for (const artist of artists.values()) {
    let rows = artist.albums;
    // Edition grouping only changes rows shown in this result; IDs stay intact.
    if (prefs.groupEditions) {
      const grouped = new Map<string, LibraryAlbum>();
      for (const row of rows) {
        const key = editionKey(row.album);
        const previous = grouped.get(key);
        if (previous) {
          previous.editions.push(...row.editions);
          previous.liked = orderTracks([...previous.liked, ...row.liked]);
          previous.sources = [...new Set([...previous.sources, ...row.sources])];
        } else grouped.set(key, { ...row, editions: [...row.editions], sources: [...row.sources], liked: [...row.liked] });
      }
      rows = [...grouped.values()];
    }
    rows = rows.filter(row => {
      const text = searchKey([artist.artist.name, ...row.editions.map(a => a.name), ...row.liked.map(t => t.name)].join(' '));
      return words.every(w => text.includes(w));
    }).sort((a, b) => {
      if (prefs.sort !== 'name') {
        const ay = a.album.year, by = b.album.year;
        if (ay === undefined && by !== undefined) return 1;
        if (by === undefined && ay !== undefined) return -1;
        const diff = (ay ?? 0) - (by ?? 0);
        if (diff) return prefs.sort === 'oldest' ? diff : -diff;
      }
      return compare(a.album.name, b.album.name);
    });
    if (rows.length) result.push({ artist: artist.artist, albums: rows });
  }
  return result.sort((a, b) => compare(a.artist.name, b.artist.name));
}
