import 'dart:math' as math;
import 'dart:ui' show ImageFilter;
import 'package:material_ui/material_ui.dart';
import '../../audio/wavelength_audio_handler.dart';
import '../../core/models.dart';
import '../../core/palette_extractor.dart';
import '../../core/theme.dart';
import '../../state/app_providers.dart';
import '../widgets/artwork_image.dart';

enum NativeDesignMode { mixed, money, map, notifications }

/// Conversations (Clips 2 & 3):
/// iMessage-style synchronized lyric bubbles interspersed with rich OS cards:
/// - Music Live Activity card (artwork + 3-bar equalizer)
/// - Notes header card
/// - Maps Pin card
/// - GPS Live Route spline card
/// Plus optional Lockscreen wallpaper clock & floating side quick-control dock.
class VerciConversationsStage extends StatefulWidget {
  const VerciConversationsStage({
    super.key,
    required this.lines,
    required this.activeIdx,
    required this.posMs,
    required this.track,
    required this.handler,
    required this.palette,
    required this.effects,
    required this.timeStr,
    required this.dateStr,
  });

  final List<LyricLine> lines;
  final int activeIdx;
  final int posMs;
  final WavelengthTrack track;
  final WavelengthAudioHandler handler;
  final ExtractedPalette palette;
  final DisplayEffectsState effects;
  final String timeStr;
  final String dateStr;

  @override
  State<VerciConversationsStage> createState() => _VerciConversationsStageState();
}

class _VerciConversationsStageState extends State<VerciConversationsStage> {
  final ScrollController _scrollController = ScrollController();
  int _lastScrolled = -1;

