import 'dart:convert';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';
import 'package:uuid/uuid.dart';
import 'models.dart';

class LibraryStatsSummary {
  const LibraryStatsSummary({
    required this.totalPlays,
    required this.totalMinutes,
    required this.uniqueTracks,
    required this.topArtists,
    required this.topTracks,
  });

  final int totalPlays;
  final int totalMinutes;
  final int uniqueTracks;
  final List<({String artist, int plays, int minutes})> topArtists;
  final List<({WavelengthTrack track, int plays})> topTracks;
}

class SyncOutboxEntry {
  const SyncOutboxEntry({
    required this.id,
    required this.ownerScope,
    required this.opType,
    required this.payload,
    required this.createdAtMs,
  });

  final String id;
  final String ownerScope;
  final String opType;
  final Map<String, dynamic> payload;
  final int createdAtMs;
}

class WavelengthDatabase {
  WavelengthDatabase._(this._db);

  static const String guestScope = 'guest';

  final Database _db;
  static const _uuid = Uuid();
  String _activeScope = guestScope;

  void Function(String ownerScope)? onOutboxQueued;

  String get activeScope => _activeScope;
  bool get isCloudScope => _activeScope != guestScope;

  void setActiveScope(String? userId) {
    final clean = userId?.trim();
    _activeScope = (clean == null || clean.isEmpty) ? guestScope : clean;
  }

