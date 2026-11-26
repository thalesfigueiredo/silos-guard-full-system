import { useEffect, useState } from 'react';
import type { BrokerInfo } from '../types';

interface Props {
  info: BrokerInfo | null;
  deviceKey?: string;
  token?: string;
}

// Linhas do topo do firmware que o usuário precisa preencher, já com os valores certos.
export function buildFirmwareSnippet(host: string, info: BrokerInfo, deviceKey?: string, token?: string): string {
  const lines = [
    `const char* MQTT_HOST  = "${host}";`,
    `const uint16_t MQTT_PORTA = ${info.port};`,
    `const char* MQTT_PREFIXO = "${info.topicPrefix}";`
  ];
  if (deviceKey) lines.push(`const char* DEVICE_KEY   = "${deviceKey}";`);
  if (token) lines.push(`const char* DEVICE_TOKEN = "${token}";`);
  return lines.join('\n');
}

export default function FirmwareConfig({ info, deviceKey, token }: Props) {
  const options = info
    ? [
        ...(info.configuredHost ? [{ adapter: 'broker do .env', address: info.configuredHost }] : []),
        ...info.addresses
      ]
    : [];
  const [host, setHost] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (!host && options.length > 0) setHost(options[0].address);
  }, [options, host]);

  if (!info) return null;

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      setCopied('');
    }
  }

  const snippet = buildFirmwareSnippet(host || 'IP-DO-COMPUTADOR', info, deviceKey, token);

  return (
    <div className="firmware-config">
      <h3>Dados do broker para o firmware</h3>
      {!info.enabled && (
        <p className="warn-text">O MQTT está desativado no servidor (defina MQTT_URL no .env do backend).</p>
      )}
      {info.brokerIsLocal && (
        <p className="warn-text">
          O <code>MQTT_URL</code> do servidor aponta para <code>localhost</code>. Isso só vale para o backend: na
          placa, use o IP do computador abaixo (nunca <code>localhost</code> nem <code>mqtt://</code>).
        </p>
      )}
      {options.length === 0 ? (
        <p className="warn-text">
          Não encontrei o IP da rede local deste servidor. Use o IPv4 do computador (<code>ipconfig</code> no
          Windows).
        </p>
      ) : (
        <label>
          IP do computador (MQTT_HOST)
          <select value={host} onChange={(e) => setHost(e.target.value)}>
            {options.map((o) => (
              <option key={`${o.adapter}-${o.address}`} value={o.address}>
                {o.address} ({o.adapter})
              </option>
            ))}
          </select>
        </label>
      )}
      <pre className="firmware-snippet">{snippet}</pre>
      <div className="form-actions">
        <button type="button" onClick={() => copy('tudo', snippet)}>
          {copied === 'tudo' ? 'Copiado!' : 'Copiar linhas do firmware'}
        </button>
      </div>
      <p className="hint-text">
        A placa e o computador precisam estar na mesma rede Wi-Fi (2,4 GHz) e a porta {info.port} precisa estar
        liberada no firewall. Se o computador mudar de rede, o IP muda e o firmware precisa ser regravado.
      </p>
    </div>
  );
}