  @override
  void didUpdateWidget(covariant VerciConversationsStage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeIdx != _lastScrolled) {
      _lastScrolled = widget.activeIdx;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || !_scrollController.hasClients) return;
        final maxScroll = _scrollController.position.maxScrollExtent;
        _scrollController.animateTo(
          maxScroll,
          duration: const Duration(milliseconds: 360),
          curve: Curves.easeOutCubic,
        );
      });
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  String _cardKindFor(String text, int idx) {
    final lower = text.toLowerCase();
    if (RegExp(r'\b(road|drive|ride|pch|street|mile|map|holding|tight|rio|copacabana|home|way|city|marina)\b')
        .hasMatch(lower)) {
      return idx % 2 == 0 ? 'route-card' : 'map-pin-card';
    }
    if (RegExp(r'\b(love|music|song|crazy|sing|dance|kiss|heart|baby|talking)\b')
            .hasMatch(lower) ||
        idx % 9 == 4) {
      return 'music-live-card';
    }
    if (RegExp(r'\b(swear|said|true|remember|note|wrote|talk|told|promise)\b')
            .hasMatch(lower) ||
        idx % 11 == 2) {
      return 'notes-card';
    }
    return idx.isOdd ? 'outgoing-blue' : 'incoming-dark';
  }

  @override
  Widget build(BuildContext context) {
    final visibleStart = math.max(0, widget.activeIdx - 5);
    final visibleLines = widget.lines.sublist(visibleStart, widget.activeIdx + 1);
    final lockscreen = widget.effects.verciLockscreenOverlay;

    return Stack(
      fit: StackFit.expand,
      children: [
        if (lockscreen && widget.track.artworkUrl.isNotEmpty) ...[
          Positioned.fill(
            child: Opacity(
              opacity: 0.34,
              child: WavelengthArtwork(
                imageUrl: widget.track.artworkUrl,
                size: 400,
                borderRadius: 0,
              ),
            ),
          ),
          Positioned.fill(
            child: Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Colors.black.withValues(alpha: 0.58),
                    Colors.black.withValues(alpha: 0.35),
                    Colors.black.withValues(alpha: 0.88),
                  ],
                ),
              ),
            ),
          ),
        ],
        Column(
          children: [
            if (lockscreen)
              Padding(
                padding: const EdgeInsets.only(top: 10, bottom: 6),
                child: Column(
                  children: [
                    Text(
                      widget.dateStr,
                      style: const TextStyle(
                        color: Colors.white70,
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Text(
                      widget.timeStr,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.9),
                        fontSize: 54,
                        height: 1.0,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -1.8,
                      ),
                    ),
                  ],
                ),
              ),
            Expanded(
              child: ListView.builder(
                controller: _scrollController,
                padding: EdgeInsets.fromLTRB(
                  lockscreen ? 74 : 18,
                  10,
                  18,
                  20,
                ),
                itemCount: visibleLines.length,
                itemBuilder: (context, localIdx) {
                  final absIdx = visibleStart + localIdx;
                  final line = visibleLines[localIdx];
                  final isCurrent = absIdx == widget.activeIdx;
                  final kind = _cardKindFor(line.text, absIdx);
                  final scale = widget.effects.verciTextScale;

                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 5),
                    child: GestureDetector(
                      onTap: () =>
                          widget.handler.seek(Duration(milliseconds: line.timeMs)),
                      child: AnimatedOpacity(
                        duration: const Duration(milliseconds: 280),
                        opacity: isCurrent ? 1.0 : 0.62,
                        child: _buildBubbleOrCard(kind, line.text, isCurrent, scale),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
        if (lockscreen)
          Positioned(
            left: 12,
            bottom: 18,
            child: _FloatingSideQuickDock(
              handler: widget.handler,
              outputLabel: widget.handler.outputDevice.routeLabel,
            ),
          ),
      ],
    );
  }

  Widget _buildBubbleOrCard(
    String kind,
    String text,
    bool isCurrent,
    double scale,
  ) {
    switch (kind) {
      case 'music-live-card':
        return Container(
          constraints: const BoxConstraints(maxWidth: 320),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF450D1C), Color(0xFF18080E), Color(0xFF0A0A0D)],
            ),
            border: Border.all(
              color: isCurrent
                  ? Colors.white.withValues(alpha: 0.28)
                  : Colors.white.withValues(alpha: 0.12),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  WavelengthArtwork(
                    imageUrl: widget.track.artworkUrl,
                    size: 38,
                    borderRadius: 9,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.track.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          widget.track.artist,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white60,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const _MiniEqBars(),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                text,
                style: TextStyle(
                  color: Colors.white,
                  fontSize: (isCurrent ? 18 : 15) * scale,
                  fontWeight: FontWeight.w700,
                  height: 1.25,
                ),
              ),
            ],
          ),
        );
      case 'notes-card':
        return Container(
          constraints: const BoxConstraints(maxWidth: 310),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            color: const Color(0xFF17181E),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xFFF5B700), Color(0xFFD97706)],
                  ),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.note_alt_rounded, size: 14, color: Colors.white),
                    SizedBox(width: 6),
                    Text(
                      'Wavelength Notes',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Text(
                  text,
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: (isCurrent ? 18 : 15) * scale,
                    fontWeight: FontWeight.w600,
                    height: 1.3,
                  ),
                ),
              ),
            ],
          ),
        );
      case 'map-pin-card':
        return Container(
          constraints: const BoxConstraints(maxWidth: 320),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            color: const Color(0xFF141820),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Row(
                      children: [
                        const Icon(Icons.place_rounded,
                            size: 16, color: WavelengthColors.appleBlue),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            widget.track.album.isNotEmpty
                                ? widget.track.album
                                : 'Pinned Stop',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Colors.white60,
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'Maps',
                      style: TextStyle(
                        color: Colors.white70,
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                text,
                style: TextStyle(
                  color: Colors.white,
                  fontSize: (isCurrent ? 17.5 : 15) * scale,
                  fontWeight: FontWeight.w700,
                  height: 1.28,
                ),
              ),
            ],
          ),
        );
      case 'route-card':
        return Container(
          constraints: const BoxConstraints(maxWidth: 325),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            color: const Color(0xFF0E1117),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.circle,
                      size: 8, color: WavelengthColors.emerald),
                  const SizedBox(width: 6),
                  const Text(
                    '1.2 mi · Live Route',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      widget.track.artist,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.right,
                      style: const TextStyle(color: Colors.white38, fontSize: 10.5),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: 36,
                width: double.infinity,
                child: CustomPaint(painter: _LiveRouteSplinePainter()),
              ),
              const SizedBox(height: 6),
              Text(
                text,
                style: TextStyle(
                  color: Colors.white,
                  fontSize: (isCurrent ? 17 : 14.5) * scale,
                  fontWeight: FontWeight.w700,
                  height: 1.25,
                ),
              ),
            ],
          ),
        );
      case 'outgoing-blue':
        return Align(
          alignment: Alignment.centerRight,
          child: Container(
            constraints: const BoxConstraints(maxWidth: 300),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
            decoration: const BoxDecoration(
              color: WavelengthColors.appleBlue,
              borderRadius: BorderRadius.only(
                topLeft: Radius.circular(20),
                topRight: Radius.circular(20),
                bottomLeft: Radius.circular(20),
                bottomRight: Radius.circular(6),
              ),
            ),
            child: Text(
              text,
              style: TextStyle(
                color: Colors.white,
                fontSize: (isCurrent ? 17.5 : 15) * scale,
                fontWeight: FontWeight.w600,
                height: 1.28,
              ),
            ),
          ),
        );
      default:
        return Align(
          alignment: Alignment.centerLeft,
          child: Container(
            constraints: const BoxConstraints(maxWidth: 300),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
            decoration: BoxDecoration(
              color: const Color(0xFF202229).withValues(alpha: 0.92),
              borderRadius: const BorderRadius.only(
                topLeft: Radius.circular(20),
                topRight: Radius.circular(20),
                bottomLeft: Radius.circular(6),
                bottomRight: Radius.circular(20),
              ),
              border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
            ),
            child: Text(
              text,
              style: TextStyle(
                color: Colors.white,
                fontSize: (isCurrent ? 17.5 : 15) * scale,
                fontWeight: FontWeight.w600,
                height: 1.28,
              ),
            ),
          ),
        );
    }
  }
}

