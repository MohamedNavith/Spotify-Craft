'use client';
import AppUpdateChecker from './AppUpdateChecker';
import AudioEngine from './AudioEngine';
import BackButtonManager from './BackButtonManager';
import CreateSheetModal from './CreateSheetModal';
import { DiscordBotModal } from './DiscordBotModal';
import DynamicIsland from './DynamicIsland';
import MobileBottomNav from './MobileBottomNav';
import NowPlayingPanel from './NowPlayingPanel';
import PlayerBar from './PlayerBar';
import ShareModal from './ShareModal';
import Sidebar from './Sidebar';
import SleepTimerModal from './SleepTimerModal';
import StreamingQualityModal from './StreamingQualityModal';
import TopBar from './TopBar';
import VerciExperience from './VerciExperience';

export default function PlayerShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main-content" className="wl-skip">
        Skip to content
      </a>

      <TopBar />

      <div className="relative flex-1 flex overflow-hidden min-h-0 px-2 pb-2 gap-2">
        <Sidebar />

        <main
          id="main-content"
          tabIndex={-1}
          className="wl-main wl-workspace wl-scroll min-w-0 flex-1 overflow-y-auto flex flex-col relative"
        >
          {children}
        </main>

        <NowPlayingPanel />
      </div>

      <PlayerBar />

      <MobileBottomNav />

      <VerciExperience />

      <DynamicIsland />

      <ShareModal />

      <SleepTimerModal />

      <DiscordBotModal />

      <StreamingQualityModal />

      <CreateSheetModal />

      <BackButtonManager />

      <AudioEngine />

      <AppUpdateChecker />
    </>
  );
}
