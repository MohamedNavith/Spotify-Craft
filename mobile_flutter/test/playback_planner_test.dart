import 'package:flutter_test/flutter_test.dart';
import 'package:wavelength_app/audio/playback_planner.dart';
import 'package:wavelength_app/core/models.dart';

void main() {
  group('PlaybackPlanner repeat & track completion', () {
    test('cycles repeat mode off -> all -> one -> off', () {
      expect(PlaybackPlanner.nextRepeatMode(RepeatModeSetting.off),
          RepeatModeSetting.all);
      expect(PlaybackPlanner.nextRepeatMode(RepeatModeSetting.all),
          RepeatModeSetting.one);
      expect(PlaybackPlanner.nextRepeatMode(RepeatModeSetting.one),
          RepeatModeSetting.off);
    });

    test('repeats current track when Repeat One is active unless sleep timer ends', () {
      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.one,
          sleepEndOfTrack: false,
          orderCursor: 0,
          queueLength: 5,
          autoplayRadio: true,
        ),
        CompletionAction.repeatCurrentTrack,
      );

      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.one,
          sleepEndOfTrack: true,
          orderCursor: 0,
          queueLength: 5,
          autoplayRadio: true,
        ),
        CompletionAction.stopForSleepTimer,
      );
    });

    test('advances to next track and wraps at end on Repeat All', () {
      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.off,
          sleepEndOfTrack: false,
          orderCursor: 0,
          queueLength: 3,
          autoplayRadio: false,
        ),
        CompletionAction.advanceToNextTrack,
      );

      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.all,
          sleepEndOfTrack: false,
          orderCursor: 2,
          queueLength: 3,
          autoplayRadio: false,
        ),
        CompletionAction.wrapToQueueStart,
      );

      // Single-track queue with Repeat All must wrap back to start.
      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.all,
          sleepEndOfTrack: false,
          orderCursor: 0,
          queueLength: 1,
          autoplayRadio: false,
        ),
        CompletionAction.wrapToQueueStart,
      );
    });

    test('uses autoplay radio or stops cleanly when Repeat Off reaches queue end', () {
      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.off,
          sleepEndOfTrack: false,
          orderCursor: 2,
          queueLength: 3,
          autoplayRadio: true,
        ),
        CompletionAction.startAutoplayRadio,
      );

      expect(
        PlaybackPlanner.resolveCompletionAction(
          repeatMode: RepeatModeSetting.off,
          sleepEndOfTrack: false,
          orderCursor: 2,
          queueLength: 3,
          autoplayRadio: false,
        ),
        CompletionAction.stopAtQueueEnd,
      );
    });
  });
}