  static Future<WavelengthDatabase> open({bool inMemory = false}) async {
    final dbPath = inMemory
        ? inMemoryDatabasePath
        : p.join(await getDatabasesPath(), 'wavelength_local.db');
    final db = await openDatabase(
      dbPath,
      version: 2,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE tracks (
            id TEXT PRIMARY KEY,
            payload TEXT NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE playlists (
            owner_scope TEXT NOT NULL DEFAULT 'guest',
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            artwork_url TEXT NOT NULL,
            is_system INTEGER NOT NULL,
            is_public INTEGER NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            created_at_ms INTEGER NOT NULL,
            updated_at_ms INTEGER NOT NULL,
            deleted_at_ms INTEGER,
            PRIMARY KEY (owner_scope, id)
          )
        ''');
        await db.execute('''
          CREATE TABLE playlist_items (
            owner_scope TEXT NOT NULL DEFAULT 'guest',
            playlist_id TEXT NOT NULL,
            track_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            added_at_ms INTEGER NOT NULL,
            deleted_at_ms INTEGER,
            PRIMARY KEY (owner_scope, playlist_id, track_id)
          )
        ''');
        await db.execute('''
          CREATE TABLE likes (
            owner_scope TEXT NOT NULL DEFAULT 'guest',
            track_id TEXT NOT NULL,
            liked_at_ms INTEGER NOT NULL,
            updated_at_ms INTEGER NOT NULL DEFAULT 0,
            deleted_at_ms INTEGER,
            PRIMARY KEY (owner_scope, track_id)
          )
        ''');
        await db.execute('''
          CREATE TABLE sync_outbox (
            id TEXT PRIMARY KEY,
            owner_scope TEXT NOT NULL,
            op_type TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at_ms INTEGER NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            track_id TEXT NOT NULL,
            played_at_ms INTEGER NOT NULL,
            ms_listened INTEGER NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE recent_searches (
            query TEXT PRIMARY KEY,
            searched_at_ms INTEGER NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE offline_tracks (
            track_id TEXT PRIMARY KEY,
            local_path TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            quality_label TEXT NOT NULL,
            codec TEXT NOT NULL,
            downloaded_at_ms INTEGER NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE lyrics_cache (
            cache_key TEXT PRIMARY KEY,
            payload TEXT NOT NULL,
            cached_at_ms INTEGER NOT NULL
          )
        ''');
      },
      onUpgrade: (db, oldVersion, newVersion) async {
        if (oldVersion < 2) {
          await db.transaction((txn) async {
            await txn.execute('''
              CREATE TABLE playlists_v2 (
                owner_scope TEXT NOT NULL DEFAULT 'guest',
                id TEXT NOT NULL,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                artwork_url TEXT NOT NULL,
                is_system INTEGER NOT NULL,
                is_public INTEGER NOT NULL,
                version INTEGER NOT NULL DEFAULT 1,
                created_at_ms INTEGER NOT NULL,
                updated_at_ms INTEGER NOT NULL,
                deleted_at_ms INTEGER,
                PRIMARY KEY (owner_scope, id)
              )
            ''');
            await txn.execute('''
              INSERT INTO playlists_v2 (owner_scope, id, name, description, artwork_url, is_system, is_public, version, created_at_ms, updated_at_ms)
              SELECT 'guest', id, name, description, artwork_url, is_system, is_public, 1, created_at_ms, updated_at_ms FROM playlists
            ''');
            await txn.execute('DROP TABLE playlists');
            await txn.execute('ALTER TABLE playlists_v2 RENAME TO playlists');

            await txn.execute('''
              CREATE TABLE playlist_items_v2 (
                owner_scope TEXT NOT NULL DEFAULT 'guest',
                playlist_id TEXT NOT NULL,
                track_id TEXT NOT NULL,
                position INTEGER NOT NULL,
                added_at_ms INTEGER NOT NULL,
                deleted_at_ms INTEGER,
                PRIMARY KEY (owner_scope, playlist_id, track_id)
              )
            ''');
            await txn.execute('''
              INSERT INTO playlist_items_v2 (owner_scope, playlist_id, track_id, position, added_at_ms)
              SELECT 'guest', playlist_id, track_id, position, added_at_ms FROM playlist_items
            ''');
            await txn.execute('DROP TABLE playlist_items');
            await txn.execute('ALTER TABLE playlist_items_v2 RENAME TO playlist_items');

            await txn.execute('''
              CREATE TABLE likes_v2 (
                owner_scope TEXT NOT NULL DEFAULT 'guest',
                track_id TEXT NOT NULL,
                liked_at_ms INTEGER NOT NULL,
                updated_at_ms INTEGER NOT NULL DEFAULT 0,
                deleted_at_ms INTEGER,
                PRIMARY KEY (owner_scope, track_id)
              )
            ''');
            await txn.execute('''
              INSERT INTO likes_v2 (owner_scope, track_id, liked_at_ms, updated_at_ms)
              SELECT 'guest', track_id, liked_at_ms, liked_at_ms FROM likes
            ''');
            await txn.execute('DROP TABLE likes');
            await txn.execute('ALTER TABLE likes_v2 RENAME TO likes');

            await txn.execute('''
              CREATE TABLE IF NOT EXISTS sync_outbox (
                id TEXT PRIMARY KEY,
                owner_scope TEXT NOT NULL,
                op_type TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at_ms INTEGER NOT NULL
              )
            ''');
          });
        }
      },
    );
    return WavelengthDatabase._(db);
  }

  Future<void> close() => _db.close();

  Future<void> _enqueueSyncOp(
    DatabaseExecutor db,
    String opType,
    Map<String, dynamic> payload,
  ) async {
    if (_activeScope == guestScope) return;
    final id = 'mut_${_uuid.v4()}';
    final now = DateTime.now().millisecondsSinceEpoch;
    await db.insert('sync_outbox', {
      'id': id,
      'owner_scope': _activeScope,
      'op_type': opType,
      'payload': jsonEncode({
        ...payload,
        'mutationId': id,
        'clientTs': DateTime.fromMillisecondsSinceEpoch(now, isUtc: true).toIso8601String(),
      }),
      'created_at_ms': now,
    });
    onOutboxQueued?.call(_activeScope);
  }

  Future<void> upsertTrack(WavelengthTrack track) async {
    await _db.insert(
      'tracks',
      {'id': track.id, 'payload': track.toDbPayload()},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<WavelengthTrack?> getTrack(String trackId) async {
    final rows = await _db.query(
      'tracks',
      where: 'id = ?',
      whereArgs: [trackId],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    final raw = rows.first['payload'] as String?;
    if (raw == null) return null;
    return WavelengthTrack.fromJson(jsonDecode(raw) as Map<String, dynamic>);
  }

  Future<Set<String>> getLikedIds({String? scope}) async {
    final targetScope = scope ?? _activeScope;
    final rows = await _db.query(
      'likes',
      columns: ['track_id'],
      where: 'owner_scope = ? AND deleted_at_ms IS NULL',
      whereArgs: [targetScope],
    );
    return rows.map((r) => r['track_id'] as String).toSet();
  }

  Future<bool> toggleLike(WavelengthTrack track) async {
    await upsertTrack(track);
    final existing = await _db.query(
      'likes',
      where: 'owner_scope = ? AND track_id = ? AND deleted_at_ms IS NULL',
      whereArgs: [_activeScope, track.id],
      limit: 1,
    );
    final now = DateTime.now().millisecondsSinceEpoch;
    if (existing.isNotEmpty) {
      await _db.transaction((txn) async {
        await txn.insert(
          'likes',
          {
            'owner_scope': _activeScope,
            'track_id': track.id,
            'liked_at_ms': existing.first['liked_at_ms'] ?? now,
            'updated_at_ms': now,
            'deleted_at_ms': now,
          },
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
        await _enqueueSyncOp(txn, 'like', {
          'track': track.toCloudJson(),
          'liked': false,
        });
      });
      return false;
    } else {
      await _db.transaction((txn) async {
        await txn.insert(
          'likes',
          {
            'owner_scope': _activeScope,
            'track_id': track.id,
            'liked_at_ms': now,
            'updated_at_ms': now,
            'deleted_at_ms': null,
          },
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
        await _enqueueSyncOp(txn, 'like', {
          'track': track.toCloudJson(),
          'liked': true,
        });
      });
      return true;
    }
  }

  Future<List<WavelengthTrack>> getLikedTracks({String? scope}) async {
    final targetScope = scope ?? _activeScope;
    final rows = await _db.rawQuery('''
      SELECT t.payload
      FROM likes l
      JOIN tracks t ON t.id = l.track_id
      WHERE l.owner_scope = ? AND l.deleted_at_ms IS NULL
      ORDER BY l.liked_at_ms DESC
    ''', [targetScope]);
    return rows
        .map((r) => WavelengthTrack.fromJson(
            jsonDecode(r['payload'] as String) as Map<String, dynamic>))
        .toList();
  }

  Future<WavelengthPlaylist> createPlaylist({
    required String name,
    String description = '',
    String artworkUrl = '',
    bool isSystem = false,
    bool isPublic = true,
    List<WavelengthTrack> initialTracks = const [],
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final id = 'pl_${_uuid.v4().substring(0, 12)}';
    final effectiveName = name.trim().isEmpty ? 'Untitled Playlist' : name.trim();
    final effectiveArt = artworkUrl.isNotEmpty
        ? artworkUrl
        : (initialTracks.isNotEmpty ? initialTracks.first.artworkUrl : '');

    await _db.transaction((txn) async {
      await txn.insert('playlists', {
        'owner_scope': _activeScope,
        'id': id,
        'name': effectiveName,
        'description': description,
        'artwork_url': effectiveArt,
        'is_system': isSystem ? 1 : 0,
        'is_public': isPublic ? 1 : 0,
        'version': 1,
        'created_at_ms': now,
        'updated_at_ms': now,
        'deleted_at_ms': null,
      });

      var pos = 0;
      for (final t in initialTracks) {
        await txn.insert(
          'tracks',
          {'id': t.id, 'payload': t.toDbPayload()},
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
        await txn.insert(
          'playlist_items',
          {
            'owner_scope': _activeScope,
            'playlist_id': id,
            'track_id': t.id,
            'position': pos++,
            'added_at_ms': now,
            'deleted_at_ms': null,
          },
          conflictAlgorithm: ConflictAlgorithm.ignore,
        );
      }

      await _enqueueSyncOp(txn, 'create_playlist', {
        'playlistId': id,
        'title': effectiveName,
        'description': description,
        'artworkUrl': effectiveArt,
        'tracks': initialTracks.map((t) => t.toCloudJson()).toList(),
      });
    });

    return (await getPlaylistById(id))!;
  }

  Future<WavelengthPlaylist?> getPlaylistById(String playlistId, {String? scope}) async {
    final targetScope = scope ?? _activeScope;
    final rows = await _db.query(
      'playlists',
      where: 'owner_scope = ? AND id = ? AND deleted_at_ms IS NULL',
      whereArgs: [targetScope, playlistId],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    final tracks = await getPlaylistTracks(playlistId, scope: targetScope);
    final row = rows.first;
    final art = (row['artwork_url'] as String?) ?? '';
    return WavelengthPlaylist(
      id: row['id'] as String,
      name: row['name'] as String,
      description: (row['description'] as String?) ?? '',
      artworkUrl: art.isNotEmpty
          ? art
          : (tracks.isNotEmpty ? tracks.first.artworkUrl : ''),
      isSystem: (row['is_system'] as int? ?? 0) == 1,
      isPublic: (row['is_public'] as int? ?? 1) == 1,
      trackCount: tracks.length,
      createdAtMs: row['created_at_ms'] as int? ?? 0,
      updatedAtMs: row['updated_at_ms'] as int? ?? 0,
      tracks: tracks,
    );
  }

  Future<List<WavelengthPlaylist>> getPlaylists({String? scope}) async {
    final targetScope = scope ?? _activeScope;
    final rows = await _db.query(
      'playlists',
      where: 'owner_scope = ? AND deleted_at_ms IS NULL',
      whereArgs: [targetScope],
      orderBy: 'updated_at_ms DESC',
    );
    final result = <WavelengthPlaylist>[];
    for (final row in rows) {
      final id = row['id'] as String;
      final tracks = await getPlaylistTracks(id, scope: targetScope);
      final art = (row['artwork_url'] as String?) ?? '';
      result.add(WavelengthPlaylist(
        id: id,
        name: row['name'] as String,
        description: (row['description'] as String?) ?? '',
        artworkUrl: art.isNotEmpty
            ? art
            : (tracks.isNotEmpty ? tracks.first.artworkUrl : ''),
        isSystem: (row['is_system'] as int? ?? 0) == 1,
        isPublic: (row['is_public'] as int? ?? 1) == 1,
        trackCount: tracks.length,
        createdAtMs: row['created_at_ms'] as int? ?? 0,
        updatedAtMs: row['updated_at_ms'] as int? ?? 0,
        tracks: tracks,
      ));
    }
    return result;
  }

  Future<List<WavelengthTrack>> getPlaylistTracks(
    String playlistId, {
    String? scope,
  }) async {
    final targetScope = scope ?? _activeScope;
    final rows = await _db.rawQuery('''
      SELECT t.payload
      FROM playlist_items pi
      JOIN tracks t ON t.id = pi.track_id
      WHERE pi.owner_scope = ? AND pi.playlist_id = ? AND pi.deleted_at_ms IS NULL
      ORDER BY pi.position ASC, pi.added_at_ms ASC
    ''', [targetScope, playlistId]);
    return rows
        .map((r) => WavelengthTrack.fromJson(
            jsonDecode(r['payload'] as String) as Map<String, dynamic>))
        .toList();
  }

  Future<int> addTracksToPlaylist(
    String playlistId,
    List<WavelengthTrack> tracks,
  ) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final maxPosRow = await _db.rawQuery(
      'SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_items WHERE owner_scope = ? AND playlist_id = ? AND deleted_at_ms IS NULL',
      [_activeScope, playlistId],
    );
    var nextPos = ((maxPosRow.first['max_pos'] as int?) ?? -1) + 1;
    var added = 0;

    await _db.transaction((txn) async {
      for (final t in tracks) {
        await txn.insert(
          'tracks',
          {'id': t.id, 'payload': t.toDbPayload()},
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
        final existing = await txn.query(
          'playlist_items',
          where: 'owner_scope = ? AND playlist_id = ? AND track_id = ? AND deleted_at_ms IS NULL',
          whereArgs: [_activeScope, playlistId, t.id],
          limit: 1,
        );
        if (existing.isEmpty) {
          await txn.insert(
            'playlist_items',
            {
              'owner_scope': _activeScope,
              'playlist_id': playlistId,
              'track_id': t.id,
              'position': nextPos,
              'added_at_ms': now,
              'deleted_at_ms': null,
            },
            conflictAlgorithm: ConflictAlgorithm.replace,
          );
          nextPos++;
          added++;
          await _enqueueSyncOp(txn, 'add_track', {
            'playlistId': playlistId,
            'track': t.toCloudJson(),
          });
        }
      }

      await txn.update(
        'playlists',
        {'updated_at_ms': now},
        where: 'owner_scope = ? AND id = ?',
        whereArgs: [_activeScope, playlistId],
      );
    });
    return added;
  }

  Future<void> removeTrackFromPlaylist(String playlistId, String trackId) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db.transaction((txn) async {
      await txn.delete(
        'playlist_items',
        where: 'owner_scope = ? AND playlist_id = ? AND track_id = ?',
        whereArgs: [_activeScope, playlistId, trackId],
      );
      await txn.update(
        'playlists',
        {'updated_at_ms': now},
        where: 'owner_scope = ? AND id = ?',
        whereArgs: [_activeScope, playlistId],
      );
      await _enqueueSyncOp(txn, 'remove_track', {
        'playlistId': playlistId,
        'trackId': trackId,
      });
    });
  }

  Future<void> reorderPlaylistTrack(
    String playlistId,
    int oldIndex,
    int newIndex,
  ) async {
    final tracks = await getPlaylistTracks(playlistId);
    if (oldIndex < 0 || oldIndex >= tracks.length) return;
    if (newIndex < 0 || newIndex >= tracks.length) return;
    final moved = tracks.removeAt(oldIndex);
    tracks.insert(newIndex, moved);
    final plRows = await _db.query(
      'playlists',
      columns: ['updated_at_ms'],
      where: 'owner_scope = ? AND id = ?',
      whereArgs: [_activeScope, playlistId],
      limit: 1,
    );
    final prevUpdatedMs = plRows.isNotEmpty ? plRows.first['updated_at_ms'] as int? : null;
    final now = DateTime.now().millisecondsSinceEpoch;

    await _db.transaction((txn) async {
      for (var i = 0; i < tracks.length; i++) {
        await txn.update(
          'playlist_items',
          {'position': i},
          where: 'owner_scope = ? AND playlist_id = ? AND track_id = ?',
          whereArgs: [_activeScope, playlistId, tracks[i].id],
        );
      }
      await txn.update(
        'playlists',
        {'updated_at_ms': now},
        where: 'owner_scope = ? AND id = ?',
        whereArgs: [_activeScope, playlistId],
      );
      await _enqueueSyncOp(txn, 'reorder_playlist', {
        'playlistId': playlistId,
        'orderedTrackIds': tracks.map((t) => t.id).toList(),
        'expectedUpdatedAt': prevUpdatedMs != null
            ? DateTime.fromMillisecondsSinceEpoch(prevUpdatedMs, isUtc: true).toIso8601String()
            : null,
      });
    });
  }

  Future<void> updatePlaylistMeta(
    String playlistId, {
    String? name,
    String? description,
    String? artworkUrl,
    bool? isPublic,
  }) async {
    final plRows = await _db.query(
      'playlists',
      where: 'owner_scope = ? AND id = ?',
      whereArgs: [_activeScope, playlistId],
      limit: 1,
    );
    if (plRows.isEmpty) return;
    final prevUpdatedMs = plRows.first['updated_at_ms'] as int?;
    final now = DateTime.now().millisecondsSinceEpoch;
    final nextTitle = (name ?? plRows.first['name'] as String).trim();
    final nextDesc = (description ?? plRows.first['description'] as String).trim();

    final updates = <String, Object?>{'updated_at_ms': now};
    if (name != null) updates['name'] = nextTitle;
    if (description != null) updates['description'] = nextDesc;
    if (artworkUrl != null) updates['artwork_url'] = artworkUrl;
    if (isPublic != null) updates['is_public'] = isPublic ? 1 : 0;

    await _db.transaction((txn) async {
      await txn.update(
        'playlists',
        updates,
        where: 'owner_scope = ? AND id = ?',
        whereArgs: [_activeScope, playlistId],
      );
      await _enqueueSyncOp(txn, 'rename_playlist', {
        'playlistId': playlistId,
        'title': nextTitle,
        'description': nextDesc,
        'expectedUpdatedAt': prevUpdatedMs != null
            ? DateTime.fromMillisecondsSinceEpoch(prevUpdatedMs, isUtc: true).toIso8601String()
            : null,
      });
    });
  }

  Future<void> deletePlaylist(String playlistId) async {
    await _db.transaction((txn) async {
      await txn.delete(
        'playlist_items',
        where: 'owner_scope = ? AND playlist_id = ?',
        whereArgs: [_activeScope, playlistId],
      );
      await txn.delete(
        'playlists',
        where: 'owner_scope = ? AND id = ?',
        whereArgs: [_activeScope, playlistId],
      );
      await _enqueueSyncOp(txn, 'delete_playlist', {'playlistId': playlistId});
    });
  }

  Future<Set<String>> getPlaylistIdsContainingTrack(String trackId) async {
    final rows = await _db.query(
      'playlist_items',
      columns: ['playlist_id'],
      where: 'owner_scope = ? AND track_id = ? AND deleted_at_ms IS NULL',
      whereArgs: [_activeScope, trackId],
    );
    return rows.map((r) => r['playlist_id'] as String).toSet();
  }

  Future<List<SyncOutboxEntry>> getPendingSyncOps(String userId) async {
    final rows = await _db.query(
      'sync_outbox',
      where: 'owner_scope = ?',
      whereArgs: [userId],
      orderBy: 'created_at_ms ASC',
    );
    return rows.map((r) {
      return SyncOutboxEntry(
        id: r['id'] as String,
        ownerScope: r['owner_scope'] as String,
        opType: r['op_type'] as String,
        payload: jsonDecode(r['payload'] as String) as Map<String, dynamic>,
        createdAtMs: r['created_at_ms'] as int,
      );
    }).toList();
  }

  Future<void> deleteSyncOp(String opId) async {
    await _db.delete('sync_outbox', where: 'id = ?', whereArgs: [opId]);
  }

  Future<void> replaceCloudScopeLibrary(
    String userId,
    List<WavelengthTrack> likes,
    List<WavelengthPlaylist> playlists,
  ) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db.transaction((txn) async {
      await txn.delete('likes', where: 'owner_scope = ?', whereArgs: [userId]);
      await txn.delete('playlist_items', where: 'owner_scope = ?', whereArgs: [userId]);
      await txn.delete('playlists', where: 'owner_scope = ?', whereArgs: [userId]);

      for (var i = 0; i < likes.length; i++) {
        final t = likes[i];
        await txn.insert(
          'tracks',
          {'id': t.id, 'payload': t.toDbPayload()},
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
        await txn.insert(
          'likes',
          {
            'owner_scope': userId,
            'track_id': t.id,
            'liked_at_ms': now - i,
            'updated_at_ms': now,
            'deleted_at_ms': null,
          },
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }

      for (final pl in playlists) {
        await txn.insert(
          'playlists',
          {
            'owner_scope': userId,
            'id': pl.id,
            'name': pl.name,
            'description': pl.description,
            'artwork_url': pl.artworkUrl.isNotEmpty
                ? pl.artworkUrl
                : (pl.tracks.isNotEmpty ? pl.tracks.first.artworkUrl : ''),
            'is_system': pl.isSystem ? 1 : 0,
            'is_public': pl.isPublic ? 1 : 0,
            'version': 1,
            'created_at_ms': pl.createdAtMs > 0 ? pl.createdAtMs : now,
            'updated_at_ms': pl.updatedAtMs > 0 ? pl.updatedAtMs : now,
            'deleted_at_ms': null,
          },
          conflictAlgorithm: ConflictAlgorithm.replace,
        );

        for (var pos = 0; pos < pl.tracks.length; pos++) {
          final t = pl.tracks[pos];
          await txn.insert(
            'tracks',
            {'id': t.id, 'payload': t.toDbPayload()},
            conflictAlgorithm: ConflictAlgorithm.replace,
          );
          await txn.insert(
            'playlist_items',
            {
              'owner_scope': userId,
              'playlist_id': pl.id,
              'track_id': t.id,
              'position': pos,
              'added_at_ms': now + pos,
              'deleted_at_ms': null,
            },
            conflictAlgorithm: ConflictAlgorithm.replace,
          );
        }
      }
    });
  }

  Future<void> purgeScopeCache(String userId) async {
    if (userId == guestScope) return;
    await _db.transaction((txn) async {
      await txn.delete('likes', where: 'owner_scope = ?', whereArgs: [userId]);
      await txn.delete('playlist_items', where: 'owner_scope = ?', whereArgs: [userId]);
      await txn.delete('playlists', where: 'owner_scope = ?', whereArgs: [userId]);
      await txn.delete('sync_outbox', where: 'owner_scope = ?', whereArgs: [userId]);
    });
  }

  Future<({List<WavelengthTrack> likes, List<WavelengthPlaylist> playlists})?>
      getGuestImportCandidate(String userId) async {
    if (userId == guestScope) return null;
    final guestLikes = await getLikedTracks(scope: guestScope);
    final guestPlaylists = await getPlaylists(scope: guestScope);
    if (guestLikes.isEmpty && guestPlaylists.isEmpty) return null;

    final cloudLikeIds = await getLikedIds(scope: userId);
    final cloudPlaylists = await getPlaylists(scope: userId);
    final cloudPlIds = cloudPlaylists.map((p) => p.id).toSet();

    final hasNewLikes = guestLikes.any((t) => !cloudLikeIds.contains(t.id));
    final hasNewPlaylists = guestPlaylists.any((p) => !cloudPlIds.contains(p.id));
    if (!hasNewLikes && !hasNewPlaylists) return null;

    return (likes: guestLikes, playlists: guestPlaylists);
  }

  Future<void> recordHistory(
    WavelengthTrack track, {
    int msListened = 30000,
  }) async {
    await upsertTrack(track);
    await _db.insert('history', {
      'track_id': track.id,
      'played_at_ms': DateTime.now().millisecondsSinceEpoch,
      'ms_listened': msListened,
    });
  }

  Future<List<ListeningHistoryEntry>> getHistory({int limit = 60}) async {
    final rows = await _db.rawQuery('''
      SELECT h.played_at_ms, h.ms_listened, t.payload
      FROM history h
      JOIN tracks t ON t.id = h.track_id
      ORDER BY h.played_at_ms DESC
      LIMIT ?
    ''', [limit]);
    return rows.map((r) {
      return ListeningHistoryEntry(
        track: WavelengthTrack.fromJson(
            jsonDecode(r['payload'] as String) as Map<String, dynamic>),
        playedAtMs: r['played_at_ms'] as int,
        msListened: r['ms_listened'] as int,
      );
    }).toList();
  }

  Future<LibraryStatsSummary> getStatsSummary() async {
    final history = await getHistory(limit: 500);
    var totalMs = 0;
    final artistCounts = <String, ({int plays, int ms})>{};
    final trackCounts = <String, ({WavelengthTrack track, int plays})>{};
    for (final h in history) {
      totalMs += h.msListened;
      final aKey = h.track.artist;
      final prevA = artistCounts[aKey];
      artistCounts[aKey] = (
        plays: (prevA?.plays ?? 0) + 1,
        ms: (prevA?.ms ?? 0) + h.msListened,
      );
      final tKey = h.track.id;
      final prevT = trackCounts[tKey];
      trackCounts[tKey] = (
        track: h.track,
        plays: (prevT?.plays ?? 0) + 1,
      );
    }

    final sortedArtists = artistCounts.entries.toList()
      ..sort((a, b) => b.value.plays.compareTo(a.value.plays));
    final sortedTracks = trackCounts.values.toList()
      ..sort((a, b) => b.plays.compareTo(a.plays));

    return LibraryStatsSummary(
      totalPlays: history.length,
      totalMinutes: (totalMs / 60000).round(),
      uniqueTracks: trackCounts.length,
      topArtists: sortedArtists
          .take(8)
          .map((e) => (
                artist: e.key,
                plays: e.value.plays,
                minutes: (e.value.ms / 60000).round(),
              ))
          .toList(),
      topTracks: sortedTracks.take(10).toList(),
    );
  }

  Future<void> saveSearchQuery(String query) async {
    final q = query.trim();
    if (q.isEmpty) return;
    await _db.insert(
      'recent_searches',
      {'query': q, 'searched_at_ms': DateTime.now().millisecondsSinceEpoch},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<String>> getRecentSearches({int limit = 12}) async {
    final rows = await _db.query(
      'recent_searches',
      orderBy: 'searched_at_ms DESC',
      limit: limit,
    );
    return rows.map((r) => r['query'] as String).toList();
  }

  Future<void> removeSearchQuery(String query) async {
    await _db.delete(
      'recent_searches',
      where: 'query = ?',
      whereArgs: [query],
    );
  }

  Future<void> clearRecentSearches() async {
    await _db.delete('recent_searches');
  }

  Future<void> saveOfflineTrack(OfflineTrackEntry entry) async {
    await upsertTrack(entry.track.copyWith(localFilePath: entry.localPath));
    await _db.insert(
      'offline_tracks',
      {
        'track_id': entry.track.id,
        'local_path': entry.localPath,
        'size_bytes': entry.sizeBytes,
        'quality_label': entry.qualityLabel,
        'codec': entry.codec,
        'downloaded_at_ms': entry.downloadedAtMs,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<OfflineTrackEntry>> getOfflineTracks() async {
    final rows = await _db.rawQuery('''
      SELECT o.local_path, o.size_bytes, o.quality_label, o.codec, o.downloaded_at_ms, t.payload
      FROM offline_tracks o
      JOIN tracks t ON t.id = o.track_id
      ORDER BY o.downloaded_at_ms DESC
    ''');
    return rows.map((r) {
      final track = WavelengthTrack.fromJson(
          jsonDecode(r['payload'] as String) as Map<String, dynamic>);
      return OfflineTrackEntry(
        track: track.copyWith(localFilePath: r['local_path'] as String),
        localPath: r['local_path'] as String,
        sizeBytes: r['size_bytes'] as int,
        qualityLabel: r['quality_label'] as String,
        codec: r['codec'] as String,
        downloadedAtMs: r['downloaded_at_ms'] as int,
      );
    }).toList();
  }

  Future<String?> getOfflineFilePath(String trackId) async {
    final rows = await _db.query(
      'offline_tracks',
      columns: ['local_path'],
      where: 'track_id = ?',
      whereArgs: [trackId],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return rows.first['local_path'] as String?;
  }

  Future<void> removeOfflineTrack(String trackId) async {
    await _db.delete(
      'offline_tracks',
      where: 'track_id = ?',
      whereArgs: [trackId],
    );
  }

  Future<void> saveLyricsCache(String cacheKey, String jsonPayload) async {
    await _db.insert(
      'lyrics_cache',
      {
        'cache_key': cacheKey,
        'payload': jsonPayload,
        'cached_at_ms': DateTime.now().millisecondsSinceEpoch,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<String?> getLyricsCache(String cacheKey) async {
    final rows = await _db.query(
      'lyrics_cache',
      columns: ['payload'],
      where: 'cache_key = ?',
      whereArgs: [cacheKey],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return rows.first['payload'] as String?;
  }

  Future<String> exportLibraryBackupJson() async {
    final likes = await getLikedTracks();
    final playlists = await getPlaylists();
    return const JsonEncoder.withIndent('  ').convert({
      'app': 'Wavelength',
      'schemaVersion': 2,
      'exportedAt': DateTime.now().toIso8601String(),
      'likes': likes.map((t) => t.toJson()).toList(),
      'playlists': playlists.map((p) => p.toJson()).toList(),
    });
  }

  Future<({int likesAdded, int playlistsImported})> importLibraryBackupJson(
    String rawJson,
  ) async {
    final map = jsonDecode(rawJson) as Map<String, dynamic>;
    var likesAdded = 0;
    var playlistsImported = 0;

    final likedIds = await getLikedIds();
    final likesRaw = (map['likes'] as List<dynamic>?) ?? const [];
    for (final item in likesRaw.whereType<Map<String, dynamic>>()) {
      final track = WavelengthTrack.fromJson(item);
      if (track.id.isNotEmpty && !likedIds.contains(track.id)) {
        await toggleLike(track);
        likesAdded++;
      }
    }

    final playlistsRaw = (map['playlists'] as List<dynamic>?) ?? const [];
    for (final plMap in playlistsRaw.whereType<Map<String, dynamic>>()) {
      final pl = WavelengthPlaylist.fromJson(plMap);
      await createPlaylist(
        name: pl.name,
        description: pl.description,
        artworkUrl: pl.artworkUrl,
        isPublic: pl.isPublic,
        initialTracks: pl.tracks,
      );
      playlistsImported++;
    }

    return (likesAdded: likesAdded, playlistsImported: playlistsImported);
  }
}
