import { REFRESH_OPTIONS, useRefreshRate } from '../contexts/RefreshContext';

// Escolha de quanto em quanto tempo as telas consultam o servidor.
export default function RefreshSelector() {
  const refresh = useRefreshRate();
  if (!refresh) return null;

  return (
    <label className="refresh-selector">
      Atualizar a cada
      <select
        value={refresh.seconds ?? ''}
        onChange={(e) => refresh.setSeconds(e.target.value === '' ? null : Number(e.target.value))}
      >
        <option value="">Padrão da tela</option>
        {REFRESH_OPTIONS.map((s) => (
          <option key={s} value={s}>
            {s} s
          </option>
        ))}
      </select>
    </label>
  );
}
