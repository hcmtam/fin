export const LogoIcon = () => (
  <svg className="logo" viewBox="0 0 34 34" aria-hidden="true">
    <path d="M5 21c3-7 11-10 18-8l4-5 1 7c2 1 3 3 2 5-6 3-17 4-25 1z" fill="#fff" />
    <ellipse cx="14" cy="18" rx="3" ry="1.4" fill="#0b1118" />
    <path d="M8 22c5 1 12 1 18-1" stroke="#0b1118" strokeWidth="1.4" fill="none" />
  </svg>
)

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.5 3.8c0-1 1.1-1.6 1.9-1.1l12.4 8.2c.8.5.8 1.7 0 2.2L8.4 21.3c-.8.5-1.9-.1-1.9-1.1z" fill="#fff" />
  </svg>
)

export const DotsIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <g fill="#fff">
      <circle cx="5" cy="7" r="2.6" />
      <circle cx="12.5" cy="4.6" r="2" />
      <circle cx="18.5" cy="9" r="2.8" />
      <circle cx="8.5" cy="14" r="2.2" />
      <circle cx="15.5" cy="16.5" r="2.6" />
      <circle cx="6" cy="20.5" r="1.7" />
    </g>
  </svg>
)

export const LayerIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.5 22 8l-10 5.5L2 8z" fill="#fff" />
    <path
      d="m2.8 12.2 9.2 5 9.2-5M2.8 16.4l9.2 5 9.2-5"
      stroke="#fff"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </svg>
)

export const InfoIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#fff" />
    <rect x="10.4" y="10" width="3.2" height="8" rx="1.6" fill="#2b2622" />
    <circle cx="12" cy="6.9" r="1.9" fill="#2b2622" />
  </svg>
)

export const PathIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 18c3-1 4-6 7-7s4 3 7 1 3-6 4-8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="3" cy="18" r="2" fill="#fff" />
    <circle cx="21" cy="4" r="2" fill="#fff" />
  </svg>
)

// a 4x4 grid of squares, brighter towards one corner: the heat map's density grid
const HEAT_CELLS = [[0.15, 0.25, 0.35, 0.3], [0.25, 0.5, 0.7, 0.45], [0.3, 0.75, 1, 0.6], [0.2, 0.45, 0.6, 0.35]]
export const HeatIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {HEAT_CELLS.flatMap((row, y) =>
      row.map((o, x) => <rect key={`${x}-${y}`} x={2 + x * 5.2} y={2 + y * 5.2} width="4.4" height="4.4" rx="1" fill="#fff" opacity={o} />),
    )}
  </svg>
)

// a pencil: opens Edit Styles
export const EditIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M15.6 3.6a2.6 2.6 0 0 1 3.7 0l1.1 1.1a2.6 2.6 0 0 1 0 3.7L9.2 19.6 4 21l1.4-5.2z" fill="#fff" />
    <path d="m13.6 5.6 4.8 4.8" stroke="#2b2622" strokeWidth="1.6" />
  </svg>
)

export const EyeIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3" fill="#fff" />
  </svg>
)

export const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3" fill="#fff" />
    <path d="M4 20 20 4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export const OrcaGlyph = () => (
  <svg viewBox="0 0 34 34" aria-hidden="true">
    <path d="M5 21c3-7 11-10 18-8l4-5 1 7c2 1 3 3 2 5-6 3-17 4-25 1z" fill="#fff" />
  </svg>
)

/** A camera, read as "Photo" (the credit under a sighting's photo). */
export const CameraIcon = () => (
  <svg className="camera" viewBox="0 0 24 24" role="img" aria-label="Photo">
    <path d="M9 4.5h6l1.6 2.5H20a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 7h3.4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="12" cy="13.2" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </svg>
)
