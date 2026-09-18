"use strict";
var Orgnsort = (() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // host:react
  var require_react = __commonJS({
    "host:react"(exports, module) {
      module.exports = globalThis.Spicetify.React;
    }
  });

  // src/entry-v2.tsx
  var entry_v2_exports = {};
  __export(entry_v2_exports, {
    render: () => render
  });
  var import_react2 = __toESM(require_react(), 1);

  // src/ui/App.tsx
  var import_react = __toESM(require_react(), 1);

  // src/core/model.ts
  var defaults = { sources: ["albums", "liked"], grouping: "album", sort: "name", groupEditions: false, expanded: [] };
  function readPreferences(storage) {
    try {
      const p = JSON.parse(storage.get("preferences") || "{}");
      return {
        sources: Array.isArray(p.sources) ? [...new Set(p.sources.filter((s) => s === "albums" || s === "liked"))] : defaults.sources,
        grouping: p.grouping === "credited" ? "credited" : "album",
        sort: ["name", "oldest", "newest"].includes(p.sort) ? p.sort : "name",
        groupEditions: p.groupEditions === true,
        expanded: Array.isArray(p.expanded) ? p.expanded.filter((v) => typeof v === "string").slice(0, 500) : []
      };
    } catch {
      return { ...defaults };
    }
  }

  // src/core/library.ts
  var searchKey = (text) => text.normalize("NFKD").replace(new RegExp("\\p{M}", "gu"), "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
  var compare = (a, b) => a.localeCompare(b, void 0, { sensitivity: "base", numeric: true });
  function orderTracks(tracks) {
    return [...new Map(tracks.map((t) => [t.id, t])).values()].sort((a, b) => a.disc - b.disc || a.number - b.number || compare(a.name, b.name));
  }
  function editionKey(album) {
    const name = searchKey(album.name).replace(/\s*[(\[][^(\[]*(?:remaster(?:ed)?|deluxe|expanded|anniversary)[^)\]]*[)\]]/gi, "").replace(/\s*-\s*(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?$/i, "").trim();
    return `${album.artists.map((a) => a.id).sort().join("|")}::${name}`;
  }
  function buildLibrary(data, prefs, query = "") {
    const albums = /* @__PURE__ */ new Map();
    for (const source of prefs.sources) {
      const content = data[source];
      if (!content) continue;
      const add = (album) => {
        let row = albums.get(album.id);
        if (!row) {
          row = { album, liked: [], sources: [], editions: [album] };
          albums.set(album.id, row);
        }
        if (!row.sources.includes(source)) row.sources.push(source);
        return row;
      };
      content.albums.forEach(add);
      for (const track of content.tracks) {
        const row = add(track.album);
        if (!row.liked.some((t) => t.id === track.id)) row.liked.push(track);
      }
    }
    const artists2 = /* @__PURE__ */ new Map();
    for (const row of albums.values()) {
      const credits = prefs.grouping === "credited" ? [...row.album.artists, ...row.liked.flatMap((t) => t.artists)] : row.album.artists;
      for (const artist of new Map(credits.map((a) => [a.id, a])).values()) {
        if (!artists2.has(artist.id)) artists2.set(artist.id, { artist, albums: [] });
        artists2.get(artist.id).albums.push(row);
      }
    }
    const words = searchKey(query).split(" ").filter(Boolean);
    const result = [];
    for (const artist of artists2.values()) {
      let rows = artist.albums;
      if (prefs.groupEditions) {
        const grouped = /* @__PURE__ */ new Map();
        for (const row of rows) {
          const key = editionKey(row.album);
          const previous = grouped.get(key);
          if (previous) {
            previous.editions.push(...row.editions);
            previous.liked = orderTracks([...previous.liked, ...row.liked]);
            previous.sources = [.../* @__PURE__ */ new Set([...previous.sources, ...row.sources])];
          } else grouped.set(key, { ...row, editions: [...row.editions], sources: [...row.sources], liked: [...row.liked] });
        }
        rows = [...grouped.values()];
      }
      rows = rows.filter((row) => {
        const text = searchKey([artist.artist.name, ...row.editions.map((a) => a.name), ...row.liked.map((t) => t.name)].join(" "));
        return words.every((w) => text.includes(w));
      }).sort((a, b) => {
        if (prefs.sort !== "name") {
          const ay = a.album.year, by = b.album.year;
          if (ay === void 0 && by !== void 0) return 1;
          if (by === void 0 && ay !== void 0) return -1;
          const diff = (ay ?? 0) - (by ?? 0);
          if (diff) return prefs.sort === "oldest" ? diff : -diff;
        }
        return compare(a.album.name, b.album.name);
      });
      if (rows.length) result.push({ artist: artist.artist, albums: rows });
    }
    return result.sort((a, b) => compare(a.artist.name, b.artist.name));
  }

  // src/ui/App.tsx
  var sourceNames = { albums: "Saved albums", liked: "Liked songs" };
  var duration = (ms) => `${Math.floor(ms / 6e4)}:${String(Math.floor(ms / 1e3) % 60).padStart(2, "0")}`;
  function Cover({ album }) {
    const [failed, setFailed] = (0, import_react.useState)(false);
    return album.image && !failed ? /* @__PURE__ */ import_react.default.createElement("img", { className: "org-cover", src: album.image, alt: "", loading: "lazy", onError: () => setFailed(true) }) : /* @__PURE__ */ import_react.default.createElement("span", { className: "org-cover org-placeholder", "aria-hidden": "true" }, "\u266B");
  }
  function AlbumRow({ row, service, player, playlists, open, toggle, likedIds }) {
    const [selected, setSelected] = (0, import_react.useState)(row.album.id);
    const album = row.editions.find((a) => a.id === selected) || row.album;
    const [result, setResult] = (0, import_react.useState)();
    const [playlistMatches, setPlaylistMatches] = (0, import_react.useState)();
    const [loading, setLoading] = (0, import_react.useState)(false);
    const [error, setError] = (0, import_react.useState)("");
    const [playError, setPlayError] = (0, import_react.useState)("");
    const [busy, setBusy] = (0, import_react.useState)(false);
    const [attempt, setAttempt] = (0, import_react.useState)(0);
    (0, import_react.useEffect)(() => {
      if (!open) return;
      let active = true;
      setLoading(true);
      setError("");
      setResult(void 0);
      service.tracks(album, attempt > 0).then((data) => {
        if (active) setResult(data);
      }).catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Could not load this album.");
      }).finally(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [service, album.id, open, attempt]);
    (0, import_react.useEffect)(() => {
      if (!open || !result || !playlists) {
        setPlaylistMatches(void 0);
        return;
      }
      let active = true;
      setPlaylistMatches(void 0);
      playlists.matches(result.tracks.map((track) => track.id)).then((data) => {
        if (active) setPlaylistMatches(data);
      });
      return () => {
        active = false;
      };
    }, [album.id, open, playlists, result]);
    async function play(track, ordered = false) {
      setBusy(true);
      setPlayError("");
      try {
        await player.play(album, track, ordered);
      } catch (e) {
        setPlayError(e instanceof Error ? e.message : "Playback failed. Please retry.");
      } finally {
        setBusy(false);
      }
    }
    const fullAlbum = result?.tracks[0]?.album || album;
    return /* @__PURE__ */ import_react.default.createElement("li", { className: "org-album" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "org-album-heading" }, /* @__PURE__ */ import_react.default.createElement("button", { className: "org-expand org-album-expand", "aria-expanded": open, onClick: toggle }, /* @__PURE__ */ import_react.default.createElement("span", { className: "org-chevron", "aria-hidden": "true" }, open ? "\u25BE" : "\u25B8"), /* @__PURE__ */ import_react.default.createElement(Cover, { key: album.id, album }), /* @__PURE__ */ import_react.default.createElement("span", { className: "org-label" }, /* @__PURE__ */ import_react.default.createElement("strong", null, album.name), /* @__PURE__ */ import_react.default.createElement("small", null, fullAlbum.year || "Year unavailable", " \xB7 ", row.sources.includes("albums") ? "Saved album" : "From liked songs", row.editions.length > 1 ? ` \xB7 ${row.editions.length} editions` : ""))), /* @__PURE__ */ import_react.default.createElement("button", { className: "org-icon-button", title: `Play ${album.name}`, "aria-label": `Play ${album.name}`, disabled: busy, onClick: () => void play() }, "\u25B6")), playError && /* @__PURE__ */ import_react.default.createElement("p", { role: "alert", className: "org-error" }, playError), open && /* @__PURE__ */ import_react.default.createElement("div", { className: "org-album-content" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "org-album-toolbar" }, /* @__PURE__ */ import_react.default.createElement("span", null, "Full album", result ? ` \xB7 ${result.tracks.length} tracks` : ""), playlists && !playlistMatches && /* @__PURE__ */ import_react.default.createElement("span", { role: "status", className: "org-playlist-status" }, "Checking playlists\u2026"), playlistMatches?.error && /* @__PURE__ */ import_react.default.createElement("span", { className: "org-playlist-status", title: playlistMatches.error }, "Playlist matches unavailable"), row.editions.length > 1 && /* @__PURE__ */ import_react.default.createElement("label", null, "Edition ", /* @__PURE__ */ import_react.default.createElement("select", { "aria-label": `Edition of ${row.album.name}`, value: album.id, onChange: (e) => setSelected(e.target.value) }, row.editions.map((a) => /* @__PURE__ */ import_react.default.createElement("option", { key: a.id, value: a.id }, a.name)))), /* @__PURE__ */ import_react.default.createElement("button", { disabled: busy, title: "Starts the album and turns off Spotify shuffle", onClick: () => void play(void 0, true) }, "Play in order"), /* @__PURE__ */ import_react.default.createElement("button", { onClick: () => player.open(album.id) }, "Open in Spotify \u2197")), loading && /* @__PURE__ */ import_react.default.createElement("p", { role: "status", className: "org-message" }, "Loading tracks\u2026"), (error || result?.error) && /* @__PURE__ */ import_react.default.createElement("p", { role: "alert", className: "org-error" }, error || result?.error, " ", /* @__PURE__ */ import_react.default.createElement("button", { onClick: () => setAttempt((a) => a + 1) }, "Retry album")), result && !loading && (result.tracks.length ? /* @__PURE__ */ import_react.default.createElement("ol", { className: "org-tracks", "aria-label": `Tracks on ${album.name}` }, result.tracks.map((track) => {
      const matches = playlistMatches?.matches[track.id] || [];
      return /* @__PURE__ */ import_react.default.createElement("li", { key: track.id, className: "org-track-entry" }, /* @__PURE__ */ import_react.default.createElement("button", { className: "org-track", disabled: busy || !track.playable, onClick: () => void play(track), "aria-label": `Play ${track.name}` }, /* @__PURE__ */ import_react.default.createElement("span", { className: "org-track-number" }, track.disc > 1 ? `${track.disc}.` : "", track.number || "\u2013"), /* @__PURE__ */ import_react.default.createElement("span", { className: "org-label" }, /* @__PURE__ */ import_react.default.createElement("span", null, track.name), /* @__PURE__ */ import_react.default.createElement("small", null, track.artists.map((a) => a.name).join(", "), !track.playable && " \xB7 Unavailable")), likedIds.has(track.id) && /* @__PURE__ */ import_react.default.createElement("span", { className: "org-liked", title: "Liked song", "aria-label": "Liked song" }, "\u2665"), matches.length > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "org-playlist-mark", title: `In ${matches.length} playlist${matches.length === 1 ? "" : "s"}`, "aria-label": `In ${matches.length} playlist${matches.length === 1 ? "" : "s"}` }, "\u25A6 ", matches.length), /* @__PURE__ */ import_react.default.createElement("time", null, duration(track.durationMs))), matches.length > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "org-playlist-links", "aria-label": `Playlists containing ${track.name}` }, /* @__PURE__ */ import_react.default.createElement("span", null, "In:"), matches.map((playlist) => /* @__PURE__ */ import_react.default.createElement("button", { key: playlist.id, className: "org-playlist-link", onClick: () => player.open(playlist.id) }, playlist.name, " \u2197"))));
    })) : /* @__PURE__ */ import_react.default.createElement("p", { className: "org-message" }, "No tracks are available for this album."))));
  }
  function App({ service, player, storage, playlists }) {
    const [prefs, setPrefs] = (0, import_react.useState)(() => readPreferences(storage));
    const [query, setQuery] = (0, import_react.useState)("");
    const [results, setResults] = (0, import_react.useState)(() => ({ albums: service.peek("albums"), liked: service.peek("liked") }));
    const [loading, setLoading] = (0, import_react.useState)([]);
    const [counts, setCounts] = (0, import_react.useState)({});
    const [refresh, setRefresh] = (0, import_react.useState)(0);
    const [limit, setLimit] = (0, import_react.useState)(100);
    const [persistError, setPersistError] = (0, import_react.useState)(false);
    const force = (0, import_react.useRef)(false);
    const sourcesKey = prefs.sources.join(",");
    (0, import_react.useEffect)(() => {
      let active = true;
      const selected = [...prefs.sources];
      const shouldForce = force.current;
      force.current = false;
      setLoading(selected);
      setCounts({});
      for (const source of selected) {
        service.load(source, shouldForce, (count) => {
          if (active) setCounts((c) => ({ ...c, [source]: count }));
        }).then((result) => {
          if (!active) return;
          setResults((previous) => ({ ...previous, [source]: result }));
          setLoading((previous) => previous.filter((s) => s !== source));
        });
      }
      return () => {
        active = false;
      };
    }, [service, sourcesKey, refresh]);
    (0, import_react.useEffect)(() => {
      try {
        storage.set("preferences", JSON.stringify(prefs));
        setPersistError(false);
      } catch {
        setPersistError(true);
      }
    }, [prefs, storage]);
    (0, import_react.useEffect)(() => setLimit(100), [query, sourcesKey, prefs.grouping, prefs.sort, prefs.groupEditions]);
    const data = (0, import_react.useMemo)(() => ({ albums: results.albums?.data, liked: results.liked?.data }), [results]);
    const artists2 = (0, import_react.useMemo)(() => buildLibrary(data, prefs, query), [data, prefs, query]);
    const likedIds = (0, import_react.useMemo)(() => new Set(prefs.sources.includes("liked") ? data.liked?.tracks.map((t) => t.id) : []), [data, sourcesKey]);
    const albumCount = new Set(artists2.flatMap((a) => a.albums.flatMap((r) => r.editions.map((e) => e.id)))).size;
    const expanded = new Set(prefs.expanded);
    function toggle(id) {
      setPrefs((p) => ({ ...p, expanded: p.expanded.includes(id) ? p.expanded.filter((v) => v !== id) : [...p.expanded, id].slice(-500) }));
    }
    function reload() {
      force.current = true;
      setRefresh((v) => v + 1);
    }
    return /* @__PURE__ */ import_react.default.createElement("main", { className: "orgnsort" }, /* @__PURE__ */ import_react.default.createElement("header", { className: "org-header" }, /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("span", { className: "org-eyebrow" }, "YOUR MUSIC, IN ORDER"), /* @__PURE__ */ import_react.default.createElement("h1", null, "Artists", /* @__PURE__ */ import_react.default.createElement("span", { className: "org-title-dot" }, ".")), /* @__PURE__ */ import_react.default.createElement("p", null, "A record collection. One artist at a time.")), /* @__PURE__ */ import_react.default.createElement("button", { className: "org-refresh", disabled: !!loading.length || !prefs.sources.length, onClick: reload }, loading.length ? "Refreshing\u2026" : "\u21BB Refresh library")), /* @__PURE__ */ import_react.default.createElement("section", { className: "org-controls", "aria-label": "Library controls" }, /* @__PURE__ */ import_react.default.createElement("label", { className: "org-search" }, /* @__PURE__ */ import_react.default.createElement("span", { "aria-hidden": "true" }, "\u2315"), /* @__PURE__ */ import_react.default.createElement("input", { type: "search", placeholder: "Find an artist or album\u2026", "aria-label": "Search artists, albums and liked songs", value: query, onChange: (e) => setQuery(e.target.value) }), query && /* @__PURE__ */ import_react.default.createElement("button", { onClick: () => setQuery(""), "aria-label": "Clear search" }, "\xD7")), /* @__PURE__ */ import_react.default.createElement("fieldset", { className: "org-sources" }, /* @__PURE__ */ import_react.default.createElement("legend", null, "Include"), ["albums", "liked"].map((source) => /* @__PURE__ */ import_react.default.createElement("label", { key: source }, /* @__PURE__ */ import_react.default.createElement("input", { type: "checkbox", checked: prefs.sources.includes(source), onChange: (e) => setPrefs((p) => ({ ...p, sources: e.target.checked ? [...p.sources, source] : p.sources.filter((s) => s !== source) })) }), sourceNames[source]))), /* @__PURE__ */ import_react.default.createElement("div", { className: "org-options" }, /* @__PURE__ */ import_react.default.createElement("label", null, "Group by ", /* @__PURE__ */ import_react.default.createElement("select", { value: prefs.grouping, onChange: (e) => setPrefs((p) => ({ ...p, grouping: e.target.value })) }, /* @__PURE__ */ import_react.default.createElement("option", { value: "album" }, "Album artist"), /* @__PURE__ */ import_react.default.createElement("option", { value: "credited" }, "Credited artists"))), /* @__PURE__ */ import_react.default.createElement("label", null, "Albums ", /* @__PURE__ */ import_react.default.createElement("select", { value: prefs.sort, onChange: (e) => setPrefs((p) => ({ ...p, sort: e.target.value })) }, /* @__PURE__ */ import_react.default.createElement("option", { value: "name" }, "A\u2013Z"), /* @__PURE__ */ import_react.default.createElement("option", { value: "oldest" }, "Oldest first"), /* @__PURE__ */ import_react.default.createElement("option", { value: "newest" }, "Newest first"))), /* @__PURE__ */ import_react.default.createElement("label", null, /* @__PURE__ */ import_react.default.createElement("input", { type: "checkbox", checked: prefs.groupEditions, onChange: (e) => setPrefs((p) => ({ ...p, groupEditions: e.target.checked })) }), "Group editions"), /* @__PURE__ */ import_react.default.createElement("button", { className: "org-collapse", onClick: () => setPrefs((p) => ({ ...p, expanded: [] })) }, "Collapse all"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "org-status", "aria-live": "polite" }, /* @__PURE__ */ import_react.default.createElement("span", null, artists2.length, " artists ", /* @__PURE__ */ import_react.default.createElement("span", { "aria-hidden": "true" }, "/"), " ", albumCount, " albums"), /* @__PURE__ */ import_react.default.createElement("span", null, loading.length ? loading.map((s) => `${sourceNames[s]}: ${counts[s] ?? 0}`).join(" \xB7 ") : "Ready to browse")), prefs.grouping === "credited" && /* @__PURE__ */ import_react.default.createElement("p", { className: "org-note" }, "Includes featured artists credited on your imported liked songs. This is not a complete discography."), prefs.sort !== "name" && /* @__PURE__ */ import_react.default.createElement("p", { className: "org-note" }, "Albums without a known release year appear last. Spotify\u2019s saved-library list may omit years."), prefs.sources.map((source) => {
      const result = results[source];
      return result && (result.error || result.cached) ? /* @__PURE__ */ import_react.default.createElement("p", { key: source, className: result.error ? "org-error" : "org-note", role: result.error ? "alert" : void 0 }, sourceNames[source], ": ", result.error || `using ${result.stale ? "older" : "cached"} library data`, result.at ? ` \xB7 ${new Date(result.at).toLocaleString()}` : "", result.error && result.data ? " \xB7 Showing the last successful scan." : "", result.error && /* @__PURE__ */ import_react.default.createElement("button", { disabled: !!loading.length, onClick: reload }, "Retry")) : null;
    }), persistError && /* @__PURE__ */ import_react.default.createElement("p", { className: "org-note" }, "Preferences could not be saved on this device."), !artists2.length ? /* @__PURE__ */ import_react.default.createElement("div", { className: "org-empty" }, /* @__PURE__ */ import_react.default.createElement("span", { "aria-hidden": "true" }, "\u266B"), /* @__PURE__ */ import_react.default.createElement("h2", null, loading.length ? "Gathering your collection\u2026" : !prefs.sources.length ? "Choose your music sources" : query ? "No matches in your collection" : prefs.sources.some((s) => results[s]?.error) ? "Your library could not be fully loaded" : "Your record shelf starts here"), /* @__PURE__ */ import_react.default.createElement("p", null, query ? "Search matches artist names, album titles and imported liked songs." : "Save an album or like a song in Spotify, then refresh your library.")) : /* @__PURE__ */ import_react.default.createElement("ul", { className: "org-artists", "aria-label": "Artists" }, artists2.slice(0, limit).map(({ artist, albums }) => /* @__PURE__ */ import_react.default.createElement("li", { className: "org-artist", key: artist.id }, /* @__PURE__ */ import_react.default.createElement("div", { className: "org-artist-heading" }, /* @__PURE__ */ import_react.default.createElement("button", { className: "org-expand", onClick: () => toggle(artist.id), "aria-expanded": expanded.has(artist.id) }, /* @__PURE__ */ import_react.default.createElement("span", { className: "org-chevron", "aria-hidden": "true" }, expanded.has(artist.id) ? "\u25BE" : "\u25B8"), /* @__PURE__ */ import_react.default.createElement("span", { className: "org-initial", "aria-hidden": "true" }, artist.name.slice(0, 1)), /* @__PURE__ */ import_react.default.createElement("span", { className: "org-label" }, /* @__PURE__ */ import_react.default.createElement("strong", null, artist.name), /* @__PURE__ */ import_react.default.createElement("small", null, albums.length, " ", albums.length === 1 ? "album" : "albums"))), /* @__PURE__ */ import_react.default.createElement("button", { className: "org-open", onClick: () => player.open(artist.id), "aria-label": `Open ${artist.name} in Spotify` }, "\u2197")), expanded.has(artist.id) && /* @__PURE__ */ import_react.default.createElement("ul", { className: "org-albums", "aria-label": `Albums by ${artist.name}` }, albums.map((row) => /* @__PURE__ */ import_react.default.createElement(AlbumRow, { key: row.album.id, row, service, player, playlists, open: expanded.has(`${artist.id}/${row.album.id}`), toggle: () => toggle(`${artist.id}/${row.album.id}`), likedIds })))))), artists2.length > limit && /* @__PURE__ */ import_react.default.createElement("button", { className: "org-more", onClick: () => setLimit((v) => v + 100) }, "Show more artists (", artists2.length - limit, " remaining)"), /* @__PURE__ */ import_react.default.createElement("footer", { className: "org-footer" }, "ORG'N'SORT'", /* @__PURE__ */ import_react.default.createElement("br", null), /* @__PURE__ */ import_react.default.createElement("br", null), "/Felix DKSN ", /* @__PURE__ */ import_react.default.createElement("span", null, "Album playback follows Spotify\u2019s shuffle setting. \u201CPlay in order\u201D turns shuffle off.")));
  }

  // src/core/cache.ts
  var Cache = class {
    constructor(storage, now = Date.now) {
      this.storage = storage;
      this.now = now;
    }
    storage;
    now;
    // Invalid, expired, or schema-incompatible entries are treated as misses.
    read(key, validate) {
      try {
        const entry = JSON.parse(this.storage.get(`cache:${key}`) || "null");
        if (entry?.version !== 1 || !Number.isFinite(entry.at) || !Number.isFinite(entry.expires) || !validate(entry.value)) return;
        return { value: entry.value, stale: this.now() > entry.expires, at: entry.at };
      } catch {
        return;
      }
    }
    // Cache persistence is best effort: a quota failure must not discard fresh data.
    write(key, value, ttl) {
      try {
        this.storage.set(`cache:${key}`, JSON.stringify({ version: 1, at: this.now(), expires: this.now() + ttl, value }));
      } catch {
      }
    }
  };

  // src/core/service.ts
  async function paginate(fetchPage, progress) {
    const items = [];
    let offset = 0;
    for (let page = 0; page < 4e3; page++) {
      const result = await fetchPage(offset);
      if (!Array.isArray(result.items)) throw new Error("The music source returned an invalid page.");
      items.push(...result.items);
      progress?.(items.length);
      if (result.next === void 0) return items;
      if (!Number.isInteger(result.next) || result.next <= offset) throw new Error("The music source repeated a page. Please retry.");
      offset = result.next;
    }
    throw new Error("Library scan exceeded its safety limit.");
  }
  var artistValid = (v) => typeof v?.id === "string" && typeof v?.name === "string";
  var albumValid = (v) => typeof v?.id === "string" && typeof v?.name === "string" && Array.isArray(v.artists) && v.artists.every(artistValid);
  var trackValid = (v) => typeof v?.id === "string" && typeof v?.name === "string" && albumValid(v.album) && Array.isArray(v.artists) && v.artists.every(artistValid) && Number.isFinite(v.disc) && Number.isFinite(v.number) && Number.isFinite(v.durationMs) && typeof v.playable === "boolean";
  var sourceValid = (v) => Array.isArray(v?.albums) && v.albums.every(albumValid) && Array.isArray(v.tracks) && v.tracks.every(trackValid) && Number.isFinite(v.skipped);
  var tracksValid = (v) => Array.isArray(v) && v.every(trackValid);
  var playlistValid = (value) => typeof value?.id === "string" && typeof value?.name === "string";
  var playlistIndexValid = (value) => Array.isArray(value?.playlists) && value.playlists.every(playlistValid) && !!value.memberships && Object.values(value.memberships).every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === "string"));
  function selectPlaylistMatches(index, trackIds, stale) {
    const playlists = new Map(index.playlists.map((playlist) => [playlist.id, playlist]));
    const matches = {};
    for (const trackId of new Set(trackIds)) {
      matches[trackId] = (index.memberships[trackId] || []).map((id) => playlists.get(id)).filter((playlist) => !!playlist);
    }
    return { matches, stale };
  }
  var LibraryService = class {
    constructor(provider, cache) {
      this.provider = provider;
      this.cache = cache;
    }
    provider;
    cache;
    pending = /* @__PURE__ */ new Map();
    // Used by the UI for immediate cached rendering before a refresh completes.
    peek(source) {
      const cached = this.cache.read(`source:${source}`, sourceValid);
      return cached && { data: cached.value, cached: true, stale: cached.stale, at: cached.at };
    }
    async load(source, force = false, progress) {
      const cached = this.peek(source);
      if (cached && !cached.stale && !force) return cached;
      try {
        const data = { albums: [], tracks: [], skipped: 0 };
        if (source === "albums") data.albums = await paginate((o) => this.provider.savedAlbums(o), progress);
        else data.tracks = await paginate((o) => this.provider.likedTracks(o), progress);
        this.cache.write(`source:${source}`, data, 15 * 6e4);
        return { data, cached: false, stale: false, at: Date.now() };
      } catch (error) {
        return { ...cached, cached: !!cached, stale: !!cached, error: error instanceof Error ? error.message : "Could not read this source. Please retry." };
      }
    }
    tracks(album, force = false) {
      const current = this.pending.get(album.id);
      if (current) return current;
      const task = this.fetchTracks(album, force).finally(() => this.pending.delete(album.id));
      this.pending.set(album.id, task);
      return task;
    }
    async fetchTracks(album, force) {
      const cached = this.cache.read(`tracks:${album.id}`, tracksValid);
      if (cached && !cached.stale && !force) return { tracks: cached.value, stale: false };
      try {
        const tracks = orderTracks(await paginate((o) => this.provider.albumTracks(album, o)));
        this.cache.write(`tracks:${album.id}`, tracks, 24 * 60 * 6e4);
        return { tracks, stale: false };
      } catch (error) {
        if (!cached) throw error;
        return { tracks: cached.value, stale: true, error: "Showing cached tracks; album refresh failed." };
      }
    }
  };
  var PlaylistService = class {
    constructor(provider, cache) {
      this.provider = provider;
      this.cache = cache;
    }
    provider;
    cache;
    pending;
    async matches(trackIds, force = false) {
      const ids = [...new Set(trackIds)];
      if (!ids.length) return { matches: {}, stale: false };
      const cached = this.cache.read("playlists:index", playlistIndexValid);
      if (cached && !cached.stale && !force) return selectPlaylistMatches(cached.value, ids, false);
      try {
        const index = await this.loadIndex(cached?.value, force);
        return selectPlaylistMatches(index, ids, false);
      } catch (error) {
        if (cached) return { ...selectPlaylistMatches(cached.value, ids, true), error: "Playlist matches could not be refreshed; showing cached results." };
        return { matches: {}, stale: false, error: error instanceof Error ? error.message : "Could not read playlists. Please retry." };
      }
    }
    async loadIndex(cached, force) {
      if (this.pending) return this.pending;
      if (cached && !force) return cached;
      const task = (async () => {
        const index = await this.buildIndex();
        this.cache.write("playlists:index", index, 15 * 6e4);
        return index;
      })();
      this.pending = task;
      try {
        return await task;
      } finally {
        if (this.pending === task) this.pending = void 0;
      }
    }
    async buildIndex() {
      const playlists = await paginate((offset) => this.provider.playlists(offset));
      const memberships = {};
      for (const playlist of playlists) {
        const trackIds = await paginate((offset) => this.provider.playlistTrackIds(playlist, offset));
        for (const trackId of trackIds) {
          const list = memberships[trackId] || (memberships[trackId] = []);
          if (!list.includes(playlist.id)) list.push(playlist.id);
        }
      }
      return { playlists, memberships };
    }
  };

  // src/adapters/spotify-v2.ts
  var size = 100;
  var validId = (id, kind) => typeof id === "string" && new RegExp(`^spotify:${kind}:[a-zA-Z0-9]+$`).test(id);
  var idOf = (raw, kind) => {
    const id = raw.uri || (raw.id ? `spotify:${kind}:${raw.id}` : "");
    if (!validId(id, kind)) throw new Error(`Spotify returned an unsupported ${kind}.`);
    return id;
  };
  var playlistPattern = /^spotify:playlist(?:-v2)?:[a-zA-Z0-9]+$/;
  function playlistFromSpotify(raw) {
    const id = raw?.uri || (raw?.id ? `spotify:playlist:${raw.id}` : "");
    return typeof id === "string" && playlistPattern.test(id) ? { id, name: String(raw.name || "Untitled playlist") } : void 0;
  }
  function artists(raw) {
    const list = Array.isArray(raw) ? raw : raw?.items || (raw ? [raw] : []);
    return list.map((a) => ({ id: idOf(a, "artist"), name: String(a.name || a.profile?.name || "Unknown artist") }));
  }
  function image(raw) {
    const source = raw.images?.[0]?.url || raw.coverArt?.sources?.[0]?.url;
    return typeof source === "string" && source.startsWith("https://") ? source : void 0;
  }
  function albumFromSpotify(raw) {
    const credits = artists(raw.artists || raw.artist);
    if (!credits.length) throw new Error("Spotify returned an album without artist metadata.");
    const year = Number(String(raw.release_date || raw.date?.isoString || raw.year || "").slice(0, 4));
    return { id: idOf(raw, "album"), name: String(raw.name || "Untitled album"), artists: credits, image: image(raw), year: year > 0 ? year : void 0, totalTracks: raw.total_tracks ?? raw.tracksV2?.totalCount ?? raw.tracks?.totalCount };
  }
  function trackFromSpotify(raw, album) {
    return {
      id: idOf(raw, "track"),
      name: String(raw.name || "Untitled track"),
      artists: artists(raw.artists),
      album: album || albumFromSpotify(raw.album),
      disc: Number(raw.disc_number ?? raw.discNumber) || 1,
      number: Number(raw.track_number ?? raw.trackNumber) || 0,
      durationMs: Number(raw.duration_ms ?? raw.duration?.milliseconds ?? raw.duration?.totalMilliseconds) || 0,
      playable: raw.is_playable !== false && raw.isPlayable !== false && raw.playability?.playable !== false && !raw.restrictions?.reason
    };
  }
  function arrayPage(raw, offset, convert) {
    if (!Array.isArray(raw?.items)) throw new Error("Spotify returned an unexpected library format.");
    const total = raw.totalLength ?? raw.total ?? raw.totalCount;
    const consumed = raw.items.length;
    if (!consumed && typeof total === "number" && offset < total) throw new Error("Spotify returned an incomplete page. Please retry.");
    const next = typeof total === "number" ? offset + consumed < total : raw.next ? true : consumed === size;
    return { items: raw.items.map(convert).filter((x) => x !== void 0), next: consumed && next ? offset + consumed : void 0 };
  }
  async function bounded(operation) {
    let timer;
    try {
      return await Promise.race([operation(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Spotify took too long to respond. Please retry.")), 2e4);
      })]);
    } finally {
      clearTimeout(timer);
    }
  }
  async function request(operation) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await bounded(operation);
      } catch (error) {
        const status = error?.status ?? error?.statusCode ?? error?.response?.status;
        if (attempt >= 2 || !(status === 429 || status >= 500)) {
          if (status === 401 || status === 403) throw new Error("Spotify could not authorize this request. Reload Spotify and try again.");
          throw error;
        }
        const retry = Number(error?.headers?.["retry-after"] || 0);
        if (retry > 30) throw new Error("Spotify is rate limiting requests. Try again later.");
        await new Promise((resolve) => setTimeout(resolve, Math.max(retry * 1e3, 500 * 2 ** attempt)));
      }
    }
  }
  var SpotifyV2Adapter = class {
    constructor(host) {
      this.host = host;
    }
    host;
    async web(path) {
      if (!this.host.CosmosAsync) throw new Error("Spotify request API is unavailable. Reload Spotify.");
      return request(() => this.host.CosmosAsync.get(`https://api.spotify.com/v1/${path}`));
    }
    async savedAlbums(offset) {
      const library = this.host.Platform.LibraryAPI;
      if (library?.getContents) {
        const raw2 = await request(() => library.getContents({ offset, limit: size, filters: [], sortOrder: ["2"], textFilter: "" }));
        return arrayPage(raw2, offset, (item) => validId(item.uri, "album") ? albumFromSpotify(item) : void 0);
      }
      const raw = await this.web(`me/albums?limit=50&offset=${offset}`);
      return arrayPage(raw, offset, (item) => albumFromSpotify(item.album));
    }
    async likedTracks(offset) {
      const library = this.host.Platform.LibraryAPI;
      const raw = library?.getTracks ? await request(() => library.getTracks({ offset, limit: size })) : await this.web(`me/tracks?limit=50&offset=${offset}`);
      return arrayPage(raw, offset, (item) => {
        const track = item.track || item;
        if (track.isLocal || track.is_local || !track.album || !validId(track.uri || `spotify:track:${track.id}`, "track")) return;
        return trackFromSpotify(track);
      });
    }
    async playlists(offset) {
      const raw = await this.web(`me/playlists?limit=50&offset=${offset}`);
      return arrayPage(raw, offset, playlistFromSpotify);
    }
    async playlistTrackIds(playlist, offset) {
      const id = playlist.id.split(":")[2];
      if (!id) throw new Error("Spotify returned an invalid playlist identity.");
      const convert = (item) => {
        const track = item?.item || item?.track || item;
        const uri = track?.uri || (track?.id ? `spotify:track:${track.id}` : "");
        return validId(uri, "track") ? uri : void 0;
      };
      let raw;
      try {
        raw = await this.web(`playlists/${encodeURIComponent(id)}/items?limit=50&offset=${offset}`);
      } catch (error) {
        const status = error?.status ?? error?.statusCode ?? error?.response?.status;
        if (status !== 404) throw error;
        raw = await this.web(`playlists/${encodeURIComponent(id)}/tracks?limit=50&offset=${offset}`);
      }
      return arrayPage(raw, offset, convert);
    }
    async albumTracks(album, offset) {
      const graph = this.host.GraphQL;
      if (graph?.Definitions.getAlbum) {
        const result = await request(() => graph.Request(graph.Definitions.getAlbum, { uri: album.id, offset, limit: size, locale: "en", includePrerelease: false }));
        if (result.errors?.length) throw new Error("Spotify could not load this album. Retry or open it in Spotify.");
        const full = result.data?.albumUnion;
        const page = full?.tracksV2 || full?.tracks;
        if (!page) throw new Error("Album tracks are unavailable in this Spotify version.");
        const metadata = albumFromSpotify(full);
        return arrayPage(page, offset, (item) => trackFromSpotify(item.track || item, metadata));
      }
      const raw = await this.web(`albums/${album.id.split(":")[2]}/tracks?limit=50&offset=${offset}`);
      return arrayPage(raw, offset, (item) => trackFromSpotify(item, album));
    }
    async play(album, track, ordered = false) {
      if (!this.host.Player?.playUri) throw new Error("Spotify playback is not ready. Reload Spotify.");
      if (track && !track.playable) throw new Error("This track is unavailable in your Spotify account.");
      if (ordered) {
        const player = this.host.Platform.PlayerAPI;
        if (!player?.setShuffle) throw new Error("Ordered playback is unavailable. Use Spotify\u2019s shuffle control.");
        await bounded(() => player.setShuffle(false));
      }
      await bounded(() => this.host.Player.playUri(album.id, {}, track ? { skipTo: { uri: track.id } } : {}));
    }
    open(id) {
      const match = id.match(/^spotify:(artist|album|track|playlist(?:-v2)?):([a-zA-Z0-9]+)$/);
      if (!match) return;
      const type = match[1].startsWith("playlist") ? "playlist" : match[1];
      this.host.Platform.History?.push(`/${type}/${match[2]}`);
    }
  };
  function createStorage(host) {
    const storage = host.Platform.LocalStorageAPI;
    if (!storage?.namespace) throw new Error("Spotify account storage is not ready. Reload Spotify.");
    const namespace = storage.namespace;
    const check = () => {
      if (storage.namespace !== namespace) throw new Error("Spotify account changed. Reopen Artists.");
    };
    return {
      get(key) {
        check();
        return storage.getItem(`orgnsort:v1:${key}`) ?? null;
      },
      set(key, value) {
        check();
        storage.setItem(`orgnsort:v1:${key}`, value);
      }
    };
  }

  // src/entry-v2.tsx
  function Bootstrap() {
    const [app, setApp] = (0, import_react2.useState)();
    const [error, setError] = (0, import_react2.useState)("");
    const [attempt, setAttempt] = (0, import_react2.useState)(0);
    (0, import_react2.useEffect)(() => {
      let timer;
      let active = true;
      const started = Date.now();
      setError("");
      function connect() {
        try {
          const host = globalThis.Spicetify;
          if (!host?.Platform?.LibraryAPI || !host.Platform.LocalStorageAPI?.namespace) throw new Error("Spotify is still starting.");
          const adapter = new SpotifyV2Adapter(host);
          const storage = createStorage(host);
          const cache = new Cache(storage);
          if (active) setApp({ service: new LibraryService(adapter, cache), playlists: new PlaylistService(adapter, cache), player: adapter, storage });
        } catch {
          if (!active) return;
          if (Date.now() - started > 15e3) setError("Artists could not connect to Spotify. Check that Spicetify is applied, then retry.");
          else timer = setTimeout(connect, 250);
        }
      }
      connect();
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [attempt]);
    return app ? /* @__PURE__ */ import_react2.default.createElement(App, { ...app }) : /* @__PURE__ */ import_react2.default.createElement("main", { className: "orgnsort" }, /* @__PURE__ */ import_react2.default.createElement("h1", null, "Artists"), /* @__PURE__ */ import_react2.default.createElement("p", { role: error ? "alert" : "status" }, error || "Connecting to your library\u2026"), error && /* @__PURE__ */ import_react2.default.createElement("button", { onClick: () => setAttempt((v) => v + 1) }, "Retry connection"));
  }
  function render() {
    return /* @__PURE__ */ import_react2.default.createElement(Bootstrap, null);
  }
  return __toCommonJS(entry_v2_exports);
})();

function render() { return Orgnsort.render(); }
