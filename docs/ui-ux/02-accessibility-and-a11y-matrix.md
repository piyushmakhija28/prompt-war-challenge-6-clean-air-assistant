# Accessibility Specification & WCAG 2.1 AA Conformance Matrix
## CleanAir Guardian (VayuRakshak) — Inclusive Design & Assistive Tech Architecture

**Document Identifier:** UIUX-A11Y-PW-CHALLENGE-6-V1.0  
**Status:** Approved by Anti-Hallucination Gate 2  
**Lead Authors:** `accessibility-testing-engineer` & `ui-ux-mathematics-engineer`  

---

## 1. WCAG 2.1 Level AA Conformance Matrix

```
+---------------------------------------------------------------------------------------------------------+
|                                    WCAG 2.1 AA CONFORMANCE MATRIX                                       |
+------------------+-----------------------------+-----------+--------------------------------------------+
| WCAG Criterion   | Rule Definition             | Status    | Implementation Technique in CleanAir       |
+------------------+-----------------------------+-----------+--------------------------------------------+
| **1.1.1**        | Non-text Content            | PASS      | All icons paired with `aria-label` or      |
|                  |                             |           | visible text; decorative SVGs `aria-hidden`|
+------------------+-----------------------------+-----------+--------------------------------------------+
| **1.3.1**        | Info and Relationships      | PASS      | Strict HTML5 `<main>`, `<section>`,        |
|                  |                             |           | `<fieldset>`, `<legend>`, `<header>`.      |
+------------------+-----------------------------+-----------+--------------------------------------------+
| **1.4.1**        | Use of Color                | PASS      | AQI status never conveyed by color alone;  |
|                  |                             |           | always shows the number and level text.    |
+------------------+-----------------------------+-----------+--------------------------------------------+
| **1.4.3**        | Contrast (Minimum)          | PASS      | Contrast ratio $\ge 4.5:1$ for normal text;|
|                  |                             |           | $\ge 3:1$ for large headings / badges.     |
+------------------+-----------------------------+-----------+--------------------------------------------+
| **2.1.1**        | Keyboard Accessible         | PASS      | 100% interactive controls reachable via    |
|                  |                             |           | `Tab`, activatable via `Enter` / `Space`.  |
+------------------+-----------------------------+-----------+--------------------------------------------+
| **2.4.7**        | Focus Visible               | PASS      | High-visibility focus ring:                |
|                  |                             |           | `outline: 2px solid #38bdf8; outline-offset`|
+------------------+-----------------------------+-----------+--------------------------------------------+
| **4.1.2**        | Name, Role, Value           | PASS      | All form inputs have explicit `<label for>`|
|                  |                             |           | bindings and ARIA state attributes.        |
+------------------+-----------------------------+-----------+--------------------------------------------+
| **4.1.3**        | Status Messages             | PASS      | Dynamic calculations announced via         |
|                  |                             |           | `<div role="status" aria-live="polite">`.  |
+------------------+-----------------------------+-----------+--------------------------------------------+
```

---

## 2. Color Contrast Verification Table (WCAG)

$$C = \frac{L_1 + 0.05}{L_2 + 0.05} \ge 4.5$$

Ratios are calculated from the token colours. `test/e2e/visual-layout.spec.js` measures the rendered page in Chromium: pill text and on-screen text at 4.5:1 or more (3:1 for large text), and the pill border, panel edge, scale marker and scale segments at 3:1 or more, for all six levels.

| UI element | Foreground | Background | Ratio |
|---|---|---|---|
| Body text | #f8fafc | #070b14 | 18.8 : 1 |
| Secondary and muted text | #94a3b8 | #0f172a | 7.0 : 1 |
| Good pill | #020617 | #10b981 | 8.0 : 1 |
| Moderate pill | #020617 | #f59e0b | 9.4 : 1 |
| Poor pill | #020617 | #f97316 | 7.2 : 1 |
| Very poor pill | #020617 | #ef4444 | 5.4 : 1 |
| Severe pill | #ffffff | #b91c1c | 6.5 : 1 |
| Hazardous pill | #ffffff | #7f1d1d | 10.0 : 1 |
| Primary button | #ffffff | #0369a1 | 5.9 : 1 |
| Primary button, hover | #ffffff | #075985 | 7.6 : 1 |

The severe and hazardous fills are too dark to stand out on the panel, so their edge, pill border and strip use #f87171 and #fca5a5. The severity strip is `aria-hidden`; the pill carries the level as text.

---

## 3. ARIA Role & Live Region Architecture

To ensure screen reader users receive immediate auditory confirmation when a plan is computed:

```html
<!-- Live Announcement Region for Screen Readers -->
<div id="a11y-announcer" class="sr-only" role="status" aria-live="polite" aria-atomic="true">
  <!-- Dynamically injected: "Clean air plan generated. Current AQI 395, Severe. Morning Inversion Trap active. 142 micrograms of PM2.5 inhalation avoided today." -->
</div>
```

---

## 4. Keyboard Navigation Sequence

Focus follows document order:

1. Skip link
2. Air now: location, detect my location, Live / What-if, refresh or use live AQI, AQI number, AQI slider, data attribution link
3. Today's plan: copy advisory, advisory language, print
4. Your home: examples, time of day, home type, cooking, heating, commute, who needs extra care, recalculate, copy a link to these settings
5. Tools: filter tabs, room clearance fields, AI key field and buttons

---

## 5. Input Debounce & Assistive Speech Queue Throttle Architecture

During intense user interaction (e.g., rapidly dragging the AQI slider from 50 to 500):
1. **250ms Event Debounce:** Real-time calculation triggers are debounced by $250\text{ms}$ to prevent main-thread layout thrashing and computational waste.
2. **1,000ms Speech Queue Throttle:** Screen readers (NVDA, JAWS, VoiceOver) reading `aria-live` regions experience audio buffer overflow if updated multiple times per second. CleanAir Guardian throttles auditory status announcements to a maximum rate of 1 announcement per $1,000\text{ms}$:

```javascript
/**
 * Throttles live announcements to protect screen reader speech queues.
 */
let lastSpeechAnnouncement = 0;
const SPEECH_THROTTLE_MS = 1000;

export function announceToScreenReader(message) {
  const now = Date.now();
  if (now - lastSpeechAnnouncement < SPEECH_THROTTLE_MS) return;
  lastSpeechAnnouncement = now;

  const announcer = document.getElementById('a11y-announcer');
  if (announcer) {
    announcer.textContent = message;
  }
}
```