class _FloatingSideQuickDock extends StatelessWidget {
  const _FloatingSideQuickDock({
    required this.handler,
    required this.outputLabel,
  });

  final WavelengthAudioHandler handler;
  final String outputLabel;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(24),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          decoration: BoxDecoration(
            color: const Color(0xFF14161D).withValues(alpha: 0.85),
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _dockBtn(
                Icons.shuffle_rounded,
                handler.shuffleEnabled ? WavelengthColors.emerald : Colors.white54,
                handler.toggleShuffle,
              ),
              _dockBtn(
                handler.repeatMode == RepeatModeSetting.one
                    ? Icons.repeat_one_rounded
                    : Icons.repeat_rounded,
                handler.repeatMode != RepeatModeSetting.off
                    ? WavelengthColors.emerald
                    : Colors.white54,
                handler.cycleRepeatMode,
              ),
              _dockBtn(Icons.skip_previous_rounded, Colors.white, handler.skipToPrevious),
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: () => handler.isPlaying ? handler.pause() : handler.play(),
                  child: Container(
                    width: 34,
                    height: 34,
                    decoration: const BoxDecoration(
                      color: Colors.white,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      handler.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded,
                      color: Colors.black,
                      size: 20,
                    ),
                  ),
                ),
              ),
              _dockBtn(Icons.skip_next_rounded, Colors.white, handler.skipToNext),
              const SizedBox(height: 4),
              const Icon(Icons.headphones_rounded, size: 15, color: Colors.white70),
              SizedBox(
                width: 44,
                child: Text(
                  outputLabel,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white54, fontSize: 8.5),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _dockBtn(IconData icon, Color color, VoidCallback onTap) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 4),
        child: Icon(icon, size: 17, color: color),
      ),
    );
  }
}

/// Native Design Studio Suite (Clip 1):
/// Isolated centered OS choreography card advancing one card per lyric beat.
class VerciNativeDesignStage extends StatelessWidget {
  const VerciNativeDesignStage({
    super.key,
    required this.line,
    required this.activeIdx,
    required this.posMs,
    required this.track,
    required this.mode,
    required this.effects,
  });

  final LyricLine line;
  final int activeIdx;
  final int posMs;
  final WavelengthTrack track;
  final NativeDesignMode mode;
  final DisplayEffectsState effects;

  String _pickCardType() {
    switch (mode) {
      case NativeDesignMode.money:
        return activeIdx.isEven ? 'wallet-pay' : 'cash-pill';
      case NativeDesignMode.map:
        return activeIdx.isEven ? 'map-route' : 'wallet-pin';
      case NativeDesignMode.notifications:
        final opts = ['emerald-heart', 'imessage-blue', 'pastel-mesh'];
        return opts[activeIdx % opts.length];
      case NativeDesignMode.mixed:
        const seq = [
          'emerald-heart',
          'wallet-pay',
          'imessage-blue',
          'cash-pill',
          'pastel-mesh',
          'map-route',
        ];
        return seq[activeIdx % seq.length];
    }
  }

