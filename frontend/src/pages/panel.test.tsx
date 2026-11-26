import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

import api from '../services/api';
import Alertas from './Alertas';
import Dashboard from './Dashboard';
import Regras from './Regras';
import Sensores from './Sensores';
import RefreshSelector from '../components/RefreshSelector';
import { RefreshProvider } from '../contexts/RefreshContext';
import Silos from './Silos';
import FirmwareConfig, { buildFirmwareSnippet } from '../components/FirmwareConfig';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import Login from './Login';
import Superadmin from './Superadmin';

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;
const put = api.put as unknown as ReturnType<typeof vi.fn>;
const patch = api.patch as unknown as ReturnType<typeof vi.fn>;

// Responde por prefixo de URL (o mais específico primeiro).
function routes(map: Record<string, unknown>) {
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  get.mockImplementation(async (url: string) => {
    const key = keys.find((k) => url.startsWith(k));
    if (!key) throw new Error(`rota não simulada: ${url}`);
    const value = map[key];
    if (value instanceof Error) throw value;
    return { data: value };
  });
}

const silo = { id: 1, name: 'Silo 1', capacity: 100, unit: 'ton', status: 'active' };
const now = Date.now();
const reading = (id: number, t: number) => ({
  id, siloId: 1, temperature: 27.43, humidity: 41.2, luminosity: 1820, level: 62.3, smoke: 410,
  measuredAt: new Date(now - t * 60000).toISOString()
});
const criticalAlert = {
  id: 10, alertRuleId: 3, siloId: 1, metric: 'temperature', value: 45, threshold: 40, severity: 'critical',
  status: 'active', message: 'Alerta: temperatura está acima de 40. Valor atual: 45.',
  triggeredAt: new Date(now - 5 * 60000).toISOString(), silo: { id: 1, name: 'Silo 1' },
  alertRule: { id: 3, name: 'Temp alta', metric: 'temperature', condition: 'greater_than', threshold: 40, severity: 'critical' }
};

beforeEach(() => {
  [get, post, put, patch].forEach((fn) => fn.mockReset());
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
});
afterEach(() => cleanup());

describe('Dashboard', () => {
  const summary = (alerts: unknown[], online: boolean) => ({
    totals: { silos: 1, devices: 1, onlineDevices: online ? 1 : 0, offlineDevices: online ? 0 : 1, activeAlerts: alerts.length },
    silos: [silo],
    devices: [{ id: 1, name: 'Placa 1', siloId: 1, status: 'active', online }],
    activeAlerts: alerts,
    recentReadings: [reading(1, 2), reading(2, 4)]
  });
  const kpi = [{ siloId: 1, siloName: 'Silo 1', windowSeconds: 86400, outOfRangeSeconds: 5400, percentOutOfRange: 6.3, episodes: 2, activeNow: true }];

  it('alerta crítico: faixa vermelha com a contagem e o tempo fora da faixa', async () => {
    routes({ '/dashboard/summary': summary([criticalAlert], true), '/sensor-readings/silo/1/latest': reading(1, 2), '/alerts/out-of-range': kpi });
    render(<Dashboard />);

    await waitFor(() => expect(document.querySelector('.status-banner')?.textContent).toContain('CRÍTICO'));
    expect(document.querySelector('.status-banner')?.className).toContain('critical');
    expect(screen.getAllByText('CRÍTICO')).toHaveLength(2); // faixa do topo + etiqueta do silo
    expect(screen.getByText(/1 alerta crítico/)).toBeTruthy();
    expect(await screen.findByText(/Fora da faixa \(24 h\): 1 h 30 min \(6,3%\) em 2 ocorrências, ainda em curso/)).toBeTruthy();
    expect(screen.getByText('27,4 °C')).toBeTruthy();
    expect(get).toHaveBeenCalledWith('/alerts/out-of-range?hours=24');
  });

  it('tudo normal com a placa online: SEGURO', async () => {
    routes({ '/dashboard/summary': summary([], true), '/sensor-readings/silo/1/latest': reading(1, 2), '/alerts/out-of-range': [] });
    render(<Dashboard />);

    await waitFor(() => expect(document.querySelector('.status-banner')?.textContent).toContain('SEGURO'));
    expect(document.querySelector('.status-banner')?.className).toContain('safe');
    expect(screen.getByText(/Todos os silos dentro dos limites/)).toBeTruthy();
  });

  it('placa offline e sem alertas: SEM DADOS, nunca "seguro"', async () => {
    routes({ '/dashboard/summary': summary([], false), '/sensor-readings/silo/1/latest': new Error('404'), '/alerts/out-of-range': [] });
    render(<Dashboard />);

    expect(await screen.findByText('SEM DADOS')).toBeTruthy();
    expect(screen.getByText(/1 dispositivo offline/)).toBeTruthy();
    expect(screen.queryByText('SEGURO')).toBeNull();
    expect(await screen.findByText('Sem leitura ainda.')).toBeTruthy();
  });

  it('erro de API mostra mensagem e não quebra a tela', async () => {
    routes({ '/dashboard/summary': new Error('fora do ar') });
    render(<Dashboard />);

    expect(await screen.findByText('Não foi possível carregar o resumo do dashboard.')).toBeTruthy();
  });
});

