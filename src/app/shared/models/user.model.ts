export interface GaragePermissionOption {
  id: string;
  group: string;
  label: string;
  defaultRoles: string[];
  globalWrite: boolean;
}

export interface UserModel {
  id: number;
  matricule: string;
  phone: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  type: string;
  enabled: boolean;
  createdAt: string;
  role?: string;
  permissionOverrides?: Record<string, boolean>;
  garage?: { id: number; nom: string };
  authorities?: { authority: string }[];
  vehiculeNumbers?: number;
}

export interface UserUpdatePayload {
  phone?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}

export interface CreateUserPayload {
  matricule: string;
  phone: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  type: string;
  role?: string;
  permissionOverrides?: Record<string, boolean>;
  garageId?: number;
}

export interface AdminUserUpdatePayload {
  phone?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: string;
  permissionOverrides?: Record<string, boolean>;
  garageId?: number;
}

export interface ChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
}

