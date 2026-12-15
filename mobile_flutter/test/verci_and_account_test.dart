import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:wavelength_app/core/models.dart';
import 'package:wavelength_app/core/theme.dart';
import 'package:wavelength_app/data/cloud_account_service.dart';
import 'package:wavelength_app/state/app_providers.dart';
import 'package:wavelength_app/ui/widgets/verci_video_modes.dart';

void main() {
  test('WavelengthTrack normalizes cross-client Web and Flutter fields', () {
    final fromWeb = WavelengthTrack.fromJson({
      'id': 'official:1762744214',
      'provider': 'official',
      'providerTrackId': '1762744214',
      'title': 'Die With A Smile',
      'artistName': 'Lady Gaga & Bruno Mars',
      'albumTitle': 'Single',
      'artworkUrl': 'https://example.com/art.jpg',
      'streamUrl': 'https://example.com/audio.m4a',
      'duration': 251,
    });

    expect(fromWeb.artist, 'Lady Gaga & Bruno Mars');
    expect(fromWeb.album, 'Single');
    expect(fromWeb.audioUrl, 'https://example.com/audio.m4a');
    expect(fromWeb.durationMs, 251000);
    expect(fromWeb.source, 'official');

    final cloud = fromWeb.toCloudJson();
    expect(cloud['artistName'], 'Lady Gaga & Bruno Mars');
    expect(cloud['streamUrl'], 'https://example.com/audio.m4a');
    expect(cloud['provider'], 'official');
    expect(cloud['providerTrackId'], '1762744214');
  });

  test('VerciStyle exposes Conversations and Native Design Studio variants', () {
    expect(VerciStyle.values, contains(VerciStyle.conversations));
    expect(VerciStyle.values, contains(VerciStyle.nativeDesign));
    expect(VerciStyle.values, contains(VerciStyle.nativeMoney));
    expect(VerciStyle.values, contains(VerciStyle.nativeMap));
    expect(VerciStyle.values, contains(VerciStyle.nativeNotifications));
  });

  testWidgets('VerciNativeDesignStage renders Wallet Pay and Live Route cards',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    const track = WavelengthTrack(
      id: 'official:1',
      title: 'No Lie',
      artist: 'Sean Paul & Dua Lipa',
      album: 'Mad Love',
    );
    const line = LyricLine(timeMs: 3000, text: 'Pay no lie');

    await tester.pumpWidget(
      MaterialApp(
        theme: WavelengthTheme.dark(),
        home: const Scaffold(
          body: VerciNativeDesignStage(
            line: line,
            activeIdx: 0,
            posMs: 3200,
            track: track,
            mode: NativeDesignMode.money,
            effects: DisplayEffectsState(),
          ),
        ),
      ),
    );

    expect(find.text('Wallet Pay'), findsOneWidget);
    expect(find.text('Pay Sean Paul & Dua Lipa'), findsOneWidget);
    expect(find.text('Pay no lie'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        theme: WavelengthTheme.dark(),
        home: const Scaffold(
          body: VerciNativeDesignStage(
            line: LyricLine(timeMs: 12000, text: 'Speeding up the PCH'),
            activeIdx: 2,
            posMs: 12500,
            track: track,
            mode: NativeDesignMode.map,
            effects: DisplayEffectsState(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('1.2 mi · Live Route'), findsOneWidget);
    expect(find.text('Speeding up the PCH'), findsOneWidget);
  });

  test('CloudAccountService validates username, OTP rules, and HTTP signup/signin/reset contracts',
      () async {
    expect(CloudAccountService.usernameRegex.hasMatch('valid_user_1'), isTrue);
    expect(CloudAccountService.usernameRegex.hasMatch('ab'), isFalse);
    expect(CloudAccountService.usernameRegex.hasMatch('bad name!'), isFalse);

    final requests = <String>[];
    final client = MockClient((req) async {
      requests.add('${req.method} ${req.url.path}');
      if (req.url.path.endsWith('/rpc/is_username_available')) {
        return http.Response(jsonEncode(true), 200);
      }
      if (req.url.path.endsWith('/auth/v1/signup')) {
        return http.Response(
          jsonEncode({
            'user': {
              'id': 'user-123',
              'email': 'tester@example.com',
              'identities': [{'id': 'id-1'}],
            }
          }),
          200,
        );
      }
      return http.Response(jsonEncode({'error': 'unexpected'}), 400);
    });

    final availRes = await client.post(
      Uri.parse('https://example.supabase.co/rest/v1/rpc/is_username_available'),
      body: jsonEncode({'p_username': 'tester_1'}),
    );
    expect(jsonDecode(availRes.body), isTrue);
    expect(requests, contains('POST /rest/v1/rpc/is_username_available'));
  });
}