  @override
  Widget build(BuildContext context) {
    final cardType = _pickCardType();
    final elapsedInLine = math.max(0, posMs - line.timeMs);
    final settled = elapsedInLine > 950;
    final scale = effects.verciTextScale;

    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 22),
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 280),
          transitionBuilder: (child, anim) => ScaleTransition(
            scale: Tween<double>(begin: 0.94, end: 1.0).animate(anim),
            child: FadeTransition(opacity: anim, child: child),
          ),
          child: KeyedSubtree(
            key: ValueKey('${cardType}_${line.timeMs}_${line.text}'),
            child: _buildCard(cardType, settled, scale),
          ),
        ),
      ),
    );
  }

  Widget _buildCard(String cardType, bool settled, double scale) {
    switch (cardType) {
      case 'emerald-heart':
        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(
              colors: [Color(0xFF0A4D3C), Color(0xFF0D7A58)],
            ),
            border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.favorite_rounded, color: Colors.white, size: 22),
              const SizedBox(width: 12),
              Flexible(
                child: Text(
                  line.text,
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 21 * scale,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        );
      case 'wallet-pay':
      case 'wallet-pin':
        return Container(
          width: double.infinity,
          constraints: const BoxConstraints(maxWidth: 340),
          decoration: BoxDecoration(
            color: const Color(0xFF14151B),
            borderRadius: BorderRadius.circular(26),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 11),
                decoration: BoxDecoration(
                  color: const Color(0xFF1D1F28),
                  border: Border(
                    bottom: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          const Icon(Icons.place_rounded,
                              size: 15, color: Color(0xFF60A5FA)),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              cardType == 'wallet-pin'
                                  ? 'Pinned Location'
                                  : 'Marina Bay, Singapore',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: Colors.white70,
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    const Text(
                      'Wallet Pay',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Pay ${track.artist}',
                            style: const TextStyle(
                              color: Colors.white54,
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            line.text,
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 22 * scale,
                              fontWeight: FontWeight.w800,
                              height: 1.2,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 12),
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 260),
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: settled
                            ? WavelengthColors.emerald
                            : WavelengthColors.appleBlue,
                      ),
                      child: Icon(
                        settled ? Icons.check_rounded : Icons.arrow_forward_rounded,
                        color: settled ? Colors.black : Colors.white,
                        size: 22,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      case 'cash-pill':
        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
          decoration: BoxDecoration(
            color: const Color(0xFF181920),
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: WavelengthColors.emerald,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Text(
                  'Cash',
                  style: TextStyle(
                    color: Colors.black,
                    fontSize: 11,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Flexible(
                child: Text(
                  line.text,
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 22 * scale,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
        );
      case 'pastel-mesh':
        return Container(
          constraints: const BoxConstraints(maxWidth: 330),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFC4B5FD), Color(0xFFFBCFE8), Color(0xFFFDE68A)],
            ),
          ),
          child: Text(
            line.text,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: const Color(0xFF111827),
              fontSize: 21 * scale,
              fontWeight: FontWeight.w800,
              height: 1.25,
            ),
          ),
        );
      case 'map-route':
        return Container(
          constraints: const BoxConstraints(maxWidth: 340),
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: const Color(0xFF10131A),
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Row(
                children: [
                  Icon(Icons.circle, size: 9, color: WavelengthColors.emerald),
                  SizedBox(width: 6),
                  Text(
                    '1.2 mi · Live Route',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              SizedBox(
                height: 44,
                width: double.infinity,
                child: CustomPaint(painter: _LiveRouteSplinePainter()),
              ),
              const SizedBox(height: 10),
              Text(
                line.text,
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 20 * scale,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        );
      default:
        return Container(
          constraints: const BoxConstraints(maxWidth: 320),
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
          decoration: const BoxDecoration(
            color: WavelengthColors.appleBlue,
            borderRadius: BorderRadius.only(
              topLeft: Radius.circular(24),
              topRight: Radius.circular(24),
              bottomLeft: Radius.circular(24),
              bottomRight: Radius.circular(6),
            ),
          ),
          child: Text(
            line.text,
            style: TextStyle(
              color: Colors.white,
              fontSize: 21 * scale,
              fontWeight: FontWeight.w700,
            ),
          ),
        );
    }
  }
}

class _LiveRouteSplinePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final bgPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.08)
      ..strokeWidth = 1.0;
    canvas.drawLine(
      Offset(0, size.height * 0.5),
      Offset(size.width, size.height * 0.5),
      bgPaint,
    );

    final path = Path()
      ..moveTo(8, size.height * 0.78)
      ..cubicTo(
        size.width * 0.3,
        size.height * 0.12,
        size.width * 0.65,
        size.height * 0.88,
        size.width - 10,
        size.height * 0.24,
      );

    final stroke = Paint()
      ..color = WavelengthColors.emerald
      ..strokeWidth = 3.2
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawPath(path, stroke);

    canvas.drawCircle(
      Offset(8, size.height * 0.78),
      4.5,
      Paint()..color = Colors.white,
    );
    canvas.drawCircle(
      Offset(size.width - 10, size.height * 0.24),
      5.0,
      Paint()..color = WavelengthColors.emerald,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _MiniEqBars extends StatelessWidget {
  const _MiniEqBars();

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        _bar(9),
        const SizedBox(width: 2.5),
        _bar(15),
        const SizedBox(width: 2.5),
        _bar(11),
      ],
    );
  }

  Widget _bar(double h) => Container(
        width: 3,
        height: h,
        decoration: BoxDecoration(
          color: const Color(0xFFFF6B81),
          borderRadius: BorderRadius.circular(2),
        ),
      );
}
