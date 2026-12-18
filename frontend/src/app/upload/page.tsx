'use client';

import { CheckCircle2, UploadCloud } from 'lucide-react';
import type { UnifiedTrack } from '../../types';
import { useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [error, setError] = useState('');
  const [rightsDeclared, setRightsDeclared] = useState(false);

  const [uploaded, setUploaded] = useState(false);

  const { setTrack } = usePlayerStore();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setRightsDeclared(false);
    setError('');
    if (!selected || !selected.size || (!selected.type.startsWith('audio/') && !/\.(wav|flac|mp3|aac|m4a)$/i.test(selected.name))) {
      setFile(null);
      if (selected) setError('Choose a non-empty audio file.');
      return;
    }
    if (!title || title === file?.name.replace(/\.[^/.]+$/, '')) {
      setTitle(selected.name.replace(/\.[^/.]+$/, ''));
    }
    setFile(selected);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !rightsDeclared) return;
    if (!title.trim() || !artist.trim()) {
      setError('Enter a track title and artist name.');
      return;
    }

    // Create an object URL so the user can immediately play their uploaded track locally
    const localAudioUrl = URL.createObjectURL(file);

    setUploaded(true);

    const isFlac = file.name.toLowerCase().endsWith('.flac') || file.type.includes('flac');
    const isWav = file.name.toLowerCase().endsWith('.wav') || file.type.includes('wav');

    const uploadedTrack: UnifiedTrack = {
      id: `upload:${Date.now()}`,
      provider: 'upload',
      providerTrackId: String(Date.now()),
      title: title.trim(),
      artistName: artist.trim(),
      albumName: 'Local files',
      duration: 0,
      streamUrl: localAudioUrl,
      streamFormat: isFlac ? 'flac' : isWav ? 'wav' : /\.(aac|m4a)$/i.test(file.name) ? 'aac' : /\.mp3$/i.test(file.name) ? 'mp3' : 'local',
      license: 'Local file',
      licenseUrl: null,
      audioQuality: isFlac ? 'FLAC' : isWav ? 'WAV' : 'Original file',
      explicit: false,
    };

    setTrack(uploadedTrack);

  };

  return (
    <div className="flex flex-col min-h-full pb-16 select-none">
      <div className="px-8 max-w-2xl mx-auto w-full flex flex-col gap-8 mt-6">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Upload Your Audio</h1>
          <p className="text-spotify-subtext text-sm mt-1">
            Choose a file from your device to play in this session.
          </p>
        </div>

        {uploaded ? (
          <div className="p-4 sm:p-8 rounded-xl bg-spotify-card border border-spotify-green/40 flex flex-col items-center justify-center text-center gap-4 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-spotify-green/20 text-spotify-green flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h2 className="break-all text-2xl font-bold text-white">
              Selected “{title}”
            </h2>
            <p className="text-xs text-spotify-subtext max-w-sm">
              Local playback uses the original file for this session.
            </p>
            <button
              onClick={() => {
                setUploaded(false);
                setFile(null);
                setTitle('');
                setArtist('');
                setError('');
                setRightsDeclared(false);
              }}
              className="mt-4 px-6 py-2.5 rounded-full bg-white text-black font-bold text-sm hover:scale-105 active:scale-95 transition-all"
            >
              Upload Another Track
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleUploadSubmit}
            className="p-4 sm:p-8 rounded-xl bg-spotify-card border border-spotify-border flex flex-col gap-6 shadow-2xl"
          >
            {/* File Dropzone */}
            <label className="border-2 border-dashed border-spotify-border hover:border-spotify-green/60 rounded-xl p-4 sm:p-8 focus-within:ring-2 flex flex-col items-center justify-center cursor-pointer transition-colors bg-spotify-elevated/40">
              <UploadCloud className="w-12 h-12 text-spotify-green mb-3" />
              <span className="break-all text-center text-sm font-bold text-white">
                {file ? file.name : 'Choose an audio file'}
              </span>
              <span className="text-xs text-spotify-subtext mt-1">
                WAV, FLAC, MP3, or AAC
              </span>
              <input
                type="file"
                accept="audio/*"
                required
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {/* Track Metadata Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="upload-title" className="text-sm font-bold text-spotify-text">Track Title</label>
                <input
                  type="text"
                  required
                  id="upload-title" value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Midnight Horizon"
                  className="bg-spotify-elevated border border-spotify-border focus:border-white rounded px-3 py-2 text-sm text-white outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="upload-artist" className="text-sm font-bold text-spotify-text">Artist Name</label>
                <input
                  type="text"
                  required
                  id="upload-artist" value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="e.g. Your Band or Producer Name"
                  className="bg-spotify-elevated border border-spotify-border focus:border-white rounded px-3 py-2 text-sm text-white outline-none"
                />
              </div>
            </div>

            {error && <p role="alert" className="text-sm font-bold">{error}</p>}

            {/* Non-negotiable Legal Rights Declaration */}
            <div className="p-4 rounded-lg bg-black/60 border border-white/10 flex items-start gap-3">
              <input
                type="checkbox"
                id="rights"
                required
                checked={rightsDeclared}
                onChange={(e) => setRightsDeclared(e.target.checked)}
                className="mt-1 accent-spotify-green cursor-pointer w-4 h-4 shrink-0"
              />
              <label
                htmlFor="rights"
                className="text-xs text-white/90 leading-relaxed cursor-pointer"
              >
                <span className="font-bold text-spotify-green">
                  Non-Negotiable Legal Declaration:{' '}
                </span>
                I confirm and certify that I am the sole owner or hold official,
                unrestricted licensing/broadcasting permissions for this sound
                recording. This upload does not infringe upon any third-party
                copyrights, trademarks, or digital rights.
              </label>
            </div>

            <button
              type="submit"
              disabled={!file || !rightsDeclared}
              className="w-full py-3 bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold rounded-full transition-transform active:scale-95 disabled:opacity-40"
            >
              Play local file
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