describe('Sensores', () => {
  const history = (hours: number, semUmidade = false) => ({
    siloId: 1, hours, from: new Date(now - hours * 3600000).toISOString(), to: new Date(now).toISOString(), bucketSeconds: 600,
    points: [0, 1, 2].map((i) => ({ t: new Date(now - (3 - i) * 600000).toISOString(), temperature: 25 + i, humidity: semUmidade ? null : 40, luminosity: 100, level: 60, smoke: 400, samples: 10 }))
  });

  function setup(semUmidade = false) {
    routes({
      '/silos': [silo],
      '/sensor-readings/silo/1/history': history(24, semUmidade),
      '/sensor-readings/silo/1/latest': reading(1, 1),
      '/sensor-readings/silo/1/recent': [reading(1, 1), reading(2, 2)]
    });
    render(<Sensores />);
  }

  it('mostra valores atuais, os seis gráficos e a tabela de leituras recentes (mais novas primeiro)', async () => {
    setup();

    expect(await screen.findByText('Leituras mais recentes')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole('row').length).toBe(3)); // cabeçalho + 2 leituras
    ['Temperatura', 'Umidade do ar', 'Nível do silo', 'Luminosidade', 'Fumaça (MQ-2)'].forEach((title) => {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    });
    expect(get).toHaveBeenCalledWith('/sensor-readings/silo/1/history?hours=24');
    expect(get).toHaveBeenCalledWith('/sensor-readings/silo/1/recent?limit=10');
  });

  it('o gráfico sem nenhum dado avisa em vez de desenhar vazio', async () => {
    setup(true);
    await screen.findByText('Leituras mais recentes');
    await waitFor(() => expect(screen.getAllByText('Sem dados neste período.')).toHaveLength(1)); // só a umidade
  });

  it('enquanto carrega, os gráficos dizem "Carregando…" e não "sem dados"', async () => {
    routes({ '/silos': [silo], '/sensor-readings/silo/1/history': history(24), '/sensor-readings/silo/1/latest': reading(1, 1), '/sensor-readings/silo/1/recent': [] });
    render(<Sensores />);

    expect(screen.getAllByText('Carregando…')).toHaveLength(5);
    expect(screen.queryByText('Sem dados neste período.')).toBeNull();
    await waitFor(() => expect(screen.queryByText('Carregando…')).toBeNull());
  });

  it('trocar o período refaz a consulta com as horas escolhidas', async () => {
    setup();
    await screen.findByText('Leituras mais recentes');

    fireEvent.click(screen.getByRole('button', { name: '6 h' }));

    await waitFor(() => expect(get).toHaveBeenCalledWith('/sensor-readings/silo/1/history?hours=6'));
    await waitFor(() => expect(screen.getByRole('button', { name: '6 h' }).className).toContain('active'));
  });
});

