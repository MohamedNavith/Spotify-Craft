# v3.0 release checklist

- [x] Fast-forward local main, fetch tags and merge stable README updates into upgrade/v3.0.
- [x] Verify that bulk and individual cache cleanup share an ownership check. A filesystem regression test covers external originals, parent traversal, managed downloads and repeated removal.
- [x] Run the existing Flutter suite (15 passed) and the new offline cleanup test separately (1 passed).
- [x] Run responsive Playwright checks against the deployed website. Home, Search, Library and Settings passed at 320, 393, 768, 1440 and 1920 pixels. Restore blocking browser setup and smoke-test steps for deployment.
- [ ] Complete playback recovery, gapless transitions, crossfade and restoration checks with real audio.
- [ ] Verify Android background playback, Bluetooth, notification controls and OEM camera-area behavior. ADB listed zero attached devices on December 5.
- [ ] Complete Home, Search, Library, player, queue, downloads, import, Verci and Lumn redesign and visual validation.
- [ ] Audit codec reporting, normalization, source permissions and offline interruption recovery.
- [ ] Measure startup, memory, CPU and rendering before and after changes.
- [ ] Complete backend, Electron and Android security and packaging review.
- [ ] Build and test final APK and EXE, verify signing and upgrade data retention, update release documentation and publish after release checks pass.

## Android camera-area playback

Wavelength publishes track metadata, artwork, playback state and transport actions through the Android media session. Android and the phone manufacturer determine where those controls appear during background playback. The optional in-app player setting affects only the Flutter screen.

Xiaomi documents automatic island presentation for media notifications on applicable HyperOS versions. Physical-device verification for Wavelength is pending. See the [HyperOS integration guide, section VI](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=2131) and [media notification requirements](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=2161).

## Android release signing

The mobile version is 3.0.0, build 10. Gradle reads the existing distribution keystore from the ignored file `mobile_flutter/android/key.properties` using `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. A relative store path resolves from the Android directory. Without this file, Gradle produces an unsigned release for validation. Before distribution, verify the signed APK with Android Build Tools, compare its signing certificate with the installed distribution and test an update that preserves the library.

### Reno8 T 5G verification

On December 5, 2026, the production-signed 3.0.0 build 10 was installed and launched on OPPO CPH2505 running Android 15 and ColorOS V15.0.0. The release APK passed Android v2 signature verification. Flutter analysis reported no issues and all 16 tests passed.

On the system launcher, Android reported Wavelength playing with track and artist metadata. A system pause command changed the session to paused at 32.9 seconds. The home-screen status area showed no Wavelength camera capsule during active playback. OPPO compatibility remains open. Bluetooth, lock-screen controls, gapless playback and crossfade also require further verification.

The installed v2.1.2 certificate differed from the new production certificate. Android rejected the in-place update. The device owner authorized removing 2.1.2 before installing this candidate. Users on earlier debug-signed builds should preserve their libraries before switching.

APK SHA-256: 7bcab894bc959dfe9bac6f925a4334ca41f0444ba60ce9360cdc08e9e061657c
