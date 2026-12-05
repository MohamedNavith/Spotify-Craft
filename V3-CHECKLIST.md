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
