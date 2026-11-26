export interface CreateCompanyDTO {
  name: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: "active" | "inactive";
}

export interface UpdateCompanyDTO {
  name?: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: "active" | "inactive";
}