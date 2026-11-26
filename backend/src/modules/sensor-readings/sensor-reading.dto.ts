export interface CreateSensorReadingDTO {
  siloId: number;
  temperature?: number | null;
  humidity?: number | null;
  luminosity?: number | null;
  level?: number | null;
  smoke?: number | null;
  measuredAt?: Date;
}