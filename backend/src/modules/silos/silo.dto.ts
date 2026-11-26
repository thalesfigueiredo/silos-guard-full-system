export interface CreateSiloDTO {
  name: string;
  description?: string;
  capacity: number;
  unit?: "kg" | "ton";
  readingIntervalSeconds?: number;
  smokeEnabled?: boolean;
}

export interface UpdateSiloDTO {
  name?: string;
  description?: string | null;
  capacity?: number;
  unit?: "kg" | "ton";
  status?: "active" | "inactive";
  readingIntervalSeconds?: number;
  smokeEnabled?: boolean;
}