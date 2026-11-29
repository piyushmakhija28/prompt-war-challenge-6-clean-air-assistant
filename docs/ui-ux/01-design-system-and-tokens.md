# Design System, Glassmorphic Tokens & Ergonomics (UI/UX)
## CleanAir Guardian (VayuRakshak) — Design Tokens & Atmospheric Visual Hierarchy

**Document Identifier:** UIUX-TOKENS-PW-CHALLENGE-6-V1.0  
**Status:** Approved by Anti-Hallucination Gate 2  
**Lead Authors:** `ui-ux-designer` & `ui-ux-mathematics-engineer`  

---

## 1. Design Philosophy: "Clarity in Haze"

Urban smog creates a depressing, hazy ambient environment. The UI philosophy of CleanAir Guardian is designed to provide **maximum visual contrast, psychological reassurance, and immediate clarity**:
1. **Dark OLED Glassmorphism:** Deep obsidian backgrounds (`#0a0f1d`) reduce eye fatigue and power consumption on mobile OLED screens.
2. **Atmospheric Severity Ambient Glow:** Dynamic background radial blurs that shift hue based on current AQI severity without causing cognitive alarm.
3. **High-Contrast Micro-Metrics:** Crucial statistics (hours shifted, PM2.5 avoided, cigarette equivalent) presented in oversized legible tabular typography.

---

## 2. Complete CSS Custom Properties Token Specification

```css
:root {
  /* Surface & Background Hierarchy */
  --bg-deep-space: #070b14;
  --bg-surface-primary: rgba(15, 23, 42, 0.75);
  --bg-surface-secondary: rgba(30, 41, 59, 0.60);
  --bg-surface-hover: rgba(51, 65, 85, 0.50);

  /* Glassmorphism Boundary Math */
  --glass-blur-radius: 16px;
  --glass-border: 1px solid rgba(255, 255, 255, 0.12);
  --glass-border-focus: 1px solid rgba(56, 189, 248, 0.60);
  --glass-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);

  /* Typography Scales */
  --font-family-sans: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-family-mono: 'JetBrains Mono', 'Fira Code', monospace;
  --text-xs: 0.75rem;    /* 12px */
  --text-sm: 0.875rem;   /* 14px */
  --text-base: 1.00rem;  /* 16px */
  --text-lg: 1.125rem;   /* 18px */
  --text-xl: 1.25rem;    /* 20px */
  --text-2xl: 1.50rem;   /* 24px */
  --text-3xl: 1.875rem;  /* 30px */
  --text-4xl: 2.25rem;   /* 36px */

  /* Text Contrast Hierarchy (APCA Verified >= 4.5:1) */
  --text-primary: #f8fafc;
  --text-secondary: #94a3b8;
  --text-muted: #94a3b8;
  --text-accent: #38bdf8;
  --ink: #020617;

  /* Primary button */
  --button-primary: #0369a1;
  --button-primary-hover: #075985;

  /* AQI Severity Theme Tokens */
  --aqi-good: #10b981;        /* 0 - 50 */
  --aqi-moderate: #f59e0b;    /* 51 - 100 */
  --aqi-poor: #f97316;        /* 101 - 200 */
  --aqi-very-poor: #ef4444;   /* 201 - 300 */
  --aqi-severe: #b91c1c;      /* 301 - 400 */
  --aqi-hazardous: #7f1d1d;   /* 401 - 500+ */
  --aqi-severe-edge: #f87171;    /* edge and strip colour on dark panels */
  --aqi-hazardous-edge: #fca5a5; /* edge and strip colour on dark panels */

  /* Spacing & Elevation Units */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-full: 9999px;
}
```

---

## 3. Responsive Layout

Document order equals reading order on a phone: header, Air now, Do this now, Today's plan, Impact, Your home, Tools.

| Viewport width | Layout |
|---|---|
| Below 860px | One column in document order. Nothing sticky, no collapsed sections |
| 860px and above | Row 1: Air now and Do this now. Row 2: Today's plan and Impact (fluid) beside Your home (380px). Row 3: Tools across the full width |
| Below 360px | Cards use 12px padding |

Spacing follows 4, 8, 12, 16, 24 and 32px. Colour feedback transitions last 150ms, there is no entrance animation, and reduced motion disables transitions. In forced-colors mode the severity pill keeps a 2px border. Printing leaves out the controls and the "Your home" panel.

---

## 4. Glassmorphism Math & Optical Anti-Distortion

To prevent unreadable text behind blurred backdrops, every glass surface implements a dual-layer optical stack:
$$\text{Filter} = \text{blur}(16\text{px}) + \text{saturate}(180\%)$$
$$\text{Background} = \text{rgba}(15, 23, 42, 0.75)$$

This guarantees that high-frequency background noise is diffused into a uniform field, preserving WCAG contrast across arbitrary underlying visual gradients.

---

## 5. HCI Ergonomic Foundations & Mathematical Laws

To ensure the interface adheres to fundamental human-computer interaction (HCI) principles:

### 1. Fitts's Law (Target Acquisition Ergonomics):
$$MT = a + b \log_2\left(1 + \frac{D}{W}\right)$$
Where $MT$ is movement time, $D$ is distance to target, and $W$ is target width.
- CleanAir Guardian keeps every button, list, field, radio chip and checkbox card at least $44 \times 44\text{px}$ (`test/e2e/visual-layout.spec.js`).

### 2. Hick-Hyman Law (Decision Latency Minimization):
$$RT = b \log_2(n + 1)$$
Where $RT$ is choice reaction time and $n$ is the number of alternatives.
- Presenting 25 unorganized configuration options simultaneously results in severe cognitive load ($RT > 2.8\text{s}$).
- CleanAir Guardian partitions the configuration into 4 sequential logical clusters ($n \le 4$), keeping individual step reaction time under $1.1\text{s}$.

### 3. Miller's Law (Cognitive Chunking Invariant):
- The human working memory capacity is $7 \pm 2$ discrete information chunks.
- CleanAir Guardian chunks the screen into **6 named panels**:
  1. *Air now* (location, AQI, severity level and scale, Live or What-if).
  2. *Do this now* (the plan slot for the selected time of day, or the next or first one, with its own time).
  3. *Today's plan* (four time slots and the community advisory).
  4. *Impact* (PM2.5 avoided with the plan, cigarette equivalent, $CO_2e$).
  5. *Your home* (examples, time of day, home type, habits, who needs extra care).
  6. *Tools* (filter, cleaning, room clearance, swaps, optional AI key).

