# Accessibility review

**Partially Verified.** Chromium ran axe-core with WCAG 2.0 and 2.1 A/AA tags on login, signup, playlist, queue, home, library, search and settings. The updated scan reported zero findings on those eight states. The earlier run caught four mismatches in track buttons. Each now derives its accessible name from the text plus a screen-reader action. CI rejects critical and serious issues. Lighthouse separately scores the logged-out mobile entry.

Keyboard tests exercise focus, password visibility, Escape, nested dialogs and search shortcuts. Touch tests include navigation, queue control and back-stack behavior. Viewport checks inspect horizontal bounds and selected controls. Player tests hit-test footer controls. The stress check combines 150% root font size with CSS zoom 1.25. This does not simulate every browser zoom or assistive device.

## Owner verification

- At 200% browser zoom, then 320 CSS pixels, complete login, recovery and playback with keyboard only. Check label/error announcements, tab order, focus visibility and return after every dialog.
- In VoiceOver/Safari and NVDA/Chrome, check song, artist, button state, progress, disabled controls, OTP errors, queue moves and back. Avoid progress announcements on every second.
- Check contrast under light, dark and artwork themes, high contrast, dynamic type, virtual keyboard, reduced motion, orientation and screen cutouts. Inspect long Tamil and Hindi titles. Log route, settings, expected and actual result, severity and a sanitized capture.
- Hold for inaccessible core actions. Automated scans do not certify WCAG conformance.
