# Design System

## Chosen Direction
- Selected mockup: `.tenet/visuals/2026-05-06-01-mockup-arcade.html`
- Design rationale: Use a dark arcade-console layout because it keeps the board central, makes the side panels scannable during play, and gives the game a complete desktop-first feel without decorative clutter.

## Visual Principles
- Color palette:
  - Background: `#0f131a`
  - Panel: `#171e28`
  - Raised panel: `#202a37`
  - Border: `#344255`
  - Text: `#f7fbff`
  - Muted text: `#9ba9bc`
  - I piece: `#2ed3e6`
  - O piece: `#f5cf45`
  - T piece: `#b971ff`
  - S piece: `#58d37d`
  - Z piece: `#f15f5f`
  - J piece: `#5186f7`
  - L piece: `#f7953c`
- Typography: system UI stack, compact labels at 12px/700-850, panel values around 28-32px/900, page title around 28px/900.
- Spacing: 8px base scale; panels use 16-18px gaps and padding; board cells use stable 2-3px gaps.
- Border radius: 8px for primary containers, 6px for controls and metric tiles, 3px for board cells.
- Motion: fast, subtle transitions only for buttons, overlays, and line-clear feedback. Gameplay state must remain visually stable.

## Component Patterns
- Buttons: dark raised surfaces with clear border, icon or short command label, visible focus outline, disabled state with reduced contrast.
- Forms: no forms in the first version except browser confirmation for clearing local leaderboard.
- Cards/containers: one layer of panels only; no nested decorative cards. Panels are functional regions for stats, hold, next queue, controls, and leaderboard.
- Navigation: no multi-page navigation. Primary state transitions are in-game overlays for ready, paused, and game over.
- Board cells: fixed grid dimensions, piece-specific colors, empty cells with dark neutral background, ghost piece shown as a transparent outline.
- Overlays: centered over the board for pause, ready, and game over states; overlays must not resize the board.

## Layout
- Grid system: desktop uses three columns: left stats/hold, center board, right next/controls/leaderboard.
- Center board: fixed 10x20 aspect ratio with responsive max width. Board remains the visual anchor.
- Responsive strategy: collapse to a single column below roughly 980px, with the board first or centered and panels stacked below. Touch controls remain out of scope.
- Stability: board, mini piece grids, toolbar buttons, leaderboard rows, and metric tiles must have stable dimensions so gameplay updates do not shift layout.

## Accessibility And Usability
- Keyboard-first interaction is the primary input model.
- Maintain readable contrast for text and pieces on the dark board.
- Never rely on sound alone for feedback; all important states must be visible.
- Audio starts only after user interaction and can be muted with `M`.
