import Link from 'next/link';
import { ListMusic } from 'lucide-react';
import { PlaylistSummary, playlistUrl } from '../lib/playlistCatalog';
import { catalogOnly } from '../lib/playbackSource';

export default function PlaylistRow({
  list,
  onSelect,
}: {
  list: PlaylistSummary;
  onSelect?: () => void;
}) {
  const isJamendo = list.id.startsWith('jamendo-');
  const isOriginal = list.id === 'night-signals';
  const hasPlayable =
    isJamendo ||
    isOriginal ||
    list.id === 'liked' ||
    Boolean(list.tracks?.some((track) => !catalogOnly(track)));
  const isCatalogOnlyCollection =
    list.id.startsWith('collection-') || list.id.startsWith('daily-mix-');

  const subtitle = isJamendo
    ? 'Playable · Jamendo'
    : isOriginal
      ? 'Playable · Wavelength Originals'
      : isCatalogOnlyCollection || (list.tracks && list.tracks.length > 0 && !hasPlayable)
        ? 'Catalog only'
        : 'Playlist';

  return (
    <Link href={playlistUrl(list.id)} onClick={onSelect} className="wl-list-row">
      <span className="wl-list-cover">
        <ListMusic size={20} />
        {list.coverArt && (
          <img
            loading="lazy"
            src={list.coverArt}
            alt=""
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
      </span>
      <span className="min-w-0">
        <strong className="block truncate">{list.title}</strong>
        <span className="text-xs text-spotify-subtext">
          {subtitle}
          {list.tracks && ' · ' + list.tracks.length + (list.tracks.length === 1 ? ' track' : ' tracks')}
        </span>
      </span>
    </Link>
  );
}
