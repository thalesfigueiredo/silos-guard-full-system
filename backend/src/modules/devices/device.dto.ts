export interface CreateDeviceDTO {
  name: string;
  siloId: number;
}

export interface UpdateDeviceDTO {
  name?: string;
  status?: "active" | "inactive";
}