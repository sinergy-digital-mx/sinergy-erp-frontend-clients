/** Error 500 del servidor guardado para la organización (tenant_error_logs). */
export interface ErrorLog {
  id: string;
  method: string;
  path: string;
  route: string | null;
  status_code: number;
  error_name: string | null;
  message: string;
  stack: string | null;
  created_at: string;
  user_id: string | null;
  user_name: string | null;
}

export interface ErrorLogPage {
  data: ErrorLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ErrorLogStats {
  today: number;
  last_7_days: number;
  total: number;
  users_7_days: number;
  top_routes: { route: string; total: number; last_at: string }[];
}

export interface ErrorLogQuery {
  page?: number;
  limit?: number;
  search?: string;
  from?: string;
  to?: string;
  route?: string;
}
