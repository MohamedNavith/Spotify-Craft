'use client';

import {
  AlertTriangle,
  AtSign,
  Check,
  Clock,
  Cloud,
  CloudOff,
  Disc3,
  Heart,
  ListMusic,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CloudSyncState,
  dismissLocalImportOffer,
  fetchCloudLibrary,
  flushCloudOutbox,
  getCloudSyncState,
  importGuestLibraryToCloud,
  subscribeCloudSync,
} from '../lib/cloudLibrary';
import { getUserPlaylists } from '../lib/userPlaylists';
import { useAuthStore } from '../stores/useAuthStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { notify } from './InterfaceEffects';

export default function UserProfileModal() {
  const {
    user,
    logout,
    deleteAccount,
    updateUsernameHandle,
    isProfileModalOpen,
    setIsProfileModalOpen,
  } = useAuthStore();
  const { likedTrackIds } = usePlayerStore();
  const [syncState, setSyncState] = useState<CloudSyncState>(() => getCloudSyncState());

  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [usernameMsg, setUsernameMsg] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    return subscribeCloudSync(setSyncState);
  }, []);

  useEffect(() => {
    if (!isProfileModalOpen) {
      setEditingUsername(false);
      setUsernameMsg('');
      setImportError('');
      setConfirmingDelete(false);
      setDeleteConfirmText('');
      setDeleteError('');
    }
  }, [isProfileModalOpen]);

  if (!isProfileModalOpen || !user) return null;

  const playlists = getUserPlaylists();
  const totalSeconds = user.watchTimeSeconds || 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const formattedWatchTime =
    hours > 0 ? `${hours}h ${minutes}m` : `${minutes} mins (${totalSeconds}s)`;

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameMsg('');
    setSavingUsername(true);
    const res = await updateUsernameHandle(usernameInput);
    setSavingUsername(false);
    if (res.success) {
      setEditingUsername(false);
      notify(`Username updated to @${usernameInput.trim()}`);
    } else {
      setUsernameMsg(res.message || 'Could not update username.');
    }
  };

  const handleRetrySync = async () => {
    if (syncState.pendingCount > 0) {
      await flushCloudOutbox(user.id);
    } else {
      await fetchCloudLibrary(user.id);
    }
  };

  const handleImportLocal = async () => {
    setImportError('');
    setImporting(true);
    const res = await importGuestLibraryToCloud(user.id);
    setImporting(false);
    if (res.success) {
      notify(
        `Imported ${res.importedLikes} likes and ${res.importedPlaylists} playlists to @${user.username}.`,
      );
    } else {
      setImportError(res.message || 'Import failed. Your local and cloud libraries remain intact.');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    setDeleting(true);
    const res = await deleteAccount(deleteConfirmText);
    setDeleting(false);
    if (res.success) {
      notify('Your account and cloud library have been permanently deleted.');
    } else {
      setDeleteError(res.message || 'Failed to delete account.');
    }
  };

  const syncBadgeLabel =
    syncState.status === 'syncing'
      ? 'Syncing...'
      : syncState.status === 'offline'
        ? `Offline (${syncState.pendingCount} queued)`
        : syncState.status === 'error'
          ? 'Sync failed'
          : syncState.pendingCount > 0
            ? `${syncState.pendingCount} pending`
            : 'Cloud Synced';

  return (
    <div
      onClick={() => setIsProfileModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-end p-4 md:p-6 animate-in fade-in duration-200 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm mt-14 bg-[#1f1f1f] border border-white/15 rounded-3xl p-6 shadow-2xl flex flex-col gap-4 text-white animate-in zoom-in-95 duration-150 relative max-h-[85vh] overflow-y-auto"
      >
        <button
          onClick={() => setIsProfileModalOpen(false)}
          aria-label="Close profile dialog"
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/10 text-spotify-subtext hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* User Card Header */}
        <div className="flex items-center gap-4 pr-6">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-spotify-elevated border-2 border-spotify-green shadow-lg shrink-0">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.username} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-spotify-green text-black font-black text-xl">
                {(user.username || user.displayName || 'W').charAt(0).toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-black text-white truncate max-w-[165px]">
                @{user.username || user.displayName}
              </span>
              <ShieldCheck className="w-4 h-4 text-spotify-green shrink-0" />
              <button
                type="button"
                aria-label="Edit username"
                onClick={() => {
                  setEditingUsername((v) => !v);
                  setUsernameInput(user.username || user.displayName || '');
                  setUsernameMsg('');
                }}
                className="p-1 rounded-full hover:bg-white/10 text-spotify-subtext hover:text-white"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
            <span className="text-xs text-spotify-subtext truncate max-w-[200px]">
              {user.email}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-spotify-green mt-1">
              Unique Profile Handle
            </span>
          </div>
        </div>

        {editingUsername && (
          <form onSubmit={handleSaveUsername} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-2">
            <label htmlFor="profile-edit-username" className="text-xs font-bold text-spotify-subtext">
              Change unique @username
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1 flex items-center">
                <AtSign className="w-3.5 h-3.5 text-spotify-subtext absolute left-2.5" />
                <input
                  id="profile-edit-username"
                  type="text"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full bg-black/40 border border-white/15 rounded-xl pl-8 pr-2.5 py-1.5 text-xs text-white focus:border-spotify-green outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={savingUsername}
                className="px-3 py-1.5 rounded-xl bg-spotify-green text-black font-bold text-xs flex items-center gap-1 disabled:opacity-50"
              >
                {savingUsername ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                <span>Save</span>
              </button>
            </div>
            {usernameMsg && <span className="text-[11px] text-red-300">{usernameMsg}</span>}
          </form>
        )}

        {/* Cloud Sync Status */}
        <div
          className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
            syncState.status === 'error' || syncState.status === 'offline'
              ? 'bg-amber-950/50 border-amber-500/40'
              : 'bg-white/5 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {syncState.status === 'offline' || syncState.status === 'error' ? (
              <CloudOff className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Cloud className="w-4 h-4 text-spotify-green shrink-0" />
            )}
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold text-white truncate">{syncBadgeLabel}</span>
              {syncState.error && (
                <span className="text-[11px] text-amber-200 truncate">{syncState.error}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetrySync}
            disabled={syncState.status === 'syncing'}
            className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${syncState.status === 'syncing' ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>

        {/* Local Guest Library Import Prompt */}
        {syncState.pendingLocalImport && (
          <div className="p-3 rounded-2xl bg-spotify-green/10 border border-spotify-green/35 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <UploadCloud className="w-4 h-4 text-spotify-green shrink-0" />
              <span>Local library found on this device</span>
            </div>
            <p className="text-[11px] text-spotify-subtext">
              Import {syncState.pendingLocalImport.likesCount} liked song(s) and{' '}
              {syncState.pendingLocalImport.playlistsCount} playlist(s) into @{user.username}.
              Existing cloud tracks stay preserved.
            </p>
            {importError && <p className="text-[11px] text-red-300">{importError}</p>}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleImportLocal}
                disabled={importing}
                className="flex-1 py-1.5 rounded-full bg-spotify-green text-black font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {importing ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                <span>{importing ? 'Importing...' : importError ? 'Retry Import' : 'Import Local Library'}</span>
              </button>
              <button
                type="button"
                onClick={() => dismissLocalImportOffer(user.id)}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white/80"
              >
                Skip
              </button>
            </div>
          </div>
        )}

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-spotify-green text-xs font-bold">
              <Clock className="w-3.5 h-3.5" />
              <span>Watch Time</span>
            </div>
            <span className="text-lg font-black text-white font-mono mt-0.5">
              {formattedWatchTime}
            </span>
            <span className="text-[10px] text-spotify-subtext">Total time listened</span>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-spotify-green text-xs font-bold">
              <Disc3 className="w-3.5 h-3.5" />
              <span>Songs Played</span>
            </div>
            <span className="text-lg font-black text-white font-mono mt-0.5">
              {user.songsWatchedCount || 0}
            </span>
            <span className="text-[10px] text-spotify-subtext">Tracks listened</span>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-spotify-green text-xs font-bold">
              <Heart className="w-3.5 h-3.5 fill-spotify-green" />
              <span>Liked Songs</span>
            </div>
            <span className="text-lg font-black text-white font-mono mt-0.5">
              {likedTrackIds.size}
            </span>
            <span className="text-[10px] text-spotify-subtext">Private to you</span>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-spotify-green text-xs font-bold">
              <ListMusic className="w-3.5 h-3.5" />
              <span>Playlists</span>
            </div>
            <span className="text-lg font-black text-white font-mono mt-0.5">
              {playlists.length}
            </span>
            <span className="text-[10px] text-spotify-subtext">Cloud synced</span>
          </div>
        </div>

        {/* Log Out */}
        <button
          onClick={async () => {
            await logout();
            setIsProfileModalOpen(false);
          }}
          className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out (keeps cloud library safe)</span>
        </button>

        {/* Delete Account Flow */}
        <div className="border-t border-white/10 pt-3">
          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="w-full py-2 px-3 rounded-full text-red-400 hover:bg-red-950/60 hover:text-red-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          ) : (
            <form
              onSubmit={handleDeleteAccount}
              className="p-3 rounded-2xl bg-red-950/50 border border-red-500/40 flex flex-col gap-2.5"
            >
              <div className="flex items-start gap-2 text-xs text-red-200">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Permanent Account Deletion</p>
                  <p className="text-[11px] text-red-200/80 mt-0.5">
                    Immediately deletes your account, profile, cloud liked songs, and cloud playlists.
                    Device-only guest data stays separate on this browser.
                  </p>
                </div>
              </div>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={`Type "${user.username}" or DELETE`}
                aria-label="Confirm account deletion"
                className="w-full bg-black/50 border border-red-500/40 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-red-200/50 outline-none focus:border-red-400"
              />
              {deleteError && <p className="text-[11px] text-red-200">{deleteError}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={deleting}
                  className="flex-1 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-xs disabled:opacity-50"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(false);
                    setDeleteConfirmText('');
                    setDeleteError('');
                  }}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
