interface Props {
  level?: number | null;
}

/** Silo desenhado como cilindro; a altura do grão acompanha o nível medido. */
export default function SiloGauge({ level }: Props) {
  const has = typeof level === 'number' && Number.isFinite(level);
  const pct = has ? Math.min(100, Math.max(0, level as number)) : 0;
  const top = 18;
  const bottom = 118;
  const fillTop = bottom - ((bottom - top) * pct) / 100;

  return (
    <svg
      className="silo-gauge"
      viewBox="0 0 84 128"
      role="img"
      aria-label={has ? `Nível do silo: ${Math.round(pct)}%` : 'Nível do silo indisponível'}
    >
      <defs>
        <clipPath id="silo-clip">
          <path d="M10 18 Q10 8 42 8 Q74 8 74 18 V112 Q74 122 42 122 Q10 122 10 112 Z" />
        </clipPath>
      </defs>
      <path d="M10 18 Q10 8 42 8 Q74 8 74 18 V112 Q74 122 42 122 Q10 122 10 112 Z" fill="var(--steel2)" stroke="var(--steel)" strokeWidth="2" />
      {has && <rect x="10" y={fillTop} width="64" height={128 - fillTop} fill="var(--grain)" clipPath="url(#silo-clip)" />}
      <path d="M10 40 H74 M10 64 H74 M10 88 H74" stroke="var(--panel)" strokeOpacity=".55" strokeWidth="1" clipPath="url(#silo-clip)" />
      <text x="42" y="70" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink)" style={{ paintOrder: 'stroke' }} stroke="var(--panel)" strokeWidth="3">
        {has ? `${Math.round(pct)}%` : '—'}
      </text>
    </svg>
  );
}
