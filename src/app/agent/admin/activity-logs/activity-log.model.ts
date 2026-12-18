export type ActivityActionType =
  | 'CONSULTATION'
  | 'CREATION'
  | 'MODIFICATION'
  | 'SUPPRESSION'
  | 'TELECHARGEMENT'
  | 'AUTRE';

export interface ActivityLog {
  id: number;
  userId: number | null;
  login: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string | null;
  garageId: number | null;
  ipAddress: string;
  userAgent: string | null;
  httpMethod: string;
  uri: string;
  queryString: string | null;
  module: string | null;
  actionType: ActivityActionType | string;
  resourceId: string | number | null;
  resourceNumero?: string | null;
  resourceLabel?: string | null;
  description: string;
  statusCode: number;
  success: boolean;
  durationMs: number;
  timestamp: string;
}

export interface ActivityLogFilters {
  keyword?: string;
  userId?: number | null;
  role?: string;
  actionType?: string;
  module?: string;
  ipAddress?: string;
  success?: boolean | null;
  garageId?: number | null;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  size?: number;
}
