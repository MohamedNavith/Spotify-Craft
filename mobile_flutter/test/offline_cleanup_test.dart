import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:wavelength_app/data/offline_service.dart';

void main() {
  test('offline cleanup preserves original files outside its cache', () async {
    final sandbox = await Directory.systemTemp.createTemp('wl-cache-test-');
    addTearDown(() => sandbox.delete(recursive: true));
    final cache = await Directory('${sandbox.path}/cache').create();
    final original = await File('${sandbox.path}/original.wav').create();
    final cached = await File('${cache.path}/download.wav').create();
    await deleteManagedDownload(cache, original);
    await deleteManagedDownload(cache, File('${cache.path}/../original.wav'));
    await deleteManagedDownload(cache, cached);
    await deleteManagedDownload(cache, cached);
    expect(await original.exists(), isTrue);
    expect(await cached.exists(), isFalse);
  });
}
