import '../core/models.dart';

/// Action to take when the active track finishes playback.
enum CompletionAction {
  stopForSleepTimer,
  repeatCurrentTrack,
  advanceToNextTrack,
  wrapToQueueStart,
  startAutoplayRadio,
  stopAtQueueEnd,
}

/// Pure, testable transition rules for track completion and repeat cycling.
abstract final class PlaybackPlanner {
  static RepeatModeSetting nextRepeatMode(RepeatModeSetting current) {
    final nextIdx = (current.index + 1) % RepeatModeSetting.values.length;
    return RepeatModeSetting.values[nextIdx];
  }

  static String repeatModeLabel(RepeatModeSetting mode) {
    return switch (mode) {
      RepeatModeSetting.off => 'Off',
      RepeatModeSetting.all => 'Repeat All',
      RepeatModeSetting.one => 'Repeat One',
    };
  }

  /// Determines what the audio engine should do when the current track ends.
  static CompletionAction resolveCompletionAction({
    required RepeatModeSetting repeatMode,
    required bool sleepEndOfTrack,
    required int orderCursor,
    required int queueLength,
    required bool autoplayRadio,
  }) {
    if (sleepEndOfTrack) {
      return CompletionAction.stopForSleepTimer;
    }
    if (repeatMode == RepeatModeSetting.one) {
      return CompletionAction.repeatCurrentTrack;
    }
    if (queueLength <= 0) {
      return CompletionAction.stopAtQueueEnd;
    }
    if (orderCursor + 1 < queueLength) {
      return CompletionAction.advanceToNextTrack;
    }
    if (repeatMode == RepeatModeSetting.all) {
      return CompletionAction.wrapToQueueStart;
    }
    if (autoplayRadio) {
      return CompletionAction.startAutoplayRadio;
    }
    return CompletionAction.stopAtQueueEnd;
  }
}
