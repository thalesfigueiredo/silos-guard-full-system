import {
  AlertCondition,
  AlertMetric,
  AlertSeverity
} from "./alert-rule.model";

export interface CreateAlertRuleDTO {
  name: string;
  siloId: number;
  metric: AlertMetric;
  condition: AlertCondition;
  threshold: number;
  severity?: AlertSeverity;
  isActive?: boolean;
  buzzer?: boolean;
}

export interface UpdateAlertRuleDTO {
  name?: string;
  metric?: AlertMetric;
  condition?: AlertCondition;
  threshold?: number;
  severity?: AlertSeverity;
  isActive?: boolean;
  buzzer?: boolean;
}