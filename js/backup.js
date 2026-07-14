import * as db from './db.js';

export async function buildBackup(bandId) {
  const band = await db.getBand(bandId);
  const setlists = await db.getSetlistsByBand(bandId);
  const songEntriesBySetlist = await Promise.all(setlists.map((sl) => db.getSongsForSetlist(sl.id)));

  const distinctSongs = [];
  const localIdBySongId = new Map();
  songEntriesBySetlist.flat().forEach((entry) => {
    if (!localIdBySongId.has(entry.song.id)) {
      localIdBySongId.set(entry.song.id, distinctSongs.length);
      distinctSongs.push(entry.song);
    }
  });

  const songs = distinctSongs.map((s) => ({
    localId: localIdBySongId.get(s.id),
    interprete: s.interprete,
    nomeMusica: s.nomeMusica,
    bpm: s.bpm
  }));

  const setlistBackups = setlists.map((sl, i) => ({
    name: sl.name,
    notes: sl.notes || null,
    songs: songEntriesBySetlist[i].map((entry) => ({
      songLocalId: localIdBySongId.get(entry.song.id),
      ordem: entry.ordem
    }))
  }));

  return {
    formatVersion: 1,
    band: { name: band.name, notes: band.notes || null },
    songs,
    setlists: setlistBackups
  };
}

// Upsert semantics: a band/song/setlist already present locally (matched by
// name — and by interprete+nomeMusica for songs) is overwritten in place;
// anything not found locally is created new. Nothing that already exists
// locally but is absent from the backup gets deleted.
export async function importBackup(backup) {
  const existingBands = await db.getBands();
  const matchedBand = existingBands.find((b) => b.name === backup.band.name);
  const bandId = await db.saveBand({
    id: matchedBand ? matchedBand.id : undefined,
    name: backup.band.name,
    notes: backup.band.notes || null
  });

  const existingSongs = await db.getSongs();
  const newSongIdByLocalId = new Map();
  for (const s of backup.songs) {
    const matchedSong = existingSongs.find(
      (x) => x.nomeMusica === s.nomeMusica && x.interprete === s.interprete
    );
    const songId = await db.saveSong({
      id: matchedSong ? matchedSong.id : undefined,
      interprete: s.interprete,
      nomeMusica: s.nomeMusica,
      bpm: s.bpm
    });
    newSongIdByLocalId.set(s.localId, songId);
  }

  const existingSetlists = await db.getSetlistsByBand(bandId);
  for (const sl of backup.setlists) {
    const matchedSetlist = existingSetlists.find((x) => x.name === sl.name);
    const setlistId = await db.saveSetlist({
      id: matchedSetlist ? matchedSetlist.id : undefined,
      bandId,
      name: sl.name,
      notes: sl.notes || null
    });
    const orderedSongIds = [...sl.songs]
      .sort((a, b) => a.ordem - b.ordem)
      .map((x) => newSongIdByLocalId.get(x.songLocalId));
    await db.replaceSetlistSongs(setlistId, orderedSongIds);
  }

  return bandId;
}

export function downloadBackup(backup) {
  const text = JSON.stringify(backup, null, 2);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = backup.band.name.replace(/[^A-Za-z0-9_-]/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = `setlist_${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function readFileAsJson(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(reader.result));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
