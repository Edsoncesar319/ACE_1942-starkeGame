---
name: Pacific Ace
colors:
  surface: '#001232'
  surface-dim: '#001232'
  surface-bright: '#223862'
  surface-container-lowest: '#000d28'
  surface-container-low: '#001a42'
  surface-container: '#031e47'
  surface-container-high: '#112952'
  surface-container-highest: '#1e345d'
  on-surface: '#d8e2ff'
  on-surface-variant: '#c8c7b8'
  inverse-surface: '#d8e2ff'
  inverse-on-surface: '#192f59'
  outline: '#919283'
  outline-variant: '#47483c'
  surface-tint: '#c3cc8c'
  primary: '#c3cc8c'
  on-primary: '#2d3404'
  primary-container: '#4b5320'
  on-primary-container: '#bdc787'
  inverse-primary: '#5a632e'
  secondary: '#ffb779'
  on-secondary: '#4c2700'
  secondary-container: '#fe8f00'
  on-secondary-container: '#623400'
  tertiary: '#c6c6c7'
  on-tertiary: '#2f3131'
  tertiary-container: '#4d4f4f'
  on-tertiary-container: '#c0c1c1'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#dfe8a6'
  primary-fixed-dim: '#c3cc8c'
  on-primary-fixed: '#191e00'
  on-primary-fixed-variant: '#434b18'
  secondary-fixed: '#ffdcc1'
  secondary-fixed-dim: '#ffb779'
  on-secondary-fixed: '#2e1500'
  on-secondary-fixed-variant: '#6c3a00'
  tertiary-fixed: '#e2e2e2'
  tertiary-fixed-dim: '#c6c6c7'
  on-tertiary-fixed: '#1a1c1c'
  on-tertiary-fixed-variant: '#454747'
  background: '#001232'
  on-background: '#d8e2ff'
  surface-variant: '#1e345d'
typography:
  h1-display:
    fontFamily: Space Mono
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -2px
  h2-hud:
    fontFamily: Space Mono
    fontSize: 24px
    fontWeight: '700'
    lineHeight: '1.0'
    letterSpacing: 1px
  body-md:
    fontFamily: JetBrains Mono
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
    letterSpacing: 0px
  label-caps:
    fontFamily: Space Mono
    fontSize: 12px
    fontWeight: '700'
    lineHeight: '1.0'
    letterSpacing: 2px
  counter-lg:
    fontFamily: Space Mono
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.0'
spacing:
  pixel_unit: 4px
  gutter: 16px
  margin: 32px
  hud_safe_area: 40px
---

## Brand & Style

This design system draws direct inspiration from the golden era of vertical-scrolling arcade shooters. It prioritizes a high-intensity, "coin-op" atmosphere that balances nostalgia with modern functional clarity. The style is **Retro-Brutalist**, characterized by hard edges, pixel-perfect alignment, and high-contrast military motifs.

The target audience consists of arcade enthusiasts and retro gamers who value immediate feedback and clear visual hierarchies. The design should evoke the adrenaline of a mid-air dogfight—urgent, rugged, and unmistakably mechanical. Every element is designed to feel like part of an analog flight instrument or a heavy-duty military terminal.

## Colors

The palette is rooted in a deep navy blue, simulating the vast expanse of the Pacific Ocean. Functional components utilize "Army Green" for allied elements and "Slate Grey" for mechanical or structural details. 

Action and feedback colors are intentionally abrasive: "Explosion Orange" and "Bullet Yellow" are reserved for high-priority interactive states, warnings, and combat feedback. High contrast is mandatory; elements must pop against the dark oceanic background to ensure legibility during fast-paced movement.

## Typography

This design system utilizes monospaced fonts to replicate the fixed-grid character ROMs of 8-bit hardware. **Space Mono** serves as the primary display and HUD font, providing a technical, retro-futuristic aesthetic. **JetBrains Mono** is used for dense instructional text and UI labels to ensure maximum readability within the pixelated constraints.

All typography should be rendered with aliased edges where possible to maintain the "pixel" look. Headers and HUD elements should frequently use all-caps and tight letter spacing to mimic limited-screen-real-estate arcade displays.

## Layout & Spacing

The layout follows a **Fixed Grid** model, strictly adhering to an 8-pixel or 4-pixel rhythmic increment. This ensures that all UI elements align perfectly to a simulated pixel grid. 

A 12-column grid is used for menus, while the active "gameplay" area is framed by a generous HUD safe area. Elements should feel "chunky"—nothing is thin or delicate. Padding within buttons and containers should be symmetrical and generous to reinforce the rugged, tactile nature of the military theme.

## Elevation & Depth

Depth is conveyed through **Bold Borders** and hard-edged offsets rather than soft shadows. This design system uses a "Step-Up" methodology:
- **Level 0 (Background):** Deep Navy Ocean.
- **Level 1 (Surface):** Army Green or Slate Grey containers with 2px solid black borders.
- **Level 2 (Interactive):** Elements with an internal "highlight" border (1px Bullet Yellow or White) on the top and left edges, and a "shadow" border (2px Black) on the bottom and right edges.
- **Level 3 (Pop-up/HUD):** High-contrast Orange or Yellow frames that appear to sit directly on the glass of the arcade cabinet.

No blurs or transparency effects are permitted. Everything is opaque, solid, and structural.

## Shapes

The shape language is strictly **Sharp (0)**. There are no rounded corners in this design system. 

To suggest a "military-tech" feel, use chamfered corners (45-degree angled cuts) for large containers and HUD elements. Decorative "rivets" (2x2 pixel squares) may be placed at the corners of panels to enhance the armored aesthetic. All lines must be horizontal, vertical, or 45-degree diagonals to respect the 8-bit visual constraints.

## Components

### Buttons
Buttons are high-contrast blocks. The default state is Army Green with a Black 2px border. The "Press" state shifts the element 2px down and right, removing the bottom shadow to simulate a physical mechanical switch. Text is always uppercase.

### HUD (Heads-Up Display)
The HUD uses "Bullet Yellow" for critical data like Score and Life Counters. These elements are framed by "Slate Grey" brackets. Icons for lives (mini-planes) must be simplified 8-bit silhouettes.

### Lists & Inventory
Lists are displayed as vertical stacks of Slate Grey bars. Selection is indicated by a "Bullet Yellow" chevron or a full-block highlight of the row.

### Input Fields
Inputs are recessed Navy Blue boxes with a 1px Army Green border. The cursor is a solid, blinking 8-bit block.

### Cards & Panels
Panels for "Mission Briefings" or "Post-Game Stats" use heavy Slate Grey backgrounds with "rivet" details in the corners. Dividers are 2px dotted lines, mimicking perforated metal or printer tape.

### Progress Bars
Health and Fuel bars are segmented into discrete blocks rather than a smooth fill, reinforcing the quantified, digital nature of the interface.