export interface User {
  id: string;
  name: string;
  email: string;
  companyId?: number;
  companyName?: string;
  profile?: 'admin' | 'operator';
  isSuperAdmin?: boolean;
  mustChangePassword?: boolean;
}

export interface Company {
  id: number;
  name: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  status: 'active' | 'inactive';
}

export interface CompanyUser {
  id: number;
  name: string;
  email: string;
  userCompanies?: { companyId: number; profile: 'admin' | 'operator' }[];
}

export interface CompanyOption {
  id: number;
  name: string;
  profile: 'admin' | 'operator';
}

export interface Silo {
  id: number;
  name: string;
  description?: string | null;
  capacity: number;
  unit: 'kg' | 'ton';
  status: 'active' | 'inactive';
  readingIntervalSeconds?: number;
  smokeEnabled?: boolean;
  companyId?: number;
  createdAt?: string;
}

export interface SensorReading {
  id: number;
  siloId: number;
  temperature?: number | null;
  humidity?: number | null;
  luminosity?: number | null;
  level?: number | null;
  smoke?: number | null;
  measuredAt: string;
}

export type AlertMetric = 'temperature' | 'humidity' | 'luminosity' | 'level' | 'smoke';
export type AlertCondition = 'greater_than' | 'less_than' | 'greater_than_or_equal' | 'less_than_or_equal';
export type AlertSeverity = 'info' | 'warning' | 'critical';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export interface Alert {
  id: number;
  alertRuleId: number;
  siloId: number;
  metric: AlertMetric;
  value: number;
  threshold: number;
  severity: AlertSeverity;
  status: AlertStatus;
  message: string;
  triggeredAt: string;
  acknowledgedAt?: string | null;
  resolvedAt?: string | null;
  silo?: { id: number; name: string };
  alertRule?: {
    id: number;
    name: string;
    metric: AlertMetric;
    condition: AlertCondition;
    threshold: number;
    severity: AlertSeverity;
  };
}

export interface AlertRule {
  id: number;
  name: string;
  siloId: number;
  metric: AlertMetric;
  condition: AlertCondition;
  threshold: number;
  severity: AlertSeverity;
  isActive: boolean;
  buzzer?: boolean;
}

export interface Device {
  id: number;
  name: string;
  deviceKey: string;
  siloId: number;
  status: 'active' | 'inactive';
  lastSeenAt?: string | null;
  online?: boolean;
}

export interface DashboardSummary {
  totals: {
    silos: number;
    devices: number;
    onlineDevices: number;
    offlineDevices: number;
    activeAlerts: number;
  };
  silos: Silo[];
  devices?: Device[];
  activeAlerts?: Alert[];
  recentReadings: SensorReading[];
}

export interface HistoryPoint {
  t: string;
  temperature: number | null;
  humidity: number | null;
  luminosity: number | null;
  level: number | null;
  smoke: number | null;
  samples: number;
}

export interface ReadingHistory {
  siloId: number;
  hours: number;
  from: string;
  to: string;
  bucketSeconds: number;
  points: HistoryPoint[];
}

export interface OutOfRange {
  siloId: number;
  siloName: string;
  windowSeconds: number;
  outOfRangeSeconds: number;
  percentOutOfRange: number;
  episodes: number;
  activeNow: boolean;
}

export interface BrokerInfo {
  enabled: boolean;
  port: number;
  topicPrefix: string;
  addresses: { adapter: string; address: string }[];
  configuredHost: string | null;
  brokerIsLocal: boolean;
}
