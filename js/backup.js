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

export async function importBackup(backup) {
  const newBandId = await db.saveBand({ name: backup.band.name, notes: backup.band.notes || null });

  const newSongIdByLocalId = new Map();
  for (const s of backup.songs) {
    const id = await db.saveSong({ interprete: s.interprete, nomeMusica: s.nomeMusica, bpm: s.bpm });
    newSongIdByLocalId.set(s.localId, id);
  }

  for (const sl of backup.setlists) {
    const newSetlistId = await db.saveSetlist({ bandId: newBandId, name: sl.name, notes: sl.notes || null });
    const orderedSongIds = [...sl.songs]
      .sort((a, b) => a.ordem - b.ordem)
      .map((x) => newSongIdByLocalId.get(x.songLocalId));
    await db.replaceSetlistSongs(newSetlistId, orderedSongIds);
  }

  return newBandId;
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