describe('Alertas', () => {
  it('lista os ativos e reconhece pelo botão', async () => {
    const resolved = { ...criticalAlert, id: 9, status: 'resolved', resolvedAt: new Date(now - 60000).toISOString(), triggeredAt: new Date(now - 3600000).toISOString() };
    routes({ '/alerts/active': [criticalAlert], '/alerts': [criticalAlert, resolved] });
    patch.mockResolvedValue({ data: {} });
    render(<Alertas />);

    expect(await screen.findByText(criticalAlert.message)).toBeTruthy();
    expect(screen.getByText(/Silo 1 · Temp alta · ativo há 5 min/)).toBeTruthy();
    expect(await screen.findByText('59 min')).toBeTruthy(); // duração do alerta resolvido

    fireEvent.click(screen.getByRole('button', { name: 'Reconhecer' }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/alerts/10/acknowledge'));
  });

  it('sem alertas ativos', async () => {
    routes({ '/alerts/active': [], '/alerts': [] });
    render(<Alertas />);
    expect(await screen.findByText('Nenhum alerta ativo no momento.')).toBeTruthy();
  });
});

describe('Regras de alerta', () => {
  const rule = { id: 3, name: 'Temp alta', siloId: 1, metric: 'temperature', condition: 'greater_than', threshold: '40.00', severity: 'critical', isActive: true };

  it('lista a regra em linguagem legível', async () => {
    routes({ '/alert-rules': [rule], '/silos': [silo] });
    render(<Regras />);

    expect(await screen.findByText('Temperatura > 40 °C')).toBeTruthy();
    expect(screen.getByText('Crítico')).toBeTruthy();
    expect(screen.getByText('Ativa')).toBeTruthy();
  });

  it('cria uma regra enviando os tipos certos (silo e limite numéricos)', async () => {
    routes({ '/alert-rules': [], '/silos': [silo] });
    post.mockResolvedValue({ data: {} });
    render(<Regras />);

    expect(await screen.findByText(/Nenhuma regra cadastrada/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Nova regra' }));

    fireEvent.change(await screen.findByLabelText('Nome'), { target: { value: 'Umidade baixa' } });
    fireEvent.change(screen.getByLabelText('Medida'), { target: { value: 'humidity' } });
    fireEvent.change(screen.getByLabelText('Condição'), { target: { value: 'less_than_or_equal' } });
    fireEvent.change(screen.getByLabelText('Limite'), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Gravidade'), { target: { value: 'critical' } });
    fireEvent.click(within(screen.getByRole('button', { name: 'Salvar' }).closest('form') as HTMLElement).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith('/alert-rules', {
      name: 'Umidade baixa', metric: 'humidity', condition: 'less_than_or_equal', threshold: 30, severity: 'critical', isActive: true, buzzer: true, siloId: 1
    });
  });

  it('desativar e ativar chama a API só com isActive', async () => {
    routes({ '/alert-rules': [rule], '/silos': [silo] });
    put.mockResolvedValue({ data: {} });
    render(<Regras />);

    fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/alert-rules/3', { isActive: false }));
  });

  it('habilita o sensor de fumaça do silo pela API', async () => {
    routes({ '/alert-rules': [], '/silos': [{ ...silo, smokeEnabled: false }] });
    put.mockResolvedValue({ data: {} });
    render(<Regras />);

    fireEvent.click(await screen.findByLabelText(/Habilitar MQ-2/));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/silos/1', { smokeEnabled: true }));
  });

  it('salva os limites de amarelo e vermelho da fumaça com o buzzer escolhido', async () => {
    routes({ '/alert-rules': [], '/silos': [{ ...silo, smokeEnabled: true }] });
    post.mockResolvedValue({ data: {} });
    render(<Regras />);

    fireEvent.change(await screen.findByLabelText('Amarelo (alerta) a partir de'), { target: { value: '1800' } });
    fireEvent.change(screen.getByLabelText('Vermelho (alarme) a partir de'), { target: { value: '2500' } });
    fireEvent.click(screen.getByLabelText('Buzzer apita no amarelo'));
    fireEvent.click(screen.getByLabelText('Buzzer apita no vermelho'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar limites de Fumaça' }));

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post).toHaveBeenCalledWith('/alert-rules', {
      name: 'Fumaça · amarelo', metric: 'smoke', condition: 'greater_than_or_equal', threshold: 1800, severity: 'warning', isActive: true, buzzer: true, siloId: 1
    });
    expect(post).toHaveBeenCalledWith('/alert-rules', {
      name: 'Fumaça · vermelho', metric: 'smoke', condition: 'greater_than_or_equal', threshold: 2500, severity: 'critical', isActive: true, buzzer: false, siloId: 1
    });
  });

  it('recusa amarelo maior ou igual ao vermelho', async () => {
    routes({ '/alert-rules': [], '/silos': [{ ...silo, smokeEnabled: true }] });
    render(<Regras />);

    fireEvent.change(await screen.findByLabelText('Amarelo (alerta) a partir de'), { target: { value: '3000' } });
    fireEvent.change(screen.getByLabelText('Vermelho (alarme) a partir de'), { target: { value: '2500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar limites de Fumaça' }));

    expect(await screen.findByText(/deve ser menor que o do vermelho/)).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
  });

  it('mostra o erro devolvido pela API ao salvar', async () => {
    routes({ '/alert-rules': [], '/silos': [silo] });
    post.mockRejectedValue({ response: { data: { message: 'Limite inválido para esta métrica.' } } });
    render(<Regras />);

    await screen.findByText(/Nenhuma regra cadastrada/);
    fireEvent.click(screen.getByRole('button', { name: '+ Nova regra' }));
    fireEvent.change(await screen.findByLabelText('Nome'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Limite'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Limite inválido para esta métrica.')).toBeTruthy();
  });
});

describe('Dados do broker para o firmware', () => {
  const info = {
    enabled: true, port: 1883, topicPrefix: 'silosguard', configuredHost: null, brokerIsLocal: true,
    addresses: [{ adapter: 'Wi-Fi', address: '192.168.1.20' }, { adapter: 'Ethernet', address: '10.0.0.5' }]
  };

  it('monta as linhas do firmware com o IP, sem mqtt:// e sem localhost', () => {
    const texto = buildFirmwareSnippet('192.168.1.20', info, 'abc', 'tok');
    expect(texto).toContain('MQTT_HOST  = "192.168.1.20"');
    expect(texto).toContain('MQTT_PORTA = 1883');
    expect(texto).toContain('DEVICE_KEY   = "abc"');
    expect(texto).toContain('DEVICE_TOKEN = "tok"');
    expect(texto).not.toContain('mqtt://');
    expect(texto).not.toContain('localhost');
  });

  it('lista os IPs, avisa sobre localhost e troca o IP escolhido', async () => {
    render(<FirmwareConfig info={info} />);
    expect(screen.getByText(/aponta para/i)).toBeTruthy();
    expect(screen.getByText(/MQTT_HOST\s+= "192.168.1.20"/)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '10.0.0.5' } });
    await waitFor(() => expect(screen.getByText(/MQTT_HOST\s+= "10.0.0.5"/)).toBeTruthy());
  });

  it('sem IP encontrado, orienta usar o ipconfig', () => {
    render(<FirmwareConfig info={{ ...info, addresses: [] }} />);
    expect(screen.getByText(/ipconfig/)).toBeTruthy();
  });
});

describe('Sessão ao recarregar (F5)', () => {
  function fakeToken(payload: Record<string, unknown>) {
    return `x.${btoa(JSON.stringify(payload))}.y`;
  }

  it('restaura o usuário a partir do token guardado e completa nome e e-mail', async () => {
    localStorage.setItem('silos_guard_token', fakeToken({ sub: '7', companyId: 2, companyName: 'Fazenda', profile: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 }));
    get.mockResolvedValue({ data: { id: 7, name: 'Thales', email: 't@x.com' } });
    function Mostra() {
      const { user } = useAuth();
      return <div>{user ? `${user.id}|${user.companyName}|${user.name}` : 'sem sessão'}</div>;
    }
    render(<AuthProvider><Mostra /></AuthProvider>);
    expect(screen.getByText(/^7\|Fazenda\|/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText('7|Fazenda|Thales')).toBeTruthy());
    localStorage.clear();
  });

  it('ignora token vencido e continua deslogado', () => {
    localStorage.setItem('silos_guard_token', fakeToken({ sub: '7', companyId: 2, exp: Math.floor(Date.now() / 1000) - 10 }));
    function Mostra() {
      const { user } = useAuth();
      return <div>{user ? 'logado' : 'sem sessão'}</div>;
    }
    render(<AuthProvider><Mostra /></AuthProvider>);
    expect(screen.getByText('sem sessão')).toBeTruthy();
    expect(localStorage.getItem('silos_guard_token')).toBeNull();
  });
});

describe('Silos com nível vindo como texto', () => {
  it('não quebra quando o backend devolve o nível como "62.30" (DECIMAL do PostgreSQL)', async () => {
    localStorage.setItem('silos_guard_token', `x.${btoa(JSON.stringify({ sub: '1', companyId: 1, profile: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 }))}.y`);
    routes({
      '/users/me': { id: 1, name: 'T', email: 't@x.com' },
      '/silos': [silo],
      '/alerts/active': [],
      '/sensor-readings/silo/1/latest': { ...reading(1, 1), level: '62.30' }
    });
    render(<AuthProvider><Silos /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('62%')).toBeTruthy());
    localStorage.clear();
  });
});

describe('Seletor de taxa de atualização', () => {
  it('lista as opções, grava a escolha e volta ao padrão', async () => {
    localStorage.clear();
    render(<RefreshProvider><RefreshSelector /></RefreshProvider>);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('');
    fireEvent.change(select, { target: { value: '5' } });
    await waitFor(() => expect(localStorage.getItem('silos_guard_refresh_seconds')).toBe('5'));
    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => expect(localStorage.getItem('silos_guard_refresh_seconds')).toBeNull());
  });
});

describe('Superadmin e recuperação de senha', () => {
  function fakeToken(payload: Record<string, unknown>) {
    return `x.${btoa(JSON.stringify(payload))}.y`;
  }

  it('login mostra o aviso de senha e esconde "Ainda não tenho conta" quando o cadastro está fechado', async () => {
    routes({ '/auth/config': { registrationOpen: false } });
    render(<AuthProvider><Login /></AuthProvider>);
    expect(screen.getByText(/Peça ao administrador da sua empresa/i)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Ainda não tenho conta')).toBeNull());
  });

  it('login mantém o cadastro quando está aberto', async () => {
    routes({ '/auth/config': { registrationOpen: true } });
    render(<AuthProvider><Login /></AuthProvider>);
    expect(screen.getByText('Ainda não tenho conta')).toBeTruthy();
  });

  it('superadmin lista usuários e mostra a senha provisória uma vez', async () => {
    localStorage.setItem('silos_guard_token', fakeToken({ sub: '1', companyId: 1, profile: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 }));
    routes({
      '/users/me': { id: 1, name: 'Maria', email: 'maria@x.com', isSuperAdmin: true, mustChangePassword: false },
      '/admin/companies': [{ id: 1, name: 'Fazenda', status: 'active', createdAt: '2026-01-01', userCount: 2, siloCount: 1 }],
      '/admin/users': [
        { id: 1, name: 'Maria', email: 'maria@x.com', isSuperAdmin: true, companies: [{ id: 1, name: 'Fazenda', profile: 'admin' }] },
        { id: 2, name: 'João', email: 'joao@x.com', isSuperAdmin: false, companies: [{ id: 1, name: 'Fazenda', profile: 'operator' }] }
      ]
    });
    post.mockResolvedValue({ data: { temporaryPassword: 'AbCdEf1234' } });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AuthProvider><Superadmin /></AuthProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Usuários' }));
    const row = (await screen.findByText('joao@x.com')).closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByTitle('Gerar senha provisória'));
    expect(await screen.findByText('AbCdEf1234')).toBeTruthy();
    expect(post).toHaveBeenCalledWith('/admin/users/2/reset-password');
    localStorage.clear();
  });

  function fakeJwt(payload: Record<string, unknown>) {
    return `x.${btoa(JSON.stringify(payload))}.y`;
  }

  it('superadmin sem empresa entra direto, sem pedir para criar empresa', async () => {
    localStorage.clear();
    post.mockResolvedValue({
      data: {
        token: fakeJwt({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }),
        user: { id: 1, name: 'Superadmin', email: 'a@x.com', isSuperAdmin: true, mustChangePassword: false },
        companies: []
      }
    });
    function Entrar() {
      const { user, signIn } = useAuth();
      return (
        <div>
          <button onClick={() => signIn('a@x.com', 'x')}>entrar</button>
          <span>{user ? `logado|${user.isSuperAdmin}|${user.companyId ?? 'sem-empresa'}` : 'deslogado'}</span>
        </div>
      );
    }
    render(<AuthProvider><Entrar /></AuthProvider>);
    fireEvent.click(screen.getByText('entrar'));
    await waitFor(() => expect(screen.getByText('logado|true|sem-empresa')).toBeTruthy());
    expect(localStorage.getItem('silos_guard_token')).not.toBeNull();
    localStorage.clear();
  });

  it('usuário comum sem empresa continua indo para "criar empresa"', async () => {
    localStorage.clear();
    post.mockResolvedValue({
      data: { token: fakeJwt({ sub: '2' }), user: { id: 2, name: 'Novo', email: 'n@x.com', isSuperAdmin: false }, companies: [] }
    });
    function Entrar() {
      const { user, signIn, pendingCompanies } = useAuth();
      return (
        <div>
          <button onClick={() => signIn('n@x.com', 'x')}>entrar</button>
          <span>{user ? 'logado' : pendingCompanies ? 'criar-empresa' : 'deslogado'}</span>
        </div>
      );
    }
    render(<AuthProvider><Entrar /></AuthProvider>);
    fireEvent.click(screen.getByText('entrar'));
    await waitFor(() => expect(screen.getByText('criar-empresa')).toBeTruthy());
    expect(localStorage.getItem('silos_guard_token')).toBeNull();
  });
});
