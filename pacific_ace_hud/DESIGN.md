---
name: Pacific Ace HUD
colors:
  surface: '#121411'
  surface-dim: '#121411'
  surface-bright: '#383a36'
  surface-container-lowest: '#0d0f0c'
  surface-container-low: '#1a1c19'
  surface-container: '#1e201d'
  surface-container-high: '#292a27'
  surface-container-highest: '#333532'
  on-surface: '#e3e3de'
  on-surface-variant: '#ddc1ae'
  inverse-surface: '#e3e3de'
  inverse-on-surface: '#2f312e'
  outline: '#a48c7a'
  outline-variant: '#564334'
  surface-tint: '#ffb77d'
  primary: '#ffb77d'
  on-primary: '#4d2600'
  primary-container: '#ff8c00'
  on-primary-container: '#623200'
  inverse-primary: '#904d00'
  secondary: '#c3cc8c'
  on-secondary: '#2d3404'
  secondary-container: '#434b18'
  on-secondary-container: '#b1bb7c'
  tertiary: '#b2c6f7'
  on-tertiary: '#193058'
  tertiary-container: '#95aada'
  on-tertiary-container: '#293e67'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#ffdcc3'
  primary-fixed-dim: '#ffb77d'
  on-primary-fixed: '#2f1500'
  on-primary-fixed-variant: '#6e3900'
  secondary-fixed: '#dfe8a6'
  secondary-fixed-dim: '#c3cc8c'
  on-secondary-fixed: '#191e00'
  on-secondary-fixed-variant: '#434b18'
  tertiary-fixed: '#d8e2ff'
  tertiary-fixed-dim: '#b2c6f7'
  on-tertiary-fixed: '#001a42'
  on-tertiary-fixed-variant: '#314670'
  background: '#121411'
  on-background: '#e3e3de'
  surface-variant: '#333532'
typography:
  headline-lg:
    fontFamily: Hanken Grotesk
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Hanken Grotesk
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-lg:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
    letterSpacing: 0.1em
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  xs: 4px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 16px
  margin: 24px
---

## Brand & Style
The design system bridges the gap between mid-century military grit and a high-precision digital cockpit. It targets players who appreciate both the nostalgia of WWII aerial combat and the clarity of modern Material 3 interfaces. 

The visual style is **Corporate / Modern** with a **Tactile** edge. It utilizes the structured logic of Material Design—elevation, state layers, and clear hierarchy—but infuses it with the urgent, functional aesthetic of aviation instrumentation. The atmosphere is professional, mission-critical, and authoritative, evoking the sensation of looking through a state-of-the-art heads-up display (HUD) while maintaining the comfort of a consumer-grade mobile or desktop application.

## Colors
The palette is built on a "Dark Mode by Default" philosophy to reduce eye strain during long flight sessions. 

- **Primary (Safety Orange):** Used for critical actions, active states, and essential HUD indicators. It provides high-contrast visibility against the dark backgrounds.
- **Secondary (Military Olive):** Utilized for secondary UI elements, progress bars, and "all-clear" status indicators. It anchors the design in a martial aesthetic.
- **Tertiary (Deep Navy):** The core foundation for surfaces and containers. It provides more depth and "air" than a standard black, mimicking the twilight of the Pacific theater.
- **Neutral (Surface Off-White):** Used exclusively for high-readability text and icons to ensure maximum clarity.

## Typography
This design system employs a dual-font strategy. **Hanken Grotesk** is used for all standard UI elements, providing a modern, sharp, and highly legible experience that feels "engineered." 

For data-heavy HUD elements, coordinates, and telemetry, **JetBrains Mono** is utilized. The monospaced nature of this font ensures that fluctuating numbers (like speed or altitude) don't cause layout shifts, while reinforcing the high-tech military feel. Headlines are intentionally bold and tight to mimic the stenciled markings found on aircraft fuselages.

## Layout & Spacing
The layout follows a **Fluid Grid** system based on an 8px rhythm. This ensures that the interface feels structured and disciplined. 

- Use 24px margins for screen edges to provide "breathing room" in high-intensity scenes.
- Gutters are fixed at 16px to maintain clear separation between tactical data cards.
- Content containers should prioritize vertical stacking for mission briefings and horizontal alignment for equipment loadouts.
- Information density is high but organized through strict adherence to the 8px grid, preventing the UI from feeling cluttered during "dogfight" scenarios.

## Elevation & Depth
Elevation is communicated through **Tonal Layers** rather than heavy shadows. In this design system, surfaces are lifted by shifting the background color slightly lighter or by adding subtle 1px inner borders.

- **Level 0 (Base):** Deep Navy (#00122E).
- **Level 1 (Cards/Sidebar):** A slightly desaturated Navy with a 1px border of Military Olive at 20% opacity.
- **Level 2 (Modals/Pop-ups):** Uses a subtle shadow (4px blur, 10% opacity black) and an orange accent border on the top edge to signify focus.
- **Glassmorphism:** Apply a 12px backdrop blur to HUD overlays that sit directly over gameplay, using a 40% transparent Deep Navy fill to maintain readability without losing the sense of the world behind the UI.

## Shapes
The shape language follows the "Rounded" (Level 2) specification. This softens the aggressive military theme, making the app feel like a modern piece of software rather than a vintage terminal.

- Standard buttons and input fields use an **8px radius**.
- Larger containers, such as mission cards or profile summaries, use a **16px radius**.
- HUD elements that represent physical hardware (like the radar or altimeter) may use circular or pill shapes to distinguish them from standard informational UI.

## Components
Consistent styling across components ensures the player feels in control of a precision instrument.

- **Buttons:** Primary buttons are Safety Orange with Off-White text. Secondary buttons use an outlined style with Military Olive.
- **Chips:** Used for aircraft "Specs" (e.g., Speed, Armor). These use JetBrains Mono and a subtle Olive background.
- **Lists:** Mission logs use high-contrast dividers (Off-White at 10% opacity) with monospaced timestamps on the right.
- **Checkboxes/Radios:** Designed to look like mechanical toggles. When "On," they glow with a subtle Safety Orange outer shadow.
- **Input Fields:** Outlined style with 8px corners. The label should shift to the top border in JetBrains Mono when active.
- **Cards:** Mission or Hangar cards should feature a 1px Military Olive border and a "Pacific Ace" emblem watermark in the bottom-right corner at 5% opacity.
- **HUD Gauges:** Custom circular progress components for fuel and ammo, utilizing Safety Orange for "Low" states and Military Olive for "Optimal" states.